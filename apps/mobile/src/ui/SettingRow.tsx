import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type AccessibilityState } from 'react-native';
import { useTranslation } from 'react-i18next';

import i18n from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

// Settings row (design-spec §4.8): label + optional subtitle on the left, a value text or a
// control (pill / SegmentedControl) on the right.
type SettingRowProps = {
  label: string;
  subtitle?: string;
  // Current choice shown in accent colour; pair with onPress to open an OptionSheet.
  value?: string;
  // Right-side control (pill / StatusPill / SegmentedControl). Leave onPress unset when the
  // control handles its own touches; set it when the whole row should act (e.g. StatusPill toggle).
  trailing?: ReactNode;
  // Makes the whole row (≥ 60 dp) the touch target. Without it the row is a plain View.
  onPress?: () => void;
  // Role of the pressable row: 'switch' for StatusPill rows (§4.10), with accessibilityState.checked.
  accessibilityRole?: 'button' | 'switch';
  accessibilityState?: AccessibilityState;
  // "Cơ bản" group rows are 64 dp tall instead of 60.
  tall?: boolean;
  // Last row of a card list hides its divider.
  divider?: boolean;
  testID?: string;
};

export function SettingRow({
  label,
  subtitle,
  value,
  trailing,
  onPress,
  accessibilityRole = 'button',
  accessibilityState,
  tall = false,
  divider = true,
  testID,
}: SettingRowProps) {
  const theme = useTheme();
  const { t } = useTranslation('common', { i18n });
  const rowStyle = [
    styles.row,
    { minHeight: tall ? 64 : theme.layout.rowMinHeight.settings, gap: theme.space.md },
    divider && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.border.divider },
  ];
  const content = <RowContent label={label} subtitle={subtitle} value={value} trailing={trailing} />;

  if (!onPress) {
    return (
      <View style={rowStyle} testID={testID}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      style={rowStyle}
      onPress={onPress}
      accessibilityRole={accessibilityRole}
      accessibilityState={accessibilityState}
      accessibilityLabel={subtitle ? `${label}, ${subtitle}` : label}
      accessibilityHint={value !== undefined ? t('rowHint', { value }) : undefined}
      testID={testID}
    >
      {content}
    </Pressable>
  );
}

type RowContentProps = Pick<SettingRowProps, 'label' | 'subtitle' | 'value' | 'trailing'>;

function RowContent({ label, subtitle, value, trailing }: RowContentProps) {
  const { colors, type } = useTheme();
  return (
    <>
      <View style={styles.texts}>
        <Text style={[type.bodyL, { color: colors.text.primary }]} numberOfLines={2}>
          {label}
        </Text>
        {subtitle ? <Text style={[type.caption, { color: colors.text.secondary }]}>{subtitle}</Text> : null}
      </View>
      {value !== undefined ? (
        <Text style={[type.body, styles.value, { color: colors.accent.sky }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {trailing}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  texts: { flex: 1, gap: 2 },
  // Values never shrink (§0.8): the left label wraps to 2 lines instead.
  value: { flexShrink: 0 },
});
