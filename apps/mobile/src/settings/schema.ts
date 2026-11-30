// Shared settings contract (R-23). Every settings screen/store/formatter imports
// its types from here so option lists stay in one place.

export const SUPPORTED_LANGS = ['en', 'vi', 'id', 'hi', 'zh', 'ru', 'ja', 'pt', 'es'] as const;
export type SupportedLang = (typeof SUPPORTED_LANGS)[number];
// 'auto' is persisted as-is and resolved from the device locale at runtime.
export type LanguageSetting = 'auto' | SupportedLang;

export const THEME_MODES = ['system', 'light', 'dark'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export const AUTO_REFRESH_OPTIONS = ['off', '30m', '1h', '3h', '6h', '12h', '1d'] as const;
export type AutoRefresh = (typeof AUTO_REFRESH_OPTIONS)[number];

export const UNIT_OPTIONS = {
  temperature: ['C', 'F'],
  timeFormat: ['12h', '24h'],
  dateFormat: ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'YYYY/MM/DD'],
  precipitation: ['mm', 'in'],
  windSpeed: ['km/h', 'm/s', 'mph', 'knots', 'beaufort'],
  pressure: ['hPa', 'mbar', 'inHg', 'mmHg'],
  visibility: ['km', 'mi'],
} as const;

export type TemperatureUnit = (typeof UNIT_OPTIONS.temperature)[number];
export type TimeFormat = (typeof UNIT_OPTIONS.timeFormat)[number];
export type DateFormat = (typeof UNIT_OPTIONS.dateFormat)[number];
export type PrecipitationUnit = (typeof UNIT_OPTIONS.precipitation)[number];
export type WindSpeedUnit = (typeof UNIT_OPTIONS.windSpeed)[number];
export type PressureUnit = (typeof UNIT_OPTIONS.pressure)[number];
export type VisibilityUnit = (typeof UNIT_OPTIONS.visibility)[number];

export type UnitSettings = {
  temperature: TemperatureUnit;
  timeFormat: TimeFormat;
  dateFormat: DateFormat;
  precipitation: PrecipitationUnit;
  windSpeed: WindSpeedUnit;
  pressure: PressureUnit;
  visibility: VisibilityUnit;
};

export type Settings = {
  language: LanguageSetting;
  theme: ThemeMode;
  autoRefresh: AutoRefresh;
  units: UnitSettings;
};

// Unit defaults are metric; onboarding overrides temperature to °F for US devices.
export const DEFAULT_SETTINGS: Settings = {
  language: 'auto',
  theme: 'system',
  autoRefresh: '1h',
  units: {
    temperature: 'C',
    timeFormat: '24h',
    dateFormat: 'DD/MM/YYYY',
    precipitation: 'mm',
    windSpeed: 'km/h',
    pressure: 'hPa',
    visibility: 'km',
  },
};
