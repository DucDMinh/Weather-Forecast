import type { AppStateStatus } from 'react-native';

const mockMax = {
  setTermsAndPrivacyPolicyFlowEnabled: jest.fn(),
  setPrivacyPolicyUrl: jest.fn(),
  setTermsOfServiceUrl: jest.fn(),
  setTestDeviceAdvertisingIds: jest.fn(),
  initialize: jest.fn(),
  showMediationDebugger: jest.fn(),
};
const mockInterstitial = {
  addAdLoadedEventListener: jest.fn(),
  addAdLoadFailedEventListener: jest.fn(),
  addAdClickedEventListener: jest.fn(),
  addAdDisplayedEventListener: jest.fn(),
  addAdFailedToDisplayEventListener: jest.fn(),
  addAdHiddenEventListener: jest.fn(),
  addAdRevenuePaidListener: jest.fn(),
  loadAd: jest.fn(),
  showAd: jest.fn(),
  isAdReady: jest.fn(),
};
const mockAdjust = { initSdk: jest.fn(), trackThirdPartySharing: jest.fn(), endFirstSessionDelay: jest.fn() };
const mockDisableGoogleAdIdReading = jest.fn();
const mockEnableFirstSessionDelay = jest.fn();
const mockAddGranularOption = jest.fn();
const mockAdjustSharing = jest.fn(() => ({ addGranularOption: mockAddGranularOption }));
const mockAppStateListener = jest.fn();
const mockIsExpoGo = jest.fn(() => false);
const mockRunExternal = jest.fn();
const mockExtra = {
  applovinPrivacyPolicyUrl: 'https://weather.example/privacy',
  applovinTermsOfServiceUrl: 'https://weather.example/terms',
};

jest.mock('expo', () => ({ isRunningInExpoGo: mockIsExpoGo }));
jest.mock('expo-constants', () => ({ expoConfig: { extra: mockExtra } }));
jest.mock('react-native', () => ({
  AppState: { currentState: 'active', addEventListener: mockAppStateListener },
  NativeModules: { Adjust: {} },
  Platform: { OS: 'android' },
}));
jest.mock('@/config/env', () => ({
  appEnv: { max: { interstitialId: 'interstitial', testDeviceIds: ['test-device'] }, adjust: { appToken: 'adjust' } },
  applovinSdkKey: 'key',
}));
jest.mock('@/lib/externalActivity', () => ({ runExternal: mockRunExternal }));
jest.mock('react-native-applovin-max', () => ({
  AppLovinMAX: mockMax,
  InterstitialAd: mockInterstitial,
  ConsentFlowUserGeography: { OTHER: 'O', GDPR: 'G', UNKNOWN: 'U' },
}));
jest.mock('react-native-adjust', () => ({
  Adjust: mockAdjust,
  AdjustConfig: Object.assign(jest.fn(() => ({
    disableGoogleAdIdReading: mockDisableGoogleAdIdReading,
    enableFirstSessionDelay: mockEnableFirstSessionDelay,
  })), { EnvironmentSandbox: 'sandbox', EnvironmentProduction: 'production' }),
  AdjustThirdPartySharing: mockAdjustSharing,
}));

function loadAds() {
  return {
    service: jest.requireActual<typeof import('./adsService')>('./adsService'),
    store: jest.requireActual<typeof import('./adsStore')>('./adsStore'),
    events: jest.requireActual<typeof import('./adEvents')>('./adEvents'),
  };
}

function changeAppState(state: AppStateStatus): void {
  mockAppStateListener.mock.calls[0][1](state);
}

beforeEach(() => {
  jest.resetModules();
  jest.clearAllMocks();
  mockIsExpoGo.mockReturnValue(false);
  mockExtra.applovinPrivacyPolicyUrl = 'https://weather.example/privacy';
  mockMax.initialize.mockResolvedValue({ consentFlowUserGeography: 'O', isTestModeEnabled: true });
});

afterEach(() => jest.useRealTimers());

