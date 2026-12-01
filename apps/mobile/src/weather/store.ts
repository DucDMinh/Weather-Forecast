// Weather data per location (R-30, R-31). The latest successful payload of every
// location is persisted so the app can show it offline; request status is in-memory only.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { ApiError, apiRequest, type ApiErrorCode } from '@/api/client';
import { apiLang } from '@/i18n';
import { LOCATIONS_STORAGE_KEY, useLocationsStore } from '@/locations/store';
import { lastReadFailed } from '@/storage/safeJsonStorage';
import type { SupportedLang } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';

import { capCache, withoutOrphans } from './cacheCleanup';
import { shouldRefresh } from './refreshPolicy';
import type { WeatherResponse } from './types';

export const WEATHER_STORAGE_KEY = 'weather-cache';
export { MAX_CACHED_LOCATIONS } from './cacheCleanup';

// Structural on purpose: any saved/GPS location shape with coordinates works.
export type WeatherLocation = { lat: number; lon: number };

// Last successful load of one location — the only persisted part of an entry.
export type CachedWeather = {
  // Kept exactly as received: `stale` + `fetched_at` let the UI show "Updated at" (R-03).
  data: WeatherResponse;
  // `lang` the payload was requested with; a different app language means reload.
  lang: SupportedLang;
  // Client clock (ms) of the successful response. Auto-refresh (R-31) does NOT use it: data age
  // is measured from the server `data.fetched_at` (decision #17), see needsFetch().
  fetchedAtMs: number;
};

// `offline` = last request had no network but `cached` is still shown.
// `error` = last request failed; `cached` may still hold older data (e.g. after a 429).
export type WeatherStatus = 'loading' | 'ready' | 'offline' | 'error';
export type WeatherErrorCode = 'offline' | ApiErrorCode | 'unknown';

export type WeatherEntry = {
  cached: CachedWeather | null;
  status: WeatherStatus;
  errorCode: WeatherErrorCode | null;
};

export type LoadOptions = {
  // Pull-to-refresh / "Retry": ignore the refresh policy and always call the API.
  force?: boolean;
};

type WeatherState = {
  entries: Record<string, WeatherEntry>;
  load: (location: WeatherLocation, options?: LoadOptions) => Promise<void>;
  // Drops the entry (and its persisted cache) of a location the user deleted. Keyed by
  // weatherKey, not the locations store id: the two round differently ("-0.00" vs "0.00").
  forget: (location: WeatherLocation) => void;
};

type PersistedWeather = {
  cache: Record<string, CachedWeather>;
};

// Same rounding as the backend cache key (2 decimals ≈ 1.1 km, R-03); rounding
// first also turns -0.001 into "0.00" instead of "-0.00".
export function weatherKey(location: WeatherLocation): string {
  return `${roundCoordinate(location.lat).toFixed(2)},${roundCoordinate(location.lon).toFixed(2)}`;
}

function roundCoordinate(value: number): number {
  return Math.round(value * 100) / 100;
}

// Resolves once hydration finished OR failed: zustand only notifies
// onFinishHydration on success, and load() must never hang on a storage error.
let markHydrationSettled: () => void = () => {};
const hydrationSettled = new Promise<void>((resolve) => {
  markHydrationSettled = resolve;
});

// The user's autoRefresh choice must be loaded too, otherwise a cold start would
// apply the default (1h) and fetch even when the user chose "off" (R-31).
// settings/store.ts reads through safe storage, so a failed read hydrates with defaults
// and onFinishHydration fires on a storage error too (decision #28). rehydrate() resolves
// in both cases and supersedes the in-progress initial hydration; it is triggered at most once.
let settingsHydration: Promise<void> | null = null;

function waitForSettingsHydration(): Promise<void> {
  if (useSettingsStore.persist.hasHydrated()) {
    return Promise.resolve();
  }
  settingsHydration ??= Promise.resolve(useSettingsStore.persist.rehydrate());
  return settingsHydration;
}

// locations/store.ts reads through safe storage, so onFinishHydration also fires after a failed read.
function waitForLocationsHydration(): Promise<void> {
  if (useLocationsStore.persist.hasHydrated()) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const unsubscribe = useLocationsStore.persist.onFinishHydration(() => {
      unsubscribe();
      resolve();
    });
  });
}

// Once per launch, after BOTH stores hydrated (before that the locations store still holds its
// default `saved: []` and every entry would look orphaned): drop caches of locations that are gone,
// e.g. the app was killed inside the 5 s undo window so the deletion never forgot its cache.
// load() waits on this, so no request can race the cleanup.
const cacheReady: Promise<void> = Promise.all([hydrationSettled, waitForLocationsHydration()]).then(
  dropOrphanedEntries,
);

type SetWeather = (partial: (state: WeatherState) => Partial<WeatherState>) => void;
type InFlightLoad = { lang: SupportedLang; promise: Promise<void> };

// One running request per key: a non-forced load joins it instead of firing a duplicate.
const inFlightLoads = new Map<string, InFlightLoad>();
// Last request started per key; an older response finishing later must not overwrite a newer one.
const latestRequestIds = new Map<string, number>();
let requestCounter = 0;

