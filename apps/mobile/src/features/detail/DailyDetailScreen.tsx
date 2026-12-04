// Daily detail S9 (R-27, design-spec S9): 8 day tabs, the selected day's card and its DetailRows.
// Only `daily` fields are shown; a field missing from the payload hides its row. Values follow Settings units (R-23).
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import type { UnitSettings } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { DetailRow, type DetailRowData } from '@/ui/DetailRow';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { Tabs, type TabItem } from '@/ui/Tabs';
import { WeatherBackdrop } from '@/ui/WeatherBackdrop';
import { WeatherGlyph } from '@/ui/WeatherGlyph';
import { backdropFor } from '@/weather/backdrop';
import {
  compassPoint,
  formatDecimal,
  formatShortDate,
  formatWindSpeed,
  locationWeekday,
  popPercent,
  uvLevel,
} from '@/weather/format';
import type { Daily } from '@/weather/types';
import {
  convertPrecipitation,
  convertPressure,
  convertTemperature,
  roundForDisplay,
} from '@/weather/units';

// S9 day card glyph; no theme.icon role is 56 except `moon`, which means something else.
const DAY_CARD_GLYPH_SIZE = 56;
// S9 day card stack gap; between space.sm (8) and space.md (12) in the token scale.
const DAY_CARD_GAP = 10;

function temperatureRows(day: Daily, units: UnitSettings, t: TFunction): DetailRowData[] {
  const degrees = (celsius: number) => t('units:degrees', { value: convertTemperature(celsius, units.temperature) });
  const entries: [string, string, number | undefined][] = [
    ['feelsLikeDay', t('daily:feelsLikeDay'), day.feels_like?.day],
    ['morning', t('daily:morning'), day.temp?.morn],
    ['afternoon', t('daily:afternoon'), day.temp?.day],
    ['evening', t('daily:evening'), day.temp?.eve],
  ];
  return entries.flatMap(([id, label, celsius]) => (celsius === undefined ? [] : [{ id, label, value: degrees(celsius) }]));
}

function precipitationRows(day: Daily, units: UnitSettings, t: TFunction, language: string): DetailRowData[] {
  const rows: DetailRowData[] = [];
  const amount = (mm: number) =>
    `${formatDecimal(convertPrecipitation(mm, units.precipitation), language)} ${t(`units:precipitation.${units.precipitation}`)}`;
  if (day.uvi !== undefined) {
    const level = t(`metrics:uvLevel.${uvLevel(day.uvi)}`);
    const value = t('metrics:uvValue', { index: roundForDisplay(day.uvi, 0), level });
    rows.push({ id: 'uvi', label: t('metrics:uvIndex'), value });
  }
  if (day.pop !== undefined) {
    rows.push({ id: 'pop', label: t('metrics:chanceOfRain'), value: t('units:percent', { value: popPercent(day.pop) }) });
  }
  if (day.rain !== undefined) rows.push({ id: 'rain', label: t('metrics:rain'), value: amount(day.rain) });
  if (day.snow !== undefined) rows.push({ id: 'snow', label: t('metrics:snow'), value: amount(day.snow) });
  return rows;
}

// Wind without a direction still shows its speed; a direction without a speed has nothing to show.
function windRow(day: Daily, units: UnitSettings, t: TFunction, language: string): DetailRowData[] {
  if (day.wind_speed === undefined) return [];
  const speed = formatWindSpeed(day.wind_speed, units, t, language);
  const value =
    day.wind_deg === undefined
      ? speed
      : t('daily:windValue', { speed, direction: t(`metrics:direction.${compassPoint(day.wind_deg)}`) });
  return [{ id: 'wind', label: t('metrics:wind'), value }];
}

function atmosphereRows(day: Daily, units: UnitSettings, t: TFunction, language: string): DetailRowData[] {
  const rows: DetailRowData[] = [];
  const percent = (value: number) => t('units:percent', { value: roundForDisplay(value, 0) });
  if (day.humidity !== undefined) rows.push({ id: 'humidity', label: t('metrics:humidity'), value: percent(day.humidity) });
  if (day.dew_point !== undefined) {
    const value = t('units:degrees', { value: convertTemperature(day.dew_point, units.temperature) });
    rows.push({ id: 'dewPoint', label: t('metrics:dewPoint'), value });
  }
  rows.push(...windRow(day, units, t, language));
  if (day.wind_gust !== undefined) {
    rows.push({ id: 'windGust', label: t('metrics:windGust'), value: formatWindSpeed(day.wind_gust, units, t, language) });
  }
  if (day.pressure !== undefined) {
    const pressure = formatDecimal(convertPressure(day.pressure, units.pressure), language);
    const value = `${pressure} ${t(`units:pressure.${units.pressure}`)}`;
    rows.push({ id: 'pressure', label: t('metrics:pressure'), value });
  }
  if (day.clouds !== undefined) rows.push({ id: 'clouds', label: t('metrics:cloudCover'), value: percent(day.clouds) });
  return rows;
}

