const { withAppBuildGradle, withProjectBuildGradle } = require('expo/config-plugins');

// Adapter versions from the AppLovin Android release paired with MAX RN 9.6.0.
const dependencies = [
  'com.google.android.ump:user-messaging-platform:4.0.0',
  'com.applovin.mediation:google-adapter:25.3.0.0',
  'com.applovin.mediation:facebook-adapter:6.21.0.0',
  'com.applovin.mediation:mintegral-adapter:17.1.61.0',
  'com.applovin.mediation:unityads-adapter:4.18.1.0',
  'com.applovin.mediation:vungle-adapter:7.7.4.0',
  'com.applovin.mediation:fyber-adapter:8.4.5.0',
  'com.applovin.mediation:yandex-adapter:8.1.0.0',
  'com.applovin.mediation:bigoads-adapter:5.9.0.0',
  'com.applovin.mediation:bytedance-adapter:8.1.0.3.0',
];
const repositories = [
  ['https://dl-maven-android.mintegral.com/repository/mbridge_android_sdk_oversea', 'com.mbridge.msdk.oversea'],
  ['https://artifact.bytedance.com/repository/pangle', 'com.pangle.global'],
];

function insertBlock(mod, anchor, source) {
  if (mod.modResults.language !== 'groovy') throw new Error('MAX mediation expects a Groovy Gradle file.');
  const contents = mod.modResults.contents;
  const marker = '// Weather MAX mediation';
  if (contents.includes(marker)) return mod;
  if (!anchor.test(contents)) throw new Error('Could not find the Gradle block for MAX mediation.');
  mod.modResults.contents = contents.replace(anchor, (match) => `${match}\n    ${marker}\n${source}`);
  return mod;
}

module.exports = (config) => {
  config = withProjectBuildGradle(config, (mod) => {
    const code = repositories
      .map(([url, group]) => `    maven { url '${url}'; content { includeGroup '${group}' } }`)
      .join('\n');
    return insertBlock(mod, /allprojects\s*\{\s*repositories\s*\{/, code);
  });
  return withAppBuildGradle(config, (mod) => {
    const code = dependencies.map((dependency) => `    implementation '${dependency}'`).join('\n');
    return insertBlock(mod, /^dependencies\s*\{/m, code);
  });
};
