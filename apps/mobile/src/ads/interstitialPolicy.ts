const DEFAULT_GAP_MS = 90_000;
const ADS_USER_GAP_MS = 30_000;
const ADS_USER_DISMISSALS = 3;
const MIN_BACKGROUND_MS = 10_000;

const EXCLUDED_ROUTES = new Set(['onboarding', 'consent', 'paywall']);

export type InterstitialTrigger = { noInterstitial?: boolean } & (
  | { kind: 'navigation' | 'location-change' | 'paywall-dismissed-without-purchase' | 'tap' | 'drawer-toggle' }
  | { kind: 'foreground'; backgroundDurationMs: number; canOpenPaywall: boolean }
);

export type InterstitialContext = {
  route: string;
  adsEnabled: boolean;
  vipStatus: 'non-vip' | 'vip' | 'unknown';
  startupPaywallComplete: boolean;
  paywallOpen: boolean;
  consentOpen: boolean;
  fullScreenAdOpen: boolean;
  sheetOpen: boolean;
  externalActivity: boolean;
  paywallDismissalsWithoutPurchase: number;
  lastShownAtMs: number | null;
  nowMs: number;
};

function isEligibleTrigger(trigger: InterstitialTrigger, adsUser: boolean): boolean {
  if (trigger.noInterstitial) return false;

  switch (trigger.kind) {
    case 'navigation':
    case 'location-change':
    case 'paywall-dismissed-without-purchase':
      return true;
    case 'foreground':
      return !trigger.canOpenPaywall && trigger.backgroundDurationMs >= MIN_BACKGROUND_MS;
    case 'tap':
      return adsUser;
    case 'drawer-toggle':
      return false;
  }
}

export function shouldShowInterstitial(trigger: InterstitialTrigger, context: InterstitialContext): boolean {
  if (
    !context.adsEnabled || context.vipStatus !== 'non-vip' || !context.startupPaywallComplete ||
    context.paywallOpen || context.consentOpen || context.fullScreenAdOpen || context.sheetOpen ||
    context.externalActivity || context.route.split('/').some((segment) => EXCLUDED_ROUTES.has(segment))
  ) {
    return false;
  }

  const adsUser = context.paywallDismissalsWithoutPurchase >= ADS_USER_DISMISSALS;
  if (!isEligibleTrigger(trigger, adsUser)) return false;

  const gap = adsUser ? ADS_USER_GAP_MS : DEFAULT_GAP_MS;
  return context.lastShownAtMs === null || context.nowMs - context.lastShownAtMs >= gap;
}
