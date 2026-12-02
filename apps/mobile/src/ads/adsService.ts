import { isRunningInExpoGo } from 'expo';
import { NativeModules, Platform } from 'react-native';

import { appEnv } from '@/config/env';
import { runExternal } from '@/lib/externalActivity';

import { dispatchAdEvent } from './adEvents';
import { getAdsConfig } from './adsConfig';
import {
  closeFullScreenAd,
  recoverFullScreenAdsOnReturn,
  trackFullScreenAd,
  useAdsStore,
  type AdsStatus,
  type ConsentRegion,
} from './adsStore';

type MaxSdk = typeof import('react-native-applovin-max');
type Interstitial = { sdk: MaxSdk['InterstitialAd']; adUnitId: string };
type StartResult = Extract<AdsStatus, 'disabled' | 'ready' | 'failed'>;

let startup: Promise<StartResult> | undefined;
let interstitial: Interstitial | undefined;
let showNativeDebugger: (() => void) | undefined;

function startAdjust(region: ConsentRegion): void {
  const { appToken, environment } = appEnv.adjust;
  if (!appToken || !NativeModules.Adjust) return;
  if (!__DEV__ && environment !== 'production') return;

  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Only load after consent and the native bridge check.
  const { Adjust, AdjustConfig, AdjustThirdPartySharing }: typeof import('react-native-adjust') = require('react-native-adjust');
  const config = new AdjustConfig(appToken, __DEV__ ? AdjustConfig.EnvironmentSandbox : AdjustConfig.EnvironmentProduction);
  if (region === 'other') {
    Adjust.initSdk(config);
    return;
  }

  config.disableGoogleAdIdReading();
  config.enableFirstSessionDelay();
  const sharing = new AdjustThirdPartySharing(false);
  sharing.addGranularOption('google_dma', 'eea', '1');
  sharing.addGranularOption('google_dma', 'ad_personalization', '0');
  sharing.addGranularOption('google_dma', 'ad_user_data', '0');
  Adjust.initSdk(config);
  Adjust.trackThirdPartySharing(sharing);
  Adjust.endFirstSessionDelay();
}

function listenToInterstitial(sdk: MaxSdk['InterstitialAd']): void {
  sdk.addAdLoadedEventListener(({ adUnitId }) => dispatchAdEvent({ type: 'loaded', adUnitId }));
  sdk.addAdLoadFailedEventListener(({ adUnitId, code }) => dispatchAdEvent({ type: 'loadFailed', adUnitId, code }));
  sdk.addAdDisplayedEventListener(({ adUnitId }) => {
    trackFullScreenAd(adUnitId);
    dispatchAdEvent({ type: 'displayed', adUnitId });
  });
  sdk.addAdFailedToDisplayEventListener(({ adUnitId, code }) => {
    closeFullScreenAd(adUnitId);
    dispatchAdEvent({ type: 'displayFailed', adUnitId, code });
  });
  sdk.addAdHiddenEventListener(({ adUnitId }) => {
    if (closeFullScreenAd(adUnitId)) dispatchAdEvent({ type: 'hidden', adUnitId });
  });
  sdk.addAdClickedEventListener(({ adUnitId }) => {
    void runExternal('ad-click', () => undefined);
    dispatchAdEvent({ type: 'clicked', adUnitId });
  });
  sdk.addAdRevenuePaidListener(({ adUnitId, adFormat, revenue, networkName, placement }) => {
    dispatchAdEvent({ type: 'revenuePaid', adUnitId, adFormat, revenue, networkName, placement });
  });
}

function finish(status: StartResult): StartResult {
  useAdsStore.setState({ status });
  return status;
}

async function initializeAds(): Promise<StartResult> {
  const config = getAdsConfig();
  if (Platform.OS !== 'android' || isRunningInExpoGo() || !config) return finish('disabled');

  useAdsStore.setState({ status: 'starting' });
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- The MAX module requires a native development or store build.
    const { AppLovinMAX, ConsentFlowUserGeography, InterstitialAd }: MaxSdk = require('react-native-applovin-max');
    AppLovinMAX.setTermsAndPrivacyPolicyFlowEnabled(true);
    AppLovinMAX.setPrivacyPolicyUrl(config.privacyPolicyUrl);
    AppLovinMAX.setTermsOfServiceUrl(config.termsOfServiceUrl);
    if (config.testDeviceIds.length > 0) {
      AppLovinMAX.setTestDeviceAdvertisingIds([...config.testDeviceIds]);
    }

    const { consentFlowUserGeography, isTestModeEnabled } = await AppLovinMAX.initialize(config.sdkKey);
    const region = consentFlowUserGeography === ConsentFlowUserGeography.OTHER ? 'other'
      : consentFlowUserGeography === ConsentFlowUserGeography.GDPR ? 'gdpr' : 'unknown';
    useAdsStore.setState({ consentRegion: region });
    try {
      startAdjust(region);
    } catch {
      console.warn('Adjust could not start.');
    }

    if (config.interstitialId && (!__DEV__ || isTestModeEnabled)) {
      const current = { sdk: InterstitialAd, adUnitId: config.interstitialId };
      listenToInterstitial(InterstitialAd);
      recoverFullScreenAdsOnReturn((adUnitId) => dispatchAdEvent({ type: 'hidden', adUnitId }));
      interstitial = current;
      preloadInterstitial();
    }
    if (__DEV__) showNativeDebugger = () => AppLovinMAX.showMediationDebugger();
    return finish('ready');
  } catch {
    interstitial = undefined;
    return finish('failed');
  }
}

export function startAds(): Promise<StartResult> {
  startup ??= Promise.resolve().then(initializeAds);
  return startup;
}

export async function openMediationDebugger(): Promise<boolean> {
  if (!__DEV__) return false;
  try {
    if ((await startAds()) !== 'ready' || !showNativeDebugger) return false;
    showNativeDebugger();
    return true;
  } catch {
    return false;
  }
}

export function preloadInterstitial(): void {
  if (interstitial) interstitial.sdk.loadAd(interstitial.adUnitId);
}

export async function isInterstitialReady(): Promise<boolean> {
  return interstitial ? interstitial.sdk.isAdReady(interstitial.adUnitId) : false;
}

export function showInterstitial(placement?: string): boolean {
  if (!interstitial || useAdsStore.getState().fullScreenAdShowing) return false;
  const { sdk, adUnitId } = interstitial;
  if (!trackFullScreenAd(adUnitId)) return false;
  try {
    sdk.showAd(adUnitId, placement);
    return true;
  } catch {
    closeFullScreenAd(adUnitId);
    return false;
  }
}
