// Formats backend timestamps (unix seconds, UTC) in the *location's* time zone
// (R-21: header, hourly, sunrise/sunset). The device time zone must never leak in,
// so we shift by `timezone_offset` and read the result with UTC getters only.
// Also home of the pure display helpers shared by Home, S8, S9 and Locations (one source per label).
import type { TFunction } from 'i18next';

import type { DateFormat, TimeFormat, UnitSettings } from '../settings/schema';

import { convertTemperature, convertWindSpeed, roundForDisplay } from './units';

type LocationClock = {
  year: number;
  month: number; // 1–12
  day: number;
  hours: number; // 0–23
  minutes: number;
};

function toLocationClock(unixSeconds: number, timezoneOffsetSeconds: number): LocationClock {
  const shifted = new Date((unixSeconds + timezoneOffsetSeconds) * 1000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hours: shifted.getUTCHours(),
    minutes: shifted.getUTCMinutes(),
  };
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

// 24h → "07:05"; 12h → "7:05 AM" (midnight = "12:00 AM", noon = "12:00 PM").
export function formatTime(
  unixSeconds: number,
  timezoneOffsetSeconds: number,
  timeFormat: TimeFormat,
): string {
  const { hours, minutes } = toLocationClock(unixSeconds, timezoneOffsetSeconds);
  if (timeFormat === '24h') return `${pad2(hours)}:${pad2(minutes)}`;
  const period = hours < 12 ? 'AM' : 'PM';
  const hours12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hours12}:${pad2(minutes)} ${period}`;
}

export function formatDate(
  unixSeconds: number,
  timezoneOffsetSeconds: number,
  dateFormat: DateFormat,
): string {
  const { year, month, day } = toLocationClock(unixSeconds, timezoneOffsetSeconds);
  const dd = pad2(day);
  const mm = pad2(month);
  switch (dateFormat) {
    case 'DD/MM/YYYY':
      return `${dd}/${mm}/${year}`;
    case 'MM/DD/YYYY':
      return `${mm}/${dd}/${year}`;
    case 'YYYY-MM-DD':
      return `${year}-${mm}-${dd}`;
    case 'YYYY/MM/DD':
      return `${year}/${mm}/${dd}`;
  }
}

// formatTime hard-codes English AM/PM, so the 12h label is rebuilt from the 24h clock with translated periods.
export function formatHourLabel(
  unixSeconds: number,
  timezoneOffsetSeconds: number,
  timeFormat: TimeFormat,
  t: TFunction,
): string {
  const clock24 = formatTime(unixSeconds, timezoneOffsetSeconds, '24h');
  if (timeFormat === '24h') return clock24;
  const [hoursText, minutes] = clock24.split(':');
  const hours = Number(hoursText);
  const hours12 = hours % 12 === 0 ? 12 : hours % 12;
  const period = t(hours < 12 ? 'forecast:period.am' : 'forecast:period.pm');
  return `${hours12}:${minutes} ${period}`;
}

// 0 = Sunday, read on the location's clock (offset-shifted, UTC getters) so the device zone never leaks in.
export function locationWeekday(unixSeconds: number, timezoneOffsetSeconds: number): number {
  return new Date((unixSeconds + timezoneOffsetSeconds) * 1000).getUTCDay();
}

// Short date = the user's date format without the year ("30/11", "11/30", "11-30").
export function formatShortDate(unixSeconds: number, timezoneOffsetSeconds: number, dateFormat: DateFormat): string {
  const full = formatDate(unixSeconds, timezoneOffsetSeconds, dateFormat);
  return dateFormat.startsWith('YYYY') ? full.slice(5) : full.slice(0, 5);
}

export function popPercent(pop: number): number {
  return Math.round(pop * 100);
}

export type UvLevel = 'low' | 'moderate' | 'high' | 'veryHigh' | 'extreme';

// WHO UV index categories on the displayed (whole-number) index: 0-2, 3-5, 6-7, 8-10, 11+.
// Classifying the rounded value keeps "3 · Moderate" consistent with the number shown.
export function uvLevel(uvi: number): UvLevel {
  const index = roundForDisplay(uvi, 0);
  if (index <= 2) return 'low';
  if (index <= 5) return 'moderate';
  if (index <= 7) return 'high';
  if (index <= 10) return 'veryHigh';
  return 'extreme';
}

export type CompassPoint = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';
const COMPASS_POINTS: readonly CompassPoint[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

// Meteorological bearing (degrees the wind blows from, 0 = north, clockwise) → nearest of 8 points,
// each covering 45° centred on it (338°–22° = N). Non-finite input falls back to N instead of undefined.
export function compassPoint(degrees: number): CompassPoint {
  const normalized = ((degrees % 360) + 360) % 360;
  return COMPASS_POINTS[Math.round(normalized / 45) % 8] ?? 'N';
}

// Beaufort shows "Force n" instead of a number + unit (design-spec §4.19).
export function formatWindSpeed(
  metersPerSecond: number,
  units: UnitSettings,
  t: TFunction,
  language: string,
): string {
  const speed = convertWindSpeed(metersPerSecond, units.windSpeed);
  if (units.windSpeed === 'beaufort') return t('units:beaufortForce', { level: speed });
  return `${formatDecimal(speed, language)} ${t(`units:windSpeed.${units.windSpeed}`)}`;
}

// G8 (decision #32): decimal separator follows the app language (vi "4,2", en "4.2").
// Grouping is off so integers such as 1013 hPa keep their digits. Callers pass values already rounded by units.ts.
// Hermes without Intl.NumberFormat would crash the screen, so fall back to a dot separator instead.
// One formatter per language: formatDecimal runs on every row render, so reuse instead of rebuilding.
const decimalFormatters = new Map<string, Intl.NumberFormat>();

function decimalFormatterFor(language: string): Intl.NumberFormat {
  const cached = decimalFormatters.get(language);
  if (cached) return cached;
  const formatter = new Intl.NumberFormat(language, { maximumFractionDigits: 2, useGrouping: false });
  decimalFormatters.set(language, formatter);
  return formatter;
}

export function formatDecimal(value: number, language: string): string {
  if (typeof Intl === 'undefined' || typeof Intl.NumberFormat !== 'function') return String(value);
  return decimalFormatterFor(language).format(value);
}

export function formatDegrees(celsius: number, units: UnitSettings, t: TFunction): string {
  return t('units:degrees', { value: convertTemperature(celsius, units.temperature) });
}
