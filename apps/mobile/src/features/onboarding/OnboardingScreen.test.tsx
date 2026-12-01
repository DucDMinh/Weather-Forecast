import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { getLocales, type Locale } from 'expo-localization';
import type { ComponentProps } from 'react';
import { BackHandler, StyleSheet } from 'react-native';

import i18n from '@/i18n';
import { refreshGpsLocation, type GpsRefreshResult } from '@/locations/gps';
import { useLocationsStore } from '@/locations/store';
import { useAppLanguage } from '@/navigation/appLifecycle';
import { SETTINGS_STORAGE_KEY, useSettingsStore } from '@/settings/store';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { themes } from '@/theme/tokens';

import OnboardingRoute from '../../../app/onboarding';
import { OnboardingScreen } from './OnboardingScreen';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
// Default device locale is an unsupported tag, so the UI stays en and resolves to en. A supported
// pt-BR case is set per test (see "step 1") to check that Auto shows the resolver's pick in pt copy.
jest.mock('expo-localization', () => ({
  getLocales: jest.fn(() => [{ languageTag: 'fr-FR', regionCode: 'FR' }]),
}));
jest.mock('@/locations/gps', () => ({ refreshGpsLocation: jest.fn() }));
// Keeps the factory's default locale as the single source; the factory itself must stay inline
// (hoisting: a top-level const would be in its TDZ when i18n reads the locale during import).
const defaultGetLocales = jest.mocked(getLocales).getMockImplementation();
const mockRouter = { push: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => mockRouter, useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

const mockedRefreshGps = jest.mocked(refreshGpsLocation);
const HANOI = { name: 'Hà Nội', country: 'VN', lat: 21.03, lon: 105.85 };

// Mirrors the app root: useAppLanguage is the one place that applies the language setting (decision #26).
function OnboardingWithRoot(props: ComponentProps<typeof OnboardingScreen>) {
  useAppLanguage();
  return (
    <ThemeProvider mode="dark">
      <OnboardingScreen {...props} />
    </ThemeProvider>
  );
}

async function renderOnboarding(deviceRegion: string | null = 'VN') {
  const onChooseCity = jest.fn();
  const onFinish = jest.fn();
  await render(<OnboardingWithRoot onChooseCity={onChooseCity} onFinish={onFinish} deviceRegion={deviceRegion} />);
  return { onChooseCity, onFinish };
}

const noop = () => undefined;

function onboardingElement(isFocused: boolean) {
  return <OnboardingWithRoot onChooseCity={noop} onFinish={noop} deviceRegion="VN" isFocused={isFocused} />;
}

async function renderOnboardingWithFocus(isFocused: boolean) {
  return render(onboardingElement(isFocused));
}

function gpsResult(result: GpsRefreshResult) {
  mockedRefreshGps.mockResolvedValue(result);
}

async function goToLocationStep() {
  await fireEvent.press(screen.getByTestId('onboarding-continue'));
}

async function goToUnitsStep() {
  gpsResult({ status: 'ok', fix: { lat: 10.8, lon: 106.7, name: 'Ho Chi Minh City', country: 'VN' } });
  await goToLocationStep();
  await fireEvent.press(screen.getByTestId('onboarding-allow-location'));
}

// Records the live hardwareBackPress listeners so a test can press Android Back like the OS does
// (latest listener first; none handling it = default behaviour, i.e. leave the app).
type BackPressHandler = Parameters<typeof BackHandler.addEventListener>[1];
const backListeners: BackPressHandler[] = [];
jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
  backListeners.push(handler);
  return { remove: () => backListeners.splice(backListeners.indexOf(handler), 1) };
});

async function pressAndroidBack(): Promise<boolean> {
  let handled = false;
  await act(async () => {
    // The screen's handler ignores the event argument, so it is called without one (as in AddLocationScreen.test).
    handled = [...backListeners].reverse().some((handler) => (handler as () => boolean | null | undefined)() === true);
  });
  return handled;
}

function isChecked(testID: string): boolean | undefined {
  return screen.getByTestId(testID).props.accessibilityState?.checked;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  useSettingsStore.setState(useSettingsStore.getInitialState(), true);
  useLocationsStore.setState(useLocationsStore.getInitialState(), true);
  mockedRefreshGps.mockReset();
  jest.mocked(getLocales).mockImplementation(defaultGetLocales);
  mockRouter.push.mockClear();
  mockRouter.replace.mockClear();
  await i18n.changeLanguage('en');
});

afterAll(async () => {
  await i18n.changeLanguage('en');
});

