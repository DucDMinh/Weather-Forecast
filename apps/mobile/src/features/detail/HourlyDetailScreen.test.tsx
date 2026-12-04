import { AccessibilityInfo } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import i18n from '@/i18n';
import { useLocationsStore } from '@/locations/store';
import { DEFAULT_SETTINGS, type UnitSettings } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { ThemeProvider } from '@/theme/ThemeProvider';
import rainFixture from '@/weather/__fixtures__/rain.json';
import { useWeatherStore, weatherKey } from '@/weather/store';
import type { Hourly, WeatherResponse } from '@/weather/types';

import { HourlyDetailScreen } from './HourlyDetailScreen';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack }) }));

const fixture = rainFixture as WeatherResponse;
const HOUR = 3600;

// The fixture carries 2 hours; stretch to the 48 the API returns (odd hours reuse fixture.hourly[1]).
const hourly48: Hourly[] = Array.from({ length: 48 }, (_, i) => ({ ...fixture.hourly[i % 2], dt: fixture.hourly[0].dt + i * HOUR }));

const EXPECTED_LABELS_METRIC = [
  'Feels like, 27°',
  'Humidity, 88%',
  'Dew point, 24°',
  'Visibility, 6 km',
  'Cloud cover, 90%',
  'UV index, 2 · Low',
  'Wind speed, 19 km/h',
  'Wind gust, 35 km/h',
  'Wind direction, 230° · Southwest',
  'Chance of rain, 100%',
  'Rain, 2.7 mm',
];

function seedStores(hourly: Hourly[] = hourly48, units: Partial<UnitSettings> = {}, lang: 'en' | 'vi' = 'en') {
  const data: WeatherResponse = { ...fixture, hourly };
  useSettingsStore.setState({ units: { ...DEFAULT_SETTINGS.units, ...units } });
  useLocationsStore.setState({
    saved: [{ id: 'hanoi', name: 'Hà Nội', country: 'VN', lat: fixture.lat, lon: fixture.lon }],
    selectedId: 'hanoi',
    lastGps: null,
    gpsDenied: false,
  });
  useWeatherStore.setState({
    entries: { [weatherKey(fixture)]: { cached: { data, lang, fetchedAtMs: 0 }, status: 'ready', errorCode: null } },
  });
}

function renderScreen() {
  return render(
    <ThemeProvider mode="dark">
      <HourlyDetailScreen />
    </ThemeProvider>,
  );
}

// Every rendered StatTile, in grid order, as its spoken "label, value".
function tileLabels(): string[] {
  return within(screen.getByTestId('hourly-stat-grid'))
    .getAllByLabelText(/, /)
    .map((tile) => String(tile.props.accessibilityLabel));
}

beforeAll(async () => {
  await i18n.changeLanguage('en');
});

beforeEach(() => {
  mockBack.mockClear();
  useSettingsStore.setState(useSettingsStore.getInitialState(), true);
});

