import type { CachedWeather, WeatherEntry } from './store';
import type { WeatherResponse } from './types';
import rainJson from './__fixtures__/rain.json';

// Storage lives outside the mocked module so it survives jest.resetModules(),
// which is how these tests simulate an app restart.
const mockStorage = new Map<string, string>();
let mockLang = 'vi';
// A key whose read resolves a macrotask later, to reproduce one store hydrating after another.
let mockSlowReadKey: string | null = null;
const mockFailingReadKeys = new Set<string>();
const mockPendingReads = new Map<string, Promise<void>>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getAllKeys: async () => [...mockStorage.keys()],
    getItem: jest.fn((key: string) => {
      if (mockFailingReadKeys.has(key)) {
        return Promise.reject(new Error('read failed'));
      }
      const value = mockStorage.get(key) ?? null;
      const pending = mockPendingReads.get(key);
      if (pending) return pending.then(() => value);
      if (key === mockSlowReadKey) {
        return new Promise((resolve) => setTimeout(() => resolve(value), 0));
      }
      return Promise.resolve(value);
    }),
    setItem: jest.fn((key: string, value: string) => {
      mockStorage.set(key, value);
      return Promise.resolve();
    }),
    removeItem: jest.fn((key: string) => {
      mockStorage.delete(key);
      return Promise.resolve();
    }),
  },
}));

// Real ApiError (same module registry as the store, so `instanceof` holds); only the HTTP call is faked.
jest.mock('@/api/client', () => ({
  ...jest.requireActual('@/api/client'),
  apiRequest: jest.fn(),
}));

jest.mock('@/i18n', () => ({
  apiLang: jest.fn(() => mockLang),
}));

const rain: WeatherResponse = rainJson;
const SAIGON = { lat: 10.823099, lon: 106.629664 };
const SAIGON_KEY = '10.82,106.63';
const START_MS = Date.UTC(2026, 10, 29, 8, 0);
const HOUR_MS = 3_600_000;

let nowMs = START_MS;

// jest.requireActual / requireMock (not import()) because babel-jest here cannot run dynamic import without VM modules.
function loadFreshModules() {
  jest.resetModules();
  const client = jest.requireMock<typeof import('@/api/client')>('@/api/client');
  const store = jest.requireActual<typeof import('./store')>('./store');
  const settings = jest.requireActual<typeof import('@/settings/store')>('@/settings/store');
  return {
    ...store,
    ApiError: client.ApiError,
    apiRequestMock: client.apiRequest as jest.MockedFunction<typeof client.apiRequest>,
    useSettingsStore: settings.useSettingsStore,
    SETTINGS_STORAGE_KEY: settings.SETTINGS_STORAGE_KEY,
  };
}

const LOCATIONS_STORAGE_KEY = 'weather-locations';

// The cold-start cleanup keeps only caches of saved/GPS locations, so tests save theirs first.
function seedLocations(saved: { lat: number; lon: number }[], lastGps: { lat: number; lon: number } | null = null) {
  const savedLocations = saved.map((location, index) => ({ ...location, id: `loc-${index}`, name: `L${index}`, country: 'VN' }));
  const gps = lastGps === null ? null : { ...lastGps, name: null, country: null };
  mockStorage.set(LOCATIONS_STORAGE_KEY, JSON.stringify({ state: { saved: savedLocations, selectedId: null, lastGps: gps }, version: 0 }));
}

function seedWeatherCache(storageKey: string, cache: Record<string, unknown>) {
  mockStorage.set(storageKey, JSON.stringify({ state: { cache }, version: 1 }));
}

function cachedAt(fetchedAtSeconds: number): CachedWeather {
  return { data: { ...rain, fetched_at: fetchedAtSeconds }, lang: 'vi', fetchedAtMs: START_MS };
}

const flushAsync = () => new Promise((resolve) => setTimeout(resolve, 0));

function storedCache(storageKey: string): Record<string, unknown> {
  return JSON.parse(mockStorage.get(storageKey) ?? '{}').state.cache;
}

