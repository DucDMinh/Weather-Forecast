import AsyncStorage from '@react-native-async-storage/async-storage';

import { apiRequest } from '@/api/client';

import * as billingSdk from './billingSdk';
import {
  GATE_TIMEOUT_MS,
  LAST_RECONCILE_KEY,
  RECONCILE_BACKOFF_KEY,
  loadPlaySubscriptions,
  resetPlaySubscriptionCacheForTests,
  createPurchasePort,
  createReconcilePort,
} from './purchasePort';
import { verifyAndFinishPurchase } from './purchase';

// In-memory store: resetAllMocks below would wipe a jest.fn-based mock's implementations.
jest.mock('@react-native-async-storage/async-storage', () => {
  const entries = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: async (key: string) => entries.get(key) ?? null,
      setItem: async (key: string, value: string) => {
        entries.set(key, value);
      },
      removeItem: async (key: string) => {
        entries.delete(key);
      },
      clear: async () => {
        entries.clear();
      },
    },
  };
});
jest.mock('./billingSdk', () => ({
  fetchSubscriptions: jest.fn(),
  getHeldPurchases: jest.fn(),
  requestSubscription: jest.fn(),
  finishPurchase: jest.fn(),
}));
jest.mock('@/api/client', () => ({ ...jest.requireActual<object>('@/api/client'), apiRequest: jest.fn() }));
jest.mock('@/analytics/analytics', () => ({ trackPurchase: jest.fn(), recordError: jest.fn() }));
const mockSetVipFromVerify = jest.fn();
const mockRefresh = jest.fn();
jest.mock('@/premium/vipStore', () => ({
  useVipStore: { getState: () => ({ setVipFromVerify: mockSetVipFromVerify, refresh: mockRefresh }) },
}));

const sdk = jest.mocked(billingSdk);
const apiRequestMock = jest.mocked(apiRequest);

const YEARLY_PRODUCT = {
  id: 'yearly',
  platform: 'android',
  type: 'subs',
  displayPrice: '$19.99',
  subscriptionOffers: [{ offerTokenAndroid: 'offer-yearly' }],
};
const ACTIVE_VERIFY = {
  vip: { active: true, productId: 'yearly', expiresAt: 2_000_000_000, willRenew: true },
  firstPurchase: false,
};

