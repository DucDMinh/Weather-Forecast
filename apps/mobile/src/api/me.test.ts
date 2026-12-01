import { ApiError } from './client';
import { fetchMe, parseMeResponse } from './me';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn(() => 'install-1') }));

const BASE_URL = 'https://api.example.test';
const fetchMock = jest.fn();

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
  process.env.EXPO_PUBLIC_API_URL = BASE_URL;
});

describe('fetchMe', () => {
  it('calls GET /v1/me and returns the parsed VIP state', async () => {
    const body = {
      vip: { active: true, productId: 'yearly', expiresAt: 1_900_000_000, willRenew: false },
      billingRef: 'abc123',
    };
    fetchMock.mockResolvedValue(jsonResponse(200, body));

    await expect(fetchMe()).resolves.toEqual(body);
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE_URL}/v1/me`);
    expect(fetchMock.mock.calls[0][1].headers['X-Install-Id']).toBe('install-1');
  });

  it('maps a 400 invalid_params envelope to ApiError', async () => {
    fetchMock.mockResolvedValue(jsonResponse(400, { error: { code: 'invalid_params', message: 'x' } }));

    const error = await fetchMe().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ details: { kind: 'server', status: 400, code: 'invalid_params' } });
  });

  it('maps a 503 upstream_unavailable envelope to ApiError', async () => {
    fetchMock.mockResolvedValue(jsonResponse(503, { error: { code: 'upstream_unavailable', message: 'x' } }));

    const error = await fetchMe().catch((e: unknown) => e);
    expect(error).toMatchObject({ details: { kind: 'server', status: 503, code: 'upstream_unavailable' } });
  });

  it('maps a network failure to ApiError offline', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));

    const error = await fetchMe().catch((e: unknown) => e);
    expect(error).toMatchObject({ details: { kind: 'offline' } });
  });

  it('maps a 200 with a bad body to ApiError with code unknown', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { vip: { active: 'yes' }, billingRef: 'x' }));

    const error = await fetchMe().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ details: { kind: 'server', status: 200, code: 'unknown' } });
  });
});

describe('parseMeResponse', () => {
  it('accepts an install without subscription (only active + billingRef)', () => {
    expect(parseMeResponse({ vip: { active: false }, billingRef: 'r' })).toEqual({
      vip: { active: false },
      billingRef: 'r',
    });
  });

  it('treats null optional fields as absent and drops them from the result', () => {
    const parsed = parseMeResponse({
      vip: { active: true, productId: null, expiresAt: 10, willRenew: null },
      billingRef: 'r',
    });
    expect(parsed.vip).toEqual({ active: true, expiresAt: 10 });
    expect(parsed.vip).not.toHaveProperty('willRenew');
  });

  it('ignores extra fields (R-10 tolerant)', () => {
    const parsed = parseMeResponse({ vip: { active: false, extra: 1 }, billingRef: 'r', other: true });
    expect(parsed).toEqual({ vip: { active: false }, billingRef: 'r' });
  });

  it.each([
    ['missing vip', { billingRef: 'r' }],
    ['missing billingRef', { vip: { active: false } }],
    ['non-boolean active', { vip: { active: 1 }, billingRef: 'r' }],
    ['string expiresAt', { vip: { active: true, expiresAt: '2030' }, billingRef: 'r' }],
    ['non-finite expiresAt', { vip: { active: true, expiresAt: Number.NaN }, billingRef: 'r' }],
    ['non-string productId', { vip: { active: true, productId: 3 }, billingRef: 'r' }],
    ['non-boolean willRenew', { vip: { active: true, willRenew: 'no' }, billingRef: 'r' }],
    ['not an object', 'ok'],
  ])('rejects a bad body: %s', (_label, body) => {
    expect(() => parseMeResponse(body)).toThrow(ApiError);
  });
});
