import type { ReactElement } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import i18n from '@/i18n';
import { DEFAULT_SETTINGS, type UnitSettings } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { ThemeProvider } from '@/theme/ThemeProvider';
import rainFixture from '@/weather/__fixtures__/rain.json';
import type { Daily, Hourly, WeatherResponse } from '@/weather/types';

import { DailyList } from './DailyList';
import { HourlyStrip } from './HourlyStrip';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

const fixture = rainFixture as WeatherResponse;
const HOUR = 3600;
const DAY = 86400;

// Fixtures carry only 2 hourly/daily entries; stretch them to the full 48 h / 8 days the API returns.
// Temperatures step by 1 °C so each column/row is distinguishable.
const hourly48: Hourly[] = Array.from({ length: 48 }, (_, i) => ({
  ...fixture.hourly[i % 2],
  dt: fixture.hourly[0].dt + i * HOUR,
  temp: 20 + i,
}));
const daily8: Daily[] = Array.from({ length: 8 }, (_, i) => ({
  ...fixture.daily[i % 2],
  dt: fixture.daily[0].dt + i * DAY,
  temp: { min: 10 + i, max: 30 + i },
}));

function setUnits(overrides: Partial<UnitSettings>) {
  useSettingsStore.setState({ units: { ...DEFAULT_SETTINGS.units, ...overrides } });
}

function renderDark(ui: ReactElement) {
  return render(<ThemeProvider mode="dark">{ui}</ThemeProvider>);
}

beforeEach(async () => {
  mockPush.mockClear();
  useSettingsStore.setState(useSettingsStore.getInitialState(), true);
  await i18n.changeLanguage('vi');
});

describe('HourlyStrip', () => {
  it('shows the first 6 hours: "Bây giờ" first, then location-clock labels, °C and rain chance', async () => {
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={fixture.timezone_offset} />);
    const columns = screen.getAllByTestId('hourly-column');
    expect(columns).toHaveLength(6);
    expect(within(columns[0]).getByText('Bây giờ')).toBeOnTheScreen();
    // hourly48[1] = 04:00 UTC → 11:00 at UTC+7.
    expect(within(columns[1]).getByText('11:00')).toBeOnTheScreen();
    expect(within(columns[1]).getByText('21°')).toBeOnTheScreen();
    expect(within(columns[5]).getByText('25°')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Dự báo theo giờ' })).toBeOnTheScreen();
    expect(columns[1].props.accessibilityLabel).toBe('11:00, 21°, mưa nhẹ, khả năng mưa 86%');
  });

  it('converts temperatures to °F from settings', async () => {
    setUnits({ temperature: 'F' });
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={fixture.timezone_offset} />);
    // 21 °C = 69.8 °F → 70.
    expect(within(screen.getAllByTestId('hourly-column')[1]).getByText('70°')).toBeOnTheScreen();
  });

  it.each([
    [0, '24h', '04:00'],
    [-18000, '24h', '23:00'],
    [0, '12h', '4:00 SA'],
    [-18000, '12h', '11:00 CH'],
  ] as const)('offset %i with %s clock labels the 2nd hour %s', async (offset, timeFormat, label) => {
    setUnits({ timeFormat });
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={offset} />);
    expect(within(screen.getAllByTestId('hourly-column')[1]).getByText(label)).toBeOnTheScreen();
  });

  it('12h period follows the app language (en → PM)', async () => {
    await i18n.changeLanguage('en');
    setUnits({ timeFormat: '12h' });
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={-18000} />);
    expect(within(screen.getAllByTestId('hourly-column')[1]).getByText('11:00 PM')).toBeOnTheScreen();
  });

  it('"Thêm" navigates to /hourly', async () => {
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={fixture.timezone_offset} />);
    fireEvent.press(screen.getByRole('link'));
    expect(mockPush).toHaveBeenCalledWith('/hourly');
  });

  it('shows real zeros and hides absent fields instead of "--"', async () => {
    const hours: Hourly[] = hourly48.slice(0, 6).map((hour, i) =>
      i === 1 ? { dt: hour.dt, temp: 0, pop: 0 } : i === 2 ? { dt: hour.dt } : hour,
    );
    await renderDark(<HourlyStrip hourly={hours} timezoneOffset={0} />);
    const columns = screen.getAllByTestId('hourly-column');
    expect(within(columns[1]).getByText('0°')).toBeOnTheScreen();
    expect(within(columns[2]).queryByText(/°/)).toBeNull();
    expect(screen.queryByText('--')).toBeNull();
    // Real zero pop is spoken; an absent one is not invented, and no empty ", ," segments appear.
    expect(columns[1].props.accessibilityLabel).toBe('04:00, 0°, khả năng mưa 0%');
    expect(columns[2].props.accessibilityLabel).toBe('05:00');
  });
});

