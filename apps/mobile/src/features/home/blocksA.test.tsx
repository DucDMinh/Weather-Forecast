import type { ReactElement } from 'react';
import { AccessibilityInfo, LayoutAnimation } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import i18n from '@/i18n';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { darkTheme } from '@/theme/tokens';
import nightFixture from '@/weather/__fixtures__/night.json';
import overcastFixture from '@/weather/__fixtures__/overcast-airnull.json';
import rainFixture from '@/weather/__fixtures__/rain.json';
import sunAlertsFixture from '@/weather/__fixtures__/sun-alerts.json';
import type { Minutely, WeatherResponse } from '@/weather/types';

import { AlertCard } from './AlertCard';
import { HeroCurrent } from './HeroCurrent';
import { HomeHeader } from './HomeHeader';
import { RainNowcast, deriveRainNowcast, toMinuteSamples } from './RainNowcast';

// Decorative parts (lucide icons, glyph, page dots, chart axis) are hidden from TalkBack, so their queries
// opt into hidden elements.
// No jest.mock('lucide-react-native'): jest.config.js maps the package to its CommonJS build, so real icons render here.

const rain = rainFixture as WeatherResponse;
const sunAlerts = sunAlertsFixture as WeatherResponse;
const night = nightFixture as WeatherResponse;
const overcast = overcastFixture as WeatherResponse;

function renderInTheme(ui: ReactElement) {
  return render(<ThemeProvider mode="dark">{ui}</ThemeProvider>);
}

// Lets the pending isReduceMotionEnabled() promise resolve and its state update commit.
async function flushReduceMotionQuery() {
  await act(async () => {});
}

