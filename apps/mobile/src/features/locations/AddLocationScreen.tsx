// S5 (R-22, R-05): add a location by search or by Country → City. The city list is
// in-screen state, not a pushed route, so one `onLocationAdded` (router.back) always
// returns to whoever opened S5 (Home, Locations or Onboarding).
import { ChevronRight, CloudOff, Plus, WifiOff } from 'lucide-react-native';
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { getCities, getCountries, searchCities, type City } from '@/api/geo';
import { locationKey, useLocationsStore } from '@/locations/store';
import { SUPPORTED_LANGS, type SupportedLang } from '@/settings/schema';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { SearchField } from '@/ui/SearchField';
import { SectionHeader } from '@/ui/SectionHeader';
import { Skeleton, SkeletonBlock } from '@/ui/Skeleton';
import { StateView } from '@/ui/StateView';

import { countryName, sortCountryCodes } from './countryNames';

const ROW_MIN_HEIGHT = 56;
const ADD_BUTTON_SIZE = 44;
const SKELETON_ROWS = 6;

type AddLocationScreenProps = {
  onBack: () => void;
  // Called after the picked city is saved and selected.
  onLocationAdded: () => void;
  // ISO region of the device locale; that country is listed first.
  deviceCountry?: string | null;
  topInset?: number;
  // Only when opened from the S4 search field (design-spec S4).
  autoFocusSearch?: boolean;
};

export function AddLocationScreen({
  onBack,
  onLocationAdded,
  deviceCountry,
  topInset = 0,
  autoFocusSearch = false,
}: AddLocationScreenProps) {
  const theme = useTheme();
  const { t, i18n } = useTranslation('addLocation');
  const lang = toSupportedLang(i18n.language);
  const [query, setQuery] = useState('');
  const [country, setCountry] = useState<string | null>(null);
  const addCity = useAddCity(onLocationAdded);
  useBackToCountries(country, setCountry);

  const frameStyle = [styles.screen, { paddingTop: topInset, backgroundColor: theme.colors.bg.app }];
  const contentStyle = [styles.content, { paddingHorizontal: theme.space.xl, gap: theme.space.md }];

  if (country) {
    return (
      <View style={frameStyle}>
        <ScreenHeader title={countryName(country, lang)} onBack={() => setCountry(null)} />
        <View style={contentStyle}>
          <CityResults key={country} load={getCities} arg={country} lang={lang} onAdd={addCity} />
        </View>
      </View>
    );
  }

  const searching = query.trim().length > 0;
  return (
    <View style={frameStyle}>
      <ScreenHeader title={t('title')} onBack={onBack} />
      <View style={contentStyle}>
        <SearchField placeholder={t('searchPlaceholder')} clearLabel={t('clearSearch')} onDebouncedChange={setQuery}
          autoFocus={autoFocusSearch}
        />
        {searching ? (
          <CityResults load={searchCities} arg={query} lang={lang} showCountry query={query} onAdd={addCity} />
        ) : (
          <CountryResults lang={lang} deviceCountry={deviceCountry} onSelect={setCountry} />
        )}
      </View>
    </View>
  );
}

// i18n.language is always one of ours (applyLanguageSetting), but it is typed as string.
function toSupportedLang(language: string): SupportedLang {
  return SUPPORTED_LANGS.find((lang) => lang === language) ?? 'en';
}

// A city already in the list is not added twice, but is still selected (design-spec S5).
function useAddCity(onLocationAdded: () => void) {
  const addLocation = useLocationsStore((state) => state.addLocation);
  const selectLocation = useLocationsStore((state) => state.selectLocation);
  return (city: City) => {
    addLocation({ name: city.name, country: city.country, lat: city.lat, lon: city.lon });
    selectLocation(locationKey(city.lat, city.lon));
    onLocationAdded();
  };
}

// Android back on the city list returns to the countries instead of leaving S5.
function useBackToCountries(country: string | null, setCountry: (country: string | null) => void) {
  useEffect(() => {
    if (!country) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setCountry(null);
      return true;
    });
    return () => subscription.remove();
  }, [country, setCountry]);
}

type RequestState<T> = { status: 'loading' } | { status: 'error'; error: unknown } | { status: 'ready'; data: T };

const LOADING = { status: 'loading' } as const;

