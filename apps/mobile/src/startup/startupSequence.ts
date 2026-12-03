// App launch sequence (R-60). Steps run in order: 1 ads (consent + SDK init, ≤ 30 s), 2 billing connect
// and Play prices (≤ 15 s), then reconcile of held purchases, then 3 the startup paywall. Running them in
// order keeps the paywall from opening over the consent UI or before VIP is known.
// startupPaywallComplete is set after step 3 in every outcome, so a stalled launch cannot keep ads off
// for the whole session: no interstitial shows before it (R-42), but a hang releases it after the budgets.
import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Alert, AppState } from 'react-native';

import { getAdsConfig } from '@/ads/adsConfig';
import { startAds } from '@/ads/adsService';
import { setInterstitialFlags } from '@/ads/interstitial';
import { startAdRevenueTracking } from '@/ads/revenue';
import { reconcileOnAppOpen, reconcileOnForeground } from '@/billing/billingRuntime';
import { connectBilling } from '@/billing/billingSdk';
import { loadPlaySubscriptions } from '@/billing/purchasePort';
import i18n from '@/i18n';
import { shouldOpenPaywall } from '@/premium/paywallTriggers';
import {
  markStartupPaywallStepDone,
  readPaywallContext,
  resetStartupPaywallGateForTests,
} from '@/premium/usePaywallTriggers';
import { useVipStore } from '@/premium/vipStore';
import { requestPushPermission } from '@/push/push';
import { markPushPermissionStepDone } from '@/push/usePushSync';
import { useSettingsStore } from '@/settings/store';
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
// Every other case is a silent skip. Returns whether the paywall was pushed.
function runStartupPaywallStep(): boolean {
  if (!shouldOpenPaywall({ kind: 'startup' }, readPaywallContext())) return false;
  router.push('/paywall');
  return true;
}

// Step 4 (R-61, Decision 63): the one-time notification dialog. It must not open over the paywall, so when
// the paywall was pushed the step waits until the user leaves /paywall (useStartupPaywallExit). It also waits
// for onboarding to finish on a fresh install, so the dialog never lands on top of it.
let pushStepWaitsForPaywall = false;

function runPushPermissionStep(paywallOpened: boolean): void {
  if (paywallOpened) {
    pushStepWaitsForPaywall = true;
    return;
  }
  startPushPermissionStep();
}

// Called when the route leaves /paywall. Starts step 4 only if it was waiting on that paywall.
export function releasePushAfterPaywall(): void {
  if (!pushStepWaitsForPaywall) return;
  pushStepWaitsForPaywall = false;
  startPushPermissionStep();
}

function startPushPermissionStep(): void {
  whenOnboardingDone(() => {
    void runPushPermissionOnce();
  });
}

// Sync stays locked until the step settles, so a failed prompt cannot leave it stuck: the finally always releases.
async function runPushPermissionOnce(): Promise<void> {
  try {
    await askForPushPermissionOnce();
  } catch (error) {
    console.warn('[push] startup permission step failed', error);
  } finally {
    markPushPermissionStepDone();
  }
}

// Asks at most once in the app's life; the flag is written before any dialog. A fresh OS grant is the user's
// answer → the switch goes on. A permission the OS had already granted is no answer yet, so the app asks in
// its own dialog first. Denied → the switch stays as it was; Settings can still turn notifications on.
async function askForPushPermissionOnce(): Promise<void> {
  const settings = useSettingsStore.getState();
  if (settings.notificationPromptAsked) return;
  const answer = await requestPushPermission(() => settings.setNotificationPromptAsked(true));
  if (answer === 'granted') {
    settings.setNotificationsEnabled(true);
  } else if (answer === 'already-granted') {
    await enableIfUserConfirms();
  }
}

// Only an explicit "Bật" turns notifications on (Decision 63). The sync registers the device afterwards,
// because the enabled change re-runs it once the step is released.
async function enableIfUserConfirms(): Promise<void> {
  if (useSettingsStore.getState().notificationsEnabled) return;
  if (await askToEnableNotifications()) {
    useSettingsStore.getState().setNotificationsEnabled(true);
  }
}

// The app's own confirmation dialog. Resolves on either button or on dismiss (back, tap outside), so the
// sync gate waiting on this step can never stay closed.
function askToEnableNotifications(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      i18n.t('enablePromptTitle', { ns: 'notifications' }),
      i18n.t('enablePromptBody', { ns: 'notifications' }),
      [
        {
          text: i18n.t('enablePromptDecline', { ns: 'notifications' }),
          style: 'cancel',
          onPress: () => resolve(false),
        },
        { text: i18n.t('enablePromptAccept', { ns: 'notifications' }), onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

// Onboarding can still run at launch on a fresh install; the callback runs once it is done.
function whenOnboardingDone(callback: () => void): void {
  if (useSettingsStore.getState().onboardingDone) {
    callback();
    return;
  }
  const unsubscribe = useSettingsStore.subscribe((state) => {
    if (!state.onboardingDone) return;
    unsubscribe();
    callback();
  });
}

// Mounted in the root layout: detects the paywall close by the pathname leaving /paywall.
export function useStartupPaywallExit(): void {
  const pathname = usePathname();
  const previousPathname = useRef(pathname);
  useEffect(() => {
    if (previousPathname.current === '/paywall' && pathname !== '/paywall') releasePushAfterPaywall();
    previousPathname.current = pathname;
  }, [pathname]);
}

// Steps 1 → 2 → reconcile → 3 → 4. The finally releases interstitials even when a step throws.
async function runLaunchSequence(): Promise<void> {
  let pushStepReached = false;
  try {
    await runAdsStepOne();
    await resolveWithin(connectBillingAndPrices(), BILLING_STARTUP_TIMEOUT_MS);
    await resolveWithin(reconcileOnAppOpen(), RECONCILE_STARTUP_TIMEOUT_MS);
    const paywallOpened = runStartupPaywallStep();
    pushStepReached = true;
    runPushPermissionStep(paywallOpened);
  } finally {
    setInterstitialFlags({ startupPaywallComplete: true });
    markStartupPaywallStepDone();
    // A throw before step 4 would keep sync locked for the whole session, so the fallback releases it here.
    if (!pushStepReached) markPushPermissionStepDone();
  }
}

// Runs once per app process. Guarded here because React may re-run the mount effect (StrictMode,
// Fast Refresh) while the module state survives.
function startLaunchOnce(): void {
  if (launchStarted) return;
  launchStarted = true;
  void runLaunchSequence().catch((error) => console.warn('[startup] launch sequence failed', error));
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
  pushStepWaitsForPaywall = false;
  resetStartupPaywallGateForTests();
}
