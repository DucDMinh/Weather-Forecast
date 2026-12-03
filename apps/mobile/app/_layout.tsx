// i18n must be initialised before the first screen renders, or labels show raw keys (F12).
import '@/i18n';

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { useAppLanguage, useGpsRefreshOnForeground, usePersistedStoresHydrated } from '@/navigation/appLifecycle';
import { useSettingsStore } from '@/settings/store';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { BannerSlot } from '@/ui/BannerSlot';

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
  const theme = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: theme.colors.bg.app }]}>
      <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ contentStyle: { backgroundColor: theme.colors.bg.app } }}>
        <Stack.Screen name="(drawer)" options={{ headerShown: false }} />
        {/* S7 (R-24): full-screen modal over the drawer; the paywall route is excluded from interstitials. */}
        <Stack.Screen name="paywall" options={{ presentation: 'fullScreenModal', headerShown: false }} />
      </Stack>
      {/* The one ad slot of the app (R-41, design-spec §0.4): fixed below every screen. */}
      <BannerSlot />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
