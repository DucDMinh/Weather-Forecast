// Runs the interstitial decision and, when it says yes, shows the ad before continuing.
// The decision is synchronous (playbook §5.4); `next` runs exactly once in every outcome.
import { isExternal } from '@/lib/externalActivity';
import { useUiStore } from '@/ui/uiStore';

import { getAdsConfig } from './adsConfig';
import { subscribeAdEvents } from './adEvents';
import { closeFullScreenAd, useAdsStore } from './adsStore';
import { showInterstitial } from './adsService';
import {
  shouldShowInterstitial,
  type InterstitialContext,
  type InterstitialTrigger,
} from './interstitialPolicy';

// If the SDK never reports the ad as displayed, stop waiting so the user's action still goes through.
const DISPLAY_TIMEOUT_MS = 10_000;

type InterstitialFlags = Pick<
  InterstitialContext,
  'route' | 'vipStatus' | 'startupPaywallComplete' | 'paywallOpen' | 'consentOpen' | 'paywallDismissalsWithoutPurchase'
>;

// Fail-closed defaults: until VIP, startup, paywall and consent state report in, no interstitial may show.
// Set by useInterstitialTriggers / the owning flows, so this module stays free of store and SDK imports.
let flags: InterstitialFlags = {
  route: '',
  vipStatus: 'unknown',
  startupPaywallComplete: false,
  paywallOpen: true,
  consentOpen: true,
  paywallDismissalsWithoutPurchase: 0,
};
let lastShownAtMs: number | null = null;

export function setInterstitialFlags(update: Partial<InterstitialFlags>): void {
  flags = { ...flags, ...update };
}

function buildContext(): InterstitialContext {
  const ads = useAdsStore.getState();
  return {
    ...flags,
    adsEnabled: ads.status === 'ready',
    fullScreenAdOpen: ads.fullScreenAdShowing,
    sheetOpen: useUiStore.getState().sheetOpen,
    externalActivity: isExternal(),
    lastShownAtMs,
    nowMs: Date.now(),
  };
}

export function maybeShowThen(trigger: InterstitialTrigger, next: () => void): void {
  if (!shouldShowInterstitial(trigger, buildContext())) {
    next();
    return;
  }
  showAdThen(next);
}

// Resolves `next` on the first of: ad hidden, ad failed to display, or no display within the timeout.
function showAdThen(next: () => void): void {
  const adUnitId = getAdsConfig()?.interstitialId;
  if (!adUnitId) {
    next();
    return;
  }

  let finished = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const finish = (): void => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    unsubscribe();
    next();
  };

  const unsubscribe = subscribeAdEvents(adUnitId, (event) => {
    if (event.type === 'displayed') {
      // Displayed: the ad may stay on screen for minutes, so the timeout must no longer apply.
      clearTimeout(timer);
    } else if (event.type === 'hidden' || event.type === 'displayFailed') {
      finish();
    }
  });
  timer = setTimeout(() => {
    // Release the tracked ad so the full-screen flag cannot stay stuck; a late `displayed` re-tracks it.
    closeFullScreenAd(adUnitId);
    finish();
  }, DISPLAY_TIMEOUT_MS);

  if (!showInterstitial()) {
    finish();
    return;
  }
  lastShownAtMs = Date.now();
}
