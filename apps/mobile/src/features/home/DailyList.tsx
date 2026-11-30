// Home block 6 (design-spec §4.6, R-21): all 8 days as DailyRow + "More" link to the daily detail screen.
import { useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useSettingsStore } from '@/settings/store';
import type { DateFormat, UnitSettings } from '@/settings/schema';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { SectionHeader } from '@/ui/SectionHeader';
import { WeatherGlyph } from '@/ui/WeatherGlyph';
import { formatDate } from '@/weather/format';
import type { Daily } from '@/weather/types';
import { convertPrecipitation, convertTemperature } from '@/weather/units';

import { popPercent, RainDrop } from './HourlyStrip';

const DAY_COLUMN_WIDTH = 52;

// 0 = Sunday, read on the location's clock (offset-shifted, UTC getters) so the device zone never leaks in.
export function locationWeekday(unixSeconds: number, timezoneOffsetSeconds: number): number {
  return new Date((unixSeconds + timezoneOffsetSeconds) * 1000).getUTCDay();
}

// Short date = the user's date format without the year ("30/11", "11/30", "11-30").
export function formatShortDate(unixSeconds: number, timezoneOffsetSeconds: number, dateFormat: DateFormat): string {
  const full = formatDate(unixSeconds, timezoneOffsetSeconds, dateFormat);
  return dateFormat.startsWith('YYYY') ? full.slice(5) : full.slice(0, 5);
}

// Daily rain/snow are plain mm totals; absent both = no amount to show (pop alone still renders).
function precipitationMm(day: Daily): number | undefined {
  if (day.rain === undefined && day.snow === undefined) return undefined;
  return (day.rain ?? 0) + (day.snow ?? 0);
}

// "{pop}% · {amount}"; either half alone when the other is absent, undefined when both are.
function dailyPrecipText(day: Daily, units: UnitSettings, t: TFunction): string | undefined {
  const amountMm = precipitationMm(day);
  const pop = day.pop === undefined ? undefined : t('units:percent', { value: popPercent(day.pop) });
  const amount =
    amountMm === undefined
      ? undefined
      : `${convertPrecipitation(amountMm, units.precipitation)} ${t(`units:precipitation.${units.precipitation}`)}`;
  if (pop !== undefined && amount !== undefined) return t('forecast:dailyPrecip', { pop, amount });
  return pop ?? amount;
}

type DayLabelProps = { day: Daily; isToday: boolean; timezoneOffset: number; dateFormat: DateFormat };

function DayLabel({ day, isToday, timezoneOffset, dateFormat }: DayLabelProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  return (
    <View style={{ width: DAY_COLUMN_WIDTH }}>
      <Text
        numberOfLines={1}
        style={[theme.type.label, { color: isToday ? theme.colors.accent.sky : theme.colors.text.primary }]}
      >
        {isToday ? t('common:today') : t(`forecast:weekdayShort.${locationWeekday(day.dt, timezoneOffset)}`)}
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
};

function DailyRow({ day, isToday, isLast, timezoneOffset, units }: DailyRowProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const condition = day.weather?.[0];
  const max = day.temp?.max;
  const min = day.temp?.min;
  const degrees = (celsius: number) => t('units:degrees', { value: convertTemperature(celsius, units.temperature) });
  const precipText = dailyPrecipText(day, units, t);

  return (
    <View
      testID="daily-row"
      style={[
        styles.row,
        { minHeight: theme.layout.rowMinHeight.daily, gap: theme.space.md },
        !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.border.divider },
      ]}
    >
      <DayLabel day={day} isToday={isToday} timezoneOffset={timezoneOffset} dateFormat={units.dateFormat} />
      <WeatherGlyph id={condition?.id} icon={condition?.icon} size={theme.icon.daily} />
      <View style={styles.middle}>
        {condition?.description === undefined ? null : (
          <Text numberOfLines={1} style={[theme.type.body, { color: theme.colors.text.primary }]}>
            {condition.description}
          </Text>
        )}
        {precipText === undefined ? null : (
          <View style={[styles.precip, { gap: theme.space.xs }]}>
            <RainDrop color={theme.colors.accent.sky} />
            <Text style={[theme.type.caption, { color: theme.colors.accent.sky }]}>{precipText}</Text>
          </View>
        )}
      </View>
      {max === undefined || min === undefined ? null : (
        <Text
          style={[
            theme.type.bodyL,
            { fontWeight: '500', fontFamily: theme.type.label.fontFamily, color: theme.colors.text.primary },
          ]}
        >
          {t('forecast:highLow', { high: degrees(max), low: degrees(min) })}
        </Text>
      )}
    </View>
  );
}

type DailyListProps = {
  daily: Daily[];
  timezoneOffset: number;
};

export function DailyList({ daily, timezoneOffset }: DailyListProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const units = useSettingsStore((state) => state.units);

  return (
    <View>
      <SectionHeader title={t('home:section.daily')} onWeather onPressMore={() => router.push('/daily')} />
      <Card padding="list">
        {daily.map((day, index) => (
          <DailyRow
            key={day.dt}
            day={day}
            isToday={index === 0}
            isLast={index === daily.length - 1}
            timezoneOffset={timezoneOffset}
            units={units}
          />
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  middle: { flex: 1 },
  precip: { flexDirection: 'row', alignItems: 'center' },
});
