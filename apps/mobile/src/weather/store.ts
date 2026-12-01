// Weather data per location (R-30, R-31). The latest successful payload of every
// location is persisted so the app can show it offline; request status is in-memory only.
import { ApiError, apiRequest, type ApiErrorCode } from '@/api/client';
import { apiLang } from '@/i18n';
import { LOCATIONS_STORAGE_KEY, useLocationsStore } from '@/locations/store';
import { createSafelyPersistedStore, lastReadFailed } from '@/storage/safeJsonStorage';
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

type SetWeather = (partial: (state: WeatherState) => Partial<WeatherState>) => void;
type InFlightLoad = { lang: SupportedLang; promise: Promise<void> };

// One running request per key: a non-forced load joins it instead of firing a duplicate.
const inFlightLoads = new Map<string, InFlightLoad>();
// Last request started per key; an older response finishing later must not overwrite a newer one.
const latestRequestIds = new Map<string, number>();
let requestCounter = 0;

function discardRequest(key: string): void {
  latestRequestIds.delete(key);
  inFlightLoads.delete(key);
}

export const useWeatherStore = createSafelyPersistedStore<WeatherState>()(
  (set, get) => ({
    entries: {},
    load: async (location, options = {}) => {
      // Await startup cleanup first. Then a retry that a foreground event just started is already
      // pending, so the hydration wait below covers it. Only then do the restored cache and the
      // auto-refresh setting decide whether to fetch (R-30, R-31).
      await cacheReady;
      await Promise.all([useWeatherStore.waitForHydration(), useSettingsStore.waitForHydration()]);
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
      discardRequest(key);
      set((state) => {
        const { [key]: _removed, ...entries } = state.entries;
        return { entries };
      });
    },
  }),
  {
    name: WEATHER_STORAGE_KEY,
    version: 1,
    partialize: (state): PersistedWeather => {
      const cache = collectCache(state.entries);
      // Until saved locations are known, any cached location could be in use.
      return { cache: lastReadFailed(LOCATIONS_STORAGE_KEY) ? cache : capCache(cache, inUseWeatherKeys()) };
    },
    merge: (persisted, current) => ({
      ...current,
      entries: mergeCache((persisted as PersistedWeather | undefined)?.cache, current.entries),
    }),
  },
);

// Drop orphaned entries once both startup reads settle, before requests use the cache.
const cacheReady = Promise.all([
  useWeatherStore.waitForHydration(),
  useLocationsStore.waitForHydration(),
]).then(dropOrphanedEntries);
// Either store can be the last to recover on a foreground retry.
useLocationsStore.persist.onFinishHydration(cleanUpAfterHydration);
useWeatherStore.persist.onFinishHydration(cleanUpAfterHydration);

function cleanUpAfterHydration(): void {
  if (lastReadFailed(LOCATIONS_STORAGE_KEY) || lastReadFailed(WEATHER_STORAGE_KEY)) {
    // A quarantine can become trusted after hydration. Recheck without blocking weather fetches.
    void Promise.all([
      useLocationsStore.waitForStorageRecovery(),
      useWeatherStore.waitForStorageRecovery(),
    ]).then(dropOrphanedEntries);
    return;
  }
  dropOrphanedEntries();
}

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
  if (!useLocationsStore.persist.hasHydrated() || !useWeatherStore.persist.hasHydrated()
    || lastReadFailed(LOCATIONS_STORAGE_KEY) || lastReadFailed(WEATHER_STORAGE_KEY)) {
    return;
  }
  const { entries } = useWeatherStore.getState();
  const inUse = inUseWeatherKeys();
  const kept = withoutOrphans(entries, inUse);
  if (kept === null) return;
  for (const key of Object.keys(entries)) {
    if (!inUse.has(key)) discardRequest(key);
  }
  useWeatherStore.setState({ entries: kept });
}

function entriesFromCache(cache: Record<string, CachedWeather> | undefined): Record<string, WeatherEntry> {
  const entries: Record<string, WeatherEntry> = {};
  for (const [key, cached] of Object.entries(cache ?? {})) {
    entries[key] = { cached, status: 'ready', errorCode: null };
  }
  return entries;
}

function mergeCache(
  cache: PersistedWeather['cache'] | undefined,
  current: WeatherState['entries'],
): WeatherState['entries'] {
  const stored = entriesFromCache(cache);
  if (!lastReadFailed(WEATHER_STORAGE_KEY)) return { ...stored, ...current };

  const entries = { ...current };
  for (const [key, recovered] of Object.entries(stored)) {
    entries[key] = mergeRecoveredEntry(current[key], recovered);
  }
  return entries;
}

// Keeps the newer payload (by fetch time) and the in-session request status of the same key.
function mergeRecoveredEntry(previous: WeatherEntry | undefined, recovered: WeatherEntry): WeatherEntry {
  if (previous === undefined) return recovered;
  const cached = newerCached(previous.cached, recovered.cached);
  if (previous.status === 'loading') return { ...previous, cached };
  if (previous.errorCode != null) {
    return { ...previous, cached, status: previous.errorCode === 'offline' ? 'offline' : 'error' };
  }
  return { ...recovered, cached };
}

function newerCached(session: CachedWeather | null, disk: CachedWeather | null): CachedWeather | null {
  if (session === null) return disk;
  if (disk === null) return session;
  return session.fetchedAtMs >= disk.fetchedAtMs ? session : disk;
}
