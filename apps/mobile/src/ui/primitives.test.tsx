import type { ReactElement } from 'react';
import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Plus, Trash2 } from 'lucide-react-native';

import i18n from '@/i18n';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { darkTheme, lightTheme, type Theme } from '@/theme/tokens';

import { Card } from './Card';
import { IconButton } from './IconButton';
import { PillButton } from './PillButton';
import { ScreenHeader } from './ScreenHeader';
import { SectionHeader } from './SectionHeader';

// lucide-react-native ships ESM that jest-expo does not transform; a View stub keeps the icon
// observable (size/color props) without touching jest.config.js.
jest.mock('lucide-react-native', () => {
  const { View } = jest.requireActual('react-native');
  const stub = (name: string) => {
    const Icon = (props: Record<string, unknown>) => <View testID={`icon-${name}`} {...props} />;
    Icon.displayName = name;
    return Icon;
  };
  return { ArrowLeft: stub('ArrowLeft'), Plus: stub('Plus'), Trash2: stub('Trash2') };
});

const THEMES: [string, Theme][] = [
  ['dark', darkTheme],
  ['light', lightTheme],
];

function renderIn(scheme: string, ui: ReactElement) {
  return render(<ThemeProvider mode={scheme as 'dark' | 'light'}>{ui}</ThemeProvider>);
}

beforeAll(async () => {
  await i18n.changeLanguage('vi');
});

