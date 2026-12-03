// App launch sequence (R-60). Steps run in order: 1 ads (consent + SDK init, ≤ 30 s), 2 billing connect
// and Play prices (≤ 15 s), then reconcile of held purchases, then 3 the startup paywall. Running them in
// order keeps the paywall from opening over the consent UI or before VIP is known.
// startupPaywallComplete is set after step 3 in every outcome, so a stalled launch cannot keep ads off
// for the whole session: no interstitial shows before it (R-42), but a hang releases it after the budgets.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { getAdsConfig } from '@/ads/adsConfig';
import { startAds } from '@/ads/adsService';
import { setInterstitialFlags } from '@/ads/interstitial';
import { startAdRevenueTracking } from '@/ads/revenue';
import { reconcileOnAppOpen, reconcileOnForeground } from '@/billing/billingRuntime';
import { connectBilling } from '@/billing/billingSdk';
import { loadPlaySubscriptions } from '@/billing/purchasePort';
import { shouldOpenPaywall } from '@/premium/paywallTriggers';
import {
  markStartupPaywallStepDone,
  readPaywallContext,
  resetStartupPaywallGateForTests,
} from '@/premium/usePaywallTriggers';
import { useVipStore } from '@/premium/vipStore';
import { useUiStore } from '@/ui/uiStore';

// R-60 step 1 budget. Past it the app goes on without ads; a late init still turns ads on.
export const ADS_STARTUP_TIMEOUT_MS = 30_000;
// R-60 step 2 budget for billing connect + Play prices. Past it the sequence moves on; billing keeps going.
export const BILLING_STARTUP_TIMEOUT_MS = 15_000;
// Reconcile can chain several 30 s Play/VIP gates, so the launch waits for it only this long.
export const RECONCILE_STARTUP_TIMEOUT_MS = 15_000;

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

// Step 2 part 1: connect to Play, then load the prices the paywall and held-purchase checks need.
async function connectBillingAndPrices(): Promise<void> {
  await connectBilling();
  await loadPlaySubscriptions();
}

// Each call reads the stored VIP state and asks /v1/me. A failed call keeps the cached state.
function refreshVipStatus(): void {
  void useVipStore.getState().refresh();
}

// Step 3 (R-24, R-42): the startup paywall opens only for a ready, non-VIP user with billing on.
// Every other case is a silent skip. The push does not wait for the user to close the paywall.
function runStartupPaywallStep(): void {
  if (shouldOpenPaywall({ kind: 'startup' }, readPaywallContext())) router.push('/paywall');
}

// Steps 1 → 2 → reconcile → 3. The finally releases interstitials even when a step throws.
async function runLaunchSequence(): Promise<void> {
  try {
    await runAdsStepOne();
    await resolveWithin(connectBillingAndPrices(), BILLING_STARTUP_TIMEOUT_MS);
    await resolveWithin(reconcileOnAppOpen(), RECONCILE_STARTUP_TIMEOUT_MS);
    runStartupPaywallStep();
  } finally {
    setInterstitialFlags({ startupPaywallComplete: true });
    markStartupPaywallStepDone();
  }
}

// Runs once per app process. Guarded here because React may re-run the mount effect (StrictMode,
// Fast Refresh) while the module state survives.
function startLaunchOnce(): void {
  if (launchStarted) return;
  launchStarted = true;
  void runLaunchSequence();
  refreshVipStatus();
}

// Mounted once at the root. Launch work starts here; on every return to the foreground VIP is re-read
// (R-45) and held purchases are reconciled (its own 24 h / backoff rules decide whether it actually runs).
export function useStartupSequence(): void {
  useEffect(() => {
    startLaunchOnce();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      refreshVipStatus();
      void reconcileOnForeground();
    });
    return () => subscription.remove();
  }, []);
}

// Test-only: the launch guard is module state, so each test starts from a clean slate.
export function resetStartupSequenceForTests(): void {
  launchStarted = false;
  resetStartupPaywallGateForTests();
}
