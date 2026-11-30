// Auto-refresh of the location being viewed (R-31, design-spec S2b): on mount, when the app comes
// back to the foreground, every minute while it stays open, and when the applied language changes
// (R-23: reload with the new `lang`). Each check is a non-forced load(): the weather store alone
// decides via shouldRefresh (data older than the cycle, "off" = never) or a language mismatch,
// so a check is cheap and there is one rule for every caller. Nothing runs in the background.
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import { useWeatherStore, type WeatherLocation } from '@/weather/store';

// How often an open app re-checks; small next to the shortest cycle (30 min).
export const OPEN_APP_CHECK_MS = 60_000;

export function useAutoRefresh(location: WeatherLocation | null): void {
  const load = useWeatherStore((state) => state.load);
  // Applied language, not the setting: `auto` stays `auto` when the device language changes.
  const appliedLanguage = useTranslation().i18n.language;
  const lat = location?.lat;
  const lon = location?.lon;

  useEffect(() => {
    if (lat === undefined || lon === undefined) return;
    const refresh = () => void load({ lat, lon });
    refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refresh();
    }, OPEN_APP_CHECK_MS);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
    // appliedLanguage is not read inside: listing it re-runs the effect so a language change reloads.
  }, [lat, lon, appliedLanguage, load]);
}
