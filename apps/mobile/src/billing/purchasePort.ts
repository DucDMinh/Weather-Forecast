// Production adapter for PurchasePort / ReconcilePort: the one place that wires the Play SDK, the VIP
// store and AsyncStorage into the purchase lifecycle. Every gate call is bounded by a timeout, so a
// promise that never settles cannot keep the single-flight verify or the paywall busy state alive.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SubscriptionOffer } from 'react-native-iap';

import { useVipStore } from '@/premium/vipStore';

import {
  fetchSubscriptions,
  finishPurchase as finishPlayPurchase,
  getHeldPurchases as getHeldPlayPurchases,
  requestSubscription as requestPlaySubscription,
  type PlayPurchase,
  type PlaySubscription,
} from './billingSdk';
import type { PurchasePort, SubscriptionRequest } from './purchase';
import type { ReconcileBackoff, ReconcilePort } from './reconcile';

export const GATE_TIMEOUT_MS = 30_000;
export const LAST_RECONCILE_KEY = 'billing-last-reconcile-at';
export const RECONCILE_BACKOFF_KEY = 'billing-reconcile-backoff';

// Filled by the Play price query; `hasKnownPrice` and the offer-token lookup read it synchronously.
const knownPlaySubscriptions = new Map<string, PlaySubscription>();

export function withTimeout<T>(work: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out`)), timeoutMs);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

// Test-only: the price cache is module state, so each test starts with it empty.
export function resetPlaySubscriptionCacheForTests(): void {
  knownPlaySubscriptions.clear();
}

// Loads Play prices (with localized display prices and offers) into the cache and returns them.
export async function loadPlaySubscriptions(): Promise<PlaySubscription[]> {
  const subscriptions = await withTimeout(fetchSubscriptions(), GATE_TIMEOUT_MS, 'Play price query');
  knownPlaySubscriptions.clear();
  for (const subscription of subscriptions) knownPlaySubscriptions.set(subscription.id, subscription);
  return subscriptions;
}

// Prices are needed before a held purchase can be verified; load them once per app session.
async function ensurePlaySubscriptions(): Promise<void> {
  if (knownPlaySubscriptions.size === 0) await loadPlaySubscriptions();
}

// Deterministic choice that matches the paywall copy: a free-trial offer when one exists, otherwise the
// first offer that carries a token, in Play's own order.
async function resolveOfferToken(productId: string): Promise<string> {
  if (!knownPlaySubscriptions.has(productId)) await loadPlaySubscriptions();
  const offers = (knownPlaySubscriptions.get(productId)?.subscriptionOffers ?? []).filter(
    (offer) => offer.offerTokenAndroid,
  );
  const chosen = offers.find(isFreeTrialOffer) ?? offers[0];
  const token = chosen?.offerTokenAndroid;
  if (!token) throw new Error(`No Play offer token for ${productId}`);
  return token;
}

// Same rule as the paywall's trial copy: some pricing phase is free (0 micros).
function isFreeTrialOffer(offer: SubscriptionOffer): boolean {
  return offer.pricingPhasesAndroid?.pricingPhaseList.some((phase) => phase.priceAmountMicros === '0') ?? false;
}

// The sheet timeout lives in billingSdk, next to the listeners it has to remove.
async function requestSubscriptionFor(request: SubscriptionRequest): Promise<PlayPurchase | null> {
  const offerToken = request.offerToken ?? (await resolveOfferToken(request.productId));
  return requestPlaySubscription({ productId: request.productId, offerToken });
}

async function getHeldPurchasesWithPrices(): Promise<PlayPurchase[]> {
  await ensurePlaySubscriptions();
  return withTimeout(getHeldPlayPurchases(), GATE_TIMEOUT_MS, 'Play held-purchase query');
}

export function createPurchasePort(): PurchasePort<PlayPurchase> {
  return {
    getHeldPurchases: getHeldPurchasesWithPrices,
    requestSubscription: requestSubscriptionFor,
    finishPurchase: (purchase) => withTimeout(finishPlayPurchase(purchase), GATE_TIMEOUT_MS, 'Play finish'),
    hasKnownPrice: (productId) => knownPlaySubscriptions.has(productId),
    applyVerifiedVip: (vip) =>
      withTimeout(useVipStore.getState().setVipFromVerify(vip), GATE_TIMEOUT_MS, 'VIP apply'),
  };
}

export function createReconcilePort(): ReconcilePort<PlayPurchase> {
  return {
    ...createPurchasePort(),
    refreshVip: () => withTimeout(useVipStore.getState().refresh(), GATE_TIMEOUT_MS, 'VIP refresh'),
    readLastReconcileAt: readLastReconcileAt,
    writeLastReconcileAt: (atMs) => writeStoredJson(LAST_RECONCILE_KEY, atMs),
    readBackoff: readBackoff,
    writeBackoff: (backoff) => writeStoredJson(RECONCILE_BACKOFF_KEY, backoff),
    nowMs: () => Date.now(),
  };
}

async function readStoredJson(key: string): Promise<unknown> {
  const raw = await AsyncStorage.getItem(key);
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    // A corrupt entry means "no state", never a thrown error on app open.
    return null;
  }
}

// `null` removes the key so an empty state and a missing state read the same.
async function writeStoredJson(key: string, value: unknown): Promise<void> {
  if (value === null) {
    await AsyncStorage.removeItem(key);
    return;
  }
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

async function readLastReconcileAt(): Promise<number | null> {
  const value = await readStoredJson(LAST_RECONCILE_KEY);
  return typeof value === 'number' ? value : null;
}

async function readBackoff(): Promise<ReconcileBackoff | null> {
  const value = await readStoredJson(RECONCILE_BACKOFF_KEY);
  if (typeof value !== 'object' || value === null) return null;
  const { failedAtMs, intervalMs } = value as Record<string, unknown>;
  return typeof failedAtMs === 'number' && typeof intervalMs === 'number' ? { failedAtMs, intervalMs } : null;
}
