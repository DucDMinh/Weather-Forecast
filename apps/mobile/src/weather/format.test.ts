import { formatDate, formatTime } from './format';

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
