import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import countries from 'i18n-iso-countries/index';
import { BackHandler } from 'react-native';

import { ApiError } from '@/api/client';
import { getCities, getCountries, searchCities, type City } from '@/api/geo';
import i18n from '@/i18n';
import { useLocationsStore } from '@/locations/store';
import { SUPPORTED_LANGS } from '@/settings/schema';
import { ThemeProvider } from '@/theme/ThemeProvider';

import AddLocationRoute from '../../../app/add-location';
import { AddLocationScreen } from './AddLocationScreen';
import { countryName, sortCountryCodes } from './countryNames';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/api/geo', () => ({
  getCountries: jest.fn(),
  getCities: jest.fn(),
  searchCities: jest.fn(),
}));

const mockRouter = { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
let mockSearchParams: { focus?: string } = {};
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockSearchParams,
}));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageTag: 'vi-VN', regionCode: 'VN' }],
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const HANOI: City = { name: 'Hanoi', country: 'VN', lat: 21.0245, lon: 105.8412, population: 7_785_000 };
const HAI_PHONG: City = { name: 'Haiphong', country: 'VN', lat: 20.8648, lon: 106.6835, population: 1_969_000 };
const HO_CHI_MINH: City = { name: 'Ho Chi Minh City', country: 'VN', lat: 10.8231, lon: 106.6297, population: 8_993_000 };

const onLocationAdded = jest.fn();

function renderScreen(autoFocusSearch?: boolean) {
  return render(
    <ThemeProvider mode="dark">
      <AddLocationScreen
        onBack={jest.fn()}
        onLocationAdded={onLocationAdded}
        deviceCountry="VN"
        autoFocusSearch={autoFocusSearch}
      />
    </ThemeProvider>,
  );
}

async function typeSearch(text: string) {
  await fireEvent.changeText(screen.getByLabelText('Tìm thành phố'), text);
}

beforeEach(async () => {
  jest.clearAllMocks();
  mockSearchParams = {};
  useLocationsStore.setState({ saved: [], selectedId: null, lastGps: null, gpsDenied: false });
  jest.mocked(getCountries).mockResolvedValue(['JP', 'VN', 'DE']);
  jest.mocked(getCities).mockResolvedValue([]);
  jest.mocked(searchCities).mockResolvedValue([]);
  await i18n.changeLanguage('vi');
});

afterEach(() => {
  jest.useRealTimers();
});

describe('countryName (R-22: 9 languages)', () => {
  it('translates VN into en, vi and ja', () => {
    expect(countryName('VN', 'en')).toBe('Vietnam');
    expect(countryName('VN', 'vi')).toBe('Việt Nam');
    expect(countryName('VN', 'ja')).toBe('ベトナム');
  });

  it.each(SUPPORTED_LANGS.filter((lang) => lang !== 'en'))('has a translated name in %s', (lang) => {
    const name = countryName('DE', lang);
    expect(name).not.toBe('DE');
    expect(name).not.toBe('Germany');
  });

  it('only registers the app languages (registration is not hidden by the package node entry)', () => {
    // Same library instance countryNames.ts registered into: 'fr' is not an app language.
    expect(countries.getName('DE', 'fr')).toBeUndefined();
    expect(countries.getName('DE', 'vi')).toBe('Đức');
  });

  it('sorts by the app language and puts the device country first', () => {
    expect(sortCountryCodes(['JP', 'VN', 'DE'], 'en', null)).toEqual(['DE', 'JP', 'VN']);
    expect(sortCountryCodes(['JP', 'VN', 'DE'], 'en', 'vn')).toEqual(['VN', 'DE', 'JP']);
  });
});

