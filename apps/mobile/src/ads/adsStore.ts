import { AppState } from 'react-native';
import { create } from 'zustand';

export type AdsStatus = 'idle' | 'starting' | 'disabled' | 'ready' | 'failed';
export type ConsentRegion = 'unknown' | 'gdpr' | 'other';

type AdsState = {
  status: AdsStatus;
  consentRegion: ConsentRegion;
  fullScreenAdShowing: boolean;
};

export const useAdsStore = create<AdsState>(() => ({
  status: 'idle',
  consentRegion: 'unknown',
  fullScreenAdShowing: false,
}));

const trackedAds = new Map<string, symbol>();
const RETURN_DELAY_MS = 1_000;
let watching = false;

function updateFullScreenFlag(): void {
  const fullScreenAdShowing = trackedAds.size > 0;
  if (useAdsStore.getState().fullScreenAdShowing !== fullScreenAdShowing) {
    useAdsStore.setState({ fullScreenAdShowing });
  }
}

export function trackFullScreenAd(adUnitId: string): boolean {
  if (trackedAds.has(adUnitId)) return false;
  trackedAds.set(adUnitId, Symbol());
  updateFullScreenFlag();
  return true;
}

export function closeFullScreenAd(adUnitId: string): boolean {
  if (!trackedAds.delete(adUnitId)) return false;
  updateFullScreenFlag();
  return true;
}

export function recoverFullScreenAdsOnReturn(onRecovered: (adUnitId: string) => void): void {
  if (watching) return;
  watching = true;
  let wasAway = AppState.currentState === 'background' || AppState.currentState === 'inactive';
  let timer: ReturnType<typeof setTimeout> | undefined;

  AppState.addEventListener('change', (state) => {
    if (state === 'background' || state === 'inactive') {
      wasAway = true;
      clearTimeout(timer);
      return;
    }
    if (state !== 'active' || !wasAway) return;
    wasAway = false;
    const adsAtReturn = [...trackedAds];
    timer = setTimeout(() => {
      for (const [adUnitId, request] of adsAtReturn) {
        if (trackedAds.get(adUnitId) !== request) continue;
        closeFullScreenAd(adUnitId);
        onRecovered(adUnitId);
      }
    }, RETURN_DELAY_MS);
  });
}
