// Geo endpoints (R-05, docs/API_SPEC.md §4). Errors stay as the shared `ApiError`
// from client.ts — e.g. an unknown country code rejects with `code: 'not_found'`.
import { apiRequest } from './client';

// City names are GeoNames names (not localised); `country` is ISO 3166-1 alpha-2, upper case.
export type City = {
  name: string;
  country: string;
  lat: number;
  lon: number;
  population: number;
};

export async function getCountries(): Promise<string[]> {
  const body = await apiRequest<{ countries: string[] }>('/v1/geo/countries');
  return body.countries;
}

// Sorted by population, most populous first (server order).
export async function getCities(country: string): Promise<City[]> {
  const body = await apiRequest<{ cities: City[] }>('/v1/geo/cities', { query: { country } });
  return body.cities;
}

// Prefix match, accent/case-insensitive, at most 20 results (server side).
export async function searchCities(query: string): Promise<City[]> {
  const q = query.trim();
  // The server rejects a blank `q` with 400; an empty search box simply has no results.
  if (!q) {
    return [];
  }
  const body = await apiRequest<{ cities: City[] }>('/v1/geo/search', { query: { q } });
  return body.cities;
}
