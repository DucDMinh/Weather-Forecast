// Expo config plugin: writes the AdMob App ID into the Android manifest, which the MAX AdMob adapter requires
// at startup. Kept as a standalone JS file because Expo loads plugins by path, and the plugins array in
// app.config.ts only accepts string/tuple entries.
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const ADMOB_APP_ID_META_KEY = 'com.google.android.gms.ads.APPLICATION_ID';

const withAdMobAppId = (config, { appId }) =>
  withAndroidManifest(config, (manifestConfig) => {
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(
      AndroidConfig.Manifest.getMainApplicationOrThrow(manifestConfig.modResults),
      ADMOB_APP_ID_META_KEY,
      appId,
    );
    return manifestConfig;
  });

module.exports = withAdMobAppId;
