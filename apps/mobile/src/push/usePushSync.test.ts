import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { applyLanguageSetting } from '@/i18n';
import { type SavedLocation, useLocationsStore } from '@/locations/store';
import { DEFAULT_PERSISTED_SETTINGS, useSettingsStore } from '@/settings/store';

import { disablePush, type EnablePushResult, enablePushIfGranted, requestPushPermission } from './push';
import {
  markPushPermissionStepDone,
  PUSH_SYNC_DEBOUNCE_MS,
  requestPushSync,
  resetPushSyncForTests,
  usePushSync,
} from './usePushSync';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
let mockDeviceLocale = 'en-US';
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageTag: mockDeviceLocale }] }));
// Only the native-facing functions are faked; roundCoordinate stays real so the signature rule is tested as shipped.
jest.mock('./push', () => ({
  ...jest.requireActual('./push'),
  enablePushIfGranted: jest.fn(),
  disablePush: jest.fn(),
  requestPushPermission: jest.fn(),
}));

const HANOI: SavedLocation = { id: '21.03,105.85', name: 'Hanoi', country: 'VN', lat: 21.03, lon: 105.85 };
const SAIGON: SavedLocation = { id: '10.78,106.70', name: 'Saigon', country: 'VN', lat: 10.78, lon: 106.7 };

// The hook may only read the permission (enablePushIfGranted) and send PUT/DELETE. Asserting that the
// dialog request is never called is the structural proof that the sync cannot open the OS dialog.
const mockRegister = jest.mocked(enablePushIfGranted);
const mockDisable = jest.mocked(disablePush);
const mockRequest = jest.mocked(requestPushPermission);
let appStateHandlers: ((state: AppStateStatus) => void)[] = [];

// Lets the debounce window elapse; the sync runs inside act like a real timer would.
// Real timers: fake timers stall React effects, so the debounce timer never gets scheduled in time.
async function passDebounce() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, PUSH_SYNC_DEBOUNCE_MS + 50));
  });
}

async function returnToForeground() {
  await act(async () => {
    appStateHandlers.forEach((handler) => handler('active'));
  });
  await passDebounce();
}

// Starts the sync the way the launch sequence does: after startup step 4.
async function startSyncing() {
  await renderHook(() => usePushSync());
  await act(async () => {
    markPushPermissionStepDone();
  });
  await passDebounce();
}

beforeEach(() => {
  resetPushSyncForTests();
  mockRegister.mockReset();
  mockRegister.mockResolvedValue({ status: 'enabled' });
  mockDisable.mockReset();
  mockDisable.mockResolvedValue(undefined);
  mockRequest.mockReset();
  mockDeviceLocale = 'en-US';
  appStateHandlers = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type, handler) => {
    if (type === 'change') appStateHandlers.push(handler as (state: AppStateStatus) => void);
    return { remove: jest.fn() };
  });
  useSettingsStore.setState({
    ...DEFAULT_PERSISTED_SETTINGS,
    onboardingDone: true,
    notificationsEnabled: true,
    language: 'en',
  });
  useLocationsStore.setState({ saved: [HANOI], selectedId: null, lastGps: null, gpsDenied: false });
  applyLanguageSetting('en');
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('usePushSync startup gate (R-61, step 4)', () => {
  it('sends nothing before the permission step is released, even when enabled', async () => {
    await renderHook(() => usePushSync());
    await passDebounce();

    expect(mockRegister).not.toHaveBeenCalled();
    expect(mockDisable).not.toHaveBeenCalled();
  });

  it('syncs once the permission step is released', async () => {
    await startSyncing();

    expect(mockRegister).toHaveBeenCalledTimes(1);
  });
});

