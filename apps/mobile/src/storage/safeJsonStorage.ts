import AsyncStorage from '@react-native-async-storage/async-storage';
import { create, type StateCreator } from 'zustand';
import { createJSONStorage, persist, type PersistOptions, type PersistStorage } from 'zustand/middleware';

const failedReads = new Set<string>();

export function lastReadFailed(name: string): boolean {
  return failedReads.has(name);
}

function createSafeJSONStorage<S>(name: string) {
  const jsonStorage = createJSONStorage<S>(() => AsyncStorage);
  const pendingWrites = new Set<Promise<unknown>>();
  let canWrite = false;
  let readSucceeded = false;
  let persistAfterHydration = false;

  function writeIfReady(write: () => unknown): void | Promise<unknown> {
    if (!canWrite) return;
    const pending = Promise.resolve(write());
    pendingWrites.add(pending);
    const done = () => { pendingWrites.delete(pending); };
    void pending.then(done, done);
    return pending;
  }

  const storage: PersistStorage<S> = {
    async getItem(key) {
      // Read after any writes already sent to AsyncStorage. New writes are blocked by the hydration gate.
      if (pendingWrites.size > 0) await Promise.allSettled(pendingWrites);
      try {
        const value = await jsonStorage?.getItem(key);
        readSucceeded = true;
        return value ?? null;
      } catch (error) {
        failedReads.add(name);
        console.warn(`[storage] Could not read "${name}", starting from defaults`, error);
        // Zustand completes hydration from in-memory state, allowing the app to start.
        return null;
      }
    },
    setItem(key, value) {
      // A healthy startup can still receive an early mutation. Persist the merged state after
      // hydration, since this pre-hydration snapshot may be missing stored fields.
      if (!canWrite && !lastReadFailed(name)) persistAfterHydration = true;
      return writeIfReady(() => jsonStorage?.setItem(key, value));
    },
    removeItem: (key) => writeIfReady(() => jsonStorage?.removeItem(key)),
  };

  return {
    storage,
    canWrite: () => canWrite,
    startHydration() {
      canWrite = false;
      readSucceeded = false;
      persistAfterHydration = false;
    },
    finishHydration() {
      if (readSucceeded) failedReads.delete(name);
      canWrite = readSucceeded;
      return canWrite && persistAfterHydration;
    },
  };
}

export function createSafelyPersistedStore<T>() {
  return <S>(
    config: StateCreator<T, [['zustand/persist', unknown]]>,
    options: Omit<PersistOptions<T, S>, 'storage' | 'skipHydration'>,
  ) => {
    const safe = createSafeJSONStorage<S>(options.name);
    const store = create<T>()(persist(config, { ...options, storage: safe.storage, skipHydration: true }));
    const { rehydrate, clearStorage, hasHydrated } = store.persist;
    let hydration: Promise<void> | undefined;
    let committed = false;
    let recovering = false;

    store.persist.onFinishHydration(() => {
      const persistMergedState = safe.finishHydration();
      committed = true;
      if (persistMergedState) void store.setState((state) => state);
    });
    store.persist.rehydrate = () => {
      if (hydration) return hydration;
      recovering = hasHydrated() && lastReadFailed(options.name);
      committed = false;
      safe.startHydration();
      hydration = Promise.resolve().then(rehydrate).finally(() => { hydration = undefined; });
      return hydration;
    };
    // A retry keeps the shell mounted. Only the initial load gates startup.
    store.persist.hasHydrated = () => hydration && !committed ? recovering : hasHydrated();
    store.persist.clearStorage = () => {
      // Zustand's clearStorage would also cancel a pending hydration, even if the adapter ignores removal.
      if (safe.canWrite()) clearStorage();
    };
    void store.persist.rehydrate();

    return Object.assign(store, {
      waitForHydration: () => hydration,
      retryStorageRead: () => lastReadFailed(options.name) ? store.persist.rehydrate() : undefined,
    });
  };
}
