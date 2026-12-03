import { act, render, renderHook, screen } from '@testing-library/react-native';
import { router, usePathname } from 'expo-router';
import { createElement } from 'react';
import { Alert, AppState, type AppStateStatus } from 'react-native';

import { startAds } from '@/ads/adsService';
import { setInterstitialFlags } from '@/ads/interstitial';
import { startAdRevenueTracking } from '@/ads/revenue';
import { reconcileOnAppOpen, reconcileOnForeground } from '@/billing/billingRuntime';
import { connectBilling } from '@/billing/billingSdk';
import { loadPlaySubscriptions } from '@/billing/purchasePort';
import type { PaywallContext } from '@/premium/paywallTriggers';
import { readPaywallContext } from '@/premium/usePaywallTriggers';
import { useVipStore } from '@/premium/vipStore';
import { requestPushPermission } from '@/push/push';
import { markPushPermissionStepDone } from '@/push/usePushSync';
import { useSettingsStore } from '@/settings/store';

import {
  ADS_STARTUP_TIMEOUT_MS,
  BILLING_STARTUP_TIMEOUT_MS,
  resetStartupSequenceForTests,
  useStartupPaywallExit,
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
  return { Stack, router: { push: jest.fn() }, usePathname: jest.fn(() => '/') };
});
jest.mock('@/push/push', () => ({ requestPushPermission: jest.fn(async () => 'unavailable') }));
jest.mock('@/push/usePushSync', () => ({
  markPushPermissionStepDone: jest.fn(),
  usePushSync: jest.fn(),
}));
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
const mockPathname = jest.mocked(usePathname);
const mockMarkPushStep = jest.mocked(markPushPermissionStepDone);
const mockRequestPush = jest.mocked(requestPushPermission);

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
  // mockReset drops implementations too (clearAllMocks keeps them): every test starts with no native platform.
  mockRequestPush.mockReset();
  mockRequestPush.mockResolvedValue('unavailable');
  useSettingsStore.setState({ onboardingDone: true, notificationPromptAsked: false, notificationsEnabled: false });
  useVipStore.setState({ refresh });
  mockStartAds.mockImplementation(async () => 'ready');
  mockConnect.mockImplementation(async () => true);
  mockLoadPrices.mockImplementation(async () => []);
  mockReconcileOpen.mockImplementation(async () => undefined);
  mockReconcileForeground.mockImplementation(async () => undefined);
  mockPaywallContext.mockReturnValue({ ...READY_CONTEXT });
  mockPathname.mockImplementation(() => '/');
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
    const { usePushSync } = jest.requireMock('@/push/usePushSync');
    const RootLayout = jest.requireActual('../../app/_layout').default;
    useSettingsStore.setState({ onboardingDone: true });

    await render(createElement(RootLayout));

    expect(usePushSync).toHaveBeenCalled();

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