describe('AddLocationScreen search', () => {
  it('does not focus the search box by default (opened from Home, Onboarding, the FAB)', async () => {
    await renderScreen();
    expect(screen.getByLabelText('Tìm thành phố').props.autoFocus).toBe(false);
  });

  it('focuses the search box when opened from the S4 search field', async () => {
    await renderScreen(true);
    expect(screen.getByLabelText('Tìm thành phố').props.autoFocus).toBe(true);
  });

  it('searches after the 300 ms debounce and adds + selects the picked city', async () => {
    jest.useFakeTimers();
    jest.mocked(searchCities).mockResolvedValue([HAI_PHONG, HANOI]);
    await renderScreen();

    await typeSearch('ha');
    await act(async () => jest.advanceTimersByTime(299));
    expect(searchCities).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(searchCities).toHaveBeenCalledWith('ha');

    // Search rows show the translated country as subtitle.
    expect(screen.getAllByText('Việt Nam')).toHaveLength(2);
    await fireEvent.press(screen.getByLabelText('Thêm Hanoi'));

    const { saved, selectedId } = useLocationsStore.getState();
    expect(saved).toEqual([expect.objectContaining({ name: 'Hanoi', country: 'VN', id: '21.02,105.84' })]);
    expect(selectedId).toBe('21.02,105.84');
    expect(onLocationAdded).toHaveBeenCalledTimes(1);
  });

  it('selects an already saved city without adding it twice', async () => {
    useLocationsStore.getState().addLocation(HANOI);
    jest.mocked(searchCities).mockResolvedValue([HANOI]);
    jest.useFakeTimers();
    await renderScreen();

    await typeSearch('han');
    await act(async () => jest.advanceTimersByTime(300));
    await fireEvent.press(screen.getByLabelText('Thêm Hanoi'));

    expect(useLocationsStore.getState().saved).toHaveLength(1);
    expect(useLocationsStore.getState().selectedId).toBe('21.02,105.84');
    expect(onLocationAdded).toHaveBeenCalledTimes(1);
  });

  it('drops a late response for an older query', async () => {
    let resolveHa: (cities: City[]) => void = () => undefined;
    jest.mocked(searchCities)
      .mockImplementationOnce(() => new Promise((resolve) => (resolveHa = resolve)))
      .mockResolvedValueOnce([HANOI]);
    jest.useFakeTimers();
    await renderScreen();

    await typeSearch('ha');
    await act(async () => jest.advanceTimersByTime(300));
    await typeSearch('han');
    await act(async () => jest.advanceTimersByTime(300));
    expect(screen.getByLabelText('Thêm Hanoi')).toBeOnTheScreen();

    await act(async () => resolveHa([HAI_PHONG]));
    expect(screen.queryByLabelText('Thêm Haiphong')).toBeNull();
    expect(screen.getByLabelText('Thêm Hanoi')).toBeOnTheScreen();
  });

  it('shows the empty state when nothing matches', async () => {
    jest.useFakeTimers();
    await renderScreen();

    await typeSearch('zzz');
    await act(async () => jest.advanceTimersByTime(300));

    expect(screen.getByText('Không tìm thấy “zzz”. Thử tên khác hoặc chọn theo quốc gia.')).toBeOnTheScreen();
  });
});

