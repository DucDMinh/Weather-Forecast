// Weather backdrop (R-28): linear gradient + optional radial glow, drawn from theme tokens (token §2, design-spec §3.2).
// Coordinates are dp from the top of the content area; past the last stop the screen shows bg.app.
// A variant change crossfades the new layer over the old one (motion.bg); reduce motion swaps instantly.

import { useEffect, useState, type PropsWithChildren } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { useTheme } from '../theme/ThemeProvider';
import type { BackdropGlow, BackdropSpec } from '../theme/tokens';
import type { Backdrop } from '../weather/backdrop';

/** `home` = full stops + glow; `detail` = compressed 0·320·700 stops, no glow (token §2.2). */
export type BackdropKind = 'home' | 'detail';

type WeatherBackdropProps = PropsWithChildren<{
  variant: Backdrop;
  kind: BackdropKind;
  style?: StyleProp<ViewStyle>;
}>;

function useReduceMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  return reduceMotion;
}

function GlowLayer({ glow }: { glow: BackdropGlow }) {
  const [r, g, b] = glow.rgb;
  const color = `rgb(${r},${g},${b})`;
  // Default objectBoundingBox units: the gradient spans exactly the circle, alpha fades to 0 at its edge.
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height={glow.cyDp + glow.radiusDp} testID="weather-backdrop-glow">
      <Defs>
        <RadialGradient id="weatherGlow">
          <Stop offset="0" stopColor={color} stopOpacity={glow.alpha} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={`${glow.cxRatio * 100}%`} cy={glow.cyDp} r={glow.radiusDp} fill="url(#weatherGlow)" />
    </Svg>
  );
}

function BackdropLayer({ spec, appBackground }: { spec: BackdropSpec; appBackground: string }) {
  const lastOffset = spec.stops[spec.stops.length - 1].offsetDp;
  const colors = spec.stops.map((stop) => stop.color);
  const locations = spec.stops.map((stop) => stop.offsetDp / lastOffset);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: appBackground }]}>
      <LinearGradient
        testID="weather-backdrop-gradient"
        colors={colors as [string, string, ...string[]]}
        locations={locations as [number, number, ...number[]]}
        style={[styles.gradient, { height: lastOffset }]}
      />
      {spec.glow ? <GlowLayer glow={spec.glow} /> : null}
    </View>
  );
}

type Layers = { top: Backdrop; under: Backdrop | null; fade: Animated.Value };

export function WeatherBackdrop({ variant, kind, style, children }: WeatherBackdropProps) {
  const theme = useTheme();
  const reduceMotion = useReduceMotion();
  const [layers, setLayers] = useState<Layers>(() => ({ top: variant, under: null, fade: new Animated.Value(1) }));

  // Adjust state during render (not in an effect) so the new layer's first frame is already at opacity 0.
  if (layers.top !== variant) {
    setLayers(
      reduceMotion
        ? { top: variant, under: null, fade: new Animated.Value(1) }
        : { top: variant, under: layers.top, fade: new Animated.Value(0) },
    );
  }

  useEffect(() => {
    if (layers.under === null) return;
    const [x1, y1, x2, y2] = theme.motion.easingStandard;
    const animation = Animated.timing(layers.fade, {
      toValue: 1,
      duration: theme.motion.bg,
      easing: Easing.bezier(x1, y1, x2, y2),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) setLayers((current) => (current.fade === layers.fade ? { ...current, under: null } : current));
    });
    return () => animation.stop();
  }, [layers, theme.motion]);

  const specs = theme.backdrops[kind];
  return (
    <View style={[styles.root, { backgroundColor: theme.colors.bg.app }, style]}>
      {layers.under ? (
        <View style={StyleSheet.absoluteFill} testID={`weather-backdrop-layer-${layers.under}`}>
          <BackdropLayer spec={specs[layers.under]} appBackground={theme.colors.bg.app} />
        </View>
      ) : null}
      <Animated.View
        style={[StyleSheet.absoluteFill, { opacity: layers.fade }]}
        testID={`weather-backdrop-layer-${layers.top}`}
      >
        <BackdropLayer spec={specs[layers.top]} appBackground={theme.colors.bg.app} />
      </Animated.View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  gradient: { position: 'absolute', top: 0, left: 0, right: 0 },
});
