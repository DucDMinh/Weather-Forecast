import {
  AUTO_REFRESH_OPTIONS,
  DEFAULT_SETTINGS,
  SUPPORTED_LANGS,
  THEME_MODES,
  UNIT_OPTIONS,
} from './schema';

describe('settings schema', () => {
  it('supports exactly the 9 app languages', () => {
    expect([...SUPPORTED_LANGS].sort()).toEqual(
      ['en', 'es', 'hi', 'id', 'ja', 'pt', 'ru', 'vi', 'zh'],
    );
  });

  it('defaults to auto language, system theme and 1h auto refresh', () => {
    expect(DEFAULT_SETTINGS.language).toBe('auto');
    expect(DEFAULT_SETTINGS.theme).toBe('system');
    expect(DEFAULT_SETTINGS.autoRefresh).toBe('1h');
  });

  it('lists every theme mode and auto refresh interval from the spec', () => {
    expect(THEME_MODES).toEqual(['system', 'light', 'dark']);
    expect(AUTO_REFRESH_OPTIONS).toEqual(['off', '30m', '1h', '3h', '6h', '12h', '1d']);
  });

  it('lists every unit/format option from the spec', () => {
    expect(UNIT_OPTIONS).toEqual({
      temperature: ['C', 'F'],
      timeFormat: ['12h', '24h'],
      dateFormat: ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'YYYY/MM/DD'],
      precipitation: ['mm', 'in'],
      windSpeed: ['km/h', 'm/s', 'mph', 'knots', 'beaufort'],
      pressure: ['hPa', 'mbar', 'inHg', 'mmHg'],
      visibility: ['km', 'mi'],
    });
  });

  it('uses a valid option for every default unit', () => {
    for (const key of Object.keys(UNIT_OPTIONS) as (keyof typeof UNIT_OPTIONS)[]) {
      expect(UNIT_OPTIONS[key]).toContain(DEFAULT_SETTINGS.units[key]);
    }
  });
});
