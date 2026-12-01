import AsyncStorage from '@react-native-async-storage/async-storage';

import { fetchMe, type MeResponse } from '@/api/me';
import { ApiError } from '@/api/client';

import { selectAdsAllowed, selectVipStatus, useVipStore, VIP_STORAGE_KEY } from './vipStore';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-crypto', () => ({ randomUUID: jest.fn(() => 'install-1') }));

jest.mock('@/api/me', () => ({ ...jest.requireActual('@/api/me'), fetchMe: jest.fn() }));

const fetchMeMock = jest.mocked(fetchMe);

const ACTIVE_ME: MeResponse = {
  vip: { active: true, productId: 'yearly', expiresAt: 2_000_000_000, willRenew: true },
  billingRef: 'ref-1',
};
const INACTIVE_ME: MeResponse = { vip: { active: false }, billingRef: 'ref-1' };

async function readStoredState(): Promise<Record<string, unknown>> {
  const raw = await AsyncStorage.getItem(VIP_STORAGE_KEY);
  return JSON.parse(raw ?? '{}').state;
}

// Lets the store wait for hydration (a microtask) before it calls fetchMe.
const flushMicrotasks = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

beforeEach(async () => {
  await AsyncStorage.clear();
  fetchMeMock.mockReset();
  useVipStore.setState(useVipStore.getInitialState(), true);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('vip ads gating', () => {
  it('starts unknown: no ads except the onboarding banner', () => {
    const state = useVipStore.getState();
    expect(state.status).toBe('unknown');
    expect(selectAdsAllowed(state, 'onboarding-banner')).toBe(true);
    expect(selectAdsAllowed(state, 'standard')).toBe(false);
  });

  it('non-vip allows every placement', () => {
    useVipStore.setState({ status: 'non-vip', vip: { active: false } });
    const state = useVipStore.getState();
    expect(selectAdsAllowed(state, 'standard')).toBe(true);
    expect(selectAdsAllowed(state, 'onboarding-banner')).toBe(true);
  });

  it('vip blocks every placement, including the onboarding banner', () => {
    useVipStore.setState({ status: 'vip', vip: { active: true } });
    const state = useVipStore.getState();
    expect(selectAdsAllowed(state, 'standard')).toBe(false);
    expect(selectAdsAllowed(state, 'onboarding-banner')).toBe(false);
  });

  it('a cached VIP whose expiresAt is in the past is not VIP', () => {
    const expiredSeconds = 1_000;
    const state = { status: 'vip' as const, vip: { active: true, expiresAt: expiredSeconds } };
    const nowMs = expiredSeconds * 1000 + 1;
    expect(selectVipStatus(state, nowMs)).toBe('unknown');
    expect(selectAdsAllowed(state, 'standard', nowMs)).toBe(false);
    expect(selectAdsAllowed(state, 'onboarding-banner', nowMs)).toBe(true);
  });

  it('a VIP still before expiresAt stays VIP', () => {
    const state = { status: 'vip' as const, vip: { active: true, expiresAt: 2_000 } };
    expect(selectVipStatus(state, 1_999_999)).toBe('vip');
  });
});

describe('vip store refresh', () => {
  it('success sets vip or non-vip from the server answer and stores billingRef', async () => {
    fetchMeMock.mockResolvedValueOnce(ACTIVE_ME);
    await useVipStore.getState().refresh();
    expect(useVipStore.getState()).toMatchObject({ status: 'vip', vip: ACTIVE_ME.vip, billingRef: 'ref-1' });

    fetchMeMock.mockResolvedValueOnce(INACTIVE_ME);
    await useVipStore.getState().refresh();
    expect(useVipStore.getState().status).toBe('non-vip');
  });

  it('a failed refresh from unknown stays unknown (error is never read as non-vip)', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    fetchMeMock.mockRejectedValueOnce(new ApiError({ kind: 'offline' }));
    await useVipStore.getState().refresh();
    expect(useVipStore.getState().status).toBe('unknown');
  });

  it('a failed refresh keeps the cached VIP and the cached non-vip state', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    useVipStore.setState({ status: 'vip', vip: ACTIVE_ME.vip, billingRef: 'ref-1' });
    fetchMeMock.mockRejectedValueOnce(new ApiError({ kind: 'server', status: 503, code: 'upstream_unavailable' }));
    await useVipStore.getState().refresh();
    expect(useVipStore.getState()).toMatchObject({ status: 'vip', billingRef: 'ref-1' });

    useVipStore.setState({ status: 'non-vip', vip: { active: false } });
    fetchMeMock.mockRejectedValueOnce(new ApiError({ kind: 'offline' }));
    await useVipStore.getState().refresh();
    expect(useVipStore.getState().status).toBe('non-vip');
  });
});

