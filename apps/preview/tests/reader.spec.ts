// S4 — PDF reader experience: fullscreen viewer + zoom controls, inline
// export route for the real browser PDF viewer / download, and a gallery
// with multi-page documents, a multi-label sheet and mixed page sizes.
// Pure-module + static audits + live-server route tests (no engine needed
// for the 400 paths; the rendered path is covered by preview.spec.ts).
import { describe, test, expect, afterAll } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUILTIN_EXAMPLES, allExamples, type StorageAdapter } from '../src/client/examples.ui.ts';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';
import { readPreviewViewSource } from './view-source.helper.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const html = readPreviewViewSource();
const app = readFileSync(join(HERE, '../src/client/app.ui.tsx'), 'utf8');
const css = readFileSync(join(HERE, '../src/client/styles/style.scss'), 'utf8');
const pdfview = readFileSync(join(HERE, '../src/client/pdfview.ui.ts'), 'utf8');
const i18n = readFileSync(join(HERE, '../src/client/i18n.ui.ts'), 'utf8');

describe('reader toolbar: zoom + fullscreen + export', () => {
	test('toolbar wires zoom out/in, fit, level readout, fullscreen, open and download', () => {
		for (const id of ['zoomOut', 'zoomIn', 'fitWidth', 'fitPageHeight', 'fitAllPages', 'resetView', 'zoomLevel', 'fullscreen', 'openPdf', 'downloadPdf']) {
			expect(html).toContain(`id="${id}"`);
		}
		expect(html).not.toContain('id="save"');
		expect(html).toContain('href="/api/pdf"'); // real browser viewer, new tab
		expect(html).toContain('href="/api/pdf?download=1"');
		expect(html).toContain('download="yampdf-preview.pdf"');
		expect(html).toContain('rel="noopener"');
	});
	test('zoom is clamped and re-renders from a preserved byte copy', () => {
		expect(app).toContain('ZOOM_MIN');
		expect(app).toContain('ZOOM_MAX');
		expect(app).toContain('lastPdf.slice(0)'); // pdf.js detaches its buffer
		expect(pdfview).toContain('zoom = 1');
		expect(pdfview).toContain('calculatePdfPageScales');
		expect(pdfview).toContain('scale * zoom');
	});
	test('fullscreen uses the Fullscreen API on the result panel and re-fits pages', () => {
		expect(app).toContain('requestFullscreen');
		expect(app).toContain('exitFullscreen');
		expect(app).toContain("fullscreenchange");
		expect(css).toContain('.result-panel:fullscreen');
	});
	test('toolbar buttons stay disabled until a PDF exists', () => {
		expect(app).toContain('setViewerEnabled(false)');
		expect(app).toContain('setViewerEnabled(true,');
		expect(css).toContain('.icon-btn.disabled');
	});
	test('reader strings are bilingual (en/es parity for the new keys)', () => {
		for (const key of ['zoomOutTitle', 'zoomInTitle', 'fitWidthTitle', 'fitPageHeightTitle', 'fitAllPagesTitle', 'resetViewTitle', 'fullscreenTitle', 'openPdfTitle', 'downloadTitle', 'noPdfYet']) {
			const m = i18n.match(new RegExp(`${key}: \\{ en: '([^']+)', es: '([^']+)' \\}`));
			expect(m).not.toBeNull();
			expect(m![1]!.length).toBeGreaterThan(2);
			expect(m![2]!.length).toBeGreaterThan(2);
		}
	});
});

describe('examples gallery: multipage, multi-label, mixed sizes', () => {
	test('at least 8 built-in bilingual examples', () => {
		expect(BUILTIN_EXAMPLES.length).toBeGreaterThanOrEqual(8);
		for (const e of BUILTIN_EXAMPLES) {
			expect(e.builtin).toBe(true);
			expect(e.name.en.length).toBeGreaterThan(3);
			expect(e.name.es.length).toBeGreaterThan(3);
			expect(e.html.length).toBeGreaterThan(20);
			expect(e.css).toContain('@page');
		}
	});
	test('multi-page report: >=3 forced page breaks', () => {
		const report = BUILTIN_EXAMPLES.find((e) => e.id === 'report')!;
		expect(report).toBeDefined();
		expect((report.html.match(/<section class="page/g) ?? []).length).toBeGreaterThanOrEqual(3);
		expect(report.css).toMatch(/break-after:\s*page/);
	});
	test('label sheet: many labels on a grid that flows to 2 pages', () => {
		const labels = BUILTIN_EXAMPLES.find((e) => e.id === 'labels')!;
		expect(labels).toBeDefined();
		expect((labels.html.match(/<article/g) ?? []).length).toBeGreaterThanOrEqual(12);
		expect(labels.css).toMatch(/repeat\(3,\s*1fr\)/);
		expect(labels.css).toMatch(/break-inside:\s*avoid/);
	});
	test('mixed-size document: named @page rules with distinct physical sizes', () => {
		const mixed = BUILTIN_EXAMPLES.find((e) => e.id === 'mixed')!;
		expect(mixed).toBeDefined();
		expect(mixed.size).toBe('css');
		expect(mixed.css).toMatch(/@page\s+cover\s*\{\s*size:\s*A4/);
		expect(mixed.css).toMatch(/@page\s+insert\s*\{\s*size:\s*A5/);
		expect(mixed.css).toMatch(/@page\s+tag\s*\{\s*size:\s*100mm\s+50mm/);
		expect(mixed.css).toMatch(/page:\s*cover/);
		expect(mixed.css).toMatch(/page:\s*insert/);
		expect(mixed.css).toMatch(/page:\s*tag/);
	});
	test('single-label examples still ship (variety of sizes)', () => {
		const sizes = BUILTIN_EXAMPLES.map((example) => example.size);
		expect(sizes).toContain('A4');
		expect(sizes).toContain('A5');
		expect(sizes.some((size) => Array.isArray(size) && size[0] === '100mm' && size[1] === '50mm')).toBe(true);
	});
	test('gallery merge keeps builtins first and user examples after', () => {
		const mem = new Map<string, string>();
		const storage: StorageAdapter = { get: (k) => mem.get(k) ?? null, set: (k, v) => { mem.set(k, v); } };
		const all = allExamples(storage);
		expect(all.length).toBe(BUILTIN_EXAMPLES.length);
		expect(all[0]!.builtin).toBe(true);
	});
});

describe('GET /api/pdf serves the session PDF for real readers', () => {
	let server: PreviewServer;
	test('400 with contract error before anything is rendered', async () => {
		server = await createPreviewServer({ port: 0 });
		const r = await fetch(`${server.url}/api/pdf`);
		expect(r.status).toBe(400);
		const j = await r.json() as { ok: boolean; code: string };
		expect(j.ok).toBe(false);
		expect(j.code).toBe('INVALID_INPUT');
	}, 200_000);
	test('download variant also refuses politely (no file yet)', async () => {
		const r = await fetch(`${server.url}/api/pdf?download=1`);
		expect(r.status).toBe(400);
	});
	afterAll(() => server?.stop());
});