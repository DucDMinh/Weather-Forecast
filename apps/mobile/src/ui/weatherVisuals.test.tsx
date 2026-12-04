import type { ReactElement } from 'react';
import { AccessibilityInfo, Animated } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import { ThemeProvider } from '../theme/ThemeProvider';
import { WEATHER_BACKDROPS, darkTheme, lightTheme, type ColorScheme } from '../theme/tokens';
import { BACKDROP_IMAGES } from '../weather/backdropImages';
import { WeatherBackdrop, type BackdropKind } from './WeatherBackdrop';
import { DEFAULT_GLYPH, WeatherGlyph, glyphFor, type GlyphKind } from './WeatherGlyph';

type MinimalFs = {
  readFileSync(file: string): { readonly length: number; readonly [index: number]: number };
  readFileSync(file: string, encoding: 'utf8'): string;
  statSync(file: string): { isFile(): boolean; size: number };
};
declare const require: (id: 'fs') => MinimalFs;
const fs = require('fs');

// The real component hands processColor() ints to the native view; a pass-through host keeps the raw token strings.
jest.mock('expo-linear-gradient', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { LinearGradient: (props: object) => <View {...props} /> };
});

const themeFor: Record<ColorScheme, typeof darkTheme> = { dark: darkTheme, light: lightTheme };

function withTheme(scheme: ColorScheme, child: ReactElement) {
  return <ThemeProvider mode={scheme}>{child}</ThemeProvider>;
}

function mockReduceMotion(enabled: boolean) {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(enabled);
}

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('BACKDROP_IMAGES', () => {
  it('maps each variant to its distinct bundled JPEG asset on disk', () => {
    const mobileRoot = (expect.getState().testPath ?? '').replace(/\\/g, '/').split('/').slice(0, -3).join('/');
    expect(mobileRoot.endsWith('apps/mobile')).toBe(true);
    expect(Object.keys(BACKDROP_IMAGES).sort()).toEqual([...WEATHER_BACKDROPS].sort());

    const mapSource = fs.readFileSync(`${mobileRoot}/src/weather/backdropImages.ts`, 'utf8');
    for (const variant of WEATHER_BACKDROPS) {
      expect(BACKDROP_IMAGES[variant]).toBeDefined();
      expect(mapSource).toMatch(
        new RegExp(`\\b${variant}\\s*:\\s*require\\(\\s*['"]\\.\\./\\.\\./assets/backdrops/${variant}\\.jpg['"]\\s*\\)`),
      );
      const assetPath = `${mobileRoot}/assets/backdrops/${variant}.jpg`;
      const stat = fs.statSync(assetPath);
      expect(stat.isFile()).toBe(true);
      expect(stat.size).toBeGreaterThan(0);
      const bytes = fs.readFileSync(assetPath);
      // JPEG SOI marker 0xFF 0xD8.
      expect(bytes[0]).toBe(0xff);
      expect(bytes[1]).toBe(0xd8);
    }
  });
});

