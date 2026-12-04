import { createElement, useEffect } from 'react';
import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { ThemeProvider, resolveColorScheme, useTheme } from './ThemeProvider';
import type { ThemeMode } from '../settings/schema';
import { WEATHER_BACKDROPS, darkTheme, lightTheme, type BackdropSpec } from './tokens';

// The app tsconfig has no Node typings (and package.json is out of scope), so declare only the fs
// surface this test needs. Jest itself runs on Node, so `require('fs')` is available at runtime.
type DirEntry = { name: string; isDirectory(): boolean };
type MinimalFs = {
  readdirSync(dir: string, options: { withFileTypes: true }): DirEntry[];
  readFileSync(file: string, encoding: 'utf8'): string;
};
declare const require: (id: 'fs') => MinimalFs;
const fs = require('fs');

const mockUseColorScheme = jest.fn<string | null, []>(() => 'light');
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockUseColorScheme(),
}));

// Recursively lists every leaf path ("colors.bg.app", "colors.aqi.1.fg", ...).
function leafPaths(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object') return [prefix];
  return Object.keys(value as object)
    .sort()
    .flatMap((key) => leafPaths((value as Record<string, unknown>)[key], prefix ? `${prefix}.${key}` : key));
}

describe('theme tokens', () => {
  it('dark and light expose the same key set (recursive)', () => {
    expect(leafPaths(lightTheme.colors)).toEqual(leafPaths(darkTheme.colors));
    expect(leafPaths(lightTheme)).toEqual(leafPaths(darkTheme));
  });

  it('has home + detail backdrops for all 4 variants in both themes', () => {
    for (const theme of [darkTheme, lightTheme]) {
      expect(Object.keys(theme.backdrops.home).sort()).toEqual([...WEATHER_BACKDROPS].sort());
      expect(Object.keys(theme.backdrops.detail).sort()).toEqual([...WEATHER_BACKDROPS].sort());
    }
  });

  const stops = (spec: BackdropSpec) => spec.stops.map((s) => [s.offsetDp, s.color]);

  it('matches token §2.1 home gradients (dark), incl. OQ-D1 sun glow alpha 0.20', () => {
    const home = darkTheme.backdrops.home;
    expect(stops(home.sun)).toEqual([[0, '#2C5C8F'], [460, '#143457'], [980, '#071426']]);
    expect(stops(home.rain)).toEqual([[0, '#3A4A63'], [460, '#1A2A40'], [980, '#071426']]);
    expect(stops(home.overcast)).toEqual([[0, '#45505C'], [460, '#1F2A37'], [980, '#071426']]);
    expect(stops(home.night)).toEqual([[0, '#1D2457'], [460, '#0E1639'], [980, '#071426']]);
    expect(home.sun.glow).toEqual({ cxRatio: 0.82, cyDp: 139, radiusDp: 220, rgb: [255, 190, 100], alpha: 0.2 });
    expect(home.night.glow).toEqual({ cxRatio: 0.8, cyDp: 167, radiusDp: 150, rgb: [220, 226, 255], alpha: 0.22 });
    expect(home.rain.glow).toBeUndefined();
    expect(home.overcast.glow).toBeUndefined();
  });

  it('matches token §2.1 home gradients (light)', () => {
    const home = lightTheme.backdrops.home;
    expect(stops(home.sun)).toEqual([[0, '#BFDDF7'], [460, '#E3EFFA'], [900, '#F4F7FB']]);
    expect(stops(home.rain)).toEqual([[0, '#C9D3DF'], [460, '#E3E9F0'], [900, '#F4F7FB']]);
    expect(stops(home.overcast)).toEqual([[0, '#D3D8DE'], [460, '#E6EAEE'], [900, '#F4F7FB']]);
    expect(stops(home.night)).toEqual([[0, '#C9CCEB'], [460, '#E3E6F5'], [900, '#F4F7FB']]);
    expect(home.sun.glow).toEqual({ cxRatio: 0.82, cyDp: 139, radiusDp: 220, rgb: [255, 190, 100], alpha: 0.4 });
    expect(home.night.glow).toEqual({ cxRatio: 0.8, cyDp: 167, radiusDp: 150, rgb: [255, 255, 255], alpha: 0.35 });
    expect(home.rain.glow).toBeUndefined();
    expect(home.overcast.glow).toBeUndefined();
  });

  it('detail backdrops (§2.2) reuse home colours with 0/320/700 stops and no glow', () => {
    for (const theme of [darkTheme, lightTheme]) {
      for (const variant of WEATHER_BACKDROPS) {
        const home = theme.backdrops.home[variant];
        const detail = theme.backdrops.detail[variant];
        expect(detail.stops.map((s) => s.offsetDp)).toEqual([0, 320, 700]);
        expect(detail.stops.map((s) => s.color)).toEqual(home.stops.map((s) => s.color));
        expect(detail.glow).toBeUndefined();
      }
    }
  });

  it('has the measured photo scrims per variant, kind and theme (design-spec §3.0/§3.4)', () => {
    // Final alpha values measured by scripts/measure-backdrop-contrast.ps1 over the four bundled
    // photos; the light theme needs a heavier white scrim at the dark bottom of every photo.
    const measuredScrim = {
      dark: {
        sun: { top: 'rgba(7,20,38,0.72)', bottom: 'rgba(7,20,38,0.80)' },
        rain: { top: 'rgba(7,20,38,0.62)', bottom: 'rgba(7,20,38,0.80)' },
        overcast: { top: 'rgba(7,20,38,0.68)', bottom: 'rgba(7,20,38,0.80)' },
        night: { top: 'rgba(7,20,38,0.72)', bottom: 'rgba(7,20,38,0.80)' },
      },
      light: {
        sun: { top: 'rgba(255,255,255,0.62)', bottom: 'rgba(255,255,255,0.84)' },
        rain: { top: 'rgba(255,255,255,0.62)', bottom: 'rgba(255,255,255,0.86)' },
        overcast: { top: 'rgba(255,255,255,0.62)', bottom: 'rgba(255,255,255,0.86)' },
        night: { top: 'rgba(255,255,255,0.70)', bottom: 'rgba(255,255,255,0.88)' },
      },
    };
    for (const theme of [darkTheme, lightTheme]) {
      const expected = measuredScrim[theme.scheme];
      for (const kind of ['home', 'detail'] as const) {
        expect(Object.keys(theme.scrim[kind]).sort()).toEqual([...WEATHER_BACKDROPS].sort());
        for (const variant of WEATHER_BACKDROPS) {
          expect(theme.scrim[kind][variant]).toEqual(expected[variant]);
        }
      }
    }
  });

  it('has CR-014 glass tokens in both themes with valid colours and a 1–100 intensity', () => {
    const expected = {
      dark: {
        background: 'rgba(7,20,38,0.55)',
        fallback: 'rgba(7,20,38,0.84)',
        border: 'rgba(255,255,255,0.14)',
        blurIntensity: 30,
      },
      light: {
        background: 'rgba(255,255,255,0.55)',
        fallback: 'rgba(255,255,255,0.86)',
        border: 'rgba(7,20,38,0.10)',
        blurIntensity: 40,
      },
    };
    const colour = /^(#[0-9a-fA-F]{3,8}|rgba?\([\d.,\s]+\))$/;
    for (const theme of [darkTheme, lightTheme]) {
      expect(Object.keys(theme.glass).sort()).toEqual(Object.keys(darkTheme.glass).sort());
      expect(theme.glass).toEqual(expected[theme.scheme]);
      for (const key of ['background', 'fallback', 'border'] as const) {
        expect(theme.glass[key]).toMatch(colour);
      }
      expect(theme.glass.blurIntensity).toBeGreaterThanOrEqual(1);
      expect(theme.glass.blurIntensity).toBeLessThanOrEqual(100);
    }
  });

  it('gradients end on bg.app and keep approved OQ-D1 a11y colours', () => {
    for (const theme of [darkTheme, lightTheme]) {
      for (const variant of WEATHER_BACKDROPS) {
        expect(theme.backdrops.home[variant].stops.at(-1)?.color).toBe(theme.colors.bg.app);
      }
    }
    expect(darkTheme.colors.onWeather.secondary).toBe('#DCE6F2');
    expect(lightTheme.colors.onWeather.link).toBe('#085A78');
    expect(darkTheme.colors.border.input).toBe('#56718F');
    expect(lightTheme.colors.border.input).toBe('#7189A3');
  });

  it('keeps colour literals only in tokens.ts (no hex in app/ or other src files)', () => {
    // testPath is .../apps/mobile/src/theme/tokens.test.ts -> strip the last 3 segments.
    const mobileRoot = (expect.getState().testPath ?? '').replace(/\\/g, '/').split('/').slice(0, -3).join('/');
    const hexLiteral = /['"`]#[0-9a-fA-F]{3,8}\b/;
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = `${dir}/${entry.name}`;
        if (entry.isDirectory()) walk(full);
        else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) && entry.name !== 'tokens.ts') {
          if (hexLiteral.test(fs.readFileSync(full, 'utf8'))) offenders.push(full.slice(mobileRoot.length + 1));
        }
      }
    };
    walk(`${mobileRoot}/app`);
    walk(`${mobileRoot}/src`);
    expect(mobileRoot.endsWith('apps/mobile')).toBe(true);
    expect(offenders).toEqual([]);
  });
});

