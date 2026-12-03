import type { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, Linking, type AppStateStatus } from 'react-native';

import i18n from '@/i18n';
import { DEFAULT_SETTINGS } from '@/settings/schema';
import { SETTINGS_STORAGE_KEY, useSettingsStore } from '@/settings/store';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { useUiStore } from '@/ui/uiStore';

import { NotificationSettings } from './NotificationSettings';

// Captures the latest props passed to the Android time picker so tests can drive set/dismiss events.
type MockPickerProps = {
  mode?: string;
  value: Date;
  is24Hour?: boolean;
  onChange?: (event: DateTimePickerEvent, date?: Date) => void;
  onError?: (error: Error) => void;
  testID?: string;
};
let lastPickerProps: MockPickerProps | null = null;
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: (props: MockPickerProps) => {
    lastPickerProps = props;
    return null;
  },
}));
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
// The Settings switch asks the OS through requestPushPermission and re-syncs on grant; both are faked here.
jest.mock('@/push/push', () => ({ requestPushPermission: jest.fn(async () => 'unavailable') }));
jest.mock('@/push/usePushSync', () => ({ requestPushSync: jest.fn() }));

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
  lastPickerProps = null;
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

  it('opens the Android time picker, saves arbitrary minutes, updates the button, and tracks sheetOpen (R-44)', async () => {
    useSettingsStore.setState({ notificationsEnabled: true, summaryTime: '07:00' });
    await renderGroup();

    await fireEvent.press(screen.getByTestId('settings-summary-time'));
    expect(lastPickerProps).not.toBeNull();
    expect(lastPickerProps?.mode).toBe('time');
    expect(lastPickerProps?.is24Hour).toBe(true);
    expect(lastPickerProps?.value.getHours()).toBe(7);
    expect(lastPickerProps?.value.getMinutes()).toBe(0);
    expect(useUiStore.getState().sheetOpen).toBe(true);

    const picked = new Date(2026, 11, 3, 17, 12, 0, 0);
    await act(async () => {
      lastPickerProps?.onChange?.(
        { type: 'set', nativeEvent: { timestamp: picked.getTime(), utcOffset: 0 } },
        picked,
      );
    });

    expect(useSettingsStore.getState().summaryTime).toBe('17:12');
    expect(useUiStore.getState().sheetOpen).toBe(false);
    expect(screen.getByText('17:12')).toBeTruthy();
  });

  it('keeps the previous summary time and clears sheetOpen when the picker is dismissed', async () => {
    useSettingsStore.setState({ notificationsEnabled: true, summaryTime: '07:15' });
    await renderGroup();

    await fireEvent.press(screen.getByTestId('settings-summary-time'));
    expect(useUiStore.getState().sheetOpen).toBe(true);

    const cancelled = new Date(2026, 11, 3, 21, 45, 0, 0);
    await act(async () => {
      lastPickerProps?.onChange?.(
        { type: 'dismissed', nativeEvent: { timestamp: cancelled.getTime(), utcOffset: 0 } },
        cancelled,
      );
    });

    expect(useSettingsStore.getState().summaryTime).toBe('07:15');
    expect(useUiStore.getState().sheetOpen).toBe(false);
    expect(screen.getByText('07:15')).toBeTruthy();
  });

  it('shows the saved time and configures the picker in 12-hour form when the app uses 12h', async () => {
    useSettingsStore.setState({
      notificationsEnabled: true,
      units: { ...DEFAULT_SETTINGS.units, timeFormat: '12h' },
    });
    await renderGroup();

    expect(screen.getByText(/7:00/)).toBeTruthy();
    expect(screen.queryByText('07:00')).toBeNull();

    await fireEvent.press(screen.getByTestId('settings-summary-time'));
    expect(lastPickerProps?.is24Hour).toBe(false);
  });

  it('clears sheetOpen if the picker errors or the component unmounts while open (R-44)', async () => {
    useSettingsStore.setState({ notificationsEnabled: true });
    const view = await renderGroup();

    await fireEvent.press(screen.getByTestId('settings-summary-time'));
    expect(useUiStore.getState().sheetOpen).toBe(true);

    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await act(async () => {
      lastPickerProps?.onError?.(new Error('no activity'));
    });
    expect(useUiStore.getState().sheetOpen).toBe(false);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    warnSpy.mockRestore();

    await fireEvent.press(screen.getByTestId('settings-summary-time'));
    expect(useUiStore.getState().sheetOpen).toBe(true);
    await view.unmount();
    expect(useUiStore.getState().sheetOpen).toBe(false);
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

  it('re-reads the OS permission when the app returns to the foreground (L13-f)', async () => {
    const handlers: ((state: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((type, handler) => {
      if (type === 'change') handlers.push(handler as (state: AppStateStatus) => void);
      return { remove: jest.fn() };
    });
    await renderGroup();
    expect(screen.queryByTestId('settings-notifications-permission')).toBeNull();

    // The user denies notifications in the system settings screen, then comes back.
    mockGetPermissions.mockResolvedValue({ status: 'denied', granted: false });
    await act(async () => {
      handlers.forEach((handler) => handler('active'));
    });
    expect(screen.getByTestId('settings-notifications-permission')).toBeTruthy();

    // ...and grants it again: the warning goes away on the next return.
    mockGetPermissions.mockResolvedValue({ status: 'granted', granted: true });
    await act(async () => {
      handlers.forEach((handler) => handler('active'));
    });
    expect(screen.queryByTestId('settings-notifications-permission')).toBeNull();
  });
});

describe('NotificationSettings switch asks the OS (Decision 63)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.requireMock('@/push/push').requestPushPermission.mockResolvedValue('unavailable');
  });

  it('turning the switch on asks once, sets the flag, and re-syncs after a grant', async () => {
    const { requestPushPermission } = jest.requireMock('@/push/push');
    const { requestPushSync } = jest.requireMock('@/push/usePushSync');
    requestPushPermission.mockImplementationOnce(async (markAsked: () => void) => {
      markAsked();
      return 'granted';
    });
    await renderGroup();
    await fireEvent.press(screen.getByTestId('settings-notifications-enabled-on'));
    await flushPersist();

    expect(requestPushPermission).toHaveBeenCalledTimes(1);
    expect(useSettingsStore.getState().notificationsEnabled).toBe(true);
    expect(useSettingsStore.getState().notificationPromptAsked).toBe(true);
    expect(requestPushSync).toHaveBeenCalledTimes(1);
  });

  it('turning the switch on with the OS permission already granted re-syncs without any dialog', async () => {
    const { requestPushPermission } = jest.requireMock('@/push/push');
    const { requestPushSync } = jest.requireMock('@/push/usePushSync');
    requestPushPermission.mockResolvedValueOnce('already-granted');
    await renderGroup();
    await fireEvent.press(screen.getByTestId('settings-notifications-enabled-on'));
    await flushPersist();

    expect(useSettingsStore.getState().notificationsEnabled).toBe(true);
    expect(requestPushSync).toHaveBeenCalledTimes(1);
  });

  it('a refusal keeps the switch on without a re-sync', async () => {
    const { requestPushPermission } = jest.requireMock('@/push/push');
    const { requestPushSync } = jest.requireMock('@/push/usePushSync');
    requestPushPermission.mockResolvedValueOnce('denied');
    await renderGroup();
    await fireEvent.press(screen.getByTestId('settings-notifications-enabled-on'));
    await flushPersist();

    expect(useSettingsStore.getState().notificationsEnabled).toBe(true);
    expect(requestPushSync).not.toHaveBeenCalled();
  });

  it('turning the switch off never asks the OS', async () => {
    useSettingsStore.setState({ notificationsEnabled: true });
    const { requestPushPermission } = jest.requireMock('@/push/push');
    await renderGroup();
    await fireEvent.press(screen.getByTestId('settings-notifications-enabled-off'));

    expect(useSettingsStore.getState().notificationsEnabled).toBe(false);
    expect(requestPushPermission).not.toHaveBeenCalled();
  });
});
