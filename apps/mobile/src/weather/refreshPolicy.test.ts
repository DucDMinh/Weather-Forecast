import { AUTO_REFRESH_INTERVAL_MS, shouldRefresh } from './refreshPolicy';

const NOW_MS = Date.UTC(2026, 10, 29, 12, 0);
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

describe('shouldRefresh', () => {
  it('never refreshes when auto-refresh is off, even without data or after a long time', () => {
    expect(shouldRefresh(null, 'off', NOW_MS)).toBe(false);
    expect(shouldRefresh(NOW_MS - 365 * 24 * HOUR_MS, 'off', NOW_MS)).toBe(false);
  });

  it.each([
    ['30m', 30 * MINUTE_MS],
    ['1h', HOUR_MS],
    ['3h', 3 * HOUR_MS],
    ['6h', 6 * HOUR_MS],
    ['12h', 12 * HOUR_MS],
    ['1d', 24 * HOUR_MS],
  ] as const)('%s: refreshes once data is at least %i ms old', (interval, thresholdMs) => {
    expect(AUTO_REFRESH_INTERVAL_MS[interval]).toBe(thresholdMs);
    expect(shouldRefresh(NOW_MS - (thresholdMs - 1), interval, NOW_MS)).toBe(false);
    expect(shouldRefresh(NOW_MS - thresholdMs, interval, NOW_MS)).toBe(true);
    expect(shouldRefresh(NOW_MS - (thresholdMs + 1), interval, NOW_MS)).toBe(true);
  });

  it('refreshes when there is no previous load and auto-refresh is on', () => {
    expect(shouldRefresh(null, '1h', NOW_MS)).toBe(true);
  });

  it('does not refresh data fetched just now', () => {
    expect(shouldRefresh(NOW_MS, '30m', NOW_MS)).toBe(false);
  });
});
