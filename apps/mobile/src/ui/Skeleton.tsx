import { useEffect, useState, type PropsWithChildren } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { motion } from '@/theme/tokens';

// null = OS has not answered yet. The pulse only starts on an explicit `false`, so a
// reduce-motion user never sees a single animated frame (design-tokens §7).
function useReduceMotion(): boolean | null {
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(
      (enabled) => mounted && setReduceMotion(enabled),
      // Unknown preference: stay static rather than risk animating for someone who opted out.
      () => mounted && setReduceMotion(true),
    );
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}

// Opacity 1 -> skeletonMinOpacity -> 1 over motion.skeletonPulse ms, looped; constant 1 under reduce motion.
function usePulseOpacity(): Animated.Value {
  const reduceMotion = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (reduceMotion !== false) {
      opacity.setValue(1);
      return;
    }
    const half = motion.skeletonPulse / 2;
    const easing = Easing.bezier(...motion.easingStandard);
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: motion.skeletonMinOpacity, duration: half, easing, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: half, easing, useNativeDriver: true }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [reduceMotion, opacity]);

  return opacity;
}

type SkeletonProps = PropsWithChildren<{
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}>;

// Loading container (design-spec §4.28): one pulse for all its blocks, read by TalkBack as a single busy element.
export function Skeleton({ children, style, accessibilityLabel }: SkeletonProps) {
  const { t } = useTranslation();
  const opacity = usePulseOpacity();

  return (
    <Animated.View
      accessible
      accessibilityLabel={accessibilityLabel ?? t('common:loadingWeather')}
      accessibilityState={{ busy: true }}
      style={[style, { opacity }]}
    >
      {children}
    </Animated.View>
  );
}

type SkeletonBlockProps = {
  // Match the real component's size and radius so nothing jumps when data arrives.
  height: number;
  width?: DimensionValue;
  radius?: number;
  style?: StyleProp<ViewStyle>;
};

export function SkeletonBlock({ height, width = '100%', radius = 0, style }: SkeletonBlockProps) {
  const { colors } = useTheme();

  return (
    <View style={[{ width, height, borderRadius: radius, backgroundColor: colors.bg.skeleton }, style]} />
  );
}
