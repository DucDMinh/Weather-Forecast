import { recordError, trackPurchase } from '@/analytics/analytics';
import { ApiError, apiRequest } from '@/api/client';

import {
  purchaseSubscription,
  restoreHeldPurchases,
  verifyAndFinishPurchase,
  type PurchasePort,
  type VerifiablePurchase,
} from './purchase';
import {
  FOREGROUND_RECONCILE_INTERVAL_MS,
  RECONCILE_BACKOFF_CEILING_MS,
  RECONCILE_BACKOFF_FLOOR_MS,
  isForegroundReconcileDue,
  isWithinWindow,
  nextBackoffIntervalMs,
  reconcileOnForeground,
  reconcileOnOpen,
  type ReconcileBackoff,
  type ReconcilePort,
} from './reconcile';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn(() => 'install-1') }));
jest.mock('@/api/client', () => ({ ...jest.requireActual<object>('@/api/client'), apiRequest: jest.fn() }));
jest.mock('@/analytics/analytics', () => ({ trackPurchase: jest.fn(), recordError: jest.fn() }));

const apiRequestMock = jest.mocked(apiRequest);
const trackPurchaseMock = jest.mocked(trackPurchase);
const recordErrorMock = jest.mocked(recordError);

const NOW_MS = 1_900_000_000_000;
// Mutable clock: tests advance it to move past a backoff window.
let clockMs = NOW_MS;
const PURCHASE: VerifiablePurchase = { productId: 'yearly', purchaseToken: 'token-1' };
const ACTIVE_VERIFY = {
  vip: { active: true, productId: 'yearly', expiresAt: 2_000_000_000, willRenew: true },
  firstPurchase: true,
};
const TRANSIENT_503 = new ApiError({ kind: 'server', status: 503, code: 'upstream_unavailable' });

type MockedPort = { [Key in keyof PurchasePort]: jest.Mock };

function makePort(): MockedPort {
  return {
    getHeldPurchases: jest.fn().mockResolvedValue([]),
    requestSubscription: jest.fn().mockResolvedValue(PURCHASE),
    finishPurchase: jest.fn().mockResolvedValue(undefined),
    hasKnownPrice: jest.fn().mockReturnValue(true),
    applyVerifiedVip: jest.fn().mockResolvedValue(undefined),
  };
}

type MockedReconcilePort = MockedPort & {
  [Key in Exclude<keyof ReconcilePort, keyof PurchasePort>]: jest.Mock;
};

// Stateful like the real store: writes are visible to later reads within the same test.
function makeReconcilePort(lastAtMs: number | null = null): MockedReconcilePort {
  const stored: { lastAt: number | null; backoff: ReconcileBackoff | null } = { lastAt: lastAtMs, backoff: null };
  return {
    ...makePort(),
    refreshVip: jest.fn().mockResolvedValue(undefined),
    readLastReconcileAt: jest.fn(async () => stored.lastAt),
    writeLastReconcileAt: jest.fn(async (atMs: number | null) => {
      stored.lastAt = atMs;
    }),
    readBackoff: jest.fn(async () => stored.backoff),
    writeBackoff: jest.fn(async (backoff: ReconcileBackoff | null) => {
      stored.backoff = backoff;
    }),
    nowMs: jest.fn(() => clockMs),
  };
}

beforeEach(() => {
  jest.resetAllMocks();
  clockMs = NOW_MS;
});

