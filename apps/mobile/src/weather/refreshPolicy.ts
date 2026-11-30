// Auto-refresh policy (R-31). Pure so the AppState hook (layer-4) and the weather
// store share one rule; there is no background task — this is only checked while
// the app is open or returns to the foreground.
import type { AutoRefresh } from '@/settings/schema';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

// Typed over every non-'off' option so adding a setting value fails typecheck here.
export const AUTO_REFRESH_INTERVAL_MS: Record<Exclude<AutoRefresh, 'off'>, number> = {
  '30m': 30 * MINUTE_MS,
  '1h': HOUR_MS,
  '3h': 3 * HOUR_MS,
  '6h': 6 * HOUR_MS,
  '12h': 12 * HOUR_MS,
  '1d': 24 * HOUR_MS,
};

// `fetchedAtMs` = when the data was fetched from the provider, i.e. the server `fetched_at` in ms
// (decision #17), so stale copies count their real age (null = never loaded).
// Boundary: data exactly one interval old is due (`age >= interval`).
export function shouldRefresh(fetchedAtMs: number | null, interval: AutoRefresh, nowMs: number): boolean {
  if (interval === 'off') {
    return false;
  }
  if (fetchedAtMs === null) {
    return true;
  }
  return nowMs - fetchedAtMs >= AUTO_REFRESH_INTERVAL_MS[interval];
}
