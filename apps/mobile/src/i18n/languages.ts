import type { SupportedLang } from '@/settings/schema';

// Endonyms (R-20): each language is listed in its own script so users can find it
// regardless of the language the UI is currently in.
export const LANGUAGE_NAMES: Record<SupportedLang, string> = {
  en: 'English',
  vi: 'Tiếng Việt',
  id: 'Bahasa Indonesia',
  hi: 'हिन्दी',
  zh: '中文',
  ru: 'Русский',
  ja: '日本語',
  pt: 'Português',
  es: 'Español',
};

// One JSON file per namespace per language, so each screen task in later layers
// owns its own file and parallel tasks never edit the same translation file.
export const NAMESPACES = [
  'common',
  'units',
  'metrics',
  'home',
  'forecast',
  'astro',
  'hourly',
  'daily',
  'locations',
  'addLocation',
  'settings',
  'notifications',
  'drawer',
  'onboarding',
  'errors',
  'paywall',
] as const;
export type Namespace = (typeof NAMESPACES)[number];

// Nested key/value tree as stored in the JSON files.
export type TranslationTree = { [key: string]: string | TranslationTree };

// `complete: false` = translation not written yet (demo ships en + vi only,
// Decision 4); i18next falls back to en for every key of such a locale.
export type LocaleBundle = {
  complete: boolean;
  resources: Partial<Record<Namespace, TranslationTree>>;
};