describe('startup step 4 (push permission after the paywall, R-61)', () => {
  it('releases the push step at once when no startup paywall opens', async () => {
    mockPaywallContext.mockReturnValue({ ...READY_CONTEXT, vipStatus: 'vip' });
    await renderHook(() => useStartupSequence());
    await flushSequence();

    expect(mockMarkPushStep).toHaveBeenCalledTimes(1);
  });

  it('holds the push step while the startup paywall is open, and releases it when the route leaves /paywall', async () => {
    await renderHook(() => useStartupSequence());
    await flushSequence();
    expect(mockPush).toHaveBeenCalledWith('/paywall');
    expect(mockMarkPushStep).not.toHaveBeenCalled();

    mockPathname.mockImplementation(() => '/paywall');
    const exit = await renderHook(() => useStartupPaywallExit());
    expect(mockMarkPushStep).not.toHaveBeenCalled();

    mockPathname.mockImplementation(() => '/');
    await exit.rerender(undefined);
    expect(mockMarkPushStep).toHaveBeenCalledTimes(1);
  });

  it('waits for onboarding to finish before asking, then asks once', async () => {
    mockPaywallContext.mockReturnValue({ ...READY_CONTEXT, vipStatus: 'vip' });
    useSettingsStore.setState({ onboardingDone: false });
    mockRequestPush.mockImplementation(async (markAsked) => {
      markAsked();
      return 'denied';
    });
    await renderHook(() => useStartupSequence());
    await flushSequence();
    expect(mockRequestPush).not.toHaveBeenCalled();
    expect(mockMarkPushStep).not.toHaveBeenCalled();

    await act(async () => {
      useSettingsStore.setState({ onboardingDone: true });
    });
    await flushSequence();
    expect(mockRequestPush).toHaveBeenCalledTimes(1);
    expect(mockMarkPushStep).toHaveBeenCalledTimes(1);
  });

  it('a grant turns notifications on and sets the one-time flag before the dialog', async () => {
    mockPaywallContext.mockReturnValue({ ...READY_CONTEXT, vipStatus: 'vip' });
    const order: string[] = [];
    mockRequestPush.mockImplementation(async (markAsked) => {
      markAsked();
      order.push(`flag:${useSettingsStore.getState().notificationPromptAsked}`);
      return 'granted';
    });
    await renderHook(() => useStartupSequence());
    await flushSequence();

    expect(order).toEqual(['flag:true']);
    expect(useSettingsStore.getState().notificationsEnabled).toBe(true);
    expect(mockMarkPushStep).toHaveBeenCalledTimes(1);
  });

  it('a refusal keeps the switch off and the flag set, so the dialog is never asked again', async () => {
    mockPaywallContext.mockReturnValue({ ...READY_CONTEXT, vipStatus: 'vip' });
    mockRequestPush.mockImplementation(async (markAsked) => {
      markAsked();
      return 'denied';
    });
    await renderHook(() => useStartupSequence());
    await flushSequence();

    expect(useSettingsStore.getState().notificationsEnabled).toBe(false);
    expect(useSettingsStore.getState().notificationPromptAsked).toBe(true);
  });

  it('does not ask again once the flag is set, but still releases the step', async () => {
    mockPaywallContext.mockReturnValue({ ...READY_CONTEXT, vipStatus: 'vip' });
    useSettingsStore.setState({ notificationPromptAsked: true });
    await renderHook(() => useStartupSequence());
    await flushSequence();

    expect(mockRequestPush).not.toHaveBeenCalled();
    expect(mockMarkPushStep).toHaveBeenCalledTimes(1);
  });

  it('without a native platform there is no dialog, the flag stays false, and the step is still released', async () => {
    mockPaywallContext.mockReturnValue({ ...READY_CONTEXT, vipStatus: 'vip' });
    await renderHook(() => useStartupSequence());
    await flushSequence();

    expect(useSettingsStore.getState().notificationPromptAsked).toBe(false);
    expect(mockMarkPushStep).toHaveBeenCalledTimes(1);
  });

  it('a failing prompt still releases the push step', async () => {
    mockPaywallContext.mockReturnValue({ ...READY_CONTEXT, vipStatus: 'vip' });
    mockRequestPush.mockRejectedValue(new Error('native crash'));
    await renderHook(() => useStartupSequence());
    await flushSequence();

    expect(mockMarkPushStep).toHaveBeenCalledTimes(1);
  });

  it('a failing step 3 still releases the push step', async () => {
    mockPaywallContext.mockImplementation(() => {
      throw new Error('paywall context failed');
    });
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await renderHook(() => useStartupSequence());
    await flushSequence();

    expect(mockRequestPush).not.toHaveBeenCalled();
    expect(mockMarkPushStep).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  describe('OS permission already granted (no dialog, so no answer from the user yet)', () => {
    let alertSpy: jest.SpyInstance;

    // Options of the most recent confirmation: its buttons are [decline, accept].
    function lastAlert() {
      const [, , buttons, options] = alertSpy.mock.calls[alertSpy.mock.calls.length - 1];
      return { buttons: buttons as { onPress?: () => void }[], options: options as { onDismiss?: () => void } };
    }

    beforeEach(() => {
      mockPaywallContext.mockReturnValue({ ...READY_CONTEXT, vipStatus: 'vip' });
      alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
      mockRequestPush.mockImplementation(async (markAsked) => {
        markAsked();
        return 'already-granted';
      });
    });

    it('asks in the app dialog and keeps the switch off, with sync held, until the user taps Bật', async () => {
      await renderHook(() => useStartupSequence());
      await flushSequence();

      expect(alertSpy).toHaveBeenCalledTimes(1);
      expect(useSettingsStore.getState().notificationsEnabled).toBe(false);
      expect(mockMarkPushStep).not.toHaveBeenCalled();

      await act(async () => {
        lastAlert().buttons[1].onPress?.();
      });
      await flushSequence();
      expect(useSettingsStore.getState().notificationsEnabled).toBe(true);
      expect(mockMarkPushStep).toHaveBeenCalledTimes(1);
    });

    it('tapping Không keeps the switch off, keeps the flag, and never asks again', async () => {
      await renderHook(() => useStartupSequence());
      await flushSequence();
      await act(async () => {
        lastAlert().buttons[0].onPress?.();
      });
      await flushSequence();

      expect(useSettingsStore.getState().notificationsEnabled).toBe(false);
      expect(useSettingsStore.getState().notificationPromptAsked).toBe(true);
      expect(mockMarkPushStep).toHaveBeenCalledTimes(1);

      resetStartupSequenceForTests();
      await renderHook(() => useStartupSequence());
      await flushSequence();
      expect(mockRequestPush).toHaveBeenCalledTimes(1);
      expect(alertSpy).toHaveBeenCalledTimes(1);
    });

    it('dismissing the confirmation keeps the switch off and releases sync', async () => {
      await renderHook(() => useStartupSequence());
      await flushSequence();
      await act(async () => {
        lastAlert().options.onDismiss?.();
      });
      await flushSequence();

      expect(useSettingsStore.getState().notificationsEnabled).toBe(false);
      expect(mockMarkPushStep).toHaveBeenCalledTimes(1);
    });

    it('does not ask when the switch is already on', async () => {
      useSettingsStore.setState({ notificationsEnabled: true });
      await renderHook(() => useStartupSequence());
      await flushSequence();

      expect(alertSpy).not.toHaveBeenCalled();
      expect(mockMarkPushStep).toHaveBeenCalledTimes(1);
    });
  });

  it('does not release the push step on unrelated navigation', async () => {
    mockPathname.mockImplementation(() => '/settings');
    const exit = await renderHook(() => useStartupPaywallExit());
    mockPathname.mockImplementation(() => '/locations');
    await exit.rerender(undefined);

    expect(mockMarkPushStep).not.toHaveBeenCalled();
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
