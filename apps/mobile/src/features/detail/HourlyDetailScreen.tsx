// Hourly detail (S8, R-26): 48 hour tabs + the selected hour's card + a 2-column StatTile grid.
// Only One Call 3.0 `hourly` fields are shown (no wet-bulb, cloud ceiling or hail). Values arrive metric
// and in UTC; Settings units (R-23) and the location's clock are applied at render time.
// The backdrop follows the location's *current* weather, not the selected hour, so it never flickers per tab (§3.1).
import { useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatHourLabel, popPercent } from '@/features/home/HourlyStrip';
import { uvLevel } from '@/features/home/DetailList';
import { selectSelectedLocation, useLocationsStore } from '@/locations/store';
import type { UnitSettings } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { StatTile } from '@/ui/StatTile';
import { Tabs, type TabItem } from '@/ui/Tabs';
import { WeatherBackdrop } from '@/ui/WeatherBackdrop';
import { WeatherGlyph } from '@/ui/WeatherGlyph';
import { backdropFor } from '@/weather/backdrop';
import { formatDate } from '@/weather/format';
import { useWeatherStore, weatherKey } from '@/weather/store';
import type { Hourly, WeatherResponse } from '@/weather/types';
import {
  convertPrecipitation,
  convertTemperature,
  convertVisibility,
  convertWindSpeed,
  roundForDisplay,
} from '@/weather/units';

const CARD_GLYPH_SIZE = 56;
const GRID_GAP = 10;
const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

type StatTileData = { id: string; label: string; value: string };

// Meteorological degrees (0 = from north, clockwise) → nearest of 8 compass points.
export function compassPoint(degrees: number): (typeof COMPASS_POINTS)[number] {
  const normalized = ((degrees % 360) + 360) % 360;
  return COMPASS_POINTS[Math.round(normalized / 45) % COMPASS_POINTS.length];
}

function formatWindSpeed(metersPerSecond: number, units: UnitSettings, t: TFunction): string {
  const value = convertWindSpeed(metersPerSecond, units.windSpeed);
  if (units.windSpeed === 'beaufort') return t('units:beaufortForce', { level: value });
  return `${value} ${t(`units:windSpeed.${units.windSpeed}`)}`;
}

function formatPrecipitation(millimeters: number, units: UnitSettings, t: TFunction): string {
  return `${convertPrecipitation(millimeters, units.precipitation)} ${t(`units:precipitation.${units.precipitation}`)}`;
}

function formatDegrees(celsius: number, units: UnitSettings, t: TFunction): string {
  return t('units:degrees', { value: convertTemperature(celsius, units.temperature) });
}

function formatPercent(value: number, t: TFunction): string {
  return t('units:percent', { value: roundForDisplay(value, 0) });
}

// Fixed S8 order; a field absent from the payload contributes no tile (presence check, so 0 still shows).
function buildStatTiles(hour: Hourly, units: UnitSettings, t: TFunction): StatTileData[] {
  const visibility =
    hour.visibility === undefined
      ? undefined
      : `${convertVisibility(hour.visibility, units.visibility)} ${t(`units:visibility.${units.visibility}`)}`;
  const uv =
    hour.uvi === undefined
      ? undefined
      : t('metrics:uvValue', { index: roundForDisplay(hour.uvi, 0), level: t(`metrics:uvLevel.${uvLevel(hour.uvi)}`) });
  const windDirection =
    hour.wind_deg === undefined
      ? undefined
      : t('metrics:windDirectionValue', {
          degrees: roundForDisplay(hour.wind_deg, 0),
          direction: t(`metrics:direction.${compassPoint(hour.wind_deg)}`),
        });
  const rain = hour.rain?.['1h'];
  const snow = hour.snow?.['1h'];

  const candidates: [string, string, string | undefined][] = [
    ['feelsLike', 'metrics:feelsLike', hour.feels_like === undefined ? undefined : formatDegrees(hour.feels_like, units, t)],
    ['humidity', 'metrics:humidity', hour.humidity === undefined ? undefined : formatPercent(hour.humidity, t)],
    ['dewPoint', 'metrics:dewPoint', hour.dew_point === undefined ? undefined : formatDegrees(hour.dew_point, units, t)],
    ['visibility', 'metrics:visibility', visibility],
    ['clouds', 'metrics:cloudCover', hour.clouds === undefined ? undefined : formatPercent(hour.clouds, t)],
    ['uvi', 'metrics:uvIndex', uv],
    ['windSpeed', 'metrics:windSpeed', hour.wind_speed === undefined ? undefined : formatWindSpeed(hour.wind_speed, units, t)],
    ['windGust', 'metrics:windGust', hour.wind_gust === undefined ? undefined : formatWindSpeed(hour.wind_gust, units, t)],
    ['windDirection', 'metrics:windDirection', windDirection],
    ['pop', 'metrics:chanceOfRain', hour.pop === undefined ? undefined : t('units:percent', { value: popPercent(hour.pop) })],
    ['rain', 'metrics:rain', rain === undefined ? undefined : formatPrecipitation(rain, units, t)],
    ['snow', 'metrics:snow', snow === undefined ? undefined : formatPrecipitation(snow, units, t)],
  ];
  return candidates.flatMap(([id, labelKey, value]) => (value === undefined ? [] : [{ id, label: t(labelKey), value }]));
}

