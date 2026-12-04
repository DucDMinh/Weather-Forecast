import type { PropsWithChildren } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import type { GlassBlurTarget } from './BackdropBlurTarget';
import { GlassSurface } from './GlassSurface';

type CardProps = PropsWithChildren<{
  // `list` = 4/16 for cards holding divided rows; `content` = 20 for free-form content (design-spec §4.4).
  padding?: 'list' | 'content';
  // Card sitting directly on a weather gradient (e.g. selected day card) uses the translucent surface.
  overlay?: boolean;
  // CR-014: weather-content cards sit on the photo backdrop behind a blur + tint surface instead of bg.surface.
  // Glass wins over `overlay`; status containers (AlertCard/StatusBanner/BannerSlot) must not use it.
  glass?: boolean;
  // Android blur target override; defaults to the enclosing WeatherBackdrop's BlurTargetView (CR-014 F1).
  blurTarget?: GlassBlurTarget;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

// Do not nest a Card inside another Card (design-spec §4.4).
export function Card({ padding = 'content', overlay = false, glass = false, blurTarget, style, testID, children }: CardProps) {
  const theme = useTheme();
  const paddingStyle: ViewStyle =
    padding === 'list'
      ? { paddingVertical: theme.space.xs, paddingHorizontal: theme.space.lg }
      : { padding: theme.space.xl };

  if (glass) {
    // Glass keeps the card's radius/padding but drops elevation.card (glass does not cast a strong shadow).
    return (
      <GlassSurface
        radius={theme.radius.card}
        padding={padding === 'list' ? { vertical: theme.space.xs, horizontal: theme.space.lg } : theme.space.xl}
        blurTarget={blurTarget}
        style={style}
        testID={testID}
      >
        {children}
      </GlassSurface>
    );
  }

  return (
    <View
      testID={testID}
      style={[
        {
          backgroundColor: overlay ? theme.colors.bg.surfaceOverlay : theme.colors.bg.surface,
          borderRadius: theme.radius.card,
        },
        theme.elevation.card,
        paddingStyle,
        style,
      ]}
    >
      {children}
    </View>
  );
}

