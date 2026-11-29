// Storage lives outside the mocked module so it survives jest.resetModules(),
// which is how these tests simulate an app restart.
const mockStorage = new Map<string, string>();
let mockUuidCounter = 0;

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn((key: string) => Promise.resolve(mockStorage.get(key) ?? null)),
    setItem: jest.fn((key: string, value: string) => {
      mockStorage.set(key, value);
      return Promise.resolve();
    }),
  },
}));

jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => {
    mockUuidCounter += 1;
    return `uuid-${mockUuidCounter}`;
  }),
}));

const BASE_URL = 'https://api.example.test';
const fetchMock = jest.fn();

// jest.requireActual (not import()) because babel-jest here cannot run dynamic import without VM modules.
function loadFreshModules() {
  jest.resetModules();
  const installId = jest.requireActual<typeof import('./installId')>('./installId');
  const client = jest.requireActual<typeof import('./client')>('./client');
  return { ...installId, ...client };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function sentHeaders(callIndex: number): Record<string, string> {
  return fetchMock.mock.calls[callIndex][1].headers;
}

beforeEach(() => {
  mockStorage.clear();
  mockUuidCounter = 0;
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
  process.env.EXPO_PUBLIC_API_URL = BASE_URL;
});

describe('install id', () => {
  it('is generated once and reused across calls', async () => {
    const { getInstallId, INSTALL_ID_STORAGE_KEY } = await loadFreshModules();
    const first = await getInstallId();
    const second = await getInstallId();
    expect(first).toBe('uuid-1');
    expect(second).toBe(first);
    expect(mockStorage.get(INSTALL_ID_STORAGE_KEY)).toBe(first);
    expect(mockUuidCounter).toBe(1);
  });

  it('shares one id between concurrent first calls', async () => {
    const { getInstallId } = await loadFreshModules();
    const [a, b] = await Promise.all([getInstallId(), getInstallId()]);
    expect(a).toBe(b);
    expect(mockUuidCounter).toBe(1);
  });

  it('stays stable across app restarts', async () => {
    const firstLaunch = await loadFreshModules();
    const idBeforeRestart = await firstLaunch.getInstallId();
    const secondLaunch = await loadFreshModules();
    expect(await secondLaunch.getInstallId()).toBe(idBeforeRestart);
    expect(mockUuidCounter).toBe(1);
  });
});

describe('apiRequest', () => {
  it('sends X-Install-Id on every request and returns parsed JSON', async () => {
    const { apiRequest } = await loadFreshModules();
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, { ok: true })));

    const first = await apiRequest<{ ok: boolean }>('/v1/weather', { query: { lat: 21.03, lon: 105.85 } });
    await apiRequest('/v1/geo/countries');
    await apiRequest('/v1/push', { method: 'PUT', body: { lang: 'vi' } });

    expect(first).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    for (let i = 0; i < 3; i += 1) {
      expect(sentHeaders(i)['X-Install-Id']).toBe('uuid-1');
    }
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE_URL}/v1/weather?lat=21.03&lon=105.85`);
    expect(fetchMock.mock.calls[2][1].method).toBe('PUT');
    expect(fetchMock.mock.calls[2][1].body).toBe('{"lang":"vi"}');
  });

  it.each([
    [400, 'invalid_params'],
    [400, 'purchase_invalid'],
    [404, 'not_found'],
    [429, 'rate_limited'],
    [503, 'upstream_unavailable'],
    [503, 'quota_exceeded'],
  ])('maps HTTP %i envelope to ApiError code %s', async (status, code) => {
    const { apiRequest, ApiError } = await loadFreshModules();
    fetchMock.mockResolvedValue(jsonResponse(status, { error: { code, message: 'debug only' } }));

    const error = await apiRequest('/v1/weather').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: 'server', code, details: { kind: 'server', status, code } });
  });

  it.each([
    ['unknown code', 500, { error: { code: 'internal', message: 'x' } }],
    ['no envelope', 404, { detail: 'route not found' }],
    ['non-JSON body', 502, 'Bad Gateway'],
  ])('maps %s to code unknown', async (_label, status, body) => {
    const { apiRequest } = await loadFreshModules();
    const response =
      typeof body === 'string' ? new Response(body, { status }) : jsonResponse(status, body);
    fetchMock.mockResolvedValue(response);

    await expect(apiRequest('/v1/weather')).rejects.toMatchObject({ kind: 'server', code: 'unknown' });
  });

  it('maps a network failure to kind offline', async () => {
    const { apiRequest } = await loadFreshModules();
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));

    await expect(apiRequest('/v1/weather')).rejects.toMatchObject({ kind: 'offline', code: undefined });
  });

  it('maps a timeout to kind offline', async () => {
    const { apiRequest } = await loadFreshModules();
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
        }),
    );

    await expect(apiRequest('/v1/weather', { timeoutMs: 5 })).rejects.toMatchObject({ kind: 'offline' });
  });

  it('imports without a base URL and fails clearly only when called', async () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    const { apiRequest } = await loadFreshModules();

    await expect(apiRequest('/v1/weather')).rejects.toThrow('EXPO_PUBLIC_API_URL is not set');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
