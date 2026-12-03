import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from 'expo-router';
import { useDrawerStatus, type DrawerNavigationProp } from 'expo-router/drawer';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import * as Location from 'expo-location';
import { requestReview } from 'expo-store-review';
import { useEffect } from 'react';
import { AppState, Pressable, Share, Text, View, type AppStateStatus } from 'react-native';

import { ApiError, apiRequest } from '@/api/client';
import i18n, { apiLang } from '@/i18n';
import { DEFAULT_PERSISTED_SETTINGS, SETTINGS_STORAGE_KEY, useSettingsStore } from '@/settings/store';
import { LOCATIONS_STORAGE_KEY, useLocationsStore, type SavedLocation } from '@/locations/store';
import { ScreenHeader } from '@/ui/ScreenHeader';
import rainJson from '@/weather/__fixtures__/rain.json';
import { useWeatherStore, WEATHER_STORAGE_KEY } from '@/weather/store';

import HomeRoute from '../../app/(drawer)/index';
import DrawerLayout from '../../app/(drawer)/_layout';
import AddLocationRoute from '../../app/add-location';
import RootLayout from '../../app/_layout';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// The drawer navigator animates with reanimated (on worklets), which have no native runtime under Jest.
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/lib/module/mock'));
// Under the native Jest platform reanimated's mock still runs its native initializer, which throws on the JS
// fallback module (`setCSSEventHandler is not available in JSReanimated`); the initializer has no job in tests.
jest.mock('react-native-reanimated/src/initializers', () => ({ initializeReanimatedModule: () => {} }));
jest.mock('react-native-reanimated', () => jest.requireActual('react-native-reanimated/mock'));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { name: 'Weather', version: '1.2.3', android: { package: 'app.liveweather.android' } } },
}));
jest.mock('expo-store-review', () => ({ requestReview: jest.fn(async () => {}) }));
let mockDeviceLocale = 'en-US';
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: mockDeviceLocale }] }));
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  requestForegroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  reverseGeocodeAsync: jest.fn(),
}));

// Only the HTTP call is faked: weather answers with a fixture, anything else (geo lists) is offline.
jest.mock('@/api/client', () => ({ ...jest.requireActual('@/api/client'), apiRequest: jest.fn() }));

const HANOI: SavedLocation = { id: '21.03,105.85', name: 'Hanoi', country: 'VN', lat: 21.03, lon: 105.85 };

// Home stub exposes the drawer state and open/close controls (the real ☰ lives in HomeHeader, layer 4).
function HomeStub() {
  const navigation = useNavigation<DrawerNavigationProp<Record<string, undefined>>>();
  return (
    <View>
      <Text>Home screen</Text>
      <Text testID="drawer-status">{useDrawerStatus()}</Text>
      <Pressable testID="open-menu" onPress={() => navigation.openDrawer()} />
      <Pressable testID="close-menu" onPress={() => navigation.closeDrawer()} />
    </View>
  );
}

const leaf = (label: string) =>
  function LeafStub() {
    return <Text>{label}</Text>;
  };

// Records the API language a screen sees in its mount effect (where Home starts its weather fetch).
let langSeenOnMount: string[] = [];
function MountLangProbe() {
  useEffect(() => {
    langSeenOnMount.push(apiLang());
  }, []);
  return <Text>Probe screen</Text>;
}

// Real root + drawer layouts; leaf screens are stubs so the test covers only the shell.
// `realScreens` swaps in the real Home and add-location routes (G1/G2 flows).
function renderApp(initialUrl = '/', realScreens = false) {
  return renderRouter(
    {
      _layout: RootLayout,
      '(drawer)/_layout': DrawerLayout,
      '(drawer)/index': realScreens ? HomeRoute : HomeStub,
      onboarding: leaf('Onboarding screen'),
      'add-location': realScreens ? AddLocationRoute : leaf('Add location screen'),
      locations: leaf('Locations screen'),
      // Outside (drawer): a push deep link lands here directly (G7, decision #33).
      hourly: leaf('Hourly screen'),
      daily: leaf('Daily screen'),
      probe: MountLangProbe,
      settings: () => <ScreenHeader title="Settings" onBack={() => {}} />,
    },
    { initialUrl },
  );
}

