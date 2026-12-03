// Paywall dismissals without purchase (R-43). Kept on this device; cleared once the user is VIP.
// Three dismissals switch the app into "ads user" mode (every tap triggers, shorter gap).
import { createSafelyPersistedStore } from '@/storage/safeJsonStorage';

export const DISMISSALS_STORAGE_KEY = 'weather-ad-dismissals';

type DismissalsState = {
  // What the app shows: stored count + this session's increments (or 0 after a reset this session).
  paywallDismissalsWithoutPurchase: number;
  // Not persisted: increments made this session. Kept apart so a rehydrate can add them to the stored count.
  sessionDelta: number;
  // Not persisted: true once this session reset the count, so a late rehydrate must not bring the old count back.
  resetThisSession: boolean;
  increment: () => void;
  reset: () => void;
};

// Anything that is not a non-negative integer counts as "no dismissals" rather than as a trusted value.
function readStoredCount(persisted: unknown): number {
  const count = (persisted as { paywallDismissalsWithoutPurchase?: unknown } | null | undefined)
    ?.paywallDismissalsWithoutPurchase;
  return typeof count === 'number' && Number.isInteger(count) && count >= 0 ? count : 0;
}

export const useDismissalsStore = createSafelyPersistedStore<DismissalsState>()(
  (set) => ({
    paywallDismissalsWithoutPurchase: 0,
    sessionDelta: 0,
    resetThisSession: false,
    increment: () =>
      set((state) => ({
        paywallDismissalsWithoutPurchase: state.paywallDismissalsWithoutPurchase + 1,
        sessionDelta: state.sessionDelta + 1,
      })),
    reset: () => set({ paywallDismissalsWithoutPurchase: 0, sessionDelta: 0, resetThisSession: true }),
  }),
  {
    name: DISMISSALS_STORAGE_KEY,
    partialize: (state) => ({ paywallDismissalsWithoutPurchase: state.paywallDismissalsWithoutPurchase }),
    merge: (persisted, current) => {
      if (current.resetThisSession) return current;
      // Writes are blocked while the read has failed, so the stored count has never included this session's
      // increments; adding the delta once is therefore exact.
      return {
        ...current,
        paywallDismissalsWithoutPurchase: readStoredCount(persisted) + current.sessionDelta,
      };
    },
  },
);
