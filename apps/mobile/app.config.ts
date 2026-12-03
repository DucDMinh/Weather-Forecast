import fs from 'fs';
import path from 'path';
import type { ExpoConfig } from 'expo/config';

// Store identity (decision #53). Changing the package after release is not possible.
const ANDROID_PACKAGE = 'app.liveweather.android';
const LAUNCHER_LABEL = 'Live Weather';

// AdMob App ID is public in every APK (playbook §1.2), so it is a constant here, not an env var.
// The Google adapter reads it from the manifest via plugins/with-admob-app-id.js; without it the app crashes at start.
const ADMOB_APP_ID = 'ca-app-pub-7441372574696038~4265117368';

// google-services.json is per-package and git-ignored. Firebase is wired only when the file exists, so
// `expo prebuild` succeeds without it and the app simply skips Firebase init (analytics/crashlytics no-op).
const GOOGLE_SERVICES_FILE = './google-services.json';
const hasGoogleServicesFile = fs.existsSync(path.resolve(__dirname, GOOGLE_SERVICES_FILE));

const firebasePlugins = hasGoogleServicesFile
  ? [
      '@react-native-firebase/app',
      '@react-native-firebase/analytics',
      '@react-native-firebase/crashlytics',
      '@react-native-firebase/messaging',
    ]
  : [];

const config: ExpoConfig = {
  name: LAUNCHER_LABEL,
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
    ...(hasGoogleServicesFile ? { googleServicesFile: GOOGLE_SERVICES_FILE } : {}),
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
    'expo-notifications',
    ['./plugins/with-admob-app-id', { appId: ADMOB_APP_ID }],
    './plugins/with-max-mediation',
    ...firebasePlugins,
  ],
  extra: {
    // EAS project @ducdminh/weather-app (created via `eas init`; dynamic config cannot be written automatically).
    eas: { projectId: '47c07b4f-b594-4f53-b46c-05cdccf50a17' },
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? '',
    // Build-time only (not EXPO_PUBLIC_*): read by src/config/env.ts via expo-constants. Blank = no ads.
    applovinSdkKey: process.env.APPLOVIN_SDK_KEY ?? '',
    applovinPrivacyPolicyUrl: process.env.MAX_PRIVACY_POLICY_URL ?? '',
    applovinTermsOfServiceUrl: process.env.MAX_TERMS_OF_SERVICE_URL ?? '',
  },
};

export default config;
