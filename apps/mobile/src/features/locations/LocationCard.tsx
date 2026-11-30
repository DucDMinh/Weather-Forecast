// LocationCard (design-spec §4.15, S4/S4a/S4b): one location on the Locations screen.
// Weather is read from the cache Home already loaded; this card never fetches.
import type { TFunction } from 'i18next';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { locationWeekday } from '@/features/home/DailyList';
import type { HomeLocation } from '@/locations/store';
import type { UnitSettings } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { PillButton } from '@/ui/PillButton';
import { SkeletonBlock, Skeleton } from '@/ui/Skeleton';
import { WeatherGlyph } from '@/ui/WeatherGlyph';
import { formatTime } from '@/weather/format';
import { useWeatherStore, weatherKey, type WeatherEntry } from '@/weather/store';
import type { WeatherResponse } from '@/weather/types';
import { convertTemperature } from '@/weather/units';

const GLYPH_SIZE = 32;
// S4b: the temperature placeholder while a card's weather is loading.
const TEMP_SKELETON = { width: 48, height: 30 } as const;

type CardWeather = { temp?: string; highLow?: string; localTime: string; data: WeatherResponse };

function degrees(celsius: number, units: UnitSettings, t: TFunction): string {
  return t('units:degrees', { value: convertTemperature(celsius, units.temperature) });
}

// Everything shown from the cache, in the location's own clock (R-21).
function cardWeather(data: WeatherResponse, units: UnitSettings, t: TFunction): CardWeather {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const weekday = t(`forecast:weekdayShort.${locationWeekday(nowSeconds, data.timezone_offset)}`);
  const localTime = `${weekday} ${formatTime(nowSeconds, data.timezone_offset, units.timeFormat)}`;
  const today = data.daily[0]?.temp;
  const highLow =
    today?.max === undefined || today.min === undefined
      ? undefined
      : t('forecast:highLow', { high: degrees(today.max, units, t), low: degrees(today.min, units, t) });
  const temp = data.current.temp === undefined ? undefined : degrees(data.current.temp, units, t);
  return { temp, highLow, localTime, data };
}

function useCachedEntry(location: HomeLocation): WeatherEntry | undefined {
  const key = weatherKey(location);
  return useWeatherStore((state) => state.entries[key]);
}

type LocationCardProps = {
  location: HomeLocation;
  onPress: () => void;
  // S4a edit mode: these controls replace the temperature and the card itself is not pressable.
  editControls?: ReactNode;
};

export function LocationCard({ location, onPress, editControls }: LocationCardProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const units = useSettingsStore((state) => state.units);
  const entry = useCachedEntry(location);
  const weather = entry?.cached ? cardWeather(entry.cached.data, units, t) : null;
  const name = location.name ?? t('locations:currentLocation');
  const subtitle = [location.country, weather?.localTime].filter(Boolean).join(' · ');
  const editing = editControls !== undefined;

  return (
    <Card
      testID={`location-card-${location.id}`}
      style={[
        styles.row,
        { padding: theme.space.lg, gap: theme.space.md },
        location.isGps && { borderWidth: 1, borderColor: theme.colors.border.current },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[name, subtitle, weather?.temp].filter(Boolean).join(', ')}
        disabled={editing}
        onPress={onPress}
        style={[styles.row, styles.fill, { gap: theme.space.md, minHeight: theme.minTouch }]}
      >
        <CardTitle name={name} subtitle={subtitle} isGps={location.isGps} />
        {editing ? null : <CardTemperature weather={weather} loading={entry?.status === 'loading'} />}
      </Pressable>
      {editControls}
    </Card>
  );
}

function CardTitle({ name, subtitle, isGps }: { name: string; subtitle: string; isGps: boolean }) {
  const { colors, type, space, radius } = useTheme();
  const { t } = useTranslation();

  return (
    <View style={[styles.fill, { gap: space.xs }]}>
      <View style={[styles.row, { gap: space.sm }]}>
        <Text numberOfLines={1} style={[type.titleS, styles.shrink, { color: colors.text.primary }]}>
          {name}
        </Text>
        {isGps ? (
          <Text
            style={[
              type.micro,
              styles.tag,
              { color: colors.accent.sky, backgroundColor: colors.bg.raised, borderRadius: radius.pill },
            ]}
          >
            {t('locations:gpsTag')}
          </Text>
        ) : null}
      </View>
      {subtitle ? (
        <Text numberOfLines={1} style={[type.caption, { color: colors.text.secondary }]}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

function CardTemperature({ weather, loading }: { weather: CardWeather | null; loading: boolean }) {
  const { colors, type, space } = useTheme();

  if (weather === null) {
    return loading ? (
      <Skeleton>
        <SkeletonBlock width={TEMP_SKELETON.width} height={TEMP_SKELETON.height} radius={8} />
      </Skeleton>
    ) : null;
  }
  const condition = weather.data.current.weather?.[0];
  return (
    <View style={[styles.row, { gap: space.sm }]}>
      <WeatherGlyph id={condition?.id} icon={condition?.icon} size={GLYPH_SIZE} />
      <View style={styles.end}>
        {weather.temp ? (
          <Text style={[type.tempList, styles.tabular, { color: colors.text.primary }]}>{weather.temp}</Text>
        ) : null}
        {weather.highLow ? (
          <Text style={[type.caption, styles.tabular, { color: colors.text.secondary }]}>{weather.highLow}</Text>
        ) : null}
      </View>
    </View>
  );
}

type GpsPromptCardProps = {
  // true = permission refused or location services off; false = no fix yet.
  denied: boolean;
  onEnable: () => void;
};

// S4b: the GPS card when there is no usable fix; "TURN ON" asks again or opens Android settings.
export function GpsPromptCard({ denied, onEnable }: GpsPromptCardProps) {
  const { colors, type, space } = useTheme();
  const { t } = useTranslation();

  return (
    <Card
      testID="location-card-gps-prompt"
      style={[styles.row, { padding: space.lg, gap: space.md, borderWidth: 1, borderColor: colors.border.current }]}
    >
      <View style={[styles.fill, { gap: space.xs }]}>
        <Text style={[type.titleS, { color: colors.text.primary }]}>{t('locations:currentLocation')}</Text>
        <Text style={[type.caption, { color: colors.text.secondary }]}>
          {denied ? t('locations:permissionOff') : t('locations:useCurrentLocation')}
        </Text>
      </View>
      <PillButton variant="tonal" label={t('locations:turnOn')} onPress={onEnable} noInterstitial />
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  end: { alignItems: 'flex-end' },
  tag: { paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
  tabular: { fontVariant: ['tabular-nums'] },
});
