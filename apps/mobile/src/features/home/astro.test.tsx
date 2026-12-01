import type { ReactElement } from 'react';
import { render, screen, within } from '@testing-library/react-native';

import i18n from '@/i18n';
import { DEFAULT_SETTINGS, type PressureUnit, type WindSpeedUnit } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { ThemeProvider } from '@/theme/ThemeProvider';
import night from '@/weather/__fixtures__/night.json';
import rain from '@/weather/__fixtures__/rain.json';
import type { WeatherResponse } from '@/weather/types';

import { moonPhaseKey, sunProgress, SunMoonCard } from './SunMoonCard';
import { WindCompass } from './WindCompass';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const nightWeather = night as WeatherResponse;
const rainWeather = rain as WeatherResponse;
// The sun arc and compass are decorative (hidden from TalkBack), so their parts need hidden-element queries.
const HIDDEN = { includeHiddenElements: true } as const;

function renderDark(ui: ReactElement) {
  return render(<ThemeProvider mode="dark">{ui}</ThemeProvider>);
}

beforeAll(async () => {
  await i18n.changeLanguage('vi');
});

beforeEach(() => {
  useSettingsStore.setState({ units: { ...DEFAULT_SETTINGS.units, timeFormat: '24h' } });
});

describe('moonPhaseKey (design-spec §4.18)', () => {
  it.each([
    [0, 'newMoon'],
    [0.25, 'firstQuarter'],
    [0.5, 'fullMoon'],
    [0.75, 'lastQuarter'],
    [1, 'newMoon'],
    [0.1, 'waxingCrescent'],
    [0.4, 'waxingGibbous'],
    [0.49, 'fullMoon'],
    [0.62, 'waningGibbous'],
    [0.9, 'waningCrescent'],
    [0.97, 'newMoon'],
  ])('moon_phase %p → %s', (phase, key) => {
    expect(moonPhaseKey(phase)).toBe(key);
  });

  it('returns undefined for a missing or out-of-range phase', () => {
    expect(moonPhaseKey(undefined)).toBeUndefined();
    expect(moonPhaseKey(-0.1)).toBeUndefined();
    expect(moonPhaseKey(1.2)).toBeUndefined();
    expect(moonPhaseKey(Number.NaN)).toBeUndefined();
  });
});

describe('sunProgress', () => {
  it('is the elapsed share of daylight, undefined outside sunrise–sunset', () => {
    expect(sunProgress(150, 100, 200)).toBe(0.5);
    expect(sunProgress(99, 100, 200)).toBeUndefined();
    expect(sunProgress(201, 100, 200)).toBeUndefined();
  });
});

