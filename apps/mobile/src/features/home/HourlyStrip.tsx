// Home block 5 (design-spec §4.5, R-21): first 6 hours + "More" link to the hourly detail screen.
// Values arrive metric and in UTC; units and the location's clock are applied here at render time.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import { useSettingsStore } from '@/settings/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { RainDrop } from '@/ui/RainDrop';
import { SectionHeader } from '@/ui/SectionHeader';
import { WeatherGlyph } from '@/ui/WeatherGlyph';
import { formatHourLabel, popPercent } from '@/weather/format';
import type { Hourly } from '@/weather/types';
import { convertTemperature } from '@/weather/units';

const STRIP_HOURS = 6;
const TEMP_LINE_HEIGHT = 22;
const TEMP_DOT_RADIUS = 3.5;

function TemperatureLine({ temps }: { temps: (number | undefined)[] }) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const known = temps.flatMap((temp, index) => (temp === undefined ? [] : [{ temp, index }]));
  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);

  let points: { x: number; y: number }[] = [];
  if (width > 0 && known.length > 0) {
    const values = known.map((point) => point.temp);
    const min = Math.min(...values);
    const span = Math.max(...values) - min || 1;
    const usable = TEMP_LINE_HEIGHT - TEMP_DOT_RADIUS * 2;
    points = known.map(({ temp, index }) => ({
      x: (width * (index + 0.5)) / temps.length,
      // Warmer = higher on screen.
      y: TEMP_DOT_RADIUS + usable * (1 - (temp - min) / span),
    }));
  }

  return (
    <View
      onLayout={onLayout}
      style={{ height: TEMP_LINE_HEIGHT, marginTop: theme.space.sm }}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {points.length > 0 ? (
        <Svg width={width} height={TEMP_LINE_HEIGHT}>
          <Polyline
            points={points.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke={theme.colors.accent.violet}
            strokeWidth={2}
          />
          {points.map((p) => (
            <Circle key={p.x} cx={p.x} cy={p.y} r={TEMP_DOT_RADIUS} fill={theme.colors.text.primary} />
          ))}
        </Svg>
      ) : null}
    </View>
  );
}

// One spoken element per column. The full template needs every part; with a field absent we read only
// what exists, so TalkBack never announces a value the screen does not show (e.g. a fake '0%').
function hourA11yLabel(time: string, temp: string | undefined, condition: string | undefined, pop: string | undefined, t: TFunction) {
  if (temp !== undefined && condition !== undefined && pop !== undefined) {
    return t('forecast:hourlyColumnA11y', { time, temp, condition, pop });
  }
  const popPhrase = pop === undefined ? undefined : t('forecast:popChance', { pop });
  return [time, temp, condition, popPhrase].filter((part) => part !== undefined).join(', ');
}

type HourlyColumnProps = {
  hour: Hourly;
  isNow: boolean;
  time: string;
  temp: number | undefined;
};

function HourlyColumn({ hour, isNow, time, temp }: HourlyColumnProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const condition = hour.weather?.[0];
  const label = isNow ? t('common:now') : time;
  const tempText = temp === undefined ? undefined : t('units:degrees', { value: temp });
  const popText = hour.pop === undefined ? undefined : t('units:percent', { value: popPercent(hour.pop) });

  return (
    <View
      testID='hourly-column'
      accessible
      accessibilityLabel={hourA11yLabel(label, tempText, condition?.description, popText, t)}
      style={[styles.column, { gap: theme.space.sm }]}
    >
      {/* 6 columns ≈ 53 dp at 375 width; a 12h label ('11:00 PM') shrinks instead of truncating. */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
        style={[theme.type.label, { color: isNow ? theme.colors.accent.sky : theme.colors.text.secondaryStrong }]}
      >
        {label}
      </Text>
      <WeatherGlyph id={condition?.id} icon={condition?.icon} size={theme.icon.hourly} />
      {tempText === undefined ? null : (
        <Text
          style={[
            theme.type.bodyL,
            { fontWeight: '500', fontFamily: theme.type.label.fontFamily, color: theme.colors.text.primary },
          ]}
        >
          {tempText}
        </Text>
      )}
    </View>
  );
}

function PopRow({ hours }: { hours: Hourly[] }) {
  const theme = useTheme();
  const { t } = useTranslation();
  return (
    <View
      style={[styles.row, { marginTop: theme.space.sm }]}
      importantForAccessibility='no-hide-descendants'
      accessibilityElementsHidden
    >
      {hours.map((hour) => (
        <View key={hour.dt} style={[styles.popCell, { gap: theme.space.xs }]}>
          {hour.pop === undefined ? null : (
            <>
              <RainDrop color={theme.colors.accent.sky} />
              <Text style={[theme.type.caption, { color: theme.colors.accent.sky }]}>
                {t('units:percent', { value: popPercent(hour.pop) })}
              </Text>
            </>
          )}
        </View>
      ))}
    </View>
  );
}

type HourlyStripProps = {
  hourly: Hourly[];
  timezoneOffset: number;
};

export function HourlyStrip({ hourly, timezoneOffset }: HourlyStripProps) {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const units = useSettingsStore((state) => state.units);
  const hours = hourly.slice(0, STRIP_HOURS);
  const temps = hours.map((hour) =>
    hour.temp === undefined ? undefined : convertTemperature(hour.temp, units.temperature),
  );

  return (
    <View>
      <SectionHeader title={t('home:section.hourly')} onWeather onPressMore={() => router.push('/hourly')} />
      <Card style={{ paddingVertical: theme.space.lg, paddingHorizontal: theme.space.sm }}>
        <View style={styles.row}>
          {hours.map((hour, index) => (
            <HourlyColumn
              key={hour.dt}
              hour={hour}
              isNow={index === 0}
              time={formatHourLabel(hour.dt, timezoneOffset, units.timeFormat, t)}
              temp={temps[index]}
            />
          ))}
        </View>
        <TemperatureLine temps={temps} />
        <PopRow hours={hours} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  column: { flex: 1, alignItems: 'center' },
  popCell: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
