import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { SkeletonBlock } from '@/ui/Skeleton';

type PlanCardProps = {
  title: string;
  // Undefined while Play prices are still loading: the price line shows a skeleton instead.
  priceLabel?: string;
  note: string;
  badge?: string;
  selected: boolean;
  chooseLabel: string;
  onSelect: () => void;
  testID?: string;
};

// design-spec §4.26. Selected = 2 dp Sky border; unselected = 1 dp divider border.
export function PlanCard({ title, priceLabel, note, badge, selected, chooseLabel, onSelect, testID }: PlanCardProps) {
  const theme = useTheme();
  const accessibilityLabel = priceLabel ? `${title}, ${priceLabel}, ${note}` : title;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={accessibilityLabel}
      onPress={onSelect}
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.bg.surface,
          borderColor: selected ? theme.colors.border.selected : theme.colors.border.divider,
          borderWidth: selected ? 2 : 1,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <Text style={[theme.type.titleS, { color: theme.colors.text.primary, fontWeight: '700' }]}>{title}</Text>
        {badge ? (
          <View style={[styles.badge, { backgroundColor: theme.colors.status.successContainer }]}>
            <Text style={[theme.type.micro, { color: theme.colors.status.successOnContainer }]}>{badge}</Text>
          </View>
        ) : null}
      </View>
      {priceLabel ? (
        <Text style={[theme.type.bodyS, { color: theme.colors.text.secondaryStrong, marginTop: theme.space.xs }]}>
          {priceLabel}
        </Text>
      ) : (
        <SkeletonBlock height={14} width={140} radius={4} style={styles.priceSkeleton} />
      )}
      <View style={styles.noteRow}>
        <Text style={[theme.type.caption, styles.noteText, { color: theme.colors.text.secondary }]}>{note}</Text>
        {selected ? null : (
          <Text style={[theme.type.label, { color: theme.colors.accent.sky }]}>{chooseLabel}</Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: 16, minHeight: 44 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  priceSkeleton: { marginTop: 4 },
  noteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 6 },
  noteText: { flex: 1 },
});
