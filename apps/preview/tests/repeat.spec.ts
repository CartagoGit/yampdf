import { BUILTIN_TEMPLATE_IDS } from '../src/client/template-gallery.registry.ts';
// Playground repeat (f-6ae4bbf2): the preview exposes the contract's repeat
// operation — identical count (qpdf duplication, no per-item browser work)
// and data+JS-template expanded HOST-side in the browser (never shipped to
// the engine). Static wiring audits + a live-server render through the real
// core (engine required; skipped honestly when not provisioned).
import { describe, test, expect, afterAll } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';
import { STRINGS } from '../src/client/i18n.ui.ts';
import { REPEAT_PRESETS, buildRepeatRenderIntent, findRepeatPreset, suggestRepeatPreset } from '../src/client/repeat-presets.ui.ts';
import { allExamples, loadUserExamples, saveUserExample, updateUserExample, type StorageAdapter } from '../src/client/examples.ui.ts';
import { createMediaAsset, assignMediaAsset } from '../src/client/media.ui.ts';
import { resolveBrowserProjection } from '../src/client/projection-adapter.ui.ts';
import {
	ACTUAL_DATA_PRESET_ID,
	BUILTIN_DATA_PRESETS,
	DATA_PRESET_ARCHIVE_FORMAT,
	DATA_PRESET_ARCHIVE_VERSION,
	MAX_DATA_PRESET_ARCHIVE_BYTES,
	allDataPresets,
	compatibleDataPresets,
	dataPresetManagerEntries,
	deleteUserDataPreset,
	exportUserDataPresets,
	importUserDataPresets,
	loadUserDataPresets,
	parseDataPresetArchive,
	saveUserDataPreset,
	updateUserDataPreset,
} from '../src/client/data-presets.ui.ts';
import { DuplicateRecordNameError, templateManagerEntries } from '../src/client/template-manager.ui.ts';
import { readPreviewStyleSource, readPreviewViewSource } from './view-source.helper.ts';

function memoryStorage(): StorageAdapter & { dump(): Map<string, string> } {
	const memory = new Map<string, string>();
	return { get: (key) => memory.get(key) ?? null, set: (key, value) => { memory.set(key, value); }, dump: () => memory };
}

const HERE = dirname(fileURLToPath(import.meta.url));
const html = readPreviewViewSource();
const app = readFileSync(join(HERE, '../src/application/studio-controller.service.ts'), 'utf8');
const dataFeature = readFileSync(join(HERE, '../src/features/data/data-feature.service.ts'), 'utf8');
const previewCommand = readFileSync(join(HERE, '../src/application/preview-command.service.ts'), 'utf8');
const projectionAdapter = readFileSync(join(HERE, '../src/client/projection-adapter.ui.ts'), 'utf8');
const css = readPreviewStyleSource();

