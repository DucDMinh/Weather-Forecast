import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';

import { GEOCODE_TIMEOUT_MS, GPS_FIX_TIMEOUT_MS, refreshGpsLocation } from './gps';
import { LOCATIONS_STORAGE_KEY, selectHomeLocations, selectNeedsLocation, useLocationsStore } from './store';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Background APIs are mocked only so the tests can prove they are never called (R-22).
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(),
  getForegroundPermissionsAsync: jest.fn(),
  requestBackgroundPermissionsAsync: jest.fn(),
  getBackgroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  reverseGeocodeAsync: jest.fn(),
}));

const location = jest.mocked(Location);
const HANOI = { name: 'Hanoi', country: 'VN', lat: 21.0245, lon: 105.84117 };
const PREVIOUS_FIX = { lat: 1, lon: 2, name: 'Old', country: 'SG' };

function permission(granted: boolean, canAskAgain = true) {
  return { granted, canAskAgain, status: granted ? 'granted' : 'denied', expires: 'never' } as Location.LocationPermissionResponse;
}

function grantWithPosition(latitude: number, longitude: number) {
  location.requestForegroundPermissionsAsync.mockResolvedValue(permission(true));
  location.hasServicesEnabledAsync.mockResolvedValue(true);
  location.getCurrentPositionAsync.mockResolvedValue(positionAt(latitude, longitude));
}

function positionAt(latitude: number, longitude: number): Location.LocationObject {
  return {
    coords: { latitude, longitude, altitude: null, accuracy: 10, altitudeAccuracy: null, heading: null, speed: null },
    timestamp: 0,
  };
}

