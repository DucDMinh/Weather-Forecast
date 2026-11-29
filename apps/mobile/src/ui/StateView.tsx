import type { ComponentType, PropsWithChildren } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

const ICON_CIRCLE_SIZE = 112;
const ICON_SIZE = 32;
const RETRY_BUTTON_HEIGHT = 56;

// Any lucide-react-native icon fits this shape; kept structural so this file has no runtime icon dependency.
type StateIcon = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

type StateViewProps = PropsWithChildren<{
  icon: StateIcon;
  iconTone?: 'sky' | 'violet';
  overline?: string;
  title: string;
  description: string;
  // Omit for an empty state without an action; children render between description and button.
  onRetry?: () => void;
}>;

// Empty / error state (design-spec §4.27; used by S10b, S11).
export function StateView({
  icon: Icon,
  iconTone = 'sky',
  overline,
  title,
  description,
  onRetry,
  children,
}: StateViewProps) {
  const { t } = useTranslation();
  const { colors, type, icon } = useTheme();

  return (
    <View accessibilityLiveRegion="polite" style={styles.container}>
      <View
        importantForAccessibility="no-hide-descendants"
        style={[styles.iconCircle, { backgroundColor: colors.bg.raised }]}
      >
        <Icon size={ICON_SIZE} color={colors.accent[iconTone]} strokeWidth={icon.strokeWidth} />
      </View>
      {overline ? (
        <Text style={[type.overline, { color: colors.status.warning }]}>{overline}</Text>
      ) : null}
      <Text accessibilityRole="header" style={[type.headline, styles.centered, { color: colors.text.primary }]}>
        {title}
      </Text>
      <Text style={[type.bodyS, styles.centered, { color: colors.text.secondary }]}>{description}</Text>
      {children}
      {onRetry ? <RetryButton label={t('common:retry')} onPress={onRetry} /> : null}
    </View>
  );
}

function RetryButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors, type, radius } = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.retry,
        {
          borderRadius: radius.pill,
          backgroundColor: pressed ? colors.action.primaryPressed : colors.action.primary,
        },
      ]}
    >
      <Text style={[type.bodyL, styles.retryLabel, { color: colors.text.onPrimary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: 16, padding: 20 },
  iconCircle: {
    width: ICON_CIRCLE_SIZE,
    height: ICON_CIRCLE_SIZE,
    borderRadius: ICON_CIRCLE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centered: { textAlign: 'center' },
  retry: {
    alignSelf: 'stretch',
    minHeight: RETRY_BUTTON_HEIGHT,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryLabel: { fontWeight: '500' },
});