describe('verify before finish (R-07, R-50)', () => {
  it('does not finish the purchase when verify answers 5xx', async () => {
    const port = makePort();
    apiRequestMock.mockRejectedValueOnce(TRANSIENT_503);

    await expect(verifyAndFinishPurchase(PURCHASE, port)).resolves.toEqual({ status: 'retry-later' });
    expect(port.finishPurchase).not.toHaveBeenCalled();
    expect(port.applyVerifiedVip).not.toHaveBeenCalled();
  });

  it('treats 429, network loss and timeouts as temporary: nothing is finished', async () => {
    const port = makePort();
    apiRequestMock
      .mockRejectedValueOnce(new ApiError({ kind: 'server', status: 429, code: 'rate_limited' }))
      .mockRejectedValueOnce(new ApiError({ kind: 'offline' }));

    await expect(verifyAndFinishPurchase(PURCHASE, port)).resolves.toEqual({ status: 'retry-later' });
    await expect(verifyAndFinishPurchase(PURCHASE, port)).resolves.toEqual({ status: 'retry-later' });
    expect(port.finishPurchase).not.toHaveBeenCalled();
  });

  it('only a token rejected by Play (purchase_invalid) is terminal, and it is not finished', async () => {
    const port = makePort();
    apiRequestMock.mockRejectedValueOnce(new ApiError({ kind: 'server', status: 400, code: 'purchase_invalid' }));

    await expect(verifyAndFinishPurchase(PURCHASE, port)).resolves.toEqual({ status: 'invalid' });
    expect(port.finishPurchase).not.toHaveBeenCalled();
  });

  it('finishes and grants VIP once the backend says active', async () => {
    const port = makePort();
    apiRequestMock.mockResolvedValueOnce(ACTIVE_VERIFY);

    await expect(verifyAndFinishPurchase(PURCHASE, port)).resolves.toEqual({ status: 'verified' });
    expect(apiRequestMock).toHaveBeenCalledWith('/v1/billing/verify', {
      method: 'POST',
      body: { purchaseToken: 'token-1' },
    });
    expect(port.applyVerifiedVip).toHaveBeenCalledWith(ACTIVE_VERIFY.vip);
    expect(port.finishPurchase).toHaveBeenCalledWith(PURCHASE);
    expectVipTrackedThenFinished(port);
  });

  it('does not finish a purchase the backend reports as not active (pending or expired)', async () => {
    const port = makePort();
    apiRequestMock.mockResolvedValueOnce({ vip: { active: false }, firstPurchase: false });

    await expect(verifyAndFinishPurchase(PURCHASE, port)).resolves.toEqual({ status: 'not-active' });
    expect(port.finishPurchase).not.toHaveBeenCalled();
  });

  it('does not verify while the product price is still unknown', async () => {
    const port = makePort();
    port.hasKnownPrice.mockReturnValue(false);

    await expect(verifyAndFinishPurchase(PURCHASE, port)).resolves.toEqual({ status: 'awaiting-price' });
    expect(apiRequestMock).not.toHaveBeenCalled();
    expect(port.finishPurchase).not.toHaveBeenCalled();
  });

  it('reports a failed finish as retry-later, keeping the VIP that the backend granted', async () => {
    const port = makePort();
    port.finishPurchase.mockRejectedValueOnce(new Error('play unavailable'));
    apiRequestMock.mockResolvedValueOnce(ACTIVE_VERIFY);

    await expect(verifyAndFinishPurchase(PURCHASE, port)).resolves.toEqual({ status: 'retry-later' });
    expect(port.applyVerifiedVip).toHaveBeenCalledTimes(1);
    expect(trackPurchaseMock).toHaveBeenCalledTimes(1);
  });
});

describe('purchase start (R-50)', () => {
  it('blocks a second subscription while Play still holds one', async () => {
    const port = makePort();
    port.getHeldPurchases.mockResolvedValue([PURCHASE]);

    await expect(purchaseSubscription({ productId: 'monthly' }, port)).resolves.toEqual({
      status: 'blocked-already-held',
    });
    expect(port.requestSubscription).not.toHaveBeenCalled();
  });

  it('returns cancelled when the user dismisses the Play sheet', async () => {
    const port = makePort();
    port.requestSubscription.mockResolvedValue(null);

    await expect(purchaseSubscription({ productId: 'yearly' }, port)).resolves.toEqual({ status: 'cancelled' });
    expect(apiRequestMock).not.toHaveBeenCalled();
  });

  it('verifies a new purchase and reports the first-purchase flag to analytics', async () => {
    const port = makePort();
    apiRequestMock.mockResolvedValueOnce(ACTIVE_VERIFY).mockResolvedValueOnce({ ...ACTIVE_VERIFY, firstPurchase: false });

    await expect(purchaseSubscription({ productId: 'yearly' }, port)).resolves.toEqual({ status: 'verified' });
    expect(trackPurchaseMock).toHaveBeenLastCalledWith(true);

    await expect(verifyAndFinishPurchase(PURCHASE, port)).resolves.toEqual({ status: 'verified' });
    expect(trackPurchaseMock).toHaveBeenLastCalledWith(false);
  });
});

