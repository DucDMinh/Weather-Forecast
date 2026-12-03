// Reconcile: re-verify held Play purchases and refresh VIP (R-50, R-07; OQ#9 = re-query, no RTDN).
// Runs on every app open. On foreground it runs only when the previous clean run is older than 24 h.
import { restoreHeldPurchases, type PurchasePort, type VerifiablePurchase } from './purchase';

export const FOREGROUND_RECONCILE_INTERVAL_MS = 24 * 60 * 60 * 1000;
// Retry-later backoff (G-09, decision #58): the first retry waits the floor, each failure doubles it, capped.
export const RECONCILE_BACKOFF_FLOOR_MS = 60 * 1000;
export const RECONCILE_BACKOFF_CEILING_MS = 15 * 60 * 1000;

// Stored under its own key, apart from lastReconcileAt, so clean-run stamps and failure state never mix.
export type ReconcileBackoff = { failedAtMs: number; intervalMs: number };

export type ReconcilePort<P extends VerifiablePurchase = VerifiablePurchase> = PurchasePort<P> & {
  refreshVip: () => Promise<void>;
  readLastReconcileAt: () => Promise<number | null>;
  // `null` clears the stamp so the next foreground run is due immediately.
  writeLastReconcileAt: (atMs: number | null) => Promise<void>;
  readBackoff: () => Promise<ReconcileBackoff | null>;
  // `null` resets the backoff after a clean run.
  writeBackoff: (backoff: ReconcileBackoff | null) => Promise<void>;
  nowMs: () => number;
};

// Exactly 24 h is not yet due: the window is "more than 24 h" since the last run.
export function isForegroundReconcileDue(lastAtMs: number | null, nowMs: number): boolean {
  return lastAtMs === null || nowMs - lastAtMs > FOREGROUND_RECONCILE_INTERVAL_MS;
}

export function nextBackoffIntervalMs(previous: ReconcileBackoff | null): number {
  if (!previous) return RECONCILE_BACKOFF_FLOOR_MS;
  return Math.min(previous.intervalMs * 2, RECONCILE_BACKOFF_CEILING_MS);
}

function backoffEndsAtMs(backoff: ReconcileBackoff): number {
  return backoff.failedAtMs + backoff.intervalMs;
}

// Open always tries, except within the floor right after a failed run.
export async function reconcileOnOpen<P extends VerifiablePurchase>(port: ReconcilePort<P>): Promise<void> {
  const backoff = await port.readBackoff();
  if (backoff && port.nowMs() - backoff.failedAtMs < RECONCILE_BACKOFF_FLOOR_MS) return;
  await runReconcile(port);
}

// Returns false when the last clean run is recent enough, or the retry backoff has not elapsed yet.
export async function reconcileOnForeground<P extends VerifiablePurchase>(port: ReconcilePort<P>): Promise<boolean> {
  const lastAtMs = await port.readLastReconcileAt();
  if (!isForegroundReconcileDue(lastAtMs, port.nowMs())) return false;
  const backoff = await port.readBackoff();
  if (backoff && port.nowMs() < backoffEndsAtMs(backoff)) return false;
  await runReconcile(port);
  return true;
}

// Stamp rules: a Play connection error throws before any stamp or backoff change. `retry-later` (5xx,
// 429, offline) clears the stamp and grows the backoff. `awaiting-price` clears the stamp but is not a
// server failure, so the backoff stays as it is. Only a fully clean run resets the backoff.
// Known limit: `refreshVip` (vipStore.refresh) swallows /v1/me errors, so a failed /v1/me is not
// visible here and still counts as a clean run.
async function runReconcile<P extends VerifiablePurchase>(port: ReconcilePort<P>): Promise<void> {
  const previousBackoff = await port.readBackoff();
  const outcomes = await restoreHeldPurchases(port);
  await port.refreshVip();
  const nowMs = port.nowMs();
  const transientFailure = outcomes.some((outcome) => outcome.status === 'retry-later');
  const awaitingPrice = outcomes.some((outcome) => outcome.status === 'awaiting-price');

  await port.writeLastReconcileAt(transientFailure || awaitingPrice ? null : nowMs);
  if (transientFailure) {
    await port.writeBackoff({ failedAtMs: nowMs, intervalMs: nextBackoffIntervalMs(previousBackoff) });
  } else if (!awaitingPrice) {
    await port.writeBackoff(null);
  }
}
