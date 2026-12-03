import { fireEvent, render, screen } from '@testing-library/react-native';

import { useAdsStore } from '@/ads/adsStore';
import { setInterstitialFlags } from '@/ads/interstitial';
import { showInterstitial } from '@/ads/adsService';
import i18n from '@/i18n';
import { useLocationsStore } from '@/locations/store';
import { ThemeProvider } from '@/theme/ThemeProvider';

import { HomeHeader } from './HomeHeader';
import { HomeScreen } from './HomeScreen';

// R-43 / m-6: the two Home Menu buttons are noInterstitial, so an ads user opening the drawer sees no ad.
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/ads/adsConfig', () => ({ getAdsConfig: () => ({ interstitialId: 'interstitial-unit' }) }));
jest.mock('@/ads/adsService', () => ({ showInterstitial: jest.fn(() => true) }));
jest.mock('@/lib/externalActivity', () => ({ isExternal: () => false }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }), usePathname: () => '/' }));
jest.mock('@/api/client', () => ({ ...jest.requireActual('@/api/client'), apiRequest: jest.fn() }));

const menuLabel = () => i18n.t('home:openMenu');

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

let clockMs = 20_000_000;

// The interstitial gap is module state: each test starts an hour later, so a leftover lastShownAtMs cannot hide a regression.
beforeEach(() => {
  jest.useFakeTimers();
  clockMs += 3_600_000;
  jest.setSystemTime(clockMs);
  jest.mocked(showInterstitial).mockReset().mockReturnValue(true);
  setAdsUserMode();
  useLocationsStore.setState({ saved: [], selectedId: null });
});

afterEach(() => {
  jest.useRealTimers();
});

describe('Home Menu button never triggers an interstitial (m-6)', () => {
  it('HomeHeader: pressing Menu opens the menu and shows no ad for an ads user', async () => {
    const onOpenMenu = jest.fn();
    await render(
      <ThemeProvider mode="light">
        <HomeHeader
          locationName="Saigon"
          isGps={false}
          pageIndex={0}
          pageCount={1}
          nowSeconds={0}
          timeFormat="24h"
          dateFormat="DD/MM/YYYY"
          onOpenMenu={onOpenMenu}
          onAddLocation={jest.fn()}
        />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByLabelText(menuLabel()));

    expect(onOpenMenu).toHaveBeenCalledTimes(1);
    expect(showInterstitial).not.toHaveBeenCalled();
  });

  it('HomeScreen with no locations: pressing Menu opens the menu and shows no ad for an ads user', async () => {
    const onOpenMenu = jest.fn();
    await render(
      <ThemeProvider mode="light">
        <HomeScreen topInset={0} onOpenMenu={onOpenMenu} />
      </ThemeProvider>,
    );

    fireEvent.press(screen.getByLabelText(menuLabel()));

    expect(onOpenMenu).toHaveBeenCalledTimes(1);
    expect(showInterstitial).not.toHaveBeenCalled();
  });
});
