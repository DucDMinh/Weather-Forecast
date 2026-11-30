// Hand-drawn weather glyphs (R-28: no third-party illustrations), picked from the OWM condition code + day/night.
// Glyphs always sit next to a text description, so they are decorative and hidden from accessibility (token §1.6).

import { View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';

import { useTheme } from '../theme/ThemeProvider';
import type { ColorRoles } from '../theme/tokens';

export type GlyphKind =
  | 'sun'
  | 'moon'
  | 'partlyCloudyDay'
  | 'partlyCloudyNight'
  | 'cloud'
  | 'rain'
  | 'snow'
  | 'thunder'
  | 'fog';

/** Unknown or missing code: a plain cloud claims nothing about sun/rain, unlike the backdrop's sunny fallback. */
export const DEFAULT_GLYPH: GlyphKind = 'cloud';

export function glyphFor(id: number | undefined, icon: string | undefined): GlyphKind {
  if (id === undefined) return DEFAULT_GLYPH;
  const isNight = icon?.endsWith('n') ?? false;
  if (id === 800) return isNight ? 'moon' : 'sun';
  if (id === 801 || id === 802) return isNight ? 'partlyCloudyNight' : 'partlyCloudyDay';
  if (id === 803 || id === 804) return 'cloud';
  switch (Math.floor(id / 100)) {
    case 2:
      return 'thunder';
    case 3: // drizzle shares the rain glyph
    case 5:
      return 'rain';
    case 6:
      return 'snow';
    case 7:
      return 'fog';
    default:
      return DEFAULT_GLYPH;
  }
}

// All shapes are drawn on a 64×64 viewBox and scaled by `size`.
type GlyphColors = ColorRoles['glyph'];

function CloudShape({ color, transform }: { color: string; transform?: string }) {
  return (
    <G transform={transform} fill={color}>
      <Circle cx={24} cy={34} r={10} />
      <Circle cx={36} cy={27} r={13} />
      <Circle cx={47} cy={36} r={9} />
      <Rect x={14} y={34} width={42} height={14} rx={7} />
    </G>
  );
}

const SUN_RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

function SunShape({ color, cx, cy, core }: { color: string; cx: number; cy: number; core: number }) {
  const rayStart = core + 5;
  const rayEnd = core + 11;
  return (
    <G stroke={color} strokeWidth={4} strokeLinecap="round">
      <Circle cx={cx} cy={cy} r={core} fill={color} stroke="none" />
      {SUN_RAY_ANGLES.map((deg) => {
        const rad = (deg * Math.PI) / 180;
        return (
          <Line
            key={deg}
            x1={cx + rayStart * Math.cos(rad)}
            y1={cy + rayStart * Math.sin(rad)}
            x2={cx + rayEnd * Math.cos(rad)}
            y2={cy + rayEnd * Math.sin(rad)}
          />
        );
      })}
    </G>
  );
}

function MoonShape({ color, transform }: { color: string; transform?: string }) {
  // Crescent: outer arc of a 20-radius disc minus an offset inner arc.
  return <Path transform={transform} fill={color} d="M38 12 A20 20 0 1 0 52 40 A16 16 0 0 1 38 12 Z" />;
}

function FallingMarks({ kind, color }: { kind: 'rain' | 'snow'; color: string }) {
  const columns = [22, 32, 42];
  if (kind === 'snow') {
    return (
      <G fill={color}>
        {columns.map((x, i) => (
          <Circle key={x} cx={x} cy={i % 2 === 0 ? 50 : 57} r={3} />
        ))}
      </G>
    );
  }
  return (
    <G stroke={color} strokeWidth={4} strokeLinecap="round">
      {columns.map((x) => (
        <Line key={x} x1={x + 2} y1={46} x2={x - 2} y2={56} />
      ))}
    </G>
  );
}

const RAISED_CLOUD = 'translate(0 -8)';

function GlyphShapes({ kind, colors }: { kind: GlyphKind; colors: GlyphColors }) {
  switch (kind) {
    case 'sun':
      return <SunShape color={colors.sun} cx={32} cy={32} core={12} />;
    case 'moon':
      return <MoonShape color={colors.moonLit} />;
    case 'partlyCloudyDay':
      return (
        <>
          <SunShape color={colors.sun} cx={22} cy={22} core={8} />
          <CloudShape color={colors.cloud} transform="translate(8 6) scale(0.85)" />
        </>
      );
    case 'partlyCloudyNight':
      return (
        <>
          <MoonShape color={colors.moonLit} transform="translate(-8 -6) scale(0.8)" />
          <CloudShape color={colors.cloud} transform="translate(8 6) scale(0.85)" />
        </>
      );
    case 'rain':
    case 'snow':
      return (
        <>
          <CloudShape color={colors.cloud} transform={RAISED_CLOUD} />
          <FallingMarks kind={kind} color={kind === 'rain' ? colors.rain : colors.cloud} />
        </>
      );
    case 'thunder':
      return (
        <>
          <CloudShape color={colors.cloud} transform={RAISED_CLOUD} />
          <Path fill={colors.sun} d="M34 38 L24 52 H31 L28 62 L40 46 H33 L36 38 Z" />
        </>
      );
    case 'fog':
      return (
        <G stroke={colors.cloud} strokeWidth={4} strokeLinecap="round">
          <Line x1={12} y1={24} x2={52} y2={24} />
          <Line x1={8} y1={34} x2={48} y2={34} />
          <Line x1={16} y1={44} x2={56} y2={44} />
        </G>
      );
    case 'cloud':
      return <CloudShape color={colors.cloud} />;
  }
}

type WeatherGlyphProps = {
  /** OWM `weather[0].id`. */
  id: number | undefined;
  /** OWM `weather[0].icon`; suffix `n` selects the night variant. */
  icon: string | undefined;
  /** dp, from theme.icon (hourly 28, daily 30, hero 72). */
  size: number;
};

export function WeatherGlyph({ id, icon, size }: WeatherGlyphProps) {
  const theme = useTheme();
  const kind = glyphFor(id, icon);
  return (
    <View
      testID={`weather-glyph-${kind}`}
      importantForAccessibility="no"
      accessibilityElementsHidden
      style={{ width: size, height: size }}
    >
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <GlyphShapes kind={kind} colors={theme.colors.glyph} />
      </Svg>
    </View>
  );
}
