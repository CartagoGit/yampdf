import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from 'bun:test';
import { DownloadLanguageIcon, chartCeiling } from '../src/components/downloads-chart.component.tsx';

const repositoryRoot = resolve(import.meta.dir, '../../..');
const languages = [
  ['ts', 'typescript.svg'], ['js', 'javascript.svg'], ['java', 'java.svg'], ['python', 'python.svg'],
  ['go', 'go.svg'], ['ruby', 'ruby.svg'], ['c', 'c.svg'], ['cpp', 'cplusplus.svg'],
  ['core', 'rust.svg'], ['dotnet', 'dotnetcore.svg'], ['csharp', 'csharp.svg'], ['php', 'php.svg'], ['kotlin', 'kotlin.svg'],
] as const;

test('uses all branded language originals under the repository Pages path for English and localized routes', () => {
  for (const [id, filename] of languages) {
    const english = DownloadLanguageIcon({ id, locale: 'en', prefix: '/yampdf/' });
    const spanish = DownloadLanguageIcon({ id, locale: 'es', prefix: '/yampdf/es/' });
    const path = `/yampdf/assets/languages/${filename}`;
    expect(english).toMatchObject({ props: { src: path, alt: '' } });
    expect(spanish).toMatchObject({ props: { src: path, alt: '' } });
  }
});

test('keeps the light logo surface stable across all supported themes', async () => {
  const downloadsStyles = await readFile(resolve(repositoryRoot, 'apps/downloads/src/styles/downloads.scss'), 'utf8');
  const themes = await readFile(resolve(repositoryRoot, 'libs/app-shell/_theme.scss'), 'utf8');
  expect(downloadsStyles).toContain('@include language-artwork.tile');
  const artwork = await readFile(resolve(repositoryRoot, 'libs/app-shell/_language-artwork.scss'), 'utf8');
  expect(artwork).toContain('background-color: #f8fafc');
  for (const theme of ['brand', 'light', 'dark', 'forest', 'paper', 'iris']) {
    expect(themes).toContain(`:root[data-theme='${theme}']`);
    expect(themes).toMatch(new RegExp(`:root\\[data-theme='${theme}'\\][\\s\\S]*?--panel:`));
  }
});

test('Docs copies language assets into the public assets/languages path', async () => {
  const build = await readFile(resolve(repositoryRoot, 'apps/docs/src/server/build.script.ts'), 'utf8');
  expect(build).toContain('await cp(join(repositoryRoot, "assets/languages"), join(output, "assets/languages"), { recursive: true });');
});

test('daily scale gives large peaks headroom without doubling the range', () => {
  expect([1, 2, 17, 100, 1040, 10201].map(chartCeiling)).toEqual([1, 2, 20, 100, 1100, 11000]);
});
