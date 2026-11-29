// Converts backend payload values (always metric — see docs/API_SPEC.md) into the
// unit chosen in Settings (R-23), already rounded for display. Unit labels are
// translated in i18n, so these functions return numbers only.
//
// Display rounding rule (one place, tested in units.test.ts):
//   temperature           → whole number
//   precipitation mm      → 1 decimal;  in   → 2 decimals
//   wind km/h, mph, knots → whole number; m/s → 1 decimal; beaufort → force 0–12
//   pressure hPa, mbar, mmHg → whole number; inHg → 2 decimals
//   visibility km, mi     → 1 decimal
import type {
  PrecipitationUnit,
  PressureUnit,
  TemperatureUnit,
  VisibilityUnit,
  WindSpeedUnit,
} from '../settings/schema';

type LinearConversion = { factor: number; decimals: number };

const MM_PER_INCH = 25.4;
const METERS_PER_MILE = 1609.344;
const METERS_PER_NAUTICAL_MILE = 1852;
const HPA_PER_INHG = 33.8638866667;
const MMHG_PER_HPA = 0.750061683;

const PRECIPITATION_FROM_MM: Record<PrecipitationUnit, LinearConversion> = {
  mm: { factor: 1, decimals: 1 },
  in: { factor: 1 / MM_PER_INCH, decimals: 2 },
};

const WIND_FROM_METERS_PER_SECOND: Record<Exclude<WindSpeedUnit, 'beaufort'>, LinearConversion> = {
  'km/h': { factor: 3.6, decimals: 0 },
  'm/s': { factor: 1, decimals: 1 },
  mph: { factor: 3600 / METERS_PER_MILE, decimals: 0 },
  knots: { factor: 3600 / METERS_PER_NAUTICAL_MILE, decimals: 0 },
};

const PRESSURE_FROM_HPA: Record<PressureUnit, LinearConversion> = {
  hPa: { factor: 1, decimals: 0 },
  mbar: { factor: 1, decimals: 0 },
  inHg: { factor: 1 / HPA_PER_INHG, decimals: 2 },
  mmHg: { factor: MMHG_PER_HPA, decimals: 0 },
};

const VISIBILITY_FROM_METERS: Record<VisibilityUnit, LinearConversion> = {
  km: { factor: 1 / 1000, decimals: 1 },
  mi: { factor: 1 / METERS_PER_MILE, decimals: 1 },
};

// Exclusive upper bound (m/s) of Beaufort forces 0–11 (WMO table); ≥ 32.7 m/s is force 12.
const BEAUFORT_UPPER_BOUNDS_MPS = [0.3, 1.6, 3.4, 5.5, 8.0, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7];

export function roundForDisplay(value: number, decimals: number): number {
  const scale = 10 ** decimals;
  const rounded = Math.round(value * scale) / scale;
  // `|| 0` turns -0 into 0 so "-0°" never reaches the UI.
  return rounded || 0;
}

function applyLinear(value: number, conversion: LinearConversion): number {
  return roundForDisplay(value * conversion.factor, conversion.decimals);
}

export function convertTemperature(celsius: number, unit: TemperatureUnit): number {
  const value = unit === 'F' ? (celsius * 9) / 5 + 32 : celsius;
  return roundForDisplay(value, 0);
}

export function convertPrecipitation(millimeters: number, unit: PrecipitationUnit): number {
  return applyLinear(millimeters, PRECIPITATION_FROM_MM[unit]);
}

export function beaufortForce(metersPerSecond: number): number {
  const force = BEAUFORT_UPPER_BOUNDS_MPS.findIndex((upperBound) => metersPerSecond < upperBound);
  return force === -1 ? BEAUFORT_UPPER_BOUNDS_MPS.length : force;
}

export function convertWindSpeed(metersPerSecond: number, unit: WindSpeedUnit): number {
  if (unit === 'beaufort') return beaufortForce(metersPerSecond);
  return applyLinear(metersPerSecond, WIND_FROM_METERS_PER_SECOND[unit]);
}

export function convertPressure(hectopascals: number, unit: PressureUnit): number {
  return applyLinear(hectopascals, PRESSURE_FROM_HPA[unit]);
}

export function convertVisibility(meters: number, unit: VisibilityUnit): number {
  return applyLinear(meters, VISIBILITY_FROM_METERS[unit]);
}
