// Persisted stores on AsyncStorage (decisions #28, #45).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create, type StateCreator } from 'zustand';
import { persist, type PersistOptions, type PersistStorage, type StorageValue } from 'zustand/middleware';

const failedReads = new Set<string>();
const MAX_READ_RETRIES = 3;

export function lastReadFailed(name: string): boolean {
  return failedReads.has(name);
}

class CorruptBackups {
  private cleanup: Promise<void>;
  private newest?: string;
  private copying?: string;
  private deleting: string[] = [];

  constructor(private readonly key: string) {
    this.cleanup = this.prune();
  }

  private async prune(): Promise<void> {
    const prefix = `${this.key}:corrupt:`;
    try {
      const copies = (await AsyncStorage.getAllKeys()).filter(
        (name) => name.startsWith(prefix) && /^\d+$/.test(name.slice(prefix.length)),
      );
      const keep = this.newest ?? copies.sort((a, b) => Number(b.slice(prefix.length)) - Number(a.slice(prefix.length)))[0];
      this.deleting = copies.filter((name) => name !== keep && name !== this.copying);
      if (this.deleting.length) await AsyncStorage.multiRemove(this.deleting);
    } catch (error) {
      console.warn(`[storage] Could not prune corrupt copies of "${this.key}"`, error);
    } finally {
      this.deleting = [];
    }
  }

  async save(raw: string): Promise<boolean> {
    let timestamp = Date.now();
    // A clock rollback may reuse a name already sent to native storage for removal.
    while (this.deleting.includes(`${this.key}:corrupt:${timestamp}`)) timestamp++;
    const copy = `${this.key}:corrupt:${timestamp}`;
    this.copying = copy;
    try {
      await AsyncStorage.setItem(copy, raw);
      this.newest = copy;
      this.cleanup = this.cleanup.then(() => this.prune());
      return true;
    } catch (error) {
      console.warn(`[storage] Could not keep a copy of corrupt "${this.key}"`, error);
      return false;
    } finally {
      this.copying = undefined;
    }
  }
}

class SafeJSONStorage<S> implements PersistStorage<S> {
  private readonly pendingWrites = new Set<Promise<unknown>>();
  private readonly backups: CorruptBackups;
  copy: Promise<void> | undefined;
  private raw: string | null = null;
  private readSucceeded = false;
  private requiresBackup = false;
  private persistAfterHydration = false;
  canWrite = false;

  constructor(private readonly name: string) {
    this.backups = new CorruptBackups(name);
  }

  startHydration(): void {
    this.canWrite = false;
    this.readSucceeded = false;
    this.persistAfterHydration = false;
    this.raw = null;
  }

  finishHydration(): boolean {
    const recovered = failedReads.has(this.name);
    if (this.readSucceeded && !this.requiresBackup) failedReads.delete(this.name);
    this.canWrite = this.readSucceeded;
    this.raw = null;
    return this.canWrite && (this.persistAfterHydration || recovered);
  }

  quarantine(reason: 'invalid-json' | 'incompatible-state'): void {
    console.warn(`[storage] Could not restore "${this.name}", keeping in-memory state`);
    const raw = this.raw;
    if (!raw) return;
    this.raw = null;
    this.persistAfterHydration = true;
    // Other stores must not prune their data using fallback state while valid bytes are still at risk.
    this.requiresBackup = reason === 'incompatible-state';
    if (this.requiresBackup) failedReads.add(this.name);
    this.copy = this.backups.save(raw).then((saved) => {
      if (!this.requiresBackup) return;
      this.requiresBackup = false;
      if (!saved) {
        this.readSucceeded = false;
        this.canWrite = false;
      } else if (this.canWrite) {
        failedReads.delete(this.name);
      }
    });
    void this.copy.then(() => { this.copy = undefined; });
  }