// Loads `load(arg)`; a response for an older `arg` (e.g. "ha" landing after "han") is dropped.
// The result is stored with the request it answers, so a new `arg` or a retry reads as
// loading until its own response arrives (no setState in the effect body).
function useGeoRequest<T>(load: (arg: string) => Promise<T>, arg: string) {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<{ requestKey: string; state: RequestState<T> } | null>(null);
  const requestKey = `${attempt}:${arg}`;

  useEffect(() => {
    let current = true;
    load(arg).then(
      (data) => current && setSettled({ requestKey, state: { status: 'ready', data } }),
      (error: unknown) => current && setSettled({ requestKey, state: { status: 'error', error } }),
    );
    return () => {
      current = false;
    };
  }, [load, arg, requestKey]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  const state: RequestState<T> = settled?.requestKey === requestKey ? settled.state : LOADING;
  return { state, retry };
}

function CountryResults({
  lang,
  deviceCountry,
  onSelect,
}: {
  lang: SupportedLang;
  deviceCountry?: string | null;
  onSelect: (code: string) => void;
}) {
  const { t } = useTranslation('addLocation');
  const { state, retry } = useGeoRequest(loadCountries, '');
  return (
    <>
      <SectionHeader title={t('countriesHeader')} variant="overline" />
      <RequestStateView state={state} onRetry={retry}>
        {(codes) => (
          <ListCard
            items={sortCountryCodes(codes, lang, deviceCountry)}
            keyOf={(code) => code}
            renderItem={(code) => <CountryRow name={countryName(code, lang)} onPress={() => onSelect(code)} />}
          />
        )}
      </RequestStateView>
    </>
  );
}

// Same signature as the city loaders so useGeoRequest can drive both.
function loadCountries(): Promise<string[]> {
  return getCountries();
}

type CityResultsProps = {
  load: (arg: string) => Promise<City[]>;
  arg: string;
  lang: SupportedLang;
  // Search results come from many countries, so the row subtitle names the country.
  showCountry?: boolean;
  // Set for search: an empty result shows "no results for {query}" instead of "no cities".
  query?: string;
  onAdd: (city: City) => void;
};

function CityResults({ load, arg, lang, showCountry = false, query, onAdd }: CityResultsProps) {
  const { t } = useTranslation('addLocation');
  const theme = useTheme();
  const { state, retry } = useGeoRequest(load, arg);
  return (
    <RequestStateView state={state} onRetry={retry}>
      {(cities) =>
        cities.length === 0 ? (
          <Text style={[theme.type.bodyS, { color: theme.colors.text.secondary }]}>
            {query !== undefined ? t('noResults', { query: query.trim() }) : t('noCities')}
          </Text>
        ) : (
          <ListCard
            items={byPopulation(cities)}
            keyOf={(city) => `${city.country}:${city.name}:${city.lat},${city.lon}`}
            renderItem={(city) => (
              <CityRow
                city={city}
                subtitle={showCountry ? countryName(city.country, lang) : undefined}
                onAdd={() => onAdd(city)}
              />
            )}
          />
        )
      }
    </RequestStateView>
  );
}

// The server already sorts by population; sorting here keeps the S5 order independent of that.
function byPopulation(cities: City[]): City[] {
  return [...cities].sort((a, b) => b.population - a.population);
}

function RequestStateView<T>({
  state,
  onRetry,
  children,
}: {
  state: RequestState<T>;
  onRetry: () => void;
  children: (data: T) => ReactElement;
}) {
  const { t } = useTranslation('addLocation');
  if (state.status === 'loading') {
    return <LoadingRows />;
  }
  if (state.status === 'error') {
    const offline = state.error instanceof ApiError && state.error.kind === 'offline';
    return (
      <StateView
        icon={offline ? WifiOff : CloudOff}
        title={t('loadFailed')}
        description={t(offline ? 'errors:noConnection.body' : 'errors:generic.body')}
        onRetry={onRetry}
      />
    );
  }
  return children(state.data);
}

function LoadingRows() {
  const theme = useTheme();
  return (
    <Skeleton style={{ gap: theme.space.xs }}>
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <SkeletonBlock key={index} height={ROW_MIN_HEIGHT} radius={theme.radius.input} />
      ))}
    </Skeleton>
  );
}

function ListCard<T>({
  items,
  keyOf,
  renderItem,
}: {
  items: T[];
  keyOf: (item: T) => string;
  renderItem: (item: T) => ReactElement;
}) {
  const theme = useTheme();
  return (
    <Card padding="list" style={styles.listCard}>
      <FlatList
        data={items}
        keyExtractor={keyOf}
        renderItem={({ item }) => renderItem(item)}
        keyboardShouldPersistTaps="handled"
        ItemSeparatorComponent={() => (
          <View style={[styles.divider, { backgroundColor: theme.colors.border.divider }]} />
        )}
      />
    </Card>
  );
}

function CountryRow({ name, onPress }: { name: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={onPress} style={styles.row}>
      <Text style={[theme.type.bodyL, styles.rowText, { color: theme.colors.text.primary }]}>{name}</Text>
      <ChevronRight size={16} color={theme.colors.text.secondary} strokeWidth={theme.icon.strokeWidth} />
    </Pressable>
  );
}

function CityRow({ city, subtitle, onAdd }: { city: City; subtitle?: string; onAdd: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation('addLocation');
  const label = t('addCity', { name: city.name });
  return (
    // One focusable element per row for TalkBack: the row is the "Add {name}" button and the
    // "+" is only its visual affordance (pressing it presses the row).
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onAdd} style={styles.row}>
      <View style={styles.rowText}>
        <Text style={[theme.type.bodyL, { color: theme.colors.text.primary }]}>{city.name}</Text>
        {subtitle ? (
          <Text style={[theme.type.caption, { color: theme.colors.text.secondary }]}>{subtitle}</Text>
        ) : null}
      </View>
      <View importantForAccessibility="no-hide-descendants" style={styles.addButton}>
        <Plus size={theme.icon.sm} color={theme.colors.accent.sky} strokeWidth={theme.icon.strokeWidth} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flex: 1, paddingTop: 4 },
  listCard: { flexShrink: 1 },
  divider: { height: StyleSheet.hairlineWidth },
  row: { minHeight: ROW_MIN_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowText: { flex: 1 },
  addButton: { width: ADD_BUTTON_SIZE, height: ADD_BUTTON_SIZE, alignItems: 'center', justifyContent: 'center' },
});
