import i18n from '@/i18n';
import { DEFAULT_SETTINGS } from '@/settings/schema';

import { compassPoint, formatDate, formatDecimal, formatHourLabel, formatTime, formatWindSpeed, uvLevel } from './format';

// 2026-03-05 23:30:00 UTC
const UTC_LATE_EVENING = Date.UTC(2026, 2, 5, 23, 30) / 1000;
const HANOI_OFFSET = 7 * 3600; // +07:00 → 2026-03-06 06:30
const NEW_YORK_OFFSET = -5 * 3600; // -05:00 → 2026-03-05 18:30
const KOLKATA_OFFSET = 5.5 * 3600; // +05:30 → 2026-03-06 05:00

describe('formatTime', () => {
  it('formats 24h with zero-padded hours', () => {
    expect(formatTime(UTC_LATE_EVENING, HANOI_OFFSET, '24h')).toBe('06:30');
    expect(formatTime(UTC_LATE_EVENING, NEW_YORK_OFFSET, '24h')).toBe('18:30');
    expect(formatTime(UTC_LATE_EVENING, KOLKATA_OFFSET, '24h')).toBe('05:00');
  });

  it('formats 12h with AM/PM', () => {
    expect(formatTime(UTC_LATE_EVENING, HANOI_OFFSET, '12h')).toBe('6:30 AM');
    expect(formatTime(UTC_LATE_EVENING, NEW_YORK_OFFSET, '12h')).toBe('6:30 PM');
  });

  it('shows midnight as 12 AM and noon as 12 PM', () => {
    const midnightUtc = Date.UTC(2026, 0, 1, 0, 5) / 1000;
    const noonUtc = Date.UTC(2026, 0, 1, 12, 0) / 1000;
    expect(formatTime(midnightUtc, 0, '12h')).toBe('12:05 AM');
    expect(formatTime(midnightUtc, 0, '24h')).toBe('00:05');
    expect(formatTime(noonUtc, 0, '12h')).toBe('12:00 PM');
  });
});

describe('formatDate', () => {
  it('formats every date option for the location day (Hanoi is already the next day)', () => {
    expect(formatDate(UTC_LATE_EVENING, HANOI_OFFSET, 'DD/MM/YYYY')).toBe('06/03/2026');
    expect(formatDate(UTC_LATE_EVENING, HANOI_OFFSET, 'MM/DD/YYYY')).toBe('03/06/2026');
    expect(formatDate(UTC_LATE_EVENING, HANOI_OFFSET, 'YYYY-MM-DD')).toBe('2026-03-06');
    expect(formatDate(UTC_LATE_EVENING, HANOI_OFFSET, 'YYYY/MM/DD')).toBe('2026/03/06');
  });

  it('uses the location offset, so the same instant gives different days per location', () => {
    expect(formatDate(UTC_LATE_EVENING, NEW_YORK_OFFSET, 'YYYY-MM-DD')).toBe('2026-03-05');
    expect(formatDate(UTC_LATE_EVENING, HANOI_OFFSET, 'YYYY-MM-DD')).toBe('2026-03-06');
  });

  it('rolls over year boundaries with the location offset', () => {
    const newYearUtc = Date.UTC(2026, 11, 31, 20, 0) / 1000;
    expect(formatDate(newYearUtc, 9 * 3600, 'DD/MM/YYYY')).toBe('01/01/2027');
    expect(formatDate(newYearUtc, -3 * 3600, 'DD/MM/YYYY')).toBe('31/12/2026');
  });
});

describe('formatHourLabel', () => {
  const vi = i18n.getFixedT('vi');
  const en = i18n.getFixedT('en');

  it('24h ignores the language and zero-pads', () => {
    expect(formatHourLabel(UTC_LATE_EVENING, HANOI_OFFSET, '24h', vi)).toBe('06:30');
    expect(formatHourLabel(UTC_LATE_EVENING, NEW_YORK_OFFSET, '24h', en)).toBe('18:30');
  });

  it('12h uses the translated period (SA/CH in Vietnamese, AM/PM in English)', () => {
    expect(formatHourLabel(UTC_LATE_EVENING, HANOI_OFFSET, '12h', vi)).toBe('6:30 SA');
    expect(formatHourLabel(UTC_LATE_EVENING, NEW_YORK_OFFSET, '12h', vi)).toBe('6:30 CH');
    expect(formatHourLabel(UTC_LATE_EVENING, HANOI_OFFSET, '12h', en)).toBe('6:30 AM');
    expect(formatHourLabel(UTC_LATE_EVENING, NEW_YORK_OFFSET, '12h', en)).toBe('6:30 PM');
  });

  it('12h midnight and noon read 12, not 0', () => {
    expect(formatHourLabel(Date.UTC(2026, 2, 5, 0, 5) / 1000, 0, '12h', en)).toBe('12:05 AM');
    expect(formatHourLabel(Date.UTC(2026, 2, 5, 12, 0) / 1000, 0, '12h', en)).toBe('12:00 PM');
  });
});

describe('uvLevel', () => {
  it.each([
    [0, 'low'], [2, 'low'], [2.4, 'low'],
    [2.5, 'moderate'], [3, 'moderate'], [5, 'moderate'],
    [6, 'high'], [7, 'high'],
    [8, 'veryHigh'], [10, 'veryHigh'],
    [11, 'extreme'], [14, 'extreme'],
  ] as const)('uvLevel(%d) = %s (WHO bands on the displayed whole number)', (uvi, level) => {
    expect(uvLevel(uvi)).toBe(level);
  });
});

// Two boundary tables kept from the former WindCompass and DailyDetailScreen tests (one shared function now).
describe('compassPoint', () => {
  it.each([
    [0, 'N'],
    [22, 'N'],
    [23, 'NE'],
    [90, 'E'],
    [230, 'SW'],
    [337, 'NW'],
    [338, 'N'],
    [360, 'N'],
    [-90, 'W'],
  ])('%p° → %s', (degrees, key) => {
    expect(compassPoint(degrees)).toBe(key);
  });

  it.each([
    [0, 'N'],
    [22, 'N'],
    [23, 'NE'],
    [225, 'SW'],
    [337, 'NW'],
    [338, 'N'],
    [360, 'N'],
  ])('%i° → %s', (degrees, point) => {
    expect(compassPoint(degrees)).toBe(point);
  });
});

describe('formatDecimal (G8: decimal separator follows the app language)', () => {
  it('uses "." for en and "," for vi', () => {
    expect(formatDecimal(4.2, 'en')).toBe('4.2');
    expect(formatDecimal(4.2, 'vi')).toBe('4,2');
  });

  it('keeps the value as-is: no padding, 2-decimal values keep both digits', () => {
    expect(formatDecimal(29.9, 'en')).toBe('29.9');
    expect(formatDecimal(0.04, 'vi')).toBe('0,04');
    expect(formatDecimal(5, 'vi')).toBe('5');
  });

  it('never groups thousands, so integer pressure such as 1013 hPa is unchanged in vi', () => {
    expect(formatDecimal(1013, 'en')).toBe('1013');
    expect(formatDecimal(1013, 'vi')).toBe('1013');
  });
});

describe('formatWindSpeed with language', () => {
  it('formats a 1-decimal m/s value with the app language separator', () => {
    const units = { ...DEFAULT_SETTINGS.units, windSpeed: 'm/s' as const };
    const t = ((key: string) => key) as never;
    expect(formatWindSpeed(4.2, units, t, 'en')).toBe('4.2 units:windSpeed.m/s');
    expect(formatWindSpeed(4.2, units, t, 'vi')).toBe('4,2 units:windSpeed.m/s');
  });
});
