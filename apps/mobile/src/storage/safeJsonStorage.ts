// Persist storage for the zustand stores. zustand only marks a store hydrated (and calls
// onFinishHydration) when the read succeeds; a rejected AsyncStorage read or corrupt JSON would
// leave the root layout waiting forever on a blank screen. A failed read is treated as "nothing
// stored", so the store hydrates with its defaults and the app still starts.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createJSONStorage, type PersistStorage } from 'zustand/middleware';

// Keys whose latest read failed: their store hydrated with defaults, not with what was saved.
const failedReads = new Set<string>();

export function lastReadFailed(name: string): boolean {
  return failedReads.has(name);
}

export function createSafeJSONStorage<S>(): PersistStorage<S> | undefined {
  const storage = createJSONStorage<S>(() => AsyncStorage);
  if (!storage) return undefined;
  return {
    ...storage,
    getItem: async (name) => {
      try {
        const value = await storage.getItem(name);
        failedReads.delete(name);
        return value;
      } catch (error) {
        failedReads.add(name);
        console.warn(`[storage] Could not read "${name}", starting from defaults`, error);
        return null;
      }
    },
  };
}