function expectNoBackgroundPermissionCalls() {
  expect(location.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
  expect(location.getBackgroundPermissionsAsync).not.toHaveBeenCalled();
}

afterEach(() => {
  jest.useRealTimers();
});

beforeEach(async () => {
  // Reset only expo-location: jest.resetAllMocks() would also wipe the AsyncStorage mock.
  for (const fn of Object.values(location)) {
    if (jest.isMockFunction(fn)) {
      fn.mockReset();
    }
  }
  await AsyncStorage.clear();
  useLocationsStore.setState(useLocationsStore.getInitialState(), true);
});

describe('refreshGpsLocation', () => {
  it('handles a refused permission without crashing and sets gpsDenied', async () => {
    location.requestForegroundPermissionsAsync.mockResolvedValue(permission(false, false));

    await expect(refreshGpsLocation()).resolves.toEqual({ status: 'denied', canAskAgain: false });

    const state = useLocationsStore.getState();
    expect(state.gpsDenied).toBe(true);
    expect(selectNeedsLocation(state)).toBe(true);
    expect(location.getCurrentPositionAsync).not.toHaveBeenCalled();
    expectNoBackgroundPermissionCalls();
  });

  it('falls back to saved locations when permission is refused', async () => {
    useLocationsStore.getState().addLocation(HANOI);
    location.requestForegroundPermissionsAsync.mockResolvedValue(permission(false));

    await refreshGpsLocation();

    const state = useLocationsStore.getState();
    expect(selectNeedsLocation(state)).toBe(false);
    expect(selectHomeLocations(state).map((home) => home.name)).toEqual(['Hanoi']);
  });

  it('treats location services turned off like a refusal', async () => {
    location.requestForegroundPermissionsAsync.mockResolvedValue(permission(true));
    location.hasServicesEnabledAsync.mockResolvedValue(false);

    await expect(refreshGpsLocation()).resolves.toEqual({ status: 'services_off' });
    expect(useLocationsStore.getState().gpsDenied).toBe(true);
    expect(location.getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  it('stores and persists the fix with the reverse-geocoded name', async () => {
    useLocationsStore.getState().setGpsDenied(true);
    grantWithPosition(10.8231, 106.6297);
    location.reverseGeocodeAsync.mockResolvedValue([
      { city: 'Ho Chi Minh City', isoCountryCode: 'VN' } as Location.LocationGeocodedAddress,
    ]);

    const fix = { lat: 10.8231, lon: 106.6297, name: 'Ho Chi Minh City', country: 'VN' };
    await expect(refreshGpsLocation()).resolves.toEqual({ status: 'ok', fix });

    const state = useLocationsStore.getState();
    expect(state.lastGps).toEqual(fix);
    expect(state.gpsDenied).toBe(false);
    expect(selectHomeLocations(state)[0]).toMatchObject({ isGps: true, name: 'Ho Chi Minh City' });
    await new Promise<void>((resolve) => setImmediate(resolve));
    const stored = JSON.parse((await AsyncStorage.getItem(LOCATIONS_STORAGE_KEY)) ?? '{}').state;
    expect(stored.lastGps).toEqual(fix);
    expectNoBackgroundPermissionCalls();
  });

  it('keeps the fix with a null name when reverse geocoding fails', async () => {
    grantWithPosition(48.85, 2.35);
    location.reverseGeocodeAsync.mockRejectedValue(new Error('geocoder unavailable'));

    await refreshGpsLocation();

    expect(useLocationsStore.getState().lastGps).toEqual({ lat: 48.85, lon: 2.35, name: null, country: null });
  });

  it('keeps the previous fix when reading the position fails', async () => {
    useLocationsStore.getState().setGpsFix(PREVIOUS_FIX);
    grantWithPosition(0, 0);
    location.getCurrentPositionAsync.mockRejectedValue(new Error('timeout'));

    await expect(refreshGpsLocation()).resolves.toEqual({ status: 'error' });
    expect(useLocationsStore.getState().lastGps).toEqual(PREVIOUS_FIX);
    expect(useLocationsStore.getState().gpsDenied).toBe(false);
  });

  it('returns error instead of throwing when the permission API fails', async () => {
    location.requestForegroundPermissionsAsync.mockRejectedValue(new Error('no activity'));

    await expect(refreshGpsLocation()).resolves.toEqual({ status: 'error' });
  });

  it('only checks (never prompts) the permission when askPermission is false', async () => {
    location.getForegroundPermissionsAsync.mockResolvedValue(permission(false));

    await expect(refreshGpsLocation({ askPermission: false })).resolves.toMatchObject({ status: 'denied' });
    expect(location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expectNoBackgroundPermissionCalls();
  });

  it('gives up with error after GPS_FIX_TIMEOUT_MS when no fix arrives, keeping the previous state', async () => {
    jest.useFakeTimers();
    useLocationsStore.getState().setGpsFix(PREVIOUS_FIX);
    grantWithPosition(0, 0);
    location.getCurrentPositionAsync.mockReturnValue(new Promise(() => {}));

    let settled = false;
    const refresh = refreshGpsLocation().then((result) => {
      settled = true;
      return result;
    });
    await jest.advanceTimersByTimeAsync(GPS_FIX_TIMEOUT_MS - 1);
    expect(settled).toBe(false);

    await jest.advanceTimersByTimeAsync(1);
    await expect(refresh).resolves.toEqual({ status: 'error' });
    expect(useLocationsStore.getState().lastGps).toEqual(PREVIOUS_FIX);
    expect(useLocationsStore.getState().gpsDenied).toBe(false);
  });

  it('keeps the fix with a null name after GEOCODE_TIMEOUT_MS when reverse geocoding hangs', async () => {
    jest.useFakeTimers();
    grantWithPosition(48.85, 2.35);
    location.reverseGeocodeAsync.mockReturnValue(new Promise(() => {}));

    let settled = false;
    const refresh = refreshGpsLocation().then((result) => {
      settled = true;
      return result;
    });
    await jest.advanceTimersByTimeAsync(GEOCODE_TIMEOUT_MS - 1);
    expect(settled).toBe(false);

    await jest.advanceTimersByTimeAsync(1);
    const fix = { lat: 48.85, lon: 2.35, name: null, country: null };
    await expect(refresh).resolves.toEqual({ status: 'ok', fix });
    expect(useLocationsStore.getState().lastGps).toEqual(fix);
    expect(useLocationsStore.getState().gpsDenied).toBe(false);
  });

  it('lets the most recent call win when overlapping refreshes resolve out of order', async () => {
    grantWithPosition(0, 0);
    location.reverseGeocodeAsync.mockResolvedValue([]);
    let resolveSlowFix: (position: Location.LocationObject) => void = () => {};
    location.getCurrentPositionAsync
      .mockReturnValueOnce(new Promise((resolve) => (resolveSlowFix = resolve)))
      .mockResolvedValueOnce(positionAt(20, 20));

    const olderRefresh = refreshGpsLocation();
    const newerRefresh = refreshGpsLocation();
    await expect(newerRefresh).resolves.toMatchObject({ status: 'ok', fix: { lat: 20, lon: 20 } });

    resolveSlowFix(positionAt(10, 10));
    // The outdated call reports its own reading but must not overwrite the newer fix.
    await expect(olderRefresh).resolves.toMatchObject({ status: 'ok', fix: { lat: 10, lon: 10 } });
    expect(useLocationsStore.getState().lastGps).toMatchObject({ lat: 20, lon: 20 });
  });
});
