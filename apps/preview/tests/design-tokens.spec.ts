// Source-only design checks also run in the offline gate before any browser is provisioned.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readPreviewStyleSource, readPreviewViewSource } from './view-source.helper.ts';

const css = readPreviewStyleSource();
const html = readPreviewViewSource();
const metrics = readFileSync(join(import.meta.dir, '../src/client/document-metrics.ui.ts'), 'utf8');
const viewer = readFileSync(join(import.meta.dir, '../src/client/components/pdf-viewer.component.tsx'), 'utf8');

describe('themes are token-based (tanit aesthetic, logo palette)', () => {
	test('brand is the PRIMARY theme with canonical roots and softened active derivatives', () => {
		expect(html).toContain('data-theme="brand"'); // default on <html>
		const start = css.indexOf("[data-theme='brand']");
		const end = css.indexOf("[data-theme='light']");
		expect(start).toBeGreaterThan(-1);
		expect(end).toBeGreaterThan(start);
		const roots = css.slice(0, start).toUpperCase();
		const brand = css.slice(start, end).toUpperCase();
		for (const hex of ['#0A1E5E', '#3FE0D0', '#F7F0E3', '#2E6FD8', '#E63946']) {
			expect(roots).toContain(hex);
		}
		expect(roots).toContain('--THEME-SWATCH-BRAND: #9BD3CA');
		expect(roots).toContain('--THEME-SWATCH-LIGHT: #2E6FD8');
		expect(roots).toContain('--THEME-SWATCH-DARK: #A3BFFC');
		expect(brand).toContain('--ACCENT: VAR(--THEME-SWATCH-BRAND)');
		expect(brand).toContain('--ACCENT-2: #7898C8');
	});
	test('light and dark themes exist besides brand', () => {
		expect(css).toContain("[data-theme='light']");
		expect(css).toContain("[data-theme='dark']");
	});
	test('component rules consume tokens, not hard-coded theme colors', () => {
		expect(css).toContain('var(--panel)');
		expect(css).toContain('var(--ink)');
		expect(css).toContain('var(--accent)');
		expect(css).toContain('var(--line)');
		// tanit-style motion + radii tokens
		expect(css).toContain('--motion-standard: cubic-bezier(.2, .9, .2, 1)');
		expect(css).toContain('--radius-lg');
		expect(css).toContain('--font-ui: "Segoe UI"');
		expect(css).toContain('--font-display: "Avenir Next"');
		expect(css).toContain('--font-code: "Ubuntu Mono"');
		expect(css).toContain('grid-template-columns: repeat(2, minmax(0, 144px))');
		expect(css).toMatch(/\.f-link\s*\{[^}]*color:\s*var\(--icon-idle\)/);
		expect(css).toMatch(/\.f-link:hover,\s*\.f-link:focus-visible\s*\{[^}]*color:\s*var\(--icon-active\)/);
		expect(css).toContain('--viewer-bg: #D8DEDE');
		expect(css).toContain('--viewer-grid: rgba(10, 30, 94, .08)');
	});
	test('transitions on interactive states + reduced-motion override', () => {
		expect(css).toContain('.dd-btn:hover');
		expect(css).toContain(':focus-visible');
		expect(css).toContain('prefers-reduced-motion: reduce');
		expect(css).toMatch(/button:hover:not\(:disabled\)[^}]*transform/);
	});
	test('workbench rows align while empty chrome collapses and loading stays calm', () => {
		expect(css).toMatch(/\.editor-panel-head\s*\{[^}]*grid-template-rows:\s*auto auto auto/s);
		expect(css).toMatch(/\.result-panel\s*>\s*\.panel-head\s*\{[^}]*min-height:\s*108px[^}]*height:\s*108px/s);
		expect(css).toContain('--workbench-heading-row-height: 32px');
		expect(css).toContain('--workbench-controls-row-height: 48px');
		expect(viewer).toContain('data-measurement-rail="collapsed"');
		expect(viewer).toContain('aria-controls="measurementRail"');
		expect(viewer).toContain('aria-expanded="false"');
		expect(viewer).toContain('data-i18n-title="measurements"');
		expect(metrics).toContain('resultBody.dataset.measurementRail');
		expect(css).toContain('--measurement-rail-column: 0px');
		expect(css).toContain("&[data-measurement-rail='expanded']");
		expect(css).toContain('grid-template-columns: minmax(0, 1fr) var(--measurement-rail-column)');
		expect(css).not.toMatch(/&__measurements\s*\{[^}]*position:\s*absolute/s);
		expect(css).not.toContain('.result-body:has(#measurementState[hidden])');
		expect(css).toContain('&__page-jump {');
		expect(css).toMatch(/\.page-jump-input\s*\{[^}]*height:\s*26px/s);
		expect(css).toMatch(/\.zoom-level\s*\{[^}]*height:\s*32px/s);
		expect(css).toMatch(/\.status-row\s*\{[^}]*justify-content:\s*space-between/s);
		expect(css).toMatch(/\.format-state\s*\{[^}]*margin-left:\s*auto/s);
		expect(css).toContain('&__hint');
		expect(css).toContain('&:empty { display: none; }');
		expect(css).not.toMatch(/\.frame-wrap\s*\{[^}]*linear-gradient/s);
		expect(css).toMatch(/\.viewer-progress-border\s*\{[^}]*padding:\s*(?:9|10|11|12)px/s);
	});
});

describe('themed scrollbars', () => {
	test('Firefox + WebKit scrollbar styling uses theme tokens', () => {
		expect(css).toContain('scrollbar-color: var(--thumb)');
		expect(css).toContain('::-webkit-scrollbar-thumb');
		expect(css).toMatch(/::-webkit-scrollbar-thumb:hover[^}]*--thumb-hover/);
	});
});
