// Persisted user settings (R-23). Field types and defaults come from schema.ts so
// screens, onboarding and formatters all agree on the same option lists.
import { createSafelyPersistedStore } from '@/storage/safeJsonStorage';

import {
  DEFAULT_SETTINGS,
  type AutoRefresh,
  type LanguageSetting,
  type NotificationKind,
  type Settings,
  type ThemeMode,
  type UnitSettings,
} from './schema';

export const SETTINGS_STORAGE_KEY = 'weather-settings';

export type PersistedSettings = Settings & {
  onboardingDone: boolean;
  // Decision 63: the OS notification dialog was opened once (startup step 4 or the Settings switch). Never reset.
  notificationPromptAsked: boolean;
};

type SettingsActions = {
  setLanguage: (language: LanguageSetting) => void;
  setTheme: (theme: ThemeMode) => void;
  setAutoRefresh: (autoRefresh: AutoRefresh) => void;
  setUnit: <K extends keyof UnitSettings>(key: K, value: UnitSettings[K]) => void;
  setNotificationsEnabled: (notificationsEnabled: boolean) => void;
  setNotificationKind: (kind: NotificationKind, enabled: boolean) => void;
  setSummaryTime: (summaryTime: string) => void;
  setOnboardingDone: (onboardingDone: boolean) => void;
  setNotificationPromptAsked: (asked: boolean) => void;
};

export type SettingsState = PersistedSettings & SettingsActions;

export const DEFAULT_PERSISTED_SETTINGS: PersistedSettings = {
  ...DEFAULT_SETTINGS,
  onboardingDone: false,
  notificationPromptAsked: false,
};

export const useSettingsStore = createSafelyPersistedStore<SettingsState>()(
  (set) => ({
    ...DEFAULT_PERSISTED_SETTINGS,
    setLanguage: (language) => set({ language }),
    setTheme: (theme) => set({ theme }),
    setAutoRefresh: (autoRefresh) => set({ autoRefresh }),
    setUnit: (key, value) => set((state) => ({ units: { ...state.units, [key]: value } })),
    setNotificationsEnabled: (notificationsEnabled) => set({ notificationsEnabled }),
    // Re-appending on enable keeps the stored list free of duplicates.
    setNotificationKind: (kind, enabled) =>
      set((state) => {
        const others = state.notificationKinds.filter((item) => item !== kind);
        return { notificationKinds: enabled ? [...others, kind] : others };
      }),
    setSummaryTime: (summaryTime) => set({ summaryTime }),
    setOnboardingDone: (onboardingDone) => set({ onboardingDone }),
    setNotificationPromptAsked: (notificationPromptAsked) => set({ notificationPromptAsked }),
  }),
  {
    name: SETTINGS_STORAGE_KEY,
    // Only data is persisted; actions are recreated on every launch.
    partialize: (state): PersistedSettings => ({
      language: state.language,
      theme: state.theme,
      autoRefresh: state.autoRefresh,
      units: state.units,
      notificationsEnabled: state.notificationsEnabled,
      notificationKinds: state.notificationKinds,
      summaryTime: state.summaryTime,
      onboardingDone: state.onboardingDone,
      notificationPromptAsked: state.notificationPromptAsked,
    }),
    // Deep-merge `units` so a unit added in a later release keeps its default
    // instead of being dropped by zustand's shallow merge of the stored object.
    merge: (persisted, current) => {
      const stored = (persisted ?? {}) as Partial<PersistedSettings>;
      return { ...current, ...stored, units: { ...current.units, ...stored.units } };
    },
  },
);
