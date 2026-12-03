import { maybeShowThen } from '@/ads/interstitial';

// Wraps a button press so an interstitial may show before the press runs (R-43, ads users only).
// Buttons that must never trigger an ad (purchase, restore, permission, rate, share) pass `noInterstitial`.
export function withTapGate(onPress: () => void, noInterstitial = false): () => void {
  return () => maybeShowThen({ kind: 'tap', noInterstitial }, onPress);
}
