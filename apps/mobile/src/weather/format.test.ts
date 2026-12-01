import i18n from '@/i18n';
import { DEFAULT_SETTINGS } from '@/settings/schema';

import {
  compassPoint,
  formatDate,
  formatDecimal,
  formatHourStripParts,
  formatTime,
  formatWindSpeed,
  uvLevel,
} from './format';

// 2026-03-05 23:30:00 UTC
const UTC_LATE_EVENING = Date.UTC(2026, 2, 5, 23, 30) / 1000;
const HANOI_OFFSET = 7 * 3600; // +07:00 → 2026-03-06 06:30
const NEW_YORK_OFFSET = -5 * 3600; // -05:00 → 2026-03-05 18:30
const KOLKATA_OFFSET = 5.5 * 3600; // +05:30 → 2026-03-06 05:00

describe('formatTime', () => {
  const vi = i18n.getFixedT('vi');
  const en = i18n.getFixedT('en');
  const ja = i18n.getFixedT('ja');
  const zh = i18n.getFixedT('zh');

  it('formats 24h with zero-padded hours, ignoring the language', () => {
    expect(formatTime(UTC_LATE_EVENING, HANOI_OFFSET, '24h', vi)).toBe('06:30');
    expect(formatTime(UTC_LATE_EVENING, NEW_YORK_OFFSET, '24h', en)).toBe('18:30');
    expect(formatTime(UTC_LATE_EVENING, KOLKATA_OFFSET, '24h', en)).toBe('05:00');
  });

  it('12h puts the period by the app language: vi "6:30 CH", en "6:30 PM", ja "午後6:30"', () => {
    expect(formatTime(UTC_LATE_EVENING, NEW_YORK_OFFSET, '12h', vi)).toBe('6:30 CH');
    expect(formatTime(UTC_LATE_EVENING, NEW_YORK_OFFSET, '12h', en)).toBe('6:30 PM');
    expect(formatTime(UTC_LATE_EVENING, NEW_YORK_OFFSET, '12h', ja)).toBe('午後6:30');
  });

  it('12h zh puts the period before the time: "下午6:30"', () => {
    expect(formatTime(UTC_LATE_EVENING, NEW_YORK_OFFSET, '12h', zh)).toBe('下午6:30');
  });

  it('12h morning period: vi "6:30 SA", en "6:30 AM", ja "午前6:30"', () => {
    expect(formatTime(UTC_LATE_EVENING, HANOI_OFFSET, '12h', vi)).toBe('6:30 SA');
    expect(formatTime(UTC_LATE_EVENING, HANOI_OFFSET, '12h', en)).toBe('6:30 AM');
    expect(formatTime(UTC_LATE_EVENING, HANOI_OFFSET, '12h', ja)).toBe('午前6:30');
  });

  it('shows midnight as 12:xx AM and noon as 12:00 PM, never 0', () => {
    const midnightUtc = Date.UTC(2026, 0, 1, 0, 5) / 1000;
    const noonUtc = Date.UTC(2026, 0, 1, 12, 0) / 1000;
    expect(formatTime(midnightUtc, 0, '12h', en)).toBe('12:05 AM');
    expect(formatTime(midnightUtc, 0, '12h', vi)).toBe('12:05 SA');
    expect(formatTime(midnightUtc, 0, '24h', en)).toBe('00:05');
    expect(formatTime(noonUtc, 0, '12h', en)).toBe('12:00 PM');
    expect(formatTime(noonUtc, 0, '12h', vi)).toBe('12:00 CH');
    expect(formatTime(noonUtc, 0, '12h', ja)).toBe('午後12:00');
  });

  it('keeps the minutes of a +05:30 offset (00:15 and 12:00 boundaries)', () => {
    const lateUtc = Date.UTC(2026, 2, 5, 18, 45) / 1000; // +05:30 → 00:15 next day
    const noonLocalUtc = Date.UTC(2026, 2, 5, 6, 30) / 1000; // +05:30 → 12:00 noon
    expect(formatTime(lateUtc, KOLKATA_OFFSET, '12h', en)).toBe('12:15 AM');
    expect(formatTime(lateUtc, KOLKATA_OFFSET, '12h', vi)).toBe('12:15 SA');
    expect(formatTime(noonLocalUtc, KOLKATA_OFFSET, '12h', en)).toBe('12:00 PM');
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

// Home hour strip (decision 50): hour and period sit on separate lines, so no part shares a line.
describe('formatHourStripParts (Home hour strip)', () => {
  const vi = i18n.getFixedT('vi');
  const en = i18n.getFixedT('en');
  const ja = i18n.getFixedT('ja');
  const zh = i18n.getFixedT('zh');
  const WHOLE_HOUR_NEW_YORK = Date.UTC(2026, 2, 5, 23, 0) / 1000; // 18:00 at -05:00
  const WHOLE_HOUR_HANOI = Date.UTC(2026, 2, 5, 23, 0) / 1000; // 06:00 next day at +07:00

  it('24h has no period line and keeps ":00"', () => {
    expect(formatHourStripParts(WHOLE_HOUR_NEW_YORK, NEW_YORK_OFFSET, '24h', en)).toEqual({ hour: '18:00' });
    expect(formatHourStripParts(UTC_LATE_EVENING, HANOI_OFFSET, '24h', vi)).toEqual({ hour: '06:30' });
  });

  it('12h whole hour: hour "6", period "CH" (vi) / "PM" (en)', () => {
    expect(formatHourStripParts(WHOLE_HOUR_NEW_YORK, NEW_YORK_OFFSET, '12h', vi)).toEqual({ hour: '6', period: 'CH' });
    expect(formatHourStripParts(WHOLE_HOUR_NEW_YORK, NEW_YORK_OFFSET, '12h', en)).toEqual({ hour: '6', period: 'PM' });
  });

  it('12h ja and zh keep 時/时 on the hour line, period on its own line', () => {
    expect(formatHourStripParts(WHOLE_HOUR_NEW_YORK, NEW_YORK_OFFSET, '12h', ja)).toEqual({ hour: '6時', period: '午後' });
    expect(formatHourStripParts(WHOLE_HOUR_NEW_YORK, NEW_YORK_OFFSET, '12h', zh)).toEqual({ hour: '6时', period: '下午' });
  });

  it('12h morning whole hour: vi "6"/"SA", en "6"/"AM"', () => {
    expect(formatHourStripParts(WHOLE_HOUR_HANOI, HANOI_OFFSET, '12h', vi)).toEqual({ hour: '6', period: 'SA' });
    expect(formatHourStripParts(WHOLE_HOUR_HANOI, HANOI_OFFSET, '12h', en)).toEqual({ hour: '6', period: 'AM' });
  });

  it('12h midnight and noon read 12, not 0', () => {
    expect(formatHourStripParts(Date.UTC(2026, 2, 5, 0, 0) / 1000, 0, '12h', en)).toEqual({ hour: '12', period: 'AM' });
    expect(formatHourStripParts(Date.UTC(2026, 2, 5, 0, 0) / 1000, 0, '12h', vi)).toEqual({ hour: '12', period: 'SA' });
    expect(formatHourStripParts(Date.UTC(2026, 2, 5, 12, 0) / 1000, 0, '12h', en)).toEqual({ hour: '12', period: 'PM' });
    expect(formatHourStripParts(Date.UTC(2026, 2, 5, 12, 0) / 1000, 0, '12h', vi)).toEqual({ hour: '12', period: 'CH' });
  });

  it('keeps the minutes for a +05:30 offset: "1:30" over "PM" / "CH" / "午後"', () => {
    const kolkata1330 = Date.UTC(2026, 2, 5, 8, 0) / 1000; // 13:30 at +05:30
    expect(formatHourStripParts(kolkata1330, KOLKATA_OFFSET, '12h', en)).toEqual({ hour: '1:30', period: 'PM' });
    expect(formatHourStripParts(kolkata1330, KOLKATA_OFFSET, '12h', vi)).toEqual({ hour: '1:30', period: 'CH' });
    expect(formatHourStripParts(kolkata1330, KOLKATA_OFFSET, '12h', ja)).toEqual({ hour: '1:30', period: '午後' });
  });

  it('a minute-level 12h hour joins back to the full formatTime face', () => {
    expect(formatHourStripParts(UTC_LATE_EVENING, NEW_YORK_OFFSET, '12h', vi)).toEqual({ hour: '6:30', period: 'CH' });
    expect(formatTime(UTC_LATE_EVENING, NEW_YORK_OFFSET, '12h', vi)).toBe('6:30 CH');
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
