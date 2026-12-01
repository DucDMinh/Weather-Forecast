// App-level lifecycle hooks used by the root layout (app/_layout.tsx): wait for persisted stores,
// keep i18n on the effective language, and re-check GPS whenever the app comes back to the foreground.
import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { applyLanguageSetting } from '@/i18n';
import { refreshGpsLocation } from '@/locations/gps';
import { useLocationsStore } from '@/locations/store';
import { useSettingsStore } from '@/settings/store';
import { useWeatherStore } from '@/weather/store';

const PERSISTED_STORES = [useSettingsStore, useLocationsStore] as const;

function allStoresHydrated(): boolean {
  return PERSISTED_STORES.every((store) => store.persist.hasHydrated());
}

function subscribeToHydration(onChange: () => void): () => void {
  const unsubscribes = PERSISTED_STORES.map((store) => store.persist.onFinishHydration(onChange));
  return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
}

// The startup gate must not decide on default store values: before AsyncStorage is read, "no
// locations" and "onboarding not done" look true even for a returning user (spec-validator L2 F1).
export function usePersistedStoresHydrated(): boolean {
  return useSyncExternalStore(subscribeToHydration, allStoresHydrated);
}

// Calls `onActive` each time the app returns to the foreground (not on the initial mount).
// Callers pass module-level functions, so the listener is registered once.
function useOnAppActive(onActive: () => void): void {
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') onActive();
    });
    return () => subscription.remove();
  }, [onActive]);
}

function applyStoredLanguage(): void {
  applyLanguageSetting(useSettingsStore.getState().language);
}

function refreshGpsWithoutPrompt(): void {
  void refreshGpsLocation({ askPermission: false });
}

function retryStorageAndRefreshGps(): void {
  void useSettingsStore.retryStorageRead();
  void useWeatherStore.retryStorageRead();
  const locationsRecovery = useLocationsStore.retryStorageRead();
  if (locationsRecovery) {
    void locationsRecovery.then(refreshGpsWithoutPrompt);
  } else {
    refreshGpsWithoutPrompt();
  }
}

// The single place that applies the language setting (R-23): on every change from Settings or
// onboarding, and again on foreground so `auto` follows a device language changed meanwhile.
export function useAppLanguage(): void {
  const language = useSettingsStore((state) => state.language);
  // Layout effect: runs before any screen's passive effect, so a fetch started on mount or on a
  // language change already sends the new apiLang() (a parent useEffect would run after children).
  useLayoutEffect(() => {
    applyLanguageSetting(language);
  }, [language]);
  useOnAppActive(applyStoredLanguage);
}

// Launch + foreground GPS re-check without a permission prompt (R-22): picks up a permission
// granted in Android settings and a moved device. Must run after hydration, otherwise the
// persisted `lastGps` would overwrite the fresh fix when the locations store rehydrates.
export function useGpsRefreshOnForeground(): void {
  useEffect(refreshGpsWithoutPrompt, []);
  useOnAppActive(retryStorageAndRefreshGps);
}
