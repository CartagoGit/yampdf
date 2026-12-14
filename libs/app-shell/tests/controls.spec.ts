import { expect, test } from 'bun:test';
import { safeControlAsset } from '../dropdown.model.ts';
import { normalizeLocale } from '../locale.model.ts';

test('control assets accept only repository preview icons', () => {
	expect(safeControlAsset('/assets/preview/icons/pdf.svg')).toBe('/assets/preview/icons/pdf.svg');
	expect(safeControlAsset('https://example.invalid/icon.svg')).toBeUndefined();
	expect(safeControlAsset('/assets/preview/../../secret.svg')).toBeUndefined();
});

test('locale controls normalize supported language prefixes', () => {
	expect(normalizeLocale('es-MX')).toBe('es');
	expect(normalizeLocale('en-US')).toBe('en');
	expect(normalizeLocale('fr')).toBe('en');
});
