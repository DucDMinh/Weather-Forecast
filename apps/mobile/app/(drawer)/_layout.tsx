import { Redirect } from 'expo-router';
import { Drawer } from 'expo-router/drawer';

import { DrawerContent } from '@/navigation/DrawerContent';
import { useSettingsStore } from '@/settings/store';
import { useTheme } from '@/theme/ThemeProvider';

// Startup gate (R-20) + drawer menu shell (R-25). The gate lives here rather than in
// app/index.tsx because Home (app/(drawer)/index.tsx) owns the `/` URL: every visit to `/`,
// cold start included, passes this check. The root layout only mounts it after store hydration.
// No location is NOT a redirect: Home shows S11 so the drawer and Settings stay reachable and
// Back from S5 cannot loop (decision #30).
export default function DrawerLayout() {
  const theme = useTheme();
  const onboardingDone = useSettingsStore((state) => state.onboardingDone);

  if (!onboardingDone) return <Redirect href="/onboarding" />;

  return (
    <Drawer
      drawerContent={(props) => <DrawerContent {...props} />}
      screenOptions={{
        // Opens only from the ☰ button: an edge swipe would fight the horizontal location pager (design-spec §2).
        swipeEnabled: false,
        // Home draws its own header (HomeHeader with ☰); the navigator's default 'Home' bar is off.
        headerShown: false,
        overlayColor: theme.colors.bg.scrim,
        drawerStyle: {
          width: theme.layout.drawerWidth,
          backgroundColor: theme.colors.bg.surface,
          borderTopRightRadius: theme.radius.drawer,
          borderBottomRightRadius: theme.radius.drawer,
        },
      }}
    >
      <Drawer.Screen name="index" />
    </Drawer>
  );
}
