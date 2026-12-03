import { useCallback, useEffect, useState } from 'react';
import { Keyboard } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname } from 'expo-router';

import { selectVipStatus, useVipStore } from '@/premium/vipStore';
import { useSettingsStore } from '@/settings/store';
import { BannerSlot } from '@/ui/BannerSlot';
import { useUiStore } from '@/ui/uiStore';

import { getAdsConfig } from './adsConfig';
import { useAdsStore } from './adsStore';
import { getBannerPresentation } from './bannerPolicy';
import { dispatchAdEvent } from './adEvents';

// Fallback until the SDK reports a size in onAdLoaded: the standard 320x50 banner (design-spec §4.21).
const STANDARD_BANNER_HEIGHT = 50;
// The SDK reports 50 (phone) or 90 (tablet leader). Anything outside (0, 120] is not a size we can reserve.
const MAX_BANNER_HEIGHT = 120;

function isUsableAdHeight(height: number): boolean {
  return Number.isFinite(height) && height > 0 && height <= MAX_BANNER_HEIGHT;
}

type MaxBannerProps = {
  adUnitId: string;
  autoRefresh: boolean;
  // Same height the slot reserves, so the native view is never taller than its clip area.
  height: number;
  // Called with null on unmount: a remounted view has not loaded yet, so the old height must not reserve space.
  onLoaded: (height: number | null) => void;
};

// Loaded lazily like adsService: the MAX module needs a native dev/store build. This view only
// mounts once adsStore.status is 'ready', so the native module is already initialised.
function MaxBannerView({ adUnitId, autoRefresh, height, onLoaded }: MaxBannerProps) {
  useEffect(() => () => onLoaded(null), [onLoaded]);
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Native module; loaded only after SDK start.
  const { AdView, AdFormat }: typeof import('react-native-applovin-max') = require('react-native-applovin-max');
  return (
    <AdView
      adUnitId={adUnitId}
      adFormat={AdFormat.BANNER}
      autoRefresh={autoRefresh}
      onAdLoaded={(adInfo) => onLoaded(adInfo.size.height)}
      // Dev diagnostics only: tells why no banner shows (no fill, bad unit id, network).
      onAdLoadFailed={(info) => {
        if (__DEV__) console.warn('[ads] banner load failed', info.code, info.message);
      }}
      // Revenue goes through the shared ad-event bus so startAdRevenueTracking handles it like interstitials (R-46).
      onAdRevenuePaid={(adInfo) =>
        dispatchAdEvent({
          type: 'revenuePaid',
          adUnitId: adInfo.adUnitId,
          adFormat: adInfo.adFormat,
          revenue: adInfo.revenue,
          networkName: adInfo.networkName,
          placement: adInfo.placement,
        })
      }
      style={{ width: '100%', height }}
    />
  );
}

// Keyboard open collapses the banner (R-41). Local state only: no store, the flag is not shared.
function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return open;
}

// The one ad banner of the app (R-41), mounted at root. Layout: collapse instead of unmount for
// paywall/consent/keyboard/full-screen ad; unmount the ad view only for VIP or ads off.
export function BannerHost() {
  const insets = useSafeAreaInsets();
  const [loadedAdHeight, setLoadedAdHeight] = useState<number | null>(null);
  const keyboardOpen = useKeyboardOpen();
  const adsStatus = useAdsStore((state) => state.status);
  const fullScreenAdOpen = useAdsStore((state) => state.fullScreenAdShowing);
  const vipStatus = useVipStore(selectVipStatus);
  const onboarding = !useSettingsStore((state) => state.onboardingDone);
  const pathname = usePathname();
  const consentOpen = useUiStore((state) => state.consentOpen);
  const bannerId = getAdsConfig()?.bannerId;

  const presentation = getBannerPresentation({
    adsEnabled: adsStatus === 'ready' && Boolean(bannerId),
    vipStatus,
    onboarding,
    // The paywall is a route (R-41 "collapse on paywall"); the MAX terms flow runs during 'starting'.
    paywallOpen: pathname === '/paywall',
    consentOpen,
    keyboardOpen,
    fullScreenAdOpen,
    loadedAdHeight,
  });

  // Stable callback: MaxBannerView resets it (null) on unmount, and a changing identity would fire that cleanup on every render.
  const acceptLoadedHeight = useCallback((height: number | null): void => {
    if (height === null || isUsableAdHeight(height)) setLoadedAdHeight(height);
  }, []);

  return (
    <BannerSlot
      adHeight={presentation.height}
      collapsed={presentation.state !== 'visible'}
      bottomInset={insets.bottom}
    >
      {presentation.mounted && bannerId ? (
        <MaxBannerView
          adUnitId={bannerId}
          autoRefresh={presentation.autoRefresh}
          height={loadedAdHeight ?? STANDARD_BANNER_HEIGHT}
          onLoaded={acceptLoadedHeight}
        />
      ) : null}
    </BannerSlot>
  );
}