describe('usePushSync never opens the OS dialog', () => {
  it('a refusal, then foreground and a GPS fix a few metres away: no permission request at all', async () => {
    mockRegister.mockResolvedValue({ status: 'denied' });
    useLocationsStore.setState({ saved: [HANOI], selectedId: HANOI.id });
    await startSyncing();

    await returnToForeground();
    await act(async () => {
      useLocationsStore.setState({ saved: [{ ...HANOI, lat: 21.0301, lon: 105.8501 }] });
    });
    await passDebounce();

    expect(mockRequest).not.toHaveBeenCalled();
    expect(mockDisable).not.toHaveBeenCalled();
  });

  it('a kind or time change after a refusal only reads the permission', async () => {
    mockRegister.mockResolvedValue({ status: 'denied' });
    await startSyncing();

    await act(async () => {
      useSettingsStore.setState({ notificationKinds: ['rain'], summaryTime: '08:15' });
    });
    await passDebounce();

    expect(mockRegister).toHaveBeenCalledTimes(2);
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe('usePushSync registration and coordinate rounding', () => {
  it('a GPS jitter of a few metres after a registration costs no second PUT', async () => {
    await startSyncing();
    expect(mockRegister).toHaveBeenCalledTimes(1);

    await act(async () => {
      useLocationsStore.setState({ saved: [{ ...HANOI, lat: 21.0301, lon: 105.8501 }] });
    });
    await passDebounce();

    expect(mockRegister).toHaveBeenCalledTimes(1);
  });

  it('a real move beyond the rounding sends a new PUT', async () => {
    await startSyncing();

    await act(async () => {
      useLocationsStore.setState({ saved: [{ ...HANOI, lat: 21.5, lon: 105.85 }] });
    });
    await passDebounce();

    expect(mockRegister).toHaveBeenCalledTimes(2);
    expect(mockRegister).toHaveBeenLastCalledWith(expect.objectContaining({ lat: 21.5 }));
  });

  it('a burst of changes becomes one PUT carrying the latest values', async () => {
    await startSyncing();
    mockRegister.mockClear();

    await act(async () => {
      useSettingsStore.setState({ notificationKinds: ['rain'], summaryTime: '08:15' });
      useLocationsStore.setState({ saved: [HANOI, SAIGON], selectedId: SAIGON.id });
    });
    await passDebounce();

    expect(mockRegister).toHaveBeenCalledTimes(1);
    expect(mockRegister).toHaveBeenCalledWith({
      lat: SAIGON.lat,
      lon: SAIGON.lon,
      lang: 'en',
      kinds: ['rain'],
      summaryTime: '08:15',
    });
  });

  it('sends the resolved language for `auto`, never the raw setting (L13-a)', async () => {
    mockDeviceLocale = 'vi-VN';
    useSettingsStore.setState({ language: 'auto' });
    applyLanguageSetting('auto');
    await startSyncing();

    expect(mockRegister).toHaveBeenCalledWith(expect.objectContaining({ lang: 'vi' }));
    expect(mockRegister.mock.calls[0][0]).not.toHaveProperty('lang', 'auto');
  });

  it('re-sends with the new language when the explicit language changes', async () => {
    await startSyncing();
    mockRegister.mockClear();

    await act(async () => {
      useSettingsStore.setState({ language: 'vi' });
      applyLanguageSetting('vi');
    });
    await passDebounce();

    expect(mockRegister).toHaveBeenCalledTimes(1);
    expect(mockRegister).toHaveBeenCalledWith(expect.objectContaining({ lang: 'vi' }));
  });

  it('registers on foreground after the user granted the permission in system settings', async () => {
    mockRegister.mockResolvedValueOnce({ status: 'denied' });
    await startSyncing();
    expect(mockRegister).toHaveBeenCalledTimes(1);

    await returnToForeground();

    expect(mockRegister).toHaveBeenCalledTimes(2);
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('requestPushSync re-registers an unchanged payload after a grant from the Settings switch', async () => {
    mockRegister.mockResolvedValueOnce({ status: 'denied' });
    await startSyncing();

    await act(async () => {
      requestPushSync();
    });
    await passDebounce();

    expect(mockRegister).toHaveBeenCalledTimes(2);
  });
});

describe('usePushSync DELETE and queue', () => {
  it('sends DELETE when the master switch goes off', async () => {
    await startSyncing();

    await act(async () => {
      useSettingsStore.setState({ notificationsEnabled: false });
    });
    await passDebounce();

    expect(mockDisable).toHaveBeenCalledTimes(1);
  });

  it('sends DELETE last when the switch goes off while a PUT is still running', async () => {
    const events: string[] = [];
    let finishPut!: () => void;
    mockRegister.mockImplementationOnce(
      () =>
        new Promise<EnablePushResult>((resolve) => {
          events.push('PUT start');
          finishPut = () => {
            events.push('PUT end');
            resolve({ status: 'enabled' });
          };
        }),
    );
    mockDisable.mockImplementationOnce(async () => {
      events.push('DELETE');
    });
    await startSyncing();

    await act(async () => {
      useSettingsStore.setState({ notificationsEnabled: false });
    });
    await passDebounce();
    expect(events).toEqual(['PUT start']);

    await act(async () => {
      finishPut();
    });
    await passDebounce();

    expect(events).toEqual(['PUT start', 'PUT end', 'DELETE']);
  });

  it('does not PUT without a selected location, and does not crash', async () => {
    useLocationsStore.setState({ saved: [], lastGps: null });
    await startSyncing();

    expect(mockRegister).not.toHaveBeenCalled();
  });

  it('logs a failed attempt, keeps running, and retries on the next change', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockRegister.mockRejectedValueOnce(new Error('offline'));
    await startSyncing();

    expect(warn).toHaveBeenCalledWith('[push] subscription sync failed', expect.any(Error));

    await returnToForeground();
    expect(mockRegister).toHaveBeenCalledTimes(2);
  });
});