describe('DailyList', () => {
  it('renders 8 rows: "Hôm nay" first, weekday + short date, high/low and rain in mm', async () => {
    await renderDark(<DailyList daily={daily8} timezoneOffset={fixture.timezone_offset} />);
    const rows = screen.getAllByTestId('daily-row');
    expect(rows).toHaveLength(8);
    expect(screen.getByRole('header', { name: 'Dự báo theo ngày' })).toBeOnTheScreen();
    expect(within(rows[0]).getByText('Hôm nay')).toBeOnTheScreen();
    expect(within(rows[0]).getByText('29/11')).toBeOnTheScreen();
    expect(within(rows[0]).getByText('30° / 10°')).toBeOnTheScreen();
    expect(within(rows[0]).getByText('100% · 18.6 mm')).toBeOnTheScreen();
    // daily8[1] = Monday 2026-11-30 at the location.
    expect(within(rows[1]).getByText('T2')).toBeOnTheScreen();
    expect(within(rows[1]).getByText('30/11')).toBeOnTheScreen();
    expect(within(rows[1]).getByText('74% · 6.2 mm')).toBeOnTheScreen();
  });

  it('applies °F, inches and the date format from settings', async () => {
    setUnits({ temperature: 'F', precipitation: 'in', dateFormat: 'YYYY-MM-DD' });
    await renderDark(<DailyList daily={daily8} timezoneOffset={fixture.timezone_offset} />);
    const rows = screen.getAllByTestId('daily-row');
    // 30 °C = 86 °F, 10 °C = 50 °F; 18.6 mm = 0.73 in.
    expect(within(rows[0]).getByText('86° / 50°')).toBeOnTheScreen();
    expect(within(rows[0]).getByText('100% · 0.73 in')).toBeOnTheScreen();
    expect(within(rows[1]).getByText('11-30')).toBeOnTheScreen();
  });

  it('"Thêm" navigates to /daily', async () => {
    await renderDark(<DailyList daily={daily8} timezoneOffset={fixture.timezone_offset} />);
    fireEvent.press(screen.getByRole('link'));
    expect(mockPush).toHaveBeenCalledWith('/daily');
  });

  it('tapping a day opens S9 on that day (decision #31)', async () => {
    await renderDark(<DailyList daily={daily8} timezoneOffset={fixture.timezone_offset} />);
    await fireEvent.press(screen.getAllByTestId('daily-row')[2]);
    expect(mockPush).toHaveBeenCalledWith('/daily?day=2');
  });

  it('each row is one TalkBack button read as a single sentence', async () => {
    await renderDark(<DailyList daily={daily8} timezoneOffset={fixture.timezone_offset} />);
    const rows = screen.getAllByTestId('daily-row');
    expect(rows[0]).toHaveProp('accessibilityRole', 'button');
    expect(rows[0]).toHaveProp('accessibilityLabel', `Hôm nay, 29/11, ${fixture.daily[0].weather?.[0]?.description}, 100% · 18.6 mm, 30° / 10°`);
    expect(screen.getAllByRole('button')).toHaveLength(8);
  });
});
