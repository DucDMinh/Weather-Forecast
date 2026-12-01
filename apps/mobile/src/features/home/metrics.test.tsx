import type { ReactElement } from 'react';
import { render, screen } from '@testing-library/react-native';

import i18n from '@/i18n';
import { DEFAULT_SETTINGS } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { darkTheme } from '@/theme/tokens';
import night from '@/weather/__fixtures__/night.json';
import overcastAirNull from '@/weather/__fixtures__/overcast-airnull.json';
import type { WeatherResponse } from '@/weather/types';

import { AqiGauge, pollutantLevel } from './AqiGauge';
import { DetailList } from './DetailList';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// lucide-react-native ships ESM that jest-expo does not transform; View stubs keep icons observable.
jest.mock('lucide-react-native', () => {
  const { View } = jest.requireActual('react-native');
  const stub = (name: string) => {
    const Icon = (props: Record<string, unknown>) => <View testID={`icon-${name}`} {...props} />;
    Icon.displayName = name;
    return Icon;
  };
  return { Cloud: stub('Cloud'), Droplets: stub('Droplets'), Eye: stub('Eye'), Sun: stub('Sun'), Thermometer: stub('Thermometer') };
});

const overcast = overcastAirNull as WeatherResponse;
const nightWeather = night as WeatherResponse;

function renderDark(ui: ReactElement) {
  return render(<ThemeProvider mode="dark">{ui}</ThemeProvider>);
}

beforeAll(async () => {
  await i18n.changeLanguage('vi');
});

beforeEach(() => {
  useSettingsStore.setState({ units: { ...DEFAULT_SETTINGS.units } });
});

describe('AqiGauge (R-21, design-spec §4.17)', () => {
  it('renders nothing for fixture overcast-airnull (air: null hides title + card)', async () => {
    await renderDark(<AqiGauge air={overcast.air} />);
    expect(screen.toJSON()).toBeNull();
  });

  it('hides the block when aqi is missing or outside 1-5', async () => {
    await renderDark(<><AqiGauge air={{ pm2_5: 10 }} /><AqiGauge air={{ aqi: 6 }} /></>);
    expect(screen.toJSON()).toBeNull();
  });

  it('fixture night (aqi 4): title, level badge, 4 pollutants and one TalkBack sentence', async () => {
    await renderDark(<AqiGauge air={nightWeather.air} />);
    expect(screen.getByText('Chất lượng không khí')).toBeOnTheScreen();
    expect(screen.getByText('Kém')).toBeOnTheScreen();
    expect(screen.getByTestId('aqi-level-badge')).toHaveStyle({ backgroundColor: darkTheme.colors.aqi[4].container });
    for (const [label, value] of [['PM2.5', '62'], ['PM10', '88'], ['O₃', '23'], ['NO₂', '39']]) {
      expect(screen.getByText(label)).toBeOnTheScreen();
      expect(screen.getByText(value)).toBeOnTheScreen();
    }
    // PM2.5 62.3 is level 4 on the OWM scale; NO₂ 38.6 is level 1.
    expect(screen.getByTestId('aqi-pollutant-bar-pm2_5')).toHaveStyle({ backgroundColor: darkTheme.colors.aqi[4].fg });
    expect(screen.getByTestId('aqi-pollutant-bar-no2')).toHaveStyle({ backgroundColor: darkTheme.colors.aqi[1].fg });
    expect(
      screen.getByLabelText(
        'Chất lượng không khí 4 trên 5, Kém. bụi mịn PM 2.5 62 microgam trên mét khối. bụi PM 10 88 microgam trên mét khối. ' +
          'ô dôn 23 microgam trên mét khối. nitơ điôxít 39 microgam trên mét khối',
      ),
    ).toBeOnTheScreen();
  });

  it('TalkBack reads pollutant names as words in English too, never the subscript symbols (G9)', async () => {
    await i18n.changeLanguage('en');
    try {
      await renderDark(<AqiGauge air={{ aqi: 2, o3: 23, no2: 39 }} />);
      const summary = screen.getByLabelText(/ozone 23 micrograms per cubic metre. nitrogen dioxide 39 micrograms per cubic metre$/);
      expect(summary.props.accessibilityLabel).not.toMatch(/[₀-₉]/);
    } finally {
      await i18n.changeLanguage('vi');
    }
  });

  it('drops a missing pollutant cell instead of showing "--"', async () => {
    await renderDark(<AqiGauge air={{ aqi: 2, pm2_5: 12, pm10: 30 }} />);
    expect(screen.getByTestId('aqi-pollutant-pm2_5')).toBeOnTheScreen();
    expect(screen.queryByTestId('aqi-pollutant-o3')).toBeNull();
    expect(screen.queryByTestId('aqi-pollutant-no2')).toBeNull();
    expect(screen.queryByText('--')).toBeNull();
  });

  it.each([
    ['pm2_5', 9.9, 1], ['pm2_5', 10, 2], ['pm2_5', 25, 3], ['pm2_5', 50, 4], ['pm2_5', 75, 5],
    ['pm10', 19, 1], ['pm10', 20, 2], ['pm10', 50, 3], ['pm10', 100, 4], ['pm10', 200, 5],
    ['o3', 59, 1], ['o3', 60, 2], ['o3', 100, 3], ['o3', 140, 4], ['o3', 180, 5],
    ['no2', 39, 1], ['no2', 40, 2], ['no2', 70, 3], ['no2', 150, 4], ['no2', 200, 5],
  ] as const)('pollutantLevel(%s, %d) = %d (OWM index table)', (pollutant, value, level) => {
    expect(pollutantLevel(pollutant, value)).toBe(level);
  });
});

describe('DetailList (R-21, design-spec S2 block 8)', () => {
  it('fixture overcast: 5 rows in order, UV as "{n} · {level}", metric units by default', async () => {
    await renderDark(<DetailList current={overcast.current} />);
    expect(screen.getByText('Chi tiết')).toBeOnTheScreen();
    const labels = ['Độ ẩm, 91%', 'Chỉ số UV, 0 · Thấp', 'Tầm nhìn, 4.2 km', 'Điểm sương, 6°', 'Mây che phủ, 100%'];
    const rows = labels.map((label) => screen.getByLabelText(label));
    // Each row is a single accessible element so TalkBack reads "label, value" as one sentence.
    rows.forEach((row) => expect(row.props.accessible).toBe(true));
    expect(screen.queryByText('--')).toBeNull();
  });

  it('follows Settings units: visibility in miles and dew point in °F', async () => {
    useSettingsStore.getState().setUnit('visibility', 'mi');
    useSettingsStore.getState().setUnit('temperature', 'F');
    await renderDark(<DetailList current={overcast.current} />);
    expect(screen.getByLabelText('Tầm nhìn, 2.6 mi')).toBeOnTheScreen();
    expect(screen.getByLabelText('Điểm sương, 43°')).toBeOnTheScreen();
  });

  it('fixture night has no uvi: the UV row is not rendered, other rows stay', async () => {
    expect(nightWeather.current).not.toHaveProperty('uvi');
    await renderDark(<DetailList current={nightWeather.current} />);
    expect(screen.queryByText('Chỉ số UV')).toBeNull();
    expect(screen.queryByText('--')).toBeNull();
    expect(screen.getByText('Độ ẩm')).toBeOnTheScreen();
    expect(screen.getByText('Mây che phủ')).toBeOnTheScreen();
  });

  it('renders nothing when every detail field is missing', async () => {
    await renderDark(<DetailList current={{ dt: 0 }} />);
    expect(screen.toJSON()).toBeNull();
  });
});
