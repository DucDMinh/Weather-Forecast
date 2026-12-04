// Home block 6 (design-spec §4.6, R-21): all 8 days as DailyRow + "More" link to the daily detail screen.
import { useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { useSettingsStore } from '@/settings/store';
import type { DateFormat, UnitSettings } from '@/settings/schema';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { RainDrop } from '@/ui/RainDrop';
import { SectionHeader } from '@/ui/SectionHeader';
import { WeatherGlyph } from '@/ui/WeatherGlyph';
import { formatDecimal, formatShortDate, locationWeekday, popPercent } from '@/weather/format';
import type { Daily } from '@/weather/types';
import { convertPrecipitation, convertTemperature } from '@/weather/units';

// Minimum, not fixed: a fixed width cut "Hôm nay"/"Сегодня" with "…" (CR-004). Until the labels are
// measured, each label keeps at least this width.
const DAY_COLUMN_MIN_WIDTH = 60;

// Daily rain/snow are plain mm totals; absent both = no amount to show (pop alone still renders).
function precipitationMm(day: Daily): number | undefined {
  if (day.rain === undefined && day.snow === undefined) return undefined;
  return (day.rain ?? 0) + (day.snow ?? 0);
}

// "{pop}% · {amount}"; either half alone when the other is absent, undefined when both are.
function dailyPrecipText(day: Daily, units: UnitSettings, t: TFunction, language: string): string | undefined {
  const amountMm = precipitationMm(day);
  const pop = day.pop === undefined ? undefined : t('units:percent', { value: popPercent(day.pop) });
  const amount =
    amountMm === undefined
      ? undefined
      : `${formatDecimal(convertPrecipitation(amountMm, units.precipitation), language)} ${t(`units:precipitation.${units.precipitation}`)}`;
  if (pop !== undefined && amount !== undefined) return t('forecast:dailyPrecip', { pop, amount });
  return pop ?? amount;
}

function dayName(day: Daily, isToday: boolean, timezoneOffset: number, t: TFunction): string {
  return isToday ? t('common:today') : t(`forecast:weekdayShort.${locationWeekday(day.dt, timezoneOffset)}`);
}

type DayLabelProps = {
  day: Daily;
  isToday: boolean;
  timezoneOffset: number;
  dateFormat: DateFormat;
  // Shared column width once every label is measured; undefined while measuring (natural width).
  columnWidth: number | undefined;
  onMeasure: (width: number) => void;
};

function DayLabel({ day, isToday, timezoneOffset, dateFormat, columnWidth, onMeasure }: DayLabelProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  return (
    <View
      testID="day-label"
      onLayout={(event: LayoutChangeEvent) => onMeasure(event.nativeEvent.layout.width)}
      style={{ minWidth: DAY_COLUMN_MIN_WIDTH, width: columnWidth }}
    >
      <Text style={[theme.type.label, { color: isToday ? theme.colors.accent.sky : theme.colors.text.primary }]}>
        {dayName(day, isToday, timezoneOffset, t)}
      </Text>
      <Text style={[theme.type.caption, { color: theme.colors.text.secondary }]}>
        {formatShortDate(day.dt, timezoneOffset, dateFormat)}
      </Text>
    </View>
  );
}

type DailyRowProps = {
  day: Daily;
  isToday: boolean;
  isLast: boolean;
  timezoneOffset: number;
  units: UnitSettings;
  dayColumnWidth: number | undefined;
  onMeasureDayLabel: (width: number) => void;
  onPress: () => void;
};

function DailyRow({ day, isToday, isLast, timezoneOffset, units, dayColumnWidth, onMeasureDayLabel, onPress }: DailyRowProps) {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const condition = day.weather?.[0];
  const max = day.temp?.max;
  const min = day.temp?.min;
  const degrees = (celsius: number) => t('units:degrees', { value: convertTemperature(celsius, units.temperature) });
  const precipText = dailyPrecipText(day, units, t, i18n.language);
  const highLowText =
    max === undefined || min === undefined ? undefined : t('forecast:highLow', { high: degrees(max), low: degrees(min) });
  // TalkBack reads the whole row as one sentence (design-spec §0.6); absent parts are skipped.
  const rowLabel = [
    dayName(day, isToday, timezoneOffset, t),
    formatShortDate(day.dt, timezoneOffset, units.dateFormat),
    condition?.description,
    precipText,
    highLowText,
  ]
    .filter((part): part is string => part !== undefined)
    .join(', ');
  // Tier 2 starts at the glyph's left edge: day column + the gap before the glyph (decision 50).
  const glyphLeftEdge = (dayColumnWidth ?? DAY_COLUMN_MIN_WIDTH) + theme.space.md;
  const hasDetail = condition?.description !== undefined || precipText !== undefined;

  return (
    // Opens S9 on this day (decision #31).
    <Pressable
      testID="daily-row"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={rowLabel}
      style={({ pressed }) => [
        styles.row,
        { minHeight: theme.layout.rowMinHeight.daily, gap: theme.space.xs },
        !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.border.divider },
        pressed && { backgroundColor: theme.colors.bg.raised },
      ]}
    >
      {/* Tier 1: day, glyph, temperature. */}
      <View testID="daily-top" style={[styles.topTier, { gap: theme.space.md }]}>
        <DayLabel
          day={day}
          isToday={isToday}
          timezoneOffset={timezoneOffset}
          dateFormat={units.dateFormat}
          columnWidth={dayColumnWidth}
          onMeasure={onMeasureDayLabel}
        />
        <WeatherGlyph id={condition?.id} icon={condition?.icon} size={theme.icon.daily} />
        <View style={styles.spacer} />
        {highLowText === undefined ? null : (
          <Text
            style={[
              theme.type.bodyL,
              {
                fontWeight: '500',
                fontFamily: theme.type.label.fontFamily,
                color: theme.colors.text.primary,
                flexShrink: 0,
              },
            ]}
          >
            {highLowText}
          </Text>
        )}
      </View>
      {/* Tier 2: description and rain, indented under the glyph. The rain chip is one unit, so the drop
          never separates from "{pop}% · {amount}"; it wraps to the next line only when the text fills the row. */}
      {hasDetail ? (
        <View testID="daily-detail" style={[styles.detail, { marginLeft: glyphLeftEdge, gap: theme.space.xs }]}>
          {condition?.description === undefined ? null : (
            <Text numberOfLines={2} style={[theme.type.body, styles.description, { color: theme.colors.text.primary }]}>
              {condition.description}
            </Text>
          )}
          {precipText === undefined ? null : (
            <View testID="daily-precip" style={[styles.precip, { gap: theme.space.xs }]}>
              <RainDrop color={theme.colors.accent.sky} />
              <Text style={[theme.type.caption, { color: theme.colors.accent.sky }]}>{precipText}</Text>
            </View>
          )}
        </View>
      ) : null}
    </Pressable>
  );
}

