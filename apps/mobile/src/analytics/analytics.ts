/* eslint-disable @typescript-eslint/no-require-imports -- Load native SDKs only after their availability checks. */
import { NativeModules, TurboModuleRegistry } from 'react-native';

import { appEnv } from '@/config/env';

type AdImpression = {
  revenue: number;
  adUnitId: string;
  adFormat: string;
  networkName: string;
  placement?: string | null;
};

const MAX_REVENUE_CURRENCY = 'USD';

const hasRevenue = (amount: number): boolean => Number.isFinite(amount) && amount > 0;

const getDefaultFirebaseApp = (moduleName: string) => {
  // Expo Go has no Firebase modules. A dev client can have them without a configured default app.
  if (!TurboModuleRegistry.get('NativeRNFBTurboApp') || !TurboModuleRegistry.get(moduleName)) {
    return undefined;
  }
  const firebase: typeof import('@react-native-firebase/app') = require('@react-native-firebase/app');
  return firebase.getApps().find((app) => app.name === '[DEFAULT]');
};

/** Sends one paid MAX impression to Firebase Analytics. */
export const logAdImpression = async (impression: AdImpression): Promise<void> => {
  if (!hasRevenue(impression.revenue)) return;
  const app = getDefaultFirebaseApp('NativeRNFBTurboAnalytics');
  if (!app) return;

  const analytics: typeof import('@react-native-firebase/analytics') = require('@react-native-firebase/analytics');
  // The standalone Firebase logEvent discards the SDK promise. Expose failures to the caller.
  await analytics.getAnalytics(app).logEvent('ad_impression', {
    ad_platform: 'AppLovin',
    ad_source: impression.networkName,
    ad_format: impression.adFormat,
    ad_unit_name: impression.adUnitId,
    currency: MAX_REVENUE_CURRENCY,
    value: impression.revenue,
  });
};

/** Sends one paid MAX impression to the Adjust SDK initialized by the consent flow. */
export const trackAdRevenue = (impression: AdImpression): void => {
  if (!hasRevenue(impression.revenue) || !appEnv.adjust.appToken || !NativeModules.Adjust) return;

  const { Adjust, AdjustAdRevenue }: typeof import('react-native-adjust') = require('react-native-adjust');
  const event = new AdjustAdRevenue('applovin_max_sdk');
  event.setRevenue(impression.revenue, MAX_REVENUE_CURRENCY);
  event.setAdRevenueNetwork(impression.networkName);
  event.setAdRevenueUnit(impression.adUnitId);
  if (impression.placement) event.setAdRevenuePlacement(impression.placement);
  Adjust.trackAdRevenue(event);
};

/** Reports the Play purchase only when the backend identifies the first verification. */
export const trackPurchase = (firstPurchase: boolean): void => {
  const { appToken, purchaseEventToken } = appEnv.adjust;
  if (!firstPurchase || !appToken || !purchaseEventToken || !NativeModules.Adjust) return;

  const { Adjust, AdjustEvent }: typeof import('react-native-adjust') = require('react-native-adjust');
  Adjust.trackEvent(new AdjustEvent(purchaseEventToken));
};

/** Sends a nonfatal error if Crashlytics is configured in the native client. */
export const recordError = (error: Error): void => {
  const app = getDefaultFirebaseApp('NativeRNFBTurboCrashlytics');
  if (!app) return;

  const crashlytics: typeof import('@react-native-firebase/crashlytics') = require('@react-native-firebase/crashlytics');
  crashlytics.recordError(crashlytics.getCrashlytics(app), error);
};
