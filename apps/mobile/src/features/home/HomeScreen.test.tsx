import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, AppState, StyleSheet, type AppStateStatus } from 'react-native';

import { ApiError, apiRequest } from '@/api/client';
import { enableGps } from '@/features/locations/LocationsScreen';
import i18n, { applyLanguageSetting } from '@/i18n';
import { useLocationsStore, type SavedLocation } from '@/locations/store';
import { DEFAULT_SETTINGS } from '@/settings/schema';
import { useSettingsStore } from '@/settings/store';
import { ThemeProvider } from '@/theme/ThemeProvider';
import overcastJson from '@/weather/__fixtures__/overcast-airnull.json';
import rainJson from '@/weather/__fixtures__/rain.json';
import sunAlertsJson from '@/weather/__fixtures__/sun-alerts.json';
import { useWeatherStore, weatherKey, type WeatherEntry } from '@/weather/store';
import type { WeatherResponse } from '@/weather/types';

import { HomeScreen } from './HomeScreen';
import { OPEN_APP_CHECK_MS, useAutoRefresh } from './useAutoRefresh';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// Real ApiError; only the HTTP call is faked.
jest.mock('@/api/client', () => ({ ...jest.requireActual('@/api/client'), apiRequest: jest.fn() }));
jest.mock('@/features/locations/LocationsScreen', () => ({ enableGps: jest.fn(async () => {}) }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

const apiRequestMock = jest.mocked(apiRequest);
const rain = rainJson as WeatherResponse;
const sunAlerts = sunAlertsJson as WeatherResponse;
const overcastAirNull = overcastJson as WeatherResponse;
const HOUR_S = 3600;

// Coordinates match the fixtures, so weatherKey(location) finds the seeded entries.
const SAIGON: SavedLocation = { id: '10.82,106.63', name: 'Saigon', country: 'VN', lat: 10.82, lon: 106.63 };
const HANOI: SavedLocation = { id: '21.03,105.85', name: 'Hanoi', country: 'VN', lat: 21.03, lon: 105.85 };

function seed(location: SavedLocation, entry: Partial<WeatherEntry> & { data?: WeatherResponse }) {
  const { data, ...rest } = entry;
  const cached = data ? { data, lang: 'vi' as const, fetchedAtMs: data.fetched_at * 1000 } : null;
  useWeatherStore.setState((state) => ({
    entries: { ...state.entries, [weatherKey(location)]: { cached, status: 'ready', errorCode: null, ...rest } },
  }));
}

function setLocations(saved: SavedLocation[], selectedId: string | null = null) {
  useLocationsStore.setState({ saved, selectedId, lastGps: null, gpsDenied: false });
}

const openMenu = jest.fn();

async function renderHome(topInset = 0) {
  await render(
    <ThemeProvider mode="dark">
      <HomeScreen topInset={topInset} onOpenMenu={openMenu} />
    </ThemeProvider>,
  );
}

// Text nodes in render order, to compare block positions.
function renderedTexts(): string[] {
  const texts: string[] = [];
  const walk = (node: unknown) => {
    if (typeof node === 'string') texts.push(node);
    else if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === 'object' && 'children' in node) walk((node as { children: unknown }).children);
  };
  walk(screen.toJSON());
  return texts;
}

function indexOfText(match: (text: string) => boolean): number {
  const index = renderedTexts().findIndex(match);
  expect(index).toBeGreaterThanOrEqual(0);
  return index;
}

beforeEach(async () => {
  mockPush.mockClear();
  openMenu.mockClear();
  apiRequestMock.mockReset();
  apiRequestMock.mockResolvedValue(rain);
  useSettingsStore.setState({ ...useSettingsStore.getInitialState(), autoRefresh: 'off' }, true);
  useWeatherStore.setState({ entries: {} });
  setLocations([SAIGON]);
  await act(async () => {
    applyLanguageSetting('vi');
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('Home blocks (R-21)', () => {
  it('renders the blocks in R-21 order with the alert under the header', async () => {
    setLocations([HANOI]);
    seed(HANOI, { data: sunAlerts });
    await renderHome();

    expect(screen.getAllByRole('header').map((header) => header.props.children)).toEqual([
      'Dự báo theo giờ',
      'Dự báo theo ngày',
      'Chất lượng không khí',
      'Chi tiết',
      'Mặt trời & Mặt trăng',
      'Gió & Áp suất',
    ]);
    const header = indexOfText((text) => text === 'Hanoi');
    const alert = indexOfText((text) => text === sunAlerts.alerts?.[0]?.event);
    const rainLine = indexOfText((text) => text === 'Không có mưa trong 60 phút tới');
    const hero = indexOfText((text) => text.startsWith('Cảm giác thực'));
    const hourly = indexOfText((text) => text === 'Dự báo theo giờ');
    expect(header).toBeLessThan(alert);
    expect(alert).toBeLessThan(rainLine);
    expect(rainLine).toBeLessThan(hero);
    expect(hero).toBeLessThan(hourly);
  });

  it('shows the alert block only when the payload has alerts', async () => {
    seed(SAIGON, { data: rain });
    await renderHome();
    expect(rain.alerts ?? []).toHaveLength(0);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('has exactly 2 "More" links: hourly and daily', async () => {
    seed(SAIGON, { data: rain });
    await renderHome();
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(2);
    await fireEvent.press(links[0]);
    await fireEvent.press(links[1]);
    expect(mockPush.mock.calls).toEqual([['/hourly'], ['/daily']]);
  });

  it('hides the whole AQI block when air is null', async () => {
    setLocations([HANOI]);
    seed(HANOI, { data: { ...overcastAirNull, lat: HANOI.lat, lon: HANOI.lon } });
    await renderHome();
    expect(screen.queryByText('Chất lượng không khí')).toBeNull();
    expect(screen.getByText('Chi tiết')).toBeOnTheScreen();
  });

  it('re-renders values in the unit chosen in Settings', async () => {
    seed(SAIGON, { data: rain });
    await renderHome();
    // current.feels_like 26.7 °C = 80 °F.
    expect(screen.getByText('Cảm giác thực 27°')).toBeOnTheScreen();
    await act(async () => {
      useSettingsStore.setState({ units: { ...DEFAULT_SETTINGS.units, temperature: 'F' } });
    });
    expect(screen.queryByText('Cảm giác thực 27°')).toBeNull();
    expect(screen.getByText('Cảm giác thực 80°')).toBeOnTheScreen();
  });

  it('the header ☰ opens the drawer and "+" opens add-location', async () => {
    seed(SAIGON, { data: rain });
    await renderHome();
    await fireEvent.press(screen.getByLabelText('Mở menu'));
    expect(openMenu).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByLabelText('Thêm vị trí'));
    expect(mockPush).toHaveBeenCalledWith('/add-location');
  });
});

describe('Home refresh and states (R-30)', () => {
  it('shows the loading skeleton before the first payload (S2a)', async () => {
    apiRequestMock.mockReturnValue(new Promise(() => {}));
    await renderHome();
    expect(screen.getByLabelText('Đang tải thời tiết')).toBeOnTheScreen();
    expect(screen.getByText('Saigon')).toBeOnTheScreen();
  });

  it('pull-to-refresh forces a reload even with auto-refresh off', async () => {
    seed(SAIGON, { data: rain });
    await renderHome();
    expect(apiRequestMock).not.toHaveBeenCalled();
    const refreshControl = screen.getByTestId('home-page-scroll').props.refreshControl;
    await act(async () => {
      await refreshControl.props.onRefresh();
    });
    expect(apiRequestMock).toHaveBeenCalledWith('/v1/weather', { query: { lat: 10.82, lon: 106.63, lang: 'vi' } });
  });

  it('offline with cache: banner with the server data time + S10 card whose Retry reloads', async () => {
    // fetched_at 03:02 UTC → 10:02 at the location (UTC+7).
    seed(SAIGON, { data: rain, status: 'offline', errorCode: 'offline' });
    await renderHome();
    expect(screen.getByText('Ngoại tuyến — cập nhật lúc 10:02')).toBeOnTheScreen();
    expect(screen.getByText('Đang hiện dự báo đã lưu gần nhất.')).toBeOnTheScreen();
    expect(screen.getByText('Dự báo theo giờ')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(apiRequestMock).toHaveBeenCalledTimes(1);
  });

  it('server error with cache: separate "could not update" banner (decision #16), no offline card', async () => {
    seed(SAIGON, { data: rain, status: 'error', errorCode: 'rate_limited' });
    await renderHome();
    expect(screen.getByText('Không thể cập nhật — dữ liệu lúc 10:02')).toBeOnTheScreen();
    expect(screen.queryByText(/Ngoại tuyến/)).toBeNull();
    expect(screen.queryByText('Đang hiện dự báo đã lưu gần nhất.')).toBeNull();
  });

  it('a stale payload shows its own fetched_at in the banner and the header', async () => {
    const stale: WeatherResponse = { ...rain, stale: true, fetched_at: rain.fetched_at - 2 * HOUR_S };
    seed(SAIGON, { data: stale, status: 'offline', errorCode: 'offline' });
    await renderHome();
    expect(screen.getByText('Ngoại tuyến — cập nhật lúc 08:02')).toBeOnTheScreen();
    expect(screen.getByText(/Cập nhật lúc 08:02$/)).toBeOnTheScreen();
  });

  const failures: Record<string, () => Error> = {
    offline: () => new ApiError({ kind: 'offline' }),
    upstream_unavailable: () => new ApiError({ kind: 'server', status: 503, code: 'upstream_unavailable' }),
    quota_exceeded: () => new ApiError({ kind: 'server', status: 503, code: 'quota_exceeded' }),
    rate_limited: () => new ApiError({ kind: 'server', status: 429, code: 'rate_limited' }),
    unknown: () => new Error('EXPO_PUBLIC_API_URL is not set'),
  };

  it.each([
    ['offline', 'Không có kết nối mạng', 'Kết nối internet rồi thử lại.', true],
    ['upstream_unavailable', 'Không tải được dự báo', 'Dịch vụ thời tiết tạm thời không khả dụng. Bạn thử lại sau ít phút.', false],
    ['quota_exceeded', 'Không tải được dự báo', 'Dịch vụ thời tiết tạm thời không khả dụng. Bạn thử lại sau ít phút.', false],
    ['rate_limited', 'Bạn làm mới hơi nhanh', 'Đợi một chút rồi thử lại.', false],
    ['unknown', 'Không tải được dự báo', 'Đã có lỗi. Bạn thử lại nhé.', false],
  ] as const)('no cache + %s: S10b copy, Retry and the saved-locations link', async (code, title, body, showsConnection) => {
    // The first load (no cache) fails with this code.
    apiRequestMock.mockRejectedValue(failures[code]());
    await renderHome();
    const error = within(screen.getByTestId('home-error'));
    expect(error.getByText('KHÔNG CÓ DỮ LIỆU ĐÃ LƯU')).toBeOnTheScreen();
    expect(error.getByText(title)).toBeOnTheScreen();
    expect(error.getByText(body)).toBeOnTheScreen();
    expect(error.queryByLabelText('Trạng thái kết nối, Chưa kết nối') !== null).toBe(showsConnection);
    // Header keeps ☰ and "+".
    expect(screen.getByLabelText('Mở menu')).toBeOnTheScreen();

    await fireEvent.press(error.getByRole('link'));
    expect(mockPush).toHaveBeenCalledWith('/locations');
    await fireEvent.press(error.getByRole('button', { name: 'Thử lại' }));
    expect(apiRequestMock).toHaveBeenCalledTimes(2);
  });
});

// CR-005: the status bar is transparent and the weather backdrop runs under it, so the scroll view
// must start below the inset. Padding the content instead lets scrolled text pass under the icons.
describe('Home scroll keeps clear of the status bar (CR-005)', () => {
  it('page scroll starts below the top inset; content has no top padding', async () => {
    seed(SAIGON, { data: rain });
    await renderHome(44);
    const scroll = screen.getByTestId('home-page-scroll');
    expect(StyleSheet.flatten(scroll.props.style)).toMatchObject({ marginTop: 44 });
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle).paddingTop ?? 0).toBe(0);
  });

  it('no-location scroll starts below the top inset; content has no top padding', async () => {
    setLocations([]);
    await renderHome(44);
    const scroll = screen.getByTestId('home-no-location');
    expect(StyleSheet.flatten(scroll.props.style)).toMatchObject({ marginTop: 44 });
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle).paddingTop ?? 0).toBe(0);
  });

  it('no-location frame paints the app background under the status bar (not the nav default)', async () => {
    setLocations([]);
    await renderHome(44);
    const frame = StyleSheet.flatten(screen.getByTestId('home-no-location-frame').props.style);
    const scroll = StyleSheet.flatten(screen.getByTestId('home-no-location').props.style);
    expect(frame).toMatchObject({ flex: 1, backgroundColor: scroll.backgroundColor });
    expect(frame.backgroundColor).toEqual(expect.any(String));
  });
});

describe('Home pager', () => {
  it('swiping to another page selects that location and announces "{name}, location i of n"', async () => {
    setLocations([SAIGON, HANOI]);
    seed(SAIGON, { data: rain });
    seed(HANOI, { data: sunAlerts });
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    await renderHome();

    await fireEvent(screen.getByTestId('home-pager'), 'pageSelected', { nativeEvent: { position: 1 } });

    expect(useLocationsStore.getState().selectedId).toBe(HANOI.id);
    expect(announce).toHaveBeenCalledWith('Hanoi, vị trí 2 trên 2');
    expect(screen.getByLabelText(/^Hanoi, vị trí 2 trên 2, /)).toBeOnTheScreen();
  });

  it('only the page being viewed is loaded', async () => {
    useSettingsStore.setState({ autoRefresh: '1h' });
    setLocations([SAIGON, HANOI], HANOI.id);
    await renderHome();
    expect(apiRequestMock).toHaveBeenCalledTimes(1);
    expect(apiRequestMock).toHaveBeenCalledWith('/v1/weather', { query: { lat: 21.03, lon: 105.85, lang: 'vi' } });
  });

  it('reloads the viewed location with the new lang when the applied language changes (R-23)', async () => {
    seed(SAIGON, { data: rain });
    await renderHome();
    expect(apiRequestMock).not.toHaveBeenCalled();
    await act(async () => {
      applyLanguageSetting('en');
    });
    expect(apiRequestMock).toHaveBeenCalledWith('/v1/weather', { query: { lat: 10.82, lon: 106.63, lang: 'en' } });
  });
});

describe('Home without any location (S11, decision #30)', () => {
  beforeEach(() => setLocations([]));

  it('shows S11 with both choices; "CHỌN THÀNH PHỐ" opens add-location', async () => {
    await renderHome();
    expect(screen.getByText('Chưa chọn vị trí')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('CHỌN THÀNH PHỐ'));
    expect(mockPush).toHaveBeenCalledWith('/add-location');
    await fireEvent.press(screen.getByText('Mở quyền vị trí'));
    expect(enableGps).toHaveBeenCalledTimes(1);
    expect(apiRequestMock).not.toHaveBeenCalled();
  });

  it('keeps the ☰ menu reachable', async () => {
    await renderHome();
    await fireEvent.press(screen.getByLabelText('Mở menu'));
    expect(openMenu).toHaveBeenCalledTimes(1);
  });
});

describe('useAutoRefresh (R-31)', () => {
  const START_MS = Date.UTC(2026, 10, 29, 8, 0);
  let appStateHandlers: ((state: AppStateStatus) => void)[] = [];

  async function bringAppToForeground() {
    await act(async () => {
      appStateHandlers.forEach((handler) => handler('active'));
    });
  }

  beforeEach(() => {
    jest.useFakeTimers({ now: START_MS });
    AppState.currentState = 'active';
    appStateHandlers = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((type, handler) => {
      if (type === 'change') appStateHandlers.push(handler as (state: AppStateStatus) => void);
      return { remove: jest.fn() };
    });
    // Fresh data: fetched by the server right now.
    seed(SAIGON, { data: { ...rain, fetched_at: START_MS / 1000 } });
  });

  async function mountHook() {
    await renderHook(() => useAutoRefresh(SAIGON));
  }

  it('reloads on foreground once the data is older than the cycle', async () => {
    useSettingsStore.setState({ autoRefresh: '1h' });
    await mountHook();
    expect(apiRequestMock).not.toHaveBeenCalled();

    jest.setSystemTime(START_MS + 59 * 60_000);
    await bringAppToForeground();
    expect(apiRequestMock).not.toHaveBeenCalled();

    jest.setSystemTime(START_MS + 60 * 60_000);
    await bringAppToForeground();
    expect(apiRequestMock).toHaveBeenCalledTimes(1);
  });

  it('also reloads while the app stays open', async () => {
    useSettingsStore.setState({ autoRefresh: '30m' });
    await mountHook();
    await act(async () => {
      jest.advanceTimersByTime(30 * 60_000);
    });
    expect(apiRequestMock).toHaveBeenCalledTimes(1);
    expect(OPEN_APP_CHECK_MS).toBeLessThanOrEqual(60_000);
  });

  it('"off" never reloads on its own', async () => {
    useSettingsStore.setState({ autoRefresh: 'off' });
    await mountHook();
    jest.setSystemTime(START_MS + 48 * 3_600_000);
    await bringAppToForeground();
    await act(async () => {
      jest.advanceTimersByTime(10 * OPEN_APP_CHECK_MS);
    });
    expect(apiRequestMock).not.toHaveBeenCalled();
  });
});

afterAll(async () => {
  await i18n.changeLanguage('en');
});