let appStateHandlers: ((state: AppStateStatus) => void)[] = [];
let appStateRemovals: jest.Mock[] = [];

async function bringAppToForeground() {
  await act(async () => {
    appStateHandlers.forEach((handler) => handler('active'));
  });
}

beforeEach(async () => {
  appStateHandlers = [];
  appStateRemovals = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type, handler) => {
    const remove = jest.fn();
    if (type === 'change') {
      appStateHandlers.push(handler as (state: AppStateStatus) => void);
      appStateRemovals.push(remove);
    }
    return { remove };
  });
  jest.mocked(Location.getForegroundPermissionsAsync).mockClear();
  jest.mocked(apiRequest).mockImplementation(async (path: string) => {
    if (path === '/v1/weather') return rainJson;
    throw new ApiError({ kind: 'offline' });
  });
  useWeatherStore.setState({ entries: {} });
  jest.mocked(Location.requestForegroundPermissionsAsync).mockClear();
  mockDeviceLocale = 'en-US';
  useSettingsStore.setState({ ...DEFAULT_PERSISTED_SETTINGS, onboardingDone: true });
  useLocationsStore.setState({ saved: [HANOI], selectedId: null, lastGps: null, gpsDenied: false });
  await i18n.changeLanguage('en');
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('startup gate (R-20/R-22)', () => {
  it('sends a first launch to onboarding', async () => {
    useSettingsStore.setState({ onboardingDone: false });
    const app = await renderApp();
    expect(app.getPathname()).toBe('/onboarding');
    expect(screen.getByText('Onboarding screen')).toBeTruthy();
  });

  it('keeps an onboarded user without any location on Home (S11), drawer still usable (decision #30)', async () => {
    useLocationsStore.setState({ saved: [] });
    const app = await renderApp('/', true);
    expect(app.getPathname()).toBe('/');
    expect(screen.getByText('No location selected')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Open menu'));
    await fireEvent.press(screen.getByTestId('drawer-item-settings'));
    expect(app.getPathname()).toBe('/settings');
  });

  it('Back from add-location with no location returns to Home S11 without looping', async () => {
    useLocationsStore.setState({ saved: [] });
    const app = await renderApp('/add-location', true);
    expect(app.getPathname()).toBe('/add-location');
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(app.getPathname()).toBe('/');
    expect(screen.getByText('No location selected')).toBeTruthy();
  });

  it('opens Home when onboarding is done and a location exists', async () => {
    const app = await renderApp();
    expect(app.getPathname()).toBe('/');
    expect(screen.getByText('Home screen')).toBeTruthy();
  });

  it('waits for both persisted stores before deciding (no add-location flash on cold start)', async () => {
    // Cold start: memory still holds defaults while AsyncStorage holds a returning user.
    useSettingsStore.setState({ onboardingDone: false });
    useLocationsStore.setState({ saved: [] });
    const stored: Record<string, string> = {
      [SETTINGS_STORAGE_KEY]: JSON.stringify({ state: { ...DEFAULT_PERSISTED_SETTINGS, onboardingDone: true }, version: 0 }),
      [LOCATIONS_STORAGE_KEY]: JSON.stringify({ state: { saved: [HANOI], selectedId: null, lastGps: null }, version: 0 }),
    };
    let releaseStorage: () => void = () => {};
    const storageReady = new Promise<void>((resolve) => {
      releaseStorage = resolve;
    });
    jest.spyOn(AsyncStorage, 'getItem').mockImplementation(async (key: string) => {
      await storageReady;
      return stored[key] ?? null;
    });
    void useSettingsStore.persist.rehydrate();
    void useLocationsStore.persist.rehydrate();

    const app = await renderApp();
    expect(app.getPathname()).not.toBe('/add-location');
    expect(app.getPathname()).not.toBe('/onboarding');
    expect(screen.queryByText('Home screen')).toBeNull();
    expect(Location.getForegroundPermissionsAsync).not.toHaveBeenCalled();

    await act(async () => {
      releaseStorage();
    });
    expect(app.getPathname()).toBe('/');
    expect(screen.getByText('Home screen')).toBeTruthy();
  });
});

describe('deep links pass the onboarding gate (G7, decision #33)', () => {
  it.each(['/hourly', '/daily'])('sends a deep link to %s to onboarding before onboarding is done', async (url) => {
    useSettingsStore.setState({ onboardingDone: false });
    const app = await renderApp(url);
    expect(app.getPathname()).toBe('/onboarding');
    expect(screen.getByText('Onboarding screen')).toBeTruthy();
  });

  it('opens a deep link directly once onboarding is done', async () => {
    const app = await renderApp('/hourly');
    expect(app.getPathname()).toBe('/hourly');
    expect(screen.getByText('Hourly screen')).toBeTruthy();
  });
});

describe('startup when stored data cannot be read', () => {
  afterEach(async () => {
    jest.restoreAllMocks();
    await Promise.all([useSettingsStore, useLocationsStore, useWeatherStore].map((store) => store.persist.rehydrate()));
  });

  // Memory holds the defaults of a fresh install; the failed read must not leave a blank screen.
  async function rehydrateWith(getItem: (key: string) => Promise<string | null>) {
    useSettingsStore.setState({ onboardingDone: false });
    useLocationsStore.setState({ saved: [] });
    jest.spyOn(AsyncStorage, 'getItem').mockImplementation(getItem);
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    await useSettingsStore.persist.rehydrate();
    await useLocationsStore.persist.rehydrate();
  }

  it.each([
    ['the storage read rejects', () => Promise.reject(new Error('disk I/O error'))],
    ['the stored JSON is corrupt', () => Promise.resolve('{"state": {corrupt')],
  ])('still renders the app with defaults when %s', async (_case, getItem) => {
    await rehydrateWith(getItem);
    const app = await renderApp();
    expect(app.getPathname()).toBe('/onboarding');
    expect(screen.getByText('Onboarding screen')).toBeTruthy();
    expect(console.warn).toHaveBeenCalled();
  });

  it('recovers settings and saved locations on foreground before the next GPS persistence', async () => {
    const cached = { data: rainJson, lang: 'en', fetchedAtMs: 0 };
    const stored: Record<string, string> = {
      [SETTINGS_STORAGE_KEY]: JSON.stringify({ state: { ...DEFAULT_PERSISTED_SETTINGS, language: 'vi' }, version: 0 }),
      [LOCATIONS_STORAGE_KEY]: JSON.stringify({ state: { saved: [HANOI], selectedId: null, lastGps: null }, version: 0 }),
      [WEATHER_STORAGE_KEY]: JSON.stringify({ state: { cache: { [HANOI.id]: cached } }, version: 1 }),
    };
    let failing = true;
    await rehydrateWith(async (key) => {
      if (failing) throw new Error('read failed');
      return stored[key] ?? null;
    });
    await useWeatherStore.persist.rehydrate();
    await renderApp();
    expect(useLocationsStore.getState().saved).toEqual([]);

    const write = jest.spyOn(AsyncStorage, 'setItem');
    write.mockClear();
    failing = false;
    await bringAppToForeground();

    expect(i18n.language).toBe('vi');
    expect(useLocationsStore.getState().saved).toEqual([HANOI]);
    expect(useWeatherStore.getState().entries[HANOI.id]?.cached).toEqual(cached);
    expect(write).toHaveBeenCalledWith(LOCATIONS_STORAGE_KEY, stored[LOCATIONS_STORAGE_KEY]);
  });
});

describe('drawer menu (R-25)', () => {
  it('opens and closes', async () => {
    await renderApp();
    expect(screen.getByTestId('drawer-status')).toHaveTextContent('closed');
    await fireEvent.press(screen.getByTestId('open-menu'));
    expect(screen.getByTestId('drawer-status')).toHaveTextContent('open');
    await fireEvent.press(screen.getByTestId('close-menu'));
    expect(screen.getByTestId('drawer-status')).toHaveTextContent('closed');
  });

  it.each([
    ['drawer-item-locations', '/locations', 'Locations screen'],
    ['drawer-item-settings', '/settings', 'Settings'],
  ])('%s closes the drawer and navigates to %s', async (itemTestID, pathname, screenText) => {
    const app = await renderApp();
    await fireEvent.press(screen.getByTestId('open-menu'));
    await fireEvent.press(screen.getByTestId(itemTestID));
    expect(app.getPathname()).toBe(pathname);
    expect(screen.getByText(screenText)).toBeTruthy();
  });

  it('the Home header ☰ opens the drawer, whose header shows "{location} · {temp} {description}" (G1)', async () => {
    await renderApp('/', true);
    // No navigator header bar on Home: the only "Hanoi" title comes from HomeHeader.
    expect(screen.queryByText('Home')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Open menu'));
    expect(screen.getByTestId('drawer-current-place')).toHaveTextContent('Hanoi · 26° mưa vừa');
  });

  it('shows the drawer items for Phase 3', async () => {
    await renderApp();
    const drawer = within(screen.getByTestId('drawer-content'));
    expect(drawer.getAllByRole('button').map((item) => item.props.accessibilityLabel)).toEqual([
      'Locations', 'Settings', 'Rate app', 'Share',
    ]);
    for (const hiddenKey of ['removeAds', 'yourPlan']) {
      expect(drawer.queryByText(i18n.t(`drawer:${hiddenKey}`))).toBeNull();
    }
  });

  it('closes the drawer and opens the Play review when Rating is pressed', async () => {
    await renderApp();
    await fireEvent.press(screen.getByTestId('open-menu'));
    await fireEvent.press(screen.getByTestId('drawer-item-rate'));
    expect(screen.getByTestId('drawer-status')).toHaveTextContent('closed');
    expect(requestReview).toHaveBeenCalledTimes(1);
  });

  it('closes the drawer and opens the share sheet when Share is pressed', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    await renderApp();
    await fireEvent.press(screen.getByTestId('open-menu'));
    await fireEvent.press(screen.getByTestId('drawer-item-share'));
    expect(screen.getByTestId('drawer-status')).toHaveTextContent('closed');
    expect(share).toHaveBeenCalledWith({
      message: 'https://play.google.com/store/apps/details?id=app.liveweather.android',
    });
  });
});

describe('root shell', () => {
  it.each(['/', '/settings'])('renders exactly one BannerSlot (R-41) on %s', async (url) => {
    await renderApp(url);
    expect(screen.getAllByTestId('banner-slot')).toHaveLength(1);
  });

  it('has i18n ready before the first screen renders (no raw keys, F12)', async () => {
    await renderApp('/settings');
    expect(screen.getByLabelText('Back')).toBeTruthy();
    expect(screen.queryByLabelText('back')).toBeNull();
  });

  it('applies the stored language at launch', async () => {
    useSettingsStore.setState({ language: 'vi' });
    await renderApp('/settings');
    expect(i18n.language).toBe('vi');
    expect(screen.getByLabelText('Quay lại')).toBeTruthy();
  });

  it("applies the stored language before screens' mount effects run (API lang for the first fetch)", async () => {
    langSeenOnMount = [];
    useSettingsStore.setState({ language: 'vi' });
    await renderApp('/probe');
    expect(langSeenOnMount).toEqual(['vi']);
  });

  it('re-resolves an `auto` language from the device locale when the app becomes active (R-23)', async () => {
    await renderApp();
    expect(i18n.language).toBe('en');
    mockDeviceLocale = 'vi-VN';
    await bringAppToForeground();
    expect(i18n.language).toBe('vi');
  });

  it('removes its AppState listeners on unmount', async () => {
    const app = await renderApp();
    expect(appStateRemovals.length).toBeGreaterThanOrEqual(2);
    await app.unmount();
    appStateRemovals.forEach((remove) => expect(remove).toHaveBeenCalled());
  });

  it('re-checks GPS without a prompt at launch and on every foreground (F1)', async () => {
    await renderApp();
    expect(Location.getForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
    await bringAppToForeground();
    expect(Location.getForegroundPermissionsAsync).toHaveBeenCalledTimes(2);
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });
});
