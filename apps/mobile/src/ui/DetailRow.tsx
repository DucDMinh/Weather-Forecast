// Label + value row of a list card (design-spec §4.7), shared by Home "Details" (S2) and Daily detail (S9).
// The whole row is read by TalkBack as one sentence: "{label}, {value}".
import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

// §4.7 icon-less variant (Daily detail) is 50 dp; no token exists for it, unlike the 52 dp icon row.
const ICONLESS_ROW_MIN_HEIGHT = 50;

export type DetailRowData = { id: string; Icon?: LucideIcon; label: string; value: string };

export function DetailRow({ Icon, label, value, showDivider }: DetailRowData & { showDivider: boolean }) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${value}`}
      style={[
        styles.row,
        { minHeight: Icon ? theme.layout.rowMinHeight.detail : ICONLESS_ROW_MIN_HEIGHT, gap: theme.space.md },
        showDivider && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.border.divider },
      ]}
    >
      {Icon ? (
        <View importantForAccessibility="no" accessibilityElementsHidden style={[styles.iconSlot, { width: theme.icon.md }]}>
          <Icon size={theme.icon.md} color={theme.colors.text.secondary} strokeWidth={theme.icon.strokeWidth} />
        </View>
      ) : null}
      <Text numberOfLines={2} style={[theme.type.body, styles.label, { color: theme.colors.text.secondaryStrong }]}>
        {label}
      </Text>
      <Text style={[theme.type.bodyL, styles.value, { color: theme.colors.text.primary }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  iconSlot: { alignItems: 'center' },
  label: { flex: 1 },
  // Value never shrinks; long translated labels wrap to 2 lines instead (design-spec §0.8).
  value: { flexShrink: 0, fontWeight: '500' },
});
