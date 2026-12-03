import { act, render, renderHook, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { createElement } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { startAds } from '@/ads/adsService';
import { setInterstitialFlags } from '@/ads/interstitial';
import { startAdRevenueTracking } from '@/ads/revenue';
import { reconcileOnAppOpen, reconcileOnForeground } from '@/billing/billingRuntime';
import { connectBilling } from '@/billing/billingSdk';
import { loadPlaySubscriptions } from '@/billing/purchasePort';
import type { PaywallContext } from '@/premium/paywallTriggers';
import { readPaywallContext } from '@/premium/usePaywallTriggers';
import { useVipStore } from '@/premium/vipStore';

import {
  ADS_STARTUP_TIMEOUT_MS,
  BILLING_STARTUP_TIMEOUT_MS,
  resetStartupSequenceForTests,
  useStartupSequence,
} from './startupSequence';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/ads/adsConfig', () => ({
  getAdsConfig: () => ({ bannerId: 'banner-unit', interstitialId: 'interstitial-unit' }),
}));
jest.mock('@/ads/adsService', () => ({ startAds: jest.fn(async () => 'ready') }));
jest.mock('@/ads/revenue', () => ({ startAdRevenueTracking: jest.fn() }));
jest.mock('@/ads/interstitial', () => ({ setInterstitialFlags: jest.fn() }));
// Root layout wiring: the banner and the trigger hooks are stubbed so only the layout's own mounts are checked.
jest.mock('@/ads/BannerHost', () => {
  const { createElement } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return { BannerHost: () => createElement(View, { testID: 'banner-host' }) };
});
jest.mock('@/ads/useInterstitialTriggers', () => ({ useInterstitialTriggers: jest.fn() }));
jest.mock('@/premium/usePaywallTriggers', () => ({
  usePaywallTriggers: jest.fn(),
  readPaywallContext: jest.fn(),
  markStartupPaywallStepDone: jest.fn(),
  resetStartupPaywallGateForTests: jest.fn(),
}));
jest.mock('@/billing/billingRuntime', () => ({
  reconcileOnAppOpen: jest.fn(async () => undefined),
  reconcileOnForeground: jest.fn(async () => undefined),
}));
jest.mock('@/billing/billingSdk', () => ({ connectBilling: jest.fn(async () => true) }));
jest.mock('@/billing/purchasePort', () => ({ loadPlaySubscriptions: jest.fn(async () => []) }));
jest.mock('expo-router', () => {
  function Stack() {
    return null;
  }
  Stack.Screen = function StackScreen() {
    return null;
  };
  return { Stack, router: { push: jest.fn() } };
});
jest.mock('@/navigation/appLifecycle', () => ({
  usePersistedStoresHydrated: () => true,
  useAppLanguage: () => undefined,
  useGpsRefreshOnForeground: () => undefined,
}));

const mockStartAds = jest.mocked(startAds);
const mockRevenue = jest.mocked(startAdRevenueTracking);
const mockFlags = jest.mocked(setInterstitialFlags);
const mockConnect = jest.mocked(connectBilling);
const mockLoadPrices = jest.mocked(loadPlaySubscriptions);
const mockReconcileOpen = jest.mocked(reconcileOnAppOpen);
const mockReconcileForeground = jest.mocked(reconcileOnForeground);
const mockPush = jest.mocked(router.push);
const mockPaywallContext = jest.mocked(readPaywallContext);

const refresh = jest.fn(async () => undefined);
let appStateListener: ((state: AppStateStatus) => void) | undefined;

// Non-VIP, billing on, onboarding done: the only state in which the startup paywall opens.
const READY_CONTEXT: PaywallContext = {
  launchState: 'ready',
  billingEnabled: true,
  vipStatus: 'non-vip',
  externalActivity: false,
  fullScreenAdOpen: false,
  sheetOpen: false,
};

// Lets every pending microtask of the sequence run (real timers only).
async function flushSequence(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setImmediate(resolve));
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  resetStartupSequenceForTests();
  useVipStore.setState({ refresh });
  mockStartAds.mockImplementation(async () => 'ready');
  mockConnect.mockImplementation(async () => true);
  mockLoadPrices.mockImplementation(async () => []);
  mockReconcileOpen.mockImplementation(async () => undefined);
  mockReconcileForeground.mockImplementation(async () => undefined);
  mockPaywallContext.mockReturnValue({ ...READY_CONTEXT });
  appStateListener = undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appStateListener = listener;
    return { remove: jest.fn() };
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Ordered consentOpen values the sequence has written.
function consentWrites(): boolean[] {
  return mockFlags.mock.calls
    .map(([update]) => update)
    .filter((update): update is { consentOpen: boolean } => update?.consentOpen !== undefined)
    .map((update) => update.consentOpen);
}

function startupCompleteWrites(): number {
  return mockFlags.mock.calls.filter(([update]) => update?.startupPaywallComplete === true).length;
}

describe('root layout wiring (R-41, R-60, R-24)', () => {
  it('mounts exactly one BannerHost, the interstitial and paywall triggers and the startup sequence', async () => {
    const { useInterstitialTriggers } = jest.requireMock('@/ads/useInterstitialTriggers');
    const { usePaywallTriggers } = jest.requireMock('@/premium/usePaywallTriggers');
    const RootLayout = jest.requireActual('../../app/_layout').default;

    await render(createElement(RootLayout));

    expect(screen.getAllByTestId('banner-host')).toHaveLength(1);
    expect(useInterstitialTriggers).toHaveBeenCalled();
    expect(usePaywallTriggers).toHaveBeenCalled();
    expect(mockStartAds).toHaveBeenCalledTimes(1);
  });
});

