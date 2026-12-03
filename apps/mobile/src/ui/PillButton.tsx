import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { withTapGate } from '@/ui/TapGate';
import { useTheme } from '@/theme/ThemeProvider';
import type { Theme } from '@/theme/tokens';

// design-spec §4.11. Primary: 56 (CTA) / 48 (inside a card). Tonal: 32 visible, hitSlop lifts it to 44.
const PRIMARY_HEIGHT = { cta: 56, card: 48 } as const;
const TONAL_HEIGHT = 32;
const PRIMARY_PADDING_X = 28;
const TONAL_LETTER_SPACING = 0.48;
// Translated labels must stay on one line; they may shrink to 85% before overflowing (design-spec §0.8).
const MIN_FONT_SCALE = 0.85;

type VariantLook = {
  container: ViewStyle;
  pressedBackground: string;
  label: TextStyle;
  spinnerColor: string;
  hitSlop?: { top: number; bottom: number };
};

type PillButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'tonal';
  // Primary only: `cta` = 56 dp full-width call to action, `card` = 48 dp button inside a card.
  size?: 'cta' | 'card';
  // Shows a spinner in place of the label while keeping the button width.
  loading?: boolean;
  disabled?: boolean;
  // R-43: this button must never trigger an interstitial (read by withTapGate).
  noInterstitial?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
  testID?: string;
};

// Static look per variant; only the primary background changes while pressed.
function variantStyles(theme: Theme, variant: 'primary' | 'tonal', size: 'cta' | 'card') {
  const { colors, type } = theme;
  if (variant === 'tonal') {
    const slop = (theme.minTouch - TONAL_HEIGHT) / 2;
    return {
      // minWidth keeps short labels ("MỞ") at a ≥44 wide target; hitSlop covers the height.
      container: {
        height: TONAL_HEIGHT,
        minWidth: theme.minTouch,
        paddingHorizontal: theme.space.md,
        backgroundColor: colors.bg.raised,
      },
      hitSlop: { top: slop, bottom: slop },
      pressedBackground: colors.bg.raised,
      label: { ...type.overline, letterSpacing: TONAL_LETTER_SPACING, textTransform: 'uppercase', color: colors.accent.sky },
      spinnerColor: colors.accent.sky,
    } satisfies VariantLook;
  }
  return {
    container: { height: PRIMARY_HEIGHT[size], paddingHorizontal: PRIMARY_PADDING_X, backgroundColor: colors.action.primary },
    pressedBackground: colors.action.primaryPressed,
    // 17/500 (CTA) or 16/500 (card): bodyL metrics with the medium (500) family from `label`.
    label: {
      ...type.bodyL,
      fontSize: size === 'cta' ? 17 : 16,
      fontWeight: '500',
      fontFamily: type.label.fontFamily,
      color: colors.text.onPrimary,
    },
    spinnerColor: colors.text.onPrimary,
  } satisfies VariantLook;
}

export function PillButton({
  label,
  onPress,
  variant = 'primary',
  size = 'cta',
  loading = false,
  disabled = false,
  noInterstitial = false,
  accessibilityLabel,
  style,
  labelStyle,
  testID,
}: PillButtonProps) {
  const theme = useTheme();
  const inactive = disabled || loading;
  const look = variantStyles(theme, variant, size);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={withTapGate(onPress, noInterstitial)}
      hitSlop={look.hitSlop}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        { borderRadius: theme.radius.pill },
        look.container,
        pressed && { backgroundColor: look.pressedBackground },
        disabled && { opacity: theme.colors.action.disabledOpacity },
        style,
      ]}
    >
      {/* Label stays mounted (hidden) while loading so the button keeps its width. */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={MIN_FONT_SCALE}
        style={[look.label, labelStyle, loading && styles.hidden]}
      >
        {label}
      </Text>
      {loading ? (
        <View style={[StyleSheet.absoluteFill, styles.base]}>
          <ActivityIndicator testID={testID ? `${testID}-spinner` : undefined} color={look.spinnerColor} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  hidden: { opacity: 0 },
});
