import { NativeModules, TurboModuleRegistry } from 'react-native';
import { getApps } from '@react-native-firebase/app';
import { getAnalytics } from '@react-native-firebase/analytics';
import * as crashlytics from '@react-native-firebase/crashlytics';
import { Adjust, AdjustAdRevenue, AdjustEvent } from 'react-native-adjust';

import { logAdImpression, recordError, trackAdRevenue, trackPurchase } from './analytics';

const mockLogEvent = jest.fn<Promise<void>, [string, unknown]>().mockResolvedValue(undefined);

jest.mock('react-native', () => ({
  NativeModules: { Adjust: {} },
  TurboModuleRegistry: { get: jest.fn(() => ({})) },
}));
jest.mock('@/config/env', () => ({
  appEnv: { adjust: { appToken: 'adjust-app-token', purchaseEventToken: 'purchase-event-token' } },
}));
jest.mock('@react-native-firebase/app', () => ({
  getApps: jest.fn(() => [{ name: '[DEFAULT]' }]),
}));
jest.mock('@react-native-firebase/analytics', () => ({
  getAnalytics: jest.fn(() => ({ logEvent: mockLogEvent })),
}));
jest.mock('@react-native-firebase/crashlytics', () => ({
  getCrashlytics: jest.fn(() => 'crashlytics-instance'),
  recordError: jest.fn(),
}));
jest.mock('react-native-adjust', () => ({
  Adjust: { trackAdRevenue: jest.fn(), trackEvent: jest.fn() },
  AdjustAdRevenue: jest.fn().mockImplementation(() => ({
    setRevenue: jest.fn(),
    setAdRevenueNetwork: jest.fn(),
    setAdRevenueUnit: jest.fn(),
    setAdRevenuePlacement: jest.fn(),
  })),
  AdjustEvent: jest.fn(),
}));

const impression = {
  revenue: 0.0123,
  adFormat: 'INTER',
  adUnitId: 'max-ad-unit',
  networkName: 'ad-network',
  placement: 'home',
};

beforeEach(() => jest.clearAllMocks());

it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])('skips invalid revenue %s', async (revenue) => {
  await logAdImpression({ ...impression, revenue });
  trackAdRevenue({ ...impression, revenue });
  expect(mockLogEvent).not.toHaveBeenCalled();
  expect(Adjust.trackAdRevenue).not.toHaveBeenCalled();
});

it('sends paid MAX impressions to Firebase and Adjust with USD revenue', async () => {
  await logAdImpression(impression);
  trackAdRevenue(impression);

  expect(mockLogEvent).toHaveBeenCalledTimes(1);
  expect(getAnalytics).toHaveBeenCalledWith({ name: '[DEFAULT]' });
  expect(mockLogEvent).toHaveBeenCalledWith('ad_impression', {
    ad_platform: 'AppLovin',
    ad_source: 'ad-network',
    ad_format: 'INTER',
    ad_unit_name: 'max-ad-unit',
    currency: 'USD',
    value: impression.revenue,
  });

  expect(AdjustAdRevenue).toHaveBeenCalledWith('applovin_max_sdk');
  const event = jest.mocked(AdjustAdRevenue).mock.results[0]?.value;
  expect(event.setRevenue).toHaveBeenCalledWith(impression.revenue, 'USD');
  expect(event.setAdRevenueNetwork).toHaveBeenCalledWith('ad-network');
  expect(event.setAdRevenueUnit).toHaveBeenCalledWith('max-ad-unit');
  expect(event.setAdRevenuePlacement).toHaveBeenCalledWith('home');
  expect(Adjust.trackAdRevenue).toHaveBeenCalledTimes(1);
  expect(Adjust.trackAdRevenue).toHaveBeenCalledWith(event);
});

it('returns Firebase failures to the caller', async () => {
  const error = new Error('Firebase unavailable');
  mockLogEvent.mockRejectedValueOnce(error);
  await expect(logAdImpression(impression)).rejects.toBe(error);
});

it('tracks Aj_Purchase only for a first purchase', () => {
  trackPurchase(false);
  expect(Adjust.trackEvent).not.toHaveBeenCalled();

  trackPurchase(true);
  expect(AdjustEvent).toHaveBeenCalledWith('purchase-event-token');
  expect(Adjust.trackEvent).toHaveBeenCalledTimes(1);
  expect(Adjust.trackEvent).toHaveBeenCalledWith(jest.mocked(AdjustEvent).mock.instances[0]);
});

it('forwards nonfatal errors to Crashlytics', () => {
  const error = new Error('fixture error');
  recordError(error);
  expect(crashlytics.recordError).toHaveBeenCalledWith(
    jest.mocked(crashlytics.getCrashlytics).mock.results[0]?.value,
    error,
  );
});

it('skips reporting when native modules are unavailable', async () => {
  jest.mocked(TurboModuleRegistry.get).mockReturnValueOnce(null).mockReturnValueOnce(null);
  const adjustModule = NativeModules.Adjust;
  delete NativeModules.Adjust;
  try {
    await logAdImpression(impression);
    trackAdRevenue(impression);
    trackPurchase(true);
    recordError(new Error('fixture error'));

    expect(getApps).not.toHaveBeenCalled();
    expect(Adjust.trackAdRevenue).not.toHaveBeenCalled();
    expect(Adjust.trackEvent).not.toHaveBeenCalled();
  } finally {
    NativeModules.Adjust = adjustModule;
  }
});

it('skips Firebase reporting when the default Firebase app is unconfigured', async () => {
  jest.mocked(getApps).mockReturnValueOnce([]).mockReturnValueOnce([]);
  await logAdImpression(impression);
  recordError(new Error('fixture error'));
  expect(mockLogEvent).not.toHaveBeenCalled();
  expect(crashlytics.recordError).not.toHaveBeenCalled();
});
