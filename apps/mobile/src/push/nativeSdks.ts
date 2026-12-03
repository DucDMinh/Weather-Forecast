// Lazy loader for Firebase + expo-notifications native SDKs. Checking TurboModuleRegistry and the
// default Firebase app first keeps Expo Go and Jest environments from crashing on import.
import { TurboModuleRegistry } from 'react-native';

const FIREBASE_APP_MODULE = 'NativeRNFBTurboApp';
const FIREBASE_MESSAGING_MODULE = 'NativeRNFBTurboMessaging';

export type NativePushSdks = {
  messaging: typeof import('@react-native-firebase/messaging');
  messagingInstance: ReturnType<typeof import('@react-native-firebase/messaging')['getMessaging']>;
  notifications: typeof import('expo-notifications');
};

export function loadNativePushSdks(): NativePushSdks | null {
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
  return {
    messaging,
    messagingInstance: messaging.getMessaging(app),
    notifications,
  };
}
