import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import { PlaygroundPage, type PlaygroundExample } from '../src/components/playground-page.component';
import { SiteVersions, type SiteAppVersions } from '../src/components/site-layout.component.tsx';
import { getExampleGuide, getOperationGuide } from '../src/i18n/example-guide.constant.ts';
import type { Locale } from '../src/i18n/site.constant';

const root = resolve(import.meta.dir, '../../..');
const locales: readonly Locale[] = ['en', 'es', 'fr', 'pt'];
const operations = ['render', 'repeat', 'renderBatch', 'merge', 'mergeFiles', 'split', 'arrangePages', 'inspect', 'compose', 'save'];
const sdks = ['ts', 'js', 'web-ts', 'web-js', 'python', 'php', 'c', 'go', 'dotnet', 'java'];

const versions = {
  schemaVersion: 1,
  revision: 'a'.repeat(40),
  projectVersion: '0.0.0',
  applications: Object.fromEntries(['docs', 'distribution', 'playground', 'downloads', 'benchmarks'].map((key) => [key, {
    component: 'docs', version: '0.0.0', routes: { en: '/en', es: '/es', fr: '/fr', pt: '/pt' },
  }])),
} as unknown as SiteAppVersions;

const example: PlaygroundExample = {
  operation: 'merge', operationTitle: 'Merge', language: 'dotnet', languageTitle: '.NET', example: 'merge-basic',
  entrypoint: 'YamPdf.Merge', setup: { installation: null, prerequisites: [], needsWorker: false, needsBrowser: false },
  source: 'var pdf = await YamPdf.MergeAsync(inputs);', previewQuery: '?operation=merge&language=dotnet&example=merge-basic',
  executionTargets: [],
};

test('every catalog operation and SDK has localized, concrete walkthrough guidance', () => {
  for (const locale of locales) {
    for (const operation of operations) {
      expect(getOperationGuide(locale, operation).goal.length).toBeGreaterThan(12);
      for (const sdk of sdks) expect(getExampleGuide(locale, operation, `${operation}-basic`, sdk).sdkTip.length).toBeGreaterThan(12);
    }
  }
  expect(getExampleGuide('es', 'merge', 'merge-basic', 'dotnet').sdkTip).toContain('.NET');
  expect(getOperationGuide('es', 'merge').goal).toContain('Combina');
});

test('desktop workspace places guidance above equal source and output panels; mobile stacks them', () => {
  const html = render(h(SiteVersions.Provider, { value: versions }, h(PlaygroundPage, {
    locale: 'es', base: '/yampdf', routePath: '/es/playground', examples: [example],
  })));
  const guideAt = html.indexOf('data-playground-guide');
  const sourceAt = html.indexOf('playground-source-title');
  const resultAt = html.indexOf('playground-result-title');
  const setupAt = html.indexOf('data-playground-setup');
  expect(setupAt).toBeGreaterThan(-1);
  expect(setupAt).toBeLessThan(guideAt);
  expect(guideAt).toBeLessThan(sourceAt);
  expect(sourceAt).toBeLessThan(resultAt);
  expect(html).toContain('Combina archivos PDF existentes');
  expect(html).toContain('.NET: añade la referencia al paquete local');
  const css = readFileSync(resolve(root, 'apps/docs/src/styles/base.scss'), 'utf8');
  expect(css).toContain('grid-template-columns: repeat(2, minmax(0, 1fr))');
  expect(css).toMatch(/\.playground__panels\s*\{\s*grid-template-columns: minmax\(0, 1fr\)/);
});