beforeEach(() => {
  mockStorage.clear();
  mockLang = 'vi';
  mockSlowReadKey = null;
  mockFailingReadKeys.clear();
  mockPendingReads.clear();
  nowMs = START_MS;
  seedLocations([SAIGON]);
  jest.spyOn(Date, 'now').mockImplementation(() => nowMs);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('weatherKey', () => {
  it('rounds coordinates to 2 decimals and never yields "-0.00"', () => {
    const { weatherKey } = loadFreshModules();
    expect(weatherKey(SAIGON)).toBe(SAIGON_KEY);
    expect(weatherKey({ lat: -0.001, lon: 0.004 })).toBe('0.00,0.00');
  });
});

describe('weather store load', () => {
  it('calls /v1/weather with rounded coordinates and the API language', async () => {
    const { useWeatherStore, apiRequestMock } = loadFreshModules();
    apiRequestMock.mockResolvedValue(rain);

    await useWeatherStore.getState().load(SAIGON);

    expect(apiRequestMock).toHaveBeenCalledWith('/v1/weather', {
      query: { lat: 10.82, lon: 106.63, lang: 'vi' },
    });
  });

  it('stores a successful load under the location key and persists it', async () => {
    const { useWeatherStore, apiRequestMock, WEATHER_STORAGE_KEY } = loadFreshModules();
    apiRequestMock.mockResolvedValue(rain);

    await useWeatherStore.getState().load(SAIGON);

    const cached = { data: rain, lang: 'vi', fetchedAtMs: START_MS };
    expect(useWeatherStore.getState().entries[SAIGON_KEY]).toEqual({ cached, status: 'ready', errorCode: null });
    expect(storedCache(WEATHER_STORAGE_KEY)).toEqual({ [SAIGON_KEY]: cached });
  });

  it('reads the cache back from storage after a restart', async () => {
    const first = loadFreshModules();
    first.apiRequestMock.mockResolvedValue(rain);
    await first.useWeatherStore.getState().load(SAIGON);

    const restarted = loadFreshModules();
    await restarted.useWeatherStore.persist.rehydrate();

    expect(restarted.useWeatherStore.getState().entries[SAIGON_KEY]).toEqual({
      cached: { data: rain, lang: 'vi', fetchedAtMs: START_MS },
      status: 'ready',
      errorCode: null,
    });
  });

  it('offline right after a cold start still finds the stored cache (waits for hydration)', async () => {
    const first = loadFreshModules();
    first.apiRequestMock.mockResolvedValue(rain);
    await first.useWeatherStore.getState().load(SAIGON);

    nowMs = START_MS + 5 * HOUR_MS;
    const restarted = loadFreshModules();
    restarted.apiRequestMock.mockRejectedValue(new restarted.ApiError({ kind: 'offline' }));
    // No rehydrate() call: load() runs immediately, as on app mount.
    await restarted.useWeatherStore.getState().load(SAIGON, { force: true });

    expect(restarted.useWeatherStore.getState().entries[SAIGON_KEY]).toEqual({
      cached: { data: rain, lang: 'vi', fetchedAtMs: START_MS },
      status: 'offline',
      errorCode: 'offline',
    });
  });

  it('keeps the stored cache through a failed read and restores it even after an offline load', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const key = 'weather-cache';
    const seeded = { [SAIGON_KEY]: cachedAt(1) };
    seedWeatherCache(key, seeded);
    mockFailingReadKeys.add(key);
    const { useWeatherStore, apiRequestMock, ApiError } = loadFreshModules();
    apiRequestMock.mockRejectedValue(new ApiError({ kind: 'offline' }));

    await useWeatherStore.getState().load(SAIGON);
    expect(useWeatherStore.getState().entries[SAIGON_KEY]).toMatchObject({ cached: null, status: 'error' });
    expect(storedCache(key)).toEqual(seeded);

    mockFailingReadKeys.delete(key);
    await useWeatherStore.persist.rehydrate();
    expect(useWeatherStore.getState().entries[SAIGON_KEY]).toEqual({
      cached: seeded[SAIGON_KEY], status: 'offline', errorCode: 'offline',
    });

    apiRequestMock.mockResolvedValue(rain);
    await useWeatherStore.getState().load(SAIGON, { force: true });
    expect(storedCache(key)).toEqual({ [SAIGON_KEY]: { data: rain, lang: 'vi', fetchedAtMs: START_MS } });
  });

  it('restores the stored payload while a refresh is still in flight', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const key = 'weather-cache';
    const cached = cachedAt(1);
    seedWeatherCache(key, { [SAIGON_KEY]: cached });
    mockFailingReadKeys.add(key);
    const { useWeatherStore, apiRequestMock, ApiError } = loadFreshModules();
    let failRequest = () => {};
    apiRequestMock.mockReturnValue(new Promise((_, reject) => {
      failRequest = () => reject(new ApiError({ kind: 'offline' }));
    }));
    const load = useWeatherStore.getState().load(SAIGON);
    await flushAsync();

    mockFailingReadKeys.delete(key);
    await useWeatherStore.retryStorageRead();
    expect(useWeatherStore.getState().entries[SAIGON_KEY]).toEqual({ cached, status: 'loading', errorCode: null });

    failRequest();
    await load;
    expect(useWeatherStore.getState().entries[SAIGON_KEY]).toEqual({ cached, status: 'offline', errorCode: 'offline' });
    expect(storedCache(key)).toEqual({ [SAIGON_KEY]: cached });
  });

  it('offline with cache keeps the data and the last load time', async () => {
    const { useWeatherStore, apiRequestMock, ApiError } = loadFreshModules();
    apiRequestMock.mockResolvedValueOnce(rain);
    await useWeatherStore.getState().load(SAIGON);

    nowMs = START_MS + 2 * HOUR_MS;
    apiRequestMock.mockRejectedValueOnce(new ApiError({ kind: 'offline' }));
    await useWeatherStore.getState().load(SAIGON, { force: true });

    const entry = useWeatherStore.getState().entries[SAIGON_KEY];
    expect(entry.status).toBe('offline');
    expect(entry.errorCode).toBe('offline');
    expect(entry.cached).toEqual({ data: rain, lang: 'vi', fetchedAtMs: START_MS });
  });

  it('offline without cache ends in error', async () => {
    const { useWeatherStore, apiRequestMock, ApiError } = loadFreshModules();
    apiRequestMock.mockRejectedValue(new ApiError({ kind: 'offline' }));

    await useWeatherStore.getState().load(SAIGON);

    expect(useWeatherStore.getState().entries[SAIGON_KEY]).toEqual({
      cached: null,
      status: 'error',
      errorCode: 'offline',
    });
  });

  it('a server error keeps the cached data and exposes the error code', async () => {
    const { useWeatherStore, apiRequestMock, ApiError } = loadFreshModules();
    apiRequestMock.mockResolvedValueOnce(rain);
    await useWeatherStore.getState().load(SAIGON);

    apiRequestMock.mockRejectedValueOnce(new ApiError({ kind: 'server', status: 429, code: 'rate_limited' }));
    await useWeatherStore.getState().load(SAIGON, { force: true });

    const entry = useWeatherStore.getState().entries[SAIGON_KEY];
    expect(entry).toEqual({ cached: expect.objectContaining({ data: rain }), status: 'error', errorCode: 'rate_limited' });
  });

  it('a non-API failure resolves (never rejects) with errorCode unknown', async () => {
    const { useWeatherStore, apiRequestMock } = loadFreshModules();
    apiRequestMock.mockRejectedValue(new Error('EXPO_PUBLIC_API_URL is not set'));

    await expect(useWeatherStore.getState().load(SAIGON)).resolves.toBeUndefined();

    expect(useWeatherStore.getState().entries[SAIGON_KEY]).toMatchObject({ status: 'error', errorCode: 'unknown' });
  });

  it('keeps the stale flag and the original fetched_at of a stale payload', async () => {
    const { useWeatherStore, apiRequestMock, WEATHER_STORAGE_KEY } = loadFreshModules();
    const stalePayload: WeatherResponse = { ...rain, stale: true, fetched_at: rain.fetched_at - 7200 };
    apiRequestMock.mockResolvedValue(stalePayload);

    await useWeatherStore.getState().load(SAIGON);

    const data = useWeatherStore.getState().entries[SAIGON_KEY].cached?.data;
    expect(data?.stale).toBe(true);
    expect(data?.fetched_at).toBe(rain.fetched_at - 7200);
    expect(storedCache(WEATHER_STORAGE_KEY)).toMatchObject({ [SAIGON_KEY]: { data: { stale: true } } });
  });

  it('shows loading with the previous data while a refresh is in flight', async () => {
    const { useWeatherStore, apiRequestMock } = loadFreshModules();
    apiRequestMock.mockResolvedValueOnce(rain);
    await useWeatherStore.getState().load(SAIGON);

    let resolveRequest: (value: WeatherResponse) => void = () => {};
    apiRequestMock.mockReturnValueOnce(new Promise((resolve) => (resolveRequest = resolve)));
    const pending = useWeatherStore.getState().load(SAIGON, { force: true });
    // Let load() get past its hydration awaits (a macrotask drains every pending microtask).
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(useWeatherStore.getState().entries[SAIGON_KEY]).toMatchObject({ status: 'loading', cached: { data: rain } });
    resolveRequest(rain);
    await pending;
    expect(useWeatherStore.getState().entries[SAIGON_KEY].status).toBe('ready');
  });
});

