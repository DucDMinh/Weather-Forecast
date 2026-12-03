import AsyncStorage from '@react-native-async-storage/async-storage';

import { DEFAULT_SETTINGS } from './schema';
import { DEFAULT_PERSISTED_SETTINGS, SETTINGS_STORAGE_KEY, useSettingsStore } from './store';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

async function readStoredState(): Promise<Record<string, unknown>> {
  const raw = await AsyncStorage.getItem(SETTINGS_STORAGE_KEY);
  return JSON.parse(raw ?? '{}').state;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  useSettingsStore.setState(useSettingsStore.getInitialState(), true);
});

describe('settings store', () => {
  it('starts from DEFAULT_SETTINGS with onboarding not done', () => {
    const state = useSettingsStore.getState();
    expect(state.language).toBe(DEFAULT_SETTINGS.language);
    expect(state.theme).toBe(DEFAULT_SETTINGS.theme);
    expect(state.autoRefresh).toBe(DEFAULT_SETTINGS.autoRefresh);
    expect(state.units).toEqual(DEFAULT_SETTINGS.units);
    expect(state.onboardingDone).toBe(false);
    expect(state.notificationPromptAsked).toBe(false);
  });

  it('keeps notificationPromptAsked=false for a stored blob written before the flag existed', async () => {
    const { notificationPromptAsked: _ignored, ...legacyState } = DEFAULT_PERSISTED_SETTINGS;
    await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ state: legacyState, version: 0 }));
    await useSettingsStore.persist.rehydrate();

    expect(useSettingsStore.getState().notificationPromptAsked).toBe(false);
  });

  it('sets every top-level field', () => {
    const store = useSettingsStore.getState();
    store.setLanguage('vi');
    store.setTheme('dark');
    store.setAutoRefresh('30m');
    store.setOnboardingDone(true);

    const state = useSettingsStore.getState();
    expect(state.language).toBe('vi');
    expect(state.theme).toBe('dark');
    expect(state.autoRefresh).toBe('30m');
    expect(state.onboardingDone).toBe(true);
  });

  it('sets every unit field without touching the others', () => {
    const { setUnit } = useSettingsStore.getState();
    setUnit('temperature', 'F');
    expect(useSettingsStore.getState().units).toEqual({ ...DEFAULT_SETTINGS.units, temperature: 'F' });

    setUnit('timeFormat', '12h');
    setUnit('dateFormat', 'YYYY-MM-DD');
    setUnit('precipitation', 'in');
    setUnit('windSpeed', 'beaufort');
    setUnit('pressure', 'inHg');
    setUnit('visibility', 'mi');
    expect(useSettingsStore.getState().units).toEqual({
      temperature: 'F',
      timeFormat: '12h',
      dateFormat: 'YYYY-MM-DD',
      precipitation: 'in',
      windSpeed: 'beaufort',
      pressure: 'inHg',
      visibility: 'mi',
    });
  });

  it('persists data fields (not actions) to AsyncStorage', async () => {
    const store = useSettingsStore.getState();
    store.setTheme('light');
    store.setUnit('windSpeed', 'knots');
    store.setOnboardingDone(true);

    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(await readStoredState()).toEqual({
      ...DEFAULT_PERSISTED_SETTINGS,
      theme: 'light',
      units: { ...DEFAULT_SETTINGS.units, windSpeed: 'knots' },
      onboardingDone: true,
    });
  });

  it('rehydrates a stored state', async () => {
    const stored = {
      language: 'ja',
      theme: 'dark',
      autoRefresh: 'off',
      units: { ...DEFAULT_SETTINGS.units, temperature: 'F', pressure: 'mmHg' },
      onboardingDone: true,
    };
    await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ state: stored, version: 0 }));

    await useSettingsStore.persist.rehydrate();

    const state = useSettingsStore.getState();
    expect(state.language).toBe('ja');
    expect(state.theme).toBe('dark');
    expect(state.autoRefresh).toBe('off');
    expect(state.units).toEqual(stored.units);
    expect(state.onboardingDone).toBe(true);
    expect(typeof state.setUnit).toBe('function');
  });

  it('keeps defaults for unit fields missing from an older stored state', async () => {
    const stored = { ...DEFAULT_PERSISTED_SETTINGS, units: { temperature: 'F' } };
    await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ state: stored, version: 0 }));

    await useSettingsStore.persist.rehydrate();

    expect(useSettingsStore.getState().units).toEqual({ ...DEFAULT_SETTINGS.units, temperature: 'F' });
  });

  it('keeps the disk value over a session change made while the read was failing', async () => {
    const stored = { ...DEFAULT_PERSISTED_SETTINGS, units: { temperature: 'F' }, theme: 'dark' };
    const disk = JSON.stringify({ state: stored, version: 0 });
    await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, disk);
    // AsyncStorage.getItem is already a jest.fn: mockRestore() would blank it for later tests, so the
    // Once-rejection is left to be consumed by the first read instead.
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('disk I/O error'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      await useSettingsStore.persist.rehydrate();
      expect(useSettingsStore.persist.hasHydrated()).toBe(true);
      useSettingsStore.getState().setTheme('light');
      useSettingsStore.persist.clearStorage();
      expect(await AsyncStorage.getItem(SETTINGS_STORAGE_KEY)).toBe(disk);

      await useSettingsStore.persist.rehydrate();
      expect(useSettingsStore.getState()).toMatchObject({
        theme: 'dark',
        units: { ...DEFAULT_SETTINGS.units, temperature: 'F' },
      });
      useSettingsStore.getState().setLanguage('ja');
      expect(await readStoredState()).toMatchObject({ theme: 'dark', language: 'ja' });
    } finally {
      warn.mockRestore();
    }
  });

  it('keeps a copy of unparseable JSON and lets the next write replace it', async () => {
    const corrupt = '{"state": {corrupt';
    await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, corrupt);
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      await useSettingsStore.persist.rehydrate();
      expect(useSettingsStore.persist.hasHydrated()).toBe(true);
      expect(useSettingsStore.getState().onboardingDone).toBe(false);
      await new Promise<void>((resolve) => setImmediate(resolve));

      const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(`${SETTINGS_STORAGE_KEY}:corrupt:`));
      expect(keys).toHaveLength(1);
      expect(await AsyncStorage.getItem(keys[0])).toBe(corrupt);
      expect(await readStoredState()).toEqual(DEFAULT_PERSISTED_SETTINGS);

      useSettingsStore.getState().setLanguage('ja');
      expect(await readStoredState()).toMatchObject({ language: 'ja' });
      useSettingsStore.persist.clearStorage();
      expect(await AsyncStorage.getItem(SETTINGS_STORAGE_KEY)).toBeNull();
    } finally {
      warn.mockRestore();
    }
  });
});
