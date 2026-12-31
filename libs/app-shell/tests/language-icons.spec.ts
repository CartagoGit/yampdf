import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from 'bun:test';
import { languageIconHref } from '../language-icons.constant.ts';

const repositoryRoot = resolve(import.meta.dir, '../../..');
const iconFiles = [
  'c.svg', 'cplusplus.svg', 'csharp.svg', 'css3.svg', 'dotnetcore.svg', 'go.svg', 'html5.svg', 'java.svg',
  'javascript.svg', 'kotlin.svg', 'less.svg', 'php.svg', 'python.svg', 'ruby.svg', 'rust.svg', 'sass.svg', 'typescript.svg',
] as const;

const aliases: ReadonlyArray<readonly [string, string]> = [
  ['ts', 'typescript.svg'], ['typescript', 'typescript.svg'],
  ['js', 'javascript.svg'], ['javascript', 'javascript.svg'],
  ['java', 'java.svg'], ['jdk', 'java.svg'], ['openjdk', 'java.svg'],
  ['python', 'python.svg'], ['py', 'python.svg'], ['go', 'go.svg'], ['golang', 'go.svg'],
  ['ruby', 'ruby.svg'], ['rb', 'ruby.svg'], ['c', 'c.svg'],
  ['cpp', 'cplusplus.svg'], ['cplusplus', 'cplusplus.svg'], ['c++', 'cplusplus.svg'],
  ['rust', 'rust.svg'], ['rust-core', 'rust.svg'], ['core', 'rust.svg'], ['yampdf-core', 'rust.svg'],
  ['dotnet', 'dotnetcore.svg'], ['dotnetcore', 'dotnetcore.svg'], ['.net', 'dotnetcore.svg'], ['net', 'dotnetcore.svg'],
  ['csharp', 'csharp.svg'], ['cs', 'csharp.svg'], ['c#', 'csharp.svg'],
  ['php', 'php.svg'], ['kotlin', 'kotlin.svg'], ['kt', 'kotlin.svg'],
  ['html', 'html5.svg'], ['html5', 'html5.svg'], ['css', 'css3.svg'], ['css3', 'css3.svg'],
  ['scss', 'sass.svg'], ['sass', 'sass.svg'], ['less', 'less.svg'],
];

test('maps every supported language and alias to a site-base-relative original SVG', () => {
  for (const [id, filename] of aliases) {
    expect(languageIconHref('/yampdf/', id)).toBe(`/yampdf/assets/languages/${filename}`);
    expect(languageIconHref('/yampdf', id.toUpperCase())).toBe(`/yampdf/assets/languages/${filename}`);
  }
  expect(languageIconHref('/yampdf/', ' constructor ')).toBeUndefined();
  expect(languageIconHref('/yampdf/', '__proto__')).toBeUndefined();
  expect(languageIconHref('/yampdf/', 'toString')).toBeUndefined();
  expect(languageIconHref('/yampdf/', 'unknown-language')).toBeUndefined();
});

test('keeps the pinned source, original license, hashes, and safe SVG surface', async () => {
  const source = await readFile(resolve(repositoryRoot, 'assets/languages/SOURCE.md'), 'utf8');
  const license = await readFile(resolve(repositoryRoot, 'assets/languages/LICENSE'), 'utf8');
  expect(source).toContain('https://go.dev/images/go-logo-blue.svg');
  expect(source).toContain('| `go.svg` | `c89d8c4a31dd4f6487e69bc3bdb6585a52466a393f6e8d863bfc1a0189bc213c` |');
  expect(source).toContain('Devicon v2.17.0');
  expect(source).toContain('54cfe13ac10eaa1ef817a343ab0a9437eb3c2e08');
  expect(license).toContain('The MIT License (MIT)');
  expect(license).toContain('Copyright (c) 2015 konpa');
  for (const filename of iconFiles) {
    const svg = await readFile(resolve(repositoryRoot, 'assets/languages', filename), 'utf8');
    const digest = createHash('sha256').update(svg).digest('hex');
    expect(source).toContain(`| \`${filename}\` | \`${digest}\` |`);
    expect(svg).toMatch(/^<svg\s/);
    expect(svg).toMatch(/<\/svg>\s*$/);
    expect(svg).not.toMatch(/<\s*(?:script|foreignObject)\b/iu);
    expect(svg).not.toMatch(/\son[a-z][\w:-]*\s*=/iu);
    expect(svg).not.toMatch(/\b(?:href|src)\s*=\s*["']\s*(?:https?:|data:|javascript:)/iu);
    expect(svg).not.toMatch(/url\(\s*["']?\s*(?:https?:|data:|javascript:)/iu);
    expect(svg).not.toMatch(/<!\s*(?:DOCTYPE|ENTITY)\b/iu);
  }
});