describe('weather store refresh decision', () => {
  it('skips the API when cached data is fresh, same language, and not forced', async () => {
    const { useWeatherStore, apiRequestMock, useSettingsStore } = loadFreshModules();
    useSettingsStore.getState().setAutoRefresh('1h');
    // Server fetched the data right when the app received it.
    apiRequestMock.mockResolvedValue({ ...rain, fetched_at: START_MS / 1000 });
    await useWeatherStore.getState().load(SAIGON);

    nowMs = START_MS + HOUR_MS - 1;
    await useWeatherStore.getState().load(SAIGON);
    expect(apiRequestMock).toHaveBeenCalledTimes(1);

    nowMs = START_MS + HOUR_MS;
    await useWeatherStore.getState().load(SAIGON);
    expect(apiRequestMock).toHaveBeenCalledTimes(2);
  });

  it('measures data age from the server fetched_at, so a stale payload is retried early (R-31, decision #17)', async () => {
    const { useWeatherStore, apiRequestMock, useSettingsStore } = loadFreshModules();
    useSettingsStore.getState().setAutoRefresh('1h');
    // Server served a 2 h old copy (upstream down): received now, but already older than the 1 h cycle.
    apiRequestMock.mockResolvedValue({ ...rain, stale: true, fetched_at: (START_MS - 2 * HOUR_MS) / 1000 });
    await useWeatherStore.getState().load(SAIGON);

    nowMs = START_MS + 1;
    await useWeatherStore.getState().load(SAIGON);
    expect(apiRequestMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry a stale payload when auto-refresh is off', async () => {
    const { useWeatherStore, apiRequestMock, useSettingsStore } = loadFreshModules();
    useSettingsStore.getState().setAutoRefresh('off');
    apiRequestMock.mockResolvedValue({ ...rain, stale: true, fetched_at: (START_MS - 2 * HOUR_MS) / 1000 });
    await useWeatherStore.getState().load(SAIGON);

    nowMs = START_MS + 1;
    await useWeatherStore.getState().load(SAIGON);
    expect(apiRequestMock).toHaveBeenCalledTimes(1);
  });

  it('force always calls the API, even with auto-refresh off', async () => {
    const { useWeatherStore, apiRequestMock, useSettingsStore } = loadFreshModules();
    useSettingsStore.getState().setAutoRefresh('off');
    apiRequestMock.mockResolvedValue(rain);
    await useWeatherStore.getState().load(SAIGON);

    nowMs = START_MS + 48 * HOUR_MS;
    await useWeatherStore.getState().load(SAIGON);
    expect(apiRequestMock).toHaveBeenCalledTimes(1);

    await useWeatherStore.getState().load(SAIGON, { force: true });
    expect(apiRequestMock).toHaveBeenCalledTimes(2);
  });

  it('cold start honours a persisted autoRefresh "off" (waits for settings hydration)', async () => {
    const first = loadFreshModules();
    first.useSettingsStore.getState().setAutoRefresh('off');
    first.apiRequestMock.mockResolvedValue(rain);
    await first.useWeatherStore.getState().load(SAIGON);

    nowMs = START_MS + 48 * HOUR_MS;
    // Settings finish hydrating after the weather cache, as can happen on a real device.
    mockSlowReadKey = first.SETTINGS_STORAGE_KEY;
    const restarted = loadFreshModules();
    restarted.apiRequestMock.mockResolvedValue(rain);
    // No rehydrate() call: load() runs immediately, as on app mount; the default (1h) would fetch.
    await restarted.useWeatherStore.getState().load(SAIGON);

    expect(restarted.apiRequestMock).not.toHaveBeenCalled();
    expect(restarted.useWeatherStore.getState().entries[SAIGON_KEY]?.cached?.fetchedAtMs).toBe(START_MS);
  });

  it('a foreground load joins recovery started later in the same event before deciding to fetch', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const weatherKey = 'weather-cache';
    const settingsKey = 'weather-settings';
    const cached = cachedAt(1);
    seedWeatherCache(weatherKey, { [SAIGON_KEY]: cached });
    mockStorage.set(settingsKey, JSON.stringify({ state: { autoRefresh: 'off' }, version: 0 }));
    mockFailingReadKeys.add(weatherKey);
    mockFailingReadKeys.add(settingsKey);
    const { useWeatherStore, useSettingsStore, apiRequestMock } = loadFreshModules();
    apiRequestMock.mockResolvedValue(rain);
    await Promise.all([useWeatherStore.persist.rehydrate(), useSettingsStore.persist.rehydrate()]);

    let releaseSettings = () => {};
    let releaseWeather = () => {};
    mockFailingReadKeys.clear();
    mockPendingReads.set(settingsKey, new Promise<void>((resolve) => { releaseSettings = resolve; }));
    mockPendingReads.set(weatherKey, new Promise<void>((resolve) => { releaseWeather = resolve; }));
    const load = useWeatherStore.getState().load(SAIGON);
    const settingsRecovery = useSettingsStore.retryStorageRead();
    const weatherRecovery = useWeatherStore.retryStorageRead();
    await flushAsync();
    expect(apiRequestMock).not.toHaveBeenCalled();

    releaseSettings();
    await settingsRecovery;
    expect(apiRequestMock).not.toHaveBeenCalled();
    releaseWeather();
    await Promise.all([weatherRecovery, load]);
    expect(apiRequestMock).not.toHaveBeenCalled();
    expect(useWeatherStore.getState().entries[SAIGON_KEY]?.cached).toEqual(cached);
  });

  it('a different app language counts as needing a reload', async () => {
    const { useWeatherStore, apiRequestMock, useSettingsStore } = loadFreshModules();
    useSettingsStore.getState().setAutoRefresh('off');
    apiRequestMock.mockResolvedValue(rain);
    await useWeatherStore.getState().load(SAIGON);

    mockLang = 'en';
    await useWeatherStore.getState().load(SAIGON);

    expect(apiRequestMock).toHaveBeenCalledTimes(2);
    expect(apiRequestMock).toHaveBeenLastCalledWith('/v1/weather', {
      query: { lat: 10.82, lon: 106.63, lang: 'en' },
    });
    expect(useWeatherStore.getState().entries[SAIGON_KEY].cached?.lang).toBe('en');
  });
});

