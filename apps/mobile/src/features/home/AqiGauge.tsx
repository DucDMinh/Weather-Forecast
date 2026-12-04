// Home block 7 "Air quality" (R-21, design-spec §4.17): SectionHeader + gauge card.
// Hidden as a whole (title included) when the backend has no air data (`air: null`, S2d).
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/theme/ThemeProvider';
import type { AqiLevel } from '@/theme/tokens';
import { Card } from '@/ui/Card';
import { SectionHeader } from '@/ui/SectionHeader';
import { roundForDisplay } from '@/weather/units';
import type { Air } from '@/weather/types';

export type Pollutant = 'pm2_5' | 'pm10' | 'o3' | 'no2';
const POLLUTANTS: readonly Pollutant[] = ['pm2_5', 'pm10', 'o3', 'no2'];

// Lower bound (µg/m³) of index levels 2–5 per pollutant, from the OWM Air Pollution API
// index table — the same scale the backend's `aqi` uses, so each bar matches the badge colour.
const POLLUTANT_LEVEL_FLOORS: Record<Pollutant, readonly [number, number, number, number]> = {
  pm2_5: [10, 25, 50, 75],
  pm10: [20, 50, 100, 200],
  o3: [60, 100, 140, 180],
  no2: [40, 70, 150, 200],
};

const AQI_LEVELS: readonly AqiLevel[] = [1, 2, 3, 4, 5];

export function pollutantLevel(pollutant: Pollutant, microgramsPerCubicMeter: number): AqiLevel {
  const floorsReached = POLLUTANT_LEVEL_FLOORS[pollutant].filter((floor) => microgramsPerCubicMeter >= floor).length;
  return AQI_LEVELS[floorsReached] ?? 5;
}

function toAqiLevel(aqi: number | undefined): AqiLevel | undefined {
  return AQI_LEVELS.find((level) => level === aqi);
}

// Gauge geometry (§4.17): 112 dp ring, stroke 10, 270° arc opening at the bottom.
const GAUGE_SIZE = 112;
const GAUGE_STROKE = 10;
const GAUGE_RADIUS = (GAUGE_SIZE - GAUGE_STROKE) / 2;
const GAUGE_START_DEG = 135;
const GAUGE_SWEEP_DEG = 270;

function pointOnGauge(degrees: number): string {
  const radians = (degrees * Math.PI) / 180;
  const center = GAUGE_SIZE / 2;
  return `${center + GAUGE_RADIUS * Math.cos(radians)} ${center + GAUGE_RADIUS * Math.sin(radians)}`;
}

function arcPath(sweepDeg: number): string {
  const largeArc = sweepDeg > 180 ? 1 : 0;
  return `M ${pointOnGauge(GAUGE_START_DEG)} A ${GAUGE_RADIUS} ${GAUGE_RADIUS} 0 ${largeArc} 1 ${pointOnGauge(GAUGE_START_DEG + sweepDeg)}`;
}

type PollutantReading = { pollutant: Pollutant; barLevel: AqiLevel; value: number; name: string };

function GaugeRing({ level }: { level: AqiLevel }) {
  const theme = useTheme();
  const { t } = useTranslation('metrics');
  return (
    <View style={styles.gauge}>
      <Svg width={GAUGE_SIZE} height={GAUGE_SIZE} style={StyleSheet.absoluteFill}>
        <Path d={arcPath(GAUGE_SWEEP_DEG)} stroke={theme.colors.bg.raised} strokeWidth={GAUGE_STROKE} strokeLinecap="round" fill="none" />
        <Path
          testID="aqi-gauge-value-arc"
          d={arcPath((GAUGE_SWEEP_DEG * level) / 5)}
          stroke={theme.colors.aqi[level].fg}
          strokeWidth={GAUGE_STROKE}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
      <Text style={[theme.type.displayS, { color: theme.colors.text.primary }]}>{level}</Text>
      <Text style={[theme.type.micro, { color: theme.colors.text.secondary }]}>{t('aqi.outOf')}</Text>
    </View>
  );
}

function PollutantGrid({ readings }: { readings: PollutantReading[] }) {
  const theme = useTheme();
  return (
    <View style={[styles.grid, { gap: theme.space.md }]}>
      {readings.map(({ pollutant, barLevel, value, name }) => (
        <View key={pollutant} testID={`aqi-pollutant-${pollutant}`} style={styles.cell}>
          <Text style={[theme.type.body, styles.cellValue, { color: theme.colors.text.primary }]}>{value}</Text>
          <View
            testID={`aqi-pollutant-bar-${pollutant}`}
            style={[styles.bar, { backgroundColor: theme.colors.aqi[barLevel].fg, borderRadius: theme.radius.bar }]}
          />
          <Text style={[theme.type.micro, { color: theme.colors.text.secondary }]}>{name}</Text>
        </View>
      ))}
    </View>
  );
}

type AqiGaugeProps = { air: Air | null };

export function AqiGauge({ air }: AqiGaugeProps) {
  const theme = useTheme();
  const { t } = useTranslation(['metrics', 'home']);
  const level = toAqiLevel(air?.aqi);
  // No usable index → nothing to draw the gauge with, so the block hides like `air: null`.
  if (!air || level === undefined) return null;

  const levelColors = theme.colors.aqi[level];
  const levelName = t(`metrics:aqi.level.${level}`);
  const readings: PollutantReading[] = POLLUTANTS.flatMap((pollutant) => {
    const value = air[pollutant];
    if (value === undefined) return [];
    const name = t(`metrics:aqi.pollutant.${pollutant}`);
    return [{ pollutant, barLevel: pollutantLevel(pollutant, value), value: roundForDisplay(value, 0), name }];
  });
  const a11yLabel = [
    t('metrics:aqi.a11ySummary', { index: level, level: levelName }),
    // Spoken names: TalkBack would spell the subscript in "O₃" / "NO₂" (design-spec §2 rule 6).
    ...readings.map(({ pollutant, value }) =>
      t('metrics:aqi.pollutantA11y', { name: t(`metrics:aqi.pollutantSpoken.${pollutant}`), value }),
    ),
  ].join('. ');

  return (
    <View testID="aqi-block">
      <SectionHeader title={t('home:section.airQuality')} onWeather />
      {/* Card has no a11y props, so this wrapper makes the whole gauge one TalkBack sentence (§0.6). */}
      <View accessible accessibilityLabel={a11yLabel}>
        <Card glass style={[styles.card, { gap: theme.space.xl }]}>
          <GaugeRing level={level} />
          <View style={[styles.details, { gap: theme.space.md }]}>
            <View
              testID="aqi-level-badge"
              style={[styles.badge, { backgroundColor: levelColors.container, borderRadius: theme.radius.pill }]}
            >
              <Text style={[theme.type.label, { color: levelColors.fg }]}>{levelName}</Text>
            </View>
            <PollutantGrid readings={readings} />
            <Text style={[theme.type.micro, { color: theme.colors.text.secondary }]}>{t('metrics:aqi.scaleNote')}</Text>
          </View>
        </Card>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center' },
  gauge: { width: GAUGE_SIZE, height: GAUGE_SIZE, alignItems: 'center', justifyContent: 'center' },
  details: { flex: 1, minWidth: 0 },
  badge: { alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  // Two pollutants per row: four cells side by side do not fit the right column at 375 dp.
  cell: { flexBasis: '40%', flexGrow: 1, gap: 4 },
  cellValue: { fontWeight: '500' },
  bar: { height: 4, alignSelf: 'stretch' },
});
