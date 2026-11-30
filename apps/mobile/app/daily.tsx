// Route /daily (S9): connects the selected location's cached weather to DailyDetailScreen.
// Optional `?day=<index>` preselects the day tapped on Home; default is today (0).
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DailyDetailScreen } from '@/features/detail/DailyDetailScreen';
import { selectSelectedLocation, useLocationsStore } from '@/locations/store';
import { useWeatherStore, weatherKey } from '@/weather/store';

function parseDayIndex(day: string | string[] | undefined): number {
  const index = Number(Array.isArray(day) ? day[0] : day);
  return Number.isInteger(index) && index >= 0 ? index : 0;
}

export default function DailyRoute() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const location = useLocationsStore(selectSelectedLocation);
  const weather = useWeatherStore((state) =>
    location ? state.entries[weatherKey(location)]?.cached?.data : undefined,
  );

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      {/* No cached payload (should not happen: S9 opens from Home with data) → header only. */}
      <DailyDetailScreen
        daily={weather?.daily ?? []}
        timezoneOffset={weather?.timezone_offset ?? 0}
        initialDayIndex={parseDayIndex(day)}
        topInset={insets.top}
        onBack={() => router.back()}
      />
    </>
  );
}