describe('AddLocationScreen Country → City', () => {
  it('lists translated countries (device country first) and opens cities sorted by population', async () => {
    jest.mocked(getCities).mockResolvedValue([HAI_PHONG, HO_CHI_MINH, HANOI]);
    await renderScreen();

    const countryRows = await screen.findAllByRole('button', { name: /^(Việt Nam|Nhật Bản|Đức)$/ });
    expect(countryRows.map((row) => row.props.accessibilityLabel)).toEqual(['Việt Nam', 'Đức', 'Nhật Bản']);

    await fireEvent.press(screen.getByLabelText('Việt Nam'));
    expect(getCities).toHaveBeenCalledWith('VN');
    expect(await screen.findByText('Ho Chi Minh City')).toBeOnTheScreen();
    const addButtons = screen.getAllByRole('button', { name: /^Thêm / });
    expect(addButtons.map((button) => button.props.accessibilityLabel)).toEqual([
      'Thêm Ho Chi Minh City',
      'Thêm Hanoi',
      'Thêm Haiphong',
    ]);
  });

  it('exposes each city row as one "Add {name}" button (the "+" is not a separate focus stop)', async () => {
    jest.mocked(getCities).mockResolvedValue([HANOI]);
    await renderScreen();
    await fireEvent.press(await screen.findByLabelText('Việt Nam'));

    const rows = await screen.findAllByRole('button', { name: 'Thêm Hanoi' });
    expect(rows).toHaveLength(1);
    expect(within(rows[0]).getByText('Hanoi')).toBeOnTheScreen();

    await fireEvent.press(rows[0]);
    expect(useLocationsStore.getState().selectedId).toBe('21.02,105.84');
    expect(onLocationAdded).toHaveBeenCalledTimes(1);
  });

  it('shows an empty message for a country without cities', async () => {
    await renderScreen();
    await fireEvent.press(await screen.findByLabelText('Việt Nam'));

    expect(await screen.findByText('Chưa có thành phố nào cho quốc gia này.')).toBeOnTheScreen();
  });

  it('returns to the country list on Android back from the city list', async () => {
    const addBackListener = jest.spyOn(BackHandler, 'addEventListener');
    await renderScreen();
    await fireEvent.press(await screen.findByLabelText('Việt Nam'));
    expect(screen.queryByText('QUỐC GIA')).toBeNull();

    const [eventName, onHardwareBack] = addBackListener.mock.calls[addBackListener.mock.calls.length - 1];
    expect(eventName).toBe('hardwareBackPress');
    // The screen's handler ignores the event argument, so it is called without one.
    const pressBack = onHardwareBack as () => boolean | null | undefined;
    let handled: boolean | null | undefined;
    await act(async () => {
      handled = pressBack();
    });
    expect(handled).toBe(true);
    expect(screen.getByText('QUỐC GIA')).toBeOnTheScreen();
    addBackListener.mockRestore();
    expect(onLocationAdded).not.toHaveBeenCalled();
  });

  it('shows an error state with Retry on a network error and reloads', async () => {
    jest.mocked(getCountries).mockRejectedValueOnce(new ApiError({ kind: 'offline' }));
    await renderScreen();

    expect(await screen.findByText('Không tải được danh sách.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByLabelText('Việt Nam')).toBeOnTheScreen();
    expect(getCountries).toHaveBeenCalledTimes(2);
  });
});

describe('add-location route', () => {
  it('focuses the search box only for the focus=1 param set by the S4 search field', async () => {
    mockSearchParams = { focus: '1' };
    const { unmount } = await render(
      <ThemeProvider mode="dark">
        <AddLocationRoute />
      </ThemeProvider>,
    );
    expect(screen.getByLabelText('Tìm thành phố').props.autoFocus).toBe(true);
    await unmount();

    mockSearchParams = {};
    await render(
      <ThemeProvider mode="dark">
        <AddLocationRoute />
      </ThemeProvider>,
    );
    expect(screen.getByLabelText('Tìm thành phố').props.autoFocus).toBe(false);
  });

  it('goes back to the opener (e.g. Onboarding) after adding a city', async () => {
    jest.mocked(getCities).mockResolvedValue([HANOI]);
    await render(
      <ThemeProvider mode="dark">
        <AddLocationRoute />
      </ThemeProvider>,
    );

    await fireEvent.press(await screen.findByLabelText('Việt Nam'));
    await fireEvent.press(await screen.findByLabelText('Thêm Hanoi'));

    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('goes Home when S5 was the first screen (nothing to go back to)', async () => {
    mockRouter.canGoBack.mockReturnValueOnce(false);
    jest.mocked(getCities).mockResolvedValue([HANOI]);
    await render(
      <ThemeProvider mode="dark">
        <AddLocationRoute />
      </ThemeProvider>,
    );

    await fireEvent.press(await screen.findByLabelText('Việt Nam'));
    await fireEvent.press(await screen.findByLabelText('Thêm Hanoi'));

    expect(mockRouter.replace).toHaveBeenCalledWith('/');
    expect(mockRouter.back).not.toHaveBeenCalled();
  });
});
