import { createRef, type ComponentRef, type ReactElement } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme/ThemeProvider';
import { darkTheme, lightTheme, type Theme } from '@/theme/tokens';

import { BackdropBlurTargetProvider } from './BackdropBlurTarget';
import { GlassSurface } from './GlassSurface';

const THEMES: [string, Theme][] = [
  ['dark', darkTheme],
  ['light', lightTheme],
];

function renderIn(scheme: string, ui: ReactElement) {
  return render(<ThemeProvider mode={scheme as 'dark' | 'light'}>{ui}</ThemeProvider>);
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('GlassSurface (CR-014, design-spec §4.4b)', () => {
  it.each(THEMES)('blur branch: BlurView props, tint layer, border/radius and pressable children (%s)', async (scheme, theme) => {
    const onPress = jest.fn();
    const blurTarget = createRef<ComponentRef<typeof View>>();
    await renderIn(
      scheme,
      <GlassSurface radius={20} padding={{ vertical: 4, horizontal: 8 }} testID="glass" blurTarget={blurTarget}>
        <Pressable accessibilityRole="button" accessibilityLabel="Mở" onPress={onPress}>
          <Text>Mở</Text>
        </Pressable>
      </GlassSurface>,
    );

    expect(screen.getByTestId('glass')).toHaveStyle({
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.glass.border,
      paddingVertical: 4,
      paddingHorizontal: 8,
    });

    const blur = screen.getByTestId('glass-blur', { includeHiddenElements: true });
    expect(blur.props.blurMethod).toBe('dimezisBlurView');
    expect(blur.props.blurTarget).toBe(blurTarget);
    expect(blur.props.tint).toBe(scheme);
    expect(blur.props.intensity).toBe(theme.glass.blurIntensity);
    expect(blur.props.pointerEvents).toBe('none');
    expect(blur.props.accessible).toBe(false);
    expect(blur.props.importantForAccessibility).toBe('no');

    const tint = screen.getByTestId('glass-tint', { includeHiddenElements: true });
    expect(tint).toHaveStyle({ backgroundColor: theme.glass.background });
    expect(tint.props.pointerEvents).toBe('none');
    expect(tint.props.accessible).toBe(false);
    expect(tint.props.importantForAccessibility).toBe('no');

    fireEvent.press(screen.getByRole('button', { name: 'Mở' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('fills the whole surface with the fallback tint when blur is off, keeping border and radius', async () => {
    await renderIn(
      'light',
      <GlassSurface radius={12} blur={false} testID="glass">
        <Text>Nội dung</Text>
      </GlassSurface>,
    );

    expect(screen.queryByTestId('glass-blur')).toBeNull();
    expect(screen.queryByTestId('glass-tint')).toBeNull();
    expect(screen.getByTestId('glass')).toHaveStyle({
      backgroundColor: lightTheme.glass.fallback,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: lightTheme.glass.border,
    });
    expect(screen.getByText('Nội dung')).toBeTruthy();
  });

  it('Android without blurTarget: opaque fallback instead of a native blur that would render none', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await renderIn('dark', <GlassSurface radius={16} testID="glass" />);

    expect(screen.queryByTestId('glass-blur')).toBeNull();
    expect(screen.queryByTestId('glass-tint')).toBeNull();
    expect(screen.getByTestId('glass')).toHaveStyle({
      backgroundColor: darkTheme.glass.fallback,
      borderColor: darkTheme.glass.border,
      borderRadius: 16,
    });
  });

  it('Android with blurTarget keeps the BlurView; iOS does not need a target', async () => {
    // The first test above runs on the preset's default iOS platform with no target, covering that path.
    jest.replaceProperty(Platform, 'OS', 'android');
    const blurTarget = createRef<ComponentRef<typeof View>>();
    await renderIn('dark', <GlassSurface radius={16} testID="android-target" blurTarget={blurTarget} />);
    expect(screen.getByTestId('android-target-blur', { includeHiddenElements: true }).props.blurTarget).toBe(blurTarget);
  });

  describe('blur target resolution (CR-014 F1)', () => {
    it('uses the context target when no blurTarget prop is given', async () => {
      const contextTarget = createRef<ComponentRef<typeof View>>();
      await renderIn(
        'dark',
        <BackdropBlurTargetProvider value={contextTarget}>
          <GlassSurface radius={16} testID="glass" />
        </BackdropBlurTargetProvider>,
      );
      expect(screen.getByTestId('glass-blur', { includeHiddenElements: true }).props.blurTarget).toBe(contextTarget);
    });

    it('prop blurTarget wins over the context target', async () => {
      const contextTarget = createRef<ComponentRef<typeof View>>();
      const propTarget = createRef<ComponentRef<typeof View>>();
      await renderIn(
        'dark',
        <BackdropBlurTargetProvider value={contextTarget}>
          <GlassSurface radius={16} testID="glass" blurTarget={propTarget} />
        </BackdropBlurTargetProvider>,
      );
      expect(screen.getByTestId('glass-blur', { includeHiddenElements: true }).props.blurTarget).toBe(propTarget);
    });

    it('Android uses the context target when no prop is given (no fallback)', async () => {
      jest.replaceProperty(Platform, 'OS', 'android');
      const contextTarget = createRef<ComponentRef<typeof View>>();
      await renderIn(
        'dark',
        <BackdropBlurTargetProvider value={contextTarget}>
          <GlassSurface radius={16} testID="glass" />
        </BackdropBlurTargetProvider>,
      );
      expect(screen.getByTestId('glass-blur', { includeHiddenElements: true }).props.blurTarget).toBe(contextTarget);
    });

    it('Android with no prop and no context target falls back to glass.fallback', async () => {
      jest.replaceProperty(Platform, 'OS', 'android');
      await renderIn(
        'dark',
        <BackdropBlurTargetProvider value={undefined}>
          <GlassSurface radius={16} testID="glass" />
        </BackdropBlurTargetProvider>,
      );
      expect(screen.queryByTestId('glass-blur')).toBeNull();
      expect(screen.queryByTestId('glass-tint')).toBeNull();
      expect(screen.getByTestId('glass')).toHaveStyle({ backgroundColor: darkTheme.glass.fallback });
    });
  });
});
