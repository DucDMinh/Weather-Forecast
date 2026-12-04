import { fireEvent, render, screen, within } from '@testing-library/react-native';

import i18n from '@/i18n';
import { DEFAULT_SETTINGS, type UnitSettings } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { ThemeProvider } from '@/theme/ThemeProvider';
import rain from '@/weather/__fixtures__/rain.json';
import type { Daily, WeatherResponse } from '@/weather/types';

import { DailyDetailScreen } from './DailyDetailScreen';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const rainWeather = rain as WeatherResponse;
// rain.json: 2 days (Sun 2026-11-29 and Mon 2026-11-30, local +07), both carrying an English `summary`.
const [today, tomorrow] = rainWeather.daily;
const OFFSET = rainWeather.timezone_offset;

function renderScreen(daily: Daily[], initialDayIndex?: number) {
  return render(
    <ThemeProvider mode="dark">
      <DailyDetailScreen daily={daily} timezoneOffset={OFFSET} initialDayIndex={initialDayIndex} onBack={jest.fn()} />
    </ThemeProvider>,
  );
}

function setUnits(overrides: Partial<UnitSettings>) {
  useSettingsStore.setState({ units: { ...DEFAULT_SETTINGS.units, ...overrides } });
}

function dayCard() {
  return within(screen.getByTestId('daily-day-card'));
}

function rowLabels(): string[] {
  return within(screen.getByTestId('daily-detail-rows'))
    .getAllByLabelText(/, /)
    .map((node) => node.props.accessibilityLabel as string);
}

beforeEach(async () => {
  setUnits({});
  await i18n.changeLanguage('vi');
});

describe('DailyDetailScreen summary (R-27: English only)', () => {
  it('shows the OWM summary when the app language is en', async () => {
    await i18n.changeLanguage('en');
    await renderScreen(rainWeather.daily);
    expect(screen.getByText('Daily forecast')).toBeOnTheScreen();
    expect(screen.getByText('Expect a day of rain')).toBeOnTheScreen();
  });

  it('hides the summary when the app language is vi', async () => {
    await renderScreen(rainWeather.daily);
    expect(screen.getByText('Dự báo theo ngày')).toBeOnTheScreen();
    expect(screen.queryByText('Expect a day of rain')).toBeNull();
    expect(screen.getByText('mưa vừa')).toBeOnTheScreen();
  });
});

describe('DailyDetailScreen tabs and rows', () => {
  it('lists every daily metric in S9 order with default units (°C, mm, km/h, hPa)', async () => {
    await renderScreen(rainWeather.daily);
    expect(rowLabels()).toEqual([
      'Cảm giác thực (ngày), 27°',
      'Sáng, 25°',
      'Chiều, 26°',
      'Tối, 25°',
      'Chỉ số UV, 3 · Trung bình',
      'Xác suất mưa, 100%',
      'Lượng mưa, 18,6 mm',
      'Độ ẩm, 86%',
      'Điểm sương, 23°',
      'Gió, 21 km/h · Tây Nam',
      'Gió giật, 40 km/h',
      'Áp suất, 1009 hPa',
      'Mây che phủ, 95%',
    ]);
  });

  it('switching the day tab swaps the card and the rows', async () => {
    await renderScreen(rainWeather.daily);
    expect(dayCard().getByText('27°')).toBeOnTheScreen();
    expect(screen.getAllByRole('tab')).toHaveLength(2);

    await fireEvent.press(screen.getAllByRole('tab')[1]);

    expect(screen.getAllByRole('tab')[1].props.accessibilityState).toEqual({ selected: true });
    expect(dayCard().getByText('29°')).toBeOnTheScreen();
    expect(screen.getByText('mưa nhẹ')).toBeOnTheScreen();
    expect(screen.queryByText('mưa vừa')).toBeNull();
    expect(rowLabels()).toContain('Xác suất mưa, 74%');
    expect(rowLabels()).toContain('Lượng mưa, 6,2 mm');
  });

  it('preselects the day passed from Home', async () => {
    await renderScreen(rainWeather.daily, 1);
    expect(screen.getAllByRole('tab')[1].props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByText('mưa nhẹ')).toBeOnTheScreen();
  });

  it('hides the row of every field missing from the payload', async () => {
    const sparse: Daily = {
      dt: tomorrow.dt,
      temp: { morn: 20, max: 25, min: 18 },
      snow: 2,
      wind_speed: 5,
      weather: tomorrow.weather,
    };
    await renderScreen([today, sparse], 1);
    expect(rowLabels()).toEqual(['Sáng, 20°', 'Tuyết, 2 mm', 'Gió, 18 km/h']);
    expect(dayCard().getByText('25°')).toBeOnTheScreen();
  });

  it('renders only the header when there is no daily data', async () => {
    await renderScreen([]);
    expect(screen.getByText('Dự báo theo ngày')).toBeOnTheScreen();
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
  });
});

describe('CR-014: glass on photo backdrop', () => {
  it('S9 glass day card + glass rows + backdrop; tab bar not glass', async () => {
    await renderScreen(rainWeather.daily);

    expect(screen.getByTestId('weather-backdrop-blur-target')).toBeOnTheScreen();
    expect(screen.getByTestId('daily-day-card-blur', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByTestId('daily-detail-rows-blur', { includeHiddenElements: true })).toBeOnTheScreen();
    for (const tab of screen.getAllByRole('tab')) {
      expect(within(tab).queryAllByTestId(/-blur$/)).toHaveLength(0);
    }
  });
});

describe('DailyDetailScreen units (R-23)', () => {
  it('follows °F, mph, inHg and inches from Settings', async () => {
    setUnits({ temperature: 'F', windSpeed: 'mph', pressure: 'inHg', precipitation: 'in' });
    await renderScreen(rainWeather.daily);
    expect(dayCard().getByText('81°')).toBeOnTheScreen();
    const labels = rowLabels();
    expect(labels).toContain('Cảm giác thực (ngày), 81°');
    expect(labels).toContain('Lượng mưa, 0,73 in');
    expect(labels).toContain('Điểm sương, 74°');
    expect(labels).toContain('Gió, 13 mph · Tây Nam');
    expect(labels).toContain('Gió giật, 25 mph');
    expect(labels).toContain('Áp suất, 29,8 inHg');
  });

  it('G8: keeps the dot separator when the app language is en', async () => {
    setUnits({ precipitation: 'in', pressure: 'inHg' });
    await i18n.changeLanguage('en');
    try {
      await renderScreen(rainWeather.daily);
      const labels = rowLabels();
      expect(labels).toContain('Rain, 0.73 in');
      expect(labels).toContain('Pressure, 29.8 inHg');
    } finally {
      await i18n.changeLanguage('vi');
    }
  });

  it('shows Beaufort as a force instead of number + unit', async () => {
    setUnits({ windSpeed: 'beaufort' });
    await renderScreen(rainWeather.daily);
    const labels = rowLabels();
    expect(labels).toContain('Gió, Cấp 4 · Tây Nam');
    expect(labels).toContain('Gió giật, Cấp 6');
  });
});
