import { shouldShowInterstitial, type InterstitialContext } from './interstitialPolicy';

const ready: InterstitialContext = {
  route: '/',
  adsEnabled: true,
  vipStatus: 'non-vip',
  startupPaywallComplete: true,
  paywallOpen: false,
  consentOpen: false,
  fullScreenAdOpen: false,
  sheetOpen: false,
  externalActivity: false,
  paywallDismissalsWithoutPurchase: 0,
  lastShownAtMs: null,
  nowMs: 120_000,
};

it.each(['navigation', 'location-change', 'paywall-dismissed-without-purchase'] as const)(
  'allows %s for the first ad',
  (kind) => {
    expect(shouldShowInterstitial({ kind }, ready)).toBe(true);
  },
);

it.each([89_000, 89_999, 90_000])('uses the 90 second gap at %d ms for regular users', (elapsed) => {
  expect(shouldShowInterstitial({ kind: 'navigation' }, {
    ...ready,
    lastShownAtMs: ready.nowMs - elapsed,
  })).toBe(elapsed === 90_000);
});

it.each([29_999, 30_000])('uses the 30 second gap at %d ms for ads users', (elapsed) => {
  expect(shouldShowInterstitial({ kind: 'tap' }, {
    ...ready,
    paywallDismissalsWithoutPurchase: 3,
    lastShownAtMs: ready.nowMs - elapsed,
  })).toBe(elapsed === 30_000);
});

it('uses the ads-user gap for regular triggers once the threshold is met', () => {
  expect(shouldShowInterstitial({ kind: 'location-change' }, {
    ...ready,
    paywallDismissalsWithoutPurchase: 3,
    lastShownAtMs: ready.nowMs - 30_000,
  })).toBe(true);
});

it('does not treat an ordinary tap as a trigger before three dismissals', () => {
  expect(shouldShowInterstitial({ kind: 'tap' }, {
    ...ready,
    paywallDismissalsWithoutPurchase: 2,
  })).toBe(false);
});

it.each([9_999, 10_000])('checks the background duration at %d ms', (backgroundDurationMs) => {
  expect(shouldShowInterstitial({ kind: 'foreground', backgroundDurationMs, canOpenPaywall: false }, ready))
    .toBe(backgroundDurationMs === 10_000);
});

it('gives paywall priority when returning from the background', () => {
  expect(shouldShowInterstitial({ kind: 'foreground', backgroundDurationMs: 10_000, canOpenPaywall: true }, ready))
    .toBe(false);
});

const blockedContexts: [string, Partial<InterstitialContext>][] = [
  ['onboarding route', { route: '/onboarding' }],
  ['consent route', { route: 'consent' }],
  ['paywall route', { route: '/paywall' }],
  ['ads disabled', { adsEnabled: false }],
  ['VIP', { vipStatus: 'vip' }],
  ['unknown VIP', { vipStatus: 'unknown' }],
  ['startup paywall step pending', { startupPaywallComplete: false }],
  ['paywall overlay', { paywallOpen: true }],
  ['consent overlay', { consentOpen: true }],
  ['another full-screen ad', { fullScreenAdOpen: true }],
  ['sheet open', { sheetOpen: true }],
  ['external activity', { externalActivity: true }],
];

it.each(blockedContexts)('blocks eligible triggers during %s', (_reason, overrides) => {
  expect(shouldShowInterstitial({ kind: 'navigation' }, { ...ready, ...overrides })).toBe(false);
});

it('blocks a foreground trigger on return from an external activity', () => {
  expect(shouldShowInterstitial({ kind: 'foreground', backgroundDurationMs: 60_000, canOpenPaywall: false }, {
    ...ready,
    externalActivity: true,
  })).toBe(false);
});

it.each(['tap', 'navigation'] as const)('honors noInterstitial for %s from an exempt button', (kind) => {
  expect(shouldShowInterstitial({ kind, noInterstitial: true }, {
    ...ready,
    paywallDismissalsWithoutPurchase: 3,
  })).toBe(false);
});

it.each([0, 3])('never treats opening or closing the drawer as a trigger (%d dismissals)', (dismissals) => {
  expect(shouldShowInterstitial({ kind: 'drawer-toggle' }, {
    ...ready,
    paywallDismissalsWithoutPurchase: dismissals,
  })).toBe(false);
});
