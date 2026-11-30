import { Stack } from 'expo-router';

import { HourlyDetailScreen } from '@/features/detail/HourlyDetailScreen';

// S8 draws its own ScreenHeader on the weather gradient, so the Stack header is hidden.
export default function HourlyRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <HourlyDetailScreen />
    </>
  );
}
