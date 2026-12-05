// Playground repeat (f-6ae4bbf2): the preview exposes the contract's repeat
// operation — identical count (qpdf duplication, no per-item browser work)
// and data+JS-template expanded HOST-side in the browser (never shipped to
// the engine). Static wiring audits + a live-server render through the real
// core (engine required; skipped honestly when not provisioned).
import { describe, test, expect, afterAll } from 'bun:test';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPreviewServer, type PreviewServer } from './preview.script.ts';
import { STRINGS } from './ui/i18n.ui.ts';
import { REPEAT_PRESETS, findRepeatPreset, suggestRepeatPreset } from './ui/repeat-presets.ui.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(HERE, 'ui/index.html'), 'utf8');
const app = readFileSync(join(HERE, 'ui/app.ui.ts'), 'utf8');
const css = readFileSync(join(HERE, 'ui/style.css'), 'utf8');

describe('repeat panel wiring', () => {
	test('markup: mode selector, count input, data + template editors', () => {
		for (const id of ['repeatMode', 'repeatCount', 'repeatPreset', 'repeatData', 'repeatTemplate', 'countField', 'dataFields']) {
			expect(html).toContain(`id="${id}"`);
		}
		expect(html).toContain('value="off"');
		expect(html).toContain('value="count"');
		expect(html).toContain('value="data"');
		expect(html).toContain('min="1" max="1000"');
	});
	test('i18n en/es parity for every new repeat key', () => {
		for (const key of ['repeatMode', 'repeatOff', 'repeatCount', 'repeatData', 'repeatCountLabel', 'repeatDataLabel', 'repeatTemplateLabel', 'repeatPreset', 'repeatPresetCustom', 'presetProductLabel', 'presetInvoiceLine', 'presetCatalogCard', 'presetEventBadge', 'presetDocumentSection', 'repeatDataHint', 'repeatBadData', 'repeatBadTemplate', 'repeatCancelled'] as const) {
			expect(key in STRINGS, `missing ${key}`).toBe(true);
			expect(STRINGS[key].en.length).toBeGreaterThan(2);
			expect(STRINGS[key].es.length).toBeGreaterThan(2);
		}
	});
	test('count mode posts operation=repeat; data mode expands host-side to renderBatch', () => {
		expect(app).toContain("operation: 'repeat', repeat: { count }");
		expect(app).toContain("new Function('item', 'index', repeatTemplateTa.value)");
		expect(app).toContain("operation: 'renderBatch'");
		// callback errors cancel with a friendly status, never a raw throw
		expect(app).toContain("setStatus('repeatCancelled', 'error'");
		expect(app).toContain("setStatus('repeatBadData', 'error')");
	});
	test('mode visibility toggles + dropdown enhancement + themed panel styles', () => {
		expect(app).toContain('syncRepeatVisibility');
		expect(app).toContain('repeatModeSel');
		expect(app).toContain('[examplesSel, langSel, themeSel, styleType, size, customSizeUnit, repeatModeSel, repeatPresetSel, sdkLangSel]');
		expect(css).toContain('[hidden] { display: none !important; }');
		expect(css).toContain('.options-body');
		expect(css).toContain('.editor.compact');
	});
	test('data/callback presets are executable and follow the loaded example type', () => {
		expect(REPEAT_PRESETS.length).toBeGreaterThanOrEqual(5);
		for (const preset of REPEAT_PRESETS) {
			const fn = new Function('item', 'index', preset.template);
			const document = fn(preset.data[0], 0) as { html?: string; size?: unknown; styles?: unknown[] };
			expect(findRepeatPreset(preset.id)).toBe(preset);
			expect(document.html?.length).toBeGreaterThan(20);
			expect(document.styles?.length).toBeGreaterThan(0);
		}
		expect(suggestRepeatPreset('label')).toBe('product-label');
		expect(suggestRepeatPreset('invoice')).toBe('invoice-line');
		expect(suggestRepeatPreset('grid')).toBe('catalog-card');
		expect(suggestRepeatPreset('badge')).toBe('event-badge');
		expect(suggestRepeatPreset('report')).toBe('document-section');
	});
});

describe('live repeat render through the real core', () => {
	const ENGINE = join(HERE, '../../../.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
	let server: PreviewServer | null = null;
	test('repeat count=3 produces a 3-page PDF (qpdf duplication, one render)', async () => {
		if (!existsSync(ENGINE)) {
			// honest skip: provisioning is explicit (bun run fetch-engine)
			console.warn('SKIP live repeat: engine not provisioned');
			return;
		}
		server = await createPreviewServer({ port: 0 });
		const job = {
			contractVersion: 0, operation: 'repeat',
			html: '<style>@page{size:100mm 50mm;margin:0}h1{font-size:12pt}</style><h1>label</h1>',
			size: ['100mm', '50mm'],
			repeat: { count: 3 },
		};
		const r = await fetch(`${server.url}/api/render`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(job) });
		expect(r.status).toBe(200);
		expect(r.headers.get('x-yampdf-pages')).toBe('3');
		const pdf = Buffer.from(await r.arrayBuffer());
		expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
		const ir = await fetch(`${server.url}/api/inspect`);
		const info = await ir.json() as { pages: number; boxesMm: { w: number; h: number }[] };
		expect(info.pages).toBe(3);
		for (const b of info.boxesMm) {
			expect(Math.abs(b.w - 100)).toBeLessThanOrEqual(0.5);
			expect(Math.abs(b.h - 50)).toBeLessThanOrEqual(0.5);
		}
	}, 120000);
	afterAll(() => server?.stop());
});