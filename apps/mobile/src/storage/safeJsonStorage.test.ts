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
