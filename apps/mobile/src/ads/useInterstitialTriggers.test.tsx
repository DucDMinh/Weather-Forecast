import { renderHook, act } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { isBillingConfigured } from '@/config/env';
import { useSettingsStore } from '@/settings/store';
import { useVipStore } from '@/premium/vipStore';

import { useAdsStore } from './adsStore';
import { showInterstitial } from './adsService';
import { useDismissalsStore } from './dismissals';
import { setInterstitialFlags, maybeShowThen } from './interstitial';
import {
  clearPaywallDismissalPendingForTests,
  notifyPaywallDismissedWithoutPurchase,
  useInterstitialTriggers,
} from './useInterstitialTriggers';

let mockPathname = '/';

jest.mock('expo-router', () => ({ usePathname: () => mockPathname }));
jest.mock('@/config/env', () => ({ appEnv: {}, isBillingConfigured: jest.fn(() => true) }));
jest.mock('./adsConfig', () => ({ getAdsConfig: () => ({ interstitialId: 'interstitial-unit' }) }));
jest.mock('./adsService', () => ({ showInterstitial: jest.fn(() => true) }));
jest.mock('@/lib/externalActivity', () => ({ isExternal: () => false }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// Spy on maybeShowThen while keeping the real decision, so the trigger kind the hook emits is observable.
jest.mock('./interstitial', () => {
  const actual = jest.requireActual('./interstitial');
  return {
    ...actual,
    maybeShowThen: jest.fn((trigger: unknown, next: () => void) => actual.maybeShowThen(trigger, next)),
  };
});

const mockShowInterstitial = jest.mocked(showInterstitial);
const mockMaybeShowThen = jest.mocked(maybeShowThen);

let clockMs = 10_000_000;

function readyForAds(): void {
  useAdsStore.setState({ status: 'ready', fullScreenAdShowing: false });
  useSettingsStore.setState({ onboardingDone: true });
  useVipStore.setState({ status: 'non-vip', vip: { active: false } });
  setInterstitialFlags({ startupPaywallComplete: true, consentOpen: false, vipStatus: 'non-vip' });
}

function setClockMs(ms: number): void {
  clockMs = ms;
  jest.setSystemTime(clockMs);
}

// Kinds of the triggers the hook has emitted since the test started, in order.
function emittedTriggerKinds(): string[] {
  return mockMaybeShowThen.mock.calls.map(([trigger]) => trigger.kind);
}

beforeEach(() => {
  jest.useFakeTimers();
  // The interstitial gap is module state, so every test starts well after the previous one.
  setClockMs(clockMs + 3_600_000);
  mockShowInterstitial.mockReset().mockReturnValue(true);
  mockMaybeShowThen.mockClear();
  clearPaywallDismissalPendingForTests();
  mockPathname = '/';
  useDismissalsStore.setState({ paywallDismissalsWithoutPurchase: 0, sessionDelta: 0, resetThisSession: false });
  setInterstitialFlags({ paywallDismissalsWithoutPurchase: 0, paywallOpen: false, route: '/' });
  jest.mocked(isBillingConfigured).mockReturnValue(true);
  readyForAds();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('paywall dismissed without purchase (R-42)', () => {
  it('emits the paywall-dismissed trigger once on the first route change away from /paywall, not navigation', async () => {
    mockPathname = '/paywall';
    const { rerender } = await renderHook(() => useInterstitialTriggers());
    notifyPaywallDismissedWithoutPurchase();

    await act(async () => rerender({}));
    expect(emittedTriggerKinds()).toEqual([]);
    expect(mockShowInterstitial).not.toHaveBeenCalled();

    mockPathname = '/';
    await act(async () => rerender({}));
    expect(emittedTriggerKinds()).toEqual(['paywall-dismissed-without-purchase']);
    expect(mockShowInterstitial).toHaveBeenCalledTimes(1);
  });

  it('the next route change after that emits navigation, proving the pending trigger was one-shot', async () => {
    mockPathname = '/paywall';
    const { rerender } = await renderHook(() => useInterstitialTriggers());
    notifyPaywallDismissedWithoutPurchase();
    mockPathname = '/';
    await act(async () => rerender({}));

    mockPathname = '/locations';
    await act(async () => rerender({}));

    expect(emittedTriggerKinds()).toEqual(['paywall-dismissed-without-purchase', 'navigation']);
  });

  it('a close with no route change emits nothing until the route actually leaves /paywall', async () => {
    const { rerender } = await renderHook(() => useInterstitialTriggers());
    notifyPaywallDismissedWithoutPurchase();

    await act(async () => rerender({}));
    expect(emittedTriggerKinds()).toEqual([]);

    mockPathname = '/locations';
    await act(async () => rerender({}));
    expect(emittedTriggerKinds()).toEqual(['paywall-dismissed-without-purchase']);
  });
});

describe('paywall dismissal counter (R-43)', () => {
  it('three dismissals switch to ads-user mode: a tap shows at a 30 s gap, not at 29 s', async () => {
    const { rerender } = await renderHook(() => useInterstitialTriggers());
    notifyPaywallDismissedWithoutPurchase();
    notifyPaywallDismissedWithoutPurchase();
    notifyPaywallDismissedWithoutPurchase();
    await act(async () => rerender({}));
    expect(useDismissalsStore.getState().paywallDismissalsWithoutPurchase).toBe(3);

    const first = clockMs;
    setClockMs(first);
    maybeShowThen({ kind: 'tap' }, () => undefined);
    expect(mockShowInterstitial).toHaveBeenCalledTimes(1);

    setClockMs(first + 29_000);
    maybeShowThen({ kind: 'tap' }, () => undefined);
    expect(mockShowInterstitial).toHaveBeenCalledTimes(1);

    setClockMs(first + 30_000);
    maybeShowThen({ kind: 'tap' }, () => undefined);
    expect(mockShowInterstitial).toHaveBeenCalledTimes(2);
  });

  it('two dismissals are not enough: a tap does not show an interstitial', async () => {
    const { rerender } = await renderHook(() => useInterstitialTriggers());
    notifyPaywallDismissedWithoutPurchase();
    notifyPaywallDismissedWithoutPurchase();
    await act(async () => rerender({}));
    expect(useDismissalsStore.getState().paywallDismissalsWithoutPurchase).toBe(2);

    maybeShowThen({ kind: 'tap' }, () => undefined);
    expect(mockShowInterstitial).not.toHaveBeenCalled();
  });

  it('a VIP user resets the count to zero', async () => {
    useDismissalsStore.setState({ paywallDismissalsWithoutPurchase: 3 });
    const { rerender } = await renderHook(() => useInterstitialTriggers());

    await act(async () => {
      useVipStore.setState({ status: 'vip', vip: { active: true } });
    });
    await act(async () => rerender({}));

    expect(useDismissalsStore.getState().paywallDismissalsWithoutPurchase).toBe(0);
  });
});

describe('foreground trigger canOpenPaywall (R-42)', () => {
  function returnFromBackground(backgroundedForMs: number): void {
    const addSpy = jest.mocked(AppState.addEventListener);
    const listener = addSpy.mock.calls.at(-1)?.[1] as (state: string) => void;
    listener('background');
    setClockMs(clockMs + backgroundedForMs);
    listener('active');
  }

  it('shows an interstitial when the paywall cannot open on return', async () => {
    jest.spyOn(AppState, 'addEventListener');
    jest.mocked(isBillingConfigured).mockReturnValue(false);
    await renderHook(() => useInterstitialTriggers());

    returnFromBackground(15_000);

    expect(mockShowInterstitial).toHaveBeenCalledTimes(1);
  });

  it('does not show an interstitial when the paywall can open on return', async () => {
    jest.spyOn(AppState, 'addEventListener');
    await renderHook(() => useInterstitialTriggers());

    returnFromBackground(15_000);

    expect(mockShowInterstitial).not.toHaveBeenCalled();
  });
});