describe.each(THEMES)('UI primitives in %s theme', (scheme, theme) => {
  it('Card: surface colour, radius and padding variants; overlay uses surfaceOverlay', async () => {
    await renderIn(
      scheme,
      <>
        <Card testID="content"><Text>a</Text></Card>
        <Card testID="list" padding="list"><Text>b</Text></Card>
        <Card testID="overlay" overlay><Text>c</Text></Card>
      </>,
    );
    expect(screen.getByTestId('content')).toHaveStyle({
      backgroundColor: theme.colors.bg.surface,
      borderRadius: 20,
      padding: 20,
    });
    expect(screen.getByTestId('list')).toHaveStyle({ paddingVertical: 4, paddingHorizontal: 16 });
    expect(screen.getByTestId('overlay')).toHaveStyle({ backgroundColor: theme.colors.bg.surfaceOverlay });
  });

  it('Card glass: GlassSurface keeps radius/padding and replaces bg.surface with blur + tint', async () => {
    await renderIn(
      scheme,
      <Card glass testID="glass-card">
        <Text>kính</Text>
      </Card>,
    );
    expect(screen.getByTestId('glass-card')).toHaveStyle({
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.glass.border,
      padding: 20,
    });
    expect(screen.getByTestId('glass-card-blur', { includeHiddenElements: true }).props.intensity).toBe(
      theme.glass.blurIntensity,
    );
    expect(screen.getByTestId('glass-card-tint', { includeHiddenElements: true })).toHaveStyle({
      backgroundColor: theme.glass.background,
    });
  });

  it('SectionHeader: no onPressMore -> no link; with it -> "Thêm" link with 44 target', async () => {
    const onMore = jest.fn();
    await renderIn(scheme, <SectionHeader title="Theo giờ" />);
    expect(screen.getByRole('header', { name: 'Theo giờ' })).toHaveStyle({ color: theme.colors.text.primary });
    expect(screen.queryByText('Thêm')).toBeNull();

    await screen.rerender(
      <ThemeProvider mode={scheme as 'dark' | 'light'}>
        <SectionHeader title="Theo giờ" onPressMore={onMore} />
      </ThemeProvider>,
    );
    const link = screen.getByRole('link');
    expect(link).toHaveStyle({ minHeight: 44 });
    expect(link.props.hitSlop).toEqual({ left: 12, right: 12 });
    expect(screen.getByText('Thêm')).toHaveStyle({ color: theme.colors.accent.sky });
    fireEvent.press(link);
    expect(onMore).toHaveBeenCalledTimes(1);
  });

  it('SectionHeader overline: accent colour and never a link', async () => {
    await renderIn(scheme, <SectionHeader title="CHUNG" variant="overline" onPressMore={jest.fn()} />);
    expect(screen.getByText('CHUNG')).toHaveStyle({ color: theme.colors.accent.sky });
    expect(screen.queryByText('Thêm')).toBeNull();
  });

  it('ScreenHeader: header title, back button labelled "Quay lại", right actions', async () => {
    const onBack = jest.fn();
    await renderIn(
      scheme,
      <ScreenHeader
        title="Cài đặt"
        onBack={onBack}
        actions={<IconButton icon={Plus} accessibilityLabel="Thêm vị trí" onPress={jest.fn()} />}
      />,
    );
    expect(screen.getByRole('header', { name: 'Cài đặt' })).toHaveStyle({ color: theme.colors.text.primary });
    fireEvent.press(screen.getByRole('button', { name: 'Quay lại' }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Thêm vị trí' })).toBeOnTheScreen();
  });

  it('ScreenHeader: onWeather uses onWeather roles; no onBack -> no back button', async () => {
    await renderIn(scheme, <ScreenHeader title="Chi tiết" onWeather />);
    expect(screen.getByRole('header', { name: 'Chi tiết' })).toHaveStyle({
      color: theme.colors.onWeather.primary,
    });
    expect(screen.queryByRole('button', { name: 'Quay lại' })).toBeNull();
  });

  it('ScreenHeader default: flat container without the glass layers', async () => {
    await renderIn(scheme, <ScreenHeader title="Cài đặt" testID="flat-header" />);
    expect(screen.queryByTestId('flat-header-blur')).toBeNull();
    expect(screen.queryByTestId('flat-header-tint')).toBeNull();
    expect(screen.getByRole('header', { name: 'Cài đặt' })).toHaveStyle({ color: theme.colors.text.primary });
  });

  it('ScreenHeader glass: full-bleed bar keeps only the bottom hairline; title/back/actions work', async () => {
    const onBack = jest.fn();
    await renderIn(
      scheme,
      <ScreenHeader
        title="Chi tiết"
        onBack={onBack}
        onWeather
        glass
        testID="glass-header"
        actions={<IconButton icon={Plus} accessibilityLabel="Thêm vị trí" onPress={jest.fn()} />}
      />,
    );
    expect(screen.getByTestId('glass-header')).toHaveStyle({
      borderRadius: 0,
      borderWidth: 1,
      borderBottomWidth: 1,
      borderTopWidth: 0,
      borderLeftWidth: 0,
      borderRightWidth: 0,
      borderColor: theme.glass.border,
      paddingVertical: theme.space.md,
      paddingHorizontal: theme.space.sm,
    });
    expect(screen.getByTestId('glass-header-blur', { includeHiddenElements: true }).props.intensity).toBe(
      theme.glass.blurIntensity,
    );
    expect(screen.getByRole('header', { name: 'Chi tiết' })).toHaveStyle({
      color: theme.colors.onWeather.primary,
    });
    fireEvent.press(screen.getByRole('button', { name: 'Quay lại' }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Thêm vị trí' })).toBeOnTheScreen();
  });

  it('IconButton: 48x48 button with label, themed icon, fires onPress even with noInterstitial', async () => {
    const onPress = jest.fn();
    await renderIn(
      scheme,
      <IconButton icon={Plus} accessibilityLabel="Thêm vị trí" onPress={onPress} noInterstitial />,
    );
    const button = screen.getByRole('button', { name: 'Thêm vị trí' });
    expect(button).toHaveStyle({ width: 48, height: 48 });
    expect(screen.getByTestId('icon-Plus').props.color).toBe(theme.colors.text.primary);
    fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('IconButton tone danger uses status.danger (S4a delete); default tone stays text.primary', async () => {
    await renderIn(
      scheme,
      <>
        <IconButton icon={Plus} accessibilityLabel="Thêm vị trí" onPress={jest.fn()} tone="default" />
        <IconButton icon={Trash2} accessibilityLabel="Xoá Hà Nội" onPress={jest.fn()} tone="danger" />
      </>,
    );
    expect(screen.getByTestId('icon-Trash2').props.color).toBe(theme.colors.status.danger);
    expect(screen.getByTestId('icon-Plus').props.color).toBe(theme.colors.text.primary);
  });

  it('PillButton primary: 56/48 tall, action.primary, single-line shrinkable label', async () => {
    const onPress = jest.fn();
    await renderIn(
      scheme,
      <>
        <PillButton testID="cta" label="Tiếp tục" onPress={onPress} noInterstitial />
        <PillButton testID="card" size="card" label="Mở quyền" onPress={jest.fn()} />
      </>,
    );
    expect(screen.getByTestId('cta')).toHaveStyle({ height: 56, backgroundColor: theme.colors.action.primary });
    expect(screen.getByTestId('card')).toHaveStyle({ height: 48 });
    const label = screen.getByText('Tiếp tục');
    expect(label.props.numberOfLines).toBe(1);
    expect(label.props.adjustsFontSizeToFit).toBe(true);
    expect(label.props.minimumFontScale).toBe(0.85);
    expect(label).toHaveStyle({ color: theme.colors.text.onPrimary });
    fireEvent.press(screen.getByRole('button', { name: 'Tiếp tục' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('PillButton tonal: 32 tall with vertical hitSlop 6 (44 target), raised background', async () => {
    await renderIn(scheme, <PillButton testID="tonal" variant="tonal" label="Xem" onPress={jest.fn()} />);
    const button = screen.getByTestId('tonal');
    expect(button).toHaveStyle({ height: 32, minWidth: 44, backgroundColor: theme.colors.bg.raised });
    expect(button.props.hitSlop).toEqual({ top: 6, bottom: 6 });
    expect(screen.getByRole('button', { name: 'Xem' })).toBeOnTheScreen();
    expect(screen.getByText('Xem')).toHaveStyle({ color: theme.colors.accent.sky, textTransform: 'uppercase' });
  });

  it('PillButton loading: spinner shown, presses blocked; disabled dims to 0.38', async () => {
    const onPress = jest.fn();
    await renderIn(
      scheme,
      <>
        <PillButton testID="loading" label="Khôi phục" loading onPress={onPress} />
        <PillButton testID="disabled" label="Mua" disabled onPress={onPress} />
      </>,
    );
    expect(screen.getByTestId('loading-spinner')).toBeOnTheScreen();
    expect(screen.getByTestId('disabled')).toHaveStyle({ opacity: 0.38 });
    fireEvent.press(screen.getByTestId('loading'));
    fireEvent.press(screen.getByTestId('disabled'));
    expect(onPress).not.toHaveBeenCalled();
  });
});
