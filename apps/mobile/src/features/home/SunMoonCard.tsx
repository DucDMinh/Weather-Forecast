// Home block 9 "Sun & Moon" (R-21, design-spec §4.18): SectionHeader + sun-arc card + moon card (gap 12).
// Times are shown in the location's time zone. Missing sun times → "no sun today" card; missing moonrise/moonset
// keeps its slot with a status line (CR-001) so the moon row never changes layout between days.
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import type { TimeFormat } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { SectionHeader } from '@/ui/SectionHeader';
import { formatTime } from '@/weather/format';
import type { Daily } from '@/weather/types';

export type MoonPhaseKey =
  | 'newMoon'
  | 'waxingCrescent'
  | 'firstQuarter'
  | 'waxingGibbous'
  | 'fullMoon'
  | 'waningGibbous'
  | 'lastQuarter'
  | 'waningCrescent';

const MOON_PHASES: readonly MoonPhaseKey[] = [
  'newMoon',
  'waxingCrescent',
  'firstQuarter',
  'waxingGibbous',
  'fullMoon',
  'waningGibbous',
  'lastQuarter',
  'waningCrescent',
];

// OWM `moon_phase` is a 0–1 cycle (0/1 new, 0.25 first quarter, 0.5 full, 0.75 last quarter).
// Rounding to the nearest eighth gives each of the 8 names an equal slice centred on its phase,
// so e.g. 0.49 still reads "Full moon" instead of only the exact value 0.5.
export function moonPhaseKey(phase: number | undefined): MoonPhaseKey | undefined {
  if (phase === undefined || !(phase >= 0 && phase <= 1)) return undefined;
  return MOON_PHASES[Math.round(phase * 8) % 8];
}

/** Share of daylight elapsed at `now` (0–1), or undefined before sunrise / after sunset. */
export function sunProgress(now: number, sunrise: number, sunset: number): number | undefined {
  if (sunset <= sunrise || now < sunrise || now > sunset) return undefined;
  return (now - sunrise) / (sunset - sunrise);
}

// Sun arc drawn on a fixed viewBox and stretched to the card width.
const ARC_WIDTH = 280;
const ARC_HEIGHT = 120;
const ARC_RADIUS = 110;
const ARC_CENTER_X = ARC_WIDTH / 2;
const HORIZON_Y = ARC_HEIGHT - 4;
const SUN_DOT_RADIUS = 4.5;

function pointOnSunArc(progress: number): { x: number; y: number } {
  const radians = Math.PI * (1 - progress);
  return { x: ARC_CENTER_X + ARC_RADIUS * Math.cos(radians), y: HORIZON_Y - ARC_RADIUS * Math.sin(radians) };
}

function sunArcPath(progress: number): string {
  const start = pointOnSunArc(0);
  const end = pointOnSunArc(progress);
  return `M ${start.x} ${start.y} A ${ARC_RADIUS} ${ARC_RADIUS} 0 0 1 ${end.x} ${end.y}`;
}

function SunArc({ progress }: { progress: number | undefined }) {
  const theme = useTheme();
  const sun = progress === undefined ? undefined : pointOnSunArc(progress);
  return (
    <Svg width="100%" height={ARC_HEIGHT} viewBox={`0 0 ${ARC_WIDTH} ${ARC_HEIGHT}`}>
      <Line x1={0} y1={HORIZON_Y} x2={ARC_WIDTH} y2={HORIZON_Y} stroke={theme.colors.border.decor} strokeWidth={1} />
      <Path d={sunArcPath(1)} stroke={theme.colors.accent.violet} strokeWidth={2} strokeDasharray="4 6" fill="none" />
      {progress !== undefined && sun && (
        <>
          <Path d={sunArcPath(progress)} stroke={theme.colors.glyph.sun} strokeWidth={2} fill="none" />
          <Circle testID="sun-dot" cx={sun.x} cy={sun.y} r={SUN_DOT_RADIUS} fill={theme.colors.glyph.sun} />
        </>
      )}
    </Svg>
  );
}

// Lit part of a 56 dp moon: the limb semicircle on the lit side, closed by the terminator,
// an ellipse whose half-width shrinks to 0 at the quarters (waxing = lit on the right).
const MOON_SIZE = 56;
const MOON_RADIUS = MOON_SIZE / 2;

function moonLitPath(phase: number): string {
  const waxing = phase < 0.5;
  const terminatorCos = Math.cos(2 * Math.PI * phase);
  const crescent = terminatorCos > 0;
  const terminatorRx = MOON_RADIUS * Math.abs(terminatorCos);
  const limbSweep = waxing ? 1 : 0;
  const terminatorSweep = waxing === crescent ? 0 : 1;
  const c = MOON_RADIUS;
  return `M ${c} 0 A ${c} ${c} 0 0 ${limbSweep} ${c} ${MOON_SIZE} A ${terminatorRx} ${c} 0 0 ${terminatorSweep} ${c} 0 Z`;
}

function MoonGlyph({ phase }: { phase: number }) {
  const theme = useTheme();
  return (
    <View importantForAccessibility="no" accessibilityElementsHidden>
      <Svg width={MOON_SIZE} height={MOON_SIZE}>
        <Circle cx={MOON_RADIUS} cy={MOON_RADIUS} r={MOON_RADIUS} fill={theme.colors.glyph.moonShadow} />
        <Path d={moonLitPath(phase)} fill={theme.colors.glyph.moonLit} />
      </Svg>
    </View>
  );
}

