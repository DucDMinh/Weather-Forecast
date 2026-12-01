import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  GPS_LOCATION_ID,
  LOCATIONS_STORAGE_KEY,
  selectHomeLocations,
  selectNeedsLocation,
  selectSelectedLocation,
  useLocationsStore,
  type LocationsState,
} from './store';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const HANOI = { name: 'Hanoi', country: 'VN', lat: 21.0245, lon: 105.84117 };
const TOKYO = { name: 'Tokyo', country: 'JP', lat: 35.6895, lon: 139.69171 };
const PARIS = { name: 'Paris', country: 'FR', lat: 48.85341, lon: 2.3488 };
const GPS_FIX = { lat: 10.8231, lon: 106.6297, name: 'Ho Chi Minh City', country: 'VN' };

function state(): LocationsState {
  return useLocationsStore.getState();
}

function savedNames(): string[] {
  return state().saved.map((location) => location.name);
}

async function readStoredState(): Promise<Record<string, unknown>> {
  await new Promise<void>((resolve) => setImmediate(resolve));
  const raw = await AsyncStorage.getItem(LOCATIONS_STORAGE_KEY);
  return JSON.parse(raw ?? '{}').state;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  useLocationsStore.setState(useLocationsStore.getInitialState(), true);
});

describe('saved locations', () => {
  it('adds locations in order and rejects a duplicate at the same rounded coordinates', () => {
    expect(state().addLocation(HANOI)).toBe(true);
    expect(state().addLocation(TOKYO)).toBe(true);
    // 21.0245 / 105.84117 and 21.0201 / 105.8449 both round to 21.02 / 105.84.
    expect(state().addLocation({ ...HANOI, name: 'Ha Noi', lat: 21.0201, lon: 105.8449 })).toBe(false);

    expect(savedNames()).toEqual(['Hanoi', 'Tokyo']);
  });

  it('removes a location by id', () => {
    state().addLocation(HANOI);
    state().addLocation(TOKYO);
    state().removeLocation(state().saved[0].id);

    expect(savedNames()).toEqual(['Tokyo']);
  });

  it('moves a location to a new index', () => {
    state().addLocation(HANOI);
    state().addLocation(TOKYO);
    state().addLocation(PARIS);

    state().moveLocation(2, 0);
    expect(savedNames()).toEqual(['Paris', 'Hanoi', 'Tokyo']);

    state().moveLocation(0, 2);
    expect(savedNames()).toEqual(['Hanoi', 'Tokyo', 'Paris']);
  });

  it('ignores a move with an out-of-range index', () => {
    state().addLocation(HANOI);
    state().addLocation(TOKYO);
    state().moveLocation(0, 5);

    expect(savedNames()).toEqual(['Hanoi', 'Tokyo']);
  });
});

describe('selection', () => {
  it('defaults to the first home location and follows selectLocation', () => {
    state().addLocation(HANOI);
    state().addLocation(TOKYO);
    expect(selectSelectedLocation(state())?.name).toBe('Hanoi');

    state().selectLocation(state().saved[1].id);
    expect(selectSelectedLocation(state())?.name).toBe('Tokyo');
  });

  it('falls back to the first home location when the selected one is removed', () => {
    state().addLocation(HANOI);
    state().addLocation(TOKYO);
    const tokyoId = state().saved[1].id;
    state().selectLocation(tokyoId);

    state().removeLocation(tokyoId);
    expect(selectSelectedLocation(state())?.name).toBe('Hanoi');
  });

  it('falls back to saved locations when GPS is selected but becomes denied', () => {
    state().addLocation(HANOI);
    state().setGpsFix(GPS_FIX);
    state().selectLocation(GPS_LOCATION_ID);
    expect(selectSelectedLocation(state())?.id).toBe(GPS_LOCATION_ID);

    state().setGpsDenied(true);
    expect(selectSelectedLocation(state())?.name).toBe('Hanoi');
  });
});

describe('home order and needsLocation', () => {
  it('puts the GPS location first, then saved locations in list order', () => {
    state().addLocation(HANOI);
    state().addLocation(TOKYO);
    state().setGpsFix(GPS_FIX);

    const home = selectHomeLocations(state());
    expect(home.map((location) => location.id)).toEqual([
      GPS_LOCATION_ID,
      state().saved[0].id,
      state().saved[1].id,
    ]);
    expect(home[0]).toMatchObject({ isGps: true, name: 'Ho Chi Minh City', lat: 10.8231 });
    expect(home[1]).toMatchObject({ isGps: false, name: 'Hanoi' });
  });

  it('uses only saved locations when GPS is denied, even with a stored last fix', () => {
    state().addLocation(HANOI);
    state().setGpsFix(GPS_FIX);
    state().setGpsDenied(true);

    expect(selectHomeLocations(state()).map((location) => location.name)).toEqual(['Hanoi']);
    expect(selectNeedsLocation(state())).toBe(false);
  });

  it('needs a location when nothing is saved and there is no GPS fix', () => {
    expect(selectNeedsLocation(state())).toBe(true);
  });

  it('needs a location when nothing is saved and GPS is denied despite a stale fix', () => {
    state().setGpsFix(GPS_FIX);
    state().setGpsDenied(true);

    expect(state().lastGps).not.toBeNull();
    expect(selectNeedsLocation(state())).toBe(true);
  });

  it('does not need a location when only a usable GPS fix exists', () => {
    state().setGpsFix(GPS_FIX);
    expect(selectNeedsLocation(state())).toBe(false);
  });
});

