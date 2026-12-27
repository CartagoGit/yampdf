// S4 — PDF reader experience: fullscreen viewer + zoom controls, inline
// export route for the real browser PDF viewer / download, and a gallery
// with multi-page documents, a multi-label sheet and mixed page sizes.
// Pure-module + static audits + live-server route tests (no engine needed
// for the 400 paths; the rendered path is covered by preview.spec.ts).
import { describe, test, expect, afterAll } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GlobalWorkerOptions } from 'pdfjs-dist/build/pdf.mjs';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { BUILTIN_EXAMPLES, allExamples, loadUserExamples, saveUserExample, type StorageAdapter } from '../src/client/examples.ui.ts';
import { DocumentStateStore } from '../src/client/document-state.model.ts';
import { TemplateFeatureService } from '../src/features/templates/template-feature.service.ts';
import { PdfViewerComponent } from '../src/client/components/pdf-viewer.component.tsx';
import {
	PDF_VIEWER_MAX_TRACK_HEIGHT,
	PdfViewerLayout,
	PdfViewerScrollTrack,
} from '../src/client/components/pdf-viewer-layout.helper.ts';
import {
	BoundedLruPageCache,
	MAX_CACHED_PDF_PAGES,
	MAX_PDF_RASTER_PIXELS_PER_PAGE,
	MAX_PDF_RASTER_PIXELS_TOTAL,
	NATIVE_PDF_CSS_SCALE,
	adaptivePdfRasterBudget,
	boundPdfRasterScales,
	calculateFitZoom,
	calculatePdfPageScales,
	calculatePdfScaleAtZoom,
	destroyPdfRenderCache,
	inspectUploadPageCount,
	pagePlaceholderHeight,
	pdfDocumentCacheKey,
	pdfBytesSha256,
	renderPdfPageWindow,
	visiblePageNumbers,
} from '../src/client/pdfview.ui.ts';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';
import { readPreviewStyleSource, readPreviewViewSource } from './view-source.helper.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const html = readPreviewViewSource();
const app = readFileSync(join(HERE, '../src/application/studio-controller.service.ts'), 'utf8');
const css = readPreviewStyleSource();
const pdfview = readFileSync(join(HERE, '../src/client/pdfview.ui.ts'), 'utf8');
const pdfViewerController = readFileSync(join(HERE, '../src/client/components/pdf-viewer.controller.ts'), 'utf8');
const viewerProgressComponent = readFileSync(join(HERE, '../src/client/components/viewer-progress.component.tsx'), 'utf8');
const i18n = readFileSync(join(HERE, '../src/client/i18n.ui.ts'), 'utf8');