describe('restore and reconcile (R-50, R-07)', () => {
  it('retries a failed verify on the next open once the 60 s floor has passed, then finishes it', async () => {
    const port = makeReconcilePort();
    port.getHeldPurchases.mockResolvedValue([PURCHASE]);
    apiRequestMock.mockRejectedValueOnce(TRANSIENT_503).mockResolvedValueOnce(ACTIVE_VERIFY);

    await reconcileOnOpen(port);
    expect(port.finishPurchase).not.toHaveBeenCalled();

    clockMs += RECONCILE_BACKOFF_FLOOR_MS;
    await reconcileOnOpen(port);
    expect(apiRequestMock).toHaveBeenCalledTimes(2);
    expect(port.finishPurchase).toHaveBeenCalledTimes(1);
    expect(port.finishPurchase).toHaveBeenCalledWith(PURCHASE);
  });

  it('reconciles on every open and refreshes VIP and the timestamp', async () => {
    const port = makeReconcilePort(NOW_MS - 60_000);

    await reconcileOnOpen(port);

    expect(port.getHeldPurchases).toHaveBeenCalledTimes(1);
    expect(port.refreshVip).toHaveBeenCalledTimes(1);
    expect(port.writeLastReconcileAt).toHaveBeenCalledWith(NOW_MS);
  });

  it('restore returns one outcome per held purchase', async () => {
    const port = makePort();
    port.getHeldPurchases.mockResolvedValue([PURCHASE, { productId: 'weekly', purchaseToken: 'token-2' }]);
    apiRequestMock.mockResolvedValueOnce(ACTIVE_VERIFY).mockResolvedValueOnce({ vip: { active: false }, firstPurchase: false });

    await expect(restoreHeldPurchases(port)).resolves.toEqual([{ status: 'verified' }, { status: 'not-active' }]);
  });

  it('foreground reconcile runs when the last run is more than 24 h old', async () => {
    const port = makeReconcilePort(NOW_MS - FOREGROUND_RECONCILE_INTERVAL_MS - 1);

    await expect(reconcileOnForeground(port)).resolves.toBe(true);
    expect(port.refreshVip).toHaveBeenCalledTimes(1);
    expect(port.writeLastReconcileAt).toHaveBeenCalledWith(NOW_MS);
  });

  it('foreground reconcile runs when it never ran before', async () => {
    const port = makeReconcilePort(null);

    await expect(reconcileOnForeground(port)).resolves.toBe(true);
  });

  it('foreground reconcile is skipped within 24 h of the last run', async () => {
    const port = makeReconcilePort(NOW_MS - 60 * 60 * 1000);

    await expect(reconcileOnForeground(port)).resolves.toBe(false);
    expect(port.getHeldPurchases).not.toHaveBeenCalled();
    expect(port.refreshVip).not.toHaveBeenCalled();
  });

  it('exactly 24 h since the last run is not yet due', () => {
    expect(isForegroundReconcileDue(NOW_MS - FOREGROUND_RECONCILE_INTERVAL_MS, NOW_MS)).toBe(false);
    expect(isForegroundReconcileDue(NOW_MS - FOREGROUND_RECONCILE_INTERVAL_MS - 1, NOW_MS)).toBe(true);
  });

  // m4: a device clock that went back must not freeze the schedule until it catches up again.
  it('a stamp in the future counts as due, not as a recent run', () => {
    expect(isForegroundReconcileDue(NOW_MS + 60_000, NOW_MS)).toBe(true);
  });

  it('a failure stamp in the future is not inside the backoff window', () => {
    expect(isWithinWindow(NOW_MS + 60_000, RECONCILE_BACKOFF_FLOOR_MS, NOW_MS)).toBe(false);
    expect(isWithinWindow(NOW_MS - 1_000, RECONCILE_BACKOFF_FLOOR_MS, NOW_MS)).toBe(true);
  });

  it('a stored interval above the ceiling is clamped before the next doubling', () => {
    const previous: ReconcileBackoff = { failedAtMs: NOW_MS, intervalMs: 10 * RECONCILE_BACKOFF_CEILING_MS };
    expect(nextBackoffIntervalMs(previous)).toBe(RECONCILE_BACKOFF_CEILING_MS);
  });

  it('a Play connection error does not stamp the run', async () => {
    const port = makeReconcilePort(null);
    port.getHeldPurchases.mockRejectedValue(new Error('play not connected'));

    await expect(reconcileOnOpen(port)).rejects.toThrow('play not connected');
    expect(port.writeLastReconcileAt).not.toHaveBeenCalled();
  });

  it('a 503 verify stamps null and sets a backoff, so foreground waits for it before retrying', async () => {
    const port = makeReconcilePort(NOW_MS - 60 * 60 * 1000);
    port.getHeldPurchases.mockResolvedValue([PURCHASE]);
    apiRequestMock.mockRejectedValueOnce(TRANSIENT_503).mockResolvedValueOnce(ACTIVE_VERIFY);

    await reconcileOnOpen(port);
    expect(port.writeLastReconcileAt).toHaveBeenCalledWith(null);

    clockMs += RECONCILE_BACKOFF_FLOOR_MS - 1;
    await expect(reconcileOnForeground(port)).resolves.toBe(false);
    expect(apiRequestMock).toHaveBeenCalledTimes(1);

    clockMs += 1;
    await expect(reconcileOnForeground(port)).resolves.toBe(true);
    expect(port.finishPurchase).toHaveBeenCalledWith(PURCHASE);
  });
});