describe('step 1: language (R-20, R-23)', () => {
  it('lists "Auto (<resolved language>)" first and pre-selects it', async () => {
    await renderOnboarding();
    const auto = screen.getByTestId('onboarding-language-auto');
    expect(auto).toHaveTextContent('Auto (English)');
    expect(isChecked('onboarding-language-auto')).toBe(true);
    expect(screen.getAllByRole('radio')[0]).toBe(auto);
    expect(screen.getAllByRole('radio')).toHaveLength(10);
    expect(screen.getByText('Tiếng Việt')).toBeTruthy();
    expect(screen.getByText('हिन्दी')).toBeTruthy();
  });

  it('names Auto in the UI language when the device is pt-BR (resolver pick Português)', async () => {
    jest.mocked(getLocales).mockReturnValue([{ languageTag: 'pt-BR' } as Locale]);
    await renderOnboarding();
    const auto = screen.getByTestId('onboarding-language-auto');
    expect(auto).toHaveTextContent('Automático (Português)');
    expect(isChecked('onboarding-language-auto')).toBe(true);
  });

  it('shows the resolved device language in the Auto option when the UI uses a fixed language', async () => {
    jest.mocked(getLocales).mockReturnValue([{ languageTag: 'pt-BR', regionCode: 'BR' } as Locale]);
    useSettingsStore.setState({ language: 'en' });
    await renderOnboarding();

    expect(screen.getByTestId('onboarding-language-auto')).toHaveTextContent('Auto (Português)');
    expect(screen.getByText('Choose a language')).toBeTruthy();
  });

  it('saves a fixed language code and switches the screen to it in place', async () => {
    await renderOnboarding();
    await fireEvent.press(screen.getByTestId('onboarding-language-vi'));

    expect(useSettingsStore.getState().language).toBe('vi');
    expect(isChecked('onboarding-language-vi')).toBe(true);
    expect(isChecked('onboarding-language-auto')).toBe(false);
    expect(screen.getByText('Chọn ngôn ngữ')).toBeTruthy();
    expect(screen.getByText('Bước 1 trên 3')).toBeTruthy();
  });

  it('leaves at least 1.35× line height for Hindi text on the language screen', async () => {
    await renderOnboarding();
    await fireEvent.press(screen.getByTestId('onboarding-language-hi'));

    for (const label of [
      '3 में से चरण 1',
      'भाषा चुनें',
      'इसे बाद में कभी भी सेटिंग्स में बदल सकते हैं।',
      'अपने आप (English)',
      'हिन्दी',
      'आगे बढ़ें',
    ]) {
      const { fontSize, lineHeight } = StyleSheet.flatten(screen.getByText(label).props.style);
      expect(lineHeight / fontSize).toBeGreaterThanOrEqual(1.35);
    }
  });

  it('keeps `auto` when the user continues without choosing', async () => {
    await renderOnboarding();
    await goToLocationStep();
    expect(useSettingsStore.getState().language).toBe('auto');
    expect(screen.getByText('Your forecast starts where you are.')).toBeTruthy();
  });
});

describe('step 2: location permission (R-22)', () => {
  it('asks for the foreground permission and moves to units once GPS has a fix', async () => {
    const { onChooseCity } = await renderOnboarding();
    await goToUnitsStep();

    expect(mockedRefreshGps).toHaveBeenCalledWith({ askPermission: true });
    expect(onChooseCity).not.toHaveBeenCalled();
    expect(screen.getByText('How do you read the weather?')).toBeTruthy();
  });

  it('opens city selection when the permission is refused, then continues once a city is added', async () => {
    gpsResult({ status: 'denied', canAskAgain: true });
    const { onChooseCity } = await renderOnboarding();
    await goToLocationStep();
    await fireEvent.press(screen.getByTestId('onboarding-allow-location'));

    expect(onChooseCity).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('How do you read the weather?')).toBeNull();

    await act(async () => {
      useLocationsStore.getState().addLocation(HANOI);
    });
    expect(screen.getByText('How do you read the weather?')).toBeTruthy();
  });

  it('stays on the location step when the user returns from city selection without a city', async () => {
    const { onChooseCity } = await renderOnboarding();
    await goToLocationStep();
    await fireEvent.press(screen.getByTestId('onboarding-choose-city'));

    expect(onChooseCity).toHaveBeenCalledTimes(1);
    expect(mockedRefreshGps).not.toHaveBeenCalled();
    expect(screen.getByText('Your forecast starts where you are.')).toBeTruthy();
  });

  it.each<[string, GpsRefreshResult]>([
    ['location services are off', { status: 'services_off' }],
    ['no fix arrives (timeout / platform error)', { status: 'error' }],
  ])('falls back to city selection when %s', async (_case, result) => {
    gpsResult(result);
    const { onChooseCity } = await renderOnboarding();
    await goToLocationStep();
    await fireEvent.press(screen.getByTestId('onboarding-allow-location'));
    expect(onChooseCity).toHaveBeenCalledTimes(1);
  });
});

