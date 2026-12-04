// Weather backdrop (R-28, design-spec §3): bundled photo over the gradient fallback, then a theme scrim.
// The gradient stops/glow stay under the photo; the scrim only covers a decoded photo, so a missing or failed
// image leaves the gradient fallback intact. Variant changes crossfade over motion.bg while keeping the outgoing
// layer mounted in place; reduce motion swaps instantly, and the new photo fades in on load.

import { useCallback, useEffect, useRef, useState, type ComponentRef, type PropsWithChildren } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { useTheme } from '../theme/ThemeProvider';
import type { BackdropGlow, BackdropScrim } from '../theme/tokens';
import type { Backdrop } from '../weather/backdrop';
import { BACKDROP_IMAGES } from '../weather/backdropImages';
import { BackdropBlurTargetProvider, type GlassBlurTarget } from './BackdropBlurTarget';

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

type ImageStatus = 'loading' | 'loaded' | 'failed';

function BackdropPhoto({
  variant,
  scrim,
  reduceMotion,
}: {
  variant: Backdrop;
  scrim: BackdropScrim;
  reduceMotion: boolean;
}) {
  const theme = useTheme();
  const [imageStatus, setImageStatus] = useState<ImageStatus>('loading');
  const [imageOpacity] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));

  useEffect(() => {
    if (imageStatus !== 'loaded') return;
    if (reduceMotion) {
      imageOpacity.setValue(1);
      return;
    }
    const [x1, y1, x2, y2] = theme.motion.easingStandard;
    const animation = Animated.timing(imageOpacity, {
      toValue: 1,
      duration: theme.motion.bg,
      easing: Easing.bezier(x1, y1, x2, y2),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) imageOpacity.setValue(1);
    });
    return () => animation.stop();
  }, [imageStatus, imageOpacity, reduceMotion, theme.motion]);

  return (
    <>
      {imageStatus !== 'failed' ? (
        <Animated.Image
          testID={`weather-backdrop-image-${variant}`}
          source={BACKDROP_IMAGES[variant]}
          resizeMode="cover"
          style={[StyleSheet.absoluteFill, { opacity: imageOpacity }]}
          fadeDuration={0}
          pointerEvents="none"
          accessible={false}
          importantForAccessibility="no"
          onLoad={() => setImageStatus('loaded')}
          onError={() => setImageStatus('failed')}
        />
      ) : null}
      {imageStatus === 'loaded' ? (
        <LinearGradient
          testID="weather-backdrop-scrim"
          colors={[scrim.top, scrim.bottom] as [string, string]}
          locations={[0, 1] as [number, number]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
          accessible={false}
          importantForAccessibility="no"
        />
      ) : null}
    </>
  );
}

function BackdropLayer({
  variant,
  kind,
  reduceMotion,
}: {
  variant: Backdrop;
  kind: BackdropKind;
  reduceMotion: boolean;
}) {
  const theme = useTheme();
  const spec = theme.backdrops[kind][variant];
  const scrim = theme.scrim[kind][variant];
  const lastOffset = spec.stops[spec.stops.length - 1].offsetDp;
  const colors = spec.stops.map((stop) => stop.color);
  const locations = spec.stops.map((stop) => stop.offsetDp / lastOffset);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.bg.app }]}>
      <LinearGradient
        testID="weather-backdrop-gradient"
        colors={colors as [string, string, ...string[]]}
        locations={locations as [number, number, ...number[]]}
        style={[styles.gradient, { height: lastOffset }]}
      />
      {spec.glow ? <GlowLayer glow={spec.glow} /> : null}
      <BackdropPhoto variant={variant} scrim={scrim} reduceMotion={reduceMotion} />
    </View>
  );
}

type Layer = { id: number; variant: Backdrop; fade: Animated.Value };

export function WeatherBackdrop({ variant, kind, style, children }: WeatherBackdropProps) {
  const theme = useTheme();
  const reduceMotion = useReduceMotion();
  const [layers, setLayers] = useState<Layer[]>(() => [{ id: 0, variant, fade: new Animated.Value(1) }]);
  const [nextId, setNextId] = useState(1);
  // Android's BlurView needs the BlurTargetView that wraps the photo + scrim (SDK 58). Publish the ref
  // only after the native view exists: a null target would make BlurView fall back to "none" while its
  // tint stays translucent. Before that, glass children use the opaque glass.fallback instead.
  const attachedTarget = useRef<ComponentRef<typeof View> | null>(null);
  const [blurTarget, setBlurTarget] = useState<GlassBlurTarget | undefined>(undefined);
  const attachBlurTarget = useCallback((node: ComponentRef<typeof View> | null) => {
    if (attachedTarget.current === node) return;
    attachedTarget.current = node;
    setBlurTarget(node ? { current: node } : undefined);
  }, []);

  // Adjust state during render (not in an effect) so the new layer's first frame is already at opacity 0,
  // while keeping the outgoing layer's key/parent stable so its decoded photo and scrim stay mounted.
  const currentTop = layers[layers.length - 1];
  if (currentTop.variant !== variant) {
    const incoming: Layer = { id: nextId, variant, fade: new Animated.Value(reduceMotion ? 1 : 0) };
    setLayers(reduceMotion ? [incoming] : [currentTop, incoming]);
    setNextId(nextId + 1);
  }

  useEffect(() => {
    if (layers.length <= 1) return;
    const top = layers[layers.length - 1];
    const [x1, y1, x2, y2] = theme.motion.easingStandard;
    const animation = Animated.timing(top.fade, {
      toValue: 1,
      duration: theme.motion.bg,
      easing: Easing.bezier(x1, y1, x2, y2),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) setLayers((current) => (current[current.length - 1]?.id === top.id ? [top] : current));
    });
    return () => animation.stop();
  }, [layers, theme.motion]);

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.bg.app }, style]}>
      <BlurTargetView
        ref={attachBlurTarget}
        testID="weather-backdrop-blur-target"
        collapsable={false}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      >
        {layers.map((layer) => (
          <Animated.View
            key={layer.id}
            style={[StyleSheet.absoluteFill, { opacity: layer.fade }]}
            testID={`weather-backdrop-layer-${layer.variant}`}
          >
            <BackdropLayer variant={layer.variant} kind={kind} reduceMotion={reduceMotion} />
          </Animated.View>
        ))}
      </BlurTargetView>
      <BackdropBlurTargetProvider value={blurTarget}>{children}</BackdropBlurTargetProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  gradient: { position: 'absolute', top: 0, left: 0, right: 0 },
});