test('renaming a saved template preserves its sources and the active draft', async () => {
	const records = new Map<string, string>();
	const storage: StorageAdapter = {
		get: (key) => records.get(key) ?? null,
		set: (key, value) => { records.set(key, value); },
	};
	const active = saveUserExample(storage, { name: { en: 'Working labels', es: 'Etiquetas de trabajo' }, html: '<p>A</p>', css: '', size: 'A4' });
	const saved = saveUserExample(storage, { name: { en: 'Shipping labels', es: 'Etiquetas de envío' }, html: '<p>B</p>', css: '', size: 'A4' });
	const state = new DocumentStateStore();
	state.applyTemplate(active.id, { html: active.html });
	state.update({ html: '<p>Draft A</p>', dataJson: '[{"item":"draft"}]' });
	const draft = state.read();
	const saveTemplate = Reflect.get(TemplateFeatureService.prototype, 'saveTemplate');
	const loadedIds: string[] = [];
	const context = {
		name: { value: 'Renamed shipping labels' },
		editingId: saved.id as string | null,
		selectedId: saved.id,
		selectedSnapshot: { ...saved, dataJson: draft.dataJson },
		overwrite: { checked: false },
		examples: { value: active.id },
		dialog: { close() {} },
		fillExamples() {},
		async loadExample(id: string) { loadedIds.push(id); },
		dependencies: {
			storage,
			documentState: state,
			documentStatePatch: () => draft,
			language: () => 'en',
			renderTemplateIdentity() {},
			syncDropdowns() {},
			setStatus() {},
		},
	};

	saveTemplate.call(context);
	expect(loadUserExamples(storage).find(({ id }) => id === saved.id)).toEqual({
		...saved, name: { en: 'Renamed shipping labels', es: 'Renamed shipping labels' },
	});
	expect(state.read()).toEqual(draft);
	expect(state.templateDirty).toBe(true);
	expect(context.examples.value).toBe(active.id);
	expect(loadedIds).toEqual([]);

	await Reflect.get(TemplateFeatureService.prototype, 'loadSelectedTemplate').call(context);
	expect(loadedIds).toEqual([saved.id]);

	context.editingId = null;
	context.name.value = 'New draft template';
	context.selectedSnapshot = { ...active, html: draft.html, dataJson: draft.dataJson };
	saveTemplate.call(context);
	const created = loadUserExamples(storage).find(({ name }) => name.en === 'New draft template');
	if (!created) throw new Error('Saving the current draft did not create its template');
	expect(created.html).toBe(draft.html);
	expect(state.read().templateId).toBe(created.id);
	expect(context.examples.value).toBe(created.id);
	expect(state.templateDirty).toBe(false);
});

