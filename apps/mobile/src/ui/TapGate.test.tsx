import { Menu } from 'lucide-react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { useAdsStore } from '@/ads/adsStore';
import { setInterstitialFlags } from '@/ads/interstitial';
import { showInterstitial } from '@/ads/adsService';
import { dispatchAdEvent } from '@/ads/adEvents';
import { ThemeProvider } from '@/theme/ThemeProvider';

import { IconButton } from './IconButton';

jest.mock('@/ads/adsConfig', () => ({ getAdsConfig: () => ({ interstitialId: 'interstitial-unit' }) }));
jest.mock('@/ads/adsService', () => ({ showInterstitial: jest.fn(() => true) }));
jest.mock('@/lib/externalActivity', () => ({ isExternal: () => false }));

const mockShowInterstitial = showInterstitial as jest.MockedFunction<typeof showInterstitial>;

// Ads user: already dismissed the paywall without buying 3 times, so every tap is an interstitial trigger.
function setAdsUserMode(): void {
  useAdsStore.setState({ status: 'ready', fullScreenAdShowing: false });
  setInterstitialFlags({
    route: '/',
    vipStatus: 'non-vip',
    startupPaywallComplete: true,
    paywallOpen: false,
    consentOpen: false,
    paywallDismissalsWithoutPurchase: 3,
  });
}

async function renderMenuButton(noInterstitial: boolean, onOpenMenu: () => void): Promise<void> {
  await render(
    <ThemeProvider mode="light">
      <IconButton
        icon={Menu}
        accessibilityLabel="Open menu"
        onPress={onOpenMenu}
        noInterstitial={noInterstitial}
        testID="menu"
      />
    </ThemeProvider>,
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  mockShowInterstitial.mockReset().mockReturnValue(true);
  setAdsUserMode();
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

describe('Menu button (R-25: opening the drawer is not an interstitial trigger)', () => {
  it('does not show an interstitial for an ads user, and still opens the menu', async () => {
    const onOpenMenu = jest.fn();
    await renderMenuButton(true, onOpenMenu);
    await fireEvent.press(screen.getByTestId('menu'));

    expect(mockShowInterstitial).not.toHaveBeenCalled();
    expect(onOpenMenu).toHaveBeenCalledTimes(1);
  });

  it('control: the same ads user tap without noInterstitial does show an interstitial', async () => {
    const onOpenMenu = jest.fn();
    await renderMenuButton(false, onOpenMenu);
    await fireEvent.press(screen.getByTestId('menu'));

    expect(mockShowInterstitial).toHaveBeenCalledTimes(1);
    expect(onOpenMenu).not.toHaveBeenCalled();

    // The press runs only after the ad closes: dispatching `hidden` releases the gated press.
    dispatchAdEvent({ type: 'hidden', adUnitId: 'interstitial-unit' });
    expect(onOpenMenu).toHaveBeenCalledTimes(1);
  });
});
