// Purchase → verify → finish lifecycle (R-50, R-07). The Play SDK and the VIP store are reached
// only through `PurchasePort`, so this file imports no billing SDK and the rules stay testable.
import { recordError, trackPurchase } from '@/analytics/analytics';
import { ApiError, apiRequest } from '@/api/client';
import { parseVipInfo, type VipInfo } from '@/api/me';

// Only what the lifecycle needs from a Play purchase; the real purchase type satisfies it.
export type VerifiablePurchase = { productId: string; purchaseToken?: string | null };

export type SubscriptionRequest = { productId: string; offerToken?: string };

// Generic over the store's purchase type: the Play adapter needs the real object to finish it.
export type PurchasePort<P extends VerifiablePurchase = VerifiablePurchase> = {
  getHeldPurchases: () => Promise<P[]>;
  // Resolves null when the user dismisses the Play sheet.
  requestSubscription: (request: SubscriptionRequest) => Promise<P | null>;
  finishPurchase: (purchase: P) => Promise<void>;
  // Price not loaded yet means the purchase is not verified yet (it stays unfinished).
  hasKnownPrice: (productId: string) => boolean;
  applyVerifiedVip: (vip: VipInfo) => Promise<void>;
};

export type VerifyResult = { vip: VipInfo; firstPurchase: boolean };

export type PurchaseOutcome =
  | { status: 'verified' }
  | { status: 'retry-later' }
  | { status: 'invalid' }
  | { status: 'not-active' }
  | { status: 'awaiting-price' };

export type PurchaseStartOutcome = PurchaseOutcome | { status: 'cancelled' } | { status: 'blocked-already-held' };

// Blocks a second subscription while Play still holds one. It does not restore by itself: the paywall
// caller runs restoreHeldPurchases to finish the held purchase, and the user retries the purchase after.
export async function purchaseSubscription<P extends VerifiablePurchase>(
  request: SubscriptionRequest,
  port: PurchasePort<P>,
): Promise<PurchaseStartOutcome> {
  const held = await port.getHeldPurchases();
  if (held.length > 0) return { status: 'blocked-already-held' };
  const purchase = await port.requestSubscription(request);
  if (!purchase) return { status: 'cancelled' };
  return verifyAndFinishPurchase(purchase, port);
}

// Same token verified concurrently (e.g. purchase sheet vs foreground reconcile) shares one in-flight
// run: one backend call, one applyVerifiedVip, one finish. Entries are removed when the run settles.
const verificationsInFlight = new Map<string, Promise<PurchaseOutcome>>();

export function verifyAndFinishPurchase<P extends VerifiablePurchase>(
  purchase: P,
  port: PurchasePort<P>,
): Promise<PurchaseOutcome> {
  const token = purchase.purchaseToken;
  if (!token) return runVerifyAndFinish(purchase, port);
  const existing = verificationsInFlight.get(token);
  if (existing) return existing;
  const run = runVerifyAndFinish(purchase, port).finally(() => verificationsInFlight.delete(token));
  verificationsInFlight.set(token, run);
  return run;
}

// Verifies with the backend first; only then grants VIP and finishes the Play transaction.
// Any failure other than a Play-rejected token leaves the purchase unfinished for a later retry.
async function runVerifyAndFinish<P extends VerifiablePurchase>(
  purchase: P,
  port: PurchasePort<P>,
): Promise<PurchaseOutcome> {
  if (!port.hasKnownPrice(purchase.productId)) return { status: 'awaiting-price' };
  if (!purchase.purchaseToken) return { status: 'invalid' };

  let result: VerifyResult;
  try {
    result = await requestVerification(purchase.purchaseToken);
  } catch (error) {
    return isRejectedToken(error) ? { status: 'invalid' } : { status: 'retry-later' };
  }
  if (!result.vip.active) return { status: 'not-active' };

  // Order is the safety invariant: VIP is persisted before the Play transaction is finished.
  await port.applyVerifiedVip(result.vip);
  trackPurchaseSafely(result.firstPurchase);
  return finishVerifiedPurchase(purchase, port);
}

// Runs sequentially on purpose: each verify is one rate-limited backend call.
export async function restoreHeldPurchases<P extends VerifiablePurchase>(
  port: PurchasePort<P>,
): Promise<PurchaseOutcome[]> {
  const held = await port.getHeldPurchases();
  const outcomes: PurchaseOutcome[] = [];
  for (const purchase of held) {
    outcomes.push(await verifyAndFinishPurchase(purchase, port));
  }
  return outcomes;
}

async function finishVerifiedPurchase<P extends VerifiablePurchase>(
  purchase: P,
  port: PurchasePort<P>,
): Promise<PurchaseOutcome> {
  try {
    await port.finishPurchase(purchase);
    return { status: 'verified' };
  } catch {
    // VIP is already granted; the next open re-verifies (idempotent) and finishes again.
    return { status: 'retry-later' };
  }
}

// Analytics must never block the Play finish: a tracking failure is only recorded.
function trackPurchaseSafely(firstPurchase: boolean): void {
  try {
    trackPurchase(firstPurchase);
  } catch (error) {
    recordError(error instanceof Error ? error : new Error(String(error)));
  }
}

export async function requestVerification(purchaseToken: string): Promise<VerifyResult> {
  const body = await apiRequest<unknown>('/v1/billing/verify', {
    method: 'POST',
    body: { purchaseToken },
  });
  return parseVerifyResponse(body);
}

function parseVerifyResponse(body: unknown): VerifyResult {
  if (!isRecord(body) || typeof body.firstPurchase !== 'boolean') {
    throw new ApiError({ kind: 'server', status: 200, code: 'unknown' });
  }
  return { vip: parseVipInfo(body.vip), firstPurchase: body.firstPurchase };
}

function isRejectedToken(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'purchase_invalid';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
