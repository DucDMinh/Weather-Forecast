import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

import i18n from '@/i18n';
import { refreshGpsLocation } from '@/locations/gps';
import { GPS_LOCATION_ID, LOCATIONS_STORAGE_KEY, locationKey, useLocationsStore, type GpsFix } from '@/locations/store';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { darkTheme } from '@/theme/tokens';
import rainFixture from '@/weather/__fixtures__/rain.json';
import { useWeatherStore, weatherKey, type WeatherEntry } from '@/weather/store';
import type { WeatherResponse } from '@/weather/types';

import { LocationsScreen, UNDO_WINDOW_MS } from './LocationsScreen';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const mockBack = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack, push: mockPush }) }));

jest.mock('@/locations/gps', () => ({ refreshGpsLocation: jest.fn() }));

const refreshGps = jest.mocked(refreshGpsLocation);
const fixture = rainFixture as WeatherResponse;

function saved(name: string, lat: number, lon: number) {
  return { id: locationKey(lat, lon), name, country: 'VN', lat, lon };
}

const HANOI = saved('Hanoi', 21.02, 105.84);
const SAIGON = saved('Saigon', 10.82, 106.63);
// locationKey = "-0.00,0.00" but weatherKey = "0.00,0.00" (F9): the cache must be found by weatherKey.
const NEAR_ZERO = saved('Null Island', -0.001, 0.004);
const GPS_FIX: GpsFix = { lat: 16.05, lon: 108.2, name: 'Da Nang', country: 'VN' };

function cachedEntry(): WeatherEntry {
  return { cached: { data: fixture, lang: 'en', fetchedAtMs: 0 }, status: 'ready', errorCode: null };
}

function seed(state: Partial<ReturnType<typeof useLocationsStore.getState>>) {
  useLocationsStore.setState({ saved: [], selectedId: null, lastGps: null, gpsDenied: false, ...state });
}

function renderScreen() {
  return render(
    <ThemeProvider mode="dark">
      <LocationsScreen />
    </ThemeProvider>,
  );
}

async function advance(ms: number) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

function cardIds(): string[] {
  return screen.getAllByTestId(/^location-card-/).map((card) => String(card.props.testID));
}

beforeAll(async () => {
  await i18n.changeLanguage('en');
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

beforeEach(async () => {
  // jest-expo's Linking.openSettings is already a jest.fn, so spyOn reuses it and its calls carry over.
  jest.clearAllMocks();
  mockBack.mockClear();
  mockPush.mockClear();
  refreshGps.mockReset();
  await AsyncStorage.clear();
  useWeatherStore.setState({ entries: {} });
  seed({});
});

describe('LocationsScreen (S4, R-22)', () => {
  it('lists the GPS card first, then saved locations in list order', async () => {
    seed({ lastGps: GPS_FIX, saved: [SAIGON, HANOI] });
    await renderScreen();

    expect(cardIds()).toEqual([`location-card-${GPS_LOCATION_ID}`, `location-card-${SAIGON.id}`, `location-card-${HANOI.id}`]);
    expect(screen.getByText('GPS')).toBeTruthy();
  });

  it('shows the cached temperature of a location', async () => {
    seed({ saved: [SAIGON] });
    useWeatherStore.setState({ entries: { [weatherKey(SAIGON)]: cachedEntry() } });
    await renderScreen();

    expect(screen.getByText(`${Math.round(fixture.current.temp ?? 0)}°`)).toBeTruthy();
  });

  it('selecting a card makes it the viewed location and returns to Home', async () => {
    seed({ lastGps: GPS_FIX, saved: [HANOI] });
    await renderScreen();

    await fireEvent.press(screen.getByRole('button', { name: /^Hanoi/ }));
    expect(useLocationsStore.getState().selectedId).toBe(HANOI.id);
    expect(mockBack).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('button', { name: /^Da Nang/ }));
    expect(useLocationsStore.getState().selectedId).toBe(GPS_LOCATION_ID);
  });

  it('opens add-location from the search entry (search box focused) and the FAB (not focused)', async () => {
    seed({ saved: [HANOI] });
    await renderScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Search for a city' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add location' }));
    expect(mockPush).toHaveBeenNthCalledWith(1, { pathname: '/add-location', params: { focus: '1' } });
    expect(mockPush).toHaveBeenNthCalledWith(2, '/add-location');
  });
});

