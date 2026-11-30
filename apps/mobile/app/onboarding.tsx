// Route /onboarding (S1 → S1c, R-20): reached from the startup gate in app/(drawer)/_layout.tsx.
import { getLocales } from 'expo-localization';
import { Stack, useIsFocused, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OnboardingScreen } from '@/features/onboarding/OnboardingScreen';

export default function OnboardingRoute() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <OnboardingScreen
        onChooseCity={() => router.push('/add-location')}
        // replace: Back from Home must not reopen onboarding; the gate then shows Home.
        onFinish={() => router.replace('/')}
        deviceRegion={getLocales()[0]?.regionCode}
        topInset={insets.top}
        isFocused={isFocused}
      />
    </>
  );
}
