// Locations (S4, S4a, S4b, S11 — R-22): GPS card first, then the saved list; edit mode deletes
// (with a 5 s undo) and reorders with up/down buttons (ĐX §8: simplest accessible option, no drag).
import { useRouter } from 'expo-router';
import { ChevronDown, ChevronUp, LocateFixed, MapPin, Pencil, Plus, Search, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { refreshGpsLocation } from '@/locations/gps';
import {
  GPS_LOCATION_ID,
  selectHomeLocations,
  selectNeedsLocation,
  useLocationsStore,
  type SavedLocation,
} from '@/locations/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { IconButton } from '@/ui/IconButton';
import { PillButton } from '@/ui/PillButton';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { StateView } from '@/ui/StateView';
import { useWeatherStore, weatherKey } from '@/weather/store';

import { GpsPromptCard, LocationCard } from './LocationCard';

export const UNDO_WINDOW_MS = 5_000;

type DeletedLocation = { location: SavedLocation; index: number };

// The prompt/Settings decision uses this call's own result, never the store: an older overlapping
// refresh may have written a different state (residual R2-2).
export async function enableGps(): Promise<void> {
  const result = await refreshGpsLocation();
  if (result.status === 'denied' && !result.canAskAgain) {
    try {
      await Linking.openSettings();
    } catch {
      // No settings screen could be opened: the GPS card simply stays as it is.
    }
  }
}

function deleteSavedLocation(index: number): DeletedLocation | null {
  const location = useLocationsStore.getState().saved[index];
  if (location === undefined) return null;
  useLocationsStore.getState().removeLocation(location.id);
  return { location, index };
}

// The cache is keyed by weatherKey (not the locations id, F9) and may be shared with the GPS fix
// or another saved entry at the same rounded point; only drop it when nothing else uses it.
function forgetUnusedWeather(location: SavedLocation): void {
  const { saved, lastGps } = useLocationsStore.getState();
  const key = weatherKey(location);
  const stillUsed = saved.some((other) => weatherKey(other) === key) || (lastGps !== null && weatherKey(lastGps) === key);
  if (!stillUsed) useWeatherStore.getState().forget(location);
}

// A deletion becomes final (its cache is dropped) when the undo window ends, another delete
// replaces it, or the screen closes — so an undo, even offline, keeps the cached weather.
function finalizePending(pending: MutableRefObject<DeletedLocation | null>): void {
  if (pending.current) forgetUnusedWeather(pending.current.location);
  pending.current = null;
}

function useUndoableDelete() {
  const pending = useRef<DeletedLocation | null>(null);
  const [deleted, setDeleted] = useState<DeletedLocation | null>(null);

  useEffect(() => () => finalizePending(pending), []);
  useEffect(() => {
    if (deleted === null) return undefined;
    const timer = setTimeout(() => {
      finalizePending(pending);
      setDeleted(null);
    }, UNDO_WINDOW_MS);
    return () => clearTimeout(timer);
  }, [deleted]);

  const remove = (index: number) => {
    finalizePending(pending);
    pending.current = deleteSavedLocation(index);
    setDeleted(pending.current);
  };
  const undo = () => {
    if (pending.current) restoreLocation(pending.current);
    pending.current = null;
    setDeleted(null);
  };
  return { deleted, remove, undo };
}

// Undo puts the location back at its old position.
function restoreLocation({ location, index }: DeletedLocation): void {
  const store = useLocationsStore.getState();
  if (store.addLocation(location)) {
    store.moveLocation(useLocationsStore.getState().saved.length - 1, index);
  }
}

export function LocationsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const needsLocation = useLocationsStore(selectNeedsLocation);
  const hasSaved = useLocationsStore((state) => state.saved.length > 0);
  const [editing, setEditing] = useState(false);
  const { deleted, remove, undo } = useUndoableDelete();
  const isEditing = editing && hasSaved;

  const select = (id: string) => {
    useLocationsStore.getState().selectLocation(id);
    router.back();
  };
  const addLocation = () => router.push('/add-location');

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: theme.colors.bg.app }]} edges={['top', 'bottom', 'left', 'right']}>
      <ScreenHeader
        title={t('locations:title')}
        onBack={() => router.back()}
        actions={<HeaderActions editing={isEditing} canEdit={hasSaved} onToggleEdit={() => setEditing(!isEditing)} />}
      />
      {needsLocation ? (
        <NoLocationState onAdd={addLocation} />
      ) : (
        <ScrollView contentContainerStyle={[styles.content, { gap: theme.space.md }]}>
          <SearchEntry onPress={addLocation} />
          <GpsSection onSelect={select} />
          <SavedList editing={isEditing} onSelect={select} onDelete={remove} />
        </ScrollView>
      )}
      {deleted ? <UndoSnackbar deleted={deleted} onUndo={undo} /> : null}
      {/* Hidden while editing (S4a) and while the snackbar takes the bottom edge. */}
      {isEditing || needsLocation || deleted ? null : <AddFab onPress={addLocation} />}
    </SafeAreaView>
  );
}

