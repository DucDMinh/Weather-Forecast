// Persisted stores on AsyncStorage (decisions #28, #45).
// Why writes are blocked while a read is failing: the store then holds defaults, and writing them
// would replace the saved data on disk. Writes resume once a read succeeds, and a foreground retry
// tries again. Why unparseable JSON is handled differently: it never heals by itself, so the raw
// text is copied to a side key (`<key>:corrupt:<ts>`) and the key is rewritten with defaults.
// Zustand still hydrates in both cases, so the app opens instead of showing a blank screen.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create, type StateCreator } from 'zustand';
import { createJSONStorage, persist, type PersistOptions, type PersistStorage, type StorageValue } from 'zustand/middleware';

const failedReads = new Set<string>();

export function lastReadFailed(name: string): boolean {
  return failedReads.has(name);
}

function corruptCopyKey(key: string): string {
  return `${key}:corrupt:${Date.now()}`;
}

// A failed copy is ignored: the app must still start, and the key is rewritten either way.
async function keepCorruptCopy(key: string, raw: string): Promise<void> {
  try {
    await AsyncStorage.setItem(corruptCopyKey(key), raw);
  } catch (error) {
    console.warn(`[storage] Could not keep a copy of corrupt "${key}"`, error);
  }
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

  // Corrupt JSON counts as a successful, empty read; the rewrite of defaults is queued for after hydration.
  // An empty string is an empty value, not corrupt JSON: no copy, no rewrite, same as a missing key.
  async function parseStored(key: string, raw: string | null): Promise<StorageValue<S> | null> {
    if (raw === null || raw === '') return null;
    try {
      return JSON.parse(raw) as StorageValue<S>;
    } catch (error) {
      persistAfterHydration = true;
      console.warn(`[storage] "${key}" holds invalid JSON, starting from defaults`, error);
      await keepCorruptCopy(key, raw);
      return null;
    }
  }

  const storage: PersistStorage<S> = {
    async getItem(key) {
      // Read after any writes already sent to AsyncStorage. New writes are blocked by the hydration gate.
      if (pendingWrites.size > 0) await Promise.allSettled(pendingWrites);
      let raw: string | null;
      try {
        raw = await AsyncStorage.getItem(key);
      } catch (error) {
        failedReads.add(name);
        console.warn(`[storage] Could not read "${name}", starting from defaults`, error);
        // Zustand completes hydration from in-memory state, allowing the app to start.
        return null;
      }
      readSucceeded = true;
      return parseStored(key, raw);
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
      const recoveredFromFailure = failedReads.has(name);
      if (readSucceeded) failedReads.delete(name);
      canWrite = readSucceeded;
      // After a recovered read the merged state (disk + this session's changes) is written back at once,
      // so those changes survive an app kill before the next mutation.
      return canWrite && (persistAfterHydration || recoveredFromFailure);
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
