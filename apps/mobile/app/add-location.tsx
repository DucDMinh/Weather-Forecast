// Route /add-location (S5): opened from Home "+", Locations, or Onboarding. After a city
// is added we go back to whichever screen opened it (Onboarding included, design-spec S5).
import { getLocales } from 'expo-localization';
import { Stack, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddLocationScreen } from '@/features/locations/AddLocationScreen';

export default function AddLocationRoute() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  // With no location at all S5 can be the first screen (R-22): nothing to go back to → Home.
  const leave = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <AddLocationScreen
        onBack={leave}
        onLocationAdded={leave}
        deviceCountry={getLocales()[0]?.regionCode}
        topInset={insets.top}
      />
    </>
  );
}