type TimeStatProps = { label: string; unixSeconds: number; timezoneOffset: number; timeFormat: TimeFormat; testID: string };

function TimeStat({ label, unixSeconds, timezoneOffset, timeFormat, testID }: TimeStatProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const time = formatTime(unixSeconds, timezoneOffset, timeFormat, t);
  return (
    <View testID={testID} accessible accessibilityLabel={`${label}, ${time}`} style={styles.stat}>
      <Text style={[theme.type.label, { color: theme.colors.text.secondary }]}>{label}</Text>
      <Text style={[theme.type.screenTitle, { color: theme.colors.text.primary }]}>{time}</Text>
    </View>
  );
}

// OWM omits moonrise/moonset on days the moon does not rise/set; the slot stays with a status line
// so the 3-part moon row keeps its layout. Wraps within MISSING_TEXT_MAX_WIDTH to keep the card height.
const MISSING_TEXT_MAX_WIDTH = 96;

type MissingStatProps = { label: string; text: string; testID: string };

function MissingStat({ label, text, testID }: MissingStatProps) {
  const theme = useTheme();
  return (
    <View testID={testID} accessible accessibilityLabel={`${label}, ${text}`} style={styles.stat}>
      <Text style={[theme.type.label, { color: theme.colors.text.secondary }]}>{label}</Text>
      <Text style={[theme.type.bodyS, styles.missingText, { color: theme.colors.text.secondary }]}>{text}</Text>
    </View>
  );
}

type CardBodyProps = { today: Daily; timezoneOffset: number; timeFormat: TimeFormat };

function SunCard({ today, now, timezoneOffset, timeFormat }: CardBodyProps & { now: number }) {
  const theme = useTheme();
  const { t } = useTranslation('astro');
  const { sunrise, sunset } = today;
  // Polar day/night: OWM omits sunrise/sunset, so there is no arc to draw.
  if (sunrise === undefined || sunset === undefined) {
    return (
      <Card testID="sun-card" glass>
        <Text style={[theme.type.body, { color: theme.colors.text.secondaryStrong }]}>{t('noSunToday')}</Text>
      </Card>
    );
  }
  return (
    <Card testID="sun-card" glass style={{ gap: theme.space.md }}>
      <View importantForAccessibility="no" accessibilityElementsHidden>
        <SunArc progress={sunProgress(now, sunrise, sunset)} />
      </View>
      <View style={styles.statRow}>
        <TimeStat testID="sunrise" label={t('sunrise')} unixSeconds={sunrise} timezoneOffset={timezoneOffset} timeFormat={timeFormat} />
        <TimeStat testID="sunset" label={t('sunset')} unixSeconds={sunset} timezoneOffset={timezoneOffset} timeFormat={timeFormat} />
      </View>
    </Card>
  );
}

function MoonCard({ today, timezoneOffset, timeFormat }: CardBodyProps) {
  const theme = useTheme();
  const { t } = useTranslation('astro');
  const { moonrise, moonset, moon_phase: phase } = today;
  const phaseKey = moonPhaseKey(phase);
  if (moonrise === undefined && moonset === undefined && phaseKey === undefined) return null;
  return (
    <Card testID="moon-card" glass style={[styles.statRow, { gap: theme.space.md }]}>
      {moonrise !== undefined ? (
        <TimeStat testID="moonrise" label={t('moonrise')} unixSeconds={moonrise} timezoneOffset={timezoneOffset} timeFormat={timeFormat} />
      ) : (
        <MissingStat testID="moonrise" label={t('moonrise')} text={t('noMoonrise')} />
      )}
      {phase !== undefined && phaseKey !== undefined && (
        <View style={[styles.phase, { gap: theme.space.xs }]}>
          <MoonGlyph phase={phase} />
          <Text style={[theme.type.label, styles.phaseName, { color: theme.colors.text.primary }]}>
            {t(`moonPhase.${phaseKey}`)}
          </Text>
        </View>
      )}
      {moonset !== undefined ? (
        <TimeStat testID="moonset" label={t('moonset')} unixSeconds={moonset} timezoneOffset={timezoneOffset} timeFormat={timeFormat} />
      ) : (
        <MissingStat testID="moonset" label={t('moonset')} text={t('noMoonset')} />
      )}
    </Card>
  );
}

type SunMoonCardProps = {
  /** `daily[0]` = today in the location's time zone; undefined when the payload has no daily data. */
  today: Daily | undefined;
  /** Observation time (`current.dt`) that places the sun dot — not the device clock. */
  now: number;
  timezoneOffset: number;
};

export function SunMoonCard({ today, now, timezoneOffset }: SunMoonCardProps) {
  const theme = useTheme();
  const { t } = useTranslation('home');
  const timeFormat = useSettingsStore((state) => state.units.timeFormat);
  if (!today) return null;
  return (
    <View testID="sun-moon-block">
      <SectionHeader title={t('section.sunMoon')} onWeather />
      <View style={{ gap: theme.space.md }}>
        <SunCard today={today} now={now} timezoneOffset={timezoneOffset} timeFormat={timeFormat} />
        <MoonCard today={today} timezoneOffset={timezoneOffset} timeFormat={timeFormat} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  statRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stat: { alignItems: 'center', gap: 2 },
  missingText: { textAlign: 'center', maxWidth: MISSING_TEXT_MAX_WIDTH },
  phase: { flex: 1, alignItems: 'center' },
  phaseName: { textAlign: 'center' },
});
