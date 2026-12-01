// R-30 cache housekeeping for the weather store: pure helpers, the store decides when to run them.
import type { CachedWeather, WeatherEntry } from './store';

// Entries of saved/GPS locations are always kept, even past the cap.
export const MAX_CACHED_LOCATIONS = 20;

// Returns the entries still in use, or null when nothing is orphaned (no write needed).
export function withoutOrphans(
  entries: Record<string, WeatherEntry>,
  inUse: Set<string>,
): Record<string, WeatherEntry> | null {
  if (Object.keys(entries).every((key) => inUse.has(key))) {
    return null;
  }
  const kept: Record<string, WeatherEntry> = {};
  for (const [key, entry] of Object.entries(entries)) {
    if (inUse.has(key)) {
      kept[key] = entry;
    }
  }
  return kept;
}

// Keeps every in-use entry, then the newest others (server `fetched_at`) while under the cap —
// e.g. caches of earlier GPS fixes piling up during one session.
export function capCache(cache: Record<string, CachedWeather>, inUse: Set<string>): Record<string, CachedWeather> {
  const kept: Record<string, CachedWeather> = {};
  const others: string[] = [];
  for (const key of Object.keys(cache)) {
    if (inUse.has(key)) {
      kept[key] = cache[key];
    } else {
      others.push(key);
    }
  }
  others.sort((a, b) => cache[b].data.fetched_at - cache[a].data.fetched_at);
  const room = Math.max(0, MAX_CACHED_LOCATIONS - Object.keys(kept).length);
  for (const key of others.slice(0, room)) {
    kept[key] = cache[key];
  }
  return kept;
}
