// Foreground FCM display (CR-012): React Native Firebase only emits `onMessage` when the app is
// in the foreground and does not post a system notification. Presenting a local notification via
// expo-notifications makes foreground pushes visible without touching OS permissions (Decision 63) or
// duplicating background notifications (which FCM displays natively and never route to `onMessage`).
import type { RemoteMessage } from '@react-native-firebase/messaging';
import { useEffect } from 'react';

import { loadNativePushSdks, type NativePushSdks } from './nativeSdks';

export type ForegroundNotificationContent = {
  title?: string;
  body?: string;
  data?: Record<string, unknown>;
};

export type ForegroundPushPlatform = {
  setForegroundBehavior: () => void;
  clearForegroundBehavior?: () => void;
  onForegroundMessage: (listener: (message: RemoteMessage) => void) => () => void;
  presentLocalNotification: (content: ForegroundNotificationContent) => Promise<string>;
};

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}

export function extractForegroundNotification(message: RemoteMessage): ForegroundNotificationContent | null {
  const title = nonEmptyString(message.notification?.title) ?? nonEmptyString(message.data?.title);
  const body = nonEmptyString(message.notification?.body) ?? nonEmptyString(message.data?.body);
  if (!title && !body) {
    return null;
  }
  return {
    ...(title ? { title } : {}),
    ...(body ? { body } : {}),
    ...(message.data ? { data: message.data } : {}),
  };
}

export function createNativeForegroundPlatform(sdks: NativePushSdks): ForegroundPushPlatform {
  const { messaging, messagingInstance, notifications } = sdks;
  return {
    setForegroundBehavior: () => {
      notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
    },
    clearForegroundBehavior: () => {
      notifications.setNotificationHandler(null);
    },
    onForegroundMessage: (listener) => messaging.onMessage(messagingInstance, listener),
    presentLocalNotification: (content) =>
      notifications.scheduleNotificationAsync({
        content: {
          title: content.title ?? null,
          body: content.body ?? null,
          ...(content.data ? { data: content.data } : {}),
        },
        trigger: null,
      }),
  };
}

function loadNativeForegroundPlatform(): ForegroundPushPlatform | null {
  const sdks = loadNativePushSdks();
  return sdks ? createNativeForegroundPlatform(sdks) : null;
}

export function registerForegroundPushHandler(
  platform: ForegroundPushPlatform | null = loadNativeForegroundPlatform(),
): () => void {
  if (!platform) {
    return () => undefined;
  }
  platform.setForegroundBehavior();
  const unsubscribe = platform.onForegroundMessage((message) => {
    const content = extractForegroundNotification(message);
    if (!content) {
      return;
    }
    void platform.presentLocalNotification(content).catch((error) => {
      console.warn('[push] foreground notification display failed', error);
    });
  });
  return () => {
    unsubscribe();
    platform.clearForegroundBehavior?.();
  };
}

export function useForegroundPush(): void {
  useEffect(() => registerForegroundPushHandler(), []);
}
