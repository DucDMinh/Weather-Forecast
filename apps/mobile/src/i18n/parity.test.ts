import { SUPPORTED_LANGS } from '@/settings/schema';

import i18n, { LOCALE_BUNDLES } from './index';
import { LANGUAGE_NAMES, NAMESPACES, type TranslationTree } from './languages';

jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageTag: 'en-US' }],
}));

function placeholdersByKey(tree: TranslationTree, prefix = ''): [string, string[]][] {
  return Object.entries(tree).flatMap(([key, value]): [string, string[]][] => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      return [[path, (value.match(/\{\{[^{}]+\}\}/g) ?? []).sort()]];
    }
    return placeholdersByKey(value, path);
  });
}

function flattenStrings(tree: TranslationTree): string[] {
  return Object.values(tree).flatMap((value) =>
    typeof value === 'string' ? [value] : flattenStrings(value),
  );
}

const completeLangs = SUPPORTED_LANGS.filter((lang) => LOCALE_BUNDLES[lang].complete);

describe('i18n parity (R-32)', () => {
  it('ships en, vi, id, hi and zh as complete', () => {
    expect(completeLangs).toEqual(expect.arrayContaining(['en', 'vi', 'id', 'hi', 'zh']));
  });

  it('has every namespace in en', () => {
    expect(Object.keys(LOCALE_BUNDLES.en.resources).sort()).toEqual([...NAMESPACES].sort());
  });

  describe.each(completeLangs)('%s', (lang) => {
    it('has the same namespaces as en', () => {
      expect(Object.keys(LOCALE_BUNDLES[lang].resources).sort()).toEqual([...NAMESPACES].sort());
    });

    it.each([...NAMESPACES])('namespace %s has the same keys and placeholders as en', (namespace) => {
      const enKeys = Object.fromEntries(placeholdersByKey(LOCALE_BUNDLES.en.resources[namespace] ?? {}));
      const langKeys = Object.fromEntries(placeholdersByKey(LOCALE_BUNDLES[lang].resources[namespace] ?? {}));
      expect(langKeys).toEqual(enKeys);
    });
  });
});

describe('i18n config', () => {
  it('names all 9 languages in their own script (R-20)', () => {
    expect(LANGUAGE_NAMES).toEqual({
      en: 'English',
      vi: 'Tiếng Việt',
      id: 'Bahasa Indonesia',
      hi: 'हिन्दी',
      zh: '中文',
      ru: 'Русский',
      ja: '日本語',
      pt: 'Português',
      es: 'Español',
    });
  });

  it('falls back to en', () => {
    expect(i18n.options.fallbackLng).toEqual(['en']);
  });

  it('registers every supported language, incomplete ones as empty stubs', () => {
    expect(Object.keys(LOCALE_BUNDLES).sort()).toEqual([...SUPPORTED_LANGS].sort());
    for (const lang of SUPPORTED_LANGS) {
      if (!LOCALE_BUNDLES[lang].complete) {
        expect(LOCALE_BUNDLES[lang].resources).toEqual({});
      }
    }
  });
});

describe('R-30 offline banner copy (OQ-D8)', () => {
  it('keeps the em dash verbatim', () => {
    expect(LOCALE_BUNDLES.vi.resources.home).toMatchObject({
      offline: { banner: 'Ngoại tuyến — cập nhật lúc {{time}}' },
    });
    expect(i18n.t('home:offline.banner', { lng: 'vi', time: '10:24' })).toBe(
      'Ngoại tuyến — cập nhật lúc 10:24',
    );
    expect(i18n.t('home:offline.banner', { lng: 'en', time: '10:24' })).toBe(
      'Offline — updated 10:24',
    );
  });

  // Design-spec §0.10: no other UI copy may use an em/en dash. The R-30 server-error banner keeps
  // the dash too: decision #16 fixed its copy as a sibling of the offline banner.
  it.each(completeLangs)('%s: only the two R-30 banners contain a long dash', (lang) => {
    const dashed = Object.values(LOCALE_BUNDLES[lang].resources)
      .flatMap((tree) => flattenStrings(tree ?? {}))
      .filter((text) => /[—–]/.test(text));
    const banners = [i18n.t('home:offline.banner', { lng: lang }), i18n.t('home:updateFailed.banner', { lng: lang })];
    expect(dashed).toEqual(banners);
    expect(banners).toEqual([expect.stringContaining('—'), expect.stringContaining('—')]);
  });
});
