// Formats backend timestamps (unix seconds, UTC) in the *location's* time zone
// (R-21: header, hourly, sunrise/sunset). The device time zone must never leak in,
// so we shift by `timezone_offset` and read the result with UTC getters only.
import type { DateFormat, TimeFormat } from '../settings/schema';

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
