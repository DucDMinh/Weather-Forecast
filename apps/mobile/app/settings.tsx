import { Stack } from 'expo-router';

import { SettingsScreen } from '@/features/settings/SettingsScreen';

// S6 draws its own ScreenHeader, so the Stack header is hidden.
export default function SettingsRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <SettingsScreen />
    </>
  );
}
