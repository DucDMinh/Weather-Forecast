// Push registration (R-08): ask notification permission, fetch the FCM token, then sync the
// subscription with `PUT /v1/push` / `DELETE /v1/push`. Native SDKs load lazily so Expo Go
// (no Firebase modules) reports `unavailable` instead of crashing at import.
import { TurboModuleRegistry } from 'react-native';

import { apiRequest } from '../api/client';

const FIREBASE_APP_MODULE = 'NativeRNFBTurboApp';
const FIREBASE_MESSAGING_MODULE = 'NativeRNFBTurboMessaging';

export type PushPermission = 'granted' | 'denied';

// Seam between the pure flow below and the native SDKs, so tests can inject a fake.
export type PushPlatform = {
  requestPermission: () => Promise<PushPermission>;
  getFcmToken: () => Promise<string>;
};

export type PushSettings = {
  lat: number;
  lon: number;
  lang: string;
  // Enabled notification kinds; vocabulary is owned by the settings feature (layer 12).
  kinds: string[];
  // Daily summary time, `HH:mm` in the device time zone.
  summaryTime: string;
  // Defaults to the device time zone when omitted.
  timeZone?: string;
};

export type EnablePushResult = { status: 'enabled' } | { status: 'denied' } | { status: 'unavailable' };

// Backend buckets coordinates to ~1.1 km (spec: 2 decimals), so send the rounded value only.
export function roundCoordinate(value: number): number {
  return Math.round(value * 100) / 100;
}

export function buildPushPayload(settings: PushSettings, fcmToken: string) {
  return {
    fcmToken,
    lat: roundCoordinate(settings.lat),
    lon: roundCoordinate(settings.lon),
    tz: settings.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    lang: settings.lang,
    kinds: settings.kinds,
    summaryTime: settings.summaryTime,
  };
}

// Denied permission → no PUT, so the UI can show the "open settings" row instead.
export async function enablePush(
  settings: PushSettings,
  platform: PushPlatform | null = loadNativePushPlatform(),
): Promise<EnablePushResult> {
  if (!platform) {
    return { status: 'unavailable' };
  }
  if ((await platform.requestPermission()) === 'denied') {
    return { status: 'denied' };
  }
  const fcmToken = await platform.getFcmToken();
  await apiRequest('/v1/push', { method: 'PUT', body: buildPushPayload(settings, fcmToken) });
  return { status: 'enabled' };
}

export async function disablePush(): Promise<void> {
  await apiRequest('/v1/push', { method: 'DELETE' });
}

// Returns null when the Firebase native module or default app is missing (Expo Go, unconfigured dev client).
function loadNativePushPlatform(): PushPlatform | null {
  if (!TurboModuleRegistry.get(FIREBASE_APP_MODULE) || !TurboModuleRegistry.get(FIREBASE_MESSAGING_MODULE)) {
    return null;
  }
  /* eslint-disable @typescript-eslint/no-require-imports -- Load native SDKs only after the availability check. */
  const firebase: typeof import('@react-native-firebase/app') = require('@react-native-firebase/app');
  const app = firebase.getApps().find((candidate) => candidate.name === '[DEFAULT]');
  if (!app) {
    return null;
  }
  const messaging: typeof import('@react-native-firebase/messaging') = require('@react-native-firebase/messaging');
  const notifications: typeof import('expo-notifications') = require('expo-notifications');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const instance = messaging.getMessaging(app);
  return {
    requestPermission: () => requestNotificationPermission(notifications),
    getFcmToken: () => messaging.getToken(instance),
  };
}

// Re-asks only when the OS still reports `undetermined`; a permanent denial returns at once.
async function requestNotificationPermission(
  notifications: typeof import('expo-notifications'),
): Promise<PushPermission> {
  const current = await notifications.getPermissionsAsync();
  if (current.granted) {
    return 'granted';
  }
  const requested = await notifications.requestPermissionsAsync();
  return requested.granted ? 'granted' : 'denied';
}
