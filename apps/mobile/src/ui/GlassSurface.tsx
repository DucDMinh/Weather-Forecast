// CR-014 glass surface (design-spec §4.4b): a BlurView + theme tint + hairline border shared by Card,
// HomeHeader and ScreenHeader. The blur/tint/border layers are decorative: they sit behind the children,
// never receive touches and add no TalkBack node. `blur={false}` swaps them for the opaque fallback tint
// (used by tests and by callers that must avoid the native blur cost).

import { BlurView } from 'expo-blur';
import type { PropsWithChildren } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { useBackdropBlurTarget, type GlassBlurTarget } from './BackdropBlurTarget';

/** Uniform padding or the vertical/horizontal pair used by headers (design-spec §4.2). */
export type GlassPadding = number | { vertical: number; horizontal: number };

export type { GlassBlurTarget };

type GlassSurfaceProps = PropsWithChildren<{
  radius: number;
  padding?: GlassPadding;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  // `false` renders the fallback tint without BlurView; expo-blur exposes no runtime availability check.
  blur?: boolean;
  // Android's dimezis blur needs the BlurTargetView that wraps the content being blurred (SDK 58).
  // Defaults to the ref published by the enclosing WeatherBackdrop; without one we use glass.fallback.
  blurTarget?: GlassBlurTarget;
}>;

function paddingStyle(padding: GlassPadding | undefined): ViewStyle | undefined {
  if (padding === undefined) return undefined;
  if (typeof padding === 'number') return { padding };
  return { paddingVertical: padding.vertical, paddingHorizontal: padding.horizontal };
}

export function GlassSurface({
  radius,
  padding,
  style,
  testID,
  blur = true,
  blurTarget,
  children,
}: GlassSurfaceProps) {
  const { glass, scheme } = useTheme();
  const backdropBlurTarget = useBackdropBlurTarget();
  const target = blurTarget ?? backdropBlurTarget;
  // Android native falls back to "none" when there is no blurTarget, which would leave a translucent
  // BlurView instead of the opaque fallback required by design-spec §4.4b.
  const canBlur = blur && !(Platform.OS === 'android' && !target);

  return (
    <View
      testID={testID}
      style={[
        { borderRadius: radius, borderWidth: 1, borderColor: glass.border },
        paddingStyle(padding),
        style,
        canBlur ? undefined : { backgroundColor: glass.fallback },
      ]}
    >
      {canBlur ? (
        <>
          <BlurView
            testID={testID ? `${testID}-blur` : undefined}
            tint={scheme}
            intensity={glass.blurIntensity}
            blurMethod="dimezisBlurView"
            blurTarget={target}
            style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}
            pointerEvents="none"
            accessible={false}
            importantForAccessibility="no"
          />
          <View
            testID={testID ? `${testID}-tint` : undefined}
            pointerEvents="none"
            accessible={false}
            importantForAccessibility="no"
            style={[StyleSheet.absoluteFill, { borderRadius: radius, backgroundColor: glass.background }]}
          />
        </>
      ) : null}
      {children}
    </View>
  );
}
