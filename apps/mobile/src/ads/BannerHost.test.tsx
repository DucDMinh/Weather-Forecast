import { act, render, screen } from '@testing-library/react-native';
import { Keyboard } from 'react-native';

import { logAdImpression, trackAdRevenue } from '@/analytics/analytics';

import { useUiStore } from '@/ui/uiStore';
import { useAdsStore } from './adsStore';
import { BannerHost } from './BannerHost';
import { startAdRevenueTracking } from './revenue';

// Mutable fixtures read lazily by the mocks below (jest allows the `mock` prefix in factories).
const mockSafeAreaInsets = { top: 0, right: 0, bottom: 34, left: 0 };
const mockAdViewLifecycle = { mounts: 0, unmounts: 0 };
let mockVipStatus: 'unknown' | 'vip' | 'non-vip' = 'non-vip';
let mockOnboardingDone = true;
let mockPathname = '/';

jest.mock('expo-router', () => ({ usePathname: () => mockPathname }));

jest.mock('@/analytics/analytics', () => ({
  logAdImpression: jest.fn(() => Promise.resolve()),
  trackAdRevenue: jest.fn(),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => mockSafeAreaInsets,
}));

// Stand-in for the native MAX AdView: exposes its props on a View so tests can fire onAdLoaded,
// and counts mounts/unmounts so tests can prove the view is not torn down.
jest.mock('react-native-applovin-max', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories cannot use top-level imports.
  const { createElement, useEffect } = require('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories cannot use top-level imports.
  const { View } = require('react-native');
  return {
    AdFormat: { BANNER: 'banner' },
    AdView: (props: Record<string, unknown>) => {
      useEffect(() => {
        mockAdViewLifecycle.mounts += 1;
        return () => {
          mockAdViewLifecycle.unmounts += 1;
        };
      }, []);
      return createElement(View, { testID: 'max-ad-view', ...props });
    },
  };
});

jest.mock('./adsConfig', () => ({
  getAdsConfig: () => ({ bannerId: 'banner-unit' }),
}));

jest.mock('@/premium/vipStore', () => ({
  useVipStore: (selector: (state: object) => unknown) => selector({}),
  selectVipStatus: () => mockVipStatus,
}));

jest.mock('@/settings/store', () => ({
  useSettingsStore: (selector: (state: object) => unknown) => selector({ onboardingDone: mockOnboardingDone }),
}));

function bannerSlot() {
  return screen.getByTestId('banner-slot');
}

// The clip area is the only place the ad can show; collapsed means this area is 0 dp tall.
function adArea() {
  return screen.getByTestId('banner-ad-area');
}

function adView() {
  return screen.queryByTestId('max-ad-view');
}

// Async act: RNTL's render opens an async act scope, so sync act calls here would be queued
// and never flushed.
async function fireAdLoaded(height: number) {
  await act(async () => {
    screen.getByTestId('max-ad-view').props.onAdLoaded({ size: { width: 320, height } });
  });
}

async function fireKeyboard(event: 'keyboardDidShow' | 'keyboardDidHide') {
  const call = jest.mocked(Keyboard.addListener).mock.calls.find(([name]) => name === event);
  const listener = call?.[1] as unknown as () => void;
  await act(async () => listener());
}

async function setAdsState(state: Partial<ReturnType<typeof useAdsStore.getState>>) {
  await act(async () => {
    useAdsStore.setState(state);
  });
}