describe('persistence', () => {
  it('persists saved locations, selection and the last GPS fix, but not gpsDenied', async () => {
    state().addLocation(HANOI);
    state().setGpsFix(GPS_FIX);
    state().selectLocation(GPS_LOCATION_ID);
    state().setGpsDenied(true);

    const stored = await readStoredState();
    expect(stored).toEqual({
      saved: [{ id: state().saved[0].id, ...HANOI }],
      selectedId: GPS_LOCATION_ID,
      lastGps: GPS_FIX,
    });
  });

  it('rehydrates a stored state', async () => {
    const saved = [{ id: '35.69,139.69', ...TOKYO }];
    await AsyncStorage.setItem(
      LOCATIONS_STORAGE_KEY,
      JSON.stringify({ state: { saved, selectedId: '35.69,139.69', lastGps: GPS_FIX }, version: 0 }),
    );

    await useLocationsStore.persist.rehydrate();

    expect(state().saved).toEqual(saved);
    expect(state().lastGps).toEqual(GPS_FIX);
    expect(selectSelectedLocation(state())?.name).toBe('Tokyo');
    expect(state().gpsDenied).toBe(false);
    expect(typeof state().addLocation).toBe('function');
  });

  it('preserves saved locations when GPS and location changes follow a failed read', async () => {
    const saved = [{ id: '35.69,139.69', ...TOKYO }];
    const disk = JSON.stringify({ state: { saved, selectedId: saved[0].id, lastGps: null }, version: 0 });
    await AsyncStorage.setItem(LOCATIONS_STORAGE_KEY, disk);
    // No mockRestore on AsyncStorage.getItem (already a jest.fn): the Once-rejection is consumed by the first read.
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('read failed'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      await useLocationsStore.persist.rehydrate();
      expect(useLocationsStore.persist.hasHydrated()).toBe(true);
      expect(savedNames()).toEqual([]);

      state().setGpsFix(GPS_FIX);
      state().addLocation(HANOI);
      state().addLocation(TOKYO);
      expect(savedNames()).toEqual(['Hanoi', 'Tokyo']);
      expect(await AsyncStorage.getItem(LOCATIONS_STORAGE_KEY)).toBe(disk);

      await useLocationsStore.persist.rehydrate();
      // Disk order first; Tokyo added in-session is the same id as the saved one, so it is not duplicated.
      expect(savedNames()).toEqual(['Tokyo', 'Hanoi']);
      expect(state().selectedId).toBe(saved[0].id);
      expect(state().lastGps).toBeNull();
      expect(await readStoredState()).toEqual({ saved: state().saved, selectedId: saved[0].id, lastGps: null });
      state().setGpsFix(GPS_FIX);
      expect(await readStoredState()).toEqual({ saved: state().saved, selectedId: saved[0].id, lastGps: GPS_FIX });
    } finally {
      warn.mockRestore();
    }
  });

  it('keeps a copy of unparseable JSON, then writes saved locations again', async () => {
    const corrupt = '{"state": {"saved": [';
    await AsyncStorage.setItem(LOCATIONS_STORAGE_KEY, corrupt);
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      await useLocationsStore.persist.rehydrate();
      expect(savedNames()).toEqual([]);

      state().addLocation(HANOI);
      expect(await readStoredState()).toMatchObject({ saved: [{ name: 'Hanoi' }] });
      const copies = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(`${LOCATIONS_STORAGE_KEY}:corrupt:`));
      expect(copies).toHaveLength(1);
      expect(await AsyncStorage.getItem(copies[0])).toBe(corrupt);
    } finally {
      warn.mockRestore();
    }
  });

  it('hydrates with defaults when a valid JSON stored list is not an array (startup gate must not hang)', async () => {
    await AsyncStorage.setItem(
      LOCATIONS_STORAGE_KEY,
      JSON.stringify({ state: { saved: 'Hanoi', selectedId: null, lastGps: null }, version: 0 }),
    );

    await useLocationsStore.persist.rehydrate();

    expect(useLocationsStore.persist.hasHydrated()).toBe(true);
    expect(state().saved).toEqual([]);
  });
});
