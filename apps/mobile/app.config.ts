import type { ExpoConfig } from 'expo/config';

// Package id is temporary until the store name is decided (Open Question #1).
const ANDROID_PACKAGE = 'com.example.weather';

const config: ExpoConfig = {
  name: 'Weather',
  slug: 'weather-app',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'weather',
  userInterfaceStyle: 'automatic',
  android: {
    package: ANDROID_PACKAGE,
    // R-22: GPS is foreground-only; block the background permission even if a
    // transitive library tries to merge it into the manifest.
    blockedPermissions: ['android.permission.ACCESS_BACKGROUND_LOCATION'],
  },
  plugins: [
    'expo-router',
    'expo-dev-client',
    'expo-localization',
    '@react-native-community/datetimepicker',
    [
      'expo-location',
      {
        isAndroidBackgroundLocationEnabled: false,
        isAndroidForegroundServiceEnabled: false,
        isIosBackgroundLocationEnabled: false,
      },
    ],
  ],
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? '',
  },
};

export default config;
