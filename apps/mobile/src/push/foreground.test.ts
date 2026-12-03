import type { RemoteMessage } from '@react-native-firebase/messaging';
import { render } from '@testing-library/react-native';
import { createElement } from 'react';

import { DEFAULT_PERSISTED_SETTINGS, useSettingsStore } from '@/settings/store';

import {
  createNativeForegroundPlatform,
  extractForegroundNotification,
  registerForegroundPushHandler,
  type ForegroundPushPlatform,
  useForegroundPush,
} from './foreground';
import type { NativePushSdks } from './nativeSdks';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

type MessageListener = (message: RemoteMessage) => void | Promise<void>;

function createFakePlatform() {
  let activeListener: MessageListener | null = null;
  const unsubscribe = jest.fn(() => {
    activeListener = null;
  });
  const requestPermissionsAsync = jest.fn();
  const platform: ForegroundPushPlatform & {
    setForegroundBehavior: jest.Mock;
    clearForegroundBehavior: jest.Mock;
    onForegroundMessage: jest.Mock;
    presentLocalNotification: jest.Mock;
    emitMessage: (message: RemoteMessage) => Promise<void>;
    requestPermissionsAsync: jest.Mock;
  } = {
    setForegroundBehavior: jest.fn(),
    clearForegroundBehavior: jest.fn(),
    onForegroundMessage: jest.fn((listener: MessageListener) => {
      activeListener = listener;
      return unsubscribe;
    }),
    presentLocalNotification: jest.fn(async () => 'local-id-1'),
    emitMessage: async (message) => {
      await activeListener?.(message);
    },
    requestPermissionsAsync,
  };
  return { platform, unsubscribe };
}

beforeEach(() => {
  useSettingsStore.setState({ ...DEFAULT_PERSISTED_SETTINGS });
});

describe('extractForegroundNotification', () => {
  it('reads title, body, and data from a notification RemoteMessage', () => {
    const extracted = extractForegroundNotification({
      notification: { title: 'Daily summary', body: '28°C / 21°C · Clear' },
      data: { kind: 'summary' },
    });

    expect(extracted).toEqual({
      title: 'Daily summary',
      body: '28°C / 21°C · Clear',
      data: { kind: 'summary' },
    });
  });

  it('falls back to string fields in data and returns null when both title and body are empty', () => {
    expect(extractForegroundNotification({ data: { title: 'Rain alert', body: 'Rain in 30m' } })).toEqual({
      title: 'Rain alert',
      body: 'Rain in 30m',
      data: { title: 'Rain alert', body: 'Rain in 30m' },
    });
    expect(extractForegroundNotification({ data: { silent: '1' } })).toBeNull();
    expect(extractForegroundNotification({ notification: { title: '  ', body: '' } })).toBeNull();
  });
});

describe('registerForegroundPushHandler (CR-012)', () => {
  it('configures foreground display, presents incoming FCM messages locally, and unsubscribes on cleanup', async () => {
    const { platform, unsubscribe } = createFakePlatform();
    const stop = registerForegroundPushHandler(platform);

    expect(platform.setForegroundBehavior).toHaveBeenCalledTimes(1);
    expect(platform.onForegroundMessage).toHaveBeenCalledTimes(1);

    await platform.emitMessage({
      notification: { title: 'Hanoi · 07:00', body: '26°/19° · Light rain' },
      data: { route: '/daily' },
    });

    expect(platform.presentLocalNotification).toHaveBeenCalledWith({
      title: 'Hanoi · 07:00',
      body: '26°/19° · Light rain',
      data: { route: '/daily' },
    });

    stop();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(platform.clearForegroundBehavior).toHaveBeenCalledTimes(1);
  });

  it('ignores silent data-only messages without calling presentLocalNotification', async () => {
    const { platform } = createFakePlatform();
    const stop = registerForegroundPushHandler(platform);

    await platform.emitMessage({ data: { sync: 'true' } });

    expect(platform.presentLocalNotification).not.toHaveBeenCalled();
    stop();
  });

  it('never asks for OS permission or turns notificationsEnabled on (Decision 63)', async () => {
    const { platform } = createFakePlatform();
    const stop = registerForegroundPushHandler(platform);

    await platform.emitMessage({
      notification: { title: 'Severe weather', body: 'Thunderstorm warning' },
    });

    expect(platform.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(useSettingsStore.getState().notificationsEnabled).toBe(false);
    expect(useSettingsStore.getState().notificationPromptAsked).toBe(false);
    stop();
  });

  it('warns and resolves cleanly if presenting the local notification fails', async () => {
    const { platform } = createFakePlatform();
    platform.presentLocalNotification.mockRejectedValueOnce(new Error('channel missing'));
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    const stop = registerForegroundPushHandler(platform);
    await expect(
      platform.emitMessage({ notification: { title: 'Rain', body: 'Expected soon' } }),
    ).resolves.toBeUndefined();
    await new Promise<void>((resolve) => setImmediate(resolve));

    expect(warnSpy).toHaveBeenCalledTimes(1);
    warnSpy.mockRestore();
    stop();
  });

  it('wires RNFB onMessage and expo-notifications handler + immediate schedule', async () => {
    let listener: MessageListener | undefined;
    const unsubscribe = jest.fn();
    const setNotificationHandler = jest.fn();
    const scheduleNotificationAsync = jest.fn(async () => 'notif-1');
    const fakeInstance = {} as NativePushSdks['messagingInstance'];
    const sdks = {
      messaging: {
        onMessage: jest.fn((_instance, cb: MessageListener) => {
          listener = cb;
          return unsubscribe;
        }),
      },
      messagingInstance: fakeInstance,
      notifications: {
        setNotificationHandler,
        scheduleNotificationAsync,
      },
    } as unknown as NativePushSdks;

    const stop = registerForegroundPushHandler(createNativeForegroundPlatform(sdks));

    expect(setNotificationHandler).toHaveBeenCalledTimes(1);
    const handler = setNotificationHandler.mock.calls[0][0];
    await expect(handler.handleNotification({} as never)).resolves.toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    });
    expect(sdks.messaging.onMessage).toHaveBeenCalledWith(fakeInstance, expect.any(Function));

    listener?.({ notification: { title: 'Daily', body: 'Sunny 30°' }, data: { kind: 'summary' } });
    expect(scheduleNotificationAsync).toHaveBeenCalledWith({
      content: { title: 'Daily', body: 'Sunny 30°', data: { kind: 'summary' } },
      trigger: null,
    });

    stop();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(setNotificationHandler).toHaveBeenLastCalledWith(null);
  });

  it('no-ops safely when no native push platform is available (Expo Go / Jest)', async () => {
    const stop = registerForegroundPushHandler(null);
    expect(() => stop()).not.toThrow();

    function Host() {
      useForegroundPush();
      return null;
    }
    const { unmount } = await render(createElement(Host));
    await unmount();
  });
});
