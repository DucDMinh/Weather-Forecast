import { Stack } from 'expo-router';

import { LocationsScreen } from '@/features/locations/LocationsScreen';

// S4 draws its own ScreenHeader (edit + locate actions), so the Stack header is hidden.
export default function LocationsRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <LocationsScreen />
    </>
  );
}
