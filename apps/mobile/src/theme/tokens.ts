// Design tokens (Aether). Source of truth: .claude/skills/rust-mobile-guidelines/design-tokens.md.
// This is the ONLY file allowed to contain colour literals; components read roles via useTheme().
// `dark` and `light` must keep the exact same key set (enforced by tokens.test.ts).

export type ColorScheme = 'light' | 'dark';
export type WeatherBackdrop = 'sun' | 'rain' | 'overcast' | 'night';
export const WEATHER_BACKDROPS: readonly WeatherBackdrop[] = ['sun', 'rain', 'overcast', 'night'];
export type AqiLevel = 1 | 2 | 3 | 4 | 5;

export interface ColorRoles {
  bg: {
    app: string;
    surface: string;
    raised: string;
    surfaceOverlay: string;
    banner: string;
    scrim: string;
    skeleton: string;
  };
  text: {
    primary: string;
    secondaryStrong: string;
    secondary: string;
    tertiary: string;
    onPrimary: string;
    onAccent: string;
    onSuccess: string;
  };
  onWeather: {
    primary: string;
    secondary: string;
    link: string;
    icon: string;
    tabSelected: string;
    tabIdle: string;
    divider: string;
  };
  accent: { sky: string; skyPressed: string; violet: string };
  action: { primary: string; primaryPressed: string; disabledOpacity: number };
  border: { divider: string; decor: string; input: string; selected: string; current: string };
  focus: { ring: string };
  status: {
    success: string;
    successContainer: string;
    successOnContainer: string;
    warning: string;
    warningContainer: string;
    danger: string;
    dangerContainer: string;
  };
  glyph: { sun: string; cloud: string; rain: string; moonLit: string; moonShadow: string };
  aqi: Record<AqiLevel, { fg: string; container: string }>;
}

export interface BackdropGlow {
  // Centre x as a ratio of screen width (artboard 390 dp), y and radius in dp from content top.
  cxRatio: number;
  cyDp: number;
  radiusDp: number;
  rgb: readonly [number, number, number];
  alpha: number;
}

export interface BackdropSpec {
  stops: readonly { offsetDp: number; color: string }[];
  glow?: BackdropGlow;
}

export type BackdropSet = Record<WeatherBackdrop, BackdropSpec>;

export interface BackdropScrim {
  top: string;
  bottom: string;
}

export type BackdropScrimSet = Record<WeatherBackdrop, BackdropScrim>;

export type FontWeight = '300' | '400' | '500' | '700';

export interface TextStyleToken {
  fontSize: number;
  lineHeight: number;
  fontWeight: FontWeight;
  letterSpacing: number;
  fontFamily: string;
}

export interface ElevationToken {
  shadowColor: string;
  shadowOpacity: number;
  shadowRadius: number;
  shadowOffset: { width: number; height: number };
  elevation: number;
}

// CR-014 glass surface (design-spec §4.4b): `background` tints the blur, `fallback` replaces it when
// blur is unavailable, `border` outlines the surface, `blurIntensity` is the BlurView prop (1–100).
export interface GlassTokens {
  background: string;
  fallback: string;
  border: string;
  blurIntensity: number;
}

// ---------------------------------------------------------------- colours (§1)

const darkColors: ColorRoles = {
  bg: {
    app: '#071426',
    surface: '#10243A',
    raised: '#17324D',
    surfaceOverlay: 'rgba(16,36,58,0.82)',
    banner: '#0C1C2F',
    scrim: 'rgba(3,9,18,0.62)',
    skeleton: '#17324D',
  },
  text: {
    primary: '#EAF2FB',
    secondaryStrong: '#C7D5E6',
    secondary: '#9DB0C7',
    tertiary: '#7F93AB',
    onPrimary: '#FFFFFF',
    onAccent: '#071426',
    onSuccess: '#072A1F',
  },
  onWeather: {
    primary: '#EAF2FB',
    secondary: '#DCE6F2', // a11y-adjusted (OQ-D1): template #C7D5E6 was 3.24:1 near the sun glow
    link: '#73D9F7',
    icon: '#EAF2FB',
    tabSelected: '#FFFFFF',
    tabIdle: '#C7D5E6',
    divider: 'rgba(234,242,251,0.16)',
  },
  accent: { sky: '#73D9F7', skyPressed: '#A8E9FB', violet: '#A99BFF' },
  action: { primary: '#6650A6', primaryPressed: '#574592', disabledOpacity: 0.38 },
  border: {
    divider: '#1E3A57',
    decor: '#3A5674',
    input: '#56718F', // a11y-adjusted (OQ-D1): template #3A5674 was below 3:1
    selected: '#73D9F7',
    current: '#2B5B78',
  },
  focus: { ring: '#73D9F7' },
  status: {
    success: '#77D9B2',
    successContainer: '#1C4A42',
    successOnContainer: '#77D9B2',
    warning: '#F5B26B',
    warningContainer: '#3A2A16',
    danger: '#FF9A8B',
    dangerContainer: '#3D1E24',
  },
  glyph: {
    sun: '#FFD36E',
    cloud: '#C9D6E6',
    rain: '#73D9F7',
    moonLit: '#E4E9F2',
    moonShadow: '#2A4563',
  },
  aqi: {
    1: { fg: '#77D9B2', container: '#1C4A42' },
    2: { fg: '#FFD36E', container: '#4A4118' },
    3: { fg: '#F5B26B', container: '#4A3518' },
    4: { fg: '#FF8A7A', container: '#4A2226' },
    5: { fg: '#D98BFF', container: '#3B2550' },
  },
};

