import AsyncStorage from '@react-native-async-storage/async-storage';

import { DISMISSALS_STORAGE_KEY, useDismissalsStore } from './dismissals';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

async function storedCount(): Promise<number | undefined> {
  const raw = await AsyncStorage.getItem(DISMISSALS_STORAGE_KEY);
  return JSON.parse(raw ?? '{}').state?.paywallDismissalsWithoutPurchase;
}

async function seedStorage(count: number): Promise<void> {
  await AsyncStorage.setItem(DISMISSALS_STORAGE_KEY, JSON.stringify({ state: { paywallDismissalsWithoutPurchase: count }, version: 0 }));
}

beforeEach(async () => {
  jest.restoreAllMocks();
  await AsyncStorage.clear();
  useDismissalsStore.setState({ paywallDismissalsWithoutPurchase: 0, sessionDelta: 0, resetThisSession: false });
});

describe('paywall dismissal counter (R-43)', () => {
  it('counts each dismissal and writes it to the device', async () => {
    useDismissalsStore.getState().increment();
    useDismissalsStore.getState().increment();
    useDismissalsStore.getState().increment();

    expect(useDismissalsStore.getState().paywallDismissalsWithoutPurchase).toBe(3);
    expect(await storedCount()).toBe(3);
  });

  it('restores the stored count on rehydrate', async () => {
    await seedStorage(2);

    await useDismissalsStore.persist.rehydrate();

    expect(useDismissalsStore.getState().paywallDismissalsWithoutPurchase).toBe(2);
  });

  it('reads a malformed stored count as zero instead of trusting it', async () => {
    await AsyncStorage.setItem(DISMISSALS_STORAGE_KEY, JSON.stringify({ state: { paywallDismissalsWithoutPurchase: -4 }, version: 0 }));

    await useDismissalsStore.persist.rehydrate();

    expect(useDismissalsStore.getState().paywallDismissalsWithoutPurchase).toBe(0);
  });

  it('reset clears the count on the device', async () => {
    useDismissalsStore.getState().increment();
    useDismissalsStore.getState().reset();

    expect(useDismissalsStore.getState().paywallDismissalsWithoutPurchase).toBe(0);
    expect(await storedCount()).toBe(0);
  });

  it('after a failed read, two dismissals and a successful retry give the stored count plus both', async () => {
    await seedStorage(1);
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('read failed'));
    await useDismissalsStore.persist.rehydrate();

    useDismissalsStore.getState().increment();
    useDismissalsStore.getState().increment();
    await useDismissalsStore.retryStorageRead();

    expect(useDismissalsStore.getState().paywallDismissalsWithoutPurchase).toBe(3);
    // MINOR-C: the value written to the device is the one the app shows, not only the in-memory count.
    expect(await storedCount()).toBe(3);
  });

  // MINOR-B: the reset happens after the read has failed, so the late successful read is the one under test.
  it('keeps a reset from this session when a late rehydrate finishes after a failed read', async () => {
    await seedStorage(2);
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('read failed'));
    await useDismissalsStore.persist.rehydrate();

    useDismissalsStore.getState().reset();
    await useDismissalsStore.retryStorageRead();

    expect(useDismissalsStore.getState().paywallDismissalsWithoutPurchase).toBe(0);
    expect(await storedCount()).toBe(0);
  });

  it('a reset from this session survives a late rehydrate on a clean read', async () => {
    await seedStorage(2);
    useDismissalsStore.getState().reset();

    await useDismissalsStore.persist.rehydrate();

    expect(useDismissalsStore.getState().paywallDismissalsWithoutPurchase).toBe(0);
  });

  it('does not overwrite the stored count when the read fails', async () => {
    await seedStorage(2);
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    // Only the reads the rehydrate makes fail; restoring the spy would also wipe the AsyncStorage mock.
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('read failed'));

    await useDismissalsStore.persist.rehydrate();
    useDismissalsStore.getState().increment();

    expect(JSON.parse((await AsyncStorage.getItem(DISMISSALS_STORAGE_KEY)) ?? '{}').state).toEqual({
      paywallDismissalsWithoutPurchase: 2,
    });
  });
});