describe('weather store concurrent loads', () => {
  type Deferred = { promise: Promise<WeatherResponse>; resolve: (value: WeatherResponse) => void };

  function deferred(): Deferred {
    let resolve: (value: WeatherResponse) => void = () => {};
    const promise = new Promise<WeatherResponse>((done) => (resolve = done));
    return { promise, resolve };
  }

  it('concurrent non-forced loads of one location share a single request', async () => {
    const { useWeatherStore, apiRequestMock } = loadFreshModules();
    const request = deferred();
    apiRequestMock.mockReturnValueOnce(request.promise);

    const first = useWeatherStore.getState().load(SAIGON);
    const second = useWeatherStore.getState().load(SAIGON);
    request.resolve(rain);
    await Promise.all([first, second]);

    expect(apiRequestMock).toHaveBeenCalledTimes(1);
    expect(useWeatherStore.getState().entries[SAIGON_KEY].status).toBe('ready');
  });

  it('an older forced request finishing last does not overwrite the newer result', async () => {
    const { useWeatherStore, apiRequestMock } = loadFreshModules();
    const older = deferred();
    const newer = deferred();
    apiRequestMock.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
    const newerPayload: WeatherResponse = { ...rain, fetched_at: rain.fetched_at + 600 };

    const olderLoad = useWeatherStore.getState().load(SAIGON, { force: true });
    const newerLoad = useWeatherStore.getState().load(SAIGON, { force: true });
    newer.resolve(newerPayload);
    await newerLoad;
    older.resolve(rain);
    await olderLoad;

    expect(apiRequestMock).toHaveBeenCalledTimes(2);
    expect(useWeatherStore.getState().entries[SAIGON_KEY]).toMatchObject({
      status: 'ready',
      cached: { data: { fetched_at: rain.fetched_at + 600 } },
    });
  });

  it('an older forced request failing last does not mark the newer result as failed', async () => {
    const { useWeatherStore, apiRequestMock, ApiError } = loadFreshModules();
    let rejectOlder: (error: unknown) => void = () => {};
    const olderPromise = new Promise<WeatherResponse>((_, reject) => (rejectOlder = reject));
    apiRequestMock.mockReturnValueOnce(olderPromise).mockResolvedValueOnce(rain);

    const olderLoad = useWeatherStore.getState().load(SAIGON, { force: true });
    await useWeatherStore.getState().load(SAIGON, { force: true });
    rejectOlder(new ApiError({ kind: 'offline' }));
    await olderLoad;

    expect(useWeatherStore.getState().entries[SAIGON_KEY]).toMatchObject({ status: 'ready', errorCode: null });
  });
});

