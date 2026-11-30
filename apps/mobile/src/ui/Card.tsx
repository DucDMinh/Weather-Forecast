import type { PropsWithChildren } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

type CardProps = PropsWithChildren<{
  // `list` = 4/16 for cards holding divided rows; `content` = 20 for free-form content (design-spec §4.4).
  padding?: 'list' | 'content';
  // Card sitting directly on a weather gradient (e.g. selected day card) uses the translucent surface.
  overlay?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}>;

// Do not nest a Card inside another Card (design-spec §4.4).
export function Card({ padding = 'content', overlay = false, style, testID, children }: CardProps) {
  const theme = useTheme();
  const paddingStyle: ViewStyle =
    padding === 'list'
      ? { paddingVertical: theme.space.xs, paddingHorizontal: theme.space.lg }
      : { padding: theme.space.xl };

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
