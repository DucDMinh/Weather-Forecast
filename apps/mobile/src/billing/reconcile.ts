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

// True only while `nowMs` is inside [sinceMs, sinceMs + windowMs). A negative elapsed time means the
// device clock went back (or the stamp is from the future): that is treated as "no longer inside", so a
// stored stamp can never freeze the schedule until the clock catches up again (reviewer m4).
export function isWithinWindow(sinceMs: number, windowMs: number, nowMs: number): boolean {
  const elapsedMs = nowMs - sinceMs;
  return elapsedMs >= 0 && elapsedMs < windowMs;
}

// Exactly 24 h is not yet due: the window is "more than 24 h" since the last run. A future stamp is due.
export function isForegroundReconcileDue(lastAtMs: number | null, nowMs: number): boolean {
  if (lastAtMs === null) return true;
  const elapsedMs = nowMs - lastAtMs;
  return elapsedMs < 0 || elapsedMs > FOREGROUND_RECONCILE_INTERVAL_MS;
}

// A stored interval is clamped to the ceiling first, so a corrupt or hand-edited value cannot stall retries.
export function nextBackoffIntervalMs(previous: ReconcileBackoff | null): number {
  if (!previous) return RECONCILE_BACKOFF_FLOOR_MS;
  const clampedPrevious = Math.min(previous.intervalMs, RECONCILE_BACKOFF_CEILING_MS);
  return Math.min(clampedPrevious * 2, RECONCILE_BACKOFF_CEILING_MS);
}

function isInBackoff(backoff: ReconcileBackoff, nowMs: number): boolean {
  const intervalMs = Math.min(backoff.intervalMs, RECONCILE_BACKOFF_CEILING_MS);
  return isWithinWindow(backoff.failedAtMs, intervalMs, nowMs);
}

// Open always tries, except within the floor right after a failed run.
export async function reconcileOnOpen<P extends VerifiablePurchase>(port: ReconcilePort<P>): Promise<void> {
  const backoff = await port.readBackoff();
  if (backoff && isWithinWindow(backoff.failedAtMs, RECONCILE_BACKOFF_FLOOR_MS, port.nowMs())) return;
  await runReconcile(port);
}

// Returns false when the last clean run is recent enough, or the retry backoff has not elapsed yet.
export async function reconcileOnForeground<P extends VerifiablePurchase>(port: ReconcilePort<P>): Promise<boolean> {
  const lastAtMs = await port.readLastReconcileAt();
  if (!isForegroundReconcileDue(lastAtMs, port.nowMs())) return false;
  const backoff = await port.readBackoff();
  if (backoff && isInBackoff(backoff, port.nowMs())) return false;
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