describe('WeatherBackdrop', () => {
  const kinds: BackdropKind[] = ['home', 'detail'];
  const cases = (['dark', 'light'] as const).flatMap((scheme) =>
    kinds.flatMap((kind) => WEATHER_BACKDROPS.map((variant) => [scheme, kind, variant] as const)),
  );

  it.each(cases)('%s / %s / %s renders the token stops (and glow only where defined)', async (scheme, kind, variant) => {
    mockReduceMotion(false);
    const spec = themeFor[scheme].backdrops[kind][variant];
    const lastOffset = spec.stops[spec.stops.length - 1].offsetDp;

    await render(withTheme(scheme, <WeatherBackdrop variant={variant} kind={kind} />));

    const gradient = screen.getByTestId('weather-backdrop-gradient');
    expect(gradient.props.colors).toEqual(spec.stops.map((stop) => stop.color));
    expect(gradient.props.locations).toEqual(spec.stops.map((stop) => stop.offsetDp / lastOffset));
    expect(gradient).toHaveStyle({ height: lastOffset });
    expect(screen.queryAllByTestId('weather-backdrop-glow')).toHaveLength(spec.glow ? 1 : 0);
    expect(screen.getByTestId(`weather-backdrop-layer-${variant}`)).toBeTruthy();

    const image = screen.getByTestId(`weather-backdrop-image-${variant}`, { includeHiddenElements: true });
    expect(image.props.source).toBe(BACKDROP_IMAGES[variant]);
    expect(image.props.resizeMode).toBe('cover');
    expect(image.props.fadeDuration).toBe(0);
    expect(image.props.pointerEvents).toBe('none');
    expect(image.props.accessible).toBe(false);
    expect(image.props.importantForAccessibility).toBe('no');
    // The scrim only covers a decoded image, never the gradient fallback.
    expect(screen.queryByTestId('weather-backdrop-scrim', { includeHiddenElements: true })).toBeNull();
  });

  it('detail backdrops never draw the radial glow', async () => {
    mockReduceMotion(false);
    await render(withTheme('dark', <WeatherBackdrop variant="sun" kind="detail" />));
    expect(screen.queryByTestId('weather-backdrop-glow')).toBeNull();
  });

  it('fades the image in on load, then draws the theme scrim above it', async () => {
    mockReduceMotion(false);
    const timing = jest.spyOn(Animated, 'timing');
    await render(withTheme('dark', <WeatherBackdrop variant="sun" kind="home" />));

    const image = screen.getByTestId('weather-backdrop-image-sun', { includeHiddenElements: true });
    expect(image).toHaveStyle({ opacity: 0 });
    expect(screen.queryByTestId('weather-backdrop-scrim', { includeHiddenElements: true })).toBeNull();

    await fireEvent(image, 'load');

    const scrim = screen.getByTestId('weather-backdrop-scrim', { includeHiddenElements: true });
    expect(scrim.props.colors).toEqual([darkTheme.scrim.home.sun.top, darkTheme.scrim.home.sun.bottom]);
    expect(scrim.props.locations).toEqual([0, 1]);
    expect(scrim.props.accessible).toBe(false);
    expect(scrim.props.importantForAccessibility).toBe('no');
    expect(screen.getByTestId('weather-backdrop-gradient')).toBeTruthy();
    expect(timing).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 1, duration: darkTheme.motion.bg, useNativeDriver: true }),
    );
  });

  it('falls back to the gradient (no image, no scrim) when the image fails', async () => {
    mockReduceMotion(false);
    await render(withTheme('dark', <WeatherBackdrop variant="sun" kind="home" />));

    await fireEvent(screen.getByTestId('weather-backdrop-image-sun', { includeHiddenElements: true }), 'error');

    expect(screen.queryByTestId('weather-backdrop-image-sun', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId('weather-backdrop-scrim', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId('weather-backdrop-gradient')).toBeTruthy();
    expect(screen.getByTestId('weather-backdrop-glow')).toBeTruthy();
  });

  it('shows the loaded image immediately (no fade) when reduce motion is on', async () => {
    mockReduceMotion(true);
    const timing = jest.spyOn(Animated, 'timing');
    await render(withTheme('light', <WeatherBackdrop variant="night" kind="detail" />));

    const image = screen.getByTestId('weather-backdrop-image-night', { includeHiddenElements: true });
    await fireEvent(image, 'load');

    expect(image).toHaveStyle({ opacity: 1 });
    expect(timing).not.toHaveBeenCalled();
    const scrim = screen.getByTestId('weather-backdrop-scrim', { includeHiddenElements: true });
    expect(scrim.props.colors).toEqual([lightTheme.scrim.detail.night.top, lightTheme.scrim.detail.night.bottom]);
  });

  it('updates scrim colours in place without resetting the loaded photo when the theme switches', async () => {
    mockReduceMotion(false);
    jest.useFakeTimers();
    await render(withTheme('dark', <WeatherBackdrop variant="sun" kind="home" />));

    const sunLayer = screen.getByTestId('weather-backdrop-layer-sun');
    const sunImage = within(sunLayer).getByTestId('weather-backdrop-image-sun', { includeHiddenElements: true });
    await fireEvent(sunImage, 'load');
    await act(async () => {
      jest.runAllTimers();
    });
    expect(within(sunLayer).getByTestId('weather-backdrop-scrim', { includeHiddenElements: true }).props.colors).toEqual([
      darkTheme.scrim.home.sun.top,
      darkTheme.scrim.home.sun.bottom,
    ]);

    const timing = jest.spyOn(Animated, 'timing');
    await screen.rerender(withTheme('light', <WeatherBackdrop variant="sun" kind="home" />));

    // Same host instances after the theme switch: the photo is not remounted or reset, only the scrim colours change in place.
    expect(screen.getByTestId('weather-backdrop-layer-sun')).toBe(sunLayer);
    expect(within(sunLayer).getByTestId('weather-backdrop-image-sun', { includeHiddenElements: true })).toBe(sunImage);
    expect(within(sunLayer).getByTestId('weather-backdrop-scrim', { includeHiddenElements: true }).props.colors).toEqual([
      lightTheme.scrim.home.sun.top,
      lightTheme.scrim.home.sun.bottom,
    ]);
    expect(timing).not.toHaveBeenCalled();
  });

  it('crossfades over motion.bg when the variant changes while keeping the outgoing photo and scrim intact', async () => {
    mockReduceMotion(false);
    const timing = jest.spyOn(Animated, 'timing');
    jest.useFakeTimers();
    await render(withTheme('dark', <WeatherBackdrop variant="sun" kind="home" />));
    expect(timing).not.toHaveBeenCalled();

    const sunLayer = screen.getByTestId('weather-backdrop-layer-sun');
    const sunImage = within(sunLayer).getByTestId('weather-backdrop-image-sun', { includeHiddenElements: true });
    await fireEvent(sunImage, 'load');
    await act(async () => {
      jest.runAllTimers();
    });
    expect(within(sunLayer).getByTestId('weather-backdrop-scrim', { includeHiddenElements: true })).toBeTruthy();
    timing.mockClear();

    await screen.rerender(withTheme('dark', <WeatherBackdrop variant="rain" kind="home" />));
    // Both layers stay on screen and the outgoing sun layer keeps the exact same host instances (photo + scrim intact).
    expect(screen.getByTestId('weather-backdrop-layer-sun')).toBe(sunLayer);
    expect(within(sunLayer).getByTestId('weather-backdrop-image-sun', { includeHiddenElements: true })).toBe(sunImage);
    expect(within(sunLayer).getByTestId('weather-backdrop-scrim', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('weather-backdrop-layer-rain')).toHaveStyle({ opacity: 0 });
    // The native-driver mock under Jest does not honour the duration, so assert the animation config instead.
    expect(timing).toHaveBeenCalledTimes(1);
    expect(timing.mock.calls[0][1]).toMatchObject({ toValue: 1, duration: darkTheme.motion.bg, useNativeDriver: true });

    await act(async () => {
      jest.runAllTimers();
    });
    expect(screen.queryByTestId('weather-backdrop-layer-sun')).toBeNull();
    expect(screen.getByTestId('weather-backdrop-layer-rain')).toBeTruthy();
  });

  it('swaps instantly (no old layer, no animation) when reduce motion is on', async () => {
    mockReduceMotion(true);
    const timing = jest.spyOn(Animated, 'timing');
    await render(withTheme('dark', <WeatherBackdrop variant="sun" kind="home" />));

    await screen.rerender(withTheme('dark', <WeatherBackdrop variant="night" kind="home" />));
    expect(screen.queryByTestId('weather-backdrop-layer-sun')).toBeNull();
    expect(screen.getByTestId('weather-backdrop-layer-night')).toHaveStyle({ opacity: 1 });
    expect(timing).not.toHaveBeenCalled();
  });
});

describe('glyphFor', () => {
  const table: [number | undefined, string | undefined, GlyphKind][] = [
    [211, '11d', 'thunder'],
    [211, '11n', 'thunder'],
    [301, '09d', 'rain'],
    [301, '09n', 'rain'],
    [501, '10d', 'rain'],
    [501, '10n', 'rain'],
    [601, '13d', 'snow'],
    [601, '13n', 'snow'],
    [741, '50d', 'fog'],
    [701, '50n', 'fog'],
    [800, '01d', 'sun'],
    [800, '01n', 'moon'],
    [801, '02d', 'partlyCloudyDay'],
    [802, '03n', 'partlyCloudyNight'],
    [803, '04d', 'cloud'],
    [804, '04n', 'cloud'],
  ];

  it.each(table)('id %s icon %s -> %s', (id, icon, expected) => {
    expect(glyphFor(id, icon)).toBe(expected);
  });

  it.each([
    [999, '01d'],
    [123, '01n'],
    [undefined, undefined],
    [undefined, '02n'],
  ])('unknown/missing id %s icon %s -> default glyph', (id, icon) => {
    expect(glyphFor(id, icon)).toBe(DEFAULT_GLYPH);
  });
});

describe('WeatherGlyph', () => {
  it.each(['dark', 'light'] as const)('renders the mapped glyph as decorative (%s)', async (scheme) => {
    await render(withTheme(scheme, <WeatherGlyph id={800} icon="01n" size={72} />));
    const glyph = screen.getByTestId('weather-glyph-moon', { includeHiddenElements: true });
    expect(glyph.props.importantForAccessibility).toBe('no');
    expect(glyph.props.accessibilityElementsHidden).toBe(true);
    expect(glyph).toHaveStyle({ width: 72, height: 72 });
  });

  it('falls back to the default glyph for an unknown code', async () => {
    await render(withTheme('dark', <WeatherGlyph id={999} icon="01d" size={28} />));
    expect(screen.getByTestId(`weather-glyph-${DEFAULT_GLYPH}`, { includeHiddenElements: true })).toBeTruthy();
  });
});
