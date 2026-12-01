// Locations (R-22): the "current location (GPS)" entry plus the user's saved list,
// which location is being viewed, and the last GPS fix (kept for push in Phase 5).
// Home pages are ordered GPS first, then saved locations in list order.
import { createSafelyPersistedStore } from '@/storage/safeJsonStorage';

export const LOCATIONS_STORAGE_KEY = 'weather-locations';
export const GPS_LOCATION_ID = 'gps';

// What the add-location screen passes in (a geo `City` without population works).
export type LocationInput = { name: string; country: string; lat: number; lon: number };

// `id` is the rounded coordinate key, so two cities at the same rounded point are one location.
export type SavedLocation = LocationInput & { id: string };

// `name`/`country` come from reverse geocoding and may be missing; the UI then shows
// the i18n "current location" label (locations:currentLocation).
export type GpsFix = { lat: number; lon: number; name: string | null; country: string | null };

export type HomeLocation = {
  id: string;
  isGps: boolean;
  name: string | null;
  country: string | null;
  lat: number;
  lon: number;
};

type PersistedLocations = {
  saved: SavedLocation[];
  selectedId: string | null;
  lastGps: GpsFix | null;
};

type LocationsActions = {
  // Returns false when a location with the same rounded coordinates is already saved.
  addLocation: (location: LocationInput) => boolean;
  removeLocation: (id: string) => void;
  moveLocation: (fromIndex: number, toIndex: number) => void;
  selectLocation: (id: string) => void;
  setGpsFix: (fix: GpsFix) => void;
  setGpsDenied: (denied: boolean) => void;
};

// `gpsDenied` (permission refused or location services off) is runtime-only: gps.ts
// re-checks it on every launch, so a stale value never outlives a permission change.
export type LocationsState = PersistedLocations & { gpsDenied: boolean } & LocationsActions;

// Two decimals ≈ 1.1 km, the same rounding the backend uses for its weather cache key.
export function locationKey(lat: number, lon: number): string {
  return `${lat.toFixed(2)},${lon.toFixed(2)}`;
}

export const useLocationsStore = createSafelyPersistedStore<LocationsState>()(
  (set, get) => ({
    saved: [],
    selectedId: null,
    lastGps: null,
    gpsDenied: false,
    addLocation: (location) => {
      const id = locationKey(location.lat, location.lon);
      if (get().saved.some((existing) => existing.id === id)) {
        return false;
      }
      set((state) => ({ saved: [...state.saved, { ...location, id }] }));
      return true;
    },
    removeLocation: (id) => set((state) => ({ saved: state.saved.filter((location) => location.id !== id) })),
    moveLocation: (fromIndex, toIndex) => set((state) => ({ saved: moveItem(state.saved, fromIndex, toIndex) })),
    selectLocation: (selectedId) => set({ selectedId }),
    setGpsFix: (lastGps) => set({ lastGps }),
    setGpsDenied: (gpsDenied) => set({ gpsDenied }),
  }),
  {
    name: LOCATIONS_STORAGE_KEY,
    partialize: (state): PersistedLocations => ({
      saved: state.saved,
      selectedId: state.selectedId,
      lastGps: state.lastGps,
    }),
    // A recovered read must keep the locations added while it was failing (decision #45).
    // Selection and GPS keep the disk values, as before.
    merge: (persisted, current) => {
      const stored = (persisted ?? {}) as Partial<PersistedLocations>;
      // Valid JSON with a non-array `saved` must not throw here: a throw skips the hydration listeners and hangs the startup gate.
      const savedOnDisk = Array.isArray(stored.saved) ? stored.saved : [];
      return { ...current, ...stored, saved: mergeSavedLocations(savedOnDisk, current.saved) };
    },
  },
);

// Disk order first, then session additions whose id is not on disk yet (same rounded coordinates = same id).
function mergeSavedLocations(stored: SavedLocation[], inSession: SavedLocation[]): SavedLocation[] {
  const storedIds = new Set(stored.map((location) => location.id));
  return [...stored, ...inSession.filter((location) => !storedIds.has(location.id))];
}

function moveItem<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  const inRange = (index: number) => Number.isInteger(index) && index >= 0 && index < items.length;
  if (!inRange(fromIndex) || !inRange(toIndex) || fromIndex === toIndex) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

// Memoised on the input references so `useLocationsStore(selectHomeLocations)` returns a
// stable array between renders (zustand v5 re-renders forever on a fresh array).
let homeCache: { saved: SavedLocation[]; lastGps: GpsFix | null; gpsDenied: boolean; result: HomeLocation[] } | null =
  null;

// GPS first (only with a fix and permission), then saved locations; denied GPS → saved only.
export function selectHomeLocations(state: LocationsState): HomeLocation[] {
  const { saved, lastGps, gpsDenied } = state;
  if (homeCache && homeCache.saved === saved && homeCache.lastGps === lastGps && homeCache.gpsDenied === gpsDenied) {
    return homeCache.result;
  }
  const result: HomeLocation[] = saved.map((location) => ({ ...location, isGps: false }));
  if (lastGps && !gpsDenied) {
    result.unshift({ ...lastGps, id: GPS_LOCATION_ID, isGps: true });
  }
  homeCache = { saved, lastGps, gpsDenied, result };
  return result;
}

// The selected location, or the first home page when the selection no longer exists
// (removed, or GPS selected but now denied).
export function selectSelectedLocation(state: LocationsState): HomeLocation | null {
  const home = selectHomeLocations(state);
  return home.find((location) => location.id === state.selectedId) ?? home[0] ?? null;
}

// No usable location at all → the app must open city selection (R-22, design-spec S5/S11).
export function selectNeedsLocation(state: LocationsState): boolean {
  return selectHomeLocations(state).length === 0;
}
