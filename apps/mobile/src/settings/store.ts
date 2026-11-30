// Persisted user settings (R-23). Field types and defaults come from schema.ts so
// screens, onboarding and formatters all agree on the same option lists.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import {
  DEFAULT_SETTINGS,
  type AutoRefresh,
  type LanguageSetting,
  type Settings,
  type ThemeMode,
  type UnitSettings,
} from './schema';

export const SETTINGS_STORAGE_KEY = 'weather-settings';

export type PersistedSettings = Settings & {
  onboardingDone: boolean;
};

type SettingsActions = {
  setLanguage: (language: LanguageSetting) => void;
  setTheme: (theme: ThemeMode) => void;
  setAutoRefresh: (autoRefresh: AutoRefresh) => void;
  setUnit: <K extends keyof UnitSettings>(key: K, value: UnitSettings[K]) => void;
  setOnboardingDone: (onboardingDone: boolean) => void;
};

export type SettingsState = PersistedSettings & SettingsActions;

export const DEFAULT_PERSISTED_SETTINGS: PersistedSettings = {
  ...DEFAULT_SETTINGS,
  onboardingDone: false,
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_PERSISTED_SETTINGS,
      setLanguage: (language) => set({ language }),
      setTheme: (theme) => set({ theme }),
      setAutoRefresh: (autoRefresh) => set({ autoRefresh }),
      setUnit: (key, value) => set((state) => ({ units: { ...state.units, [key]: value } })),
      setOnboardingDone: (onboardingDone) => set({ onboardingDone }),
    }),
    {
      name: SETTINGS_STORAGE_KEY,
      storage: createJSONStorage(() => AsyncStorage),
      // Only data is persisted; actions are recreated on every launch.
      partialize: (state): PersistedSettings => ({
        language: state.language,
        theme: state.theme,
        autoRefresh: state.autoRefresh,
        units: state.units,
        onboardingDone: state.onboardingDone,
      }),
      // Deep-merge `units` so a unit added in a later release keeps its default
      // instead of being dropped by zustand's shallow merge of the stored object.
      merge: (persisted, current) => {
        const stored = (persisted ?? {}) as Partial<PersistedSettings>;
        return { ...current, ...stored, units: { ...current.units, ...stored.units } };
      },
    },
  ),
);
