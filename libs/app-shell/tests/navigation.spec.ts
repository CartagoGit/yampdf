import { expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { compileCapabilityCatalog } from '../../capabilities/capability-compiler.service.ts';
import { PREVIEW_LINK_THEMES, createPreviewLinkQuery, parsePreviewLinkQuery } from '../../capabilities/preview-link.model.ts';
import { docsHref, docsLocaleSwitch, docsNavigation, localPreviewHref } from '../navigation.service.ts';
import { readAppLocale, readAppTheme, requestedAppLocale, requestedAppTheme, saveAppLocale, saveAppTheme } from '../preferences.service.ts';

test('preserves the path and active section across Docs locales on repository Pages', () => {
  expect(docsHref('/', 'en')).toBe('/');
  expect(docsHref('/yampdf/', 'es')).toBe('/yampdf/es/');
  expect(docsLocaleSwitch('/yampdf', 'en', 'downloads/npm', 'es')).toBe('/yampdf/es/downloads/npm/');
  expect(docsLocaleSwitch('/yampdf', 'es', 'es/downloads/npm', 'en')).toBe('/yampdf/downloads/npm/');
  const labels = { preview: 'Vista previa', distribution: 'Distribución', playground: 'Área de pruebas', downloads: 'Descargas', benchmarks: 'Comparativas' };
  expect(docsNavigation('/yampdf', 'es', 'es/downloads/npm', labels)).toEqual([
    { href: '/yampdf/es/distribution/', label: labels.distribution },
    { href: '/yampdf/es/playground/', label: labels.playground },
    { href: '/yampdf/es/preview/', label: labels.preview },
    { href: '/yampdf/es/downloads/', label: labels.downloads, current: 'location' },
    { href: '/yampdf/es/benchmarks/', label: labels.benchmarks },
  ]);
  expect(docsNavigation('/yampdf', 'es', 'es/playground', labels)[1]?.current).toBe('page');
  expect(docsLocaleSwitch('/yampdf', 'es', 'es/benchmarks', 'en')).toBe('/yampdf/benchmarks/');
  expect(docsNavigation('/yampdf', 'es', 'es/benchmarks', labels).at(-1)?.current).toBe('page');
});

test('shares validated preferences with existing Docs and Preview sessions', () => {
  const values = new Map([['yampdf-docs-theme', 'dark'], ['yampdf-lang', 'invalid']]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
  expect(readAppTheme(storage)).toBe('dark');
  expect(readAppLocale('en', storage)).toBe('en');
  saveAppTheme('light', storage);
  saveAppLocale('es', storage);
  expect(readAppTheme(storage)).toBe('light');
  expect(readAppLocale('en', storage)).toBe('es');

  const blocked = {
    getItem: () => { throw new Error('Storage unavailable'); },
    setItem: () => { throw new Error('Storage unavailable'); },
  };
  expect(readAppTheme(blocked)).toBe('brand');
  expect(readAppLocale('es', blocked)).toBe('es');
  expect(() => saveAppTheme('dark', blocked)).not.toThrow();
});

test('keeps the validated Preview selection on the explicit loopback link', async () => {
  const catalog = await compileCapabilityCatalog(resolve(import.meta.dir, '../../..'));
  const selection = {
    locale: 'es', theme: 'dark', operation: 'render', language: 'js', example: 'render-label',
  } as const;
  const query = createPreviewLinkQuery(selection, catalog);
  if (!query) throw new Error('Expected the render example in the compiled catalog');
  const link = new URL(localPreviewHref(query));
  expect(link.origin).toBe('http://127.0.0.1:4780');
  expect(parsePreviewLinkQuery(link.search, catalog)).toEqual(selection);
  expect(new URL(localPreviewHref('//example.invalid/')).origin).toBe(link.origin);
});

test('allows an explicit theme only when it is a single supported choice', () => {
  expect(PREVIEW_LINK_THEMES).toContain('forest');
  for (const theme of PREVIEW_LINK_THEMES) {
    expect(requestedAppTheme(new URLSearchParams(`theme=${theme}&operation=merge`))).toBe(theme);
  }
  for (const search of ['', 'theme=', 'theme=system', 'theme=dark&theme=light', 'theme=dark&theme=dark']) {
    expect(requestedAppTheme(new URLSearchParams(search))).toBeUndefined();
  }
});

test('allows an explicit locale only when it is a single supported choice', () => {
  expect(requestedAppLocale(new URLSearchParams('locale=es&operation=merge'))).toBe('es');
  expect(requestedAppLocale(new URLSearchParams('locale=en'))).toBe('en');
  for (const search of ['', 'locale=', 'locale=zz', 'locale=es&locale=en', 'locale=es&locale=es']) {
    expect(requestedAppLocale(new URLSearchParams(search))).toBeUndefined();
  }
});