// Full template only when every part exists; otherwise read just what the screen shows (no fake values).
function tabA11yLabel(time: string, temp: string | undefined, condition: string | undefined, t: TFunction): string {
  if (temp !== undefined && condition !== undefined) return t('hourly:tabA11y', { time, temp, condition });
  return [time, temp, condition].filter((part) => part !== undefined).join(', ');
}

function buildTabs(hourly: Hourly[], timezoneOffset: number, units: UnitSettings, t: TFunction): TabItem[] {
  return hourly.map((hour) => {
    const label = formatHourLabel(hour.dt, timezoneOffset, units.timeFormat, t);
    const temp = hour.temp === undefined ? undefined : formatDegrees(hour.temp, units, t);
    return { key: String(hour.dt), label, accessibilityLabel: tabA11yLabel(label, temp, hour.weather?.[0]?.description, t) };
  });
}

type HourCardProps = { hour: Hourly; timezoneOffset: number; units: UnitSettings };

function HourCard({ hour, timezoneOffset, units }: HourCardProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const condition = hour.weather?.[0];
  const header = t('hourly:cardHeader', {
    date: formatDate(hour.dt, timezoneOffset, units.dateFormat),
    time: formatHourLabel(hour.dt, timezoneOffset, units.timeFormat, t),
  });

  return (
    <Card testID="hourly-card" style={styles.card}>
      <Text style={[theme.type.label, { color: theme.colors.text.secondary }]}>{header}</Text>
      <View style={[styles.row, { gap: 14 }]}>
        <WeatherGlyph id={condition?.id} icon={condition?.icon} size={CARD_GLYPH_SIZE} />
        {hour.temp === undefined ? null : (
          <Text style={[theme.type.display, styles.tabular, { color: theme.colors.text.primary }]}>
            {formatDegrees(hour.temp, units, t)}
          </Text>
        )}
      </View>
      {condition?.description === undefined ? null : (
        <Text style={[theme.type.bodyL, { color: theme.colors.text.primary }]}>{condition.description}</Text>
      )}
    </Card>
  );
}

// Rows of two equal tiles; an odd last tile keeps its half width thanks to an empty spacer.
function StatGrid({ hour, units }: { hour: Hourly; units: UnitSettings }) {
  const { t } = useTranslation();
  const tiles = buildStatTiles(hour, units, t);
  const rows: StatTileData[][] = [];
  for (let start = 0; start < tiles.length; start += 2) rows.push(tiles.slice(start, start + 2));

  return (
    <View testID="hourly-stat-grid" style={{ gap: GRID_GAP }}>
      {rows.map((row) => (
        <View key={row[0].id} style={[styles.gridRow, { gap: GRID_GAP }]}>
          {row.map((tile) => (
            <StatTile key={tile.id} label={tile.label} value={tile.value} style={styles.fill} />
          ))}
          {row.length === 1 ? <View style={styles.fill} /> : null}
        </View>
      ))}
    </View>
  );
}

function HourlyDetailBody({ weather }: { weather: WeatherResponse }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const units = useSettingsStore((state) => state.units);
  // Hour 0 is the current hour (same as Home's "Now" column); clamp if a refresh returns fewer hours.
  const [selectedIndex, setSelectedIndex] = useState(0);
  const index = Math.min(selectedIndex, weather.hourly.length - 1);
  const hour = weather.hourly[index];
  const tabs = buildTabs(weather.hourly, weather.timezone_offset, units, t);

  // S8 a11y: changing tab announces "{time}, {temp}, {description}".
  const handleTabChange = (nextIndex: number) => {
    setSelectedIndex(nextIndex);
    const label = tabs[nextIndex]?.accessibilityLabel;
    if (label) AccessibilityInfo.announceForAccessibility(label);
  };

  return (
    <>
      <Tabs
        variant="hour"
        items={tabs}
        selectedIndex={index}
        onChange={handleTabChange}
      />
      <ScrollView
        contentContainerStyle={{ paddingVertical: theme.space.lg, paddingHorizontal: theme.space.xl, gap: theme.space.lg }}
      >
        <HourCard hour={hour} timezoneOffset={weather.timezone_offset} units={units} />
        <StatGrid hour={hour} units={units} />
      </ScrollView>
    </>
  );
}

// Reads the cache Home already loaded; this screen never fetches (no data → header only).
function useSelectedWeather(): WeatherResponse | null {
  const location = useLocationsStore(selectSelectedLocation);
  const key = location === null ? null : weatherKey(location);
  return useWeatherStore((state) => (key === null ? null : (state.entries[key]?.cached?.data ?? null)));
}

export function HourlyDetailScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const weather = useSelectedWeather();
  const condition = weather?.current.weather?.[0];
  const hasHours = weather !== null && weather.hourly.length > 0;

  return (
    <WeatherBackdrop variant={backdropFor(condition?.id, condition?.icon)} kind="detail">
      <SafeAreaView style={styles.fill} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader title={t('hourly:title')} onBack={() => router.back()} onWeather />
        {hasHours ? <HourlyDetailBody weather={weather} /> : null}
      </SafeAreaView>
    </WeatherBackdrop>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { alignItems: 'center', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center' },
  tabular: { fontVariant: ['tabular-nums'] },
  // Default stretch: both tiles of a row share the taller one's height.
  gridRow: { flexDirection: 'row' },
});
