import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

const DIVIDER_WIDTH = 1;

type BannerSlotProps = PropsWithChildren<{
  // 0 until the first onAdLoaded (R-41): the slot never reserves space for an ad that has not
  // loaded, so content does not jump. The demo has no ad SDK, so it always stays 0.
  adHeight?: number;
  // Paywall / consent / keyboard / full-screen ad: shrink to 0 but keep the children mounted,
  // because unmounting would tear down the native ad view (design-spec §4.21).
  collapsed?: boolean;
  // Safe-area bottom inset (design-spec §0.4): always reserved so the gesture bar never covers
  // content. It is not ad space, so it does not count as the R-41 reservation.
  bottomInset?: number;
}>;

// Root-level, bottom-fixed ad area (design-spec §4.21). Calls no SDK: BannerHost passes the real
// banner as children and drives adHeight/collapsed/bottomInset.
export function BannerSlot({ adHeight = 0, collapsed = false, bottomInset = 0, children }: BannerSlotProps) {
  const { colors } = useTheme();
  const visible = !collapsed && adHeight > 0;

  // Two stacked areas: the ad area clips the ad to 0 dp while collapsed, and the spacer below keeps
  // the inset. Without the split, a collapsed 50 dp ad would still show through the inset band.
  return (
    <View
      testID="banner-slot"
      style={[
        styles.slot,
        {
          height: (visible ? adHeight + DIVIDER_WIDTH : 0) + bottomInset,
          borderTopWidth: visible ? DIVIDER_WIDTH : 0,
          backgroundColor: colors.bg.banner,
          borderTopColor: colors.border.divider,
        },
      ]}
    >
      <View testID="banner-ad-area" style={[styles.adArea, { height: visible ? adHeight : 0 }]}>
        {children}
      </View>
      <View style={{ height: bottomInset }} />
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { overflow: 'hidden' },
  adArea: { overflow: 'hidden' },
});
