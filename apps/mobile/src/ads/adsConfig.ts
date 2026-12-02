import Constants from 'expo-constants';

import { appEnv, applovinSdkKey } from '@/config/env';

function httpsUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value.trim());
    if (url.protocol === 'https:' && url.hostname && !url.username && !url.password) {
      return url.href;
    }
  } catch {
    return undefined;
  }
}

export function getAdsConfig() {
  const extra = Constants.expoConfig?.extra;
  const privacyPolicyUrl = httpsUrl(extra?.applovinPrivacyPolicyUrl);
  const termsOfServiceUrl = httpsUrl(extra?.applovinTermsOfServiceUrl);
  const { bannerId, interstitialId, testDeviceIds } = appEnv.max;
  if (!applovinSdkKey || !privacyPolicyUrl || !termsOfServiceUrl || (!bannerId && !interstitialId)) {
    return undefined;
  }
  return {
    sdkKey: applovinSdkKey,
    privacyPolicyUrl,
    termsOfServiceUrl,
    bannerId,
    interstitialId,
    testDeviceIds: __DEV__ ? testDeviceIds : [],
  };
}