type HeaderActionsProps = { editing: boolean; canEdit: boolean; onToggleEdit: () => void };

function HeaderActions({ editing, canEdit, onToggleEdit }: HeaderActionsProps) {
  const { colors, type, layout } = useTheme();
  const { t } = useTranslation();

  return (
    <>
      {editing ? (
        <Pressable
          accessibilityRole="button"
          onPress={onToggleEdit}
          style={[styles.center, { minWidth: layout.headerButton, minHeight: layout.headerButton }]}
        >
          <Text style={[type.label, { color: colors.accent.sky }]}>{t('locations:done')}</Text>
        </Pressable>
      ) : null}
      {!editing && canEdit ? (
        <IconButton icon={Pencil} accessibilityLabel={t('locations:editList')} onPress={onToggleEdit} />
      ) : null}
      <IconButton
        icon={LocateFixed}
        accessibilityLabel={t('locations:useCurrentLocation')}
        onPress={() => void enableGps()}
        noInterstitial
      />
    </>
  );
}

// S4: looks like the search field but only opens S5, where the real search lives.
function SearchEntry({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const label = t('locations:searchPlaceholder');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        styles.row,
        styles.search,
        { gap: theme.space.sm, borderRadius: theme.radius.input, borderColor: theme.colors.border.input },
      ]}
    >
      <Search size={theme.icon.sm} color={theme.colors.text.secondary} strokeWidth={theme.icon.strokeWidth} />
      <Text style={[theme.type.bodyS, { color: theme.colors.text.secondary }]}>{label}</Text>
    </Pressable>
  );
}

function GpsSection({ onSelect }: { onSelect: (id: string) => void }) {
  const gpsDenied = useLocationsStore((state) => state.gpsDenied);
  const gps = useLocationsStore((state) => selectHomeLocations(state).find((location) => location.isGps) ?? null);

  if (gps === null) {
    return <GpsPromptCard denied={gpsDenied} onEnable={() => void enableGps()} />;
  }
  return <LocationCard location={gps} onPress={() => onSelect(GPS_LOCATION_ID)} />;
}

type SavedListProps = { editing: boolean; onSelect: (id: string) => void; onDelete: (index: number) => void };

function SavedList({ editing, onSelect, onDelete }: SavedListProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const saved = useLocationsStore((state) => state.saved);

  if (saved.length === 0) {
    return <Text style={[theme.type.bodyS, { color: theme.colors.text.secondary }]}>{t('locations:empty')}</Text>;
  }
  return saved.map((location, index) => (
    <LocationCard
      key={location.id}
      location={{ ...location, isGps: false }}
      onPress={() => onSelect(location.id)}
      editControls={
        editing ? (
          <EditControls name={location.name} index={index} count={saved.length} onDelete={() => onDelete(index)} />
        ) : undefined
      }
    />
  ));
}

