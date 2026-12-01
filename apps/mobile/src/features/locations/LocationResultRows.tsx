import { ChevronRight, Plus } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { City } from '@/api/geo';
import { useTheme } from '@/theme/ThemeProvider';

export const LOCATION_RESULT_ROW_HEIGHT = 56;
const ADD_BUTTON_SIZE = 44;

export function CountryRow({ name, onPress }: { name: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={onPress} style={styles.row}>
      <Text style={[theme.type.bodyL, styles.rowText, { color: theme.colors.text.primary }]}>{name}</Text>
      <ChevronRight size={16} color={theme.colors.text.secondary} strokeWidth={theme.icon.strokeWidth} />
    </Pressable>
  );
}

export function CityRow({ city, subtitle, onAdd }: { city: City; subtitle?: string; onAdd: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation('addLocation');
  const label = t('addCity', { name: city.name });
  return (
    // One focusable element per row for TalkBack: the row is the "Add {name}" button and the
    // "+" is only its visual affordance (pressing it presses the row).
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onAdd} style={styles.row}>
      <View style={styles.rowText}>
        <Text style={[theme.type.bodyL, { color: theme.colors.text.primary }]}>{city.name}</Text>
        {subtitle ? (
          <Text style={[theme.type.caption, { color: theme.colors.text.secondary }]}>{subtitle}</Text>
        ) : null}
      </View>
      <View importantForAccessibility="no-hide-descendants" style={styles.addButton}>
        <Plus size={theme.icon.sm} color={theme.colors.accent.sky} strokeWidth={theme.icon.strokeWidth} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: LOCATION_RESULT_ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowText: { flex: 1 },
  addButton: { width: ADD_BUTTON_SIZE, height: ADD_BUTTON_SIZE, alignItems: 'center', justifyContent: 'center' },
});
