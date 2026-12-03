// Emits interstitial triggers from app-level events: route change, selected-location change, and
// return from background. Each emit goes through maybeShowThen, which owns every policy check.
import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { appEnv, isBillingConfigured } from '@/config/env';
import { isExternal } from '@/lib/externalActivity';
import { useLocationsStore } from '@/locations/store';
import { shouldOpenPaywall } from '@/premium/paywallTriggers';
import { selectVipStatus, useVipStore } from '@/premium/vipStore';
import { useSettingsStore } from '@/settings/store';
import { useUiStore } from '@/ui/uiStore';

import { useAdsStore } from './adsStore';
import { useDismissalsStore } from './dismissals';
import { maybeShowThen, setInterstitialFlags } from './interstitial';

const PAYWALL_ROUTE = '/paywall';
const noop = (): void => undefined;

// Set by notifyPaywallDismissedWithoutPurchase, read by the route effect. A module flag rather than
// store state so the route effect sees it in the same tick as the route change.
let paywallDismissalPending = false;

// Test-only: the pending flag is module state, so each test starts from a clean slate.
export function clearPaywallDismissalPendingForTests(): void {
  paywallDismissalPending = false;
}

// Paywall screen calls this after the user closes it without buying (R-43 count, R-42 trigger).
// The R-42 trigger is deferred to the next route change away from /paywall: while the paywall is
// still the route the policy refuses it, and firing on that same change as `navigation` would show
// two ads for one close.
export function notifyPaywallDismissedWithoutPurchase(): void {
  useDismissalsStore.getState().increment();
  paywallDismissalPending = true;
}

export function useInterstitialTriggers(): void {
  useVipStatusSync();
  useDismissalResetOnVip();
  useDismissalCountSync();
  useRouteTrigger();
  useLocationTrigger();
  useForegroundTrigger();
}

// VIP lapses or purchases must stop interstitials at once (R-45), so the flag follows the store.
function useVipStatusSync(): void {
  const vipStatus = useVipStore((state) => state.status);
  useEffect(() => {
    setInterstitialFlags({ vipStatus });
  }, [vipStatus]);
}

// R-43: the dismissal count is cleared once the user is VIP.
function useDismissalResetOnVip(): void {
  const vipActive = useVipStore((state) => selectVipStatus(state) === 'vip');
  useEffect(() => {
    if (vipActive) useDismissalsStore.getState().reset();
  }, [vipActive]);
}

function useDismissalCountSync(): void {
  const dismissals = useDismissalsStore((state) => state.paywallDismissalsWithoutPurchase);
  useEffect(() => {
    setInterstitialFlags({ paywallDismissalsWithoutPurchase: dismissals });
  }, [dismissals]);
}

// The route is recorded before any trigger can run, so the policy never sees a stale route.
function useRouteTrigger(): void {
  const pathname = usePathname();
  const previousPathname = useRef<string | null>(null);

  useEffect(() => {
    setInterstitialFlags({ route: pathname, paywallOpen: pathname === PAYWALL_ROUTE });
    const previous = previousPathname.current;
    previousPathname.current = pathname;
    if (previous === null || previous === pathname) return;

    if (paywallDismissalPending && pathname !== PAYWALL_ROUTE) {
      // One-shot: cleared on the first change away from the paywall, whatever the policy decides.
      paywallDismissalPending = false;
      maybeShowThen({ kind: 'paywall-dismissed-without-purchase' }, noop);
      return;
    }
    maybeShowThen({ kind: 'navigation' }, noop);
  }, [pathname]);
}

function useLocationTrigger(): void {
  const selectedId = useLocationsStore((state) => state.selectedId);
  const previousSelectedId = useRef(selectedId);

  useEffect(() => {
    if (previousSelectedId.current === selectedId) return;
    previousSelectedId.current = selectedId;
    maybeShowThen({ kind: 'location-change' }, noop);
  }, [selectedId]);
}

// Measures how long the app was away; the policy decides whether that is long enough (>= 10 s).
function useForegroundTrigger(): void {
  useEffect(() => {
    let backgroundedAtMs: number | null = null;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') {
        backgroundedAtMs ??= Date.now();
        return;
      }
      if (state !== 'active' || backgroundedAtMs === null) return;
      const backgroundDurationMs = Date.now() - backgroundedAtMs;
      backgroundedAtMs = null;
      maybeShowThen(
        { kind: 'foreground', backgroundDurationMs, canOpenPaywall: canOpenPaywallOnReturn(backgroundDurationMs) },
        noop,
      );
    });
    return () => subscription.remove();
  }, []);
}

// R-42: on return the paywall wins when it can open; the interstitial only covers returns where it cannot.
// Read from stores at call time: this runs inside a long-lived AppState listener.
// `launchState` has no store of its own yet, so onboarding-done stands in for "ready".
function canOpenPaywallOnReturn(backgroundDurationMs: number): boolean {
  return shouldOpenPaywall(
    { kind: 'foreground', backgroundDurationMs },
    {
      launchState: useSettingsStore.getState().onboardingDone ? 'ready' : 'onboarding',
      billingEnabled: isBillingConfigured(appEnv),
      vipStatus: selectVipStatus(useVipStore.getState()),
      externalActivity: isExternal(),
      fullScreenAdOpen: useAdsStore.getState().fullScreenAdShowing,
      sheetOpen: useUiStore.getState().sheetOpen,
    },
  );
}
