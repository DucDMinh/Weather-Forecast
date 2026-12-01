import type { ReactElement } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import i18n from '@/i18n';
import { DEFAULT_SETTINGS, type UnitSettings } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { space } from '@/theme/tokens';
import { ThemeProvider } from '@/theme/ThemeProvider';
import rainFixture from '@/weather/__fixtures__/rain.json';
import type { Daily, Hourly, WeatherResponse } from '@/weather/types';

import { DailyList } from './DailyList';
import { fitNowFontSize, HourlyStrip } from './HourlyStrip';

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
    [0, '24h', '04:00'],
  ] as const)('offset %i with %s clock labels the 2nd hour %s', async (offset, timeFormat, label) => {
    setUnits({ timeFormat });
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={offset} />);
    expect(within(screen.getAllByTestId('hourly-column')[1]).getByText(label)).toBeOnTheScreen();
  });

  // Decision 50 (CR-002 round 3): 12h splits into an hour line over a period line, so neither part needs to fit beside the other.
  it.each([
    [0, 'vi', '4', 'SA'],
    [-18000, 'vi', '11', 'CH'],
    [-18000, 'en', '11', 'PM'],
  ] as const)('12h offset %i in %s: hour "%s" sits over period "%s"', async (offset, language, hour, period) => {
    await i18n.changeLanguage(language);
    setUnits({ timeFormat: '12h' });
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={offset} />);
    const column = screen.getAllByTestId('hourly-column')[1];
    expect(within(column).getByText(hour)).toBeOnTheScreen();
    expect(within(column).getByTestId('hour-period')).toHaveTextContent(period);
  });

  it('12h ja puts 時 on the hour line and 午後 on the period line', async () => {
    await i18n.changeLanguage('ja');
    setUnits({ timeFormat: '12h' });
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={-18000} />);
    const column = screen.getAllByTestId('hourly-column')[1];
    expect(within(column).getByText('11時')).toBeOnTheScreen();
    expect(within(column).getByText('午後')).toBeOnTheScreen();
  });

  // Device verify #2 (2026-12-01): "Bây giờ" clipped to "Bây" and 2-line labels touched. No shrink, no
  // single-line cap: the hour Text wraps freely and the period has its own row.
  it('12h hour Text is stretched and centred, without the Android shrink props', async () => {
    setUnits({ timeFormat: '12h' });
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={0} />);
    const hourText = within(screen.getAllByTestId('hourly-column')[1]).getByText('4');
    expect(hourText).toHaveStyle({ alignSelf: 'stretch', textAlign: 'center' });
    expect(hourText.props.adjustsFontSizeToFit).toBeUndefined();
    expect(hourText.props.numberOfLines).toBeUndefined();
    expect(within(screen.getAllByTestId('hourly-column')[1]).getByTestId('hour-period')).toHaveStyle({ fontSize: 12 });
  });

  it('12h: the 5 clock columns have a period line; "Bây giờ" has none (its block keeps the same height)', async () => {
    setUnits({ timeFormat: '12h' });
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={0} />);
    expect(screen.getAllByTestId('hour-period')).toHaveLength(5);
  });

  it('24h: no period line and no spacer line', async () => {
    setUnits({ timeFormat: '24h' });
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={0} />);
    expect(screen.queryAllByTestId('hour-period')).toHaveLength(0);
    expect(screen.queryAllByTestId('hour-period-spacer')).toHaveLength(0);
  });

  // Spoken label keeps the full clock (formatTime), not the split display parts.
  it('12h spoken label is the full clock "4:00 SA", not the split hour', async () => {
    setUnits({ timeFormat: '12h' });
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={0} />);
    expect(screen.getAllByTestId('hourly-column')[1].props.accessibilityLabel).toBe('4:00 SA, 21°, mưa nhẹ, khả năng mưa 86%');
  });

  // Device verify #4: a one-word "now" label is fitted in one step from its measured width (Android does not shrink).
  const nowColumn = () => screen.getAllByTestId('hourly-column')[0];
  const fireNowMeasure = (width: number) =>
    fireEvent(within(nowColumn()).getByTestId('now-measure', { includeHiddenElements: true }), 'textLayout', { nativeEvent: { lines: [{ width }] } });
  const fireNowAvailable = (width: number) =>
    fireEvent(within(nowColumn()).getByTestId('now-label'), 'layout', { nativeEvent: { layout: { width } } });

  it('12h now label, one word: natural width 60 in a 50 dp column fits in one step to 10 sp', async () => {
    await i18n.changeLanguage('ru');
    setUnits({ timeFormat: '12h' });
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={0} />);
    await fireNowMeasure(60);
    await fireNowAvailable(50);
    // floor(13 × 50 / 60) = floor(10.83) = 10.
    expect(within(nowColumn()).getByTestId('now-label')).toHaveStyle({ fontSize: 10 });
  });

  it('a one-word now label never shrinks below 9 sp', async () => {
    await i18n.changeLanguage('ru');
    setUnits({ timeFormat: '12h' });
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={0} />);
    await fireNowMeasure(200);
    await fireNowAvailable(50);
    // floor(13 × 50 / 200) = 3, clamped to the 9 sp floor.
    expect(within(nowColumn()).getByTestId('now-label')).toHaveStyle({ fontSize: 9 });
  });

  it('a one-word now label that already fits keeps the base 13 sp', async () => {
    await i18n.changeLanguage('ru');
    setUnits({ timeFormat: '12h' });
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={0} />);
    await fireNowMeasure(40);
    await fireNowAvailable(50);
    expect(within(nowColumn()).getByTestId('now-label')).toHaveStyle({ fontSize: 13 });
  });

  // CR-007: "Bây giờ" has a space but must shrink in one step like any now label, or it wraps to 2 lines at 360 dp.
  it('12h now label with a space ("Bây giờ") fits in one step: natural 60 / available 50 → 10 sp', async () => {
    setUnits({ timeFormat: '12h' });
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={0} />);
    await fireNowMeasure(60);
    await fireNowAvailable(50);
    expect(within(nowColumn()).getByTestId('now-label')).toHaveStyle({ fontSize: 10 });
  });

  it('safety net: a now label still wrapping after the fit drops one more sp', async () => {
    await i18n.changeLanguage('ru');
    setUnits({ timeFormat: '12h' });
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={0} />);
    await fireNowMeasure(40);
    await fireNowAvailable(50);
    await fireEvent(within(nowColumn()).getByTestId('now-label'), 'textLayout', { nativeEvent: { lines: [{}, {}] } });
    expect(within(nowColumn()).getByTestId('now-label')).toHaveStyle({ fontSize: 12 });
  });

  // CR-007 F3: a wrap at the first layout, before the label is measured, must not spend a safety-net step.
  it('safety net does not step before measurement: a wrap at the first layout keeps the base size', async () => {
    await i18n.changeLanguage('ru');
    setUnits({ timeFormat: '12h' });
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={0} />);
    await fireEvent(within(nowColumn()).getByTestId('now-label'), 'textLayout', { nativeEvent: { lines: [{}, {}] } });
    await fireNowMeasure(40);
    await fireNowAvailable(50);
    expect(within(nowColumn()).getByTestId('now-label')).toHaveStyle({ fontSize: 13 });
  });

  // Device verify #3/#4: the now column gets a blank caption line in 12h, so its block matches the clock columns.
  it('12h: exactly one spacer line, in the now column; the clock columns have their period line', async () => {
    setUnits({ timeFormat: '12h' });
    await renderDark(<HourlyStrip hourly={hourly48} timezoneOffset={0} />);
    const spacer = within(nowColumn()).getByTestId('hour-period-spacer');
    expect(screen.getAllByTestId('hour-period-spacer')).toHaveLength(1);
    expect(spacer).toHaveStyle({ fontSize: 12 });
    expect(spacer).toHaveProp('importantForAccessibility', 'no');
    expect(screen.getAllByTestId('hour-period')).toHaveLength(5);
    expect(screen.getAllByTestId('hour-block')).toHaveLength(6);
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

describe('fitNowFontSize', () => {
  it('scales the base size by available/natural width, floored', () => {
    // floor(13 × 50 / 60) = 10.
    expect(fitNowFontSize(60, 50, 13)).toBe(10);
    // The base is a parameter (theme token), not a hard-coded 13: floor(20 × 50 / 60) = 16.
    expect(fitNowFontSize(60, 50, 20)).toBe(16);
  });

  it('keeps the base size when the label already fits', () => {
    expect(fitNowFontSize(40, 50, 13)).toBe(13);
  });

  it('never goes below 9 sp', () => {
    expect(fitNowFontSize(200, 50, 13)).toBe(9);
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
    expect(within(rows[0]).getByText('100% · 18,6 mm')).toBeOnTheScreen();
    // daily8[1] = Monday 2026-11-30 at the location.
    expect(within(rows[1]).getByText('T2')).toBeOnTheScreen();
    expect(within(rows[1]).getByText('30/11')).toBeOnTheScreen();
    expect(within(rows[1]).getByText('74% · 6,2 mm')).toBeOnTheScreen();
  });

  it('applies °F, inches and the date format from settings', async () => {
    setUnits({ temperature: 'F', precipitation: 'in', dateFormat: 'YYYY-MM-DD' });
    await renderDark(<DailyList daily={daily8} timezoneOffset={fixture.timezone_offset} />);
    const rows = screen.getAllByTestId('daily-row');
    // 30 °C = 86 °F, 10 °C = 50 °F; 18.6 mm = 0.73 in.
    expect(within(rows[0]).getByText('86° / 50°')).toBeOnTheScreen();
    expect(within(rows[0]).getByText('100% · 0,73 in')).toBeOnTheScreen();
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

  // CR-004: long day labels and descriptions must wrap, not be cut to one line with "…".
  it.each([
    ['ru', 'Сегодня', 'облачно с прояснениями'],
    ['vi', 'Hôm nay', 'bầu trời quang đãng'],
  ])('%s: long day label and description are not cut to one line (CR-004)', async (language, today, description) => {
    await i18n.changeLanguage(language);
    const firstWeather = fixture.daily[0].weather?.[0];
    const longDaily: Daily[] = daily8.map((day, i) =>
      i === 0 && firstWeather ? { ...day, weather: [{ ...firstWeather, description }] } : day,
    );
    await renderDark(<DailyList daily={longDaily} timezoneOffset={fixture.timezone_offset} />);
    const row = screen.getAllByTestId('daily-row')[0];
    expect(within(row).getByText(today).props.numberOfLines).toBeUndefined();
    expect(within(row).getByText(description).props.numberOfLines).toBe(2);
    // The temperature column must not be squeezed by the wrapping description.
    expect(within(row).getByText('30° / 10°')).toHaveStyle({ flexShrink: 0 });
  });

  // Decision 50 (CR-004 round 3): tier 1 = day, glyph, temperature; tier 2 = description + rain, indented to the glyph.
  it('two tiers: day and temperature on top, description and rain chip below, indented to the glyph', async () => {
    await renderDark(<DailyList daily={daily8} timezoneOffset={fixture.timezone_offset} />);
    const row = screen.getAllByTestId('daily-row')[0];
    const top = within(row).getByTestId('daily-top');
    const detail = within(row).getByTestId('daily-detail');
    expect(within(top).getByText('Hôm nay')).toBeOnTheScreen();
    expect(within(top).getByText('30° / 10°')).toBeOnTheScreen();
    expect(within(top).queryByText('100% · 18,6 mm')).toBeNull();
    expect(within(detail).getByText(fixture.daily[0].weather?.[0]?.description ?? '')).toBeOnTheScreen();
    expect(within(detail).getByText('100% · 18,6 mm')).toBeOnTheScreen();
    // Indent = day column minimum (60, before any measurement) + gap md (12) = glyph left edge.
    expect(detail).toHaveStyle({ marginLeft: 60 + space.md });
  });

  // Device verify #1 (vi/ru): "Hôm nay"/"Сегодня" were wider than the other labels, so the rows were misaligned.
  // Every day label must take the widest measured label width so all rows share one column.
  it('all day labels share the widest measured column width so rows line up', async () => {
    await renderDark(<DailyList daily={daily8} timezoneOffset={fixture.timezone_offset} />);
    const labels = screen.getAllByTestId('day-label');
    const measuredWidths = [52, 72, 48, 50, 46, 44, 48, 50];
    for (const [index, label] of labels.entries()) {
      await fireEvent(label, 'layout', { nativeEvent: { layout: { width: measuredWidths[index] } } });
    }
    for (const label of labels) {
      expect(label).toHaveStyle({ width: 72 });
    }
  });

  it('each row is one TalkBack button read as a single sentence', async () => {
    await renderDark(<DailyList daily={daily8} timezoneOffset={fixture.timezone_offset} />);
    const rows = screen.getAllByTestId('daily-row');
    expect(rows[0]).toHaveProp('accessibilityRole', 'button');
    expect(rows[0]).toHaveProp('accessibilityLabel', `Hôm nay, 29/11, ${fixture.daily[0].weather?.[0]?.description}, 100% · 18,6 mm, 30° / 10°`);
    expect(screen.getAllByRole('button')).toHaveLength(8);
  });
});
