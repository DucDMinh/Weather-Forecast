import { Platform } from 'react-native';

import type { AppEnv } from '@/config/env';

import { connectBilling, fetchSubscriptions, getHeldPurchases } from './billingSdk';

let mockSubscriptions: AppEnv['subscriptions'];
const mockIsRunningInExpoGo = jest.fn<boolean, []>();
const mockInitConnection = jest.fn<Promise<boolean>, []>();
const mockFetchProducts = jest.fn();
const mockGetAvailablePurchases = jest.fn();

jest.mock('expo', () => ({
  ...jest.requireActual<object>('expo'),
  isRunningInExpoGo: () => mockIsRunningInExpoGo(),
}));

jest.mock('react-native-iap', () => ({
  initConnection: () => mockInitConnection(),
  fetchProducts: (request: unknown) => mockFetchProducts(request),
  getAvailablePurchases: (options: unknown) => mockGetAvailablePurchases(options),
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
