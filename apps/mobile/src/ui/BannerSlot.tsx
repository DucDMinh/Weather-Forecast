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
}>;

// Root-level, bottom-fixed ad area (design-spec §4.21). Calls no SDK: layer-8 passes the real
// banner as children and drives adHeight/collapsed.
export function BannerSlot({ adHeight = 0, collapsed = false, children }: BannerSlotProps) {
  const { colors } = useTheme();
  const visible = !collapsed && adHeight > 0;

  return (
    <View
      testID="banner-slot"
      style={[
        styles.slot,
        {
          height: visible ? adHeight + DIVIDER_WIDTH : 0,
          borderTopWidth: visible ? DIVIDER_WIDTH : 0,
          backgroundColor: colors.bg.banner,
          borderTopColor: colors.border.divider,
        },
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { overflow: 'hidden' },
});
