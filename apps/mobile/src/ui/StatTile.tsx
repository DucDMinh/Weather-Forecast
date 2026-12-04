import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '../theme/ThemeProvider';
import { GlassSurface } from './GlassSurface';

type StatTileProps = {
  label: string;
  // `undefined` = the forecast lacks this field: the tile renders nothing so the grid closes the gap (§4.16).
  value: string | undefined;
  icon?: ReactNode;
  // Lets the parent grid size the tile (2 columns) without a wrapper that would outlive a hidden tile.
  style?: StyleProp<ViewStyle>;
  // CR-014: S8 detail tiles sit on the photo backdrop and use the glass surface like their cards.
  glass?: boolean;
  testID?: string;
};

const TILE_PADDING = { vertical: 12, horizontal: 14 } as const;

export function StatTile({ label, value, icon, style, glass = false, testID }: StatTileProps) {
  const theme = useTheme();
  if (value === undefined) return null;

  const content = (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={styles.body}>
      <View style={styles.labelRow}>
        {icon ? <View importantForAccessibility="no">{icon}</View> : null}
        <Text numberOfLines={2} style={[theme.type.caption, styles.label, { color: theme.colors.text.secondary }]}>
          {label}
        </Text>
      </View>
      <Text style={[theme.type.titleS, { color: theme.colors.text.primary }]}>{value}</Text>
    </View>
  );

  if (glass) {
    return (
      <GlassSurface
        radius={theme.radius.tile}
        padding={TILE_PADDING}
        style={style}
        testID={testID}
      >
        {content}
      </GlassSurface>
    );
  }

  return (
    <View
      testID={testID}
      style={[
        styles.tile,
        { backgroundColor: theme.colors.bg.surface, borderRadius: theme.radius.tile },
        style,
      ]}
    >
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { paddingVertical: TILE_PADDING.vertical, paddingHorizontal: TILE_PADDING.horizontal },
  body: { gap: 4 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { flexShrink: 1 },
});
