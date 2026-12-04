// CR-014: on Android expo-blur only blurs the native view passed through `BlurView.blurTarget`
// (SDK 58). WeatherBackdrop publishes the ref of its single BlurTargetView here so every glass
// child under the backdrop picks it up without prop-drilling through the screen trees.
import { createContext, useContext, type ComponentRef, type RefObject } from 'react';
import type { View } from 'react-native';

export type GlassBlurTarget = RefObject<ComponentRef<typeof View> | null>;

const BackdropBlurTargetContext = createContext<GlassBlurTarget | undefined>(undefined);

export const BackdropBlurTargetProvider = BackdropBlurTargetContext.Provider;

/** `undefined` until the backdrop's BlurTargetView has mounted (Android then uses the fallback). */
export function useBackdropBlurTarget(): GlassBlurTarget | undefined {
  return useContext(BackdropBlurTargetContext);
}
