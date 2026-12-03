import { trackFullScreenAd, useAdsStore } from './adsStore';
import { dispatchAdEvent } from './adEvents';
import { maybeShowThen, setInterstitialFlags } from './interstitial';
import { showInterstitial } from './adsService';
import { useUiStore } from '@/ui/uiStore';
import { withTapGate } from '@/ui/TapGate';

const AD_UNIT_ID = 'interstitial-unit';
const DISPLAY_TIMEOUT_MS = 10_000;

jest.mock('./adsConfig', () => ({ getAdsConfig: () => ({ interstitialId: 'interstitial-unit' }) }));
jest.mock('./adsService', () => ({ showInterstitial: jest.fn(() => true) }));
jest.mock('@/lib/externalActivity', () => ({ isExternal: () => false }));

const mockShowInterstitial = showInterstitial as jest.MockedFunction<typeof showInterstitial>;

function readyForAds(): void {
  useAdsStore.setState({ status: 'ready', fullScreenAdShowing: false });
  setInterstitialFlags({
    route: '/',
    vipStatus: 'non-vip',
    startupPaywallComplete: true,
    paywallOpen: false,
    consentOpen: false,
    paywallDismissalsWithoutPurchase: 0,
  });
}

let clockMs = 1_000_000;

beforeEach(() => {
  jest.useFakeTimers();
  // Module-level last-shown time survives between tests, so each test starts an hour later.
  clockMs += 3_600_000;
  jest.setSystemTime(clockMs);
  mockShowInterstitial.mockReset().mockReturnValue(true);
  useAdsStore.setState({ status: 'idle', fullScreenAdShowing: false });
  useUiStore.setState({ sheetOpen: false });
  readyForAds();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('maybeShowThen', () => {
  it('calls next synchronously and shows nothing when the policy says no', () => {
    useAdsStore.setState({ status: 'idle' });
    const next = jest.fn();

    maybeShowThen({ kind: 'navigation' }, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(mockShowInterstitial).not.toHaveBeenCalled();
  });

  it('waits for the ad to close before calling next, exactly once', () => {
    const next = jest.fn();

    maybeShowThen({ kind: 'navigation' }, next);
    expect(mockShowInterstitial).toHaveBeenCalledTimes(1);
    expect(next).not.toHaveBeenCalled();

    dispatchAdEvent({ type: 'displayed', adUnitId: AD_UNIT_ID });
    dispatchAdEvent({ type: 'hidden', adUnitId: AD_UNIT_ID });
    dispatchAdEvent({ type: 'hidden', adUnitId: AD_UNIT_ID });
    jest.advanceTimersByTime(DISPLAY_TIMEOUT_MS * 2);

    expect(next).toHaveBeenCalledTimes(1);
  });

  it('calls next once when the ad fails to display', () => {
    const next = jest.fn();

    maybeShowThen({ kind: 'navigation' }, next);
    dispatchAdEvent({ type: 'displayFailed', adUnitId: AD_UNIT_ID, code: 1 });
    dispatchAdEvent({ type: 'hidden', adUnitId: AD_UNIT_ID });

    expect(mockShowInterstitial).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('calls next immediately when the ad service cannot show an ad', () => {
    mockShowInterstitial.mockReturnValue(false);
    const next = jest.fn();

    maybeShowThen({ kind: 'navigation' }, next);

    expect(mockShowInterstitial).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('calls next exactly at the display timeout, not before', () => {
    const next = jest.fn();

    maybeShowThen({ kind: 'navigation' }, next);
    jest.advanceTimersByTime(DISPLAY_TIMEOUT_MS - 1);
    expect(next).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(next).toHaveBeenCalledTimes(1);

    dispatchAdEvent({ type: 'hidden', adUnitId: AD_UNIT_ID });
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('keeps waiting after displayed, past the timeout, and calls next once on hidden', () => {
    const next = jest.fn();

    maybeShowThen({ kind: 'navigation' }, next);
    dispatchAdEvent({ type: 'displayed', adUnitId: AD_UNIT_ID });
    jest.advanceTimersByTime(DISPLAY_TIMEOUT_MS * 2);
    expect(next).not.toHaveBeenCalled();

    dispatchAdEvent({ type: 'hidden', adUnitId: AD_UNIT_ID });
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('releases the tracked full-screen flag when the ad never displays', () => {
    const next = jest.fn();

    maybeShowThen({ kind: 'navigation' }, next);
    trackFullScreenAd(AD_UNIT_ID); // mirrors adsService.showInterstitial, which tracks before showAd
    expect(useAdsStore.getState().fullScreenAdShowing).toBe(true);

    jest.advanceTimersByTime(DISPLAY_TIMEOUT_MS);

    expect(useAdsStore.getState().fullScreenAdShowing).toBe(false);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('does not show for a tap marked noInterstitial, even for ads users', () => {
    setInterstitialFlags({ paywallDismissalsWithoutPurchase: 3 });
    const next = jest.fn();

    maybeShowThen({ kind: 'tap', noInterstitial: true }, next);

    expect(mockShowInterstitial).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('does not show on excluded routes such as the paywall', () => {
    setInterstitialFlags({ route: '/paywall' });
    const next = jest.fn();

    maybeShowThen({ kind: 'navigation' }, next);

    expect(mockShowInterstitial).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('does not show while the bottom sheet is open', () => {
    useUiStore.setState({ sheetOpen: true });
    const next = jest.fn();

    maybeShowThen({ kind: 'navigation' }, next);

    expect(mockShowInterstitial).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('does not show for VIP users', () => {
    setInterstitialFlags({ vipStatus: 'vip' });
    const next = jest.fn();

    maybeShowThen({ kind: 'navigation' }, next);

    expect(mockShowInterstitial).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('fails closed until the startup, paywall and consent flows report in', () => {
    setInterstitialFlags({ startupPaywallComplete: false });
    const next = jest.fn();

    maybeShowThen({ kind: 'navigation' }, next);

    expect(mockShowInterstitial).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });
});

describe('withTapGate', () => {
  it('shows an interstitial for an ads user tap, then runs the press', () => {
    setInterstitialFlags({ paywallDismissalsWithoutPurchase: 3 });
    const onPress = jest.fn();

    withTapGate(onPress)();

    expect(mockShowInterstitial).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
    dispatchAdEvent({ type: 'hidden', adUnitId: AD_UNIT_ID });
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not trigger for a noInterstitial button, even for ads users', () => {
    setInterstitialFlags({ paywallDismissalsWithoutPurchase: 3 });
    const onPress = jest.fn();

    withTapGate(onPress, true)();

    expect(mockShowInterstitial).not.toHaveBeenCalled();
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
