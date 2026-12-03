import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { DrawerContentComponentProps } from 'expo-router/drawer';

import { setInterstitialFlags } from '@/ads/interstitial';
import { useAdsStore } from '@/ads/adsStore';
import { restoreHeldPurchases, type PurchaseOutcome } from '@/billing/purchase';
import i18n from '@/i18n';
import { useAppLanguage } from '@/navigation/appLifecycle';
import { DrawerContent } from '@/navigation/DrawerContent';
import { DEFAULT_SETTINGS } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { useVipStore } from '@/premium/vipStore';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { useUiStore } from '@/ui/uiStore';

import { SettingsScreen } from './SettingsScreen';

// Billing configuration is a per-test switch; the subscription ids match the paywall's ids.
let mockBillingOn = true;
const mockPush = jest.fn();
const mockCloseDrawer = jest.fn();
const mockShowCmp = jest.fn<Promise<null>, []>();

jest.mock('@/config/env', () => {
  const actual = jest.requireActual('@/config/env');
  return {
    ...actual,
    appEnv: {
      ...actual.appEnv,
      subscriptions: { weeklyId: 'weekly_sku', yearlyId: 'yearly_sku', monthlyId: 'monthly_sku' },
    },
    isBillingConfigured: () => mockBillingOn,
  };
});
jest.mock('@/billing/purchase', () => ({ restoreHeldPurchases: jest.fn() }));
jest.mock('@/ads/interstitial', () => ({ setInterstitialFlags: jest.fn() }));
jest.mock('react-native-applovin-max', () => ({ AppLovinMAX: { showCmpForExistingUser: () => mockShowCmp() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: mockPush }) }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US' }] }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.2.3', android: { package: 'com.example.weather' } } },
}));

// Mirrors the app root: the stored language is applied to i18n before the screen renders.
function ThemedSettings() {
  useAppLanguage();
  const mode = useSettingsStore((state) => state.theme);
  return (
    <ThemeProvider mode={mode}>
      <SettingsScreen />
    </ThemeProvider>
  );
}

async function renderSettings() {
  return render(<ThemedSettings />);
}

async function renderDrawer() {
  // Only navigation.closeDrawer is exercised; the navigator's state and descriptors are unused here.
  const props = { navigation: { closeDrawer: mockCloseDrawer } } as unknown as DrawerContentComponentProps;
  return render(
    <ThemeProvider mode="light">
      <DrawerContent {...props} />
    </ThemeProvider>,
  );
}

// A VIP install whose subscription runs well past the test date (expiresAt is unix seconds).
const FUTURE_EXPIRY_SECONDS = 4_102_444_800;

function setVip() {
  useVipStore.setState({
    status: 'vip',
    vip: { active: true, productId: 'yearly_sku', expiresAt: FUTURE_EXPIRY_SECONDS, willRenew: true },
  });
}

beforeEach(async () => {
  mockBillingOn = true;
  mockPush.mockClear();
  mockCloseDrawer.mockClear();
  mockShowCmp.mockReset();
  mockShowCmp.mockResolvedValue(null);
  jest.mocked(restoreHeldPurchases).mockReset();
  jest.mocked(setInterstitialFlags).mockClear();
  useSettingsStore.setState({ ...DEFAULT_SETTINGS, units: { ...DEFAULT_SETTINGS.units } });
  useVipStore.setState({ status: 'non-vip', vip: null, billingRef: null });
  useAdsStore.setState({ consentRegion: 'unknown' });
  useUiStore.setState({ sheetOpen: false, consentOpen: false });
  await i18n.changeLanguage('en');
});

describe('Settings plan row (S12)', () => {
  it('shows "Your plan" with the plan name and renewal date for a VIP install', async () => {
    setVip();
    await renderSettings();
    const row = screen.getByTestId('settings-your-plan');
    expect(within(row).getByText('Your plan')).toBeTruthy();
    expect(within(row).getByText(/^Yearly · Renews /)).toBeTruthy();
    expect(screen.queryByTestId('settings-remove-ads')).toBeNull();
  });

  it('offers "Remove ads" to a non-VIP install and opens the paywall', async () => {
    await renderSettings();
    await fireEvent.press(within(screen.getByTestId('settings-remove-ads')).getByText('Remove ads'));
    expect(mockPush).toHaveBeenCalledWith('/paywall');
  });

  it('hides plan, restore and Ad privacy rows when billing is off', async () => {
    mockBillingOn = false;
    useAdsStore.setState({ consentRegion: 'gdpr' });
    await renderSettings();
    expect(screen.queryByTestId('settings-your-plan')).toBeNull();
    expect(screen.queryByTestId('settings-remove-ads')).toBeNull();
    expect(screen.queryByTestId('settings-restore')).toBeNull();
    expect(screen.getByTestId('settings-ad-privacy')).toBeTruthy();
  });
});

