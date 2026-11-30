// Route / (S2 Home). The drawer opens only from the header ☰ (edge swipe is off, design-spec §1).
import { useNavigation } from 'expo-router';
import type { DrawerNavigationProp } from 'expo-router/drawer';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HomeScreen } from '@/features/home/HomeScreen';

export default function HomeRoute() {
  const navigation = useNavigation<DrawerNavigationProp<Record<string, undefined>>>();
  const insets = useSafeAreaInsets();
  return <HomeScreen topInset={insets.top} onOpenMenu={() => navigation.openDrawer()} />;
}
