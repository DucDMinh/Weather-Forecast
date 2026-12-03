// Push registration (R-08): ask notification permission, fetch the FCM token, then sync the
// subscription with `PUT /v1/push` / `DELETE /v1/push`. Native SDKs load lazily so Expo Go
// (no Firebase modules) reports `unavailable` instead of crashing at import.
import { TurboModuleRegistry } from 'react-native';

import { apiRequest } from '../api/client';
import { runExternal } from '../lib/externalActivity';

const FIREBASE_APP_MODULE = 'NativeRNFBTurboApp';
const FIREBASE_MESSAGING_MODULE = 'NativeRNFBTurboMessaging';

export type PushPermission = 'granted' | 'denied';

// Outcome of asking. 'already-granted' = the OS had granted it before any dialog (Android 12 and older,
// or granted earlier in system settings), so the user gave no answer now and must not count as consent.
export type PermissionRequestOutcome = 'granted' | 'already-granted' | 'denied';

// Seam between the pure flow below and the native SDKs, so tests can inject a fake.
export type PushPlatform = {
  // Shows the OS dialog when the permission is still undetermined; never shows it when already granted.
  requestPermission: () => Promise<PermissionRequestOutcome>;
  // Reads the current permission only; never shows a dialog.
  readPermission: () => Promise<PushPermission>;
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

// The only path that may open the OS dialog (Decision 63). `markAsked` runs before the dialog, so the
// one-time flag is kept even if the app is killed while the dialog is up. No native platform → no dialog.
export async function requestPushPermission(
  markAsked: () => void,
  platform: PushPlatform | null = loadNativePushPlatform(),
): Promise<PermissionRequestOutcome | 'unavailable'> {
  if (!platform) {
    return 'unavailable';
  }
  markAsked();
  return platform.requestPermission();
}

// Sync path: never shows the OS dialog. Registers only if the permission is granted (the user may have
// granted it in system settings since an earlier refusal).
export async function enablePushIfGranted(
  settings: PushSettings,
  platform: PushPlatform | null = loadNativePushPlatform(),
): Promise<EnablePushResult> {
  if (!platform) {
    return { status: 'unavailable' };
  }
  if ((await platform.readPermission()) === 'denied') {
    return { status: 'denied' };
  }
  return registerSubscription(settings, platform);
}

async function registerSubscription(settings: PushSettings, platform: PushPlatform): Promise<EnablePushResult> {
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
    readPermission: () => readNotificationPermission(notifications),
    getFcmToken: () => messaging.getToken(instance),
  };
}

async function readNotificationPermission(
  notifications: typeof import('expo-notifications'),
): Promise<PushPermission> {
  const current = await notifications.getPermissionsAsync();
  return current.granted ? 'granted' : 'denied';
}

// Re-asks only when the OS still reports `undetermined`; a permanent denial returns at once. A permission
// that was already granted is reported as such, without a dialog, so callers can tell it from a fresh consent.
export async function requestNotificationPermission(
  notifications: typeof import('expo-notifications'),
): Promise<PermissionRequestOutcome> {
  const current = await notifications.getPermissionsAsync();
  if (current.granted) {
    return 'already-granted';
  }
  // The OS dialog pulls the app out of the foreground; runExternal keeps paywall/refresh from firing on return.
  const requested = await runExternal('permission', () => notifications.requestPermissionsAsync());
  return requested.granted ? 'granted' : 'denied';
}
