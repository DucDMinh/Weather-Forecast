import { ApiError } from './client';
import { getCities, getCountries, searchCities } from './geo';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn(() => 'install-1') }));

const BASE_URL = 'https://api.example.test';
const fetchMock = jest.fn();

const HANOI = { name: 'Hanoi', country: 'VN', lat: 21.0245, lon: 105.84117, population: 1431270 };

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function requestedUrl(): string {
  return fetchMock.mock.calls[0][0];
}

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
  process.env.EXPO_PUBLIC_API_URL = BASE_URL;
});

describe('geo client', () => {
  it('getCountries calls /v1/geo/countries and unwraps the list', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { countries: ['JP', 'VN'] }));

    await expect(getCountries()).resolves.toEqual(['JP', 'VN']);
    expect(requestedUrl()).toBe(`${BASE_URL}/v1/geo/countries`);
  });

  it('getCities sends the country code as query and unwraps cities', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { cities: [HANOI] }));

    await expect(getCities('VN')).resolves.toEqual([HANOI]);
    expect(requestedUrl()).toBe(`${BASE_URL}/v1/geo/cities?country=VN`);
  });

  it('getCities surfaces an unknown country as ApiError not_found', async () => {
    fetchMock.mockResolvedValue(jsonResponse(404, { error: { code: 'not_found', message: 'x' } }));

    const error = await getCities('XX').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: 'server', code: 'not_found', details: { status: 404 } });
  });

  it('searchCities trims and URL-encodes the query', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { cities: [HANOI] }));

    await expect(searchCities('  são paulo ')).resolves.toEqual([HANOI]);
    expect(requestedUrl()).toBe(`${BASE_URL}/v1/geo/search?q=s%C3%A3o%20paulo`);
  });

  it('searchCities returns no results for a blank query without calling the server', async () => {
    await expect(searchCities('   ')).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