beforeEach(() => {
  mockVipStatus = 'non-vip';
  mockOnboardingDone = true;
  mockPathname = '/';
  mockSafeAreaInsets.bottom = 34;
  mockAdViewLifecycle.mounts = 0;
  mockAdViewLifecycle.unmounts = 0;
  useAdsStore.setState({ status: 'ready', consentRegion: 'gdpr', fullScreenAdShowing: false });
  jest.spyOn(Keyboard, 'addListener');
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('BannerHost layout (R-41)', () => {
  it('shows no ad and reserves only the bottom inset before the first onAdLoaded', async () => {
    await render(<BannerHost />);

    expect(adView()).not.toBeNull();
    expect(bannerSlot()).toHaveStyle({ height: 34, borderTopWidth: 0 });
    expect(adArea()).toHaveStyle({ height: 0 });
  });

  it('reserves the loaded ad height plus divider and inset once an ad has loaded', async () => {
    await render(<BannerHost />);
    await fireAdLoaded(50);

    expect(bannerSlot()).toHaveStyle({ height: 85, borderTopWidth: 1 });
    expect(adArea()).toHaveStyle({ height: 50 });
  });

  it('adds the bottom safe-area inset to the loaded ad height (G15)', async () => {
    mockSafeAreaInsets.bottom = 0;
    await render(<BannerHost />);
    await fireAdLoaded(50);

    expect(bannerSlot()).toHaveStyle({ height: 51 });
  });

  it('sizes the native ad view to the height the SDK reported', async () => {
    await render(<BannerHost />);
    await fireAdLoaded(90);

    expect(adView()?.props.style).toEqual({ width: '100%', height: 90 });
  });

  it('keeps the inset reserved when collapsed so the gesture bar does not cover content', async () => {
    await render(<BannerHost />);
    await fireAdLoaded(50);
    await setAdsState({ fullScreenAdShowing: true });

    expect(bannerSlot()).toHaveStyle({ height: 34 });
    expect(adArea()).toHaveStyle({ height: 0 });
  });
});

describe('BannerHost collapse vs unmount', () => {
  it('collapses without remounting the ad view when the keyboard opens and closes', async () => {
    await render(<BannerHost />);
    await fireAdLoaded(50);

    await fireKeyboard('keyboardDidShow');

    expect(adView()?.props.autoRefresh).toBe(false);
    expect(bannerSlot()).toHaveStyle({ height: 34 });
    expect(adArea()).toHaveStyle({ height: 0 });

    await fireKeyboard('keyboardDidHide');

    expect(adView()?.props.autoRefresh).toBe(true);
    expect(bannerSlot()).toHaveStyle({ height: 85 });
    expect(mockAdViewLifecycle.mounts).toBe(1);
    expect(mockAdViewLifecycle.unmounts).toBe(0);
  });

  it('collapses while a full-screen ad is showing', async () => {
    await render(<BannerHost />);
    await fireAdLoaded(50);
    await setAdsState({ fullScreenAdShowing: true });

    expect(adView()).not.toBeNull();
    expect(adView()?.props.autoRefresh).toBe(false);
    expect(adArea()).toHaveStyle({ height: 0 });
  });

  it('unmounts the ad view for VIP users but keeps the inset slot', async () => {
    mockVipStatus = 'vip';
    await render(<BannerHost />);

    expect(adView()).toBeNull();
    expect(bannerSlot()).toHaveStyle({ height: 34 });
  });

  it('unmounts the ad view when ads are off', async () => {
    useAdsStore.setState({ status: 'disabled' });
    await render(<BannerHost />);

    expect(adView()).toBeNull();
  });

  it('applies the banner policy: unknown VIP status after onboarding stays collapsed', async () => {
    mockVipStatus = 'unknown';
    mockOnboardingDone = true;
    await render(<BannerHost />);
    await fireAdLoaded(50);

    expect(adView()?.props.autoRefresh).toBe(false);
    expect(bannerSlot()).toHaveStyle({ height: 34 });
    expect(adArea()).toHaveStyle({ height: 0 });
  });
});

describe('BannerHost paywall route (R-41)', () => {
  it('collapses without unmounting while the paywall route is open, and shows again after it closes', async () => {
    const view = await render(<BannerHost />);
    await fireAdLoaded(50);

    mockPathname = '/paywall';
    await act(async () => view.rerender(<BannerHost />));

    expect(adView()).not.toBeNull();
    expect(adView()?.props.autoRefresh).toBe(false);
    expect(adArea()).toHaveStyle({ height: 0 });
    expect(mockAdViewLifecycle.unmounts).toBe(0);

    mockPathname = '/';
    await act(async () => view.rerender(<BannerHost />));

    expect(adView()?.props.autoRefresh).toBe(true);
    expect(adArea()).toHaveStyle({ height: 50 });
    expect(mockAdViewLifecycle.mounts).toBe(1);
  });
});

describe('BannerHost loaded height (G-11)', () => {
  it('ignores NaN, zero, negative, infinite and oversized heights from the SDK', async () => {
    await render(<BannerHost />);
    await fireAdLoaded(50);

    for (const bad of [Number.NaN, 0, -20, Number.POSITIVE_INFINITY, 500]) {
      await fireAdLoaded(bad);
      expect(bannerSlot()).toHaveStyle({ height: 85 });
      expect(adView()?.props.style).toEqual({ width: '100%', height: 50 });
    }
  });

  it('forgets the loaded height when the ad view unmounts, so a remounted view reserves nothing until it loads', async () => {
    mockVipStatus = 'non-vip';
    const view = await render(<BannerHost />);
    await fireAdLoaded(90);

    mockVipStatus = 'vip';
    await act(async () => view.rerender(<BannerHost />));
    mockVipStatus = 'non-vip';
    await act(async () => view.rerender(<BannerHost />));

    expect(adView()).not.toBeNull();
    expect(bannerSlot()).toHaveStyle({ height: 34, borderTopWidth: 0 });
    expect(adArea()).toHaveStyle({ height: 0 });
  });

  it('clips the ad area so a native view taller than the reserved space cannot overflow', async () => {
    await render(<BannerHost />);
    await fireAdLoaded(50);

    expect(adArea()).toHaveStyle({ overflow: 'hidden' });
  });
});

describe('BannerHost revenue (R-46)', () => {
  it('forwards a paid banner impression to revenue tracking through the ad event bus', async () => {
    startAdRevenueTracking('banner-unit');
    await render(<BannerHost />);

    adView()?.props.onAdRevenuePaid({
      adUnitId: 'banner-unit',
      adFormat: 'BANNER',
      revenue: 0.004,
      networkName: 'Meta',
      placement: 'home',
    });

    // AC5: two sends per paid impression, Firebase (logAdImpression) and Adjust (trackAdRevenue), with the same payload.
    const impression = {
      revenue: 0.004,
      adUnitId: 'banner-unit',
      adFormat: 'BANNER',
      networkName: 'Meta',
      placement: 'home',
    };
    expect(logAdImpression).toHaveBeenCalledTimes(1);
    expect(logAdImpression).toHaveBeenCalledWith(impression);
    expect(trackAdRevenue).toHaveBeenCalledTimes(1);
    expect(trackAdRevenue).toHaveBeenCalledWith(impression);
  });
});

describe('BannerHost consent flag (R-41, decision #61)', () => {
  afterEach(async () => {
    await act(async () => useUiStore.setState({ consentOpen: false }));
  });

  it('collapses the ad while the consent / Ad privacy form is open and expands it again after close', async () => {
    await render(<BannerHost />);
    await fireAdLoaded(50);
    expect(adArea()).toHaveStyle({ height: 50 });

    await act(async () => useUiStore.setState({ consentOpen: true }));
    expect(adArea()).toHaveStyle({ height: 0 });

    await act(async () => useUiStore.setState({ consentOpen: false }));
    expect(adArea()).toHaveStyle({ height: 50 });
  });
});