describe('repeat panel wiring', () => {
	test('markup: explicit repeat controls, count input, data + template editors', () => {
		// The rendered preset overlay IDs are verified in the browser design suite.
		for (const id of ['repeatEnabled', 'repeatOrderSequential', 'repeatOrderInterleaved', 'repeatCount', 'repeatPreset', 'repeatData', 'repeatDataHl', 'repeatTemplate', 'repeatTemplateHl', 'dataEditorJson', 'dataEditorCallback', 'countField', 'dataFields', 'dataPresetPreview', 'projectionValidation', 'runProjection', 'dataDialog', 'dataPresetList', 'manageData', 'mediaFile', 'dataItemControls']) {
			expect(html).toContain(`id="${id}"`);
		}
		expect(html).toContain('data-i18n="dataSection">Data & Projections');
		expect(html).toMatch(/id="manageData"[^>]*data-ui-icon="template-save"|id="manageData"[^>]*>[\s\S]*?data-ui-icon="template-save"/);
		expect(html).not.toMatch(/id="repeatData" hidden/);
		expect(html).not.toMatch(/id="repeatTemplate" hidden/);
		expect(html).not.toContain('id="repeatMode"');
		expect(html.indexOf('id="repeatPreset"')).toBeLessThan(html.indexOf('id="manageData"'));
		expect(html.indexOf('id="manageData"')).toBeLessThan(html.indexOf('id="dataPresetPreview"'));
		expect(css).toContain('&__editors {');
		expect(css).toContain('grid-template-columns: 1fr;');
		expect(css).toContain('.data-editor-grid { display: grid; grid-template-columns: 1fr;');
		expect(html).toContain('value="sequential"');
		expect(html).toContain('value="interleaved"');
		expect(html).toContain('id="repeatCount" min="1" max={MAX_PREVIEW_REPEAT_COUNT}');
	});
	test('i18n en/es parity for every new repeat key', () => {
		for (const key of ['repeatOptionsLabel', 'repeatEnabled', 'repeatOrderLabel', 'repeatOrderSequential', 'repeatOrderInterleaved', 'repeatCountLabel', 'repeatDataLabel', 'repeatTemplateLabel', 'repeatPreset', 'repeatPresetCustom', 'dataPresetPreview', 'dataPresetUndefined', 'dataPresetAllAvailable', 'dataPresetCompatibleOnly', 'presetProductLabel', 'presetInvoiceLine', 'presetCatalogCard', 'presetEventBadge', 'presetDocumentSection', 'repeatDataHint', 'repeatInvalidCount', 'repeatTooManyPages', 'repeatBadData', 'repeatBadTemplate', 'repeatCancelled', 'projectionValidationPending', 'projectionValidationValid', 'projectionServerRunRequired', 'runProjection'] as const) {
			expect(key in STRINGS, `missing ${key}`).toBe(true);
			expect(STRINGS[key].en.length).toBeGreaterThan(2);
			expect(STRINGS[key].es.length).toBeGreaterThan(2);
		}
	});
	test('count and data modes dispatch to their repeat adapters', () => {
		expect(previewCommand).toContain("operation: 'repeat'");
		expect(previewCommand).toMatch(/repeat:\s*\{\s*count:\s*state\.repeatCount/);
		expect(previewCommand).toMatch(/largeRepeat\s*\?\s*\{\s*allowLargeOutput:\s*true\s*\}\s*:\s*\{\s*\}/);
		expect(previewCommand).toContain('resolveBrowserProjection(runtime');
		expect(previewCommand).toContain('resolveJobOnlyProjection({');
		expect(previewCommand).not.toContain('new Function(');
		expect(previewCommand).toContain('resolveMediaReferences(validation.data, this.dependencies.dataFeature.mediaAssets)');
		expect(projectionAdapter).toContain('pageSizeForItem(baseSize, item, index)');
		expect(previewCommand).toContain("operation: 'renderBatch'");
		// callback errors cancel with a friendly status, never a raw throw
		expect(previewCommand).toContain("'repeatCancelled',");
		expect(previewCommand).toContain("validation.reason === 'invalid-data' ? 'repeatBadData' : 'repeatBadTemplate'");
	});
	test('browser callbacks expand repeat data into an ordered render batch', () => {
		const job = resolveBrowserProjection('browser-js', {
			data: [{ title: 'First', size: 'Letter' }, { title: 'Second' }],
			baseDocument: { html: '<main></main>', size: 'A4' },
			asset: (reference) => 'local/' + reference,
			code: 'return { html: base.html.replace("</main>", index + ":" + item.title + ":" + asset("mark") + "</main>") };',
			repeatOrder: 'interleaved',
		});

		expect(job).toEqual({
			contractVersion: 0,
			operation: 'renderBatch',
			repeatOrder: 'interleaved',
			documents: [
				{ contractVersion: 0, operation: 'render', html: '<main>0:First:local/mark</main>', size: 'Letter' },
				{ contractVersion: 0, operation: 'render', html: '<main>1:Second:local/mark</main>', size: 'A4' },
			],
		});
	});

	test('mode visibility toggles + dropdown enhancement + themed panel styles', () => {
		expect(app).toContain('syncRepeatVisibility');
		expect(app).toContain('currentRepeatMode');
		expect(app).not.toContain('repeatModeSel');
		expect(app).toContain('summaryFeature.languageSelect, summaryFeature.modeSelect');
		expect(css).toContain('[hidden] { display: none !important; }');
		expect(css).toContain('.options-body');
		expect(css).toContain('.editor.compact');
	});
	test('Undefined data is edited in a separate modal draft and item dimensions are applied per document', () => {
		const manager = dataFeature.slice(dataFeature.indexOf('private selectDataPresetRecord'), dataFeature.indexOf('private syncDataEditors'));
		expect(manager).toContain('this.editorData.value = this.selectedSnapshot.dataJson');
		expect(manager).toContain('this.editorProjection.value = this.selectedSnapshot.callback');
		expect(manager).toContain("t('dataPresetUndefined', this.dependencies.language())");
		expect(manager).not.toContain('this.repeatData.value = this.selectedSnapshot.dataJson');
		expect(dataFeature).toContain('this.writeActualData(data)');
		expect(dataFeature).toContain('this.currentActualData()');
		expect(dataFeature).toContain('button.dataset.presetId = entry.id');
		expect(dataFeature).toContain("closest<HTMLButtonElement>('[data-preset-id]')");
		expect(dataFeature).toContain('this.selectDataPresetRecord(button.dataset.presetId)');
		expect(dataFeature).not.toContain('button.dataset.dataPresetId');
		expect(projectionAdapter).toContain('pageSizeForItem(baseSize, item, index)');
		expect(previewCommand).toContain('mediaAssetUrl(this.dependencies.dataFeature.mediaAssets, reference) ?? reference');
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

describe('portable data preset store', () => {
	test('filters presets by selected template while legacy unrestricted records remain global', () => {
		const presets = [
			...BUILTIN_DATA_PRESETS,
			{
				id: 'global-data',
				name: { en: 'Global data', es: 'Datos globales' },
				data: [{ name: 'Global' }],
				callback: 'return { html: item.name };',
			},
		];
		expect(compatibleDataPresets(presets, null).map((preset) => preset.id)).toHaveLength(presets.length);
		expect(compatibleDataPresets(presets, 'label').map((preset) => preset.id)).toEqual([
			'product-label', 'label-reserve', 'label-blend', 'label-edition', 'global-data',
		]);
		expect(compatibleDataPresets(presets, 'invoice').map((preset) => preset.id)).toEqual([
			'invoice-line', 'invoice-research', 'invoice-print', 'invoice-audit', 'global-data',
		]);
	});

	test('roundtrips named data and callback records, with Actual first and separate archives', () => {
		const storage = memoryStorage();
		expect(BUILTIN_DATA_PRESETS.length).toBeGreaterThanOrEqual(REPEAT_PRESETS.length + 57);
		expect(REPEAT_PRESETS.every((legacy) => BUILTIN_DATA_PRESETS.some((preset) => preset.id === legacy.id))).toBe(true);
		const created = saveUserDataPreset(storage, {
			name: { en: 'Campaign items', es: 'Elementos de campana' },
			data: [{ sku: 'A-1' }],
			callback: 'return { html: item.sku };',
		});
		expect(created.id.startsWith('data-')).toBe(true);
		expect(loadUserDataPresets(storage)).toHaveLength(1);
		expect(allDataPresets(storage)).toHaveLength(BUILTIN_DATA_PRESETS.length + 1);
		const entries = dataPresetManagerEntries({ data: created.data, callback: created.callback }, loadUserDataPresets(storage));
		expect(entries[0]!.kind).toBe('actual');
		expect(entries[0]!.id).toBe(ACTUAL_DATA_PRESET_ID);
		expect(entries[0]!.record.name).toEqual({ en: 'Undefined', es: 'Sin definir', fr: 'Non défini', pt: 'Por definir' });
		expect(entries.slice(1, 1 + BUILTIN_DATA_PRESETS.length).every((entry) => entry.kind === 'builtin')).toBe(true);
		expect(entries.at(-1)?.kind).toBe('saved');
		expect(entries).toHaveLength(BUILTIN_DATA_PRESETS.length + 2);
		const updated = updateUserDataPreset(storage, created.id, {
			name: { en: 'Renamed data', es: 'Datos renombrados' },
			data: [{ sku: 'B-2' }],
			callback: 'return { html: item.sku + index };',
			suggestedFor: ['invoice'],
		});
		expect(updated?.id).toBe(created.id);
		expect(dataPresetManagerEntries({ data: [], callback: '' }, loadUserDataPresets(storage), 'invoice').at(-1)?.id).toBe(created.id);
		expect(dataPresetManagerEntries({ data: [], callback: '' }, loadUserDataPresets(storage), 'label').some((entry) => entry.id === created.id)).toBe(false);
		const archiveText = exportUserDataPresets(storage);
		const archive = JSON.parse(archiveText) as { format: string; version: number; presets: unknown[] };
		expect(archive.format).toBe(DATA_PRESET_ARCHIVE_FORMAT);
		expect(archive.version).toBe(DATA_PRESET_ARCHIVE_VERSION);
		expect(archive.presets).toHaveLength(1);
		deleteUserDataPreset(storage, created.id);
		expect(loadUserDataPresets(storage)).toEqual([]);
	});

	test('rejects data archives above the 2 MB bounded import size', () => {
		expect(() => parseDataPresetArchive(' '.repeat(MAX_DATA_PRESET_ARCHIVE_BYTES + 1))).toThrow('exceeds 2 MB');
	});

	test('data names are Unicode- and case-insensitively unique unless overwrite is explicit', () => {
		const storage = memoryStorage();
		const original = saveUserDataPreset(storage, {
			name: { en: '  ＣＡＭＰＡＩＧＮ  ', es: '  ＣＡＭＰＡＩＧＮ  ' },
			data: [{ value: 1 }],
			callback: 'return item;',
		});
		expect(() => saveUserDataPreset(storage, {
			name: { en: BUILTIN_DATA_PRESETS[0]!.name.en.toUpperCase(), es: BUILTIN_DATA_PRESETS[0]!.name.en.toUpperCase() },
			data: [{ value: 0 }],
			callback: 'return item;',
		})).toThrow(DuplicateRecordNameError);
		expect(() => saveUserDataPreset(storage, {
			name: { en: 'campaign', es: 'CAMPAIGN' },
			data: [{ value: 2 }],
			callback: 'return index;',
		})).toThrow(DuplicateRecordNameError);
		const overwritten = saveUserDataPreset(storage, {
			name: { en: 'Campaign', es: 'campaign' },
			data: [{ value: 3 }],
			callback: 'return { index };',
		}, { overwrite: true });
		expect(overwritten.id).toBe(original.id);
		expect(loadUserDataPresets(storage)).toHaveLength(1);
		expect(loadUserDataPresets(storage)[0]!.data).toEqual([{ value: 3 }]);
	});

	test('imports without side effects and data records never mutate the template store', () => {
		const storage = memoryStorage();
		const template = saveUserExample(storage, {
			name: { en: 'Invoice template', es: 'Plantilla de factura' },
			html: '<main>invoice</main>',
			css: 'main{color:navy}',
			size: 'A4',
		});
		const templateBefore = loadUserExamples(storage);
		const source = memoryStorage();
		saveUserDataPreset(source, {
			name: { en: 'Invoice rows', es: 'Lineas de factura' },
			data: [{ total: 10 }],
			callback: 'return { html: item.total };',
		});
		const archive = exportUserDataPresets(source);
		expect(parseDataPresetArchive(archive)).toHaveLength(1);
		expect(loadUserDataPresets(storage)).toEqual([]);
		const withTemplateFields = JSON.parse(archive) as { presets: Record<string, unknown>[] };
		withTemplateFields.presets[0]!.html = '<main>must not leak</main>';
		withTemplateFields.presets[0]!.css = 'main{color:red}';
		expect(importUserDataPresets(storage, JSON.stringify(withTemplateFields))).toEqual({ imported: 1, skipped: 0 });
		const imported = loadUserDataPresets(storage)[0]!;
		expect('html' in imported).toBe(false);
		expect('css' in imported).toBe(false);
		updateUserDataPreset(storage, imported.id, {
			name: imported.name,
			data: [{ total: 20 }],
			callback: 'return { html: item.total * 2 };',
		});
		expect(loadUserExamples(storage)).toEqual(templateBefore);
		updateUserExample(storage, template.id, {
			name: template.name,
			html: '<main>updated template</main>',
			css: template.css,
			styleType: template.styleType,
			size: template.size,
		});
		expect(loadUserDataPresets(storage)[0]!.data).toEqual([{ total: 20 }]);
		expect(loadUserDataPresets(storage)[0]!.callback).toBe('return { html: item.total * 2 };');
		expect([...storage.dump().keys()].sort()).toEqual(['yampdf-data-presets', 'yampdf-examples']);
		deleteUserDataPreset(storage, imported.id);
		expect(loadUserExamples(storage)).toHaveLength(1);
	});

	test('roundtrips schema, help, image assignments and per-item sizes into a neutral job', async () => {
		const storage = memoryStorage();
		const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M8AAAQBAgDg4uQ0AAAAAElFTkSuQmCC'), (value) => value.charCodeAt(0));
		const image = await createMediaAsset('row.png', 'image/png', png, 'row-image');
		const rows = assignMediaAsset([
			{ title: 'Letter row', size: 'Letter' },
			{ title: 'Custom row', size: ['100mm', '50mm'] },
			{ title: 'Inherited row' },
		], 1, 'image', image);
		const record = saveUserDataPreset(storage, {
			name: { en: 'Measured rows', es: 'Filas medidas' },
			data: rows,
			callback: 'return { html: `<main>${item.title}</main>` };',
			schema: [{ field: 'title', type: 'string', required: true, label: { en: 'Title', es: 'Título' }, help: { en: 'Visible title', es: 'Título visible' } }, { field: 'size', type: 'page-size' }],
			help: { en: 'Rows may override the base page size.', es: 'Las filas pueden sobrescribir el tamaño base.' },
		} as never);
		expect((record as { schema?: unknown[] }).schema).toHaveLength(2);
		expect((record as { help?: unknown }).help).toEqual({
			en: 'Rows may override the base page size.',
			es: 'Las filas pueden sobrescribir el tamaño base.',
		});
		const restored = parseDataPresetArchive(exportUserDataPresets(storage))[0]! as typeof record & { schema: unknown[]; help: unknown };
		expect(restored.data).toEqual(rows);
		expect(restored.schema).toEqual((record as typeof restored).schema);
		expect(restored.help).toEqual((record as typeof restored).help);
		const job = resolveBrowserProjection('browser-ts', {
			data: restored.data,
			code: restored.callback,
			baseDocument: { html: '<main>base</main>', size: 'A4' },
		});
		expect(job.documents.map((document) => document.size)).toEqual(['Letter', ['100mm', '50mm'], 'A4']);
	});
});

describe('repeat and template intent models', () => {
	test('keeps one source render and preserves an exact repeat intent above the old cap', () => {
		const intent = buildRepeatRenderIntent({
			html: '<main>one base document</main>',
			styles: [{ type: 'css', content: '@page{size:A4;margin:0}' }],
			size: 'A4',
		}, 2001);
		expect(intent).toEqual({
			sourceDocuments: 1,
			coreRenders: 1,
			copiedPdfPages: 2001,
			job: {
				contractVersion: 0,
				operation: 'repeat',
				html: '<main>one base document</main>',
				styles: [{ type: 'css', content: '@page{size:A4;margin:0}' }],
				size: 'A4',
				repeat: { count: 2001 },
			},
		});
	});

	test('rejects invalid counts without building a substitute job', () => {
		const source = { html: '<main>one base document</main>', size: 'A4' };
		for (const count of [0, 12.9, Infinity, NaN, 200_000]) {
			expect(() => buildRepeatRenderIntent(source, count)).toThrow(RangeError);
		}
	});

	test('template manager excludes built-ins while the independent gallery retains every template', () => {
		const storage = memoryStorage();
		const saved = saveUserExample(storage, {
			name: { en: 'Personal', es: 'Personal' },
			html: '<main>personal</main>',
			css: 'main{color:black}',
			size: 'A4',
		});
		const gallery = allExamples(storage);
		expect(gallery.filter((example) => example.builtin)).toHaveLength(BUILTIN_TEMPLATE_IDS.length);
		const entries = templateManagerEntries({
			html: '<main>actual</main>', css: '', size: 'A4',
		}, gallery);
		expect(entries.map((entry) => entry.kind)).toEqual(['actual', 'saved']);
		expect(entries.map((entry) => entry.id)).toEqual(['actual', saved.id]);
		updateUserExample(storage, saved.id, { ...saved, name: { en: 'Updated', es: 'Actualizado' } });
		expect(loadUserExamples(storage)).toHaveLength(1);
	});
});

describe('live repeat render through the real core', () => {
	let server: PreviewServer | null = null;
	test('repeat count=3 produces a 3-page PDF (qpdf duplication, one render)', async () => {
		server = await createPreviewServer({ port: 0 });
		const job = {
			contractVersion: 0, operation: 'repeat',
			html: '<style>@page{size:100mm 50mm;margin:0}h1{font-size:12pt}</style><h1>label</h1>',
			size: ['100mm', '50mm'],
			repeat: { count: 3 },
		};
		const r = await fetch(`${server.url}/api/render`, { method: 'POST', headers: { 'content-type': 'application/json', origin: server.url }, body: JSON.stringify(job) });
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