beforeEach(async () => {
  jest.resetAllMocks();
  await AsyncStorage.clear();
  resetPlaySubscriptionCacheForTests();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('gate timeouts (reviewer m3)', () => {
  it('a held-purchase query that never settles fails with a transient error after the timeout', async () => {
    jest.useFakeTimers();
    sdk.fetchSubscriptions.mockResolvedValue([YEARLY_PRODUCT as never]);
    sdk.getHeldPurchases.mockReturnValue(new Promise(() => undefined));

    const pending = createPurchasePort().getHeldPurchases();
    const assertion = expect(pending).rejects.toThrow('timed out');
    await jest.advanceTimersByTimeAsync(GATE_TIMEOUT_MS);
    await assertion;
  });

  it('a hung Play finish frees the single-flight, so the next run verifies and finishes again', async () => {
    jest.useFakeTimers();
    sdk.fetchSubscriptions.mockResolvedValue([YEARLY_PRODUCT as never]);
    sdk.getHeldPurchases.mockResolvedValue([]);
    const port = createPurchasePort();
    // Explicit load: the price cache is module state and an earlier test may have filled it partially.
    await loadPlaySubscriptions();
    // Typed as the store's purchase so the generic port matches; only productId and token are used here.
    const purchase = { productId: 'yearly', purchaseToken: 'token-1' } as billingSdk.PlayPurchase;
    sdk.finishPurchase.mockReturnValueOnce(new Promise(() => undefined)).mockResolvedValueOnce(undefined);
    apiRequestMock.mockResolvedValue(ACTIVE_VERIFY);

    const first = verifyAndFinishPurchase(purchase, port);
    await jest.advanceTimersByTimeAsync(GATE_TIMEOUT_MS);
    await expect(first).resolves.toEqual({ status: 'retry-later' });

    await expect(verifyAndFinishPurchase(purchase, port)).resolves.toEqual({ status: 'verified' });
    expect(apiRequestMock).toHaveBeenCalledTimes(2);
  });

  it('a Play price query that never settles fails with a timeout', async () => {
    jest.useFakeTimers();
    sdk.fetchSubscriptions.mockReturnValue(new Promise(() => undefined));

    const assertion = expect(loadPlaySubscriptions()).rejects.toThrow('timed out');
    await jest.advanceTimersByTimeAsync(GATE_TIMEOUT_MS);
    await assertion;
  });

  it('a VIP refresh that never settles is released by the gate timeout', async () => {
    jest.useFakeTimers();
    mockRefresh.mockReturnValue(new Promise(() => undefined));

    const assertion = expect(createReconcilePort().refreshVip()).rejects.toThrow('timed out');
    await jest.advanceTimersByTimeAsync(GATE_TIMEOUT_MS);
    await assertion;
  });

  it('a VIP apply that never settles is released by the gate timeout (m5)', async () => {
    jest.useFakeTimers();
    mockSetVipFromVerify.mockReturnValue(new Promise(() => undefined));

    const assertion = expect(createPurchasePort().applyVerifiedVip(ACTIVE_VERIFY.vip)).rejects.toThrow('timed out');
    await jest.advanceTimersByTimeAsync(GATE_TIMEOUT_MS);
    await assertion;
  });
});

describe('price cache and offer token', () => {
  it('loads Play prices before the held query, so a held product has a known price', async () => {
    sdk.fetchSubscriptions.mockResolvedValue([YEARLY_PRODUCT as never]);
    sdk.getHeldPurchases.mockResolvedValue([]);
    const port = createPurchasePort();

    await port.getHeldPurchases();
    expect(port.hasKnownPrice('yearly')).toBe(true);
    expect(port.hasKnownPrice('monthly')).toBe(false);
  });

  it('passes the first offer token of the product to the Play sheet when the caller gives none', async () => {
    sdk.fetchSubscriptions.mockResolvedValue([YEARLY_PRODUCT as never]);
    sdk.requestSubscription.mockResolvedValue(null);

    await createPurchasePort().requestSubscription({ productId: 'yearly' });
    expect(sdk.requestSubscription).toHaveBeenCalledWith({ productId: 'yearly', offerToken: 'offer-yearly' });
  });

  it('prefers a free-trial offer over the base offer when choosing the token', async () => {
    const base = { offerTokenAndroid: 'base-offer', pricingPhasesAndroid: { pricingPhaseList: [{ priceAmountMicros: '19990000' }] } };
    const trial = { offerTokenAndroid: 'trial-offer', pricingPhasesAndroid: { pricingPhaseList: [{ priceAmountMicros: '0' }] } };
    // A product id no earlier test cached, so the offer lookup really loads these offers.
    sdk.fetchSubscriptions.mockResolvedValue([{ ...YEARLY_PRODUCT, id: 'annual', subscriptionOffers: [base, trial] } as never]);
    sdk.requestSubscription.mockResolvedValue(null);

    await createPurchasePort().requestSubscription({ productId: 'annual' });
    expect(sdk.requestSubscription).toHaveBeenCalledWith({ productId: 'annual', offerToken: 'trial-offer' });
  });

  it('rejects the purchase start when the product has no offer token', async () => {
    sdk.fetchSubscriptions.mockResolvedValue([{ ...YEARLY_PRODUCT, id: 'monthly', subscriptionOffers: [] } as never]);

    await expect(createPurchasePort().requestSubscription({ productId: 'monthly' })).rejects.toThrow(
      'No Play offer token',
    );
    expect(sdk.requestSubscription).not.toHaveBeenCalled();
  });
});

describe('reconcile persistence (separate keys)', () => {
  it('round-trips lastReconcileAt and clears it on null', async () => {
    const port = createReconcilePort();
    await port.writeLastReconcileAt(1_900_000_000_000);
    await expect(port.readLastReconcileAt()).resolves.toBe(1_900_000_000_000);
    await port.writeLastReconcileAt(null);
    await expect(port.readLastReconcileAt()).resolves.toBeNull();
    expect(await AsyncStorage.getItem(LAST_RECONCILE_KEY)).toBeNull();
  });

  it('round-trips the backoff under its own key and ignores a malformed value', async () => {
    const port = createReconcilePort();
    await port.writeBackoff({ failedAtMs: 1_000, intervalMs: 60_000 });
    await expect(port.readBackoff()).resolves.toEqual({ failedAtMs: 1_000, intervalMs: 60_000 });

    await AsyncStorage.setItem(RECONCILE_BACKOFF_KEY, '{"failedAtMs":"x"}');
    await expect(port.readBackoff()).resolves.toBeNull();
    await AsyncStorage.setItem(RECONCILE_BACKOFF_KEY, 'not json');
    await expect(port.readBackoff()).resolves.toBeNull();
  });
});
