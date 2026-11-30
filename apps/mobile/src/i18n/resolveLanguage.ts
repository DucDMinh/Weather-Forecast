import { SUPPORTED_LANGS, type LanguageSetting, type SupportedLang } from '@/settings/schema';

function isSupportedLang(code: string): code is SupportedLang {
  return (SUPPORTED_LANGS as readonly string[]).includes(code);
}

// R-23 resolver. Pure (no expo import) so it is unit-testable; the device tag is
// passed in by the caller. Only the language subtag matters: pt-BR → pt,
// zh-TW / zh-Hans-CN → zh, es-MX → es. Anything outside the 9 languages → en.
export function resolveLanguage(
  setting: LanguageSetting,
  deviceLocaleTag: string | null | undefined,
): SupportedLang {
  if (setting !== 'auto') return setting;
  const languageSubtag = (deviceLocaleTag ?? '').split(/[-_]/)[0].toLowerCase();
  return isSupportedLang(languageSubtag) ? languageSubtag : 'en';
}
