// Paywall triggers that are not the startup paywall (R-24, R-42): a return from background after
// at least 10 s. The policy is premium/paywallTriggers.ts; this file reads the stores and the route, then navigates.
import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { useAdsStore } from '@/ads/adsStore';
import { appEnv, isBillingConfigured } from '@/config/env';
import { isExternal } from '@/lib/externalActivity';
import { useSettingsStore } from '@/settings/store';
import { useUiStore } from '@/ui/uiStore';

import { shouldOpenPaywall, type PaywallContext } from './paywallTriggers';
import { selectVipStatus, useVipStore } from './vipStore';

const PAYWALL_ROUTE = '/paywall';

// Set when step 3 of the launch sequence has run. Until then a return from background must not open
// the paywall: it would stack on the startup paywall or land during the consent flow.
let startupStepDone = false;

export function markStartupPaywallStepDone(): void {
  startupStepDone = true;
}

// Test-only: the gate is module state, so each test starts from a clean slate.
export function resetStartupPaywallGateForTests(): void {
  startupStepDone = false;
}

// Read from the stores at call time: callers live in long-lived listeners and must not see stale values.
// `launchState` has no store of its own yet, so onboarding-done stands in for "ready".
export function readPaywallContext(): PaywallContext {
  return {
    launchState: useSettingsStore.getState().onboardingDone ? 'ready' : 'onboarding',
    billingEnabled: isBillingConfigured(appEnv),
    vipStatus: selectVipStatus(useVipStore.getState()),
    externalActivity: isExternal(),
    fullScreenAdOpen: useAdsStore.getState().fullScreenAdShowing,
    sheetOpen: useUiStore.getState().sheetOpen,
  };
}

// Mounted once at the root. Measures how long the app was away; the policy decides whether that is long enough.
export function usePaywallTriggers(): void {
  const pathname = usePathname();
  // Ref, so the long-lived AppState listener reads the current route without re-subscribing.
  const pathnameRef = useRef(pathname);
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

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
      openPaywallOnReturn(backgroundDurationMs, pathnameRef.current);
    });
    return () => subscription.remove();
  }, []);
}

// Never opens a second paywall: skipped while the startup step is pending or the paywall is already the route.
function openPaywallOnReturn(backgroundDurationMs: number, currentPathname: string): void {
  if (!startupStepDone || currentPathname === PAYWALL_ROUTE) return;
  if (shouldOpenPaywall({ kind: 'foreground', backgroundDurationMs }, readPaywallContext())) {
    router.push(PAYWALL_ROUTE);
  }
}
