import type { ReactElement } from 'react';
import { AccessibilityInfo, Animated } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '../theme/ThemeProvider';
import { WEATHER_BACKDROPS, darkTheme, lightTheme, type ColorScheme } from '../theme/tokens';
import { WeatherBackdrop, type BackdropKind } from './WeatherBackdrop';
import { DEFAULT_GLYPH, WeatherGlyph, glyphFor, type GlyphKind } from './WeatherGlyph';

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
  });

  it('detail backdrops never draw the radial glow', async () => {
    mockReduceMotion(false);
    await render(withTheme('dark', <WeatherBackdrop variant="sun" kind="detail" />));
    expect(screen.queryByTestId('weather-backdrop-glow')).toBeNull();
  });

  it('crossfades over motion.bg when the variant changes', async () => {
    mockReduceMotion(false);
    const timing = jest.spyOn(Animated, 'timing');
    jest.useFakeTimers();
    await render(withTheme('dark', <WeatherBackdrop variant="sun" kind="home" />));
    expect(timing).not.toHaveBeenCalled();

    await screen.rerender(withTheme('dark', <WeatherBackdrop variant="rain" kind="home" />));
    // Both layers are on screen while the new one fades in from 0.
    expect(screen.getByTestId('weather-backdrop-layer-sun')).toBeTruthy();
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
