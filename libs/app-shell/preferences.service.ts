import {
  PREVIEW_LINK_LOCALES,
  PREVIEW_LINK_THEMES,
  type PreviewLinkLocale,
  type PreviewLinkTheme,
} from '../capabilities/preview-link-preferences.constant.ts';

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

export function requestedAppTheme(params: URLSearchParams): PreviewLinkTheme | undefined {
  const [theme, duplicate] = params.getAll('theme');
  return duplicate === undefined && isAppTheme(theme) ? theme : undefined;
}

export function saveAppTheme(theme: PreviewLinkTheme, storage?: PreferenceStorage): void {
  storePreference(THEME_KEY, theme, storage);
}

export function readAppLocale(fallback: PreviewLinkLocale, storage?: PreferenceStorage): PreviewLinkLocale {
  const stored = storedPreference(LOCALE_KEY, storage);
  return PREVIEW_LINK_LOCALES.find((locale) => locale === stored) ?? fallback;
}

export function requestedAppLocale(params: URLSearchParams): PreviewLinkLocale | undefined {
  const requested = params.getAll('locale');
  if (requested.length !== 1) return undefined;
  return PREVIEW_LINK_LOCALES.find((locale) => locale === requested[0]);
}

export function saveAppLocale(locale: PreviewLinkLocale, storage?: PreferenceStorage): void {
  storePreference(LOCALE_KEY, locale, storage);
}

const activeThemeTransitions = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

export function applyAppTheme(root: HTMLElement, theme: PreviewLinkTheme, animate = false): void {
  clearTimeout(activeThemeTransitions.get(root));
  activeThemeTransitions.delete(root);
  if (animate) root.setAttribute('data-theme-transition', '1');
  else root.removeAttribute('data-theme-transition');
  root.dataset.theme = theme;
  if (!animate) return;
  const duration = root.ownerDocument.defaultView?.getComputedStyle(root).getPropertyValue('--speed-theme').trim() ?? '';
  const milliseconds = duration.endsWith('ms') ? Number.parseFloat(duration) : Number.parseFloat(duration) * 1000;
  activeThemeTransitions.set(root, setTimeout(() => {
    root.removeAttribute('data-theme-transition');
    activeThemeTransitions.delete(root);
  }, Number.isFinite(milliseconds) ? milliseconds + 40 : 460));
}

export const PREFERENCE_TRANSLATIONS = {
  brandBanner: { en: 'View YamPdf banner', es: 'Ver el banner de YamPdf', fr: 'Afficher la bannière YamPdf', pt: 'Ver a faixa do YamPdf' },
  language: { en: 'Language', es: 'Idioma', fr: 'Langue', pt: 'Idioma' },
  theme: { en: 'Theme', es: 'Tema', fr: 'Thème', pt: 'Tema' },
  themeBrand: { en: 'Brand', es: 'Marca', fr: 'Marque', pt: 'Marca' },
  themeLight: { en: 'Light', es: 'Claro', fr: 'Clair', pt: 'Claro' },
  themeDark: { en: 'Dark', es: 'Oscuro', fr: 'Sombre', pt: 'Escuro' },
  themeForest: { en: 'Forest', es: 'Bosque', fr: 'Forêt', pt: 'Floresta' },
  themePaper: { en: 'Paper', es: 'Papel', fr: 'Papier', pt: 'Papel' },
  themeIris: { en: 'Iris', es: 'Iris', fr: 'Iris', pt: 'Íris' },
} as const;