beforeAll(async () => {
  await i18n.changeLanguage('vi');
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('HomeHeader', () => {
  function renderHeader(pageCount: number, pageIndex = 0) {
    return renderInTheme(
      <HomeHeader
        locationName="Thành phố Hồ Chí Minh"
        isGps
        pageIndex={pageIndex}
        pageCount={pageCount}
        nowSeconds={rain.current.dt}
        updatedAtSeconds={rain.fetched_at}
        timezoneOffsetSeconds={rain.timezone_offset}
        timeFormat="24h"
        dateFormat="DD/MM/YYYY"
        onOpenMenu={jest.fn()}
        onAddLocation={jest.fn()}
      />,
    );
  }

  it('shows the name and the date line in the location time zone (UTC+7, not the device zone)', async () => {
    await renderHeader(1);
    expect(screen.getByText('Thành phố Hồ Chí Minh').props.numberOfLines).toBe(1);
    // current.dt is 03:00 UTC = 10:00 Sunday in Ho Chi Minh City; fetched_at is 2 minutes later.
    expect(screen.getByText('CN, 29/11/2026 ·')).toBeTruthy();
    expect(screen.getByText('10:00 ·')).toBeTruthy();
    expect(screen.getByText('Cập nhật lúc 10:02')).toBeTruthy();
    expect(screen.getByTestId('home-header-gps-pin', { includeHiddenElements: true })).toBeTruthy();
  });

  it('labels the menu and add buttons and fires their callbacks', async () => {
    const onOpenMenu = jest.fn();
    const onAddLocation = jest.fn();
    await renderInTheme(
      <HomeHeader
        locationName="Hà Nội"
        isGps={false}
        pageIndex={0}
        pageCount={1}
        nowSeconds={rain.current.dt}
        updatedAtSeconds={rain.fetched_at}
        timezoneOffsetSeconds={0}
        timeFormat="12h"
        dateFormat="YYYY-MM-DD"
        onOpenMenu={onOpenMenu}
        onAddLocation={onAddLocation}
      />,
    );
    await fireEvent.press(screen.getByLabelText('Mở menu'));
    await fireEvent.press(screen.getByLabelText('Thêm vị trí'));
    expect(onOpenMenu).toHaveBeenCalledTimes(1);
    expect(onAddLocation).toHaveBeenCalledTimes(1);
    expect(screen.getByText('CN, 2026-11-29 ·')).toBeTruthy();
    expect(screen.getByText('3:00 SA ·')).toBeTruthy();
    expect(screen.getByText('Cập nhật lúc 3:02 SA')).toBeTruthy();
    expect(screen.queryByTestId('home-header-gps-pin', { includeHiddenElements: true })).toBeNull();
  });

  it('wraps the header in the glass surface and keeps both buttons pressable', async () => {
    const onOpenMenu = jest.fn();
    const onAddLocation = jest.fn();
    await renderInTheme(
      <HomeHeader
        locationName="Hà Nội"
        isGps={false}
        pageIndex={0}
        pageCount={1}
        nowSeconds={rain.current.dt}
        updatedAtSeconds={rain.fetched_at}
        timezoneOffsetSeconds={0}
        timeFormat="24h"
        dateFormat="DD/MM/YYYY"
        onOpenMenu={onOpenMenu}
        onAddLocation={onAddLocation}
      />,
    );
    expect(screen.getByTestId('home-header-glass')).toHaveStyle({
      borderRadius: 24,
      borderWidth: 1,
      borderColor: darkTheme.glass.border,
      marginHorizontal: 12,
      paddingVertical: 4,
      paddingHorizontal: 8,
    });
    expect(screen.getByTestId('home-header-glass-blur', { includeHiddenElements: true }).props.intensity).toBe(
      darkTheme.glass.blurIntensity,
    );
    expect(screen.getByTestId('home-header-glass-tint', { includeHiddenElements: true })).toHaveStyle({
      backgroundColor: darkTheme.glass.background,
    });
    await fireEvent.press(screen.getByLabelText('Mở menu'));
    await fireEvent.press(screen.getByLabelText('Thêm vị trí'));
    expect(onOpenMenu).toHaveBeenCalledTimes(1);
    expect(onAddLocation).toHaveBeenCalledTimes(1);
  });

  describe('12h date line keeps each cluster whole (CR-003)', () => {
    const HOUR_S = 3600;
    // 15:00 UTC on 2026-11-29 (offset 0): an afternoon time so the period word shows.
    const afternoonNow = rain.current.dt + 12 * HOUR_S;
    const afternoonUpdated = rain.fetched_at + 12 * HOUR_S;

    function renderAfternoonHeader() {
      return renderInTheme(
        <HomeHeader
          locationName="Hà Nội"
          isGps={false}
          pageIndex={0}
          pageCount={1}
          nowSeconds={afternoonNow}
          updatedAtSeconds={afternoonUpdated}
          timezoneOffsetSeconds={0}
          timeFormat="12h"
          dateFormat="YYYY-MM-DD"
          onOpenMenu={jest.fn()}
          onAddLocation={jest.fn()}
        />,
      );
    }

    afterEach(async () => {
      await i18n.changeLanguage('vi');
    });

    it('vi: "Cập nhật lúc 3:02 CH" is one Text, time and date are separate clusters', async () => {
      await renderAfternoonHeader();
      expect(screen.getByText('Cập nhật lúc 3:02 CH')).toBeTruthy();
      expect(screen.getByText('3:00 CH ·')).toBeTruthy();
      expect(screen.getByText('CN, 2026-11-29 ·')).toBeTruthy();
    });

    it('ja: "午後3:02に更新" is one Text (never split at 更新)', async () => {
      await i18n.changeLanguage('ja');
      await renderAfternoonHeader();
      expect(screen.getByText('午後3:02に更新')).toBeTruthy();
      expect(screen.getByText('午後3:00 ·')).toBeTruthy();
    });

    it('keeps the full sentence in the accessibility label, in reading order', async () => {
      await renderAfternoonHeader();
      expect(screen.getByLabelText('Hà Nội, CN, 2026-11-29 · 3:00 CH · Cập nhật lúc 3:02 CH')).toBeTruthy();
    });
  });

  it('renders no page dots for a single location', async () => {
    await renderHeader(1);
    expect(screen.queryByTestId('home-header-page-dots', { includeHiddenElements: true })).toBeNull();
  });

  it('renders one dot per location from 2 pages and announces "i of n"', async () => {
    await renderHeader(3, 1);
    expect(screen.getByTestId('home-header-page-dots', { includeHiddenElements: true }).children).toHaveLength(3);
    expect(
      screen.getByLabelText('Thành phố Hồ Chí Minh, vị trí 2 trên 3, CN, 29/11/2026 · 10:00 · Cập nhật lúc 10:02'),
    ).toBeTruthy();
  });
});

describe('deriveRainNowcast', () => {
  const minutes = (values: number[]): Minutely[] =>
    values.map((precipitation, index) => ({ dt: 1000 + index * 60, precipitation }));

  it.each([
    ['no rain', [0, 0, 0], { kind: 'none' }],
    ['rain starting', [0, 0, 1.2], { kind: 'startsAt', at: 1120 }],
    ['raining then stopping', [1.5, 0.4, 0], { kind: 'stopsAt', at: 1120 }],
    ['rain continuing', [1, 1, 1], { kind: 'continues' }],
  ])('%s', (_, values, expected) => {
    expect(deriveRainNowcast(toMinuteSamples(minutes(values)))).toEqual(expected);
  });

  it('is null without minutely data', () => {
    expect(deriveRainNowcast(toMinuteSamples(undefined))).toBeNull();
    expect(deriveRainNowcast(toMinuteSamples([]))).toBeNull();
  });
});

describe('RainNowcast', () => {
  function renderNowcast(minutely: Minutely[] | undefined) {
    return renderInTheme(
      <RainNowcast minutely={minutely} timezoneOffsetSeconds={25200} timeFormat="24h" precipitationUnit="mm" />,
    );
  }

  it.each([
    ['no rain (sun-alerts)', sunAlerts.minutely, 'Không có mưa trong 60 phút tới'],
    ['raining, stops (rain)', rain.minutely, 'Đang mưa, tạnh khoảng 10:04'],
    ['starts', [{ dt: rain.current.dt, precipitation: 0 }, { dt: rain.current.dt + 60, precipitation: 0.8 }], 'Mưa bắt đầu khoảng 10:01'],
    ['continues', [{ dt: rain.current.dt, precipitation: 0.8 }, { dt: rain.current.dt + 60, precipitation: 0.8 }], 'Mưa tiếp tục trong 60 phút tới'],
  ])('renders the %s sentence', async (_, minutely, sentence) => {
    await renderNowcast(minutely);
    await flushReduceMotionQuery();
    expect(screen.getByText(sentence)).toBeTruthy();
  });

  it.each([
    ['absent', undefined],
    ['empty (night)', night.minutely],
    ['empty (overcast)', overcast.minutely],
  ])('renders nothing when minutely is %s', async (_, minutely) => {
    await renderNowcast(minutely);
    await flushReduceMotionQuery();
    expect(screen.toJSON()).toBeNull();
  });

  it('expands the MinutelyChart on tap and collapses it on the next tap', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const configureNext = jest.spyOn(LayoutAnimation, 'configureNext');
    await renderNowcast(rain.minutely);
    await flushReduceMotionQuery();
    const row = screen.getByTestId('rain-nowcast-row');
    expect(row.props.accessibilityState).toMatchObject({ expanded: false });
    expect(screen.queryByTestId('minutely-chart')).toBeNull();

    await fireEvent.press(row);
    expect(screen.getByTestId('rain-nowcast-row').props.accessibilityState).toMatchObject({ expanded: true });
    expect(screen.getAllByTestId('minutely-bar')).toHaveLength(rain.minutely!.length);
    // Peak 3.1 mm/h over the default 2 mm/h scale → the wettest bar fills the track.
    expect(screen.getAllByTestId('minutely-bar')[1]).toHaveStyle({ height: '100%' });
    expect(screen.getByLabelText('Mưa từ 10:00 đến 10:03, mạnh nhất 3,1 mm/giờ')).toBeTruthy();
    expect(screen.getByText('Bây giờ', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('+60 phút', { includeHiddenElements: true })).toBeTruthy();
    expect(configureNext).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByTestId('rain-nowcast-row'));
    expect(screen.getByTestId('rain-nowcast-row').props.accessibilityState).toMatchObject({ expanded: false });
    expect(screen.queryByTestId('minutely-chart')).toBeNull();
  });

  it('shows only the no-rain text in the chart, and toggles instantly under reduce motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const configureNext = jest.spyOn(LayoutAnimation, 'configureNext');
    await renderNowcast(sunAlerts.minutely);
    await flushReduceMotionQuery();
    await fireEvent.press(screen.getByTestId('rain-nowcast-row'));
    expect(screen.getByTestId('minutely-chart')).toBeTruthy();
    expect(screen.queryAllByTestId('minutely-bar')).toHaveLength(0);
    expect(screen.getAllByText('Không có mưa trong 60 phút tới')).toHaveLength(2);
    expect(configureNext).not.toHaveBeenCalled();
  });
});