export const useWeatherStore = create<WeatherState>()(
  persist(
    (set, get) => ({
      entries: {},
      load: async (location, options = {}) => {
        // Without this, a load on cold start would miss the stored cache (offline → error)
        // and its fresh result would then be overwritten by the older hydrated state.
        await Promise.all([cacheReady, waitForSettingsHydration()]);
        const key = weatherKey(location);
        const lang = apiLang();
        const running = inFlightLoads.get(key);
        if (!options.force && running?.lang === lang) {
          return running.promise;
        }
        if (!options.force && !needsFetch(get().entries[key]?.cached ?? null, lang)) {
          return;
        }
        const promise = requestWeather(set, key, location, lang);
        inFlightLoads.set(key, { lang, promise });
        try {
          await promise;
        } finally {
          if (inFlightLoads.get(key)?.promise === promise) {
            inFlightLoads.delete(key);
          }
        }
      },
      forget: (location) => {
        const key = weatherKey(location);
        // A request still running for this key must not write the entry back when it finishes.
        latestRequestIds.delete(key);
        inFlightLoads.delete(key);
        set((state) => {
          const { [key]: _removed, ...entries } = state.entries;
          return { entries };
        });
      },
    }),
    {
      name: WEATHER_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state): PersistedWeather => ({ cache: capCache(collectCache(state.entries), inUseWeatherKeys()) }),
      merge: (persisted, current) => ({
        ...current,
        entries: { ...entriesFromCache((persisted as PersistedWeather | undefined)?.cache), ...current.entries },
      }),
      onRehydrateStorage: () => () => markHydrationSettled(),
    },
  ),
);

function needsFetch(cached: CachedWeather | null, lang: SupportedLang): boolean {
  if (cached === null || cached.lang !== lang) {
    return true;
  }
  // Server data time, not receive time: a `stale: true` copy is already old when it arrives, so it
  // is retried as soon as it is past the cycle instead of a full cycle after receipt (decision #17).
  return shouldRefresh(cached.data.fetched_at * 1000, useSettingsStore.getState().autoRefresh, Date.now());
}

async function requestWeather(
  set: SetWeather,
  key: string,
  location: WeatherLocation,
  lang: SupportedLang,
): Promise<void> {
  requestCounter += 1;
  const requestId = requestCounter;
  latestRequestIds.set(key, requestId);
  updateEntry(set, key, (previous) => ({ cached: previous?.cached ?? null, status: 'loading', errorCode: null }));
  try {
    const data = await fetchWeather(location, lang);
    if (latestRequestIds.get(key) === requestId) {
      setEntry(set, key, { cached: { data, lang, fetchedAtMs: Date.now() }, status: 'ready', errorCode: null });
    }
  } catch (error) {
    if (latestRequestIds.get(key) === requestId) {
      updateEntry(set, key, (previous) => failedEntry(previous?.cached ?? null, error));
    }
  }
}

function fetchWeather(location: WeatherLocation, lang: SupportedLang): Promise<WeatherResponse> {
  return apiRequest<WeatherResponse>('/v1/weather', {
    query: { lat: roundCoordinate(location.lat), lon: roundCoordinate(location.lon), lang },
  });
}

// Never drops the cache on failure: the UI keeps showing the last good payload.
function failedEntry(cached: CachedWeather | null, error: unknown): WeatherEntry {
  const errorCode = toErrorCode(error);
  const status = errorCode === 'offline' && cached !== null ? 'offline' : 'error';
  return { cached, status, errorCode };
}

// Non-ApiError failures (missing API URL, install-id storage error) map to 'unknown'.
function toErrorCode(error: unknown): WeatherErrorCode {
  if (!(error instanceof ApiError)) {
    return 'unknown';
  }
  return error.details.kind === 'offline' ? 'offline' : error.details.code;
}

function setEntry(set: SetWeather, key: string, entry: WeatherEntry): void {
  updateEntry(set, key, () => entry);
}

function updateEntry(
  set: SetWeather,
  key: string,
  nextEntry: (previous: WeatherEntry | undefined) => WeatherEntry,
): void {
  set((state) => ({ entries: { ...state.entries, [key]: nextEntry(state.entries[key]) } }));
}

function collectCache(entries: Record<string, WeatherEntry>): Record<string, CachedWeather> {
  const cache: Record<string, CachedWeather> = {};
  for (const [key, entry] of Object.entries(entries)) {
    if (entry.cached !== null) {
      cache[key] = entry.cached;
    }
  }
  return cache;
}

// Weather keys of the locations the app shows (saved + GPS): cleanup never drops these.
function inUseWeatherKeys(): Set<string> {
  const { saved, lastGps } = useLocationsStore.getState();
  const keys = new Set(saved.map(weatherKey));
  if (lastGps !== null) {
    keys.add(weatherKey(lastGps));
  }
  return keys;
}

function dropOrphanedEntries(): void {
  // A failed locations read hydrates an empty list that says nothing about what the user saved;
  // cleaning up then would wipe the whole offline cache (R-30).
  if (lastReadFailed(LOCATIONS_STORAGE_KEY)) {
    return;
  }
  const kept = withoutOrphans(useWeatherStore.getState().entries, inUseWeatherKeys());
  if (kept !== null) {
    useWeatherStore.setState({ entries: kept });
  }
}

function entriesFromCache(cache: Record<string, CachedWeather> | undefined): Record<string, WeatherEntry> {
  const entries: Record<string, WeatherEntry> = {};
  for (const [key, cached] of Object.entries(cache ?? {})) {
    entries[key] = { cached, status: 'ready', errorCode: null };
  }
  return entries;
}
