import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '../theme/ThemeProvider';

type StatTileProps = {
  label: string;
  // `undefined` = the forecast lacks this field: the tile renders nothing so the grid closes the gap (§4.16).
  value: string | undefined;
  icon?: ReactNode;
  // Lets the parent grid size the tile (2 columns) without a wrapper that would outlive a hidden tile.
  style?: StyleProp<ViewStyle>;
};

export function StatTile({ label, value, icon, style }: StatTileProps) {
  const theme = useTheme();
  if (value === undefined) return null;

  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${value}`}
      style={[
        styles.tile,
        { backgroundColor: theme.colors.bg.surface, borderRadius: theme.radius.tile },
        style,
      ]}
    >
      <View style={styles.labelRow}>
        {icon ? <View importantForAccessibility="no">{icon}</View> : null}
        <Text numberOfLines={2} style={[theme.type.caption, styles.label, { color: theme.colors.text.secondary }]}>
          {label}
        </Text>
      </View>
      <Text style={[theme.type.titleS, { color: theme.colors.text.primary }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { paddingVertical: 12, paddingHorizontal: 14, gap: 4 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { flexShrink: 1 },
});
