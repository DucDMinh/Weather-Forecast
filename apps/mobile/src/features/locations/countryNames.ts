// Country names translated into the app language (R-22: all 9 languages). The geo API
// only returns ISO 3166-1 alpha-2 codes; the names come from i18n-iso-countries.
//
// Imported via its `index` entry on purpose: the package `main` (entry-node) registers
// all ~80 locales from disk, which would hide a missing registration here in Jest and
// pull every locale into the bundle. Only the app's 9 languages are registered.
import countries from 'i18n-iso-countries/index';
import en from 'i18n-iso-countries/langs/en.json';
import es from 'i18n-iso-countries/langs/es.json';
import hi from 'i18n-iso-countries/langs/hi.json';
import id from 'i18n-iso-countries/langs/id.json';
import ja from 'i18n-iso-countries/langs/ja.json';
import pt from 'i18n-iso-countries/langs/pt.json';
import ru from 'i18n-iso-countries/langs/ru.json';
import vi from 'i18n-iso-countries/langs/vi.json';
import zh from 'i18n-iso-countries/langs/zh.json';

import type { SupportedLang } from '@/settings/schema';

for (const locale of [en, vi, id, hi, zh, ru, ja, pt, es]) {
  countries.registerLocale(locale);
}

// Falls back to English, then to the bare code, so a list row is never blank.
export function countryName(code: string, lang: SupportedLang): string {
  return countries.getName(code, lang) ?? countries.getName(code, 'en') ?? code;
}

// Alphabetical in the app language; the device's own country (if listed) goes first (design-spec S5).
export function sortCountryCodes(codes: string[], lang: SupportedLang, firstCode?: string | null): string[] {
  const collator = new Intl.Collator(lang);
  const sorted = [...codes].sort((a, b) => collator.compare(countryName(a, lang), countryName(b, lang)));
  const firstIndex = firstCode ? sorted.indexOf(firstCode.toUpperCase()) : -1;
  if (firstIndex > 0) {
    sorted.unshift(...sorted.splice(firstIndex, 1));
  }
  return sorted;
}
