import { expect, test } from 'bun:test';
import { PREVIEW_LINK_LOCALES, resolveAppLocale } from '../../capabilities/preview-link-preferences.constant.ts';
import { docsLocaleSwitch } from '../navigation.service.ts';
import { requestedAppLocale } from '../preferences.service.ts';
import { BUILTIN_DATA_PRESETS } from '../../../apps/preview/src/client/data-presets.ui.ts';
import { BUILTIN_EXAMPLES } from '../../../apps/preview/src/client/examples.ui.ts';
import { normalizeLocalizedName } from '../../../apps/preview/src/client/template-manager.ui.ts';
import { STRINGS } from '../../../apps/preview/src/client/i18n.ui.ts';
import { playgroundTitlesEs, playgroundTitlesFr, playgroundTitlesPt } from '../operation-titles.constant.ts';
import { copy } from '../../../apps/docs/src/i18n/site.constant.ts';
import { downloadsCopy } from '../../../apps/downloads/src/components/downloads-copy.constant.ts';

function placeholders(value: string): string[] {
  return (value.match(/\{[^{}]+\}/gu) ?? []).sort();
}

function checkTranslation(path: string, value: unknown, reference: unknown): void {
  if (typeof reference === 'string') {
    expect(typeof value, path).toBe('string');
    expect((value as string).trim(), path).not.toBe('');
    expect(placeholders(value as string), path).toEqual(placeholders(reference));
    return;
  }
  if (typeof reference === 'function') {
    expect(typeof value, path).toBe('function');
    return;
  }
  if (!reference || typeof reference !== 'object' || !value || typeof value !== 'object') {
    throw new Error('Invalid translation at ' + path);
  }
  expect(Object.keys(value).sort(), path).toEqual(Object.keys(reference).sort());
  for (const [key, original] of Object.entries(reference)) {
    checkTranslation(path + '.' + key, Reflect.get(value, key), original);
  }
}

test.each(PREVIEW_LINK_LOCALES)('keeps localized labels and substitution keys intact in %s', (locale) => {
  for (const [key, labels] of Object.entries(STRINGS)) {
    checkTranslation('preview.' + key, labels[locale], labels.en);
  }
  for (const record of [...BUILTIN_EXAMPLES, ...BUILTIN_DATA_PRESETS]) {
    checkTranslation(record.id, record.name[locale], record.name.en);
  }
  for (const preset of BUILTIN_DATA_PRESETS) {
    for (const field of preset.schema ?? []) {
      for (const label of [field.label, field.help]) {
        if (label) checkTranslation(preset.id + '.' + field.field, label[locale], label.en);
      }
    }
  }
  checkTranslation('docs', copy[locale], copy.en);
  checkTranslation('downloads', downloadsCopy[locale], downloadsCopy.en);
});

test('round-trips extended names while accepting legacy archives', () => {
  const name = { en: 'Recipe', es: 'Receta' };
  expect(normalizeLocalizedName(name)).toEqual(name);
  expect(normalizeLocalizedName({ ...name, fr: ' Recette ', pt: 'Receita', extra: 'unexpected' }))
    .toEqual({ ...name, fr: 'Recette', pt: 'Receita' });
});

test('covers the same operations and examples in every translated playground', () => {
  checkTranslation('playground.fr', playgroundTitlesFr, playgroundTitlesEs);
  checkTranslation('playground.pt', playgroundTitlesPt, playgroundTitlesEs);
});

test('accepts regional browser languages without weakening explicit link validation', () => {
  expect(resolveAppLocale('pt-BR')).toBe('pt');
  expect(resolveAppLocale('FR-ca')).toBe('fr');
  expect(resolveAppLocale('esoteric')).toBe('en');
  expect(requestedAppLocale(new URLSearchParams('locale=fr-CA'))).toBeUndefined();
  expect(docsLocaleSwitch('/yampdf', 'pt', 'pt/downloads/go', 'fr')).toBe('/yampdf/fr/downloads/go/');
  expect(docsLocaleSwitch('/yampdf', 'es', 'es', 'pt')).toBe('/yampdf/pt/');
});

test.each(PREVIEW_LINK_LOCALES)('distinguishes all channel states from missing evidence in %s', (locale) => {
  const { secondaryChannelStatuses: statuses, secondaryMissingProof } = downloadsCopy[locale];
  expect(Object.keys(statuses).sort()).toEqual(['absent', 'deferred', 'planned', 'stale', 'unknown', 'verified']);
  expect(new Set([...Object.values(statuses), secondaryMissingProof]).size).toBe(7);
});
