import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import i18n from '@/i18n';
import { DEFAULT_SETTINGS } from '@/settings/schema';
import { SETTINGS_STORAGE_KEY, useSettingsStore } from '@/settings/store';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { useUiStore } from '@/ui/uiStore';

import { NotificationSettings } from './NotificationSettings';

// Holds the permission answer per test; the lazy require in the component reads it through this mock.
const mockGetPermissions = jest.fn();
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: (...args: unknown[]) => mockGetPermissions(...args),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: 'en-US' }] }));
// Test runs as a dev build: Expo Go hides the permission warning by design (push needs native modules).
jest.mock('expo', () => ({ isRunningInExpoGo: () => false }));

function Group() {
  return (
    <ThemeProvider mode="light">
      <NotificationSettings />
    </ThemeProvider>
  );
}

// Effects that read the permission settle inside act, so no "not wrapped in act" warnings.
async function renderGroup() {
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(<Group />);
  });
  return view;
}

// Flushes the zustand-persist write queued by the last store update.
async function flushPersist() {
  await act(async () => {
    await new Promise<void>((resolve) => setImmediate(resolve));
  });
}

beforeEach(async () => {
  useSettingsStore.setState({
    ...DEFAULT_SETTINGS,
    units: { ...DEFAULT_SETTINGS.units },
    notificationKinds: [...DEFAULT_SETTINGS.notificationKinds],
  });
  useUiStore.setState({ sheetOpen: false });
  mockGetPermissions.mockResolvedValue({ status: 'undetermined', granted: false });
  await i18n.changeLanguage('en');
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('NotificationSettings summary time (R-23, OQ-D7)', () => {
  it('keeps the saved time visible but disabled while the daily summary is off', async () => {
    await renderGroup();
    await fireEvent.press(screen.getByTestId('settings-notifications-summary-off'));

    const timeButton = screen.getByTestId('settings-summary-time');
    expect(timeButton).toBeDisabled();
    expect(screen.getByText('07:00')).toBeTruthy();
  });

  it('keeps the time disabled while the master switch is off, even with the summary on', async () => {
    await renderGroup();

    expect(screen.getByTestId('settings-summary-time')).toBeDisabled();
    expect(useSettingsStore.getState().notificationsEnabled).toBe(false);
  });

  it('opens the time sheet, stores the picked HH:mm and marks the sheet open (R-44)', async () => {
    useSettingsStore.setState({ notificationsEnabled: true });
    await renderGroup();

    await fireEvent.press(screen.getByTestId('settings-summary-time'));
    expect(useUiStore.getState().sheetOpen).toBe(true);

    await fireEvent.press(screen.getByTestId('settings-summary-time-sheet-option-18:30'));
    expect(useSettingsStore.getState().summaryTime).toBe('18:30');
    expect(useUiStore.getState().sheetOpen).toBe(false);
    expect(screen.getByText('18:30')).toBeTruthy();
  });

  it('shows the saved time in 12-hour form when the app uses 12h', async () => {
    useSettingsStore.setState({
      notificationsEnabled: true,
      units: { ...DEFAULT_SETTINGS.units, timeFormat: '12h' },
    });
    await renderGroup();

    expect(screen.getByText(/7:00/)).toBeTruthy();
    expect(screen.queryByText('07:00')).toBeNull();
  });
});

describe('NotificationSettings kinds and persistence', () => {
  // Kind switches sit inside the group that is non-touchable while the master switch is off.
  it('turns a single alert kind off and keeps the others', async () => {
    useSettingsStore.setState({ notificationsEnabled: true });
    await renderGroup();
    await fireEvent.press(screen.getByTestId('settings-notifications-rain-off'));

    expect(useSettingsStore.getState().notificationKinds).toEqual(['summary', 'severe']);
  });

  it('persists the new fields to AsyncStorage', async () => {
    await renderGroup();
    await fireEvent.press(screen.getByTestId('settings-notifications-enabled-on'));
    await act(async () => {
      useSettingsStore.getState().setSummaryTime('06:30');
    });
    await flushPersist();

    const stored = JSON.parse((await AsyncStorage.getItem(SETTINGS_STORAGE_KEY)) ?? '{}');
    expect(stored.state).toMatchObject({
      notificationsEnabled: true,
      notificationKinds: ['summary', 'rain', 'severe'],
      summaryTime: '06:30',
    });
  });
});

describe('NotificationSettings system permission warning', () => {
  it('hides the warning when the OS has not asked yet', async () => {
    await renderGroup();
    expect(screen.queryByTestId('settings-notifications-permission')).toBeNull();
  });

  it('shows the warning when the OS denied permission and opens system settings', async () => {
    mockGetPermissions.mockResolvedValue({ status: 'denied', granted: false });
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await renderGroup();

    expect(screen.getByTestId('settings-notifications-permission')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('settings-notifications-open-system'));
    expect(openSettings).toHaveBeenCalledTimes(1);
  });
});