describe('weather store forget', () => {
  it('removes the entry and its persisted cache by weatherKey (not the locations id)', async () => {
    const { useWeatherStore, apiRequestMock, WEATHER_STORAGE_KEY } = loadFreshModules();
    apiRequestMock.mockResolvedValue(rain);
    // locationKey gives "-0.00,0.00" here while weatherKey gives "0.00,0.00" (F9).
    const nearZero = { lat: -0.001, lon: 0.004 };
    await useWeatherStore.getState().load(nearZero);
    await useWeatherStore.getState().load(SAIGON);

    useWeatherStore.getState().forget(nearZero);

    expect(useWeatherStore.getState().entries['0.00,0.00']).toBeUndefined();
    expect(Object.keys(storedCache(WEATHER_STORAGE_KEY))).toEqual([SAIGON_KEY]);
  });

  it('a load still in flight when the location is forgotten does not bring the entry back', async () => {
    const { useWeatherStore, apiRequestMock } = loadFreshModules();
    let resolveRequest: (data: WeatherResponse) => void = () => {};
    apiRequestMock.mockReturnValue(new Promise((resolve) => (resolveRequest = resolve)));
    const loading = useWeatherStore.getState().load(SAIGON);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(useWeatherStore.getState().entries[SAIGON_KEY]?.status).toBe('loading');

    useWeatherStore.getState().forget(SAIGON);
    resolveRequest(rain);
    await loading;

    expect(useWeatherStore.getState().entries[SAIGON_KEY]).toBeUndefined();
  });
});

