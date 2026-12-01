import { getLocales, type Locale } from 'expo-localization';

import i18n, { apiLang, applyLanguageSetting, getDeviceLanguage } from './index';
import { resolveLanguage } from './resolveLanguage';

// Device locale is pinned so results never depend on the machine running Jest.
jest.mock('expo-localization', () => ({
  getLocales: jest.fn(() => [{ languageTag: 'pt-BR' }]),
}));

function setDeviceLocale(languageTag: string) {
  jest.mocked(getLocales).mockReturnValue([{ languageTag } as Locale]);
}

describe('resolveLanguage (auto)', () => {
  it.each([
    ['pt-BR', 'pt'],
    ['zh-TW', 'zh'],
    ['zh-CN', 'zh'],
    ['zh-Hans', 'zh'],
    ['zh-Hans-CN', 'zh'],
    ['es-MX', 'es'],
    ['vi-VN', 'vi'],
    ['pt_BR', 'pt'],
    ['EN-us', 'en'],
    ['fr-FR', 'en'],
    ['', 'en'],
  ])('device %p → %p', (deviceTag, expected) => {
    expect(resolveLanguage('auto', deviceTag)).toBe(expected);
  });

  it('falls back to en when the device locale is missing', () => {
    expect(resolveLanguage('auto', undefined)).toBe('en');
    expect(resolveLanguage('auto', null)).toBe('en');
  });

  it('keeps a fixed language regardless of the device locale', () => {
    expect(resolveLanguage('ja', 'vi-VN')).toBe('ja');
    expect(resolveLanguage('vi', 'fr-FR')).toBe('vi');
  });
});

describe('applyLanguageSetting / apiLang', () => {
  afterEach(() => setDeviceLocale('pt-BR'));

  it('starts on the device language for the default auto setting', () => {
    expect(apiLang()).toBe('pt');
    expect(getDeviceLanguage()).toBe('pt');
  });

  it('applies a new language immediately without re-init', () => {
    applyLanguageSetting('vi');
    expect(apiLang()).toBe('vi');
    expect(i18n.t('settings:title')).toBe('Cài đặt');

    applyLanguageSetting('en');
    expect(i18n.t('settings:title')).toBe('Settings');
  });

  it('sends the picked language to the API even when its copy falls back to en', () => {
    const settings = i18n.getResourceBundle('ja', 'settings');
    i18n.removeResourceBundle('ja', 'settings');
    try {
      applyLanguageSetting('ja');
      expect(apiLang()).toBe('ja');
      expect(i18n.t('settings:title')).toBe('Settings');
    } finally {
      i18n.addResourceBundle('ja', 'settings', settings);
    }
  });

  it('resolves auto from the current device locale on every apply', () => {
    setDeviceLocale('vi-VN');
    expect(applyLanguageSetting('auto')).toBe('vi');
    expect(apiLang()).toBe('vi');
    expect(i18n.t('settings:title')).toBe('Cài đặt');

    setDeviceLocale('es-MX');
    applyLanguageSetting('auto');
    expect(apiLang()).toBe('es');

    setDeviceLocale('');
    applyLanguageSetting('auto');
    expect(apiLang()).toBe('en');
  });
});
