import { getLocales } from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { DEFAULT_SETTINGS, type LanguageSetting, type SupportedLang } from '@/settings/schema';

import { NAMESPACES, type LocaleBundle } from './languages';
import { en } from './locales/en';
import { es } from './locales/es';
import { hi } from './locales/hi';
import { id } from './locales/id';
import { ja } from './locales/ja';
import { pt } from './locales/pt';
import { ru } from './locales/ru';
import { vi } from './locales/vi';
import { zh } from './locales/zh';
import { resolveLanguage } from './resolveLanguage';

export const LOCALE_BUNDLES: Record<SupportedLang, LocaleBundle> = {
  en,
  vi,
  id,
  hi,
  zh,
  ru,
  ja,
  pt,
  es,
};

// Tracked separately from i18next: for an incomplete locale (e.g. ja in the demo)
// i18next resolves strings to en, but the API must still receive the language the
// user picked so OWM descriptions come back in that language (Decision 4).
let appliedLang: SupportedLang = resolveLanguage(DEFAULT_SETTINGS.language, getDeviceLocaleTag());

export function getDeviceLocaleTag(): string | undefined {
  return getLocales()[0]?.languageTag;
}

// What `auto` currently resolves to; onboarding/settings show it as "Auto (<name>)".
export function getDeviceLanguage(): SupportedLang {
  return resolveLanguage('auto', getDeviceLocaleTag());
}

// Applies immediately (no restart): every mounted useTranslation() re-renders on
// languageChanged. Re-reads the device locale on each call, so calling it again
// when the app returns to foreground picks up a changed device language for `auto`.
export function applyLanguageSetting(setting: LanguageSetting): SupportedLang {
  appliedLang = resolveLanguage(setting, getDeviceLocaleTag());
  void i18n.changeLanguage(appliedLang);
  return appliedLang;
}

// Language code sent to the backend (`lang` query param).
export function apiLang(): SupportedLang {
  return appliedLang;
}

// Dedicated instance (not the i18next global): screens import it from '@/i18n'.
const i18n = createInstance();

void i18n.use(initReactI18next).init({
  resources: Object.fromEntries(
    Object.entries(LOCALE_BUNDLES).map(([lang, bundle]) => [lang, bundle.resources]),
  ),
  lng: appliedLang,
  fallbackLng: 'en',
  ns: [...NAMESPACES],
  defaultNS: 'common',
  // Resources are bundled, so init synchronously: strings are ready on first render.
  initAsync: false,
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});

export default i18n;