describe('HourlyDetailScreen (S8, R-26)', () => {
  it('preselects the first (current) hour of 48 tabs and shows its card and grid', async () => {
    seedStores();
    await renderScreen();

    expect(screen.getByText('Hourly forecast')).toBeOnTheScreen();
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(48);
    expect(tabs[0]).toBeSelected();
    expect(tabs[1]).not.toBeSelected();
    // hourly[0] = 2026-11-29 03:00 UTC → 10:00 at UTC+7.
    expect(tabs[0].props.accessibilityLabel).toBe('10:00, 26°, mưa vừa');

    const card = screen.getByTestId('hourly-card');
    expect(within(card).getByText('29/11/2026 · 10:00')).toBeOnTheScreen();
    expect(within(card).getByText('26°')).toBeOnTheScreen();
    expect(within(card).getByText('mưa vừa')).toBeOnTheScreen();
    expect(tileLabels()).toEqual(EXPECTED_LABELS_METRIC);
  });

  it('switching tab updates card + grid, announces the hour, and keeps the location backdrop', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    seedStores();
    await renderScreen();
    expect(screen.getByTestId('weather-backdrop-layer-rain')).toBeOnTheScreen();

    await fireEvent.press(screen.getAllByRole('tab')[1]);

    expect(screen.getAllByRole('tab')[1]).toBeSelected();
    const card = screen.getByTestId('hourly-card');
    expect(within(card).getByText('29/11/2026 · 11:00')).toBeOnTheScreen();
    expect(within(card).getByText('25°')).toBeOnTheScreen();
    expect(within(card).getByText('mưa nhẹ')).toBeOnTheScreen();
    expect(tileLabels()).toContain('Humidity, 90%');
    expect(tileLabels()).toContain('Rain, 0.9 mm');
    expect(announce).toHaveBeenCalledWith('11:00, 25°, mưa nhẹ');
    // Backdrop follows the location's current weather, not the selected hour (design-spec §3.1).
    expect(screen.getByTestId('weather-backdrop-layer-rain')).toBeOnTheScreen();
    announce.mockRestore();
  });

  it('G8: decimal separator follows the app language (vi "0,11 in", en "0.11 in")', async () => {
    seedStores(hourly48, { precipitation: 'in', visibility: 'mi' }, 'vi');
    await i18n.changeLanguage('vi');
    try {
      await renderScreen();
      expect(tileLabels()).toContain('Lượng mưa, 0,11 in');
    } finally {
      await i18n.changeLanguage('en');
    }
  });

  it('formats every metric in the chosen imperial units and 12h clock', async () => {
    seedStores(hourly48, { temperature: 'F', windSpeed: 'mph', visibility: 'mi', precipitation: 'in', timeFormat: '12h', dateFormat: 'YYYY-MM-DD' });
    await renderScreen();

    const card = screen.getByTestId('hourly-card');
    expect(within(card).getByText('2026-11-29 · 10:00 AM')).toBeOnTheScreen();
    expect(within(card).getByText('78°')).toBeOnTheScreen();
    expect(tileLabels()).toEqual([
      'Feels like, 80°',
      'Humidity, 88%',
      'Dew point, 74°',
      'Visibility, 3.7 mi',
      'Cloud cover, 90%',
      'UV index, 2 · Low',
      'Wind speed, 12 mph',
      'Wind gust, 22 mph',
      'Wind direction, 230° · Southwest',
      'Chance of rain, 100%',
      'Rain, 0.11 in',
    ]);
  });

  it('shows wind as a Beaufort force', async () => {
    seedStores(hourly48, { windSpeed: 'beaufort' });
    await renderScreen();
    expect(tileLabels()).toContain('Wind speed, Force 3');
    expect(tileLabels()).toContain('Wind gust, Force 5');
  });

  it('hides tiles for absent fields, keeps zero values and adds snow when present', async () => {
    const sparse: Hourly = {
      dt: fixture.hourly[0].dt,
      temp: 0,
      humidity: 0,
      clouds: 0,
      pop: 0,
      snow: { '1h': 1.25 },
      weather: [{ id: 600, description: 'light snow', icon: '13d' }],
    };
    seedStores([sparse]);
    await renderScreen();

    expect(tileLabels()).toEqual(['Humidity, 0%', 'Cloud cover, 0%', 'Chance of rain, 0%', 'Snow, 1.3 mm']);
    expect(screen.queryByText('Feels like')).toBeNull();
    expect(screen.queryByText('Wind gust')).toBeNull();
    expect(screen.queryByText('Visibility')).toBeNull();
    expect(within(screen.getByTestId('hourly-card')).getByText('0°')).toBeOnTheScreen();
  });

  it('never shows wet-bulb temperature, cloud ceiling or hail', async () => {
    seedStores();
    await renderScreen();
    for (const forbidden of [/wet.?bulb/i, /ceiling/i, /hail/i]) {
      expect(screen.queryByText(forbidden)).toBeNull();
    }
  });

  it('CR-014: glass hourly card + glass stat tiles on the photo backdrop; tab bar not glass', async () => {
    seedStores();
    await renderScreen();

    expect(screen.getByTestId('weather-backdrop-blur-target')).toBeOnTheScreen();
    expect(screen.getByTestId('weather-backdrop-layer-rain')).toBeOnTheScreen();
    expect(screen.getByTestId('hourly-card-blur', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.queryAllByTestId(/^stat-tile-.*-blur$/, { includeHiddenElements: true }).length).toBeGreaterThan(0);
    // Tabs are not glass.
    for (const tab of screen.getAllByRole('tab')) {
      expect(within(tab).queryAllByTestId(/-blur$/)).toHaveLength(0);
    }
  });

  it('without cached weather renders only the header, and back calls the router', async () => {
    useLocationsStore.setState({ saved: [], selectedId: null, lastGps: null, gpsDenied: false });
    useWeatherStore.setState({ entries: {} });
    await renderScreen();

    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});
