import { shouldOpenPaywall, type PaywallContext, type PaywallTrigger } from './paywallTriggers';

const ELIGIBLE_CONTEXT: PaywallContext = {
  launchState: 'ready',
  billingEnabled: true,
  vipStatus: 'non-vip',
  externalActivity: false,
  fullScreenAdOpen: false,
  sheetOpen: false,
};

const STARTUP: PaywallTrigger = { kind: 'startup' };
const FOREGROUND: PaywallTrigger = { kind: 'foreground', backgroundDurationMs: 10_000 };

describe('automatic paywall triggers', () => {
  it('opens at startup step 3 for a returning user', () => {
    expect(shouldOpenPaywall(STARTUP, ELIGIBLE_CONTEXT)).toBe(true);
  });

  it('defers first-launch startup until the user finishes onboarding and reaches Home', () => {
    expect(shouldOpenPaywall(STARTUP, { ...ELIGIBLE_CONTEXT, launchState: 'onboarding' })).toBe(false);
    expect(shouldOpenPaywall(STARTUP, { ...ELIGIBLE_CONTEXT, launchState: 'awaiting-home' })).toBe(false);
    expect(shouldOpenPaywall(STARTUP, { ...ELIGIBLE_CONTEXT, launchState: 'ready' })).toBe(true);
  });

  it.each([
    { backgroundDurationMs: 9_999, expected: false },
    { backgroundDurationMs: 10_000, expected: true },
    { backgroundDurationMs: 10_001, expected: true },
  ])('returns $expected after $backgroundDurationMs ms in the background', ({ backgroundDurationMs, expected }) => {
    expect(shouldOpenPaywall({ kind: 'foreground', backgroundDurationMs }, ELIGIBLE_CONTEXT)).toBe(expected);
  });

  it('allows consecutive qualifying returns without a cooldown after opening', () => {
    expect(shouldOpenPaywall(STARTUP, ELIGIBLE_CONTEXT)).toBe(true);
    expect(shouldOpenPaywall(FOREGROUND, ELIGIBLE_CONTEXT)).toBe(true);
    expect(shouldOpenPaywall(FOREGROUND, ELIGIBLE_CONTEXT)).toBe(true);
  });

  const blockedCases: [string, Partial<PaywallContext>][] = [
    ['an external activity', { externalActivity: true }],
    ['a full-screen ad is open', { fullScreenAdOpen: true }],
    ['a sheet is open', { sheetOpen: true }],
    ['the user is VIP', { vipStatus: 'vip' }],
    ['VIP status is unknown', { vipStatus: 'unknown' }],
    ['billing is off', { billingEnabled: false }],
    ['onboarding is in progress', { launchState: 'onboarding' }],
    ['the first launch is waiting for Home', { launchState: 'awaiting-home' }],
  ];

  describe.each([STARTUP, FOREGROUND])('$kind', (trigger) => {
    it.each(blockedCases)('blocks the paywall when %s', (_reason, blockedContext) => {
      expect(shouldOpenPaywall(trigger, { ...ELIGIBLE_CONTEXT, ...blockedContext })).toBe(false);
    });
  });

  it.each(['Rating', 'In-App Review', 'Share'])('blocks a qualifying return from %s', () => {
    // The external-activity tracker reports each of these flows the same way to the policy (R-25).
    expect(shouldOpenPaywall(FOREGROUND, { ...ELIGIBLE_CONTEXT, externalActivity: true })).toBe(false);
  });
});