describe('ThemeProvider', () => {
  let mountCount = 0;
  function Probe() {
    const theme = useTheme();
    useEffect(() => {
      mountCount += 1;
    }, []);
    return createElement(Text, { testID: 'probe', style: { color: theme.colors.text.primary } }, theme.scheme);
  }

  beforeEach(() => {
    mountCount = 0;
    mockUseColorScheme.mockReturnValue('light');
  });

  const tree = (mode: ThemeMode) => createElement(ThemeProvider, { mode }, createElement(Probe));

  it('switching mode dark -> light updates children in place (no remount)', async () => {
    await render(tree('dark'));
    expect(screen.getByTestId('probe')).toHaveTextContent('dark');
    expect(screen.getByTestId('probe')).toHaveStyle({ color: darkTheme.colors.text.primary });

    await screen.rerender(tree('light'));
    expect(screen.getByTestId('probe')).toHaveTextContent('light');
    expect(screen.getByTestId('probe')).toHaveStyle({ color: lightTheme.colors.text.primary });
    expect(mountCount).toBe(1);
  });

  it('mode=system follows useColorScheme()', async () => {
    await render(tree('system'));
    expect(screen.getByTestId('probe')).toHaveTextContent('light');

    mockUseColorScheme.mockReturnValue('dark');
    await screen.rerender(tree('system'));
    expect(screen.getByTestId('probe')).toHaveTextContent('dark');
    expect(mountCount).toBe(1);
  });

  it('resolveColorScheme: explicit mode wins; unknown system scheme falls back to dark', () => {
    expect(resolveColorScheme('light', 'dark')).toBe('light');
    expect(resolveColorScheme('dark', 'light')).toBe('dark');
    expect(resolveColorScheme('system', 'light')).toBe('light');
    expect(resolveColorScheme('system', null)).toBe('dark');
    expect(resolveColorScheme('system', 'unspecified')).toBe('dark');
  });
});
