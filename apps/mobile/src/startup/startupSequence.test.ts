import { act, render, renderHook, screen } from '@testing-library/react-native';
import { createElement } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { startAds } from '@/ads/adsService';
import { setInterstitialFlags } from '@/ads/interstitial';
import { startAdRevenueTracking } from '@/ads/revenue';
import { useVipStore } from '@/premium/vipStore';

import { ADS_STARTUP_TIMEOUT_MS, resetStartupSequenceForTests, useStartupSequence } from './startupSequence';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/ads/adsConfig', () => ({
  getAdsConfig: () => ({ bannerId: 'banner-unit', interstitialId: 'interstitial-unit' }),
}));
jest.mock('@/ads/adsService', () => ({ startAds: jest.fn(async () => 'ready') }));
jest.mock('@/ads/revenue', () => ({ startAdRevenueTracking: jest.fn() }));
jest.mock('@/ads/interstitial', () => ({ setInterstitialFlags: jest.fn() }));
// Root layout wiring: the banner and the trigger hook are stubbed so only the layout's own mounts are checked.
jest.mock('@/ads/BannerHost', () => {
  const { createElement } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return { BannerHost: () => createElement(View, { testID: 'banner-host' }) };
});
jest.mock('@/ads/useInterstitialTriggers', () => ({ useInterstitialTriggers: jest.fn() }));
jest.mock('expo-router', () => {
  function Stack() {
    return null;
  }
  Stack.Screen = function StackScreen() {
    return null;
  };
  return { Stack };
});
jest.mock('@/navigation/appLifecycle', () => ({
  usePersistedStoresHydrated: () => true,
  useAppLanguage: () => undefined,
  useGpsRefreshOnForeground: () => undefined,
}));

const mockStartAds = jest.mocked(startAds);
const mockRevenue = jest.mocked(startAdRevenueTracking);
const mockFlags = jest.mocked(setInterstitialFlags);

const refresh = jest.fn(async () => undefined);
let appStateListener: ((state: AppStateStatus) => void) | undefined;

beforeEach(() => {
  jest.clearAllMocks();
  resetStartupSequenceForTests();
  useVipStore.setState({ refresh });
  mockStartAds.mockImplementation(async () => 'ready');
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

describe('root layout wiring (R-41, R-60)', () => {
  it('mounts exactly one BannerHost, the interstitial triggers and the startup sequence', async () => {
    const { useInterstitialTriggers } = jest.requireMock('@/ads/useInterstitialTriggers');
    const RootLayout = jest.requireActual('../../app/_layout').default;

    await render(createElement(RootLayout));

    expect(screen.getAllByTestId('banner-host')).toHaveLength(1);
    expect(useInterstitialTriggers).toHaveBeenCalled();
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

  it('does not block the app while init is pending: the mount finishes and consent stays open until 30 s', async () => {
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
    await act(async () => {
      await Promise.resolve();
    });
    expect(consentWrites()).toEqual([true, false]);
  });

  it('registers revenue tracking once for the banner and the interstitial unit, even on remount', async () => {
    const first = await renderHook(() => useStartupSequence());
    await first.unmount();
    await renderHook(() => useStartupSequence());

    expect(mockRevenue.mock.calls).toEqual([['banner-unit'], ['interstitial-unit']]);
    expect(mockStartAds).toHaveBeenCalledTimes(1);
  });

  it('never sets startupPaywallComplete (owned by layer-11-task-01)', async () => {
    await renderHook(() => useStartupSequence());
    await act(async () => {
      await Promise.resolve();
    });
    for (const [update] of mockFlags.mock.calls) {
      expect(update).not.toHaveProperty('startupPaywallComplete');
    }
  });
});

describe('VIP refresh (R-45)', () => {
  it('refreshes VIP at launch', async () => {
    await renderHook(() => useStartupSequence());
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('refreshes VIP again when the app returns to the foreground', async () => {
    await renderHook(() => useStartupSequence());
    await act(async () => {
      appStateListener?.('background');
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    await act(async () => {
      appStateListener?.('active');
    });
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});