describe('SunMoonCard (R-21, design-spec §4.18)', () => {
  const rainToday = rainWeather.daily[0];

  it('shows sun and moon times in the location time zone (timezone_offset), with the phase name', async () => {
    await renderDark(<SunMoonCard today={rainToday} now={rainWeather.current.dt} timezoneOffset={rainWeather.timezone_offset} />);
    expect(screen.getByText('Mặt trời & Mặt trăng')).toBeOnTheScreen();
    expect(screen.getByLabelText('Bình minh, 05:55')).toBeOnTheScreen();
    expect(screen.getByLabelText('Hoàng hôn, 17:30')).toBeOnTheScreen();
    expect(screen.getByLabelText('Trăng mọc, 15:45')).toBeOnTheScreen();
    expect(screen.getByLabelText('Trăng lặn, 03:15')).toBeOnTheScreen();
    expect(screen.getByText('Trăng lồi cuối tháng')).toBeOnTheScreen();
    // current.dt is between sunrise and sunset → the sun dot is drawn.
    expect(screen.getByTestId('sun-dot', HIDDEN)).toBeOnTheScreen();
  });

  it('shifts the same timestamps when timezone_offset changes (device zone never leaks in)', async () => {
    await renderDark(<SunMoonCard today={rainToday} now={rainWeather.current.dt} timezoneOffset={0} />);
    expect(screen.getByLabelText('Bình minh, 22:55')).toBeOnTheScreen();
    expect(screen.getByLabelText('Trăng mọc, 08:45')).toBeOnTheScreen();
  });

  it('follows the 12h setting', async () => {
    useSettingsStore.setState({ units: { ...DEFAULT_SETTINGS.units, timeFormat: '12h' } });
    await renderDark(<SunMoonCard today={rainToday} now={rainWeather.current.dt} timezoneOffset={rainWeather.timezone_offset} />);
    expect(screen.getByLabelText('Hoàng hôn, 5:30 CH')).toBeOnTheScreen();
  });

  it('fixture night: no moonrise → the moonrise slot stays with "no moonrise today"; after sunset → no sun dot, arc kept', async () => {
    const today = nightWeather.daily[0];
    await renderDark(<SunMoonCard today={today} now={nightWeather.current.dt} timezoneOffset={nightWeather.timezone_offset} />);
    expect(screen.getByTestId('moonrise')).toBeOnTheScreen();
    expect(screen.getByText('Không mọc hôm nay')).toBeOnTheScreen();
    expect(screen.getByLabelText('Trăng mọc, Không mọc hôm nay')).toBeOnTheScreen();
    expect(screen.getByLabelText('Trăng lặn, 03:05')).toBeOnTheScreen();
    expect(screen.queryByTestId('sun-dot', HIDDEN)).toBeNull();
    expect(screen.getByLabelText('Bình minh, 06:17')).toBeOnTheScreen();
  });

  it('missing moonrise → keeps the moonrise slot with "Không mọc hôm nay", moonset time and phase unchanged', async () => {
    const noRise = { ...rainToday, moonrise: undefined };
    await renderDark(<SunMoonCard today={noRise} now={rainWeather.current.dt} timezoneOffset={rainWeather.timezone_offset} />);
    const moonCard = screen.getByTestId('moon-card');
    expect(within(moonCard).getByTestId('moonrise')).toBeOnTheScreen();
    expect(within(moonCard).getByText('Không mọc hôm nay')).toBeOnTheScreen();
    expect(screen.getByLabelText('Trăng mọc, Không mọc hôm nay')).toBeOnTheScreen();
    expect(screen.getByLabelText('Trăng lặn, 03:15')).toBeOnTheScreen();
    expect(screen.getByText('Trăng lồi cuối tháng')).toBeOnTheScreen();
  });

  it('missing moonset → keeps the moonset slot with "Không lặn hôm nay", moonrise time and phase unchanged', async () => {
    const noSet = { ...rainToday, moonset: undefined };
    await renderDark(<SunMoonCard today={noSet} now={rainWeather.current.dt} timezoneOffset={rainWeather.timezone_offset} />);
    const moonCard = screen.getByTestId('moon-card');
    expect(within(moonCard).getByTestId('moonset')).toBeOnTheScreen();
    expect(within(moonCard).getByText('Không lặn hôm nay')).toBeOnTheScreen();
    expect(screen.getByLabelText('Trăng lặn, Không lặn hôm nay')).toBeOnTheScreen();
    expect(screen.getByLabelText('Trăng mọc, 15:45')).toBeOnTheScreen();
    expect(screen.getByText('Trăng lồi cuối tháng')).toBeOnTheScreen();
  });

  it('missing both moonrise and moonset (phase kept) → both slots show their status, the phase stays', async () => {
    const noBoth = { ...rainToday, moonrise: undefined, moonset: undefined };
    await renderDark(<SunMoonCard today={noBoth} now={rainWeather.current.dt} timezoneOffset={rainWeather.timezone_offset} />);
    expect(screen.getByLabelText('Trăng mọc, Không mọc hôm nay')).toBeOnTheScreen();
    expect(screen.getByLabelText('Trăng lặn, Không lặn hôm nay')).toBeOnTheScreen();
    expect(screen.getByText('Trăng lồi cuối tháng')).toBeOnTheScreen();
    expect(screen.getByTestId('moon-card')).toBeOnTheScreen();
  });

  it('missing sunrise/sunset (polar) → replaces the arc with the "no sun today" line', async () => {
    const polarToday = { ...rainToday, sunrise: undefined, sunset: undefined };
    await renderDark(<SunMoonCard today={polarToday} now={rainWeather.current.dt} timezoneOffset={0} />);
    const sunCard = screen.getByTestId('sun-card');
    expect(within(sunCard).getByText('Không có mặt trời mọc/lặn hôm nay')).toBeOnTheScreen();
    expect(screen.queryByTestId('sunrise')).toBeNull();
    expect(screen.queryByTestId('sun-dot', HIDDEN)).toBeNull();
  });

  it('hides the moon card when it has no moon data', async () => {
    const sunOnly = { dt: rainToday.dt, sunrise: rainToday.sunrise, sunset: rainToday.sunset };
    await renderDark(<SunMoonCard today={sunOnly} now={rainWeather.current.dt} timezoneOffset={0} />);
    expect(screen.queryByTestId('moon-card')).toBeNull();
    expect(screen.getByTestId('sun-card')).toBeOnTheScreen();
  });

  it('renders nothing without daily data', async () => {
    await renderDark(<SunMoonCard today={undefined} now={rainWeather.current.dt} timezoneOffset={0} />);
    expect(screen.toJSON()).toBeNull();
  });
});

