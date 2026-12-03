// App-lifecycle entry points for reconciliation (R-50). Layer-10/11 call these; nothing mounts here.
// Errors never leave this file: a failed run is recorded, and the stamp and backoff rules retry it later.
import { recordError } from '@/analytics/analytics';

import { createReconcilePort } from './purchasePort';
import { reconcileOnForeground as runForegroundReconcile, reconcileOnOpen as runOpenReconcile } from './reconcile';

export async function reconcileOnAppOpen(): Promise<void> {
  await runQuietly(() => runOpenReconcile(createReconcilePort()));
}

export async function reconcileOnForeground(): Promise<void> {
  await runQuietly(() => runForegroundReconcile(createReconcilePort()));
}

async function runQuietly(run: () => Promise<unknown>): Promise<void> {
  try {
    await run();
  } catch (error) {
    recordError(error instanceof Error ? error : new Error(String(error)));
  }
}
