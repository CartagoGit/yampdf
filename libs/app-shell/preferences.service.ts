import {
  PREVIEW_LINK_LOCALES,
  PREVIEW_LINK_THEMES,
  type PreviewLinkLocale,
  type PreviewLinkTheme,
} from '../capabilities/preview-link.model.ts';

type PreferenceStorage = Pick<Storage, 'getItem' | 'setItem'>;
const THEME_KEY = 'yampdf-theme';
const LOCALE_KEY = 'yampdf-lang';

export function isAppTheme(value: string | null | undefined): value is PreviewLinkTheme {
  return PREVIEW_LINK_THEMES.some((theme) => theme === value);
}

function storedPreference(key: string, storage?: PreferenceStorage): string | null {
  try {
    return (storage ?? globalThis.localStorage)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function storePreference(key: string, value: string, storage?: PreferenceStorage): void {
  try {
    (storage ?? globalThis.localStorage)?.setItem(key, value);
  } catch {
    // Theme and language remain usable when the browser blocks storage.
  }
}

export function readAppTheme(storage?: PreferenceStorage): PreviewLinkTheme {
  const stored = storedPreference(THEME_KEY, storage);
  if (isAppTheme(stored)) return stored;
  const legacy = storedPreference('yampdf-docs-theme', storage);
  return isAppTheme(legacy) ? legacy : 'brand';
}

export function saveAppTheme(theme: PreviewLinkTheme, storage?: PreferenceStorage): void {
  storePreference(THEME_KEY, theme, storage);
}

export function readAppLocale(fallback: PreviewLinkLocale, storage?: PreferenceStorage): PreviewLinkLocale {
  const stored = storedPreference(LOCALE_KEY, storage);
  return PREVIEW_LINK_LOCALES.find((locale) => locale === stored) ?? fallback;
}

export function saveAppLocale(locale: PreviewLinkLocale, storage?: PreferenceStorage): void {
  storePreference(LOCALE_KEY, locale, storage);
}
