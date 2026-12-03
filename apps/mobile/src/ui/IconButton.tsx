import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { withTapGate } from '@/ui/TapGate';
import { useTheme } from '@/theme/ThemeProvider';

// design-spec §4.12 (ĐX): pressed feedback = bg.raised underlay at 60%. Applied to an underlay View,
// not the Pressable, so the icon itself keeps full contrast while pressed.
const PRESSED_UNDERLAY_OPACITY = 0.6;

type IconButtonProps = {
  icon: LucideIcon;
  // Required: every icon-only button must be announced by TalkBack (design-spec §0.6).
  accessibilityLabel: string;
  onPress: () => void;
  // Defaults to icon.nav (24); header "+" uses icon.action (26).
  iconSize?: number;
  // On weather gradients (S2, S8, S9) icons use onWeather.icon instead of text.primary.
  onWeather?: boolean;
  // Destructive actions (S4a delete) use status.danger; ignored when onWeather is set.
  tone?: 'default' | 'danger';
  disabled?: boolean;
  // R-43: this button must never trigger an interstitial (read by withTapGate).
  noInterstitial?: boolean;
  testID?: string;
};

export function IconButton({
  icon: Icon,
  accessibilityLabel,
  onPress,
  iconSize,
  onWeather = false,
  tone = 'default',
  disabled = false,
  noInterstitial = false,
  testID,
}: IconButtonProps) {
  const theme = useTheme();
  const size = theme.layout.headerButton;
  const shape = { width: size, height: size, borderRadius: size / 2 };
  const color = onWeather
    ? theme.colors.onWeather.icon
    : tone === 'danger'
      ? theme.colors.status.danger
      : theme.colors.text.primary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={withTapGate(onPress, noInterstitial)}
      testID={testID}
      style={[styles.base, shape, disabled && { opacity: theme.colors.action.disabledOpacity }]}
    >
      {({ pressed }) => (
        <>
          {pressed ? (
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                shape,
                { backgroundColor: theme.colors.bg.raised, opacity: PRESSED_UNDERLAY_OPACITY },
              ]}
            />
          ) : null}
          <Icon size={iconSize ?? theme.icon.nav} color={color} strokeWidth={theme.icon.strokeWidth} />
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
});
