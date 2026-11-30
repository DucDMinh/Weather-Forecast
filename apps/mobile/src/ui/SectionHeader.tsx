import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

// Link text is 14 dp tall; horizontal hitSlop + min-height container bring it to a ≥44 target (design-spec §5).
const LINK_HIT_SLOP = { left: 12, right: 12 } as const;

type SectionHeaderProps = {
  title: string;
  // `overline` (Settings, Paywall) = small accent label, never has a link.
  variant?: 'section' | 'overline';
  // On weather gradients the title/link use onWeather.* roles.
  onWeather?: boolean;
  // Renders the "More" link only when provided (only hourly/daily blocks have it, R-21).
  onPressMore?: () => void;
  testID?: string;
};

export function SectionHeader({
  title,
  variant = 'section',
  onWeather = false,
  onPressMore,
  testID,
}: SectionHeaderProps) {
  const theme = useTheme();
  const { t } = useTranslation('common');
  const { colors, type } = theme;

  if (variant === 'overline') {
    return (
      <View testID={testID} style={{ marginBottom: theme.space.md }}>
        <Text accessibilityRole="header" style={[type.overline, { color: colors.accent.sky }]}>
          {title}
        </Text>
      </View>
    );
  }

  return (
    <View testID={testID} style={[styles.row, { marginBottom: theme.space.md, gap: theme.space.md }]}>
      <Text
        accessibilityRole="header"
        style={[type.sectionTitle, styles.title, { color: onWeather ? colors.onWeather.primary : colors.text.primary }]}
      >
        {title}
      </Text>
      {onPressMore ? (
        <Pressable
          accessibilityRole="link"
          onPress={onPressMore}
          hitSlop={LINK_HIT_SLOP}
          style={[styles.link, { minHeight: theme.minTouch }]}
        >
          <Text style={[type.bodyS, { color: onWeather ? colors.onWeather.link : colors.accent.sky }]}>
            {t('more')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { flexShrink: 1 },
  link: { justifyContent: 'center' },
});
