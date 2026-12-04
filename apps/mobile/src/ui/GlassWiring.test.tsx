// CR-014 task-03: glass wiring invariants on top of the task-02 GlassSurface coverage —
// blurTarget pass-through (F1), WeatherBackdrop BlurTargetView + context, StatTile glass,
// and the NOT-glass exclusions (AlertCard / StatusBanner / BannerSlot / non-weather cards).
import { createRef, type ComponentRef, type ReactElement } from 'react';
import { View } from 'react-native';
import { render, screen, within } from '@testing-library/react-native';

import i18n from '@/i18n';
import { ThemeProvider } from '@/theme/ThemeProvider';

import { AlertCard } from '@/features/home/AlertCard';

import { useBackdropBlurTarget, type GlassBlurTarget } from './BackdropBlurTarget';
import { BannerSlot } from './BannerSlot';
import { Card } from './Card';
import { ScreenHeader } from './ScreenHeader';
import { StatTile } from './StatTile';
import { StatusBanner } from './StatusBanner';
import { WeatherBackdrop } from './WeatherBackdrop';

// lucide-react-native ships ESM that jest-expo does not transform; a View stub keeps icons inert.
jest.mock('lucide-react-native', () => {
  const { View } = jest.requireActual('react-native');
  return new Proxy(
    {},
    {
      get: (_target, name) => {
        const Icon = (props: Record<string, unknown>) => <View testID={`icon-${String(name)}`} {...props} />;
        return Icon;
      },
    },
  );
});

function renderIn(ui: ReactElement) {
  return render(<ThemeProvider mode="dark">{ui}</ThemeProvider>);
}

beforeAll(async () => {
  await i18n.changeLanguage('en');
});

describe('CR-014 task-03 blurTarget pass-through (F1)', () => {
  it('Card glass forwards blurTarget to the underlying BlurView', async () => {
    const target = createRef<ComponentRef<typeof View>>();
    await renderIn(<Card glass blurTarget={target} testID="card" />);
    expect(screen.getByTestId('card-blur', { includeHiddenElements: true }).props.blurTarget).toBe(target);
  });

  it('ScreenHeader glass forwards blurTarget to the underlying BlurView', async () => {
    const target = createRef<ComponentRef<typeof View>>();
    await renderIn(<ScreenHeader title="t" glass blurTarget={target} testID="header" />);
    expect(screen.getByTestId('header-blur', { includeHiddenElements: true }).props.blurTarget).toBe(target);
  });
});

describe('CR-014 task-03 WeatherBackdrop BlurTargetView + provider', () => {
  it('renders a BlurTargetView wrapping the layers and publishes a non-null target to glass children', async () => {
    let captured: GlassBlurTarget | undefined;
    function Probe() {
      captured = useBackdropBlurTarget();
      return null;
    }
    await renderIn(
      <WeatherBackdrop variant="sun" kind="home">
        <Probe />
      </WeatherBackdrop>,
    );

    expect(screen.getByTestId('weather-backdrop-blur-target')).toBeOnTheScreen();
    expect(screen.getByTestId('weather-backdrop-layer-sun')).toBeOnTheScreen();
    expect(captured).toBeDefined();
    expect(captured?.current).not.toBeNull();
  });
});

describe('CR-014 task-03 StatTile glass', () => {
  it('glass renders GlassSurface keeping a11y label; missing value renders nothing; non-glass unchanged', async () => {
    await renderIn(
      <>
        <StatTile label="Humidity" value="88%" glass testID="tile-glass" />
        <StatTile label="X" value={undefined} testID="tile-empty" />
        <StatTile label="Humidity" value="88%" testID="tile-flat" />
      </>,
    );

    const glass = screen.getByTestId('tile-glass');
    expect(screen.getByTestId('tile-glass-blur', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(within(glass).getByLabelText('Humidity, 88%')).toBeOnTheScreen();
    expect(screen.queryByTestId('tile-empty')).toBeNull();
    expect(screen.queryByTestId('tile-flat-blur')).toBeNull();
    expect(glass).toBeOnTheScreen();
  });
});

describe('CR-014 task-03 NOT-glass exclusions (design-spec §4.4/§4.20/§4.21/§4.22)', () => {
  it('AlertCard, StatusBanner, BannerSlot render no blur/tint layers', async () => {
    await renderIn(
      <>
        <AlertCard alerts={[{ event: 'Storm' }]} timezoneOffsetSeconds={0} timeFormat="24h" />
        <StatusBanner updatedTime="10:24" kind="offline" />
        <BannerSlot />
      </>,
    );

    expect(screen.getByTestId('alert-card')).toBeOnTheScreen();
    expect(screen.getByTestId('banner-slot')).toBeOnTheScreen();
    expect(screen.queryAllByTestId(/-blur$/)).toHaveLength(0);
    expect(screen.queryAllByTestId(/-tint$/)).toHaveLength(0);
  });
});