type DailyListProps = {
  daily: Daily[];
  timezoneOffset: number;
};

export function DailyList({ daily, timezoneOffset }: DailyListProps) {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const units = useSettingsStore((state) => state.units);
  // Widest measured day label, tagged with its language: labels change with the language, so a width
  // measured for another language is ignored and the labels are measured again at their natural width.
  const [measured, setMeasured] = useState<{ language: string; width: number } | undefined>(undefined);
  const dayColumnWidth = measured?.language === language ? measured.width : undefined;
  const onMeasureDayLabel = useCallback(
    (width: number) =>
      setMeasured((previous) => {
        if (previous?.language !== language) return { language, width };
        return width > previous.width ? { language, width } : previous;
      }),
    [language],
  );

  return (
    <View>
      <SectionHeader title={t('home:section.daily')} onWeather onPressMore={() => router.push('/daily')} />
      <Card padding="list" glass>
        {daily.map((day, index) => (
          <DailyRow
            key={day.dt}
            day={day}
            isToday={index === 0}
            isLast={index === daily.length - 1}
            timezoneOffset={timezoneOffset}
            units={units}
            dayColumnWidth={dayColumnWidth}
            onMeasureDayLabel={onMeasureDayLabel}
            onPress={() => router.push(`/daily?day=${index}`)}
          />
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'column' },
  topTier: { flexDirection: 'row', alignItems: 'center' },
  spacer: { flex: 1 },
  detail: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  // flexShrink lets a long description take the row's width and wrap to 2 lines, instead of pushing the chip out.
  description: { flexShrink: 1 },
  precip: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
});
