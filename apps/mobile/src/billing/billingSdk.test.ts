import { Platform } from 'react-native';

import type { AppEnv } from '@/config/env';

import {
  connectBilling,
  fetchSubscriptions,
  finishPurchase,
  getHeldPurchases,
  PURCHASE_SHEET_TIMEOUT_MS,
  requestSubscription,
  type PlayPurchase,
} from './billingSdk';

let mockSubscriptions: AppEnv['subscriptions'];
const mockIsRunningInExpoGo = jest.fn<boolean, []>();
const mockInitConnection = jest.fn<Promise<boolean>, []>();
const mockFetchProducts = jest.fn();
const mockGetAvailablePurchases = jest.fn();
const mockFinishTransaction = jest.fn();
const mockRequestPurchase = jest.fn();
// Captured so a test can deliver the Play sheet result the way the SDK does (event, not return value).
let purchaseListener: ((purchase: unknown) => void) | undefined;
let errorListener: ((error: unknown) => void) | undefined;
const mockRemovePurchaseListener = jest.fn();
const mockRemoveErrorListener = jest.fn();

jest.mock('expo', () => ({
  ...jest.requireActual<object>('expo'),
  isRunningInExpoGo: () => mockIsRunningInExpoGo(),
}));

jest.mock('react-native-iap', () => ({
  initConnection: () => mockInitConnection(),
  fetchProducts: (request: unknown) => mockFetchProducts(request),
  getAvailablePurchases: (options: unknown) => mockGetAvailablePurchases(options),
  finishTransaction: (args: unknown) => mockFinishTransaction(args),
  requestPurchase: (args: unknown) => mockRequestPurchase(args),
  purchaseUpdatedListener: (listener: (purchase: unknown) => void) => {
    purchaseListener = listener;
    return { remove: mockRemovePurchaseListener };
  },
  purchaseErrorListener: (listener: (error: unknown) => void) => {
    errorListener = listener;
    return { remove: mockRemoveErrorListener };
  },
}));

jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  appEnv: {
    get subscriptions() {
      return mockSubscriptions;
    },
  },
}));