const lightColors: ColorRoles = {
  bg: {
    app: '#F4F7FB',
    surface: '#FFFFFF',
    raised: '#E4EDF7',
    surfaceOverlay: 'rgba(255,255,255,0.86)',
    banner: '#E9EFF6',
    scrim: 'rgba(11,26,44,0.40)',
    skeleton: '#E4EDF7',
  },
  text: {
    primary: '#0B1A2C',
    secondaryStrong: '#2F4258',
    secondary: '#3E5168',
    tertiary: '#51657C',
    onPrimary: '#FFFFFF',
    onAccent: '#FFFFFF',
    onSuccess: '#FFFFFF',
  },
  onWeather: {
    primary: '#0B1A2C',
    secondary: '#2F4258',
    link: '#085A78', // a11y-adjusted (OQ-D1): #0A6E92 was 4.34–4.60 on light rain/night gradients
    icon: '#0B1A2C',
    tabSelected: '#0B1A2C',
    tabIdle: '#2F4258',
    divider: 'rgba(11,26,44,0.12)',
  },
  accent: { sky: '#0A6E92', skyPressed: '#06526D', violet: '#6650A6' },
  action: { primary: '#6650A6', primaryPressed: '#574592', disabledOpacity: 0.38 },
  border: {
    divider: '#E4EDF7',
    decor: '#C9D6E6',
    input: '#7189A3', // a11y-adjusted (OQ-D1)
    selected: '#0A6E92',
    current: '#9CC7DB',
  },
  focus: { ring: '#0A6E92' },
  status: {
    success: '#1E7F5C',
    successContainer: '#E1F3EA',
    successOnContainer: '#17694B',
    warning: '#8A5A00',
    warningContainer: '#FBEFD9',
    danger: '#A3261B',
    dangerContainer: '#FDE8E6',
  },
  glyph: {
    sun: '#F2A93B',
    cloud: '#9AAFC6',
    rain: '#0A6E92',
    moonLit: '#B8C3D6',
    moonShadow: '#DCE3EE',
  },
  aqi: {
    1: { fg: '#17694B', container: '#E1F3EA' },
    2: { fg: '#8A6400', container: '#FBF3D6' },
    3: { fg: '#9A4F00', container: '#FCEBD9' },
    4: { fg: '#A3261B', container: '#FDE8E6' },
    5: { fg: '#8E3FB8', container: '#F3E8FA' },
  },
};

// --------------------------------------------------------- glass (§4.4b, CR-014)

const darkGlass: GlassTokens = {
  background: 'rgba(7,20,38,0.55)',
  fallback: 'rgba(7,20,38,0.84)',
  border: 'rgba(255,255,255,0.14)',
  blurIntensity: 30,
};

const lightGlass: GlassTokens = {
  background: 'rgba(255,255,255,0.55)',
  fallback: 'rgba(255,255,255,0.86)',
  border: 'rgba(7,20,38,0.10)',
  blurIntensity: 40,
};

// ------------------------------------------------------------- backdrops (§2)

// Gradient colours per variant: [top, middle, bottom]. Bottom always equals bg.app of the theme.
type BackdropPalette = Record<WeatherBackdrop, readonly [string, string, string]>;

const darkBackdropPalette: BackdropPalette = {
  sun: ['#2C5C8F', '#143457', '#071426'],
  rain: ['#3A4A63', '#1A2A40', '#071426'],
  overcast: ['#45505C', '#1F2A37', '#071426'],
  night: ['#1D2457', '#0E1639', '#071426'],
};