describe('Settings restore (G-01)', () => {
  async function restoreAndReadMessage(result: () => Promise<PurchaseOutcome[]>) {
    jest.mocked(restoreHeldPurchases).mockImplementation(result);
    await renderSettings();
    await fireEvent.press(screen.getByTestId('settings-restore'));
    return (await screen.findByTestId('settings-restore-message')).props.children;
  }

  it('reports a verified purchase as restored', async () => {
    expect(await restoreAndReadMessage(() => Promise.resolve([{ status: 'verified' }]))).toBe('Plan restored');
  });

  it('reports an empty or rejected answer as no purchase found', async () => {
    expect(await restoreAndReadMessage(() => Promise.resolve([]))).toBe('No purchased plan found');
  });

  it('asks to retry later on a transient failure, never "no plan"', async () => {
    expect(await restoreAndReadMessage(() => Promise.resolve([{ status: 'retry-later' }]))).toBe(
      'Could not reach Google Play. Try again later.',
    );
  });

  it('asks to retry later when the Play query throws (timeout / 503)', async () => {
    expect(await restoreAndReadMessage(() => Promise.reject(new Error('Play held-purchase query timed out')))).toBe(
      'Could not reach Google Play. Try again later.',
    );
  });

  it('shows a spinner while the restore is running', async () => {
    let finish: (value: PurchaseOutcome[]) => void = () => undefined;
    jest.mocked(restoreHeldPurchases).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await renderSettings();
    await fireEvent.press(screen.getByTestId('settings-restore'));
    expect(screen.getByTestId('settings-restore').props.accessibilityState).toMatchObject({ busy: true });
    await act(async () => finish([{ status: 'verified' }]));
    await waitFor(() =>
      expect(screen.getByTestId('settings-restore').props.accessibilityState).toMatchObject({ busy: false }),
    );
  });
});

describe('Settings Ad privacy (GDPR only, consent flag R-41)', () => {
  it('is hidden outside the GDPR region', async () => {
    await renderSettings();
    expect(screen.queryByTestId('settings-ad-privacy')).toBeNull();
  });

  it('opens the consent form, raises consentOpen while it is open, and clears it after close', async () => {
    useAdsStore.setState({ consentRegion: 'gdpr' });
    let closeForm: () => void = () => undefined;
    mockShowCmp.mockReturnValue(new Promise<null>((resolve) => (closeForm = () => resolve(null))));
    await renderSettings();

    await fireEvent.press(screen.getByTestId('settings-ad-privacy'));
    expect(setInterstitialFlags).toHaveBeenCalledWith({ consentOpen: true });
    expect(useUiStore.getState().consentOpen).toBe(true);

    await act(async () => closeForm());
    expect(setInterstitialFlags).toHaveBeenLastCalledWith({ consentOpen: false });
    expect(useUiStore.getState().consentOpen).toBe(false);
  });

  it('clears consentOpen even when the form fails', async () => {
    useAdsStore.setState({ consentRegion: 'gdpr' });
    mockShowCmp.mockRejectedValue(new Error('CMP not integrated'));
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await renderSettings();

    await fireEvent.press(screen.getByTestId('settings-ad-privacy'));
    await waitFor(() => expect(useUiStore.getState().consentOpen).toBe(false));
    expect(setInterstitialFlags).toHaveBeenLastCalledWith({ consentOpen: false });
  });
});

describe('Drawer plan entry (S12)', () => {
  it('shows "Your plan" for a VIP install and opens Settings', async () => {
    setVip();
    await renderDrawer();
    await fireEvent.press(screen.getByTestId('drawer-item-plan'));
    expect(mockCloseDrawer).toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith('/settings');
  });

  it('shows "Remove ads" for a non-VIP install and opens the paywall', async () => {
    await renderDrawer();
    expect(screen.queryByTestId('drawer-item-plan')).toBeNull();
    await fireEvent.press(screen.getByTestId('drawer-item-remove-ads'));
    expect(mockPush).toHaveBeenCalledWith('/paywall');
  });

  it('hides the entry when billing is off', async () => {
    mockBillingOn = false;
    await renderDrawer();
    expect(screen.queryByTestId('drawer-item-remove-ads')).toBeNull();
    expect(screen.queryByTestId('drawer-item-plan')).toBeNull();
  });
});