describe('WindCompass (R-21, design-spec §4.19)', () => {
  it('fixture rain: needle rotated by wind_deg, heading line, compass letters in vi', async () => {
    await renderDark(<WindCompass current={rainWeather.current} />);
    expect(screen.getByText('Gió & Áp suất')).toBeOnTheScreen();
    expect(screen.getByTestId('wind-needle', HIDDEN)).toHaveStyle({ transform: [{ rotate: '230deg' }] });
    expect(screen.getByText('Hướng 230° · Tây Nam')).toBeOnTheScreen();
    for (const letter of ['B', 'Đ', 'N', 'T']) {
      expect(screen.getByText(letter, HIDDEN)).toHaveProp('maxFontSizeMultiplier', 1.2);
    }
  });

  it('needle is asymmetric: head and tail are separate shapes with different colours', async () => {
    await renderDark(<WindCompass current={rainWeather.current} />);
    const head = screen.getByTestId('wind-needle-head', HIDDEN);
    const tail = screen.getByTestId('wind-needle-tail', HIDDEN);
    expect(head.props.fill).toBeDefined();
    expect(head.props.fill).not.toEqual(tail.props.fill);
    expect(head.props.d).not.toEqual(tail.props.d);
  });

  it.each<[WindSpeedUnit, string, string]>([
    ['km/h', 'Tốc độ gió, 19 km/h', 'Gió giật, 35 km/h'],
    ['m/s', 'Tốc độ gió, 5,2 m/s', 'Gió giật, 9,8 m/s'],
    ['mph', 'Tốc độ gió, 12 mph', 'Gió giật, 22 mph'],
    ['knots', 'Tốc độ gió, 10 knots', 'Gió giật, 19 knots'],
    ['beaufort', 'Tốc độ gió, Cấp 3', 'Gió giật, Cấp 5'],
  ])('wind speed in %s (5.2 m/s, gust 9.8 m/s)', async (windSpeed, speedLabel, gustLabel) => {
    useSettingsStore.setState({ units: { ...DEFAULT_SETTINGS.units, windSpeed } });
    await renderDark(<WindCompass current={rainWeather.current} />);
    expect(screen.getByLabelText(speedLabel)).toBeOnTheScreen();
    expect(screen.getByLabelText(gustLabel)).toBeOnTheScreen();
  });

  it('Beaufort shows "Cấp n" instead of a number + unit label', async () => {
    useSettingsStore.setState({ units: { ...DEFAULT_SETTINGS.units, windSpeed: 'beaufort' } });
    await renderDark(<WindCompass current={rainWeather.current} />);
    expect(screen.getByText('Cấp 3')).toBeOnTheScreen();
    expect(screen.queryByText('Beaufort')).toBeNull();
  });

  it.each<[PressureUnit, string]>([
    ['hPa', 'Áp suất, 1009 hPa'],
    ['mbar', 'Áp suất, 1009 mbar'],
    ['inHg', 'Áp suất, 29,8 inHg'],
    ['mmHg', 'Áp suất, 757 mmHg'],
  ])('pressure in %s (1009 hPa)', async (pressure, label) => {
    useSettingsStore.setState({ units: { ...DEFAULT_SETTINGS.units, pressure } });
    await renderDark(<WindCompass current={rainWeather.current} />);
    expect(screen.getByLabelText(label)).toBeOnTheScreen();
  });

  it('missing gust hides that row; missing wind_deg hides needle and heading', async () => {
    const { wind_gust: _gust, wind_deg: _deg, ...rest } = rainWeather.current;
    await renderDark(<WindCompass current={rest} />);
    expect(screen.queryByTestId('wind-gust')).toBeNull();
    expect(screen.queryByTestId('wind-needle', HIDDEN)).toBeNull();
    expect(screen.queryByText(/Hướng/)).toBeNull();
    expect(screen.getByTestId('pressure')).toBeOnTheScreen();
  });

  it('renders nothing when there is no wind or pressure data', async () => {
    await renderDark(<WindCompass current={{ dt: rainWeather.current.dt }} />);
    expect(screen.toJSON()).toBeNull();
  });
});