it('configures consent and test devices before initializing, then registers listeners once and preloads', async () => {
  const { service, store } = loadAds();
  const first = service.startAds();
  expect(service.startAds()).toBe(first);
  await expect(first).resolves.toBe('ready');
  await service.startAds();

  expect(mockMax.setTermsAndPrivacyPolicyFlowEnabled).toHaveBeenCalledWith(true);
  expect(mockMax.setPrivacyPolicyUrl).toHaveBeenCalledWith('https://weather.example/privacy');
  expect(mockMax.setTermsOfServiceUrl).toHaveBeenCalledWith('https://weather.example/terms');
  expect(mockMax.setTestDeviceAdvertisingIds).toHaveBeenCalledWith(['test-device']);
  expect(mockMax.setPrivacyPolicyUrl.mock.invocationCallOrder[0]).toBeLessThan(mockMax.initialize.mock.invocationCallOrder[0]);
  expect(mockMax.initialize).toHaveBeenCalledTimes(1);
  for (const [name, listener] of Object.entries(mockInterstitial)) {
    if (name.startsWith('add')) expect(listener).toHaveBeenCalledTimes(1);
  }
  expect(mockAppStateListener).toHaveBeenCalledTimes(1);
  expect(mockInterstitial.loadAd).toHaveBeenCalledWith('interstitial');
  expect(store.useAdsStore.getState()).toMatchObject({ status: 'ready', consentRegion: 'other' });
});

it.each([['G', 'gdpr'], ['U', 'unknown']] as const)('starts Adjust after MAX consent for %s', async (geography, region) => {
  let completeConsent!: (config: { consentFlowUserGeography: string; isTestModeEnabled: boolean }) => void;
  mockMax.initialize.mockImplementationOnce(() => new Promise((resolve) => { completeConsent = resolve; }));
  const { service, store } = loadAds();
  const startup = service.startAds();
  await Promise.resolve();
  expect(mockAdjust.initSdk).not.toHaveBeenCalled();
  expect(mockInterstitial.loadAd).not.toHaveBeenCalled();

  completeConsent({ consentFlowUserGeography: geography, isTestModeEnabled: true });
  await startup;
  expect(store.useAdsStore.getState().consentRegion).toBe(region);
  expect(mockAdjustSharing).toHaveBeenCalledWith(false);
  expect(mockAddGranularOption.mock.calls).toEqual([
    ['google_dma', 'eea', '1'],
    ['google_dma', 'ad_personalization', '0'],
    ['google_dma', 'ad_user_data', '0'],
  ]);
  expect(mockDisableGoogleAdIdReading.mock.invocationCallOrder[0]).toBeLessThan(mockAdjust.initSdk.mock.invocationCallOrder[0]);
  expect(mockEnableFirstSessionDelay).toHaveBeenCalledTimes(1);
  expect(mockAdjust.trackThirdPartySharing.mock.invocationCallOrder[0]).toBeLessThan(mockAdjust.endFirstSessionDelay.mock.invocationCallOrder[0]);
  expect(mockAdjust.endFirstSessionDelay.mock.invocationCallOrder[0]).toBeLessThan(mockInterstitial.loadAd.mock.invocationCallOrder[0]);
});

it('recomputes full-screen from every request and recovers only requests open on foreground return', async () => {
  jest.useFakeTimers();
  const { service, store, events } = loadAds();
  await service.startAds();
  const hidden = jest.fn();
  events.subscribeAdEvents('interstitial', hidden);
  expect(service.showInterstitial()).toBe(true);
  expect(service.showInterstitial()).toBe(false);
  store.trackFullScreenAd('other');
  mockInterstitial.addAdHiddenEventListener.mock.calls[0][0]({ adUnitId: 'interstitial' });
  expect(store.useAdsStore.getState().fullScreenAdShowing).toBe(true);

  changeAppState('background');
  changeAppState('active');
  store.trackFullScreenAd('new');
  jest.advanceTimersByTime(1_000);
  expect(store.useAdsStore.getState().fullScreenAdShowing).toBe(true);
  store.closeFullScreenAd('new');
  expect(store.useAdsStore.getState().fullScreenAdShowing).toBe(false);

  expect(service.showInterstitial()).toBe(true);
  changeAppState('inactive');
  changeAppState('active');
  jest.advanceTimersByTime(999);
  expect(store.useAdsStore.getState().fullScreenAdShowing).toBe(true);
  jest.advanceTimersByTime(1);
  mockInterstitial.addAdHiddenEventListener.mock.calls[0][0]({ adUnitId: 'interstitial' });
  expect(store.useAdsStore.getState().fullScreenAdShowing).toBe(false);
  expect(hidden).toHaveBeenCalledTimes(2);
});

