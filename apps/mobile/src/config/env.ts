import Constants from 'expo-constants';

// Typed reader for app env. Names follow SPECIFICATIONS.md R-70 and docs/MONETIZATION_PLAYBOOK.md §1.2.
// Every variable is optional: a missing or blank value turns its feature off (see the "If missing" column in
// the playbook) and never crashes the app.

export type AdjustEnvironment = 'production' | 'sandbox';

export type EnvSource = Readonly<Record<string, string | undefined>>;

export type AppEnv = Readonly<{
  apiUrl?: string;
  googleWebClientId?: string;
  max: Readonly<{
    bannerId?: string;
    interstitialId?: string;
    rewardedId?: string;
    nativeId?: string;
    mrecId?: string;
    appOpenId?: string;
    testDeviceIds: readonly string[];
  }>;
  adjust: Readonly<{
    appToken?: string;
    purchaseEventToken?: string;
    environment?: AdjustEnvironment;
  }>;
  subscriptions: Readonly<{
    weeklyId?: string;
    yearlyId?: string;
    monthlyId?: string;
  }>;
}>;

const trimmedOrUndefined = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

// Comma-separated list (test device GAIDs). Blank entries are dropped so "a, ,b" yields ["a", "b"].
const parseCommaList = (value: string | undefined): string[] =>
  (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

// Anything other than the two playbook values is treated as unset, so a typo cannot send store builds to sandbox.
const parseAdjustEnvironment = (value: string | undefined): AdjustEnvironment | undefined => {
  const cleaned = trimmedOrUndefined(value);
  return cleaned === 'production' || cleaned === 'sandbox' ? cleaned : undefined;
};

/** Pure: maps raw env values to the typed config. Tests pass their own source; the app passes `appEnvSource`. */
export const readAppEnv = (source: EnvSource): AppEnv => ({
  apiUrl: trimmedOrUndefined(source.EXPO_PUBLIC_API_URL),
  googleWebClientId: trimmedOrUndefined(source.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID),
  max: {
    bannerId: trimmedOrUndefined(source.EXPO_PUBLIC_MAX_ANDROID_BANNER_ID),
    interstitialId: trimmedOrUndefined(source.EXPO_PUBLIC_MAX_ANDROID_INTERSTITIAL_ID),
    rewardedId: trimmedOrUndefined(source.EXPO_PUBLIC_MAX_ANDROID_REWARDED_ID),
    nativeId: trimmedOrUndefined(source.EXPO_PUBLIC_MAX_ANDROID_NATIVE_ID),
    mrecId: trimmedOrUndefined(source.EXPO_PUBLIC_MAX_ANDROID_MREC_ID),
    appOpenId: trimmedOrUndefined(source.EXPO_PUBLIC_MAX_ANDROID_APP_OPEN_ID),
    testDeviceIds: parseCommaList(source.EXPO_PUBLIC_MAX_TEST_DEVICE_IDS),
  },
  adjust: {
    appToken: trimmedOrUndefined(source.EXPO_PUBLIC_ADJUST_APP_TOKEN),
    purchaseEventToken: trimmedOrUndefined(source.EXPO_PUBLIC_ADJUST_PURCHASE_EVENT_TOKEN),
    environment: parseAdjustEnvironment(source.EXPO_PUBLIC_ADJUST_ENVIRONMENT),
  },
  subscriptions: {
    weeklyId: trimmedOrUndefined(source.EXPO_PUBLIC_SUB_WEEKLY_ID),
    yearlyId: trimmedOrUndefined(source.EXPO_PUBLIC_SUB_YEARLY_ID),
    monthlyId: trimmedOrUndefined(source.EXPO_PUBLIC_SUB_MONTHLY_ID),
  },
});

// Each EXPO_PUBLIC_* must be written out literally: Expo inlines only `process.env.EXPO_PUBLIC_X` references,
// so a dynamic `process.env[name]` lookup would read undefined in the bundle.
const appEnvSource: EnvSource = {
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
  EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  EXPO_PUBLIC_MAX_ANDROID_BANNER_ID: process.env.EXPO_PUBLIC_MAX_ANDROID_BANNER_ID,
  EXPO_PUBLIC_MAX_ANDROID_INTERSTITIAL_ID: process.env.EXPO_PUBLIC_MAX_ANDROID_INTERSTITIAL_ID,
  EXPO_PUBLIC_MAX_ANDROID_REWARDED_ID: process.env.EXPO_PUBLIC_MAX_ANDROID_REWARDED_ID,
  EXPO_PUBLIC_MAX_ANDROID_NATIVE_ID: process.env.EXPO_PUBLIC_MAX_ANDROID_NATIVE_ID,
  EXPO_PUBLIC_MAX_ANDROID_MREC_ID: process.env.EXPO_PUBLIC_MAX_ANDROID_MREC_ID,
  EXPO_PUBLIC_MAX_ANDROID_APP_OPEN_ID: process.env.EXPO_PUBLIC_MAX_ANDROID_APP_OPEN_ID,
  EXPO_PUBLIC_MAX_TEST_DEVICE_IDS: process.env.EXPO_PUBLIC_MAX_TEST_DEVICE_IDS,
  EXPO_PUBLIC_ADJUST_APP_TOKEN: process.env.EXPO_PUBLIC_ADJUST_APP_TOKEN,
  EXPO_PUBLIC_ADJUST_PURCHASE_EVENT_TOKEN: process.env.EXPO_PUBLIC_ADJUST_PURCHASE_EVENT_TOKEN,
  EXPO_PUBLIC_ADJUST_ENVIRONMENT: process.env.EXPO_PUBLIC_ADJUST_ENVIRONMENT,
  EXPO_PUBLIC_SUB_WEEKLY_ID: process.env.EXPO_PUBLIC_SUB_WEEKLY_ID,
  EXPO_PUBLIC_SUB_YEARLY_ID: process.env.EXPO_PUBLIC_SUB_YEARLY_ID,
  EXPO_PUBLIC_SUB_MONTHLY_ID: process.env.EXPO_PUBLIC_SUB_MONTHLY_ID,
};

export const appEnv: AppEnv = readAppEnv(appEnvSource);

/**
 * Pure: reads the MAX SDK key from the `extra` block of app.config.ts. It is build-time only (not EXPO_PUBLIC_*),
 * so it is not meant for bundle-time inlining. Undefined means no ads at all.
 */
export const readApplovinSdkKey = (extra: Readonly<Record<string, unknown>> | undefined): string | undefined => {
  const key = extra?.applovinSdkKey;
  return typeof key === 'string' ? trimmedOrUndefined(key) : undefined;
};

export const applovinSdkKey = readApplovinSdkKey(Constants.expoConfig?.extra);

/** Playbook: either weekly or yearly missing → billing and paywall off. Monthly is optional. */
export const isBillingConfigured = (env: AppEnv): boolean =>
  env.subscriptions.weeklyId !== undefined && env.subscriptions.yearlyId !== undefined;
