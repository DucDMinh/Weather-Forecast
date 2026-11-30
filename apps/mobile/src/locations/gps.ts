// Foreground-only GPS (R-22). Only the foreground permission API is ever used — the
// app never asks for background location (app.config.ts also blocks that permission).
// Refused permission or location services off → `gpsDenied`, so Home uses saved locations.
import * as Location from 'expo-location';

import { useLocationsStore, type GpsFix } from './store';

export type GpsRefreshResult =
  | { status: 'ok'; fix: GpsFix }
  // `canAskAgain: false` = refused permanently; the UI must send the user to Android settings.
  | { status: 'denied'; canAskAgain: boolean }
  | { status: 'services_off' }
  // Transient failure (no fix within GPS_FIX_TIMEOUT_MS, platform error): the previous fix and flag are kept.
  | { status: 'error' };

// Android can wait indefinitely for a first fix (indoors, cold GPS); give up so the UI stops spinning.
export const GPS_FIX_TIMEOUT_MS = 15_000;
// The platform geocoder can also hang (no network, Play Services busy); past this the fix is kept
// with `name: null` so a refresh never waits on a place name (decision #19).
export const GEOCODE_TIMEOUT_MS = 5_000;

// Overlapping refreshes (launch check + user tapping the GPS button) can resolve out of
// order; only the most recent call may write the store so an older result never wins.
let latestRefreshId = 0;

export type GpsRefreshOptions = {
  // false = only read the current permission (e.g. on app launch) without showing a prompt.
  askPermission?: boolean;
};

// An outdated call (a newer one started meanwhile) still returns its own result but leaves the store alone.
export async function refreshGpsLocation(options: GpsRefreshOptions = {}): Promise<GpsRefreshResult> {
  latestRefreshId += 1;
  const refreshId = latestRefreshId;
  const result = await readGps(options);
  if (refreshId === latestRefreshId) {
    applyToStore(result);
  }
  return result;
}

async function readGps(options: GpsRefreshOptions): Promise<GpsRefreshResult> {
  try {
    const permission = options.askPermission === false
      ? await Location.getForegroundPermissionsAsync()
      : await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      return { status: 'denied', canAskAgain: permission.canAskAgain };
    }
    if (!(await Location.hasServicesEnabledAsync())) {
      return { status: 'services_off' };
    }
    const position = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      GPS_FIX_TIMEOUT_MS,
    );
    return { status: 'ok', fix: await toGpsFix(position.coords.latitude, position.coords.longitude) };
  } catch {
    return { status: 'error' };
  }
}

function applyToStore(result: GpsRefreshResult): void {
  const store = useLocationsStore.getState();
  if (result.status === 'ok') {
    store.setGpsFix(result.fix);
    store.setGpsDenied(false);
  } else if (result.status === 'denied' || result.status === 'services_off') {
    store.setGpsDenied(true);
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`Timed out after ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// A missing place name must not lose the coordinates: the UI falls back to the
// i18n "current location" label when `name` is null.
async function toGpsFix(lat: number, lon: number): Promise<GpsFix> {
  try {
    const [address] = await withTimeout(
      Location.reverseGeocodeAsync({ latitude: lat, longitude: lon }),
      GEOCODE_TIMEOUT_MS,
    );
    const name = address?.city ?? address?.district ?? address?.subregion ?? address?.region ?? null;
    return { lat, lon, name, country: address?.isoCountryCode ?? null };
  } catch {
    return { lat, lon, name: null, country: null };
  }
}
