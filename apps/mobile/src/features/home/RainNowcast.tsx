import { ChevronRight, Umbrella } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, LayoutAnimation, Pressable, StyleSheet, Text, View } from 'react-native';

import type { PrecipitationUnit, TimeFormat } from '@/settings/schema';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { formatDecimal, formatTime } from '@/weather/format';
import type { Minutely } from '@/weather/types';
import { convertPrecipitation } from '@/weather/units';

export type MinuteSample = { dt: number; precipitation: number };

export type RainNowcastState =
  | { kind: 'none' }
  | { kind: 'startsAt'; at: number }
  | { kind: 'stopsAt'; at: number }
  | { kind: 'continues' };

const CHART_MINUTES = 60;
// Bars scale to max(2 mm/h, wettest minute) so light drizzle does not fill the chart (design-spec §4.30).
const MIN_CHART_SCALE_MM_PER_HOUR = 2;
const AXIS_MINUTES = [15, 30, 45, 60] as const;

// A minute without `dt` cannot be placed on the timeline; a missing amount means no rain recorded.
export function toMinuteSamples(minutely: Minutely[] | undefined): MinuteSample[] {
  const samples: MinuteSample[] = [];
  for (const minute of (minutely ?? []).slice(0, CHART_MINUTES)) {
    if (minute.dt !== undefined) samples.push({ dt: minute.dt, precipitation: minute.precipitation ?? 0 });
  }
  return samples;
}

// The 4 sentences of the 60-minute rain line (S2 block 3); null = no minutely data, the line is hidden.
export function deriveRainNowcast(samples: MinuteSample[]): RainNowcastState | null {
  if (samples.length === 0) return null;
  const rainingNow = samples[0].precipitation > 0;
  const change = samples.find((sample) => sample.precipitation > 0 !== rainingNow);
  if (rainingNow) return change ? { kind: 'stopsAt', at: change.dt } : { kind: 'continues' };
  return change ? { kind: 'startsAt', at: change.dt } : { kind: 'none' };
}

// null = OS has not answered yet; treated as "reduce" so nobody who opted out sees an animated frame.
function useReduceMotion(): boolean | null {
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(
      (enabled) => mounted && setReduceMotion(enabled),
      () => mounted && setReduceMotion(true),
    );
    return () => {
      mounted = false;
    };
  }, []);
  return reduceMotion;
}

type RainNowcastProps = {
  /** Absent and `[]` both hide the whole line. */
  minutely: Minutely[] | undefined;
  timezoneOffsetSeconds: number;
  timeFormat: TimeFormat;
  precipitationUnit: PrecipitationUnit;
};

// 60-minute rain line; tapping expands the MinutelyChart in place (OQ-D3). Expanded state is local, so the
// Home pager keying each page by location makes it reset on location change (§4.30).
export function RainNowcast({ minutely, timezoneOffsetSeconds, timeFormat, precipitationUnit }: RainNowcastProps) {
  const { t } = useTranslation();
  const { colors, type, icon, motion } = useTheme();
  const reduceMotion = useReduceMotion();
  const [expanded, setExpanded] = useState(false);
  const samples = toMinuteSamples(minutely);
  const nowcast = deriveRainNowcast(samples);
  if (!nowcast) return null;

  const time = (at: number) => formatTime(at, timezoneOffsetSeconds, timeFormat, t);
  const sentence =
    nowcast.kind === 'startsAt' || nowcast.kind === 'stopsAt'
      ? t(`forecast:rainLine.${nowcast.kind}`, { time: time(nowcast.at) })
      : t(`forecast:rainLine.${nowcast.kind}`);

  const toggle = () => {
    if (reduceMotion === false) {
      LayoutAnimation.configureNext(
        LayoutAnimation.create(motion.base, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity),
      );
    }
    setExpanded((open) => !open);
  };

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={toggle}
        testID="rain-nowcast-row"
        style={styles.row}
      >
        <Umbrella size={icon.sm} color={colors.glyph.rain} />
        <Text style={[type.body, styles.sentence, { color: colors.onWeather.primary }]}>{sentence}</Text>
        <View style={expanded ? styles.chevronOpen : undefined}>
          <ChevronRight size={icon.inline} color={colors.onWeather.secondary} />
        </View>
      </Pressable>
      {expanded ? <MinutelyChart samples={samples} formatAt={time} precipitationUnit={precipitationUnit} /> : null}
    </View>
  );
}

type MinutelyChartProps = {
  samples: MinuteSample[];
  formatAt: (unixSeconds: number) => string;
  precipitationUnit: PrecipitationUnit;
};

// design-spec §4.30: one bar per minute over a bg.raised track, axis Now · +15 … +60 min.
function MinutelyChart({ samples, formatAt, precipitationUnit }: MinutelyChartProps) {
  const { t, i18n } = useTranslation();
  const { colors, type } = useTheme();
  const rainy = samples.filter((sample) => sample.precipitation > 0);

  if (rainy.length === 0) {
    return (
      <Card testID="minutely-chart" glass style={styles.card}>
        <Text style={[type.body, { color: colors.text.primary }]}>{t('forecast:rainLine.none')}</Text>
      </Card>
    );
  }

  const peak = Math.max(...rainy.map((sample) => sample.precipitation));
  const scale = Math.max(MIN_CHART_SCALE_MM_PER_HOUR, peak);
  const summary = t('forecast:minutely.a11ySummary', {
    start: formatAt(rainy[0].dt),
    end: formatAt(rainy[rainy.length - 1].dt),
    amount: t('home:rainRate', {
      value: formatDecimal(convertPrecipitation(peak, precipitationUnit), i18n.language),
      unit: t(`units:precipitation.${precipitationUnit}`),
    }),
  });

  return (
    <Card testID="minutely-chart" glass style={styles.card}>
      <View accessible accessibilityLabel={summary} style={styles.bars}>
        {samples.map((sample) => (
          <View key={sample.dt} style={[styles.track, { backgroundColor: colors.bg.raised }]}>
            <View
              testID="minutely-bar"
              style={{ height: `${(sample.precipitation / scale) * 100}%`, backgroundColor: colors.glyph.rain }}
            />
          </View>
        ))}
      </View>
      <View importantForAccessibility="no-hide-descendants" style={styles.axis}>
        <Text style={[type.caption, { color: colors.text.secondary }]}>{t('forecast:minutely.axisNow')}</Text>
        {AXIS_MINUTES.map((minutes) => (
          <Text key={minutes} style={[type.caption, { color: colors.text.secondary }]}>
            {t('forecast:minutely.axisMinutes', { minutes })}
          </Text>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44 },
  sentence: { flexShrink: 1 },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
  card: { padding: 16, marginTop: 8 },
  bars: { flexDirection: 'row', alignItems: 'stretch', gap: 1, height: 96 },
  track: { flex: 1, justifyContent: 'flex-end' },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
});