describe('startup step 1 (ads, R-60)', () => {
  it('starts ads once with consent on, then off when init finishes', async () => {
    let finishInit: () => void = () => undefined;
    mockStartAds.mockImplementation(() => new Promise<'ready'>((resolve) => { finishInit = () => resolve('ready'); }));
    await renderHook(() => useStartupSequence());
    expect(mockStartAds).toHaveBeenCalledTimes(1);
    expect(consentWrites()).toEqual([true]);

    await act(async () => {
      finishInit();
      await Promise.resolve();
    });
    expect(consentWrites()).toEqual([true, false]);
  });

  it('does not block the app while init is pending: consent stays open until 30 s', async () => {
    jest.useFakeTimers();
    mockStartAds.mockImplementation(() => new Promise(() => undefined));
    await renderHook(() => useStartupSequence());

    await act(async () => {
      jest.advanceTimersByTime(ADS_STARTUP_TIMEOUT_MS - 1);
    });
    expect(consentWrites()).toEqual([true]);

    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(consentWrites()).toEqual([true, false]);
  });

  it('keeps the app running when init fails: the error is swallowed and consent is released', async () => {
    mockStartAds.mockRejectedValue(new Error('sdk down'));
    await renderHook(() => useStartupSequence());
    await flushSequence();
    expect(consentWrites()).toEqual([true, false]);
  });

  it('registers revenue tracking once for the banner and the interstitial unit, even on remount', async () => {
    const first = await renderHook(() => useStartupSequence());
    await first.unmount();
    await renderHook(() => useStartupSequence());

    expect(mockRevenue.mock.calls).toEqual([['banner-unit'], ['interstitial-unit']]);
    expect(mockStartAds).toHaveBeenCalledTimes(1);
  });
});

describe('startup steps 2–3 (billing, reconcile, paywall, G-04)', () => {
  it('connects billing and loads prices, then reconciles, in that order', async () => {
    await renderHook(() => useStartupSequence());
    await flushSequence();

    expect(mockConnect).toHaveBeenCalledTimes(1);
    expect(mockLoadPrices).toHaveBeenCalledTimes(1);
    expect(mockReconcileOpen).toHaveBeenCalledTimes(1);
    expect(mockConnect.mock.invocationCallOrder[0]).toBeLessThan(mockReconcileOpen.mock.invocationCallOrder[0]);
  });

  it('a non-VIP user with billing on gets the startup paywall pushed once', async () => {
    await renderHook(() => useStartupSequence());
    await flushSequence();

    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/paywall');
  });

  it('sets startupPaywallComplete only after the paywall push (the flag never precedes step 3)', async () => {
    await renderHook(() => useStartupSequence());
    await flushSequence();

    expect(startupCompleteWrites()).toBe(1);
    const flagOrder = mockFlags.mock.invocationCallOrder[
      mockFlags.mock.calls.findIndex(([update]) => update?.startupPaywallComplete === true)
    ];
    expect(mockPush.mock.invocationCallOrder[0]).toBeLessThan(flagOrder);
  });

  it('a VIP user gets no paywall, and the flag is still released', async () => {
    mockPaywallContext.mockReturnValue({ ...READY_CONTEXT, vipStatus: 'vip' });
    await renderHook(() => useStartupSequence());
    await flushSequence();

    expect(mockPush).not.toHaveBeenCalled();
    expect(startupCompleteWrites()).toBe(1);
  });

  it('billing off gets no paywall, and the flag is still released', async () => {
    mockPaywallContext.mockReturnValue({ ...READY_CONTEXT, billingEnabled: false });
    await renderHook(() => useStartupSequence());
    await flushSequence();

    expect(mockPush).not.toHaveBeenCalled();
    expect(startupCompleteWrites()).toBe(1);
  });

  it('a user still in onboarding gets no paywall, and the flag is still released', async () => {
    mockPaywallContext.mockReturnValue({ ...READY_CONTEXT, launchState: 'onboarding' });
    await renderHook(() => useStartupSequence());
    await flushSequence();

    expect(mockPush).not.toHaveBeenCalled();
    expect(startupCompleteWrites()).toBe(1);
  });

  it('a billing connect that never settles is released at the 15 s budget and the paywall step still runs', async () => {
    jest.useFakeTimers();
    mockConnect.mockImplementation(() => new Promise(() => undefined));
    await renderHook(() => useStartupSequence());

    await act(async () => {
      await jest.advanceTimersByTimeAsync(BILLING_STARTUP_TIMEOUT_MS);
    });

    expect(mockPush).toHaveBeenCalledWith('/paywall');
    expect(startupCompleteWrites()).toBe(1);
  });

  it('a reconcile that throws does not stop the flag or the paywall step', async () => {
    mockReconcileOpen.mockRejectedValue(new Error('verify down'));
    await renderHook(() => useStartupSequence());
    await flushSequence();

    expect(startupCompleteWrites()).toBe(1);
    expect(mockPush).toHaveBeenCalledWith('/paywall');
  });

  it('a failing billing connect does not stop the sequence', async () => {
    mockConnect.mockRejectedValue(new Error('play down'));
    await renderHook(() => useStartupSequence());
    await flushSequence();

    expect(mockReconcileOpen).toHaveBeenCalledTimes(1);
    expect(startupCompleteWrites()).toBe(1);
  });
});

describe('VIP refresh (R-45) and foreground reconcile', () => {
  it('refreshes VIP at launch', async () => {
    await renderHook(() => useStartupSequence());
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('refreshes VIP and runs the foreground reconcile when the app returns to the foreground', async () => {
    await renderHook(() => useStartupSequence());
    await act(async () => {
      appStateListener?.('background');
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(mockReconcileForeground).not.toHaveBeenCalled();

    await act(async () => {
      appStateListener?.('active');
    });
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(mockReconcileForeground).toHaveBeenCalledTimes(1);
  });
});
