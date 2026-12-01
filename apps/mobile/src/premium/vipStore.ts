// VIP state of this install (R-06, R-45). Starts `unknown`; the last `/v1/me` answer is
// persisted so a cold start without network still knows whether the user is VIP.
import { fetchMe, parseVipInfo, type MeResponse, type VipInfo } from '@/api/me';
import { createSafelyPersistedStore } from '@/storage/safeJsonStorage';

export const VIP_STORAGE_KEY = 'weather-vip';

// `non-vip` = server answered `vip.active=false`. `unknown` = never confirmed, or the cached VIP lapsed.
export type VipStatus = 'unknown' | 'vip' | 'non-vip';

export type PersistedVip = {
  status: VipStatus;
  // Last `vip` object from `/v1/me` (or the verify result); `expiresAt` decides if it still counts.
  vip: VipInfo | null;
  billingRef: string | null;
};

type VipActions = {
  // Calls `/v1/me`. Failure keeps the cached state (or `unknown`); an error is never read as non-vip.
  refresh: () => Promise<void>;
  // Purchase verified by the backend: VIP at once so ads stop, then a refetch for the authoritative state.
  setVipFromVerify: (verified?: Omit<VipInfo, 'active'>) => Promise<void>;
};

// Not persisted. True once this session wrote a fresher state, so a late rehydrate must not replace it.
export type VipState = PersistedVip & VipActions & { writtenThisSession: boolean };

// Bumped by setVipFromVerify. A `/v1/me` request started before a verify may answer "non-vip"
// from before the purchase; its result is dropped so it cannot undo the VIP we just set.
let verifyEpoch = 0;

export const useVipStore = createSafelyPersistedStore<VipState>()(
  (set, get) => ({
    status: 'unknown',
    vip: null,
    billingRef: null,
    writtenThisSession: false,
    refresh: async () => {
      const epochAtStart = verifyEpoch;
      // Wait for the disk copy first so this fresh answer is not overwritten by a slower read.
      await useVipStore.waitForHydration();
      let me: MeResponse;
      try {
        me = await fetchMe();
      } catch (error) {
        console.warn('[vip] /v1/me failed; keeping cached VIP state', error);
        return;
      }
      if (epochAtStart !== verifyEpoch) return;
      set({
        status: me.vip.active ? 'vip' : 'non-vip',
        vip: me.vip,
        billingRef: me.billingRef,
        writtenThisSession: true,
      });
    },
    // Synchronous on purpose: the VIP flag must be set before any ad check can run.
    setVipFromVerify: (verified = {}) => {
      verifyEpoch++;
      set({ status: 'vip', vip: { ...verified, active: true }, writtenThisSession: true });
      return get().refresh();
    },
  }),
  {
    name: VIP_STORAGE_KEY,
    partialize: (state): PersistedVip => ({
      status: state.status,
      vip: state.vip,
      billingRef: state.billingRef,
    }),
    merge: (persisted, current) => {
      // A rehydrate that finishes after this session wrote VIP state must keep that state.
      if (current.writtenThisSession) return current;
      return { ...current, ...readStoredVip(persisted) };
    },
  },
);

// Only known keys are read. Anything malformed falls back to `unknown` / `null`, and a VIP
// without a valid `vip` object is not trusted as VIP.
function readStoredVip(persisted: unknown): PersistedVip {
  const stored = (persisted ?? {}) as Record<string, unknown>;
  const vip = readStoredVipInfo(stored.vip);
  const status = isVipStatus(stored.status) ? stored.status : 'unknown';
  return {
    status: status === 'vip' && vip === null ? 'unknown' : status,
    vip,
    billingRef: typeof stored.billingRef === 'string' ? stored.billingRef : null,
  };
}

// The parser throws on a bad shape; for the cache that just means "no usable VIP info".
function readStoredVipInfo(value: unknown): VipInfo | null {
  try {
    return parseVipInfo(value);
  } catch {
    return null;
  }
}

function isVipStatus(value: unknown): value is VipStatus {
  return value === 'unknown' || value === 'vip' || value === 'non-vip';
}

// Consumers must read VIP status through this selector, never the persisted `status`: a stored
// 'vip' stays 'vip' after its `expiresAt` passes until the next `/v1/me`.
// A VIP whose `expiresAt` has passed is `unknown` (not `non-vip`): the app cannot tell whether
// it lapsed or was renewed until the next `/v1/me`.
export function selectVipStatus(state: Pick<PersistedVip, 'status' | 'vip'>, nowMs = Date.now()): VipStatus {
  if (state.status !== 'vip') return state.status;
  const expiresAtMs = state.vip?.expiresAt === undefined ? undefined : state.vip.expiresAt * 1000;
  if (expiresAtMs !== undefined && expiresAtMs <= nowMs) return 'unknown';
  return 'vip';
}

// Ad placements (R-45). `onboarding-banner` is the only one allowed while status is `unknown`.
export type AdPlacement = 'onboarding-banner' | 'standard';

// VIP → nothing. Non-vip → everything. Unknown → only the onboarding banner. Ad modules call this
// instead of comparing status themselves so the rule lives in one place.
export function selectAdsAllowed(
  state: Pick<PersistedVip, 'status' | 'vip'>,
  placement: AdPlacement,
  nowMs = Date.now(),
): boolean {
  switch (selectVipStatus(state, nowMs)) {
    case 'non-vip':
      return true;
    case 'vip':
      return false;
    case 'unknown':
      return placement === 'onboarding-banner';
  }
}
