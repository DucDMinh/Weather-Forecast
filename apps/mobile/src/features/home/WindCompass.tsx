// Home block 10 "Wind & Pressure" (R-21, design-spec §4.19): SectionHeader + compass card. No map.
// Values follow the Settings units (R-23); a field missing from the payload hides its row (never "--").
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import type { UnitSettings, WindSpeedUnit } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { SectionHeader } from '@/ui/SectionHeader';
import type { Current } from '@/weather/types';
import { convertPressure, convertWindSpeed, roundForDisplay } from '@/weather/units';

export type WindDirectionKey = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';
const WIND_DIRECTIONS: readonly WindDirectionKey[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** 8-point compass name for a meteorological bearing (degrees the wind blows from). */
export function windDirectionKey(degrees: number): WindDirectionKey {
  const normalized = ((degrees % 360) + 360) % 360;
  return WIND_DIRECTIONS[Math.round(normalized / 45) % 8] ?? 'N';
}

type WindSpeedText = { value: string; unit?: string };

// Beaufort replaces "number + unit" with "Force n" (design-spec §4.19).
function windSpeedText(metersPerSecond: number, unit: WindSpeedUnit, t: TFunction): WindSpeedText {
  const converted = convertWindSpeed(metersPerSecond, unit);
  if (unit === 'beaufort') return { value: t('units:beaufortForce', { level: converted }) };
  return { value: String(converted), unit: t(`units:windSpeed.${unit}`) };
}

function joinSpeed({ value, unit }: WindSpeedText): string {
  return unit ? `${value} ${unit}` : value;
}

const COMPASS_SIZE = 120;
const COMPASS_CENTER = COMPASS_SIZE / 2;
const DOT_RING_RADIUS = 44;
const DOT_RING_STEP_DEG = 30;
const LETTER_BOX = 16;
const LETTER_INSET = 4;
const CARDINALS = [
  { key: 'N', top: LETTER_INSET, left: COMPASS_CENTER - LETTER_BOX / 2 },
  { key: 'E', top: COMPASS_CENTER - LETTER_BOX / 2, left: COMPASS_SIZE - LETTER_BOX - LETTER_INSET },
  { key: 'S', top: COMPASS_SIZE - LETTER_BOX - LETTER_INSET, left: COMPASS_CENTER - LETTER_BOX / 2 },
  { key: 'W', top: COMPASS_CENTER - LETTER_BOX / 2, left: LETTER_INSET },
] as const;
// No dot at the cardinal bearings (multiples of 90°): those spots hold the N/E/S/W letters.
const RING_DOTS = Array.from({ length: 360 / DOT_RING_STEP_DEG }, (_, index) => index * DOT_RING_STEP_DEG).flatMap(
  (bearing) => {
    if (bearing % 90 === 0) return [];
    const radians = (bearing * Math.PI) / 180;
    return [{ x: COMPASS_CENTER + DOT_RING_RADIUS * Math.sin(radians), y: COMPASS_CENTER - DOT_RING_RADIUS * Math.cos(radians) }];
  },
);
// Needle drawn pointing north: a long accent head and a short muted tail, so rotating it by `wind_deg`
// points the head at the bearing the wind comes from (matching "Direction {deg}° · {name}") and
// 50° vs 230° read differently.
const NEEDLE_HALF_WIDTH = 7;
const NEEDLE_HEAD_TIP_Y = 22;
const NEEDLE_TAIL_TIP_Y = COMPASS_CENTER + 22;
const NEEDLE_HEAD_PATH = `M ${COMPASS_CENTER} ${NEEDLE_HEAD_TIP_Y} L ${COMPASS_CENTER + NEEDLE_HALF_WIDTH} ${COMPASS_CENTER} L ${COMPASS_CENTER - NEEDLE_HALF_WIDTH} ${COMPASS_CENTER} Z`;
const NEEDLE_TAIL_PATH = `M ${COMPASS_CENTER + NEEDLE_HALF_WIDTH} ${COMPASS_CENTER} L ${COMPASS_CENTER} ${NEEDLE_TAIL_TIP_Y} L ${COMPASS_CENTER - NEEDLE_HALF_WIDTH} ${COMPASS_CENTER} Z`;
// Letter boxes are 16 dp; capping the font scale keeps an 11 dp letter (≤ 13.2 dp) inside its box.
const LETTER_MAX_FONT_SCALE = 1.2;

function Compass({ degrees }: { degrees: number | undefined }) {
  const theme = useTheme();
  const { t } = useTranslation('metrics');
  return (
    <View importantForAccessibility="no" accessibilityElementsHidden style={styles.compass}>
      <Svg width={COMPASS_SIZE} height={COMPASS_SIZE} style={StyleSheet.absoluteFill}>
        <Circle cx={COMPASS_CENTER} cy={COMPASS_CENTER} r={COMPASS_CENTER} fill={theme.colors.bg.raised} />
        {RING_DOTS.map(({ x, y }) => (
          <Circle key={`${x}-${y}`} cx={x} cy={y} r={1.5} fill={theme.colors.border.decor} />
        ))}
      </Svg>
      {CARDINALS.map(({ key, top, left }) => (
        <Text
          key={key}
          maxFontSizeMultiplier={LETTER_MAX_FONT_SCALE}
          style={[
            styles.letter,
            { top, left, fontSize: 11, color: key === 'N' ? theme.colors.accent.sky : theme.colors.text.secondary },
          ]}
        >
          {t(`compass.${key}`)}
        </Text>
      ))}
      {degrees !== undefined && (
        <View testID="wind-needle" style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${degrees}deg` }] }]}>
          <Svg width={COMPASS_SIZE} height={COMPASS_SIZE}>
            <Path testID="wind-needle-tail" d={NEEDLE_TAIL_PATH} fill={theme.colors.border.decor} />
            <Path testID="wind-needle-head" d={NEEDLE_HEAD_PATH} fill={theme.colors.accent.violet} />
          </Svg>
        </View>
      )}
    </View>
  );
}

function StatRow({ label, value, testID }: { label: string; value: string; testID: string }) {
  const theme = useTheme();
  return (
    <View testID={testID} accessible accessibilityLabel={`${label}, ${value}`} style={styles.statRow}>
      <Text style={[theme.type.bodyS, { color: theme.colors.text.secondary }]}>{label}</Text>
      <Text style={[theme.type.bodyS, { color: theme.colors.text.primary }]}>{value}</Text>
    </View>
  );
}

type WindReadings = { speed?: WindSpeedText; heading?: string; gust?: string; pressure?: string };

function buildWindReadings(current: Current, units: UnitSettings, t: TFunction): WindReadings {
  const { wind_speed: speed, wind_deg: degrees, wind_gust: gust, pressure } = current;
  return {
    speed: speed === undefined ? undefined : windSpeedText(speed, units.windSpeed, t),
    heading:
      degrees === undefined
        ? undefined
        : t('metrics:windHeading', {
            degrees: roundForDisplay(degrees, 0),
            direction: t(`metrics:direction.${windDirectionKey(degrees)}`),
          }),
    gust: gust === undefined ? undefined : joinSpeed(windSpeedText(gust, units.windSpeed, t)),
    pressure:
      pressure === undefined
        ? undefined
        : `${convertPressure(pressure, units.pressure)} ${t(`units:pressure.${units.pressure}`)}`,
  };
}

type WindCompassProps = { current: Current };

export function WindCompass({ current }: WindCompassProps) {
  const theme = useTheme();
  const { t } = useTranslation(['metrics', 'units', 'home']);
  const units = useSettingsStore((state) => state.units);
  const { speed, heading, gust, pressure } = buildWindReadings(current, units, t);
  if (!speed && !heading && !gust && !pressure) return null;
  const hasTop = Boolean(speed || heading);
  const hasBottom = Boolean(gust || pressure);

  return (
    <View testID="wind-block">
      <SectionHeader title={t('home:section.windPressure')} onWeather />
      <Card style={[styles.card, { gap: theme.space.xl }]}>
        <Compass degrees={current.wind_deg} />
        <View style={[styles.details, { gap: theme.space.sm }]}>
          {speed && (
            <View accessible accessibilityLabel={`${t('metrics:windSpeed')}, ${joinSpeed(speed)}`} style={styles.speedRow}>
              <Text style={[theme.type.headline, { color: theme.colors.text.primary }]}>{speed.value}</Text>
              {speed.unit !== undefined && <Text style={[theme.type.bodyS, { color: theme.colors.text.secondary }]}>{speed.unit}</Text>}
            </View>
          )}
          {heading && <Text style={[theme.type.label, { color: theme.colors.text.secondaryStrong }]}>{heading}</Text>}
          {hasTop && hasBottom && (
            <View testID="wind-divider" style={[styles.divider, { backgroundColor: theme.colors.border.divider }]} />
          )}
          {gust && <StatRow testID="wind-gust" label={t('metrics:windGust')} value={gust} />}
          {pressure && <StatRow testID="pressure" label={t('metrics:pressure')} value={pressure} />}
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center' },
  compass: { width: COMPASS_SIZE, height: COMPASS_SIZE },
  letter: { position: 'absolute', width: LETTER_BOX, height: LETTER_BOX, lineHeight: LETTER_BOX, textAlign: 'center' },
  details: { flex: 1, minWidth: 0 },
  speedRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  statRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  divider: { height: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
});
