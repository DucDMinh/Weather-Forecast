import AsyncStorage from '@react-native-async-storage/async-storage';

import { createSafelyPersistedStore, lastReadFailed } from './safeJsonStorage';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

type Counter = { value: number; setValue: (value: number) => void };

function createCounter(name: string) {
  return createSafelyPersistedStore<Counter>()(
    (set) => ({ value: 0, setValue: (value) => set({ value }) }),
    { name, partialize: ({ value }) => ({ value }) },
  );
}

const key = 'test-counter';
const otherKey = 'test-other-counter';
const savedCounter = JSON.stringify({ state: { value: 42 }, version: 0 });

beforeEach(async () => {
  await AsyncStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('coalesces retries and blocks mutations on the failed key until its store state is restored', async () => {
  await AsyncStorage.setItem(key, savedCounter);
  const read = jest.spyOn(AsyncStorage, 'getItem');
  read.mockRejectedValueOnce(new Error('read failed')).mockRejectedValueOnce(new Error('retry failed'));
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const store = createCounter(key);
  await store.persist.rehydrate();
  expect(store.persist.hasHydrated()).toBe(true);
  expect(store.getState().value).toBe(0);
  await store.retryStorageRead();
  expect(lastReadFailed(key)).toBe(true);

  let releaseRead = () => {};
  const pendingRead = new Promise<string>((resolve) => {
    releaseRead = () => resolve(savedCounter);
  });
  read.mockClear().mockReturnValueOnce(pendingRead);
  const retry = store.retryStorageRead();
  expect(store.retryStorageRead()).toBe(retry);
  expect(store.persist.rehydrate()).toBe(retry);
  expect(store.persist.hasHydrated()).toBe(true);

  store.getState().setValue(3);
  store.persist.clearStorage();
  const observed = jest.fn();
  const unsubscribe = store.subscribe(({ value }) => {
    observed(value, lastReadFailed(key));
    void store.persist.getOptions().storage?.setItem(key, { state: { value: 99 }, version: 0 });
    store.persist.clearStorage();
  });

  const other = createCounter(otherKey);
  await other.persist.rehydrate();
  other.getState().setValue(7);
  expect(await AsyncStorage.getItem(otherKey)).toBe(JSON.stringify({ state: { value: 7 }, version: 0 }));
  expect(read.mock.calls.filter(([name]) => name === key)).toHaveLength(1);

  releaseRead();
  await retry;
  unsubscribe();
  expect(observed).toHaveBeenCalledWith(42, true);
  expect(store.getState().value).toBe(42);
  expect(lastReadFailed(key)).toBe(false);
  expect(await AsyncStorage.getItem(key)).toBe(savedCounter);

  store.getState().setValue(43);
  expect(await AsyncStorage.getItem(key)).toBe(JSON.stringify({ state: { value: 43 }, version: 0 }));
  store.persist.clearStorage();
  expect(await AsyncStorage.getItem(key)).toBeNull();
});

it('waits for native writes already started before reading the same key again', async () => {
  const store = createCounter(key);
  await store.persist.rehydrate();
  const read = jest.spyOn(AsyncStorage, 'getItem');
  read.mockClear();
  let releaseWrite = () => {};
  const write = AsyncStorage.setItem.bind(AsyncStorage);
  jest.spyOn(AsyncStorage, 'setItem').mockImplementationOnce(
    (name, value) => new Promise<void>((resolve, reject) => {
      releaseWrite = () => { void write(name, value).then(resolve, reject); };
    }),
  );

  store.getState().setValue(5);
  const hydration = store.persist.rehydrate();
  await Promise.resolve();
  expect(read).not.toHaveBeenCalled();

  releaseWrite();
  await hydration;
  expect(read).toHaveBeenCalledWith(key);
  expect(store.getState().value).toBe(5);
});

it('persists a healthy early mutation using the merged state with stored legacy fields', async () => {
  let releaseRead = () => {};
  const raw = JSON.stringify({ state: { label: 'stored' }, version: 0 });
  await AsyncStorage.setItem(key, raw);
  jest.spyOn(AsyncStorage, 'getItem').mockReturnValueOnce(new Promise((resolve) => {
    releaseRead = () => resolve(raw);
  }));
  const write = jest.spyOn(AsyncStorage, 'setItem');
  write.mockClear();
  const store = createSafelyPersistedStore<{ value: number; label: string }>()(
    () => ({ value: 0, label: 'default' }),
    { name: key },
  );

  store.setState({ value: 8 });
  expect(write).not.toHaveBeenCalled();
  releaseRead();
  await store.persist.rehydrate();

  expect(store.getState()).toEqual({ value: 8, label: 'stored' });
  expect(await AsyncStorage.getItem(key)).toBe(JSON.stringify({ state: { value: 8, label: 'stored' }, version: 0 }));
});

it('copies unparseable JSON once, rewrites the key, and keeps later writes on disk', async () => {
  const corrupt = '{"state": {value: 1';
  await AsyncStorage.setItem(key, corrupt);
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const copies = async () => (await AsyncStorage.getAllKeys()).filter((name) => name.startsWith(`${key}:corrupt:`));

  const first = createCounter(key);
  await first.persist.rehydrate();
  expect(first.getState().value).toBe(0);
  await new Promise<void>((resolve) => setImmediate(resolve));
  expect(await copies()).toHaveLength(1);
  const [copy] = await copies();
  expect(await AsyncStorage.getItem(copy)).toBe(corrupt);

  // Next launch: the key was rewritten with valid JSON, so nothing is copied again.
  const restarted = createCounter(key);
  await restarted.persist.rehydrate();
  expect(await copies()).toHaveLength(1);

  restarted.getState().setValue(9);
  expect(await AsyncStorage.getItem(key)).toBe(JSON.stringify({ state: { value: 9 }, version: 0 }));
  warn.mockRestore();
});

it('treats an empty stored string as an empty read: no copy, no warning, writes still work', async () => {
  await AsyncStorage.setItem(key, '');
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const store = createCounter(key);
  await store.persist.rehydrate();

  expect(store.persist.hasHydrated()).toBe(true);
  expect(store.getState().value).toBe(0);
  expect((await AsyncStorage.getAllKeys()).filter((name) => name.startsWith(`${key}:corrupt:`))).toHaveLength(0);
  expect(warn).not.toHaveBeenCalled();

  store.getState().setValue(4);
  expect(await AsyncStorage.getItem(key)).toBe(JSON.stringify({ state: { value: 4 }, version: 0 }));
  warn.mockRestore();
});

it('prunes legacy backups at startup and retains just the last raw value after repeated corruption', async () => {
  const prefix = `${key}:corrupt:`;
  await AsyncStorage.multiSet([
    [`${prefix}9`, 'old'],
    [`${prefix}10`, 'newer'],
    [`${otherKey}:corrupt:9`, 'other'],
    [`${prefix}metadata`, 'unrelated'],
  ]);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const store = createCounter(key);
  await store.waitForHydration();
  expect(await AsyncStorage.getItem(`${prefix}9`)).toBeNull();
  expect(await AsyncStorage.getItem(`${prefix}10`)).toBe('newer');

  for (const timestamp of [50, 51, 51, 49]) {
    jest.spyOn(Date, 'now').mockReturnValue(timestamp);
    const raw = `invalid at ${timestamp}`;
    await AsyncStorage.setItem(key, raw);
    await store.persist.rehydrate();
    const backups = (await AsyncStorage.getAllKeys()).filter((name) => name.startsWith(prefix) && /\d$/.test(name));
    expect(backups).toEqual([`${prefix}${timestamp}`]);
    expect(await AsyncStorage.getItem(backups[0])).toBe(raw);
  }
  expect(await AsyncStorage.getItem(`${otherKey}:corrupt:9`)).toBe('other');
  expect(await AsyncStorage.getItem(`${prefix}metadata`)).toBe('unrelated');
});

it.each(['merge', 'sync migrate', 'async migrate'])('quarantines the exact bytes and releases startup after a failed %s', async (stage) => {
  const raw = '{ "version": 0, "state": { "value": 8 } }';
  await AsyncStorage.setItem(key, raw);
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const fail = (): never => { throw new Error(raw); };
  const failure = stage === 'merge'
    ? { merge: fail }
    : { version: 1, migrate: stage === 'sync migrate' ? fail : async () => fail() };
  const store = createSafelyPersistedStore<{ value: number }>()(() => ({ value: 7 }), { name: key, ...failure });
  const finished = jest.fn();
  store.persist.onFinishHydration(finished);
  await store.waitForHydration();

  expect(finished).toHaveBeenCalledWith({ value: 7 });
  expect(store.persist.hasHydrated()).toBe(true);
  expect(lastReadFailed(key)).toBe(false);
  const [backup] = (await AsyncStorage.getAllKeys()).filter((name) => name.startsWith(`${key}:corrupt:`));
  expect(await AsyncStorage.getItem(backup)).toBe(raw);
  expect(warn).toHaveBeenCalledWith(expect.any(String));
  expect(JSON.parse((await AsyncStorage.getItem(key))!)).toEqual({ version: failure.version ?? 0, state: { value: 7 } });
  store.setState({ value: 9 });
  expect(JSON.parse((await AsyncStorage.getItem(key))!).state.value).toBe(9);
});

it('caps a failing key at three retries, protects its data, and reads it again on the next launch', async () => {
  await AsyncStorage.setItem(key, savedCounter);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const read = jest.spyOn(AsyncStorage, 'getItem');
  for (let attempt = 0; attempt < 4; attempt++) read.mockRejectedValueOnce(new Error('unavailable'));
  read.mockClear();
  const store = createCounter(key);
  await store.waitForHydration();
  for (let attempt = 0; attempt < 5; attempt++) await store.retryStorageRead();
  await store.persist.rehydrate();
  expect(read).toHaveBeenCalledTimes(4);
  expect(store.persist.hasHydrated()).toBe(true);
  expect(lastReadFailed(key)).toBe(true);

  store.getState().setValue(100);
  store.persist.clearStorage();
  await store.persist.getOptions().storage?.removeItem(key);
  expect(await AsyncStorage.getItem(key)).toBe(savedCounter);

  const restarted = createCounter(key);
  await restarted.waitForHydration();
  expect(restarted.getState().value).toBe(42);
  expect(lastReadFailed(key)).toBe(false);
});

it.each(['merge', 'migrate'])('protects a valid primary key when its %s fails and the backup cannot be written', async (stage) => {
  const raw = '{ "state": { "value": 42 }, "version": 0 }';
  await AsyncStorage.setItem(key, raw);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  let rejectBackup!: (reason: Error) => void;
  const backup = new Promise<void>((_, reject) => { rejectBackup = reject; });
  const writes = jest.spyOn(AsyncStorage, 'setItem');
  writes.mockClear().mockReturnValueOnce(backup);
  const removes = jest.spyOn(AsyncStorage, 'removeItem');
  removes.mockClear();
  const fail = (): never => { throw new Error('unsupported payload'); };
  const options = stage === 'merge' ? { merge: fail } : { version: 1, migrate: fail };
  const store = createSafelyPersistedStore<{ value: number }>()(() => ({ value: 0 }), { name: key, ...options });
  const dependentCleanup = jest.fn();
  await new Promise<void>((resolve) => store.persist.onFinishHydration(() => {
    if (!lastReadFailed(key)) dependentCleanup();
    resolve();
  }));
  expect(dependentCleanup).not.toHaveBeenCalled();
  expect(lastReadFailed(key)).toBe(true);
  expect(store.persist.hasHydrated()).toBe(true);
  expect(store.getState().value).toBe(0);
  store.setState({ value: 2 });
  store.persist.clearStorage();
  rejectBackup(new Error('backup unavailable'));
  await store.waitForStorageRecovery();

  store.setState({ value: 8 });
  store.persist.clearStorage();
  expect(lastReadFailed(key)).toBe(true);
  expect(writes.mock.calls).toEqual([[expect.stringMatching(/:corrupt:\d+$/), raw]]);
  expect(removes).not.toHaveBeenCalledWith(key);
  expect(await AsyncStorage.getItem(key)).toBe(raw);

  await store.retryStorageRead();
  expect(lastReadFailed(key)).toBe(false);
  expect(JSON.parse((await AsyncStorage.getItem(key))!).state).toEqual({ value: 8 });
  const [copy] = (await AsyncStorage.getAllKeys()).filter((name) => name.startsWith(`${key}:corrupt:`));
  expect(await AsyncStorage.getItem(copy)).toBe(raw);
});

it.each(['getAllKeys', 'multiRemove'] as const)('does not wait for %s housekeeping to quarantine and resume writes', async (operation) => {
  const oldCopy = `${key}:corrupt:1`;
  await AsyncStorage.multiSet([[oldCopy, 'old'], [key, 'invalid']]);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  const scan = AsyncStorage.getAllKeys.bind(AsyncStorage);
  const remove = AsyncStorage.multiRemove.bind(AsyncStorage);
  const deferred = operation === 'getAllKeys'
    ? jest.spyOn(AsyncStorage, 'getAllKeys').mockImplementationOnce(() => pending.then(() => scan()))
    : jest.spyOn(AsyncStorage, 'multiRemove').mockImplementationOnce((keys) => pending.then(() => remove(keys)));
  deferred.mockClear();
  const store = createCounter(key);
  const finished = jest.fn();
  void store.waitForHydration()?.then(finished);
  try {
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(deferred).toHaveBeenCalled();
    expect(finished).toHaveBeenCalled();
    expect(JSON.parse((await AsyncStorage.getItem(key))!).state.value).toBe(0);
    store.getState().setValue(7);
    expect(JSON.parse((await AsyncStorage.getItem(key))!).state.value).toBe(7);
  } finally {
    release();
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
  expect(await AsyncStorage.getItem(oldCopy)).toBeNull();
});

it('still repairs malformed JSON when its best-effort backup fails', async () => {
  await AsyncStorage.setItem(key, 'invalid');
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('backup unavailable'));
  const store = createCounter(key);
  await store.waitForHydration();
  expect(lastReadFailed(key)).toBe(false);
  expect(JSON.parse((await AsyncStorage.getItem(key))!).state.value).toBe(0);
});

it('keeps a new backup when the clock rolls back to a timestamp already being pruned', async () => {
  const prefix = `${key}:corrupt:`;
  await AsyncStorage.multiSet([[`${prefix}10`, 'old'], [`${prefix}20`, 'newer'], [key, 'invalid']]);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(Date, 'now').mockReturnValue(10);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  const remove = AsyncStorage.multiRemove.bind(AsyncStorage);
  const pruning = jest.spyOn(AsyncStorage, 'multiRemove')
    .mockImplementationOnce((keys) => pending.then(() => remove(keys)));
  pruning.mockClear();
  const store = createCounter(key);
  try {
    await store.waitForHydration();
    expect(pruning).toHaveBeenCalledWith([`${prefix}10`]);
    expect(JSON.parse((await AsyncStorage.getItem(key))!).state.value).toBe(0);
  } finally {
    release();
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
  const backups = (await AsyncStorage.getAllKeys()).filter((name) => name.startsWith(prefix));
  expect(backups).toHaveLength(1);
  expect(await AsyncStorage.getItem(backups[0])).toBe('invalid');
});