describe('retry backoff for retry-later (G-09, decision #58)', () => {
  it('doubles the retry interval from 60 s up to a 15 min ceiling', async () => {
    const port = makeReconcilePort(null);
    port.getHeldPurchases.mockResolvedValue([PURCHASE]);
    apiRequestMock.mockRejectedValue(TRANSIENT_503);
    const intervals: number[] = [];

    for (let attempt = 0; attempt < 6; attempt++) {
      await reconcileOnForeground(port);
      const backoff = await port.readBackoff();
      intervals.push(backoff?.intervalMs ?? 0);
      clockMs = (backoff?.failedAtMs ?? clockMs) + (backoff?.intervalMs ?? 0);
    }

    expect(intervals).toEqual([60_000, 120_000, 240_000, 480_000, 900_000, 900_000]);
  });

  it('a clean run resets the backoff to the floor', async () => {
    const port = makeReconcilePort(null);
    port.getHeldPurchases.mockResolvedValue([PURCHASE]);
    apiRequestMock.mockRejectedValueOnce(TRANSIENT_503).mockResolvedValueOnce(ACTIVE_VERIFY);

    await reconcileOnForeground(port);
    expect(await port.readBackoff()).not.toBeNull();

    clockMs += RECONCILE_BACKOFF_FLOOR_MS;
    await expect(reconcileOnForeground(port)).resolves.toBe(true);
    expect(await port.readBackoff()).toBeNull();
    expect(port.writeLastReconcileAt).toHaveBeenLastCalledWith(NOW_MS + RECONCILE_BACKOFF_FLOOR_MS);
  });

  it('foreground inside the backoff window does not call verify', async () => {
    const port = makeReconcilePort(null);
    port.getHeldPurchases.mockResolvedValue([PURCHASE]);
    apiRequestMock.mockRejectedValue(TRANSIENT_503);

    await reconcileOnForeground(port);
    clockMs += RECONCILE_BACKOFF_FLOOR_MS - 1;
    await expect(reconcileOnForeground(port)).resolves.toBe(false);
    expect(apiRequestMock).toHaveBeenCalledTimes(1);
  });

  it('open inside 60 s of a failure is skipped, so the server is not hammered', async () => {
    const port = makeReconcilePort(null);
    port.getHeldPurchases.mockResolvedValue([PURCHASE]);
    apiRequestMock.mockRejectedValue(TRANSIENT_503);

    await reconcileOnOpen(port);
    clockMs += RECONCILE_BACKOFF_FLOOR_MS - 1;
    await reconcileOnOpen(port);
    expect(apiRequestMock).toHaveBeenCalledTimes(1);
  });
});