const lightBackdropPalette: BackdropPalette = {
  sun: ['#BFDDF7', '#E3EFFA', '#F4F7FB'],
  rain: ['#C9D3DF', '#E3E9F0', '#F4F7FB'],
  overcast: ['#D3D8DE', '#E6EAEE', '#F4F7FB'],
  night: ['#C9CCEB', '#E3E6F5', '#F4F7FB'],
};

// Home-only radial glows. Dark sun alpha 0.20 is the OQ-D1 a11y adjustment (template 0.45).
const darkHomeGlows: Partial<Record<WeatherBackdrop, BackdropGlow>> = {
  sun: { cxRatio: 0.82, cyDp: 139, radiusDp: 220, rgb: [255, 190, 100], alpha: 0.2 },
  night: { cxRatio: 0.8, cyDp: 167, radiusDp: 150, rgb: [220, 226, 255], alpha: 0.22 },
};

const lightHomeGlows: Partial<Record<WeatherBackdrop, BackdropGlow>> = {
  sun: { cxRatio: 0.82, cyDp: 139, radiusDp: 220, rgb: [255, 190, 100], alpha: 0.4 },
  night: { cxRatio: 0.8, cyDp: 167, radiusDp: 150, rgb: [255, 255, 255], alpha: 0.35 },
};

const DETAIL_STOP_OFFSETS = [0, 320, 700] as const;
const DARK_HOME_STOP_OFFSETS = [0, 460, 980] as const;
const LIGHT_HOME_STOP_OFFSETS = [0, 460, 900] as const;

// Scrim over the backdrop photo (design-spec §3.0). One alpha set per theme, listed per variant so a
// brighter photo (sun/night sky) can carry a heavier scrim and keep onWeather.* text at 4.5:1 (task 03
// measurement over the four bundled photos). Light theme needs a heavier white scrim because its dark
// text also sits on the photo bottom, which is much darker than the top.
const darkScrims: BackdropScrimSet = {
  sun: { top: 'rgba(7,20,38,0.72)', bottom: 'rgba(7,20,38,0.80)' },
  rain: { top: 'rgba(7,20,38,0.62)', bottom: 'rgba(7,20,38,0.80)' },
  overcast: { top: 'rgba(7,20,38,0.68)', bottom: 'rgba(7,20,38,0.80)' },
  night: { top: 'rgba(7,20,38,0.72)', bottom: 'rgba(7,20,38,0.80)' },
};

const lightScrims: BackdropScrimSet = {
  sun: { top: 'rgba(255,255,255,0.62)', bottom: 'rgba(255,255,255,0.84)' },
  rain: { top: 'rgba(255,255,255,0.62)', bottom: 'rgba(255,255,255,0.86)' },
  overcast: { top: 'rgba(255,255,255,0.62)', bottom: 'rgba(255,255,255,0.86)' },
  night: { top: 'rgba(255,255,255,0.70)', bottom: 'rgba(255,255,255,0.88)' },
};

function buildBackdrops(
  palette: BackdropPalette,
  offsets: readonly [number, number, number],
  glows: Partial<Record<WeatherBackdrop, BackdropGlow>>,
): BackdropSet {
  const build = (variant: WeatherBackdrop): BackdropSpec => {
    const stops = palette[variant].map((color, index) => ({ offsetDp: offsets[index], color }));
    const glow = glows[variant];
    return glow ? { stops, glow } : { stops };
  };
  return { sun: build('sun'), rain: build('rain'), overcast: build('overcast'), night: build('night') };
}

// ------------------------------------------------------------ typography (§3)

// Android system font (Roboto + Noto fallback for hi/zh/ja/ru); family picked per weight.
const FONT_FAMILY_BY_WEIGHT: Record<FontWeight, string> = {
  '300': 'sans-serif-light',
  '400': 'sans-serif',
  '500': 'sans-serif-medium',
  '700': 'sans-serif',
};

function textStyle(
  fontSize: number,
  lineHeight: number,
  fontWeight: FontWeight,
  letterSpacing = 0,
): TextStyleToken {
  return { fontSize, lineHeight, fontWeight, letterSpacing, fontFamily: FONT_FAMILY_BY_WEIGHT[fontWeight] };
}

