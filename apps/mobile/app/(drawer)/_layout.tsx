import { Redirect } from 'expo-router';
import { Drawer } from 'expo-router/drawer';

import { selectNeedsLocation, useLocationsStore } from '@/locations/store';
import { DrawerContent } from '@/navigation/DrawerContent';
import { useSettingsStore } from '@/settings/store';
import { useTheme } from '@/theme/ThemeProvider';

// Startup gate (R-20/R-22) + drawer menu shell (R-25). The gate lives here rather than in
// app/index.tsx because Home (app/(drawer)/index.tsx) owns the `/` URL: every visit to `/`,
// cold start included, passes this check. The root layout only mounts it after store hydration.
export default function DrawerLayout() {
  const theme = useTheme();
  const onboardingDone = useSettingsStore((state) => state.onboardingDone);
  const needsLocation = useLocationsStore(selectNeedsLocation);

  if (!onboardingDone) return <Redirect href="/onboarding" />;
  if (needsLocation) return <Redirect href="/add-location" />;

  return (
    <Drawer
      drawerContent={(props) => <DrawerContent {...props} />}
      screenOptions={{
        // Opens only from the ☰ button: an edge swipe would fight the horizontal location pager (design-spec §2).
        swipeEnabled: false,
        overlayColor: theme.colors.bg.scrim,
        drawerStyle: {
          width: theme.layout.drawerWidth,
          backgroundColor: theme.colors.bg.surface,
          borderTopRightRadius: theme.radius.drawer,
          borderBottomRightRadius: theme.radius.drawer,
        },
      }}
    >
      <Drawer.Screen name="index" options={{ title: 'Home' }} />
    </Drawer>
  );
}
