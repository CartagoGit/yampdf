import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import {
	documentProtectionMetadata,
	formatRenderDuration,
	groupPageMeasurements,
	type GenerationMetadata,
} from '../src/client/document-metrics.ui.ts';
import {
	DEFAULT_DOCUMENT_STATE,
	DocumentStateStore,
	MAX_PREVIEW_REPEAT_COUNT,
	editorSourceSha256,
	fingerprintDocument,
	isSupportedRepeatCount,
	migrateRepeatState,
	repeatModeForState,
} from '../src/client/document-state.model.ts';
import { normalizePageSize, pageSizeForItem } from '../src/client/page-size.ui.ts';
import { createNeutralPublicationIdentity } from '../src/client/publication-identity.model.ts';
import { DocumentFingerprintService } from '../src/domain/document-fingerprint.service.ts';
import { createDocumentPublicationModel } from '../src/domain/document-publication.model.ts';
import {
	compileBrowserTypeScriptProjection,
	resolveBrowserProjection,
	resolveJobOnlyProjection,
	validateProjectionDraft,
	validateServerProjection,
} from '../src/client/projection-adapter.ui.ts';

import { parseImageOptimization } from '../src/client/image-optimization.model.ts';

describe('preview document state', () => {
	test('image optimization is schema-bounded and participates in the final publication identity', () => {
		const store = new DocumentStateStore();
		expect(store.read().imageOptimization).toEqual({ mode: 'lossless' });
		const previous = store.capture();
		const policy = { mode: 'lossy', qualityPercent: 50 } as const;
		store.update({ imageOptimization: policy });
		expect(store.isCurrent(previous)).toBe(false);
		expect(store.read().imageOptimization).toEqual(policy);
		expect(store.read().imageOptimization).not.toBe(policy);
		for (const qualityPercent of [1, 50, 95, 100]) {
			expect(parseImageOptimization({ mode: 'lossy', qualityPercent })).toEqual({ mode: 'lossy', qualityPercent });
		}
		for (const qualityPercent of [0, 1.5, 101, undefined]) {
			expect(parseImageOptimization({ mode: 'lossy', qualityPercent })).toBe(null);
		}
		expect(parseImageOptimization({ mode: 'lossless', qualityPercent: 100 })).toBe(null);
	});

	test('browser and job-only batches retain the explicitly selected image policy on each document', () => {
		const options = {
			data: [{ title: 'One' }, { title: 'Two' }],
			code: "return { html: '<p>Projected</p>', imageOptimization: { mode: 'none' } };",
			baseDocument: { imageOptimization: { mode: 'lossy', qualityPercent: 50 } as const },
		};
		for (const job of [resolveBrowserProjection('browser-ts', options), resolveJobOnlyProjection(options)]) {
			expect(job.documents.map((document) => document.imageOptimization)).toEqual([
				options.baseDocument.imageOptimization, options.baseDocument.imageOptimization,
			]);
		}
	});

	test('fingerprints the same PDF and source identities only once and normalizes source keys', () => {
		let hashCalls = 0;
		const service = new DocumentFingerprintService((bytes) => {
			hashCalls++;
			return createHash('sha256').update(bytes).digest('hex');
		});
		const pdf = new Uint8Array([37, 80, 68, 70]);
		const source = { html: '<main>x</main>', styles: [{ type: 'css', content: 'main{}' }] };
		const first = service.publication(pdf, source);
		const second = service.publication(pdf, source);
		expect(second).toEqual(first);
		expect(hashCalls).toBe(2);

		const reordered = { styles: [{ type: 'css', content: 'main{}' }], html: '<main>x</main>' };
		const sourceFingerprint = service.fingerprintSource(reordered);
		expect(hashCalls).toBe(3);
		expect(sourceFingerprint).toBe(first.sourceSha256);
	});

	test('invalidates cached fingerprints when owned bytes or source objects mutate', () => {
		let hashCalls = 0;
		const service = new DocumentFingerprintService((bytes) => {
			hashCalls++;
			return createHash('sha256').update(bytes).digest('hex');
		});
		const pdf = new Uint8Array([37, 80, 68, 70]);
		const source: Record<string, unknown> = { html: '<main>x</main>', styles: [] };
		const first = service.publication(pdf, source);
		pdf[0] = 38;
		source.html = '<main>changed</main>';
		const second = service.publication(pdf, source);
		expect(hashCalls).toBe(4);
		expect(second.pdfSha256).not.toBe(first.pdfSha256);
		expect(second.sourceSha256).not.toBe(first.sourceSha256);
		service.publication(pdf, source);
		expect(hashCalls).toBe(4);
		expect(() => service.fingerprintSource({ unsupported: undefined })).toThrow(/unsupported value/);
	});

	test('creates an immutable publication model with exact fingerprints', () => {
		const model = createDocumentPublicationModel(
			'session-1-abc',
			1,
			createNeutralPublicationIdentity('publication-token'),
			{ pdfSha256: 'a'.repeat(64), sourceSha256: 'b'.repeat(64) },
		);
		expect(Object.isFrozen(model)).toBe(true);
		expect(model).toMatchObject({ publicationId: 'session-1-abc', revision: 1, pdfSha256: 'a'.repeat(64), sourceSha256: 'b'.repeat(64) });
	});

	test('normalizes repeat options from legacy operation values', () => {
		expect(migrateRepeatState({ operation: 'off', repeatCount: 3 })).toEqual({
			repeatEnabled: false,
			repeatCount: 3,
			repeatOrder: 'sequential',
			allowLargeOutput: false,
		});
		expect(migrateRepeatState({ operation: 'count', repeatCount: 0 })).toEqual({
			repeatEnabled: true,
			repeatCount: 0,
			repeatOrder: 'sequential',
			allowLargeOutput: false,
		});
		expect(migrateRepeatState({ repeatEnabled: true, repeatCount: 12, repeatOrder: 'interleaved' })).toEqual({
			repeatEnabled: true,
			repeatCount: 12,
			repeatOrder: 'interleaved',
			allowLargeOutput: false,
		});
	});

	test('derives single, count and data modes from one complete state', () => {
		const store = new DocumentStateStore({ repeatEnabled: false, dataJson: '[]', projection: '' });
		expect(repeatModeForState(store.read())).toBe('off');
		store.update({ repeatEnabled: true });
		expect(repeatModeForState(store.read())).toBe('count');
		store.update({ projection: 'return { html: item.html };', dataJson: '[{"html":"x"}]' });
		expect(repeatModeForState(store.read())).toBe('data');
	});

	test('returns immutable snapshots and advances one revision per mutation', () => {
		const store = new DocumentStateStore({ html: '<main>Initial</main>' });
		const before = store.read();
		store.update({ html: '<main>Changed</main>' });
		expect(before.html).toBe('<main>Initial</main>');
		expect(store.read().html).toBe('<main>Changed</main>');
		expect(store.version).toBe(1);
		expect(Object.isFrozen(store.read())).toBe(true);
	});

	test('derives template dirty state from the complete PDF-producing snapshot', () => {
		const store = new DocumentStateStore();
		store.applyTemplate('invoice', { html: '<main>Invoice</main>', css: 'main{color:navy}', size: 'A4' });
		expect(store.templateDirty).toBe(false);
		store.update({ css: 'main{color:red}' });
		expect(store.templateDirty).toBe(true);
		store.update({ livePreview: false });
		expect(store.templateDirty).toBe(true);
	});

	test('keeps template and data-preset dirty state independent', () => {
		const store = new DocumentStateStore();
		store.applyTemplate('catalog', {
			html: '<main>${item.name}</main>',
			dataJson: '[{"name":"A"}]',
			projection: 'return { html: `<p>${item.name}</p>` };',
			projectionRuntime: 'web-ts',
		});
		store.applyDataPreset('catalog-data', {
			dataJson: '[{"name":"A"}]',
			projection: 'return { html: `<p>${item.name}</p>` };',
			projectionRuntime: 'web-ts',
		});
		expect(store.templateDirty).toBe(false);
		expect(store.dataPresetDirty).toBe(false);
		store.update({ dataJson: '[{"name":"B"}]' });
		expect(store.dataPresetDirty).toBe(true);
		expect(store.templateDirty).toBe(true);
	});

	test('fingerprints distinguish the requested repeat count and relevant document fields', () => {
		const first = { ...DEFAULT_DOCUMENT_STATE, repeatCount: 1.2 };
		const second = { ...DEFAULT_DOCUMENT_STATE, repeatCount: 1.8 };
		expect(fingerprintDocument(first)).not.toBe(fingerprintDocument(second));
		expect(fingerprintDocument({ ...first, size: ['74mm', '52mm'] }))
			.not.toBe(fingerprintDocument(first));
	});

	test('invalidates a captured token as soon as newer input wins', () => {
		const store = new DocumentStateStore({ html: '<main>First</main>' });
		const firstRender = store.capture();
		store.update({ html: '<main>Second</main>' });
		const secondRender = store.capture();
		expect(store.isCurrent(firstRender)).toBe(false);
		expect(store.isCurrent(secondRender)).toBe(true);
	});

	test('rapid template selection leaves only the latest baseline current', () => {
		const store = new DocumentStateStore();
		store.applyTemplate('first', { html: '<main>First</main>' });
		const stale = store.capture();
		store.applyTemplate('second', { html: '<main>Second</main>' });
		expect(store.isCurrent(stale)).toBe(false);
		expect(store.read().templateId).toBe('second');
		expect(store.read().html).toBe('<main>Second</main>');
		expect(store.templateDirty).toBe(false);
	});

	test('groups displayed page dimensions into compact inclusive ranges without mutating source boxes', () => {
		const boxes = Array.from({ length: 205 }, (_, index) => index < 200
			? { w: 210.001, h: 297.001 }
			: index < 202
				? { w: 215.9, h: 279.4 }
				: { w: 210, h: 297 });
		const original = structuredClone(boxes);

		const grouped = groupPageMeasurements(boxes);

		expect(grouped.totalPages).toBe(205);
		expect(grouped.ranges.map((range) => ({
			label: range.label,
			pages: range.pageCount,
			widthMm: range.widthMm,
			heightMm: range.heightMm,
		}))).toEqual([
			{ label: { kind: 'range', firstPage: 1, lastPage: 200 }, pages: 200, widthMm: 210, heightMm: 297 },
			{ label: { kind: 'range', firstPage: 201, lastPage: 202 }, pages: 2, widthMm: 215.9, heightMm: 279.4 },
			{ label: { kind: 'range', firstPage: 203, lastPage: 205 }, pages: 3, widthMm: 210, heightMm: 297 },
		]);
		expect(boxes).toEqual(original);

		const repeated = Array.from({ length: 200 }, () => ({ w: 210, h: 297 }));
		expect(groupPageMeasurements(repeated).ranges).toHaveLength(1);
		const alternating = [
			{ w: 210, h: 297 },
			{ w: 210.004, h: 297.004 },
			{ w: 148, h: 210 },
			{ w: 148, h: 210 },
			{ w: 210, h: 297 },
		];
		expect(groupPageMeasurements(alternating).ranges.map((range) => [range.firstPage, range.lastPage]))
			.toEqual([[1, 2], [3, 4], [5, 5]]);
	});

	test('keeps document protection as explained tri-state metadata outside dimensions', () => {
		const protectedDocument = documentProtectionMetadata(true);
		const unprotectedDocument = documentProtectionMetadata(false);
		const unknownDocument = documentProtectionMetadata(undefined);

		expect(protectedDocument).toEqual({
			status: 'protected',
			labelKey: 'documentProtection',
			explanationKey: 'documentProtectionProtected',
			hasExplanation: true,
		});
		expect(unprotectedDocument.status).toBe('unprotected');
		expect(unprotectedDocument.explanationKey).toBe('documentProtectionUnprotected');
		expect(unknownDocument.status).toBe('unknown');
		expect(unknownDocument.explanationKey).toBe('documentProtectionUnknown');
		const range = groupPageMeasurements([{ w: 210, h: 297 }]).ranges[0]!;
		expect(Object.keys(range)).not.toContain('encrypted');
		expect(Object.keys(range)).not.toContain('documentProtection');
	});

	test('formats render elapsed time without localized prose', () => {
		expect(formatRenderDuration(0)).toBe('0 ms');
		expect(formatRenderDuration(999)).toBe('999 ms');
		expect(formatRenderDuration(1000)).toBe('1 s');
		expect(formatRenderDuration(12_340)).toBe('12.34 s');
		expect(formatRenderDuration(60_000)).toBe('1 min');
	});

	test('preserves imported and edited repeat counts and diagnoses invalid requests', () => {
		expect(MAX_PREVIEW_REPEAT_COUNT).toBe(100_000);
		expect(migrateRepeatState({}).repeatCount).toBe(1);
		expect(migrateRepeatState({ repeatCount: '2001' }).repeatCount).toBe(2001);
		const state = new DocumentStateStore();
		const fingerprints = new Set<string>();
		const counts = [0, 1, 2000, 2001, 12.9, MAX_PREVIEW_REPEAT_COUNT, 200_000, NaN, Infinity, -Infinity];
		for (const count of counts) {
			expect(migrateRepeatState({ repeatCount: count }).repeatCount).toBe(count);
			const previous = state.capture();
			expect(state.update({ repeatCount: count }).repeatCount).toBe(count);
			expect(state.isCurrent(previous)).toBe(false);
			fingerprints.add(state.capture().fingerprint);
		}
		expect(fingerprints.size).toBe(counts.length);
		expect(counts.filter(isSupportedRepeatCount)).toEqual([1, 2000, 2001, MAX_PREVIEW_REPEAT_COUNT]);
	});

	test('resolves only valid item page sizes and otherwise inherits the default', () => {
		const defaultSize = 'A4' as const;
		expect(pageSizeForItem(defaultSize, { size: 'Letter' })).toBe('Letter');
		expect(pageSizeForItem(defaultSize, { size: 'css' }, 3)).toBe('css');
		expect(pageSizeForItem(defaultSize, { size: ['74mm', '52mm'] })).toEqual(['74mm', '52mm']);
		expect(normalizePageSize('74mm 52mm')).toEqual(['74mm', '52mm']);
		expect(normalizePageSize('100x50')).toEqual(['100mm', '50mm']);
		expect(pageSizeForItem(defaultSize, {})).toBe(defaultSize);
		expect(pageSizeForItem(defaultSize, { size: '' })).toBe(defaultSize);
		expect(pageSizeForItem(defaultSize, { size: '   ' })).toBe(defaultSize);
		expect(pageSizeForItem(defaultSize, { size: ['74mm'] })).toBe(defaultSize);
		expect(pageSizeForItem(defaultSize, { size: ['0mm', '52mm'] })).toBe(defaultSize);
		expect(pageSizeForItem(defaultSize, { size: ['74mm', 52] })).toBe(defaultSize);
		expect(pageSizeForItem(defaultSize, { size: 'javascript:' })).toBe(defaultSize);
	});

	test('normalizes item page sizes in browser and job-only neutral jobs', () => {
		const baseDocument = { html: '<main>Base</main>', size: 'A4' as const };
		const data = [
			{ size: 'javascript:' },
			{ size: [] },
			{ size: ['0mm', '52mm'] },
			{ size: '100x50' },
			{ size: 'A4' },
		];
		const expectedSizes: Array<string | [string, string]> = [
			'A4', 'A4', 'A4', ['100mm', '50mm'], 'A4',
		];
		const browser = resolveBrowserProjection('browser-ts', {
			data,
			code: 'return { html: `<main>${index}</main>` };',
			baseDocument,
		});
		const jobOnly = resolveJobOnlyProjection({
			data,
			code: 'unused',
			baseDocument,
		});

		expect(browser.documents.map((document) => document.size)).toEqual(expectedSizes);
		expect(jobOnly.documents.map((document) => document.size)).toEqual(expectedSizes);
	});

test('keeps projected rows and their nested input values independent', () => {
	const baseDocument = {
		html: '<main>Base</main>',
		size: 'A4',
		styles: [{ type: 'css', content: 'main{color:navy}' }],
	};
	const sharedStyles = [{ type: 'css', content: 'main{color:blue}' }];
	const data = [
		{ label: 'First', size: 'A5', styles: sharedStyles },
		{ label: 'Second', size: 'Letter', styles: sharedStyles },
	];
	const code = `
		base.html = '<main>Unexpected</main>';
		base.styles[0].content = 'main{color:orange}';
		item.size = 'A3';
		if (index === 1) item.styles[0].content = 'main{color:green}';
		return { html: base.html.replace('Base', item.label), styles: item.styles };
	`;

	expect(validateProjectionDraft('browser-js', '[]', code).ok).toBe(true);
	const job = resolveBrowserProjection('browser-js', { data, code, baseDocument });
	sharedStyles[0]!.content = 'main{color:red}';

	expect(job.documents.map(({ html, size, styles }) => ({ html, size, styles }))).toEqual([
		{ html: '<main>First</main>', size: 'A5', styles: [{ type: 'css', content: 'main{color:blue}' }] },
		{ html: '<main>Second</main>', size: 'Letter', styles: [{ type: 'css', content: 'main{color:green}' }] },
	]);
	expect(data.map(({ size }) => size)).toEqual(['A5', 'Letter']);
	expect(baseDocument.html).toBe('<main>Base</main>');
	expect(baseDocument.styles[0]?.content).toBe('main{color:navy}');
	});

test('leaves TypeScript syntax checks to the authoritative server compiler', () => {
	const source = 'const html: string = base.html; return { html };';
	expect(validateProjectionDraft('server-ts', '[{}]', source)).toEqual({ ok: true, data: [{}] });
	expect(validateProjectionDraft('browser-ts', '[{}]', source)).toEqual({ ok: true, data: [{}] });
	expect(validateProjectionDraft('server-js', '[{}]', source)).toMatchObject({ ok: false, reason: 'invalid-projection' });
});

	test('a late cancelled compiler response cannot replace the current authored TypeScript or cached JavaScript', async () => {
		const oldSource = 'const heading: string = "Old"; return { html: heading };';
		const source = 'const heading: string = "Current"; return { html: heading };';
		const javascript = 'const heading = "Current"; return { html: heading };';
		const store = new DocumentStateStore({ projection: oldSource });
		const oldToken = store.capture();
		const originalFetch = globalThis.fetch;
		const oldResponse = Promise.withResolvers<Response>();
		const controller = new AbortController();
		let requests = 0;
		globalThis.fetch = Object.assign(() => {
			requests++;
			return requests === 1 ? oldResponse.promise : Promise.resolve(Response.json({ ok: true, runtime: 'browser-ts', javascript }));
		}, originalFetch);
		try {
			const oldCompilation = compileBrowserTypeScriptProjection(oldSource, controller.signal);
			store.update({ projection: source });
			controller.abort();
			expect(await compileBrowserTypeScriptProjection(source)).toBe(javascript);
			oldResponse.resolve(Response.json({ ok: true, runtime: 'browser-ts', javascript: 'return { html: "Old" };' }));
			await expect(oldCompilation).rejects.toHaveProperty('name', 'AbortError');
			expect(await compileBrowserTypeScriptProjection(source)).toBe(javascript);
			expect(requests).toBe(2);
			expect(store.isCurrent(oldToken)).toBe(false);
			expect(store.read().projection).toBe(source);
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test('projection validation preserves cancellation while reading a response body', async () => {
		const originalFetch = globalThis.fetch;
		const response = Response.json({ ok: true });
		response.json = () => Promise.reject(new DOMException('Cancelled body', 'AbortError'));
		globalThis.fetch = Object.assign(() => Promise.resolve(response), originalFetch);
		try {
			await expect(validateServerProjection('server-ts', 'return item;')).rejects.toHaveProperty('name', 'AbortError');
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	test('a restored final keeps its own export metadata until its source matches the editor', async () => {
		const finalHtml = '<main>Previous final</main>';
		const draftHtml = '<main>Current draft</main>';
		const published = new DocumentStateStore({ html: finalHtml });
		const digest = await editorSourceSha256(published.capture());
		expect(digest).toMatch(/^[a-f0-9]{64}$/u);

		const reloaded = new DocumentStateStore({ html: draftHtml });
		const draftToken = reloaded.capture();
		expect(await editorSourceSha256(draftToken)).not.toBe(digest);
		const session = {
			neutralJob: { operation: 'render', html: finalHtml },
			selectedStyleSource: null,
			generation: {
				byteLength: 12_345,
				humanByteLength: '12.1 KB',
				renderDurationMs: 200,
				publicationId: 'original-publication',
				sessionRevision: 4,
			},
		};
		const previous = reloaded.restoreFinal(null, session);
		expect(previous.revision).toBeNull();
		expect(previous.generation.revision).toBeNull();
		expect(reloaded.read().html).toBe(draftHtml);
		expect(reloaded.hasFinalFor(draftToken)).toBe(false);
		expect(reloaded.readFinal()?.neutralJob).toEqual(session.neutralJob);
		expect(reloaded.readFinal()?.generation.publicationId).toBe('original-publication');

		reloaded.update({ html: finalHtml });
		const matchingToken = reloaded.capture();
		expect(await editorSourceSha256(matchingToken)).toBe(digest);
		expect(reloaded.restoreFinal(matchingToken, session).revision).toBe(matchingToken.revision);
		expect(reloaded.hasFinalFor(matchingToken)).toBe(true);

		reloaded.update({ html: draftHtml });
		expect(reloaded.restoreFinal(matchingToken, session).revision).toBeNull();
		expect(reloaded.hasFinalFor(reloaded.capture())).toBe(false);
	});

	test('publishes final metadata once and rejects stale revisions without allowing draft mutation', () => {
		const store = new DocumentStateStore({ html: '<main>Final source</main>' });
		const token = store.capture();
		const generation: GenerationMetadata = {
			byteLength: 12_345,
			humanByteLength: '12.1 KB',
			renderDurationMs: 1234,
			revision: token.revision,
			publicationId: 'final-0',
		};
		const selectedStyleSource = { language: 'less' as const, content: '@ink: #123456; main { color: @ink; }' };
		const publication = {
			neutralJob: {
				contractVersion: 0,
				operation: 'render',
				styles: [{ type: 'css', content: 'main { color: #123456; }' }],
			},
			selectedStyleSource,
			generation,
		};

		const published = store.publishFinal(token, publication);
		expect(published?.generation).toEqual(generation);
		expect(published?.revision).toBe(token.revision);
		expect(published?.selectedStyleSource).toEqual(selectedStyleSource);
		expect((published?.neutralJob as { styles: { type: string; content: string }[] }).styles).toEqual([
			{ type: 'css', content: 'main { color: #123456; }' },
		]);
		expect(published?.selectedStyleSource).not.toBe(selectedStyleSource);
		expect(Object.isFrozen(published?.selectedStyleSource)).toBe(true);
		selectedStyleSource.content = 'mutated after render';
		expect(store.readFinal()?.selectedStyleSource?.content).toBe('@ink: #123456; main { color: @ink; }');
		expect(store.publishFinal(token, {
			...publication,
			generation: { ...generation, publicationId: 'replacement' },
		})?.generation.publicationId).toBe('final-0');

		store.update({ html: '<main>New draft</main>' });
		expect(store.publishFinal(token, publication)).toBeNull();
		expect(store.readFinal()?.generation).toEqual(generation);
		expect(store.readFinal()?.neutralJob).toEqual(publication.neutralJob);
		expect(store.readFinal()?.selectedStyleSource?.content).toBe('@ink: #123456; main { color: @ink; }');
	});
});