beforeEach(() => {
  jest.resetAllMocks();
  jest.replaceProperty(Platform, 'OS', 'android');
  mockSubscriptions = { weeklyId: 'weekly', yearlyId: 'yearly' };
  mockIsRunningInExpoGo.mockReturnValue(false);
  mockInitConnection.mockResolvedValue(true);
  mockFetchProducts.mockResolvedValue(null);
  mockGetAvailablePurchases.mockResolvedValue([]);
  mockFinishTransaction.mockResolvedValue(undefined);
  mockRequestPurchase.mockResolvedValue(null);
  purchaseListener = undefined;
  errorListener = undefined;
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('connects and queries the configured SKUs without the absent monthly SKU', async () => {
  await expect(connectBilling()).resolves.toBe(true);

  const weekly = {
    id: 'weekly',
    platform: 'android',
    type: 'subs',
    displayPrice: '2,49 €',
    subscriptionOffers: [{ paymentMode: 'free-trial', offerTokenAndroid: 'weekly-offer' }],
  };
  mockFetchProducts.mockResolvedValue([weekly]);

  await expect(fetchSubscriptions()).resolves.toEqual([weekly]);
  expect(mockFetchProducts).toHaveBeenCalledWith({ skus: ['weekly', 'yearly'], type: 'subs' });
});

it('includes the monthly product when configured', async () => {
  mockSubscriptions = { ...mockSubscriptions, monthlyId: 'monthly' };

  await expect(fetchSubscriptions()).resolves.toEqual([]);
  expect(mockFetchProducts).toHaveBeenCalledWith({
    skus: ['weekly', 'yearly', 'monthly'],
    type: 'subs',
  });
});

it('does not load Play Billing in Expo Go or without both required products', async () => {
  mockIsRunningInExpoGo.mockReturnValue(true);
  await expect(connectBilling()).resolves.toBe(false);

  mockIsRunningInExpoGo.mockReturnValue(false);
  mockSubscriptions = { monthlyId: 'monthly', yearlyId: 'yearly' };
  await expect(fetchSubscriptions()).resolves.toEqual([]);
  await expect(getHeldPurchases()).resolves.toEqual([]);
  expect(mockInitConnection).not.toHaveBeenCalled();
  expect(mockFetchProducts).not.toHaveBeenCalled();
  expect(mockGetAvailablePurchases).not.toHaveBeenCalled();
});

it('reads held purchases including suspended Play subscriptions', async () => {
  const purchase = { store: 'google', productId: 'weekly', isSuspendedAndroid: true };
  mockGetAvailablePurchases.mockResolvedValue([purchase]);

  await expect(getHeldPurchases()).resolves.toEqual([purchase]);
  expect(mockGetAvailablePurchases).toHaveBeenCalledWith({ includeSuspendedAndroid: true });
});

it('does not treat a failed connection as an empty purchase list', async () => {
  mockInitConnection.mockResolvedValueOnce(false);

  await expect(getHeldPurchases()).rejects.toThrow('Could not connect to Google Play Billing.');
  expect(mockGetAvailablePurchases).not.toHaveBeenCalled();
  await expect(getHeldPurchases()).resolves.toEqual([]);
});

// connectToPlay awaits initConnection before the listeners exist, so the test waits for real macrotask ticks.
const flushAsyncWork = () => new Promise<void>((resolve) => setImmediate(resolve));

const HELD: PlayPurchase = {
  store: 'google',
  productId: 'yearly',
  purchaseToken: 'token-1',
  purchaseState: 'purchased',
  isAcknowledgedAndroid: false,
} as PlayPurchase;

describe('finishPurchase (idempotent, R-50)', () => {
  it('treats a purchase the backend already acknowledged as finished', async () => {
    await expect(finishPurchase({ ...HELD, isAcknowledgedAndroid: true })).resolves.toBeUndefined();
    expect(mockFinishTransaction).not.toHaveBeenCalled();
  });

  it('finishes an unacknowledged purchase with isConsumable false', async () => {
    await expect(finishPurchase(HELD)).resolves.toBeUndefined();
    expect(mockFinishTransaction).toHaveBeenCalledWith({ purchase: HELD, isConsumable: false });
  });

  it('resolves when finish fails only because the backend acknowledged it meanwhile', async () => {
    mockFinishTransaction.mockRejectedValueOnce(new Error('already acknowledged'));
    mockGetAvailablePurchases.mockResolvedValueOnce([{ ...HELD, isAcknowledgedAndroid: true }]);

    await expect(finishPurchase(HELD)).resolves.toBeUndefined();
  });

  it('rethrows a real finish failure so the purchase stays queued for retry', async () => {
    mockFinishTransaction.mockRejectedValueOnce(new Error('play unavailable'));
    mockGetAvailablePurchases.mockResolvedValueOnce([{ ...HELD, isAcknowledgedAndroid: false }]);

    await expect(finishPurchase(HELD)).rejects.toThrow('play unavailable');
  });
});

describe('requestSubscription (event-based Play sheet)', () => {
  const REQUEST = { productId: 'yearly', offerToken: 'offer-yearly' };

  it('sends the subs request with the selected offer token and resolves with the purchase event', async () => {
    const pending = requestSubscription(REQUEST);
    await flushAsyncWork();
    purchaseListener?.({ ...HELD, store: 'google' });

    await expect(pending).resolves.toEqual(expect.objectContaining({ productId: 'yearly' }));
    expect(mockRequestPurchase).toHaveBeenCalledWith({
      type: 'subs',
      request: {
        google: { skus: ['yearly'], subscriptionOffers: [{ sku: 'yearly', offerToken: 'offer-yearly' }] },
      },
    });
    expect(mockRemovePurchaseListener).toHaveBeenCalled();
    expect(mockRemoveErrorListener).toHaveBeenCalled();
  });

  it('resolves null when the user cancels the Play sheet', async () => {
    const pending = requestSubscription(REQUEST);
    await flushAsyncWork();
    errorListener?.({ code: 'user-cancelled', message: 'cancelled' });

    await expect(pending).resolves.toBeNull();
    expect(mockRemovePurchaseListener).toHaveBeenCalled();
  });

  it('rejects on another Play error and removes the listeners', async () => {
    const pending = requestSubscription(REQUEST);
    await flushAsyncWork();
    errorListener?.({ code: 'service-error', message: 'play down' });

    await expect(pending).rejects.toThrow('play down');
    expect(mockRemoveErrorListener).toHaveBeenCalled();
  });

  it('rejects and removes the listeners when requestPurchase itself throws', async () => {
    mockRequestPurchase.mockRejectedValueOnce(new Error('not prepared'));

    await expect(requestSubscription(REQUEST)).rejects.toThrow('not prepared');
    expect(mockRemovePurchaseListener).toHaveBeenCalled();
  });

  it('ignores a purchase event for another product and keeps waiting for the requested one', async () => {
    const pending = requestSubscription(REQUEST);
    await flushAsyncWork();
    purchaseListener?.({ ...HELD, store: 'google', productId: 'weekly' });
    expect(mockRemovePurchaseListener).not.toHaveBeenCalled();

    purchaseListener?.({ ...HELD, store: 'google' });
    await expect(pending).resolves.toEqual(expect.objectContaining({ productId: 'yearly' }));
  });

  // m1/m3: the 5 min sheet timeout lives here, so a timed-out sheet frees both listeners and its timer.
  describe('sheet timeout', () => {
    afterEach(() => {
      jest.useRealTimers();
    });

    it('a Play sheet that never answers is abandoned after 5 min and removes both listeners', async () => {
      jest.useFakeTimers();
      const pending = requestSubscription(REQUEST);
      const assertion = expect(pending).rejects.toThrow('Play purchase sheet timed out');

      await jest.advanceTimersByTimeAsync(PURCHASE_SHEET_TIMEOUT_MS);

      await assertion;
      expect(mockRemovePurchaseListener).toHaveBeenCalled();
      expect(mockRemoveErrorListener).toHaveBeenCalled();
    });

    it('a sheet answered before the timeout does not reject later', async () => {
      jest.useFakeTimers();
      const pending = requestSubscription(REQUEST);
      await jest.advanceTimersByTimeAsync(0);
      purchaseListener?.({ ...HELD, store: 'google' });
      await expect(pending).resolves.toEqual(expect.objectContaining({ productId: 'yearly' }));

      await jest.advanceTimersByTimeAsync(PURCHASE_SHEET_TIMEOUT_MS);
      expect(mockRemovePurchaseListener).toHaveBeenCalledTimes(1);
    });
  });
});