describe('awaiting-price is not a clean run (reviewer A1 m5)', () => {
  it('stamps null and leaves the backoff untouched', async () => {
    const port = makeReconcilePort(null);
    port.getHeldPurchases.mockResolvedValue([PURCHASE]);
    port.hasKnownPrice.mockReturnValue(false);

    await reconcileOnOpen(port);
    expect(port.writeLastReconcileAt).toHaveBeenCalledWith(null);
    expect(port.writeBackoff).not.toHaveBeenCalled();
  });
});

describe('safety order and concurrency (R-07, R-50)', () => {
  it('a rejected applyVerifiedVip means no track and no finish', async () => {
    const port = makePort();
    port.applyVerifiedVip.mockRejectedValueOnce(new Error('storage full'));
    apiRequestMock.mockResolvedValueOnce(ACTIVE_VERIFY);

    await expect(verifyAndFinishPurchase(PURCHASE, port)).rejects.toThrow('storage full');
    expect(trackPurchaseMock).not.toHaveBeenCalled();
    expect(port.finishPurchase).not.toHaveBeenCalled();
  });

  it('a throwing analytics call still finishes the purchase and is recorded (G-11)', async () => {
    const port = makePort();
    trackPurchaseMock.mockImplementationOnce(() => {
      throw new Error('adjust down');
    });
    apiRequestMock.mockResolvedValueOnce(ACTIVE_VERIFY);

    await expect(verifyAndFinishPurchase(PURCHASE, port)).resolves.toEqual({ status: 'verified' });
    expect(port.finishPurchase).toHaveBeenCalledWith(PURCHASE);
    expect(recordErrorMock).toHaveBeenCalledWith(expect.objectContaining({ message: 'adjust down' }));
  });

  it('shares one in-flight verify between concurrent runs of the same token', async () => {
    const port = makePort();
    let release!: (body: unknown) => void;
    apiRequestMock.mockReturnValueOnce(
      new Promise((resolve) => {
        release = resolve;
      }),
    );

    const first = verifyAndFinishPurchase(PURCHASE, port);
    const second = verifyAndFinishPurchase(PURCHASE, port);
    release(ACTIVE_VERIFY);

    await expect(Promise.all([first, second])).resolves.toEqual([{ status: 'verified' }, { status: 'verified' }]);
    expect(apiRequestMock).toHaveBeenCalledTimes(1);
    expect(port.finishPurchase).toHaveBeenCalledTimes(1);
  });
});

// Asserts the R-07 invariant: VIP is applied, then Aj_Purchase is tracked, then Play finish runs.
function expectVipTrackedThenFinished(port: MockedPort): void {
  const appliedAt = port.applyVerifiedVip.mock.invocationCallOrder[0];
  const trackedAt = trackPurchaseMock.mock.invocationCallOrder[0];
  const finishedAt = port.finishPurchase.mock.invocationCallOrder[0];
  expect(appliedAt).toBeLessThan(trackedAt);
  expect(trackedAt).toBeLessThan(finishedAt);
}