describe('bounded PDF virtualization', () => {
	test('a 2000-page document keeps a complete ordered window of at most seven pages', () => {
		const middle = visiblePageNumbers(2000, 1337);
		const start = visiblePageNumbers(2000, -100);
		const end = visiblePageNumbers(2000, 100_000);
		expect(middle).toEqual([1334, 1335, 1336, 1337, 1338, 1339, 1340]);
		expect(start).toEqual([1, 2, 3, 4, 5, 6, 7]);
		expect(end).toEqual([1994, 1995, 1996, 1997, 1998, 1999, 2000]);
		for (const window of [middle, start, end]) {
			expect(window.length).toBeLessThanOrEqual(7);
			expect(new Set(window).size).toBe(window.length);
			expect(window.every((page, index) => index === 0 || page === window[index - 1]! + 1)).toBe(true);
		}
		expect(visiblePageNumbers(0, 1)).toEqual([]);
		expect(visiblePageNumbers(Number.NaN, Number.NaN)).toEqual([]);
		expect(visiblePageNumbers(3, 2, 1000)).toEqual([1, 2, 3]);
	});

	test('placeholder geometry preserves PDF content scale and optional chrome', () => {
		const bounds = { width: 612, height: 792 };
		expect(pagePlaceholderHeight(bounds, NATIVE_PDF_CSS_SCALE)).toBeCloseTo(1056, 6);
		expect(pagePlaceholderHeight(bounds, 1, { labelHeightPx: 18, gapPx: 16 })).toBeCloseTo(826, 6);
	});

	test('PDF loading is lazy and exposes a selective page-window renderer', () => {
		expect(pdfview).toContain('new BoundedLruPageCache<Promise<PDFPageProxy>>');
		expect(pdfview).not.toMatch(/Promise\.all\(\s*Array\.from\(\{ length: doc\.numPages \}.*?doc\.getPage/s);
		expect(pdfview).toContain('export async function renderPdfPageWindow');
		expect(pdfview).toMatch(/pageNumber[,:]/);
		expect(pdfview).toContain('renderTask.cancel()');
	});

	test('the viewer supplies physical viewport, device class, and active/idle state to the raster policy', () => {
		expect(pdfViewerController).toContain('adaptivePdfRasterBudget({');
		expect(pdfViewerController).toContain('viewportWidthCssPx: this.viewer.clientWidth');
		expect(pdfViewerController).toContain('viewportHeightCssPx: this.viewer.clientHeight');
		expect(pdfViewerController).toContain('devicePixelRatio: window.devicePixelRatio');
		expect(pdfViewerController).toContain('deviceMemoryGiB');
		expect(pdfViewerController).toContain("this.lastInteractionAt !== null");
		expect(pdfViewerController).toContain('scheduleIdleRasterRender');
		expect(pdfview).toContain('normalized.rasterBudget');
	});

	test('equal revision and byte length still distinguish different PDF bytes', async () => {
		const left = new Uint8Array([1, 2, 3, 4]).buffer;
		const right = new Uint8Array([4, 3, 2, 1]).buffer;
		const leftKey = await pdfDocumentCacheKey(left, 7, 'session-same');
		const rightKey = await pdfDocumentCacheKey(right, 7, 'session-same');
		expect(left.byteLength).toBe(right.byteLength);
		expect(leftKey).not.toBe(rightKey);
		expect(await pdfDocumentCacheKey(left.slice(0), 7, 'session-same')).toBe(leftKey);
	});

	test('verified publication digest avoids a viewer cache re-hash while unverified bytes use the safe fallback', async () => {
		const bytes = new Uint8Array([9, 8, 7, 6]).buffer;
		const verifiedDigest = await pdfBytesSha256(bytes);
		const subtle = globalThis.crypto.subtle;
		const originalDigest = subtle.digest.bind(subtle);
		const originalDescriptor = Object.getOwnPropertyDescriptor(subtle, 'digest');
		let digestCalls = 0;
		Object.defineProperty(subtle, 'digest', {
			configurable: true,
			value: (algorithm: AlgorithmIdentifier, data: BufferSource) => {
				digestCalls++;
				return originalDigest(algorithm, data);
			},
		});
		try {
			const verifiedKey = await pdfDocumentCacheKey(bytes, 4, 'session-verified', verifiedDigest);
			expect(verifiedKey.endsWith(`:${verifiedDigest}`)).toBe(true);
			expect(digestCalls).toBe(0);
			await pdfDocumentCacheKey(bytes, 4, 'unverified');
			expect(digestCalls).toBe(1);
		} finally {
			if (originalDescriptor) Object.defineProperty(subtle, 'digest', originalDescriptor);
			else delete (subtle as unknown as { digest?: SubtleCrypto['digest'] }).digest;
		}
	});

	test('an unverified PDF digest cannot complete cache-key admission after its render is cancelled', async () => {
		const bytes = new Uint8Array([37, 80, 68, 70, 45, 99, 97, 110, 99, 101, 108]).buffer;
		const subtle = globalThis.crypto.subtle;
		const originalDigest = subtle.digest.bind(subtle);
		const originalDescriptor = Object.getOwnPropertyDescriptor(subtle, 'digest');
		let releaseDigest!: () => void;
		let digestStarted!: () => void;
		const started = new Promise<void>((resolve) => { digestStarted = resolve; });
		Object.defineProperty(subtle, 'digest', {
			configurable: true,
			value: async (algorithm: AlgorithmIdentifier, data: BufferSource) => {
				digestStarted();
				await new Promise<void>((resolve) => { releaseDigest = resolve; });
				return originalDigest(algorithm, data);
			},
		});
		const controller = new AbortController();
		try {
			const key = pdfDocumentCacheKey(bytes, 9, 'cancelled-draft', undefined, controller.signal);
			await started;
			controller.abort();
			releaseDigest();
			await expect(key).rejects.toMatchObject({ name: 'AbortError' });
		} finally {
			if (originalDescriptor) Object.defineProperty(subtle, 'digest', originalDescriptor);
			else delete (subtle as unknown as { digest?: SubtleCrypto['digest'] }).digest;
		}
	});

	test('replacing a PDF during active interaction schedules a fresh idle raster pass', () => {
		expect(pdfViewerController).toMatch(/setPdf\([\s\S]*?scheduleIdleRasterRender\(\)/u);
		expect(pdfViewerController).toContain('this.lastInteractionAt !== null');
	});

	test('page proxy retention is bounded and least-recent access order is real', () => {
		const cache = new BoundedLruPageCache<string>(3);
		cache.set(1, 'one');
		cache.set(2, 'two');
		cache.set(3, 'three');
		expect(cache.get(1)).toBe('one');
		cache.set(4, 'four');
		expect(cache.keys()).toEqual([3, 1, 4]);
		expect(cache.has(2)).toBe(false);
		const production = new BoundedLruPageCache<string>();
		for (let page = 1; page <= 2000; page++) production.set(page, String(page));
		expect(production.size).toBe(MAX_CACHED_PDF_PAGES);
		expect(production.keys()[0]).toBe(2001 - MAX_CACHED_PDF_PAGES);
		expect(production.has(1)).toBe(false);
	});

	test('intrinsic raster pixels are bounded without changing the truthful CSS scale', () => {
		const page = { width: 612, height: 792 };
		const bounds = Array.from({ length: 9 }, () => page);
		const layoutScale = calculatePdfScaleAtZoom(page, 8);
		const raster = boundPdfRasterScales(bounds, bounds.map(() => layoutScale));
		const pixels = raster.reduce((sum, scale, index) => sum + bounds[index]!.width * bounds[index]!.height * scale * scale, 0);
		expect(layoutScale).toBeCloseTo(NATIVE_PDF_CSS_SCALE * 8, 12);
		expect(raster.every((scale) => bounds[0]!.width * bounds[0]!.height * scale * scale <= MAX_PDF_RASTER_PIXELS_PER_PAGE)).toBe(true);
		expect(pixels).toBeLessThanOrEqual(MAX_PDF_RASTER_PIXELS_TOTAL + 1);
		expect(raster[0]).toBeLessThan(layoutScale);
	});

	test('adaptive raster budgets use physical viewport, device memory, and active versus idle state within hard ceilings', () => {
		const input = { viewportWidthCssPx: 390, viewportHeightCssPx: 844, devicePixelRatio: 2, deviceMemoryGiB: 2 } as const;
		const activeLow = adaptivePdfRasterBudget({ ...input, interaction: 'active' });
		const idleLow = adaptivePdfRasterBudget({ ...input, interaction: 'idle' });
		const idleHigh = adaptivePdfRasterBudget({ ...input, deviceMemoryGiB: 8, interaction: 'idle' });
		const lowerPhysicalSurface = adaptivePdfRasterBudget({
			...input,
			viewportWidthCssPx: 390,
			viewportHeightCssPx: 844,
			devicePixelRatio: 1,
			deviceMemoryGiB: 8,
			interaction: 'idle',
		});
		expect(activeLow.totalPixels).toBeLessThan(idleLow.totalPixels);
		expect(idleHigh.totalPixels).toBeGreaterThan(idleLow.totalPixels);
		expect(lowerPhysicalSurface.totalPixels).toBeLessThan(idleHigh.totalPixels);
		for (const budget of [activeLow, idleLow, idleHigh, lowerPhysicalSurface]) {
			expect(budget.perPagePixels).toBeLessThanOrEqual(MAX_PDF_RASTER_PIXELS_PER_PAGE);
			expect(budget.totalPixels).toBeLessThanOrEqual(MAX_PDF_RASTER_PIXELS_TOTAL);
			expect(budget.perPagePixels).toBeLessThanOrEqual(budget.totalPixels);
		}
	});
});

describe('truthful PDF scale model', () => {
	test('document fit includes one label per page, inter-page gaps, and one-pixel surfaces', () => {
		const fallback = { width: 612, height: 792 };
		const spacing = { labelHeight: 18, gap: 16 };
		const viewport = { width: 816, height: 600 };
		const single = new PdfViewerLayout({ pageCount: 1, fallback, ...spacing, pixelsPerPoint: 1 });
		expect(single.fitPixelsPerPoint(viewport, 0.0001, 8)).toBeCloseTo((600 - 18) / 792, 9);

		const mixed = {
			pageCount: 3, fallback, ...spacing,
			measurements: [
				{ page: 2, width: 1000, height: 1 },
				{ page: 3, width: 520, height: 740 },
			],
		};
		const layout = new PdfViewerLayout({ ...mixed, pixelsPerPoint: 1 });
		const fit = layout.fitPixelsPerPoint(viewport, 0.0001, 8);
		const fitted = new PdfViewerLayout({ ...mixed, pixelsPerPoint: fit });
		expect(fit).toBeCloseTo((600 - 3 * 18 - 2 * 16 - 1) / (792 + 740), 9);
		expect(fitted.height).toBeCloseTo(viewport.height, 8);
		expect(fitted.surfaceSize(2).height).toBe(1);
		expect(layout.fitPixelsPerPoint({ ...viewport, width: 200 }, 0.0001, 8)).toBe(0.2);
	});

	test('a document that cannot fit stays at minimum scale and retains a reachable last page', () => {
		const viewport = { width: 816, height: 600 };
		const options = { pageCount: 400_000, fallback: { width: 612, height: 792 }, labelHeight: 18, gap: 16 };
		const layout = new PdfViewerLayout({ ...options, pixelsPerPoint: 1 });
		const minimum = 0.0001 * NATIVE_PDF_CSS_SCALE;
		const fit = layout.fitPixelsPerPoint(viewport, minimum, 8);
		expect(fit).toBe(minimum);

		const fitted = new PdfViewerLayout({ ...options, pixelsPerPoint: fit });
		const track = new PdfViewerScrollTrack(fitted.height, viewport.height);
		expect(track.height).toBe(PDF_VIEWER_MAX_TRACK_HEIGHT);
		expect(fitted.visibleRange(track.toLogical(track.physicalMaximum), viewport.height)?.last).toBe(options.pageCount);
	});

	const page = { width: 612, height: 792 };

	test('100 percent uses real 96 DPI CSS pixels, independent of fit mode', () => {
		expect(NATIVE_PDF_CSS_SCALE).toBeCloseTo(96 / 72, 12);
		expect(calculatePdfScaleAtZoom(page, 1)).toBeCloseTo(96 / 72, 12);
		expect(page.width * calculatePdfScaleAtZoom(page, 1)).toBeCloseTo(816, 6);
		expect(page.height * calculatePdfScaleAtZoom(page, 1)).toBeCloseTo(1056, 6);
	});

	test('fit commands return one-shot zoom ratios while compatibility scales remain available', () => {
		const pages = [{ width: 612, height: 792 }, { width: 420, height: 595 }];
		const viewport = { width: 816, height: 793 };
		const fitWidth = calculateFitZoom(pages, 'width', viewport, 1);
		const fitPage = calculateFitZoom(pages, 'page-height', viewport, 2);
		const fitDocument = calculateFitZoom(pages, 'document-height', viewport, 1);
		expect(fitWidth).toBeCloseTo(1, 6);
		expect(pages[1]!.height * calculatePdfScaleAtZoom(pages[1]!, fitPage)).toBeCloseTo(793, 6);
		expect((pages[0]!.height + pages[1]!.height) * calculatePdfScaleAtZoom(pages[0]!, fitDocument)).toBeCloseTo(793, 6);
		expect(calculatePdfPageScales(pages, { maxWidthPx: 500, maxHeightPx: 600, fitMode: 'width' }).length).toBe(2);
	});

	test('document fit remains truthful below the old floor and zoom can reset or move from it', () => {
		const pages = Array.from({ length: 2000 }, () => ({ width: 612, height: 792 }));
		const documentZoom = calculateFitZoom(pages, 'document-height', { width: 816, height: 600 }, 1500);
		const renderedScale = calculatePdfScaleAtZoom(pages[0]!, documentZoom);
		expect(documentZoom).toBeGreaterThan(0);
		expect(documentZoom).toBeLessThan(0.02);
		expect(renderedScale * pages[0]!.height * pages.length).toBeCloseTo(600, 3);
		expect(calculatePdfScaleAtZoom(pages[0]!, documentZoom / 2)).toBeLessThan(renderedScale);
		expect(calculatePdfScaleAtZoom(pages[0]!, documentZoom * 2)).toBeGreaterThan(renderedScale);
		expect(calculatePdfScaleAtZoom(pages[0]!, 1)).toBeCloseTo(NATIVE_PDF_CSS_SCALE, 12);
	});
});

describe('reader toolbar: zoom + fullscreen + export', () => {
	test('toolbar wires one-shot fit, direct 100 percent, page jump, fullscreen, open and download', () => {
		const viewerMarkup = render(h(PdfViewerComponent, {}));
		for (const id of ['zoomOut', 'zoomIn', 'fitWidth', 'fitPageHeight', 'fitAllPages', 'resetView', 'zoomLevel', 'pageJump', 'pageJumpTotal', 'fullscreen', 'openPdf', 'downloadPdf']) {
			expect(viewerMarkup).toContain(`id="${id}"`);
		}
		const pageJump = viewerMarkup.match(/<input(?=[^>]*id="pageJump")(?=[^>]*type="number")(?=[^>]*disabled)[^>]*>/)?.[0];
		expect(pageJump).toBeDefined();
		const zoomInput = viewerMarkup.match(/<input(?=[^>]*id="zoomLevel")(?=[^>]*data-command="zoom-set")(?=[^>]*type="text")(?=[^>]*inputmode="decimal")(?=[^>]*disabled)[^>]*>/)?.[0];
		expect(zoomInput).toContain('value="100%"');
		for (const [id, command] of [['fitWidth', 'width'], ['fitPageHeight', 'page-height'], ['fitAllPages', 'document-height']] as const) {
			const fit = viewerMarkup.match(new RegExp(`<button(?=[^>]*id="${id}")(?=[^>]*data-fit-command="${command}")[^>]*>`))?.[0];
			expect(fit).toBeDefined();
			expect(fit).not.toContain('aria-pressed');
		}
		expect(viewerMarkup).not.toContain('aria-pressed=');
		expect(html).not.toContain('id="save"');
		const openPdf = viewerMarkup.match(/<a(?=[^>]*id="openPdf")[^>]*>/)?.[0];
		const downloadPdf = viewerMarkup.match(/<a(?=[^>]*id="downloadPdf")[^>]*>/)?.[0];
		for (const link of [openPdf, downloadPdf]) {
			expect(link).toContain('aria-disabled="true"');
			expect(link).not.toContain('href=');
		}
		expect(openPdf).toContain('rel="noopener"');
		expect(downloadPdf).toContain('download="yampdf-preview.pdf"');
	});

	test('local PDF controls expose the private source and explicit return path in both locales', () => {
		const viewerMarkup = render(h(PdfViewerComponent, {}));
		for (const id of ['openLocalPdf', 'localPdfFile', 'viewerSource', 'returnToPreview', 'localPdfStatus']) {
			expect(viewerMarkup).toContain(`id="${id}"`);
		}
		expect(viewerMarkup).toContain('accept="application/pdf,.pdf"');
		for (const key of ['openLocalPdf', 'openLocalPdfTitle', 'localPdfSource', 'returnToPreview', 'localPdfInvalid', 'localPdfOpenFailed', 'localPdfOpened', 'localPdfReading']) {
			const match = i18n.match(new RegExp(`${key}: \\{ en: '([^']+)', es: '([^']+)' \\}`));
			expect(match).not.toBeNull();
			expect(match![1]!.length).toBeGreaterThan(2);
			expect(match![2]!.length).toBeGreaterThan(2);
		}
		expect(pdfViewerController).toContain("source === 'local'");
		expect(pdfViewerController).toContain('this.finalSource ?? this.localReturnSource');
	});

	test('viewer progress remains a stable element with state on a data contract', () => {
		expect(viewerProgressComponent).toContain('className="viewer-progress-border"');
		expect(viewerProgressComponent).toContain('data-state={kind}');
		expect(viewerProgressComponent).not.toContain('viewer-progress-border ${kind}');
	});

	test('zoom and render state retain preserved PDF bytes and explicit revision gates', () => {
		expect(pdfViewerController).toContain('PDF_ZOOM_MIN');
		expect(pdfViewerController).toContain('PDF_ZOOM_MAX');
		expect(pdfViewerController).toContain('candidate.pdf.slice(0)');
		expect(pdfViewerController).toContain('documentRevision !== this.documentRevision');
		expect(pdfViewerController).toContain('renderRevision !== this.renderRevision');
	});

	test('loading a PDF into PDF.js preserves the bytes for later viewer actions', async () => {
		const { core } = productPaths(join(HERE, '../../..'));
		const bytes = await Bun.file(join(core, 'tests/fixtures/signatures/certification.pdf')).arrayBuffer();
		const originalDigest = await pdfBytesSha256(bytes);
		const previousWorkerSrc = GlobalWorkerOptions.workerSrc;
		GlobalWorkerOptions.workerSrc = import.meta.resolve('pdfjs-dist/build/pdf.worker.mjs');
		try {
			// An empty page window loads the real document without requiring a DOM canvas.
			await renderPdfPageWindow(bytes, [], { publicationId: 'reader-owned-pdf' });
			expect(await pdfBytesSha256(bytes)).toBe(originalDigest);
		} finally {
			GlobalWorkerOptions.workerSrc = previousWorkerSrc;
			await destroyPdfRenderCache();
		}
	});

	test('local PDF admission reads valid bytes without disturbing the live document cache', async () => {
		const { core } = productPaths(join(HERE, '../../..'));
		const pdf = await Bun.file(join(core, 'tests/fixtures/signatures/certification.pdf')).arrayBuffer();
		const bytes = new Uint8Array(pdf);
		const previousWorkerSrc = GlobalWorkerOptions.workerSrc;
		GlobalWorkerOptions.workerSrc = import.meta.resolve('pdfjs-dist/build/pdf.worker.mjs');
		try {
			await renderPdfPageWindow(pdf, [], { publicationId: 'live-before-local-admission' });
			const pages = await inspectUploadPageCount(bytes.slice(), new AbortController().signal);
			expect(pages).toBeGreaterThan(0);
			await expect(inspectUploadPageCount(new Uint8Array([1, 2, 3]), new AbortController().signal)).rejects.toBeDefined();
			await expect(renderPdfPageWindow(pdf, [], { publicationId: 'live-before-local-admission' })).resolves.toEqual([]);
		} finally {
			GlobalWorkerOptions.workerSrc = previousWorkerSrc;
			await destroyPdfRenderCache();
		}
	});

	test('fullscreen uses the Fullscreen API on the result panel and re-fits pages', () => {
		expect(pdfViewerController).toContain('requestFullscreen');
		expect(pdfViewerController).toContain('exitFullscreen');
		expect(pdfViewerController).toContain("fullscreenchange");
		expect(css).toContain('.result-panel:fullscreen');
	});
	test('toolbar buttons stay disabled until a PDF exists', () => {
		expect(app).toContain('pdfViewer.setEnabled(false)');
		expect(app).toContain('pdfViewer.setEnabled(true,');
		expect(css).toContain('.icon-btn.disabled');
	});
	test('reader strings are bilingual (en/es parity for the existing keys)', () => {
		for (const key of ['zoomOutTitle', 'zoomInTitle', 'zoomLevelTitle', 'fitWidthTitle', 'fitPageHeightTitle', 'fitAllPagesTitle', 'resetViewTitle', 'fullscreenTitle', 'openPdfTitle', 'downloadTitle', 'noPdfYet']) {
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
