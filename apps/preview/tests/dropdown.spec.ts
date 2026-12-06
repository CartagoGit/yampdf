import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeDropdownIconSrc, normalizeDropdownSwatch, normalizeDropdownText } from '../src/client/dropdown.ui.ts';
import { LANGUAGE_FLAG_PATHS, TECHNOLOGY_ICON_PATHS } from '../src/client/icons.ui.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../..');
const dropdownSource = readFileSync(join(HERE, '../src/client/dropdown.ui.ts'), 'utf8');

describe('local dropdown assets', () => {
	test('ships every portfolio language flag and requested technology logo', () => {
		expect(Object.keys(LANGUAGE_FLAG_PATHS)).toHaveLength(19);
		expect(Object.keys(TECHNOLOGY_ICON_PATHS)).toHaveLength(9);

		for (const assetPath of [...Object.values(LANGUAGE_FLAG_PATHS), ...Object.values(TECHNOLOGY_ICON_PATHS)]) {
			const filePath = join(ROOT, assetPath.slice(1));
			expect(assetPath).toMatch(/^\/assets\/preview\/(?:flags|icons)\/[a-z0-9-]+\.svg$/);
			expect(existsSync(filePath)).toBe(true);
			const svg = readFileSync(filePath, 'utf8');
			expect(svg).toContain('<svg');
			expect(svg).toMatch(/\bviewBox="[^"]+"/);
			expect(svg).not.toMatch(/<(?:script|image)\b|\bon[a-z]+=|(?:href|src)="(?:https?:)?\/\//i);
		}
	});
});

describe('dropdown decoration contract', () => {
	test('accepts local preview SVGs and six-digit hex swatches only', () => {
		expect(normalizeDropdownIconSrc('/assets/preview/flags/en.svg')).toBe('/assets/preview/flags/en.svg');
		expect(normalizeDropdownIconSrc('/assets/preview/icons/typescript.svg')).toBe('/assets/preview/icons/typescript.svg');
		expect(normalizeDropdownIconSrc('https://example.com/en.svg')).toBeUndefined();
		expect(normalizeDropdownIconSrc('/assets/preview/flags/../secret.svg')).toBeUndefined();
		expect(normalizeDropdownIconSrc('/assets/preview/flags/en.png')).toBeUndefined();
		expect(normalizeDropdownSwatch('#3FE0D0')).toBe('#3FE0D0');
		expect(normalizeDropdownSwatch('var(--accent)')).toBeUndefined();
		expect(normalizeDropdownSwatch('#fff')).toBeUndefined();
		expect(normalizeDropdownText('  Live\n\t preview\u0000 ')).toBe('Live preview');
		expect(normalizeDropdownText(' \t\n ')).toBeUndefined();
		expect(normalizeDropdownText('x'.repeat(130))).toHaveLength(120);
	});

	test('uses the same image, swatch, and secondary text in the control and menu', () => {
		const syncButton = dropdownSource.slice(
			dropdownSource.indexOf('function syncButton'),
			dropdownSource.indexOf('function renderMenu'),
		);
		const renderMenu = dropdownSource.slice(
			dropdownSource.indexOf('function renderMenu'),
			dropdownSource.indexOf('function setActive'),
		);
		expect(syncButton).toContain('optionVisual(option)');
		expect(syncButton).toContain("optionText(option ??");
		expect(renderMenu).toContain('optionVisual(o)');
		expect(renderMenu).toContain("optionText(o,");
		expect(dropdownSource).toContain("image.src = option.iconSrc");
		expect(dropdownSource).toContain("swatch.style.backgroundColor = option.swatch");
		expect(dropdownSource).toContain('detail.textContent = option.detail');
	});
});