it('dispatches by ad unit, isolates throwing subscribers, and records ad clicks as external', async () => {
  const { service, events } = loadAds();
  await service.startAds();
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  const receiver = jest.fn();
  const other = jest.fn();
  events.subscribeAdEvents('interstitial', () => { throw new Error('subscriber'); });
  const unsubscribe = events.subscribeAdEvents('interstitial', receiver);
  events.subscribeAdEvents('other', other);
  mockInterstitial.addAdClickedEventListener.mock.calls[0][0]({ adUnitId: 'interstitial' });
  expect(receiver).toHaveBeenCalledWith({ type: 'clicked', adUnitId: 'interstitial' });
  expect(other).not.toHaveBeenCalled();
  expect(mockRunExternal).toHaveBeenCalledWith('ad-click', expect.any(Function));
  unsubscribe();
  mockInterstitial.addAdLoadedEventListener.mock.calls[0][0]({ adUnitId: 'interstitial' });
  expect(receiver).toHaveBeenCalledTimes(1);
  warn.mockRestore();
});

it.each(['expo-go', 'missing-policy', 'rejected-consent'] as const)('skips tracking and ad preload for %s', async (condition) => {
  if (condition === 'expo-go') mockIsExpoGo.mockReturnValue(true);
  if (condition === 'missing-policy') mockExtra.applovinPrivacyPolicyUrl = '';
  if (condition === 'rejected-consent') mockMax.initialize.mockRejectedValueOnce(new Error('SDK error'));
  const { service } = loadAds();
  await expect(service.startAds()).resolves.toBe(condition === 'rejected-consent' ? 'failed' : 'disabled');
  expect(mockMax.initialize).toHaveBeenCalledTimes(condition === 'rejected-consent' ? 1 : 0);
  expect(mockAdjust.initSdk).not.toHaveBeenCalled();
  expect(mockInterstitial.loadAd).not.toHaveBeenCalled();
});

it('does not request an interstitial from a dev build outside the MAX test mode', async () => {
  mockMax.initialize.mockResolvedValue({ consentFlowUserGeography: 'O', isTestModeEnabled: false });
  const { service } = loadAds();
  await expect(service.startAds()).resolves.toBe('ready');
  expect(mockInterstitial.loadAd).not.toHaveBeenCalled();
});

it('opens the MAX debugger after SDK startup in the development client', async () => {
  const { service } = loadAds();
  await expect(service.openMediationDebugger()).resolves.toBe(true);
  expect(mockMax.showMediationDebugger).toHaveBeenCalledTimes(1);
  expect(mockMax.initialize.mock.invocationCallOrder[0]).toBeLessThan(
    mockMax.showMediationDebugger.mock.invocationCallOrder[0],
  );
});

it('leaves the debugger closed when native ads are unavailable', async () => {
  mockIsExpoGo.mockReturnValue(true);
  const { service } = loadAds();
  await expect(service.openMediationDebugger()).resolves.toBe(false);
  expect(mockMax.showMediationDebugger).not.toHaveBeenCalled();
});

it('does not initialize MAX or open the debugger in a release build', async () => {
  const runtime = globalThis as typeof globalThis & { __DEV__: boolean };
  const dev = jest.replaceProperty(runtime, '__DEV__', false);
  try {
    const { service } = loadAds();
    await expect(service.openMediationDebugger()).resolves.toBe(false);
    expect(mockMax.initialize).not.toHaveBeenCalled();
    expect(mockMax.showMediationDebugger).not.toHaveBeenCalled();
  } finally {
    dev.restore();
  }
});
