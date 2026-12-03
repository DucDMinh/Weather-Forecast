import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AppState, type AppStateStatus } from 'react-native';

import { useAdsStore } from '@/ads/adsStore';
import { useSettingsStore } from '@/settings/store';

import {
  markStartupPaywallStepDone,
  resetStartupPaywallGateForTests,
  usePaywallTriggers,
} from './usePaywallTriggers';
import { useVipStore } from './vipStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  usePathname: () => mockPathname,
}));
jest.mock('@/config/env', () => ({ appEnv: {}, isBillingConfigured: () => true }));
jest.mock('@/lib/externalActivity', () => ({ isExternal: () => false }));

let mockPathname = '/';
const mockPush = jest.mocked(router.push);
let appStateListener: ((state: AppStateStatus) => void) | undefined;
let nowMs = 1_000_000;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Date, 'now').mockImplementation(() => nowMs);
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appStateListener = listener;
    return { remove: jest.fn() };
  });
  mockPathname = '/';
  nowMs = 1_000_000;
  resetStartupPaywallGateForTests();
  useSettingsStore.setState({ onboardingDone: true });
  useVipStore.setState({ status: 'non-vip', vip: null });
  useAdsStore.setState({ fullScreenAdShowing: false });
  void AsyncStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

// Sends background at `startMs` and active `awayMs` later, the way AppState does on a return.
async function returnFromBackground(awayMs: number): Promise<void> {
  await act(async () => {
    appStateListener?.('background');
  });
  nowMs += awayMs;
  await act(async () => {
    appStateListener?.('active');
  });
}

describe('paywall return trigger (R-24, R-42)', () => {
  it('opens the paywall on a return after at least 10 s away', async () => {
    markStartupPaywallStepDone();
    await renderHook(() => usePaywallTriggers());

    await returnFromBackground(10_000);

    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/paywall');
  });

  it('does not open the paywall on a return under 10 s', async () => {
    markStartupPaywallStepDone();
    await renderHook(() => usePaywallTriggers());

    await returnFromBackground(9_999);

    expect(mockPush).not.toHaveBeenCalled();
  });

  it('does nothing before the startup paywall step has run, so the two cannot stack', async () => {
    await renderHook(() => usePaywallTriggers());

    await returnFromBackground(60_000);

    expect(mockPush).not.toHaveBeenCalled();
  });

  it('does not open a second paywall while the paywall is already the route', async () => {
    markStartupPaywallStepDone();
    mockPathname = '/paywall';
    await renderHook(() => usePaywallTriggers());

    await returnFromBackground(60_000);

    expect(mockPush).not.toHaveBeenCalled();
  });

  it('a VIP user never gets the paywall on return', async () => {
    markStartupPaywallStepDone();
    useVipStore.setState({
      status: 'vip',
      vip: { active: true, productId: 'yearly', expiresAt: 4_000_000_000, willRenew: true },
    });
    await renderHook(() => usePaywallTriggers());

    await returnFromBackground(60_000);

    expect(mockPush).not.toHaveBeenCalled();
  });

  it('a user still in onboarding never gets the paywall on return', async () => {
    markStartupPaywallStepDone();
    useSettingsStore.setState({ onboardingDone: false });
    await renderHook(() => usePaywallTriggers());

    await returnFromBackground(60_000);

    expect(mockPush).not.toHaveBeenCalled();
  });
});
