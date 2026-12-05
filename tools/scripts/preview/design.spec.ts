// S3 — design system audit: token-based themes (brand PRIMARY keeps the five
// policy hexes), custom animated dropdowns, themed scrollbars, real app logo,
// owner footer with copyright + profile links. Static audits + pure-module
// tests (no browser needed; the bundle is exercised by preview.spec.ts).
import { describe, test, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROFILE_LINKS, OWNER_NAME, copyrightLine, footerHtml } from './ui/footer.ui.ts';
import { profileIcon } from './ui/icons.ui.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(HERE, 'ui/style.css'), 'utf8');
const html = readFileSync(join(HERE, 'ui/index.html'), 'utf8');
const app = readFileSync(join(HERE, 'ui/app.ui.ts'), 'utf8');
const dd = readFileSync(join(HERE, 'ui/dropdown.ui.ts'), 'utf8');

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
		expect(brand).toContain('--ACCENT: #7FD6CC');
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
	});
	test('transitions on interactive states + reduced-motion override', () => {
		expect(css).toContain('.dd-btn:hover');
		expect(css).toContain(':focus-visible');
		expect(css).toContain('prefers-reduced-motion: reduce');
		expect(css).toMatch(/button:hover:not\(:disabled\)[^}]*transform/);
	});
});

describe('custom animated dropdowns', () => {
	test('menu opens/closes with opacity+transform transition and caret rotation', () => {
		expect(css).toMatch(/\.dd-menu\s*{[^}]*transition:[^}]*opacity/s);
		expect(css).toMatch(/\.dd\.open \.dd-menu\s*{[^}]*opacity: 1/s);
		expect(css).toMatch(/\.dd\.open \.dd-caret\s*{[^}]*rotate\(180deg\)/s);
	});
	test('dropdown module: ARIA combobox, keyboard, groups, hidden native select', () => {
		expect(dd).toContain("aria-haspopup', 'listbox'");
		expect(dd).toContain("'ArrowDown'");
		expect(dd).toContain("'Escape'");
		expect(dd).toContain('HTMLOptGroupElement');
		expect(dd).toContain("dispatchEvent(new Event('change'");
		expect(css).toContain('select.dd-native { display: none; }');
		expect(app).toContain('enhanceDropdown');
	});
	test('all selects are enhanced and carry local flags, logos, and theme swatches', () => {
		expect(app).toContain('[examplesSel, langSel, themeSel, styleType, size, customSizeUnit, repeatModeSel, repeatPresetSel, sdkLangSel]');
		for (const asset of ['/assets/preview/flags/en.svg', '/assets/preview/flags/es.svg', '/assets/preview/icons/css3.svg', '/assets/preview/icons/typescript.svg', '/assets/preview/icons/javascript.svg']) {
			expect(html).toContain(`data-icon-src="${asset}"`);
		}
		expect(html).toContain('data-swatch="#7FD6CC"');
		expect(html).toContain('class="tech-logo" src="/assets/preview/icons/html5.svg"');
		for (const language of ['ts', 'js', 'php', 'python', 'c']) expect(html).toContain(`value="${language}" data-icon-src=`);
		expect(css).toContain("mask: url('/branding/cartago-current.svg') center / 100% 100% no-repeat");
	});
});

describe('themed scrollbars', () => {
	test('Firefox + WebKit scrollbar styling uses theme tokens', () => {
		expect(css).toContain('scrollbar-color: var(--thumb)');
		expect(css).toContain('::-webkit-scrollbar-thumb');
		expect(css).toMatch(/::-webkit-scrollbar-thumb:hover[^}]*--thumb-hover/);
	});
});