describe('weather store cache cleanup (R-30)', () => {
  const HANOI = { lat: 21.0285, lon: 105.8542 };
  const HANOI_KEY = '21.03,105.85';
  const GPS = { lat: 16.0544, lon: 108.2022 };
  const GPS_KEY = '16.05,108.20';

  it('after both stores hydrate, drops caches of locations no longer saved or GPS', async () => {
    seedLocations([SAIGON], GPS);
    const { WEATHER_STORAGE_KEY } = jest.requireActual<typeof import('./store')>('./store');
    seedWeatherCache(WEATHER_STORAGE_KEY, { [SAIGON_KEY]: cachedAt(1), [HANOI_KEY]: cachedAt(2), [GPS_KEY]: cachedAt(3) });

    const { useWeatherStore } = loadFreshModules();
    await flushAsync();

    expect(Object.keys(useWeatherStore.getState().entries).sort()).toEqual([GPS_KEY, SAIGON_KEY].sort());
    expect(Object.keys(storedCache(WEATHER_STORAGE_KEY)).sort()).toEqual([GPS_KEY, SAIGON_KEY].sort());
  });

  it('does not clean up before the locations store has hydrated (its default list is empty)', async () => {
    const { WEATHER_STORAGE_KEY } = jest.requireActual<typeof import('./store')>('./store');
    seedWeatherCache(WEATHER_STORAGE_KEY, { [SAIGON_KEY]: cachedAt(1) });
    mockSlowReadKey = LOCATIONS_STORAGE_KEY;

    const { useWeatherStore } = loadFreshModules();
    await useWeatherStore.persist.rehydrate();
    expect(useWeatherStore.getState().entries[SAIGON_KEY]).toBeDefined();

    await flushAsync();
    await flushAsync();
    expect(useWeatherStore.getState().entries[SAIGON_KEY]).toBeDefined();
  });

  it('keeps the whole cache when the locations read failed (empty list is not the saved list)', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { WEATHER_STORAGE_KEY } = jest.requireActual<typeof import('./store')>('./store');
    const seeded = { [SAIGON_KEY]: cachedAt(1), [HANOI_KEY]: cachedAt(2) };
    seedWeatherCache(WEATHER_STORAGE_KEY, seeded);
    mockFailingReadKeys.add(LOCATIONS_STORAGE_KEY);

    const { useWeatherStore } = loadFreshModules();
    await flushAsync();

    expect(Object.keys(useWeatherStore.getState().entries).sort()).toEqual([HANOI_KEY, SAIGON_KEY].sort());
    expect(JSON.parse(mockStorage.get(WEATHER_STORAGE_KEY) ?? '{}').state.cache).toEqual(seeded);
  });

  it('keeps the stored weather for saved cities when a write follows a failed locations read', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const key = 'weather-cache';
    const locations = Array.from({ length: 20 }, (_, index) => ({ lat: index, lon: index }));
    seedLocations(locations);
    const seeded = Object.fromEntries(locations.map(({ lat, lon }) => (
      [`${lat.toFixed(2)},${lon.toFixed(2)}`, cachedAt(lat)]
    )));
    seedWeatherCache(key, seeded);
    mockFailingReadKeys.add(LOCATIONS_STORAGE_KEY);
    const { useWeatherStore, apiRequestMock } = loadFreshModules();
    apiRequestMock.mockResolvedValue(rain);

    await useWeatherStore.getState().load(SAIGON);

    expect(storedCache(key)).toMatchObject(seeded);
    expect(storedCache(key)[SAIGON_KEY]).toBeDefined();
  });

  it('caps the persisted cache, dropping the oldest unused entry but never an in-use one', async () => {
    seedLocations([SAIGON, HANOI]);
    const { useWeatherStore, MAX_CACHED_LOCATIONS, WEATHER_STORAGE_KEY } = loadFreshModules();
    await flushAsync();
    // Earlier GPS fixes of this session: unused, newer than the in-use SAIGON entry.
    const entries: Record<string, WeatherEntry> = {
      [SAIGON_KEY]: { cached: cachedAt(1), status: 'ready', errorCode: null },
      [HANOI_KEY]: { cached: cachedAt(2), status: 'ready', errorCode: null },
    };
    for (let index = 0; index < MAX_CACHED_LOCATIONS - 1; index += 1) {
      entries[`50.${String(index).padStart(2, '0')},10.00`] = { cached: cachedAt(100 + index), status: 'ready', errorCode: null };
    }

    useWeatherStore.setState({ entries });

    const stored = Object.keys(storedCache(WEATHER_STORAGE_KEY));
    expect(stored).toHaveLength(MAX_CACHED_LOCATIONS);
    expect(stored).toEqual(expect.arrayContaining([SAIGON_KEY, HANOI_KEY]));
    // The oldest unused one (fetched_at 100) is the one dropped.
    expect(stored).not.toContain('50.00,10.00');
    expect(stored).toContain('50.01,10.00');
  });
});

