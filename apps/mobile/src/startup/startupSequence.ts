// App launch sequence (R-60). Step 1 is ads: consent + SDK init (≤ 30 s), then Adjust and the
// interstitial preload, which startAds() already does. Steps 2–3 (billing, paywall) and step 4
// (notifications) belong to later layers and hook in here.
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { startAdRevenueTracking } from '@/ads/revenue';
import { getAdsConfig } from '@/ads/adsConfig';
import { setInterstitialFlags } from '@/ads/interstitial';
import { startAds } from '@/ads/adsService';
import { useVipStore } from '@/premium/vipStore';
import { useUiStore } from '@/ui/uiStore';

// R-60 step 1 budget. Past it the app goes on without ads; a late init still turns ads on.
export const ADS_STARTUP_TIMEOUT_MS = 30_000;

let launchStarted = false;

// Resolves after `ms` or when `work` settles, whichever comes first. Never rejects: a failed
// init is already reported as a status by startAds, and the app must not wait on it.
function resolveWithin(work: Promise<unknown>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, ms);
  });
  return Promise.race([work.then(() => undefined, () => undefined), deadline]).finally(() => clearTimeout(timer));
}

// Revenue is listened to per ad unit (banner and interstitial have different ids). The module
// dedups repeat calls, so this stays correct even if the launch sequence ran twice.
function registerAdRevenueTracking(): void {
  const config = getAdsConfig();
  for (const adUnitId of [config?.bannerId, config?.interstitialId]) {
    if (adUnitId) startAdRevenueTracking(adUnitId);
  }
}

// Sets both consent flags: the interstitial policy and the banner (BannerHost reads the UI store).
function setConsentOpen(open: boolean): void {
  setInterstitialFlags({ consentOpen: open });
  useUiStore.getState().setConsentOpen(open);
}

// consentOpen is on for the whole consent flow, so the banner collapses and no interstitial shows.
// It is set off again even on timeout: the app must not stay locked out of ads by a stuck SDK.
async function runAdsStepOne(): Promise<void> {
  registerAdRevenueTracking();
  setConsentOpen(true);
  try {
    await resolveWithin(startAds(), ADS_STARTUP_TIMEOUT_MS);
  } finally {
    setConsentOpen(false);
  }
}

// Each call reads the stored VIP state and asks /v1/me. A failed call keeps the cached state.
function refreshVipStatus(): void {
  void useVipStore.getState().refresh();
}

// Runs once per app process. Guarded here because React may re-run the mount effect (StrictMode,
// Fast Refresh) while the module state survives.
function startLaunchOnce(): void {
  if (launchStarted) return;
  launchStarted = true;
  void runAdsStepOne();
  refreshVipStatus();
}

// Mounted once at the root. Launch work starts here, and VIP is re-read on every return to the foreground (R-45).
export function useStartupSequence(): void {
  useEffect(() => {
    startLaunchOnce();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshVipStatus();
    });
    return () => subscription.remove();
  }, []);
}

// Test-only: the launch guard is module state, so each test starts from a clean slate.
export function resetStartupSequenceForTests(): void {
  launchStarted = false;
}