describe('LocationsScreen edit mode (S4a)', () => {
  it('reorders with up/down buttons and persists the new order', async () => {
    seed({ saved: [HANOI, SAIGON] });
    await renderScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Edit list' }));
    expect(screen.getByRole('button', { name: 'Move Hanoi up' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Move Hanoi down' }));

    expect(useLocationsStore.getState().saved.map((location) => location.name)).toEqual(['Saigon', 'Hanoi']);
    expect(cardIds()).toEqual(['location-card-gps-prompt', `location-card-${SAIGON.id}`, `location-card-${HANOI.id}`]);
    await waitFor(async () => {
      const stored = JSON.parse((await AsyncStorage.getItem(LOCATIONS_STORAGE_KEY)) ?? '{}');
      expect(stored.state.saved.map((location: { name: string }) => location.name)).toEqual(['Saigon', 'Hanoi']);
    });
  });

  it('deletes a location, then undo puts it back at its old position', async () => {
    seed({ saved: [HANOI, SAIGON] });
    await renderScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Edit list' }));
    // S4a: the delete icon is drawn in status.danger.
    // lucide draws `color` as the svg stroke.
    const [deleteIcon] = screen.getByRole('button', { name: 'Delete Hanoi' }).children;
    expect(typeof deleteIcon === 'object' ? deleteIcon.props.stroke : null).toBe(darkTheme.colors.status.danger);
    await fireEvent.press(screen.getByRole('button', { name: 'Delete Hanoi' }));
    expect(useLocationsStore.getState().saved).toEqual([SAIGON]);
    expect(screen.getByText('Deleted Hanoi')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(useLocationsStore.getState().saved).toEqual([HANOI, SAIGON]);
    expect(screen.queryByText('Deleted Hanoi')).toBeNull();
  });

  it('keeps the cache during the undo window, then drops it by weatherKey (F8, F9)', async () => {
    jest.useFakeTimers();
    seed({ saved: [NEAR_ZERO, HANOI] });
    useWeatherStore.setState({ entries: { '0.00,0.00': cachedEntry(), [weatherKey(HANOI)]: cachedEntry() } });
    await renderScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Edit list' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Delete Null Island' }));
    await advance(UNDO_WINDOW_MS - 1);
    expect(useWeatherStore.getState().entries['0.00,0.00']).toBeDefined();

    await advance(1);
    expect(Object.keys(useWeatherStore.getState().entries)).toEqual([weatherKey(HANOI)]);
    expect(screen.queryByText('Deleted Null Island')).toBeNull();
  });

  it('undo inside the window keeps the cached weather (offline undo loses nothing)', async () => {
    jest.useFakeTimers();
    seed({ saved: [HANOI, SAIGON] });
    useWeatherStore.setState({ entries: { [weatherKey(HANOI)]: cachedEntry() } });
    await renderScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Edit list' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Delete Hanoi' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    await advance(UNDO_WINDOW_MS);

    expect(useWeatherStore.getState().entries[weatherKey(HANOI)]).toBeDefined();
  });

  it('a second delete or leaving the screen makes the pending deletion final', async () => {
    seed({ saved: [HANOI, SAIGON] });
    useWeatherStore.setState({ entries: { [weatherKey(HANOI)]: cachedEntry(), [weatherKey(SAIGON)]: cachedEntry() } });
    const { unmount } = await renderScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Edit list' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Delete Hanoi' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Delete Saigon' }));
    expect(Object.keys(useWeatherStore.getState().entries)).toEqual([weatherKey(SAIGON)]);

    await unmount();
    expect(useWeatherStore.getState().entries).toEqual({});
  });

  it('keeps the cache when the GPS fix still uses the same rounded point', async () => {
    jest.useFakeTimers();
    seed({ lastGps: { ...GPS_FIX, lat: HANOI.lat, lon: HANOI.lon }, saved: [HANOI] });
    useWeatherStore.setState({ entries: { [weatherKey(HANOI)]: cachedEntry() } });
    await renderScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Edit list' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Delete Hanoi' }));
    await advance(UNDO_WINDOW_MS);

    expect(useWeatherStore.getState().entries[weatherKey(HANOI)]).toBeDefined();
  });
});

describe('LocationsScreen GPS states (S4b, S11)', () => {
  it('GPS denied: the GPS card explains the permission is off and TURN ON asks again', async () => {
    seed({ gpsDenied: true, lastGps: GPS_FIX, saved: [HANOI] });
    refreshGps.mockResolvedValue({ status: 'denied', canAskAgain: true });
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await renderScreen();

    expect(screen.getByText('Location permission is off')).toBeTruthy();
    expect(screen.queryByText('Da Nang')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'TURN ON' }));

    expect(refreshGps).toHaveBeenCalledTimes(1);
    expect(openSettings).not.toHaveBeenCalled();
  });

  it('permanently refused (from the call result) opens Android settings', async () => {
    seed({ gpsDenied: true, saved: [HANOI] });
    refreshGps.mockResolvedValue({ status: 'denied', canAskAgain: false });
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await renderScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'TURN ON' }));

    expect(openSettings).toHaveBeenCalledTimes(1);
  });

  it('a failing openSettings does not throw', async () => {
    seed({ gpsDenied: true, saved: [HANOI] });
    refreshGps.mockResolvedValue({ status: 'denied', canAskAgain: false });
    const openSettings = jest.spyOn(Linking, 'openSettings').mockRejectedValue(new Error('no settings activity'));
    await renderScreen();

    await expect(fireEvent.press(screen.getByRole('button', { name: 'TURN ON' }))).resolves.not.toThrow();
    expect(openSettings).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Location permission is off')).toBeTruthy();
  });

  it('GPS fix but no saved city: shows the empty hint under the GPS card', async () => {
    seed({ lastGps: GPS_FIX });
    await renderScreen();

    expect(screen.getByText('No saved locations yet. Tap + to add a city.')).toBeTruthy();
  });

  it('no location at all: shows the S11 state with an add-city button', async () => {
    seed({ gpsDenied: true });
    await renderScreen();

    expect(screen.getByText('No location selected')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'CHOOSE A CITY' }));
    expect(mockPush).toHaveBeenCalledWith('/add-location');
  });
});