describe('weather store recovery after a failed read (decision #45)', () => {
  const HANOI_KEY = '21.03,105.85';
  const HOUR_LATER_MS = START_MS + HOUR_MS;

  function withFetchTime(fetchedAtMs: number): CachedWeather {
    return { data: rain, lang: 'vi', fetchedAtMs };
  }

  it('keeps the newer payload per key: the disk copy when it is newer, the session copy when it is newer', async () => {
    seedLocations([SAIGON, { lat: 21.03, lon: 105.85 }]);
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { WEATHER_STORAGE_KEY } = jest.requireActual<typeof import('./store')>('./store');
    seedWeatherCache(WEATHER_STORAGE_KEY, {
      [SAIGON_KEY]: withFetchTime(HOUR_LATER_MS),
      [HANOI_KEY]: withFetchTime(1),
    });
    mockFailingReadKeys.add(WEATHER_STORAGE_KEY);
    const { useWeatherStore } = loadFreshModules();
    await flushAsync();
    useWeatherStore.setState({
      entries: {
        [SAIGON_KEY]: { cached: withFetchTime(1), status: 'ready', errorCode: null },
        [HANOI_KEY]: { cached: withFetchTime(START_MS), status: 'ready', errorCode: null },
      },
    });

    mockFailingReadKeys.delete(WEATHER_STORAGE_KEY);
    await useWeatherStore.persist.rehydrate();

    expect(useWeatherStore.getState().entries[SAIGON_KEY]?.cached?.fetchedAtMs).toBe(HOUR_LATER_MS);
    expect(useWeatherStore.getState().entries[HANOI_KEY]?.cached?.fetchedAtMs).toBe(START_MS);
    expect(storedCache(WEATHER_STORAGE_KEY)).toMatchObject({
      [SAIGON_KEY]: { fetchedAtMs: HOUR_LATER_MS },
      [HANOI_KEY]: { fetchedAtMs: START_MS },
    });
  });

  it('prunes the recovered weather cache immediately while keeping saved and GPS entries', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const key = 'weather-cache';
    const gps = { lat: 16.05, lon: 108.20 };
    seedLocations([SAIGON], gps);
    const kept = { [SAIGON_KEY]: cachedAt(1), '16.05,108.20': cachedAt(3) };
    seedWeatherCache(key, { ...kept, [HANOI_KEY]: cachedAt(2) });
    mockFailingReadKeys.add(key);
    const { useWeatherStore } = loadFreshModules();
    await flushAsync();
    expect(storedCache(key)[HANOI_KEY]).toEqual(cachedAt(2));
    mockFailingReadKeys.delete(key);
    await useWeatherStore.retryStorageRead();

    expect(Object.keys(useWeatherStore.getState().entries).sort()).toEqual(Object.keys(kept).sort());
    expect(storedCache(key)).toEqual(kept);
  });

  it('ignores a pending weather response for a GPS fix pruned during recovery', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const oldGps = { lat: 21.03, lon: 105.85 };
    const newGps = { lat: 16.05, lon: 108.20, name: null, country: null };
    const key = 'weather-cache';
    seedLocations([SAIGON], oldGps);
    seedWeatherCache(key, { [HANOI_KEY]: cachedAt(2) });
    mockFailingReadKeys.add(key);
    const { useWeatherStore, apiRequestMock } = loadFreshModules();
    const { useLocationsStore } = jest.requireActual<typeof import('@/locations/store')>('@/locations/store');
    let resolveRequest: (data: WeatherResponse) => void = () => {};
    apiRequestMock.mockReturnValueOnce(new Promise((resolve) => (resolveRequest = resolve)));
    const loading = useWeatherStore.getState().load(oldGps);
    await flushAsync();
    expect(useWeatherStore.getState().entries[HANOI_KEY]?.status).toBe('loading');

    useLocationsStore.getState().setGpsFix(newGps);
    mockFailingReadKeys.delete(key);
    await useWeatherStore.retryStorageRead();
    expect(useWeatherStore.getState().entries[HANOI_KEY]).toBeUndefined();

    resolveRequest(rain);
    await loading;
    expect(useWeatherStore.getState().entries[HANOI_KEY]).toBeUndefined();
    expect(storedCache(key)[HANOI_KEY]).toBeUndefined();
  });

  it.each([false, true])('fetches weather before a pending locations backup settles (success: %s)', async (backupSucceeds) => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const key = 'weather-cache';
    const savedWeather = { [SAIGON_KEY]: cachedAt(1) };
    const locationBytes = JSON.stringify({ state: { saved: [null] }, version: 0 });
    seedWeatherCache(key, savedWeather);
    mockStorage.set(LOCATIONS_STORAGE_KEY, locationBytes);

    const { useWeatherStore, apiRequestMock } = loadFreshModules();
    const { useLocationsStore } = jest.requireActual<typeof import('@/locations/store')>('@/locations/store');
    const { default: storage } = jest.requireMock<typeof import('@react-native-async-storage/async-storage')>(
      '@react-native-async-storage/async-storage',
    );
    let settleBackup: () => void = () => {};
    jest.mocked(storage.setItem).mockImplementation((name, value) => {
      if (name.startsWith(`${LOCATIONS_STORAGE_KEY}:corrupt:`)) {
        return new Promise<void>((resolve, reject) => {
          settleBackup = () => {
            if (backupSucceeds) {
              mockStorage.set(name, value);
              resolve();
            } else {
              reject(new Error('backup failed'));
            }
          };
        });
      }
      mockStorage.set(name, value);
      return Promise.resolve();
    });

    await flushAsync();
    expect(useLocationsStore.persist.hasHydrated()).toBe(true);
    expect(useWeatherStore.getState().entries[SAIGON_KEY]?.cached).toEqual(savedWeather[SAIGON_KEY]);
    apiRequestMock.mockRejectedValueOnce(new Error('network unavailable'));
    const loading = useWeatherStore.getState().load(SAIGON, { force: true });
    await flushAsync();
    expect(apiRequestMock).toHaveBeenCalledTimes(1);
    await loading;

    settleBackup();
    await useLocationsStore.persist.rehydrate();
    await flushAsync();
    expect(Object.keys(useWeatherStore.getState().entries)).toEqual(backupSucceeds ? [] : [SAIGON_KEY]);
    expect(storedCache(key)).toEqual(backupSucceeds ? {} : savedWeather);
    if (!backupSucceeds) expect(mockStorage.get(LOCATIONS_STORAGE_KEY)).toBe(locationBytes);
  });

  it('drops orphaned entries once locations are read again mid-session', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { WEATHER_STORAGE_KEY } = jest.requireActual<typeof import('./store')>('./store');
    seedWeatherCache(WEATHER_STORAGE_KEY, { [SAIGON_KEY]: cachedAt(1), [HANOI_KEY]: cachedAt(2) });
    mockFailingReadKeys.add(LOCATIONS_STORAGE_KEY);
    const { useWeatherStore } = loadFreshModules();
    // Same module registry as the weather store: must be required after loadFreshModules() resets it.
    const { useLocationsStore } = jest.requireActual<typeof import('@/locations/store')>('@/locations/store');
    await flushAsync();
    expect(Object.keys(useWeatherStore.getState().entries).sort()).toEqual([HANOI_KEY, SAIGON_KEY].sort());

    mockFailingReadKeys.delete(LOCATIONS_STORAGE_KEY);
    await useLocationsStore.persist.rehydrate();
    await flushAsync();

    expect(Object.keys(useWeatherStore.getState().entries)).toEqual([SAIGON_KEY]);
    expect(Object.keys(storedCache(WEATHER_STORAGE_KEY))).toEqual([SAIGON_KEY]);
  });
});
