import { StrictMode } from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import i18n from '@/i18n';
import { useAppLanguage } from '@/navigation/appLifecycle';
import { DEFAULT_SETTINGS, type LanguageSetting, type UnitSettings } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { themes } from '@/theme/tokens';
import { useUiStore } from '@/ui/uiStore';

import { SettingsScreen } from './SettingsScreen';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn() }) }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US' }] }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.2.3' } } }));

// Mirrors the app root: ThemeProvider reads Appearance from the settings store and
// useAppLanguage applies the stored language to i18n.
function ThemedSettings() {
  useAppLanguage();
  const mode = useSettingsStore((state) => state.theme);
  return (
    <ThemeProvider mode={mode}>
      <SettingsScreen />
    </ThemeProvider>
  );
}

function renderScreen() {
  return render(<ThemedSettings />);
}

// Opens the row's OptionSheet and picks `value`.
async function pickOption(rowTestID: string, value: string) {
  await fireEvent.press(screen.getByTestId(rowTestID));
  await fireEvent.press(screen.getByTestId(`${rowTestID}-sheet-option-${value}`));
}

// Finds text inside one settings row only (values also appear in the sheet and other rows).
function inRow(rowTestID: string, text: string | RegExp) {
  return within(screen.getByTestId(rowTestID)).queryByText(text);
}

beforeEach(async () => {
  useSettingsStore.setState({ ...DEFAULT_SETTINGS, units: { ...DEFAULT_SETTINGS.units } });
  await i18n.changeLanguage('en');
});

afterAll(async () => {
  await i18n.changeLanguage('en');
});

describe('SettingsScreen units (R-23)', () => {
  const cases: [keyof UnitSettings, string, string][] = [
    ['temperature', 'F', '°F'],
    ['timeFormat', '12h', '12-hour'],
    ['dateFormat', 'YYYY-MM-DD', 'YYYY-MM-DD'],
    ['precipitation', 'in', 'in'],
    ['windSpeed', 'beaufort', 'Beaufort'],
    ['pressure', 'inHg', 'inHg'],
    ['visibility', 'mi', 'mi'],
  ];

  it.each(cases)('changing %s to %s updates the store and the row value', async (unitKey, value, label) => {
    await renderScreen();
    const rowTestID = `settings-unit-${unitKey}`;
    await pickOption(rowTestID, value);

    expect(useSettingsStore.getState().units[unitKey]).toBe(value);
    expect(inRow(rowTestID, label)).toBeTruthy();
  });

  it('lets the same row be changed again after the sheet closes', async () => {
    await renderScreen();
    await pickOption('settings-unit-temperature', 'F');
    await pickOption('settings-unit-temperature', 'C');
    expect(useSettingsStore.getState().units.temperature).toBe('C');
  });

  it('lists the choices as the subtitle and previews the time format', async () => {
    await renderScreen();
    expect(inRow('settings-unit-windSpeed', 'km/h · m/s · mph · knots · Beaufort')).toBeTruthy();
    expect(inRow('settings-unit-timeFormat', /^\d{2}:\d{2}$/)).toBeTruthy();

    await pickOption('settings-unit-timeFormat', '12h');
    expect(inRow('settings-unit-timeFormat', /^\d{1,2}:\d{2} (AM|PM)$/)).toBeTruthy();
  });
});

describe('SettingsScreen basics', () => {
  it('auto refresh offers 7 periods and saves the pick (R-31)', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByTestId('settings-auto-refresh'));
    expect(screen.getAllByRole('radio', { name: /Off|minutes|hour|hours|day/ })).toHaveLength(7);

    await fireEvent.press(screen.getByTestId('settings-auto-refresh-sheet-option-3h'));
    expect(useSettingsStore.getState().autoRefresh).toBe('3h');
    expect(inRow('settings-auto-refresh', '3 hours')).toBeTruthy();
  });

  it('switches the whole UI language immediately and shows the device language in the subtitle', async () => {
    await renderScreen();
    expect(screen.getByText('Auto · follows device language (English)')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('settings-language'));
    // "Auto" + 9 endonyms.
    expect(within(screen.getByTestId('settings-language-sheet')).getAllByRole('radio')).toHaveLength(10);
    await fireEvent.press(screen.getByTestId('settings-language-sheet-option-vi'));

    expect(useSettingsStore.getState().language).toBe('vi');
    expect(screen.getByText('Cài đặt')).toBeTruthy();
    expect(screen.getByText('Tự động · theo ngôn ngữ máy (English)')).toBeTruthy();
    expect(inRow('settings-language', 'Tiếng Việt')).toBeTruthy();
  });

  it('applies Appearance to the theme right away (R-28)', async () => {
    // Explicit dark start: the Jest color scheme is light, so 'system' would already render light.
    useSettingsStore.setState({ theme: 'dark' });
    await renderScreen();
    const background = () => StyleSheet.flatten(screen.getByTestId('settings-screen').props.style).backgroundColor;
    expect(background()).toBe(themes.dark.colors.bg.app);

    await fireEvent.press(screen.getByTestId('settings-theme-light'));

    expect(useSettingsStore.getState().theme).toBe('light');
    expect(background()).toBe(themes.light.colors.bg.app);
  });

  it('shows the app version', async () => {
    await renderScreen();
    expect(screen.getByText('Version 1.2.3')).toBeTruthy();
  });
});

describe('SettingsScreen demo scope', () => {
  it.each<LanguageSetting>(['en', 'vi'])('hides notification, billing and legal rows (%s)', async (lang) => {
    useSettingsStore.setState({ language: lang });
    await renderScreen();
    const hiddenKeys = [
      'section.other',
      'notifications.label',
      'notifications.dailySummary',
      'notifications.rainAlert',
      'notifications.severeAlert',
      'other.removeAds',
      'other.yourPlan',
      'other.restore',
      'other.adPrivacy',
      'other.legal',
    ];
    for (const key of hiddenKeys) {
      expect(screen.queryByText(i18n.t(`settings:${key}`))).toBeNull();
    }
  });
});

describe('OptionSheet sheetOpen flag (G6, R-44)', () => {
  beforeEach(() => {
    useUiStore.setState({ sheetOpen: false });
  });

  it('is true while a settings sheet is open under StrictMode and false once it closes', async () => {
    await render(
      <StrictMode>
        <ThemedSettings />
      </StrictMode>,
    );
    expect(useUiStore.getState().sheetOpen).toBe(false);

    await fireEvent.press(screen.getByTestId('settings-auto-refresh'));
    expect(useUiStore.getState().sheetOpen).toBe(true);

    await fireEvent.press(screen.getByTestId('settings-auto-refresh-sheet-option-3h'));
    expect(useUiStore.getState().sheetOpen).toBe(false);
  });

  it('clears the flag when a sheet unmounts while still open', async () => {
    const view = await renderScreen();
    await fireEvent.press(screen.getByTestId('settings-language'));
    expect(useUiStore.getState().sheetOpen).toBe(true);

    await view.unmount();
    expect(useUiStore.getState().sheetOpen).toBe(false);
  });
});
