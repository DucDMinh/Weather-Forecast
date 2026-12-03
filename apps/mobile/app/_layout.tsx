// i18n must be initialised before the first screen renders, or labels show raw keys (F12).
import '@/i18n';

import { Redirect, Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { BannerHost } from '@/ads/BannerHost';
import { useInterstitialTriggers } from '@/ads/useInterstitialTriggers';
import { useAppLanguage, useGpsRefreshOnForeground, usePersistedStoresHydrated } from '@/navigation/appLifecycle';
import { usePaywallTriggers } from '@/premium/usePaywallTriggers';
import { useForegroundPush } from '@/push/foreground';
import { usePushSync } from '@/push/usePushSync';
import { useSettingsStore } from '@/settings/store';
import { useStartupPaywallExit, useStartupSequence } from '@/startup/startupSequence';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

// Routes an onboarding user may still reach: the onboarding flow itself and its location search.
const BEFORE_ONBOARDING_PATHS = ['/onboarding', '/add-location'];

// Gesture root is required by the drawer navigator in app/(drawer).
export default function RootLayout() {
  const hydrated = usePersistedStoresHydrated();
  const themeMode = useSettingsStore((state) => state.theme);
  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider mode={themeMode}>{hydrated ? <AppShell /> : null}</ThemeProvider>
    </GestureHandlerRootView>
  );
}

// Rendered only after the persisted stores are read, so the startup gate in app/(drawer)/_layout.tsx,
// the language and the GPS refresh all start from the user's real data.
function AppShell() {
  useAppLanguage();
  useGpsRefreshOnForeground();
  useStartupSequence();
  useStartupPaywallExit();
  usePushSync();
  useForegroundPush();
  usePaywallTriggers();
  useInterstitialTriggers();
  const theme = useTheme();
  const onboardingDone = useSettingsStore((state) => state.onboardingDone);
  const pathname = usePathname();
  // Deep links (push taps: /hourly, /daily) reach any route directly, so the onboarding gate runs here
  // too, not only in (drawer)/_layout (decision #33). Checked after every hook so the hook order is fixed.
  if (!onboardingDone && !BEFORE_ONBOARDING_PATHS.some((path) => pathname.startsWith(path))) {
    return <Redirect href="/onboarding" />;
  }
  return (
    <View style={[styles.root, { backgroundColor: theme.colors.bg.app }]}>
      <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ contentStyle: { backgroundColor: theme.colors.bg.app } }}>
        <Stack.Screen name="(drawer)" options={{ headerShown: false }} />
        {/* S7 (R-24): full-screen modal over the drawer; the paywall route is excluded from interstitials. */}
        <Stack.Screen name="paywall" options={{ presentation: 'fullScreenModal', headerShown: false }} />
      </Stack>
      {/* The one ad slot of the app (R-41, design-spec §0.4): fixed below every screen. */}
      <BannerHost />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