describe('real app logo + owner footer', () => {
	test('header shows the canonical app logo served in place', () => {
		expect(html).toContain('<img class="app-logo" src="/favicon.svg"');
		expect(html).toContain('rel="icon" href="/favicon.svg"');
	});
	test('section headings use semantic code/eye SVG symbols instead of numeric badges', () => {
		expect(html).toContain('data-ui-icon="code"');
		expect(html).toContain('data-ui-icon="eye"');
		expect(html).toContain('id="templateList"');
		expect(html).toContain('id="dataPresetList"');
		expect(html).toContain('id="dataEditorJsonHl"');
		expect(html).toContain('id="dataEditorCallbackHl"');
		expect(html).toContain('class="record-manager-layout"');
		expect(html).toContain('id="templateLoad"');
		expect(html).toContain('id="templateDelete"');
		expect(html).toContain('id="templateOverwrite"');
		expect(css).toContain('.record-manager-layout { display: grid; grid-template-columns: 210px minmax(0, 1fr)');
		expect(css).toContain('.data-editor-grid { display: grid; grid-template-columns: 1fr 1fr');
		expect(css).toContain('.template-dialog { width: calc(100vw - var(--space-4)); max-height: calc(100dvh - var(--space-4))');
		expect(css).toContain('.data-item-row { grid-template-columns: 1fr 1fr');
		expect(html).not.toContain('class="panel-index"');
		expect(html).not.toMatch(/>0[12]<\/span>/);
		expect(css).toContain('.panel-icon');
		expect(css).toContain('.examples-control');
		expect(css).toContain('.panel-actions #render');
		expect(css).toContain('.template-code-summary');
		expect(css).toContain('.template-transfer-actions');
	});
	test('footer catalog: owner copyright + GitHub/npm/Docker/LinkedIn/portfolio links', () => {
		expect(OWNER_NAME).toBe('Mario Cabrero Volarich');
		const ids = PROFILE_LINKS.map((l) => l.id);
		for (const id of ['github', 'npm', 'docker', 'linkedin', 'portfolio']) expect(ids).toContain(id);
		expect(PROFILE_LINKS.find((l) => l.id === 'github')!.href).toBe('https://github.com/CartagoGit');
		expect(PROFILE_LINKS.find((l) => l.id === 'npm')!.href).toContain('npmjs.com');
		expect(PROFILE_LINKS.find((l) => l.id === 'docker')!.href).toContain('hub.docker.com');
		expect(PROFILE_LINKS.find((l) => l.id === 'linkedin')!.href).toContain('linkedin.com/in/');
		const docker = profileIcon('docker');
		expect(docker).toContain('viewBox="0 0 1252 757.78"');
		expect(docker).toContain('fill="currentColor"');
		expect(docker).toContain('M1077.76,0c-75.81');
		expect(docker).not.toContain('M13.983 11.078');
		expect(css).not.toContain('.f-link--docker');
		expect(css).toMatch(/\.f-link .profile-icon\s*\{[^}]*width:\s*19px;[^}]*height:\s*19px/s);
		const portfolio = profileIcon('portfolio');
		expect(portfolio).toContain('profile-icon--cartago');
		expect(portfolio).toContain('aria-hidden="true"');
		expect(portfolio).not.toContain('<svg');
		expect(css).toContain("mask: url('/branding/cartago-current.svg')");
		expect(css).toContain('background: currentColor');
	});
	test('copyright line is bilingual and footer HTML is safe (noopener, aria)', () => {
		expect(copyrightLine('en')).toContain(`© 2026 ${OWNER_NAME}`);
		expect(copyrightLine('es')).toContain('Todos los derechos reservados');
		const fh = footerHtml('es');
		expect(fh).toContain('rel="noopener noreferrer"');
		expect(fh).toContain('aria-label');
		expect(fh).toContain('<svg');
		expect(fh).toContain('Guardado explícito');
		expect(fh).toContain('id="health"');
		expect(fh).toContain('f-session-status');
		expect(fh).not.toContain('<script');
	});
	test('app wires the footer and re-renders it on language change', () => {
		expect(html).toContain('id="appFooter"');
		expect(app).toContain('footerHtml(lang)');
		expect(css).toContain('.app-footer');
		expect(css).toContain('.f-link:hover');
	});
});