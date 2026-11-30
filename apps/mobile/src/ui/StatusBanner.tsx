import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

// `offline` = no network; `updateFailed` = server error (429/5xx) while cached data is shown (decision #16).
export type StatusBannerKind = 'offline' | 'updateFailed';

type StatusBannerProps = {
  // Time of the cached data, already formatted with the user's 12h/24h setting (e.g. "10:24").
  updatedTime: string;
  kind?: StatusBannerKind;
};

// Banner shown above cached content when a refresh failed (R-30, design-spec §4.20).
export function StatusBanner({ updatedTime, kind = 'offline' }: StatusBannerProps) {
  const { t } = useTranslation();
  const { colors, radius, type } = useTheme();

  return (
    // accessible: TalkBack reads the banner as one element instead of the dot and text separately.
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.row, { backgroundColor: colors.status.warningContainer, borderRadius: radius.input }]}
    >
      <View
        importantForAccessibility="no"
        style={[styles.dot, { backgroundColor: colors.status.warning }]}
      />
      <Text style={[type.label, styles.text, { color: colors.status.warning }]}>
        {t(`home:${kind}.banner`, { time: updatedTime })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  text: { flexShrink: 1 },
});
