import { backdropFor, type Backdrop } from './backdrop';
import type { WeatherResponse } from './types';
import nightJson from './__fixtures__/night.json';
import overcastAirNullJson from './__fixtures__/overcast-airnull.json';
import rainJson from './__fixtures__/rain.json';
import sunAlertsJson from './__fixtures__/sun-alerts.json';

// Typed assignment = compile-time proof (via `pnpm typecheck`) that each fixture matches the API_SPEC §3.6 contract.
const sunAlerts: WeatherResponse = sunAlertsJson;
const rain: WeatherResponse = rainJson;
const night: WeatherResponse = nightJson;
const overcastAirNull: WeatherResponse = overcastAirNullJson;

describe('backdropFor (design-spec §3.1)', () => {
  it.each<[number | undefined, string | undefined, Backdrop]>([
    [800, '01d', 'sun'],
    [800, '01n', 'night'],
    [802, '03d', 'sun'],
    [804, '04d', 'overcast'],
    [803, '04d', 'overcast'],
    [804, '04n', 'night'],
    [741, '50d', 'overcast'],
    [701, '50n', 'night'],
    [211, '11n', 'rain'],
    [501, '10d', 'rain'],
    [601, '13n', 'rain'],
    [999, '01d', 'sun'],
    [undefined, undefined, 'sun'],
    [undefined, '02n', 'night'],
  ])('id %p + icon %p → %s', (id, icon, expected) => {
    expect(backdropFor(id, icon)).toBe(expected);
  });
});

function currentBackdrop(response: WeatherResponse): Backdrop {
  const condition = response.current.weather?.[0];
  return backdropFor(condition?.id, condition?.icon);
}

describe('weather fixtures', () => {
  it.each<[string, WeatherResponse, Backdrop]>([
    ['sun-alerts', sunAlerts, 'sun'],
    ['rain', rain, 'rain'],
    ['night', night, 'night'],
    ['overcast-airnull', overcastAirNull, 'overcast'],
  ])('%s maps to the %s backdrop', (_name, response, expected) => {
    expect(currentBackdrop(response)).toBe(expected);
  });

  it('covers alerts present and absent/empty', () => {
    expect(sunAlerts.alerts?.length).toBeGreaterThan(0);
    expect(rain.alerts).toBeUndefined();
    expect(overcastAirNull.alerts).toEqual([]);
  });

  it('covers air as object and as null', () => {
    expect(sunAlerts.air?.aqi).toBeDefined();
    expect(overcastAirNull.air).toBeNull();
  });

  it('covers minutely with rain and absent minutely', () => {
    expect(rain.minutely?.some((minute) => (minute.precipitation ?? 0) > 0)).toBe(true);
    expect(night.minutely).toBeUndefined();
  });

  it('covers daily.summary present and absent', () => {
    expect(sunAlerts.daily[0]?.summary).toBeDefined();
    expect(night.daily[0]?.summary).toBeUndefined();
  });

  it('covers missing optional fields so UI tests can assert hidden rows', () => {
    expect(night.current).not.toHaveProperty('uvi');
    expect(night.current).not.toHaveProperty('wind_gust');
    expect(night.daily[0]).not.toHaveProperty('moonrise');
  });

  it('keeps rain shapes per contract: object in current/hourly, number in daily', () => {
    expect(rain.current.rain?.['1h']).toBeGreaterThan(0);
    expect(rain.hourly[0]?.rain?.['1h']).toBeGreaterThan(0);
    expect(typeof rain.daily[0]?.rain).toBe('number');
  });
});