describe('HeroCurrent', () => {
  it('renders °C values, glyph, feels-like and capitalised description', async () => {
    await renderInTheme(<HeroCurrent current={rain.current} today={rain.daily[0]} temperatureUnit="C" />);
    expect(screen.getByText('26°')).toBeTruthy();
    expect(screen.getByText('↑ 27°')).toBeTruthy();
    expect(screen.getByText('↓ 24°')).toBeTruthy();
    expect(screen.getByText('Cảm giác thực 27°')).toBeTruthy();
    expect(screen.getByText('Mưa vừa')).toBeTruthy();
    expect(screen.getByTestId('weather-glyph-rain', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByLabelText('Cao nhất 27°, thấp nhất 24°')).toBeTruthy();
  });

  it('converts to °F when the setting says so', async () => {
    await renderInTheme(<HeroCurrent current={rain.current} today={rain.daily[0]} temperatureUnit="F" />);
    expect(screen.getByText('78°')).toBeTruthy();
    expect(screen.getByLabelText('Cao nhất 81°, thấp nhất 75°')).toBeTruthy();
    expect(screen.getByText('Cảm giác thực 80°')).toBeTruthy();
  });

  it('hides parts whose fields are absent instead of showing placeholders', async () => {
    await renderInTheme(<HeroCurrent current={{ dt: rain.current.dt }} today={undefined} temperatureUnit="C" />);
    expect(screen.queryByText(/°/)).toBeNull();
    expect(screen.queryByText(/Cảm giác thực/)).toBeNull();
    expect(screen.getByTestId('weather-glyph-cloud', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('AlertCard', () => {
  function renderAlerts(alerts: WeatherResponse['alerts']) {
    return renderInTheme(<AlertCard alerts={alerts} timezoneOffsetSeconds={25200} timeFormat="24h" />);
  }

  it('shows the first named alert and skips alerts without an event', async () => {
    await renderAlerts(sunAlerts.alerts);
    expect(screen.getByTestId('alert-card').props.accessibilityRole).toBe('alert');
    expect(screen.getByText('Nắng nóng gay gắt')).toBeTruthy();
    expect(screen.getByText('Trung tâm Dự báo KTTV Quốc gia · 10:00 đến 21:00')).toBeTruthy();
    // The second fixture alert has no `event`, so there is nothing "more" to announce.
    expect(screen.queryByText(/cảnh báo khác/)).toBeNull();
  });

  it('expands the description in place on tap', async () => {
    await renderAlerts(sunAlerts.alerts);
    const description = sunAlerts.alerts![0].description!;
    expect(screen.queryByText(description)).toBeNull();
    await fireEvent.press(screen.getByText('Nắng nóng gay gắt'));
    expect(screen.getByText(description)).toBeTruthy();
  });

  it('counts the other named alerts', async () => {
    const first = sunAlerts.alerts![0];
    await renderAlerts([first, { ...first, event: 'Mưa lớn' }, { ...first, event: 'Gió mạnh' }]);
    expect(screen.getByText('+2 cảnh báo khác')).toBeTruthy();
  });

  it.each([
    ['absent (rain)', rain.alerts],
    ['empty (overcast)', overcast.alerts],
    ['only unnamed alerts', [{ sender_name: 'X' }]],
  ])('renders nothing when alerts are %s', async (_, alerts) => {
    await renderAlerts(alerts);
    expect(screen.toJSON()).toBeNull();
  });
});