// Fixed order (design-spec S9 item 2).
export function buildDailyDetailRows(day: Daily, units: UnitSettings, t: TFunction, language: string): DetailRowData[] {
  return [
    ...temperatureRows(day, units, t),
    ...precipitationRows(day, units, t, language),
    ...atmosphereRows(day, units, t, language),
  ];
}

function DayCard({ day, units }: { day: Daily; units: UnitSettings }) {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const condition = day.weather?.[0];
  const degrees = (celsius: number) => t('units:degrees', { value: convertTemperature(celsius, units.temperature) });
  // OWM may leave `summary` untranslated whatever `lang` was requested, so it is English-only (R-27).
  const showSummary = i18n.language === 'en' && day.summary !== undefined;

  return (
    <Card glass testID="daily-day-card" style={{ gap: DAY_CARD_GAP }}>
      <View style={[styles.tempRow, { gap: theme.space.md }]}>
        <WeatherGlyph id={condition?.id} icon={condition?.icon} size={DAY_CARD_GLYPH_SIZE} />
        <View style={styles.tempText}>
          {day.temp?.max === undefined ? null : (
            <Text style={[theme.type.displayS, { color: theme.colors.text.primary }]}>{degrees(day.temp.max)}</Text>
          )}
          {day.temp?.min === undefined ? null : (
            <Text
              style={[
                theme.type.displayS,
                { fontSize: theme.type.screenTitle.fontSize, lineHeight: theme.type.screenTitle.lineHeight },
                { color: theme.colors.text.secondaryStrong },
              ]}
            >
              {` / ${degrees(day.temp.min)}`}
            </Text>
          )}
        </View>
      </View>
      {condition?.description === undefined ? null : (
        <Text style={[theme.type.bodyL, { color: theme.colors.text.primary }]}>{condition.description}</Text>
      )}
      {showSummary ? (
        <Text style={[theme.type.bodyS, { color: theme.colors.text.secondaryStrong }]}>{day.summary}</Text>
      ) : null}
    </Card>
  );
}

function useDayTabs(daily: Daily[], timezoneOffset: number, units: UnitSettings): TabItem[] {
  const { t } = useTranslation();
  return daily.map((day, index) => ({
    key: String(day.dt),
    // Same "Today" wording as Home's first DailyRow, so the tapped day is recognisable.
    label: index === 0 ? t('common:today') : t(`forecast:weekdayShort.${locationWeekday(day.dt, timezoneOffset)}`),
    sublabel: formatShortDate(day.dt, timezoneOffset, units.dateFormat),
  }));
}

export type DailyDetailScreenProps = {
  daily: Daily[];
  timezoneOffset: number;
  // Day tapped on Home; 0 (today) by default, clamped to the available days.
  initialDayIndex?: number;
  // Status bar height: the gradient runs under the transparent status bar, the header sits below it.
  topInset?: number;
  onBack: () => void;
};

export function DailyDetailScreen({
  daily,
  timezoneOffset,
  initialDayIndex = 0,
  topInset = 0,
  onBack,
}: DailyDetailScreenProps) {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const units = useSettingsStore((state) => state.units);
  const [selectedIndex, setSelectedIndex] = useState(initialDayIndex);
  const tabs = useDayTabs(daily, timezoneOffset, units);
  // A refresh can return fewer days than the one selected.
  const dayIndex = Math.max(0, Math.min(selectedIndex, daily.length - 1));
  const day: Daily | undefined = daily[dayIndex];
  const condition = day?.weather?.[0];
  const rows = day ? buildDailyDetailRows(day, units, t, i18n.language) : [];

  return (
    <WeatherBackdrop
      variant={backdropFor(condition?.id, condition?.icon)}
      kind="detail"
      style={{ paddingTop: topInset }}
    >
      <ScreenHeader title={t('daily:title')} onBack={onBack} onWeather glass />
      {day ? (
        <>
          <Tabs items={tabs} selectedIndex={dayIndex} onChange={setSelectedIndex} variant="day" />
          <ScrollView
            contentContainerStyle={{
              paddingVertical: theme.space.lg,
              paddingHorizontal: theme.layout.screenMargin,
              gap: theme.space.lg,
            }}
          >
            <DayCard day={day} units={units} />
            {rows.length === 0 ? null : (
              <Card padding="list" glass testID="daily-detail-rows">
                {rows.map((row, index) => (
                  <DetailRow key={row.id} {...row} showDivider={index < rows.length - 1} />
                ))}
              </Card>
            )}
          </ScrollView>
        </>
      ) : null}
    </WeatherBackdrop>
  );
}

const styles = StyleSheet.create({
  tempRow: { flexDirection: 'row', alignItems: 'center' },
  tempText: { flexDirection: 'row', alignItems: 'baseline' },
});