describe('setVipFromVerify', () => {
  it('sets VIP immediately, then refetches /v1/me', async () => {
    let resolveMe: (me: MeResponse) => void = () => undefined;
    fetchMeMock.mockReturnValueOnce(new Promise<MeResponse>((resolve) => { resolveMe = resolve; }));

    const pending = useVipStore.getState().setVipFromVerify({ productId: 'weekly' });
    expect(useVipStore.getState()).toMatchObject({ status: 'vip', vip: { active: true, productId: 'weekly' } });
    await flushMicrotasks();
    expect(fetchMeMock).toHaveBeenCalledTimes(1);

    resolveMe(ACTIVE_ME);
    await pending;
    expect(useVipStore.getState()).toMatchObject({ status: 'vip', vip: ACTIVE_ME.vip });
  });

  it('the refetch result is authoritative when the server says non-vip', async () => {
    fetchMeMock.mockResolvedValueOnce(INACTIVE_ME);
    await useVipStore.getState().setVipFromVerify();
    expect(useVipStore.getState().status).toBe('non-vip');
  });

  it('a /v1/me started before the verify cannot undo the VIP', async () => {
    let resolveStale: (me: MeResponse) => void = () => undefined;
    fetchMeMock.mockReturnValueOnce(new Promise<MeResponse>((resolve) => { resolveStale = resolve; }));
    const staleRefresh = useVipStore.getState().refresh();

    fetchMeMock.mockResolvedValueOnce(ACTIVE_ME);
    const verified = useVipStore.getState().setVipFromVerify();
    await verified;

    resolveStale(INACTIVE_ME);
    await staleRefresh;
    expect(useVipStore.getState().status).toBe('vip');
  });
});

describe('vip store persistence', () => {
  it('persists status, vip and billingRef to AsyncStorage', async () => {
    fetchMeMock.mockResolvedValueOnce(ACTIVE_ME);
    await useVipStore.getState().refresh();
    expect(await readStoredState()).toEqual({ status: 'vip', vip: ACTIVE_ME.vip, billingRef: 'ref-1' });
  });

  it('rehydrates the cached state on start', async () => {
    await AsyncStorage.setItem(
      VIP_STORAGE_KEY,
      JSON.stringify({ state: { status: 'non-vip', vip: { active: false }, billingRef: 'ref-9' }, version: 0 }),
    );
    await useVipStore.persist.rehydrate();
    expect(useVipStore.getState()).toMatchObject({ status: 'non-vip', billingRef: 'ref-9' });
    expect(typeof useVipStore.getState().refresh).toBe('function');
  });

  it('an unknown persisted status falls back to unknown', async () => {
    await AsyncStorage.setItem(
      VIP_STORAGE_KEY,
      JSON.stringify({ state: { status: 'premium', vip: null, billingRef: null }, version: 0 }),
    );
    await useVipStore.persist.rehydrate();
    expect(useVipStore.getState().status).toBe('unknown');
  });
});

describe('late rehydrate vs state written this session', () => {
  const STALE_NON_VIP = { state: { status: 'non-vip', vip: { active: false }, billingRef: 'old' }, version: 0 };
  // Lets queued AsyncStorage writes settle before reading the persisted copy.
  const flushStorage = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  it('setVipFromVerify before a pending rehydrate keeps vip and persists it', async () => {
    await AsyncStorage.setItem(VIP_STORAGE_KEY, JSON.stringify(STALE_NON_VIP));
    // The verify refetch fails, so only the verify result itself can make the state vip.
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    fetchMeMock.mockRejectedValue(new ApiError({ kind: 'offline' }));

    const hydrating = useVipStore.persist.rehydrate();
    const verified = useVipStore.getState().setVipFromVerify({ productId: 'yearly' });
    expect(useVipStore.getState().status).toBe('vip');

    await Promise.all([hydrating, verified]);
    await flushStorage();
    expect(useVipStore.getState().status).toBe('vip');
    expect(await readStoredState()).toMatchObject({ status: 'vip' });
  });

  it('refresh before a pending rehydrate keeps the fresh /v1/me answer', async () => {
    await AsyncStorage.setItem(VIP_STORAGE_KEY, JSON.stringify(STALE_NON_VIP));
    fetchMeMock.mockResolvedValue(ACTIVE_ME);

    const hydrating = useVipStore.persist.rehydrate();
    const refreshing = useVipStore.getState().refresh();
    await Promise.all([hydrating, refreshing]);
    await flushStorage();
    expect(useVipStore.getState()).toMatchObject({ status: 'vip', billingRef: 'ref-1' });
    expect(await readStoredState()).toMatchObject({ status: 'vip' });
  });
});

describe('rehydrate validates persisted keys', () => {
  it('drops malformed vip and billingRef, and ignores unknown keys', async () => {
    await AsyncStorage.setItem(
      VIP_STORAGE_KEY,
      JSON.stringify({
        state: { status: 'vip', vip: { active: true, expiresAt: '2030' }, billingRef: 42, writtenThisSession: true },
        version: 0,
      }),
    );
    await useVipStore.persist.rehydrate();
    expect(useVipStore.getState()).toMatchObject({ status: 'unknown', vip: null, billingRef: null, writtenThisSession: false });
  });

  it('a vip status without a usable vip object falls back to unknown', async () => {
    await AsyncStorage.setItem(VIP_STORAGE_KEY, JSON.stringify({ state: { status: 'vip', vip: 'junk' }, version: 0 }));
    await useVipStore.persist.rehydrate();
    expect(useVipStore.getState()).toMatchObject({ status: 'unknown', vip: null });
  });

  it('keeps only the known fields of a valid vip', async () => {
    await AsyncStorage.setItem(
      VIP_STORAGE_KEY,
      JSON.stringify({
        state: { status: 'vip', vip: { active: true, expiresAt: 4_102_444_800, junk: 'x' }, billingRef: 'r' },
        version: 0,
      }),
    );
    await useVipStore.persist.rehydrate();
    expect(useVipStore.getState().vip).toEqual({ active: true, expiresAt: 4_102_444_800 });
  });
});