describe('step 3: temperature unit (R-20)', () => {
  it('pre-selects °F on a US device and saves it without a tap', async () => {
    const { onFinish } = await renderOnboarding('US');
    await goToUnitsStep();
    expect(isChecked('onboarding-temperature-F')).toBe(true);

    await fireEvent.press(screen.getByTestId('onboarding-start'));
    expect(useSettingsStore.getState().units.temperature).toBe('F');
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('pre-selects °C for any other region', async () => {
    await renderOnboarding('VN');
    await goToUnitsStep();
    expect(isChecked('onboarding-temperature-C')).toBe(true);
    expect(isChecked('onboarding-temperature-F')).toBe(false);

    await fireEvent.press(screen.getByTestId('onboarding-start'));
    expect(useSettingsStore.getState().units.temperature).toBe('C');
  });

  it('saves the unit the user switches to', async () => {
    await renderOnboarding('US');
    await goToUnitsStep();
    await fireEvent.press(screen.getByTestId('onboarding-temperature-C'));
    await fireEvent.press(screen.getByTestId('onboarding-start'));
    expect(useSettingsStore.getState().units.temperature).toBe('C');
  });
});

describe('finishing onboarding (R-20 AC)', () => {
  it('marks onboarding done and persists it, so the next launch skips onboarding', async () => {
    const { onFinish } = await renderOnboarding();
    await goToUnitsStep();
    expect(useSettingsStore.getState().onboardingDone).toBe(false);

    await fireEvent.press(screen.getByTestId('onboarding-start'));

    expect(useSettingsStore.getState().onboardingDone).toBe(true);
    expect(onFinish).toHaveBeenCalledTimes(1);
    const stored = JSON.parse((await AsyncStorage.getItem(SETTINGS_STORAGE_KEY)) ?? '{}');
    expect(stored.state.onboardingDone).toBe(true);
  });

  it('shows the three progress bars with the current step lit', async () => {
    await renderOnboarding();
    expect(screen.getByText('Step 1 of 3')).toBeTruthy();
    await goToLocationStep();
    expect(screen.getByText('Step 2 of 3')).toBeTruthy();
    const barColor = (n: number) => StyleSheet.flatten(screen.getByTestId(`onboarding-progress-bar-${n}`, { includeHiddenElements: true }).props.style).backgroundColor;
    expect(barColor(1)).toBe(themes.dark.colors.accent.sky);
    expect(barColor(2)).toBe(themes.dark.colors.accent.sky);
    expect(barColor(3)).toBe(themes.dark.colors.bg.raised);
  });
});

describe('route /onboarding (app/onboarding.tsx)', () => {
  it('opens /add-location when the permission is refused and goes Home with replace when done', async () => {
    gpsResult({ status: 'denied', canAskAgain: false });
    await render(
      <ThemeProvider mode="dark">
        <OnboardingRoute />
      </ThemeProvider>,
    );
    await goToLocationStep();
    await fireEvent.press(screen.getByTestId('onboarding-allow-location'));
    expect(mockRouter.push).toHaveBeenCalledWith('/add-location');

    await act(async () => {
      useLocationsStore.getState().addLocation(HANOI);
    });
    // The route reads the region from expo-localization (mocked FR here) → °C pre-selected.
    expect(isChecked('onboarding-temperature-C')).toBe(true);
    await fireEvent.press(screen.getByTestId('onboarding-start'));

    expect(useSettingsStore.getState().onboardingDone).toBe(true);
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
  });
});

describe('Android Back (decision: step back instead of leaving the app)', () => {
  it('goes from units back to location, then to language, and lets step 1 use the default behaviour', async () => {
    await renderOnboarding();
    await goToUnitsStep();

    expect(await pressAndroidBack()).toBe(true);
    expect(screen.getByText('Your forecast starts where you are.')).toBeTruthy();
    expect(await pressAndroidBack()).toBe(true);
    expect(screen.getByText('Choose a language')).toBeTruthy();
    expect(await pressAndroidBack()).toBe(false);
    expect(screen.getByText('Choose a language')).toBeTruthy();
  });

  it('returns to the location step from a units step reached via an added city', async () => {
    gpsResult({ status: 'denied', canAskAgain: true });
    await renderOnboarding();
    await goToLocationStep();
    await fireEvent.press(screen.getByTestId('onboarding-allow-location'));
    await act(async () => {
      useLocationsStore.getState().addLocation(HANOI);
    });
    expect(screen.getByText('How do you read the weather?')).toBeTruthy();

    expect(await pressAndroidBack()).toBe(true);
    expect(screen.getByText('Your forecast starts where you are.')).toBeTruthy();
  });

  it('leaves Back to the screen on top (S5) while onboarding is not focused', async () => {
    const { rerender } = await renderOnboardingWithFocus(true);
    await goToLocationStep();
    await rerender(onboardingElement(false));
    expect(await pressAndroidBack()).toBe(false);
    expect(screen.getByText('Your forecast starts where you are.')).toBeTruthy();
  });
});

describe('returning from /add-location (S5 leaves with router.back(), so onboarding stays mounted)', () => {
  it('keeps the current step on refocus and moves on to units once a city exists, never back to step 1', async () => {
    const { rerender } = await renderOnboardingWithFocus(true);
    await goToLocationStep();
    await fireEvent.press(screen.getByTestId('onboarding-choose-city'));

    // S5 on top: onboarding loses focus, the user adds a city, S5 goes back → focus returns.
    await rerender(onboardingElement(false));
    await act(async () => {
      useLocationsStore.getState().addLocation(HANOI);
    });
    await rerender(onboardingElement(true));

    expect(screen.queryByText('Choose a language')).toBeNull();
    expect(screen.getByText('How do you read the weather?')).toBeTruthy();
    expect(screen.getByText('Step 3 of 3')).toBeTruthy();
  });
});
