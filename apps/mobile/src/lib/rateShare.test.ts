import { requestReview } from 'expo-store-review';
import { AppState, Linking, Share, type AppStateStatus } from 'react-native';

import { shouldShowInterstitial } from '@/ads/interstitialPolicy';
import { shouldOpenPaywall } from '@/premium/paywallTriggers';

import { isExternal, runExternal } from './externalActivity';
import { rateApp, shareApp } from './rateShare';

jest.mock('expo-store-review', () => ({ requestReview: jest.fn() }));
jest.mock('./externalActivity', () => {
  const actual = jest.requireActual<typeof import('./externalActivity')>('./externalActivity');
  return { ...actual, runExternal: jest.fn(actual.runExternal) };
});

const PACKAGE_ID = 'app.liveweather.android';
const PLAY_URL = 'https://play.google.com/store/apps/details?id=app.liveweather.android';
const TEST_TIME = 100_000;
const FOREGROUND_DURATION = 11_000;

const mockReview = jest.mocked(requestReview);
const mockOpenUrl = jest.spyOn(Linking, 'openURL');
const mockShare = jest.spyOn(Share, 'share');
let changeAppState: ((state: AppStateStatus) => void) | undefined;

beforeAll(() => {
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type, listener) => {
    if (type === 'change') changeAppState = listener;
    return { remove: jest.fn() };
  });
});

beforeEach(() => {
  jest.useFakeTimers({ now: TEST_TIME });
  jest.clearAllMocks();
  mockReview.mockResolvedValue(undefined);
  mockOpenUrl.mockResolvedValue(undefined);
  mockShare.mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
});

afterEach(() => {
  changeAppState?.('active');
  jest.useRealTimers();
});

afterAll(() => {
  jest.restoreAllMocks();
});

function expectForegroundPolicy(external: boolean) {
  const common = {
    vipStatus: 'non-vip',
    externalActivity: isExternal(),
    fullScreenAdOpen: false,
    sheetOpen: false,
  } as const;
  expect(common.externalActivity).toBe(external);
  expect(shouldOpenPaywall(
    { kind: 'foreground', backgroundDurationMs: FOREGROUND_DURATION },
    { ...common, launchState: 'ready', billingEnabled: true },
  )).toBe(!external);
  expect(shouldShowInterstitial(
    { kind: 'foreground', backgroundDurationMs: FOREGROUND_DURATION, canOpenPaywall: false },
    {
      ...common,
      route: 'home',
      adsEnabled: true,
      startupPaywallComplete: true,
      consentOpen: false,
      paywallOpen: false,
      paywallDismissalsWithoutPurchase: 3,
      lastShownAtMs: null,
      nowMs: Date.now(),
    },
  )).toBe(!external);
}

it('requests the Play review and leaves the store closed when the API resolves', async () => {
  await rateApp(PACKAGE_ID);
  expect(runExternal).toHaveBeenCalledWith('in-app-review', expect.any(Function));
  expect(mockReview).toHaveBeenCalledTimes(1);
  expect(mockOpenUrl).not.toHaveBeenCalled();
});

it('keeps the Play store fallback inside the same external activity', async () => {
  mockReview.mockRejectedValueOnce(new Error('Play unavailable'));
  mockOpenUrl.mockImplementationOnce(async () => {
    expect(isExternal()).toBe(true);
  });
  await rateApp(PACKAGE_ID);
  expect(runExternal).toHaveBeenCalledTimes(1);
  expect(mockOpenUrl).toHaveBeenCalledWith(PLAY_URL);
});

it('opens the native share sheet with the Play link', async () => {
  await shareApp(PACKAGE_ID);
  expect(runExternal).toHaveBeenCalledWith('share', expect.any(Function));
  expect(mockShare).toHaveBeenCalledWith({ message: PLAY_URL });
});

it.each([['rating', rateApp], ['sharing', shareApp]] as const)(
  'suppresses paywall and interstitial after a return from %s',
  async (action, perform) => {
    const goToBackground = async () => {
      changeAppState?.('background');
      expect(isExternal()).toBe(true);
    };
    if (action === 'rating') {
      mockReview.mockImplementationOnce(goToBackground);
    } else {
      mockShare.mockImplementationOnce(async () => {
        await goToBackground();
        return { action: Share.sharedAction, activityType: undefined };
      });
    }

    await perform(PACKAGE_ID);
    jest.advanceTimersByTime(FOREGROUND_DURATION);
    changeAppState?.('active');
    expectForegroundPolicy(true);

    jest.advanceTimersByTime(1_001);
    expectForegroundPolicy(false);
  },
);
