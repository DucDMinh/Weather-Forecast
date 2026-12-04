// Home block 5 (design-spec §4.5, R-21): first 6 hours + "More" link to the hourly detail screen.
// Values arrive metric and in UTC; units and the location's clock are applied here at render time.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type TextLayoutEvent,
} from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import { useSettingsStore } from '@/settings/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { RainDrop } from '@/ui/RainDrop';
import { SectionHeader } from '@/ui/SectionHeader';
import { WeatherGlyph } from '@/ui/WeatherGlyph';
import { formatHourStripParts, formatTime, popPercent, type HourStripParts } from '@/weather/format';
import type { Hourly } from '@/weather/types';
import { convertTemperature } from '@/weather/units';

const STRIP_HOURS = 6;
const TEMP_LINE_HEIGHT = 22;
const TEMP_DOT_RADIUS = 3.5;
// "now" label: Android does not shrink text, so the label is sized from its measured width (device verify #4).
// The base size comes from theme.type.label at render time; only the floor is a constant.
const NOW_LABEL_MIN_SIZE = 9;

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

// One-step fit: scale the base size by available/natural width, floored and clamped to the minimum.
// Text width is near-linear in font size, so a single step lands on the fit (no retry loop on Android).
export function fitNowFontSize(naturalWidth: number, availableWidth: number, baseSize: number): number {
  if (naturalWidth <= availableWidth) return baseSize;
  const scaled = Math.floor((baseSize * availableWidth) / naturalWidth);
  return Math.max(NOW_LABEL_MIN_SIZE, scaled);
}

// Sum of the line widths of a layout pass: a one-line measurement gives the natural width of the text.
function totalLineWidth(lines: TextLayoutEvent['nativeEvent']['lines']): number {
  return lines.reduce((sum, line) => sum + line.width, 0);
}

type NowLabelProps = { text: string; color: string };

// Now label: every now label (with or without a space) is shrunk in one step to fit its column, so it stays
// on one line. Android does not shrink text and a capped Text clips its second line, so the fit is by measurement.
function NowLabel({ text, color }: NowLabelProps) {
  const theme = useTheme();
  const baseSize = theme.type.label.fontSize;
  const [naturalWidth, setNaturalWidth] = useState<{ text: string; width: number } | undefined>(undefined);
  const [availableWidth, setAvailableWidth] = useState<number | undefined>(undefined);
  // Safety net: a now label still wrapping after the fit drops one more sp per pass, down to the minimum.
  const [extraSteps, setExtraSteps] = useState<{ text: string; steps: number }>({ text, steps: 0 });
  const measured = naturalWidth?.text === text ? naturalWidth.width : undefined;
  const isMeasured = measured !== undefined && availableWidth !== undefined;
  const fitted = isMeasured ? fitNowFontSize(measured, availableWidth, baseSize) : baseSize;
  const steps = extraSteps.text === text ? extraSteps.steps : 0;
  const size = Math.max(NOW_LABEL_MIN_SIZE, fitted - steps);

  // A wrap before measurement says nothing about the fit yet, so the safety net only counts after the fit.
  const onWrapCheck = (event: TextLayoutEvent) => {
    const wraps = event.nativeEvent.lines.length > 1;
    if (isMeasured && wraps && size > NOW_LABEL_MIN_SIZE) setExtraSteps({ text, steps: steps + 1 });
  };

  return (
    <>
      {/* Hidden, unwrapped copy at the base size: its one line gives the natural width. Absolute and 1000 dp
          wide so it never wraps and never moves the layout. */}
      <Text
        testID="now-measure"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        onTextLayout={(event: TextLayoutEvent) => setNaturalWidth({ text, width: totalLineWidth(event.nativeEvent.lines) })}
        style={[theme.type.label, styles.measure]}
      >
        {text}
      </Text>
      <Text
        testID="now-label"
        onLayout={(event: LayoutChangeEvent) => setAvailableWidth(event.nativeEvent.layout.width)}
        onTextLayout={onWrapCheck}
        style={[theme.type.label, styles.timeText, { color, fontSize: size }]}
      >
        {text}
      </Text>
    </>
  );
}

type HourlyColumnProps = {
  hour: Hourly;
  isNow: boolean;
  // Full clock for TalkBack (formatTime), e.g. "4:00 SA".
  spokenTime: string;
  // Split display label: the hour on top, the period (12h only) below.
  clock: HourStripParts;
  temp: number | undefined;
};

function HourlyColumn({ hour, isNow, spokenTime, clock, temp }: HourlyColumnProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const condition = hour.weather?.[0];
  const label = isNow ? t('common:now') : spokenTime;
  const tempText = temp === undefined ? undefined : t('units:degrees', { value: temp });
  const popText = hour.pop === undefined ? undefined : t('units:percent', { value: popPercent(hour.pop) });
  const color = isNow ? theme.colors.accent.sky : theme.colors.text.secondaryStrong;
  // 12h: the block holds a label line and a period line in every column (the now column gets a blank one).
  const isTwelveHour = clock.period !== undefined;

  return (
    <View
      testID='hourly-column'
      accessible
      accessibilityLabel={hourA11yLabel(label, tempText, condition?.description, popText, t)}
      style={[styles.column, { gap: theme.space.sm }]}
    >
      <View testID="hour-block">
        {/* No numberOfLines cap and no shrink: Android wraps a capped Text and clips its second line (device verify #2). */}
        {isNow ? (
          <NowLabel text={t('common:now')} color={color} />
        ) : (
          <Text style={[theme.type.label, styles.timeText, { color }]}>{clock.hour}</Text>
        )}
        {/* The now column gets a blank period line of the same caption style, so its block is as tall as the clock
            columns and the glyph and temperature line up. Not read aloud: the column is one accessible element. */}
        {isTwelveHour && isNow ? (
          <Text
            testID="hour-period-spacer"
            importantForAccessibility="no"
            style={[theme.type.caption, styles.timeText, { color }]}
          >
            {' '}
          </Text>
        ) : null}
        {isTwelveHour && !isNow ? (
          <Text testID="hour-period" style={[theme.type.caption, styles.timeText, { color }]}>
            {clock.period}
          </Text>
        ) : null}
      </View>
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
      <Card glass style={{ paddingVertical: theme.space.lg, paddingHorizontal: theme.space.sm }}>
        <View style={styles.row}>
          {hours.map((hour, index) => (
            <HourlyColumn
              key={hour.dt}
              hour={hour}
              isNow={index === 0}
              spokenTime={formatTime(hour.dt, timezoneOffset, units.timeFormat, t)}
              clock={formatHourStripParts(hour.dt, timezoneOffset, units.timeFormat, t)}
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
  // Stretch bounds each Text to its column, so centring works and a long word wraps inside the column.
  timeText: { alignSelf: 'stretch', textAlign: 'center' },
  measure: { position: 'absolute', left: 0, top: 0, width: 1000, opacity: 0 },
  popCell: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
