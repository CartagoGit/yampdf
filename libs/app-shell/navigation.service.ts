import type { PreviewLinkLocale } from '../capabilities/preview-link.model.ts';

export const DOCS_PAGES = {
  home: '',
  previewGuide: 'preview/guide',
  distribution: 'distribution',
  preview: 'preview',
  playground: 'playground',
  downloads: 'downloads',
  benchmarks: 'benchmarks',
} as const;

export const DOCS_NAVIGATION = [DOCS_PAGES.distribution, DOCS_PAGES.playground, DOCS_PAGES.preview, DOCS_PAGES.downloads, DOCS_PAGES.benchmarks] as const;
const LOCAL_PREVIEW_HOME = 'http://127.0.0.1:4780/';
type DocsNavigationPage = (typeof DOCS_NAVIGATION)[number];

export interface AppNavigationItem {
  href: string;
  label: string;
  current?: 'page' | 'location';
}

export function docsBasePath(value: string): string {
  const path = value.replace(/^\/+|\/+$/gu, '');
  return path ? `/${path}/` : '/';
}

export function docsRoutePath(locale: PreviewLinkLocale, page: string): string {
  return [locale === 'en' ? '' : locale, page].filter(Boolean).join('/');
}

export function docsHref(base: string, locale: PreviewLinkLocale, page = ''): string {
  const path = docsRoutePath(locale, page);
  return `${docsBasePath(base)}${path ? `${path}/` : ''}`;
}

export function docsLocaleSwitch(base: string, locale: PreviewLinkLocale, routePath: string, target: PreviewLinkLocale): string {
  const prefix = docsRoutePath(locale, '');
  const page = prefix && (routePath === prefix || routePath.startsWith(prefix + '/'))
    ? routePath.slice(prefix.length + 1) : routePath;
  return docsHref(base, target, page);
}

export function docsNavigation(
  base: string,
  locale: PreviewLinkLocale,
  routePath: string,
  labels: Record<DocsNavigationPage, string>,
): AppNavigationItem[] {
  return DOCS_NAVIGATION.map((page) => {
    const path = docsRoutePath(locale, page);
    const current = routePath === path ? 'page' : routePath.startsWith(`${path}/`) ? 'location' : undefined;
    return { href: docsHref(base, locale, page), label: labels[page], current };
  });
}

/** A catalog-generated query can change the selection, never the loopback destination. */
export function localPreviewHref(query: string | URLSearchParams): string {
  const url = new URL(LOCAL_PREVIEW_HOME);
  url.search = new URLSearchParams(query).toString();
  return url.href;
}