// titleS (500/700) and bodyL (400/500) list the default weight here; components override per use.
export const typography = {
  displayXL: textStyle(80, 80, '300'),
  display: textStyle(56, 56, '300'),
  displayS: textStyle(40, 40, '300'),
  tempList: textStyle(30, 34, '300'),
  headlineL: textStyle(30, 36, '700'),
  headline: textStyle(26, 32, '700'),
  conditionHero: textStyle(24, 30, '500'),
  screenTitle: textStyle(22, 28, '700'),
  sectionTitle: textStyle(20, 26, '700'),
  locationTitle: textStyle(20, 26, '500'),
  titleS: textStyle(18, 24, '500'),
  bodyL: textStyle(16, 22, '400'),
  body: textStyle(15, 21, '400'),
  bodyS: textStyle(14, 20, '400'),
  label: textStyle(13, 18, '500'),
  caption: textStyle(12, 16, '400'),
  overline: textStyle(12, 16, '500', 0.96),
  micro: textStyle(11, 14, '500'),
} as const;

export const MICRO_UPPERCASE_LETTER_SPACING = 0.66;
export const HERO_MAX_FONT_SIZE_MULTIPLIER = 1.3;
export const TABULAR_NUMS = ['tabular-nums'] as const;

// ------------------------------------------- spacing, layout, radius, icon (§4–§9)

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, '2xl': 24, '3xl': 32 } as const;

export const layout = {
  screenMargin: 20,
  sectionGap: 20,
  headerButton: 48,
  rowMinHeight: { detail: 52, daily: 58, settings: 60, drawer: 56, radio: 48 },
  drawerWidth: 300,
  fab: { size: 64, right: 20, bottomAboveBanner: 32 },
} as const;

export const radius = { card: 20, tile: 16, input: 12, drawer: 24, sheet: 24, pill: 999, bar: 2 } as const;

export const icon = {
  inline: 16,
  sm: 18,
  md: 22,
  nav: 24,
  action: 26,
  hourly: 28,
  daily: 30,
  moon: 56,
  hero: 72,
  strokeWidth: 2,
} as const;

export const motion = {
  fast: 150,
  base: 200,
  drawer: 250,
  bg: 400,
  skeletonPulse: 1200,
  skeletonMinOpacity: 0.6,
  easingStandard: [0.2, 0, 0, 1],
  easingExit: [0.3, 0, 1, 1],
} as const;

export const MIN_TOUCH = 44;

// ------------------------------------------------------------- elevation (§6)

// Every token carries the same keys in both themes; "no shadow" = opacity 0 (dark surfaces separate by colour).
function shadow(elevation: number, shadowOpacity = 0): ElevationToken {
  return {
    shadowColor: '#0B1A2C',
    shadowOpacity,
    shadowRadius: shadowOpacity > 0 ? 3 : 0,
    shadowOffset: { width: 0, height: shadowOpacity > 0 ? 1 : 0 },
    elevation,
  };
}

type ElevationSet = Record<'card' | 'drawer' | 'sheet' | 'fab', ElevationToken>;

const darkElevation: ElevationSet = {
  card: shadow(0),
  drawer: shadow(0),
  sheet: shadow(8),
  fab: shadow(0),
};

const lightElevation: ElevationSet = {
  card: shadow(1, 0.08),
  drawer: shadow(8),
  sheet: shadow(8),
  fab: shadow(3),
};

// ----------------------------------------------------------------- theme

export interface Theme {
  scheme: ColorScheme;
  colors: ColorRoles;
  glass: GlassTokens;
  backdrops: { home: BackdropSet; detail: BackdropSet };
  scrim: { home: BackdropScrimSet; detail: BackdropScrimSet };
  elevation: ElevationSet;
  type: typeof typography;
  space: typeof space;
  layout: typeof layout;
  radius: typeof radius;
  icon: typeof icon;
  motion: typeof motion;
  minTouch: number;
}

const sharedScales = { type: typography, space, layout, radius, icon, motion, minTouch: MIN_TOUCH };

export const darkTheme: Theme = {
  scheme: 'dark',
  colors: darkColors,
  glass: darkGlass,
  backdrops: {
    home: buildBackdrops(darkBackdropPalette, DARK_HOME_STOP_OFFSETS, darkHomeGlows),
    detail: buildBackdrops(darkBackdropPalette, DETAIL_STOP_OFFSETS, {}),
  },
  scrim: { home: darkScrims, detail: darkScrims },
  elevation: darkElevation,
  ...sharedScales,
};

export const lightTheme: Theme = {
  scheme: 'light',
  colors: lightColors,
  glass: lightGlass,
  backdrops: {
    home: buildBackdrops(lightBackdropPalette, LIGHT_HOME_STOP_OFFSETS, lightHomeGlows),
    detail: buildBackdrops(lightBackdropPalette, DETAIL_STOP_OFFSETS, {}),
  },
  scrim: { home: lightScrims, detail: lightScrims },
  elevation: lightElevation,
  ...sharedScales,
};

export const themes: Record<ColorScheme, Theme> = { dark: darkTheme, light: lightTheme };