type EditControlsProps = { name: string; index: number; count: number; onDelete: () => void };

function EditControls({ name, index, count, onDelete }: EditControlsProps) {
  const { t } = useTranslation();
  const move = (toIndex: number) => useLocationsStore.getState().moveLocation(index, toIndex);

  return (
    <View style={styles.row}>
      <IconButton
        icon={ChevronUp}
        accessibilityLabel={t('locations:moveUp', { name })}
        onPress={() => move(index - 1)}
        disabled={index === 0}
      />
      <IconButton
        icon={ChevronDown}
        accessibilityLabel={t('locations:moveDown', { name })}
        onPress={() => move(index + 1)}
        disabled={index === count - 1}
      />
      <IconButton icon={Trash2} accessibilityLabel={t('locations:deleteLocation', { name })} onPress={onDelete} />
    </View>
  );
}

function UndoSnackbar({ deleted, onUndo }: { deleted: DeletedLocation; onUndo: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.row,
        styles.snackbar,
        { backgroundColor: theme.colors.bg.raised, borderRadius: theme.radius.input, gap: theme.space.md },
      ]}
    >
      <Text style={[theme.type.bodyS, styles.fill, { color: theme.colors.text.primary }]}>
        {t('locations:deleted', { name: deleted.location.name })}
      </Text>
      <PillButton variant="tonal" label={t('common:undo')} onPress={onUndo} />
    </View>
  );
}

// S11: no GPS fix and nothing saved — offer location permission or picking a city.
function NoLocationState({ onAdd }: { onAdd: () => void }) {
  const { colors, type, space } = useTheme();
  const { t } = useTranslation();

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <StateView icon={MapPin} iconTone="violet" title={t('home:noLocation.title')} description={t('home:noLocation.body')}>
        <Card style={[styles.stretch, { gap: space.md }]}>
          <Text style={[type.titleS, styles.bold, { color: colors.text.primary }]}>{t('home:noLocation.enableTitle')}</Text>
          <Text style={[type.caption, { color: colors.text.secondary }]}>{t('home:noLocation.enableBody')}</Text>
          <PillButton label={t('home:noLocation.enableCta')} onPress={() => void enableGps()} noInterstitial />
          <View style={[styles.divider, { backgroundColor: colors.border.divider }]} />
          <Text style={[type.titleS, styles.bold, { color: colors.text.primary }]}>{t('home:noLocation.pickTitle')}</Text>
          <Text style={[type.caption, { color: colors.text.secondary }]}>{t('home:noLocation.pickBody')}</Text>
          <PillButton variant="tonal" label={t('home:noLocation.pickCta')} onPress={onAdd} style={styles.start} />
        </Card>
      </StateView>
    </ScrollView>
  );
}

function AddFab({ onPress }: { onPress: () => void }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const { size, right, bottomAboveBanner } = layout.fab;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('locations:addLocation')}
      onPress={onPress}
      style={({ pressed }) => [
        styles.center,
        styles.fab,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          right,
          bottom: bottomAboveBanner,
          backgroundColor: pressed ? colors.action.primaryPressed : colors.action.primary,
        },
      ]}
    >
      <Plus size={28} color={colors.text.onPrimary} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  // Bottom padding keeps the last card clear of the FAB (64 + 32).
  content: { paddingTop: 4, paddingHorizontal: 20, paddingBottom: 112 },
  search: { minHeight: 48, borderWidth: 1, paddingHorizontal: 16 },
  stretch: { alignSelf: 'stretch' },
  bold: { fontWeight: '700' },
  divider: { height: StyleSheet.hairlineWidth },
  start: { alignSelf: 'flex-start' },
  fab: { position: 'absolute' },
  snackbar: { position: 'absolute', left: 20, right: 20, bottom: 24, paddingVertical: 8, paddingHorizontal: 16 },
});
