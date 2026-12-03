// Home (design-spec S2, S11 — R-21, R-22, R-31): horizontal pager with one page per location
// (GPS first, then saved), kept in sync with the selected location of the locations store.
// Without any location it shows S11 instead of redirecting (decision #30).
import { useRouter } from 'expo-router';
import { MapPin, Menu, Plus } from 'lucide-react-native';
import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View } from 'react-native';
import PagerView, { type PagerViewOnPageSelectedEvent } from 'react-native-pager-view';

import { enableGps } from '@/features/locations/LocationsScreen';
import {
  selectHomeLocations,
  selectSelectedLocation,
  useLocationsStore,
  type HomeLocation,
} from '@/locations/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { IconButton } from '@/ui/IconButton';
import { PillButton } from '@/ui/PillButton';
import { StateView } from '@/ui/StateView';

import { LocationPage } from './LocationPage';
import { useAutoRefresh } from './useAutoRefresh';

type HomeScreenProps = {
  topInset: number;
  onOpenMenu: () => void;
};

export function HomeScreen({ topInset, onOpenMenu }: HomeScreenProps) {
  const router = useRouter();
  const pages = useLocationsStore(selectHomeLocations);
  const selected = useLocationsStore(selectSelectedLocation);
  // Only the page being viewed is loaded: N saved cities must not fire N requests at launch.
  useAutoRefresh(selected);
  const addLocation = () => router.push('/add-location');

  if (selected === null) {
    return <NoLocationView topInset={topInset} onOpenMenu={onOpenMenu} onAddLocation={addLocation} />;
  }
  return (
    <LocationPager
      pages={pages}
      selected={selected}
      topInset={topInset}
      onOpenMenu={onOpenMenu}
      onAddLocation={addLocation}
    />
  );
}

type LocationPagerProps = {
  pages: HomeLocation[];
  selected: HomeLocation;
  topInset: number;
  onOpenMenu: () => void;
  onAddLocation: () => void;
};

function LocationPager({ pages, selected, topInset, onOpenMenu, onAddLocation }: LocationPagerProps) {
  const { t } = useTranslation();
  const pagerRef = useRef<PagerView>(null);
  const selectedIndex = Math.max(0, pages.findIndex((page) => page.id === selected.id));
  const shownIndex = useRef(selectedIndex);

  // Selection changed outside the pager (card picked in S4, a location removed): follow it.
  useEffect(() => {
    if (shownIndex.current === selectedIndex) return;
    shownIndex.current = selectedIndex;
    pagerRef.current?.setPageWithoutAnimation(selectedIndex);
  }, [selectedIndex]);

  const onPageSelected = (event: PagerViewOnPageSelectedEvent) => {
    const position = event.nativeEvent.position;
    shownIndex.current = position;
    const page = pages[position];
    if (page === undefined || page.id === selected.id) return;
    useLocationsStore.getState().selectLocation(page.id);
    const name = page.name ?? t('locations:currentLocation');
    AccessibilityInfo.announceForAccessibility(
      t('home:headerA11y', { name, index: position + 1, total: pages.length }),
    );
  };

  return (
    <PagerView
      ref={pagerRef}
      testID="home-pager"
      style={styles.fill}
      initialPage={selectedIndex}
      onPageSelected={onPageSelected}
    >
      {pages.map((page, index) => (
        <View key={page.id} style={styles.fill}>
          <LocationPage
            location={page}
            pageIndex={index}
            pageCount={pages.length}
            topInset={topInset}
            onOpenMenu={onOpenMenu}
            onAddLocation={onAddLocation}
          />
        </View>
      ))}
    </PagerView>
  );
}

type NoLocationViewProps = { topInset: number; onOpenMenu: () => void; onAddLocation: () => void };

// S11: GPS refused and no saved city. Header keeps ☰ and "+" so the drawer and Settings stay reachable.
function NoLocationView({ topInset, onOpenMenu, onAddLocation }: NoLocationViewProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  // The frame paints the app background under the status bar: the navigation default background
  // would otherwise show there (light grey in Dark theme), making the white status icons unreadable.
  return (
    <View testID="home-no-location-frame" style={{ flex: 1, backgroundColor: theme.colors.bg.app }}>
      <ScrollView
        testID="home-no-location"
        style={{ backgroundColor: theme.colors.bg.app, marginTop: topInset }}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <View style={styles.bareHeader}>
          <IconButton icon={Menu} accessibilityLabel={t('home:openMenu')} onPress={onOpenMenu} noInterstitial />
          <IconButton icon={Plus} iconSize={theme.icon.action} accessibilityLabel={t('home:addLocation')} onPress={onAddLocation} />
        </View>
        <StateView icon={MapPin} iconTone="violet" title={t('home:noLocation.title')} description={t('home:noLocation.body')}>
          <Card style={styles.choiceCard}>
            <ChoiceSection title={t('home:noLocation.enableTitle')} body={t('home:noLocation.enableBody')}>
              <PillButton label={t('home:noLocation.enableCta')} onPress={() => void enableGps()} noInterstitial />
            </ChoiceSection>
            <View style={[styles.divider, { backgroundColor: theme.colors.border.divider }]} />
            <ChoiceSection title={t('home:noLocation.pickTitle')} body={t('home:noLocation.pickBody')}>
              <PillButton variant="tonal" label={t('home:noLocation.pickCta')} onPress={onAddLocation} style={styles.start} />
            </ChoiceSection>
          </Card>
        </StateView>
      </ScrollView>
    </View>
  );
}

function ChoiceSection({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.choice}>
      <Text style={[theme.type.titleS, styles.bold, { color: theme.colors.text.primary }]}>{title}</Text>
      <Text style={[theme.type.caption, { color: theme.colors.text.secondary }]}>{body}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bareHeader: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 12, paddingHorizontal: 8, paddingBottom: 8 },
  choiceCard: { alignSelf: 'stretch', gap: 16 },
  choice: { gap: 8 },
  bold: { fontWeight: '700' },
  divider: { height: StyleSheet.hairlineWidth },
  start: { alignSelf: 'flex-start' },
});
