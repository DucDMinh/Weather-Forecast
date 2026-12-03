import { isRunningInExpoGo } from 'expo';
import { Platform } from 'react-native';
import type { ProductSubscriptionAndroid, PurchaseAndroid } from 'react-native-iap';

import { appEnv, isBillingConfigured } from '@/config/env';

export type PlaySubscription = ProductSubscriptionAndroid;
export type PlayPurchase = PurchaseAndroid;

async function connectToPlay() {
  if (Platform.OS !== 'android' || isRunningInExpoGo() || !isBillingConfigured(appEnv)) {
    return null;
  }

  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Defer native loading until after the Expo Go guard.
  const sdk: typeof import('react-native-iap') = require('react-native-iap');
  if (!(await sdk.initConnection())) {
    throw new Error('Could not connect to Google Play Billing.');
  }
  return sdk;
}

/** Connects to Play. Returns false when Play Billing is disabled for this build. */
export async function connectBilling(): Promise<boolean> {
  return (await connectToPlay()) !== null;
}

/** Loads the configured subscriptions with Play's localized prices and eligible offers. */
export async function fetchSubscriptions(): Promise<PlaySubscription[]> {
  const sdk = await connectToPlay();
  if (!sdk) return [];

  const { weeklyId, yearlyId, monthlyId } = appEnv.subscriptions;
  const skus = [...new Set([weeklyId, yearlyId, monthlyId].filter((id) => id !== undefined))];
  const products = await sdk.fetchProducts({ skus, type: 'subs' });
  return (products ?? []).filter(
    (product): product is PlaySubscription =>
      product.platform === 'android' && product.type === 'subs' && skus.includes(product.id),
  );
}

export type PlaySubscriptionRequest = { productId: string; offerToken: string };

// The Play sheet waits on the user, so it gets minutes. A hang there still ends the busy state.
export const PURCHASE_SHEET_TIMEOUT_MS = 5 * 60 * 1000;

// react-native-iap v17 reports the Play sheet outcome through listeners, not through requestPurchase's
// return value. Every settle path (result, error, timeout) removes both listeners and the timer, so a
// finished or abandoned purchase cannot leak callbacks.
export async function requestSubscription(request: PlaySubscriptionRequest): Promise<PlayPurchase | null> {
  const sdk = await connectToPlay();
  if (!sdk) throw new Error('Play Billing is not available in this build.');

  return new Promise<PlayPurchase | null>((resolve, reject) => {
    const listeners: { remove: () => void }[] = [];
    const timer = setTimeout(
      () => settle(() => reject(new Error('Play purchase sheet timed out'))),
      PURCHASE_SHEET_TIMEOUT_MS,
    );
    const settle = (finish: () => void) => {
      clearTimeout(timer);
      listeners.forEach((listener) => listener.remove());
      finish();
    };
    listeners.push(
      sdk.purchaseUpdatedListener((purchase) => {
        if (isPlayPurchase(purchase) && purchase.productId === request.productId) {
          settle(() => resolve(purchase));
        }
      }),
    );
    listeners.push(
      sdk.purchaseErrorListener((error) =>
        settle(() => (String(error.code) === 'user-cancelled' ? resolve(null) : reject(new Error(error.message)))),
      ),
    );
    // Promise.resolve().then keeps a synchronous throw from requestPurchase on the reject path (listeners removed).
    Promise.resolve()
      .then(() =>
        sdk.requestPurchase({
          type: 'subs',
          request: {
            google: {
              skus: [request.productId],
              subscriptionOffers: [{ sku: request.productId, offerToken: request.offerToken }],
            },
          },
        }),
      )
      .catch((error: unknown) => settle(() => reject(error)));
  });
}

// Idempotent: a purchase the backend already acknowledged (after verify) is finished, not an error.
// A failed finish is re-checked against Play before it is reported, since the acknowledge may have landed.
export async function finishPurchase(purchase: PlayPurchase): Promise<void> {
  if (purchase.isAcknowledgedAndroid === true) return;
  const sdk = await connectToPlay();
  if (!sdk) throw new Error('Could not connect to Google Play Billing.');

  try {
    await sdk.finishTransaction({ purchase, isConsumable: false });
  } catch (error) {
    if (await isAcknowledgedOnPlay(purchase.purchaseToken)) return;
    throw error;
  }
}

async function isAcknowledgedOnPlay(purchaseToken: string | null | undefined): Promise<boolean> {
  const held = await getHeldPurchases();
  return held.some((purchase) => purchase.purchaseToken === purchaseToken && purchase.isAcknowledgedAndroid === true);
}

function isPlayPurchase(purchase: { store: string }): purchase is PlayPurchase {
  return purchase.store === 'google';
}

/** Reads held Play purchases for reconciliation and the already-owned check. */
export async function getHeldPurchases(): Promise<PlayPurchase[]> {
  const sdk = await connectToPlay();
  if (!sdk) return [];

  const purchases = await sdk.getAvailablePurchases({ includeSuspendedAndroid: true });
  return purchases.filter((purchase): purchase is PlayPurchase => purchase.store === 'google');
}