  async getItem(key: string): Promise<StorageValue<S> | null> {
    if (this.pendingWrites.size) await Promise.allSettled(this.pendingWrites);
    try {
      this.raw = await AsyncStorage.getItem(key);
    } catch (error) {
      failedReads.add(this.name);
      console.warn(`[storage] Could not read "${this.name}", starting from defaults`, error);
      return null;
    }
    this.readSucceeded = true;
    if (!this.raw) return null;
    try {
      return JSON.parse(this.raw) as StorageValue<S>;
    } catch {
      this.quarantine('invalid-json');
      return null;
    }
  }

  private writeIfReady(write: () => Promise<void>): void | Promise<void> {
    if (!this.canWrite) return;
    // Copy the original bytes before replacing the primary key, including on synchronous merge failures.
    const pending = this.copy ? this.copy.then(() => this.canWrite ? write() : undefined) : write();
    this.pendingWrites.add(pending);
    const done = () => { this.pendingWrites.delete(pending); };
    void pending.then(done, done);
    return pending;
  }

  setItem(key: string, value: StorageValue<S>): void | Promise<void> {
    if (!this.canWrite && !lastReadFailed(this.name)) this.persistAfterHydration = true;
    return this.writeIfReady(() => AsyncStorage.setItem(key, JSON.stringify(value)));
  }

  removeItem(key: string): void | Promise<void> {
    return this.writeIfReady(() => AsyncStorage.removeItem(key));
  }
}

type StoreOptions<T, S> = Omit<PersistOptions<T, S>, 'storage' | 'skipHydration'>;

function guardedOptions<T, S>(options: StoreOptions<T, S>, storage: SafeJSONStorage<S | undefined>) {
  const { merge, migrate } = options;
  let migrationFailed = false;
  return {
    ...options,
    storage,
    skipHydration: true,
    migrate: migrate && (async (stored: unknown, version: number) => {
      try {
        return await migrate(stored, version);
      } catch {
        storage.quarantine('incompatible-state');
        migrationFailed = true;
        return undefined;
      }
    }),
    merge: (stored: unknown, current: T) => {
      if (migrationFailed) {
        migrationFailed = false;
        return current;
      }
      try {
        return merge ? merge(stored, current) : { ...current, ...(stored as Partial<T>) };
      } catch {
        storage.quarantine('incompatible-state');
        return current;
      }
    },
  };
}

export function createSafelyPersistedStore<T>() {
  return <S>(config: StateCreator<T, [['zustand/persist', unknown]]>, options: StoreOptions<T, S>) => {
    const safe = new SafeJSONStorage<S | undefined>(options.name);
    const store = create<T>()(persist(config, guardedOptions(options, safe)));
    const { rehydrate, clearStorage, hasHydrated } = store.persist;
    let stateHydration: Promise<void> | undefined;
    let hydration: Promise<void> | undefined;
    let committed = false;
    let recovering = false;
    let retries = 0;

    store.persist.onFinishHydration(() => {
      const persistMergedState = safe.finishHydration();
      committed = true;
      if (persistMergedState) void store.setState((state) => state);
    });
    store.persist.rehydrate = () => {
      if (hydration) return hydration;
      recovering = hasHydrated() && lastReadFailed(options.name);
      if (recovering && retries >= MAX_READ_RETRIES) return Promise.resolve();
      if (recovering) retries++;
      committed = false;
      safe.startHydration();
      stateHydration = Promise.resolve().then(rehydrate);
      hydration = stateHydration
        .then(() => safe.copy)
        .finally(() => {
          if (safe.canWrite) retries = 0;
          stateHydration = undefined;
          hydration = undefined;
        });
      return hydration;
    };
    // A retry keeps the shell mounted. Only the initial load gates startup.
    store.persist.hasHydrated = () => hydration && !committed ? recovering : hasHydrated();
    store.persist.clearStorage = () => {
      // Zustand's clearStorage would also cancel a pending hydration, even if the adapter ignores removal.
      if (safe.canWrite) clearStorage();
    };
    void store.persist.rehydrate();
    return Object.assign(store, {
      // Fetches can use in-memory fallback while the backup still guards disk writes.
      waitForHydration: () => stateHydration,
      waitForStorageRecovery: () => hydration,
      retryStorageRead: () => lastReadFailed(options.name) ? store.persist.rehydrate() : undefined,
    });
  };
}
