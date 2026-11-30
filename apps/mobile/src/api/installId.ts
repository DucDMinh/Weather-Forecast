// Anonymous install identity (R-06). The id is only sent to our own backend as
// `X-Install-Id` (rate-limit key, later VIP lookup) — never to third-party SDKs (R-40).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';

export const INSTALL_ID_STORAGE_KEY = 'weather.installId';

// Memoised so concurrent first calls share one read/generate and never persist two different ids.
let installIdPromise: Promise<string> | null = null;

export function getInstallId(): Promise<string> {
  if (!installIdPromise) {
    installIdPromise = loadOrCreateInstallId().catch((error: unknown) => {
      // Do not cache a storage failure forever; the next call retries.
      installIdPromise = null;
      throw error;
    });
  }
  return installIdPromise;
}

async function loadOrCreateInstallId(): Promise<string> {
  const storedId = await AsyncStorage.getItem(INSTALL_ID_STORAGE_KEY);
  if (storedId) {
    return storedId;
  }
  const newId = randomUUID();
  await AsyncStorage.setItem(INSTALL_ID_STORAGE_KEY, newId);
  return newId;
}
