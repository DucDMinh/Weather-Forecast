const path = require('path');

const LUCIDE_CJS_ENTRY = require.resolve('lucide-react-native');

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/ios/'],
  moduleNameMapper: {
    // Under jest-expo, lucide-react-native resolves through its `react-native` export condition to an ESM
    // `.mjs` barrel that Jest cannot load untransformed. Babel-transforming that barrel (~5k icon files) cost
    // ~90 s extra on every cold-cache run, so tests get the package's own CommonJS build instead (Node's
    // `require` resolution): same icon components, no transform, real icons render without jest.mock.
    '^lucide-react-native$': LUCIDE_CJS_ENTRY,
    // Deep per-icon imports hit the same ESM condition; the CJS build ships one file per icon next to the entry.
    '^lucide-react-native/icons/(.*)$': path.join(path.dirname(LUCIDE_CJS_ENTRY), 'icons', '$1'),
  },
  // A cold cache (first run after a fresh install, e.g. CI) transforms the RN/Expo graph inside the first
  // tests' time budget; the 5 s default made those tests flaky.
  testTimeout: 15000,
  // expo-blur's native view cannot load under Jest; the stub keeps BlurView props observable.
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
};
