import {
  isBillingConfigured,
  readApplovinSdkKey,
  readAppEnv,
  type EnvSource,
} from './env';

const fullSource: EnvSource = {
  EXPO_PUBLIC_API_URL: 'https://api.example.test',
  EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: 'web-client',
  EXPO_PUBLIC_MAX_ANDROID_BANNER_ID: 'banner-id',
  EXPO_PUBLIC_MAX_ANDROID_INTERSTITIAL_ID: 'interstitial-id',
  EXPO_PUBLIC_MAX_ANDROID_REWARDED_ID: 'rewarded-id',
  EXPO_PUBLIC_MAX_ANDROID_NATIVE_ID: 'native-id',
  EXPO_PUBLIC_MAX_ANDROID_MREC_ID: 'mrec-id',
  EXPO_PUBLIC_MAX_ANDROID_APP_OPEN_ID: 'app-open-id',
  EXPO_PUBLIC_MAX_TEST_DEVICE_IDS: 'gaid-1, gaid-2',
  EXPO_PUBLIC_ADJUST_APP_TOKEN: 'adjust-app',
  EXPO_PUBLIC_ADJUST_PURCHASE_EVENT_TOKEN: 'adjust-purchase',
  EXPO_PUBLIC_ADJUST_ENVIRONMENT: 'production',
  EXPO_PUBLIC_SUB_WEEKLY_ID: 'weekly',
  EXPO_PUBLIC_SUB_YEARLY_ID: 'yearly',
  EXPO_PUBLIC_SUB_MONTHLY_ID: 'monthly',
};

describe('readAppEnv', () => {
  it('reads every variable when present', () => {
    const env = readAppEnv(fullSource);

    expect(env.apiUrl).toBe('https://api.example.test');
    expect(env.googleWebClientId).toBe('web-client');
    expect(env.max).toEqual({
      bannerId: 'banner-id',
      interstitialId: 'interstitial-id',
      rewardedId: 'rewarded-id',
      nativeId: 'native-id',
      mrecId: 'mrec-id',
      appOpenId: 'app-open-id',
      testDeviceIds: ['gaid-1', 'gaid-2'],
    });
    expect(env.adjust).toEqual({
      appToken: 'adjust-app',
      purchaseEventToken: 'adjust-purchase',
      environment: 'production',
    });
    expect(env.subscriptions).toEqual({ weeklyId: 'weekly', yearlyId: 'yearly', monthlyId: 'monthly' });
  });

  it('leaves missing variables undefined without throwing', () => {
    const env = readAppEnv({});

    expect(env.apiUrl).toBeUndefined();
    expect(env.max.bannerId).toBeUndefined();
    expect(env.max.testDeviceIds).toEqual([]);
    expect(env.adjust).toEqual({ appToken: undefined, purchaseEventToken: undefined, environment: undefined });
    expect(env.subscriptions.monthlyId).toBeUndefined();
  });

  it('treats empty and whitespace-only values as missing', () => {
    const env = readAppEnv({
      EXPO_PUBLIC_MAX_ANDROID_BANNER_ID: '',
      EXPO_PUBLIC_API_URL: '   ',
      EXPO_PUBLIC_MAX_TEST_DEVICE_IDS: ' , ,',
    });

    expect(env.max.bannerId).toBeUndefined();
    expect(env.apiUrl).toBeUndefined();
    expect(env.max.testDeviceIds).toEqual([]);
  });

  it('trims surrounding whitespace from values', () => {
    expect(readAppEnv({ EXPO_PUBLIC_SUB_YEARLY_ID: '  yearly  ' }).subscriptions.yearlyId).toBe('yearly');
  });

  it('accepts only production or sandbox for the Adjust environment', () => {
    expect(readAppEnv({ EXPO_PUBLIC_ADJUST_ENVIRONMENT: 'sandbox' }).adjust.environment).toBe('sandbox');
    expect(readAppEnv({ EXPO_PUBLIC_ADJUST_ENVIRONMENT: 'prod' }).adjust.environment).toBeUndefined();
    expect(readAppEnv({ EXPO_PUBLIC_ADJUST_ENVIRONMENT: '' }).adjust.environment).toBeUndefined();
  });
});

describe('readApplovinSdkKey', () => {
  it('returns the trimmed key from extra', () => {
    expect(readApplovinSdkKey({ applovinSdkKey: ' key-value ' })).toBe('key-value');
  });

  it('returns undefined when the key is missing, blank, or not a string', () => {
    expect(readApplovinSdkKey(undefined)).toBeUndefined();
    expect(readApplovinSdkKey({})).toBeUndefined();
    expect(readApplovinSdkKey({ applovinSdkKey: '  ' })).toBeUndefined();
    expect(readApplovinSdkKey({ applovinSdkKey: 42 })).toBeUndefined();
  });
});

describe('isBillingConfigured', () => {
  it('requires both weekly and yearly product IDs', () => {
    expect(isBillingConfigured(readAppEnv(fullSource))).toBe(true);
    expect(isBillingConfigured(readAppEnv({ EXPO_PUBLIC_SUB_WEEKLY_ID: 'weekly' }))).toBe(false);
    expect(isBillingConfigured(readAppEnv({ EXPO_PUBLIC_SUB_YEARLY_ID: 'yearly' }))).toBe(false);
  });

  it('does not depend on the monthly plan', () => {
    const env = readAppEnv({ EXPO_PUBLIC_SUB_WEEKLY_ID: 'weekly', EXPO_PUBLIC_SUB_YEARLY_ID: 'yearly' });
    expect(isBillingConfigured(env)).toBe(true);
  });
});
