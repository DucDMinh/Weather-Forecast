// Option lists shown by the Settings screen (S6/S6a). Values come from the settings schema so the
// sheets can never offer a value the store does not accept; this file only adds display labels.
import type { TFunction } from 'i18next';

import { LANGUAGE_NAMES } from '@/i18n/languages';
import {
  AUTO_REFRESH_OPTIONS,
  SUPPORTED_LANGS,
  THEME_MODES,
  UNIT_OPTIONS,
  type AutoRefresh,
  type LanguageSetting,
  type ThemeMode,
  type UnitSettings,
} from '@/settings/schema';
import type { SegmentOption } from '@/ui/SegmentedControl';
import type { SheetOption } from '@/ui/OptionSheet';

export type UnitKey = keyof UnitSettings;

// Display order of the "ĐƠN VỊ" card (design-spec S6).
export const UNIT_ROW_KEYS: readonly UnitKey[] = [
  'temperature',
  'timeFormat',
  'dateFormat',
  'precipitation',
  'windSpeed',
  'pressure',
  'visibility',
];

// Re-typed per key so a generic `K` indexes to `readonly UnitSettings[K][]` and the picked value
// reaches `setUnit(key, value)` without a cast.
const UNIT_CHOICES: { [K in UnitKey]: readonly UnitSettings[K][] } = UNIT_OPTIONS;

// Date patterns read the same in every language, so they have no translation keys.
export function unitValueLabel<K extends UnitKey>(key: K, value: UnitSettings[K], t: TFunction): string {
  if (key === 'dateFormat') return value;
  // Widened to string: i18next's key typing cannot resolve a template over a generic K.
  const translationKey: string = `units:${key}.${value}`;
  return t(translationKey);
}

export function unitOptions<K extends UnitKey>(key: K, t: TFunction): SheetOption<UnitSettings[K]>[] {
  return UNIT_CHOICES[key].map((value) => ({ value, label: unitValueLabel(key, value, t) }));
}

export function autoRefreshOptions(t: TFunction): SheetOption<AutoRefresh>[] {
  return AUTO_REFRESH_OPTIONS.map((value) => ({ value, label: t(`settings:autoRefresh.option.${value}`) }));
}

// "Auto" first, then the 9 languages written in their own script (R-20).
export function languageOptions(t: TFunction): SheetOption<LanguageSetting>[] {
  return [
    { value: 'auto', label: t('settings:language.auto') },
    ...SUPPORTED_LANGS.map((lang) => ({ value: lang, label: LANGUAGE_NAMES[lang] })),
  ];
}

export function languageValueLabel(language: LanguageSetting, t: TFunction): string {
  return language === 'auto' ? t('settings:language.auto') : LANGUAGE_NAMES[language];
}

export function themeOptions(t: TFunction): SegmentOption<ThemeMode>[] {
  return THEME_MODES.map((value) => ({ value, label: t(`settings:theme.${value}`) }));
}
