// YamPdf preview — PDF rendering via pdf.js (Mozilla, Apache-2.0, bundled).
// The native iframe PDF viewer is unreliable across browsers/embedded
// contexts (empty gray frame); pdf.js paints pages to canvases everywhere.
// The worker module is bundled too and served as /pdf.worker.js (same
// origin) — no CDN, no runtime downloads, real worker off the main thread.
type PdfJsModule = typeof import('pdfjs-dist/build/pdf.mjs');
let pdfJsModule: Promise<PdfJsModule> | null = null;

// The same lazy viewer runs at the local server root and under the repository Pages prefix.
const viewerBase = typeof document === 'undefined' ? '/' :
	document.querySelector<HTMLElement>('[data-reader-assets]')?.dataset.readerAssets ?? '/';

async function loadPdfJs(): Promise<PdfJsModule> {
	return pdfJsModule ??= import('pdfjs-dist/build/pdf.mjs').then((module) => {
		module.GlobalWorkerOptions.workerSrc ||= viewerBase + 'pdf.worker.js';
		return module;
	}).catch((error) => {
		pdfJsModule = null;
		throw error;
	});
}

/** Reset the worker after a failed viewer start without loading PDF.js at bootstrap. */
export async function retryPdfJsWorker(attempt: number): Promise<void> {
	const pdfjs = await loadPdfJs();
	pdfjs.GlobalWorkerOptions.workerSrc = `${viewerBase}pdf.worker.js?retry=${Date.now()}-${attempt}`;
	const workerModule = import(pdfjs.GlobalWorkerOptions.workerSrc) as Promise<{ WorkerMessageHandler: unknown }>;
	Object.defineProperty(pdfjs.PDFWorker, '_setupFakeWorkerGlobal', {
		value: workerModule.then((module) => module.WorkerMessageHandler),
		configurable: true,
		writable: false,
	});
}

/** pdf.js v6 loads binary resources (standard fonts, CMaps, ICC profiles,
 * wasm decoders) from same-origin URLs — served by the preview from
 * node_modules, never a CDN, never a runtime download. */
const PDFJS_RESOURCES = {
	standardFontDataUrl: viewerBase + 'pdfjs/standard_fonts/',
	cMapUrl: viewerBase + 'pdfjs/cmaps/',
	cMapPacked: true,
	iccUrl: viewerBase + 'pdfjs/iccs/',
	wasmUrl: viewerBase + 'pdfjs/wasm/',
};

import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/types/src/display/api';
import { createPdfRangeSource, PDF_RANGE_CHUNK_SIZE } from './pdf-range-source.ui.ts';

export const NATIVE_PDF_CSS_SCALE = 96 / 72;
export const PDF_ZOOM_MIN = 0.0001;
export const PDF_ZOOM_MAX = 8;
export const MAX_PDF_RENDER_PAGES = 9;
export const MAX_PDF_VIEWER_WINDOW_PAGES = 128;
export const MAX_CACHED_PDF_PAGES = 18;
export const MAX_PDF_RASTER_PIXELS_PER_PAGE = 16_000_000;
export const MAX_PDF_RASTER_PIXELS_TOTAL = 48_000_000;

export interface PdfRasterBudgetInput {
	readonly viewportWidthCssPx: number;
	readonly viewportHeightCssPx: number;
	readonly devicePixelRatio: number;
	readonly deviceMemoryGiB?: number;
	readonly interaction: 'active' | 'idle';
}

export interface PdfRasterBudget {
	readonly perPagePixels: number;
	readonly totalPixels: number;
}

const ACTIVE_VIEWPORT_MULTIPLIER = 3;
const IDLE_VIEWPORT_MULTIPLIER = 10;

/** Adapt raster work to the physical viewport and device class, inside fixed hard ceilings. */
export function adaptivePdfRasterBudget(input: PdfRasterBudgetInput): PdfRasterBudget {
	const width = finitePositive(input.viewportWidthCssPx, 800);
	const height = finitePositive(input.viewportHeightCssPx, 600);
	const ratio = bounded(finitePositive(input.devicePixelRatio, 1), 0.5, 4);
	const memory = finitePositive(input.deviceMemoryGiB, 4);
	const memoryCeiling = memory <= 2 ? 8_000_000 : memory <= 4 ? 24_000_000 : MAX_PDF_RASTER_PIXELS_TOTAL;
	const physicalViewportPixels = width * height * ratio * ratio;
	const multiplier = input.interaction === 'active' ? ACTIVE_VIEWPORT_MULTIPLIER : IDLE_VIEWPORT_MULTIPLIER;
	const viewportCeiling = Math.max(1, Math.ceil(physicalViewportPixels * multiplier));
	const totalPixels = Math.min(MAX_PDF_RASTER_PIXELS_TOTAL, memoryCeiling, viewportCeiling);
	return Object.freeze({ perPagePixels: Math.min(MAX_PDF_RASTER_PIXELS_PER_PAGE, totalPixels), totalPixels });
}

const DEFAULT_OVERSCAN_PAGES = 3;
const MAX_OVERSCAN_PAGES = 4;

export type PdfFitMode = 'width' | 'page-height' | 'document-height';
export type PdfFitCommand = PdfFitMode | 'fit-width' | 'fit-page' | 'fit-document';
export interface PdfPageBounds { width: number; height: number }
export interface PdfScaleOptions {
	maxWidthPx: number;
	maxHeightPx?: number;
	zoom?: number;
	fitMode?: PdfFitMode;
	pageGapPx?: number;
	pageLabelHeightPx?: number;
}
export interface PdfFitViewport {
	width?: number;
	height?: number;
	maxWidthPx?: number;
	maxHeightPx?: number;
}
export interface PdfPlaceholderChrome {
	labelHeightPx?: number;
	gapPx?: number;
}
export interface PdfCanvasRender {
	canvases: HTMLCanvasElement[];
	bounds: PdfPageBounds[];
}
export interface PdfPageCanvasRender {
	pageNumber: number;
	canvas: HTMLCanvasElement;
	bounds: PdfPageBounds;
}
export interface PdfWindowRenderOptions {
	zoomRatio?: number;
	maxWidthPx?: number;
	maxHeightPx?: number;
	zoom?: number;
	fitMode?: PdfFitMode;
	pageGapPx?: number;
	pageLabelHeightPx?: number;
	signal?: AbortSignal;
	revision?: number;
	publicationId?: string;
	/** Known SHA-256 for these exact bytes; omitted callers take the hashing fallback. */
	knownPdfSha256?: string;
	rasterBudget?: PdfRasterBudget;
	/** Enable a bounded overview when the viewer can show the complete document. */
	fittedDocument?: boolean;
}

export class BoundedLruPageCache<T> {
	private readonly entries = new Map<number, T>();

	constructor(private readonly capacity = MAX_CACHED_PDF_PAGES) {
		if (!Number.isInteger(capacity) || capacity < 1) throw new Error('Page cache capacity must be a positive integer');
	}

	get size(): number { return this.entries.size; }

	has(pageNumber: number): boolean { return this.entries.has(pageNumber); }

	keys(): number[] { return [...this.entries.keys()]; }

	get(pageNumber: number): T | undefined {
		if (!this.entries.has(pageNumber)) return undefined;
		const value = this.entries.get(pageNumber)!;
		this.entries.delete(pageNumber);
		this.entries.set(pageNumber, value);
		return value;
	}

	set(pageNumber: number, value: T): void {
		this.entries.delete(pageNumber);
		this.entries.set(pageNumber, value);
		while (this.entries.size > this.capacity) {
			const oldest = this.entries.keys().next().value as number | undefined;
			if (oldest === undefined) break;
			this.entries.delete(oldest);
		}
	}

	delete(pageNumber: number): boolean { return this.entries.delete(pageNumber); }

	clear(): void { this.entries.clear(); }
}

interface CachedPdfDocument {
	cacheKey: string;
	contentSha256: string;
	revision: number;
	loadingTask: PDFDocumentLoadingTask;
	document: Promise<PDFDocumentProxy>;
	pageProxies: BoundedLruPageCache<Promise<PDFPageProxy>>;
}

let cachedDocument: CachedPdfDocument | null = null;
let cacheTransition: Promise<void> = Promise.resolve();

async function withCacheTransition<T>(action: () => Promise<T> | T): Promise<T> {
	const previous = cacheTransition;
	let release!: () => void;
	cacheTransition = new Promise<void>((resolve) => { release = resolve; });
	await previous;
	try { return await action(); }
	finally { release(); }
}

function bounded(value: number, minimum: number, maximum: number): number {
	return Math.min(maximum, Math.max(minimum, value));
}

function finitePositive(value: number | undefined, fallback: number): number {
	return value !== undefined && Number.isFinite(value) && value > 0 ? value : fallback;
}

function finiteNonNegative(value: number | undefined, fallback = 0): number {
	return value !== undefined && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function clampPdfZoom(zoomRatio: number): number {
	return bounded(Number.isFinite(zoomRatio) ? zoomRatio : 1, PDF_ZOOM_MIN, PDF_ZOOM_MAX);
}

function clampPageNumber(pageNumber: number, pageCount: number): number {
	const requested = Number.isFinite(pageNumber) ? Math.floor(pageNumber) : 1;
	return bounded(requested, 1, Math.max(1, pageCount));
}

export async function pdfBytesSha256(bytes: ArrayBuffer, signal?: AbortSignal): Promise<string> {
	assertNotAborted(signal);
	const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
	assertNotAborted(signal);
	return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function pdfDocumentCacheKey(
	bytes: ArrayBuffer,
	revision = 0,
	publicationId = '',
	knownPdfSha256?: string,
	signal?: AbortSignal,
): Promise<string> {
	assertNotAborted(signal);
	const hex = typeof knownPdfSha256 === 'string' && /^[0-9a-f]{64}$/u.test(knownPdfSha256)
		? knownPdfSha256
		: await pdfBytesSha256(bytes, signal);
	assertNotAborted(signal);
	const publication = publicationId.trim() || 'unscoped';
	const safeRevision = Number.isFinite(revision) ? Math.floor(revision) : 0;
	return `${publication}:${safeRevision}:${hex}`;
}

export function boundPdfRasterScales(
	bounds: readonly PdfPageBounds[],
	scales: readonly number[],
	perPagePixelBudget = MAX_PDF_RASTER_PIXELS_PER_PAGE,
	totalPixelBudget = MAX_PDF_RASTER_PIXELS_TOTAL,
): number[] {
	const perPage = Math.max(1, perPagePixelBudget);
	const total = Math.max(1, totalPixelBudget);
	const individuallyBound = bounds.map((bound, index) => {
		const scale = finitePositive(scales[index], 1);
		const pixelsAtScaleOne = Math.max(1, bound.width) * Math.max(1, bound.height);
		const requestedPixels = pixelsAtScaleOne * scale * scale;
		return requestedPixels > perPage ? scale * Math.sqrt(perPage / requestedPixels) : scale;
	});
	const requestedTotal = individuallyBound.reduce((pixels, scale, index) => {
		const bound = bounds[index]!;
		return pixels + Math.max(1, bound.width) * Math.max(1, bound.height) * scale * scale;
	}, 0);
	const sharedFactor = requestedTotal > total ? Math.sqrt(total / requestedTotal) : 1;
	return individuallyBound.map((scale) => scale * sharedFactor);
}

function fitCommand(command: PdfFitCommand): PdfFitMode {
	if (command === 'fit-width') return 'width';
	if (command === 'fit-page') return 'page-height';
	if (command === 'fit-document') return 'document-height';
	return command;
}

/** Return one bounded, ordered render window around a 1-based active page. */
export function visiblePageNumbers(pageCount: number, activePage: number, overscan = DEFAULT_OVERSCAN_PAGES): number[] {
	if (!Number.isFinite(pageCount) || pageCount <= 0) return [];
	const count = Math.max(0, Math.floor(pageCount));
	if (count === 0) return [];
	const page = clampPageNumber(activePage, count);
	const radius = bounded(Number.isFinite(overscan) ? Math.floor(overscan) : DEFAULT_OVERSCAN_PAGES, 0, MAX_OVERSCAN_PAGES);
	const windowSize = Math.min(count, radius * 2 + 1);
	const start = bounded(page - radius, 1, count - windowSize + 1);
	return Array.from({ length: windowSize }, (_, index) => start + index);
}

/** Predict the reserved height of one page placeholder without rasterizing it. */
export function pagePlaceholderHeight(
	pageBounds: PdfPageBounds,
	scale: number,
	chrome: PdfPlaceholderChrome | number = {},
	gapPx = 0,
): number {
	const safeScale = finiteNonNegative(scale);
	const labelHeightPx = typeof chrome === 'number'
		? finiteNonNegative(chrome)
		: finiteNonNegative(chrome.labelHeightPx);
	const chromeGapPx = typeof chrome === 'number'
		? finiteNonNegative(gapPx)
		: finiteNonNegative(chrome.gapPx);
	return finiteNonNegative(pageBounds.height) * safeScale + labelHeightPx + chromeGapPx;
}

/** Calculate the pdf.js scale for a truthful zoom ratio: 1 means 100% print scale. */
export function calculatePdfScaleAtZoom(_bounds: PdfPageBounds, zoomRatio: number): number {
	return NATIVE_PDF_CSS_SCALE * clampPdfZoom(zoomRatio);
}

/** Convert a one-shot fit command into a global print-scale zoom ratio. */
export function calculateFitZoom(
	pages: PdfPageBounds[],
	command: PdfFitCommand,
	viewport: PdfFitViewport,
	activePage = 1,
): number {
	const validPages = pages.filter((page) => Number.isFinite(page.width) && page.width > 0 && Number.isFinite(page.height) && page.height > 0);
	if (validPages.length === 0) return 1;
	const width = finitePositive(viewport.width ?? viewport.maxWidthPx, 0);
	const height = finitePositive(viewport.height ?? viewport.maxHeightPx, 0);
	const activeIndex = clampPageNumber(activePage, validPages.length) - 1;
	const active = validPages[activeIndex]!;
	const mode = fitCommand(command);
	const widthZoom = width > 0
		? (mode === 'document-height' ? width / (Math.max(...validPages.map((page) => page.width)) * NATIVE_PDF_CSS_SCALE) : width / (active.width * NATIVE_PDF_CSS_SCALE))
		: Number.POSITIVE_INFINITY;
	if (mode === 'width') return clampPdfZoom(widthZoom);
	const contentHeight = mode === 'page-height'
		? active.height
		: validPages.reduce((total, page) => total + page.height, 0);
	const heightZoom = height > 0 ? height / (contentHeight * NATIVE_PDF_CSS_SCALE) : Number.POSITIVE_INFINITY;
	const zoom = Math.min(widthZoom, heightZoom);
	return clampPdfZoom(Number.isFinite(zoom) ? zoom : 1);
}

/** Calculate one legacy scale per page for existing fit-state callers. */
export function calculatePdfPageScales(pages: PdfPageBounds[], options: PdfScaleOptions): number[] {
	if (pages.length === 0) return [];
	const zoom = options.zoom ?? 1;
	const fitMode = options.fitMode ?? 'width';
	const widthFits = pages.map((page) => bounded(options.maxWidthPx / page.width, 0.02, 2));
	if (fitMode === 'width' || options.maxHeightPx === undefined) {
		return widthFits.map((scale) => bounded(scale * zoom, 0.02, 6));
	}
	const labelHeight = options.pageLabelHeightPx ?? 18;
	const gap = options.pageGapPx ?? 16;
	if (fitMode === 'page-height') {
		const availableHeight = Math.max(40, options.maxHeightPx - labelHeight);
		return pages.map((page, index) => bounded(Math.min(widthFits[index]!, availableHeight / page.height) * zoom, 0.02, 6));
	}
	const chromeHeight = pages.length * labelHeight + Math.max(0, pages.length - 1) * gap;
	const availableHeight = Math.max(40, options.maxHeightPx - chromeHeight);
	const documentHeight = pages.reduce((total, page) => total + page.height, 0);
	const documentFit = Math.min(Math.min(...widthFits), availableHeight / documentHeight);
	return pages.map(() => bounded(documentFit * zoom, 0.02, 6));
}

function cancelledError(message = 'PDF render cancelled'): DOMException {
	return new DOMException(message, 'AbortError');
}

function assertNotAborted(signal?: AbortSignal): void {
	if (signal?.aborted) throw cancelledError();
}

function assertRenderCurrent(cached: CachedPdfDocument, signal?: AbortSignal): void {
	if (signal?.aborted) throw cancelledError();
	if (cachedDocument !== cached) throw cancelledError('PDF revision changed during render');
}

async function waitForCurrentPdfWork<T>(promise: Promise<T>, cached: CachedPdfDocument, signal?: AbortSignal): Promise<T> {
	assertRenderCurrent(cached, signal);
	if (!signal) {
		const result = await promise;
		assertRenderCurrent(cached);
		return result;
	}
	let onAbort: (() => void) | undefined;
	try {
		return await new Promise<T>((resolve, reject) => {
			onAbort = () => reject(cancelledError());
			signal.addEventListener('abort', onAbort, { once: true });
			void promise.then(resolve, reject);
		}).then((result) => {
			assertRenderCurrent(cached, signal);
			return result;
		});
	} finally {
		if (onAbort) signal.removeEventListener('abort', onAbort);
	}
}

async function loadCachedDocument(
	bytes: ArrayBuffer | ReturnType<typeof createPdfRangeSource>,
	revision: number,
	publicationId = '',
	knownPdfSha256?: string,
	signal?: AbortSignal,
): Promise<CachedPdfDocument> {
	assertNotAborted(signal);
	const cacheKey = 'fetchRange' in bytes
		? `${publicationId}:${revision}:${bytes.url}:${bytes.etag}`
		: await pdfDocumentCacheKey(bytes, revision, publicationId, knownPdfSha256, signal);
	assertNotAborted(signal);
	const contentSha256 = cacheKey.slice(cacheKey.lastIndexOf(':') + 1);
	return withCacheTransition(async () => {
		assertNotAborted(signal);
		if (cachedDocument?.cacheKey === cacheKey || cachedDocument?.contentSha256 === contentSha256) return cachedDocument;
		const previous = cachedDocument;
		cachedDocument = null;
		if (previous) {
			previous.pageProxies.clear();
			await previous.loadingTask.destroy().catch(() => undefined);
		}
		// Destruction may yield while a newer render cancels this request.
		// Never install a document whose caller is no longer current.
		assertNotAborted(signal);
		const loadingTask = await ('fetchRange' in bytes
			? createRangedTask(bytes, signal)
			: (await loadPdfJs()).getDocument({ data: bytes.slice(0), ...PDFJS_RESOURCES }));
		if (signal?.aborted) {
			await loadingTask.destroy().catch(() => undefined);
			assertNotAborted(signal);
		}
		const cached: CachedPdfDocument = {
			cacheKey,
			contentSha256,
			revision,
			loadingTask,
			document: loadingTask.promise,
			pageProxies: new BoundedLruPageCache<Promise<PDFPageProxy>>(),
		};
		cachedDocument = cached;
		return cached;
	});
}

/** Use the already parsed document when navigating a local file in the web reader. */
export async function cachedPageCount(bytes: ArrayBuffer, digest: string, signal: AbortSignal): Promise<number> {
	const cached = await loadCachedDocument(bytes, 0, '', digest, signal);
	const pdf = await waitForCurrentPdfWork(cached.document, cached, signal);
	return pdf.numPages;
}

function pageBounds(page: PDFPageProxy): PdfPageBounds {
	const { width, height } = page.getViewport({ scale: 1 });
	return { width, height };
}

/** Draft and range responses can omit geometry. Reuse the page proxy for the first raster. */
export async function cachedFirstPageBounds(
	bytes: Parameters<typeof loadCachedDocument>[0],
	options: Pick<PdfWindowRenderOptions, 'revision' | 'publicationId' | 'knownPdfSha256' | 'signal'>,
): Promise<PdfPageBounds> {
	const cached = await loadCachedDocument(bytes, options.revision ?? 0, options.publicationId, options.knownPdfSha256, options.signal);
	return pageBounds(await waitForCurrentPdfWork(loadCachedPage(cached, 1), cached, options.signal));
}

/** Inspect disposable upload bytes without disturbing the live viewer cache. */
async function inspectUpload<T>(bytes: Uint8Array, signal: AbortSignal, read: (pdf: PDFDocumentProxy) => T | Promise<T>): Promise<T> {
	signal.throwIfAborted();
	const pdfjs = await loadPdfJs();
	signal.throwIfAborted();
	const task = pdfjs.getDocument({ data: bytes, ...PDFJS_RESOURCES });
	let cleanup: Promise<void> | undefined;
	const destroy = () => cleanup ??= task.destroy().catch(() => undefined);
	const onAbort = () => void destroy();
	signal.addEventListener('abort', onAbort, { once: true });
	try {
		const document = await task.promise;
		signal.throwIfAborted();
		return await read(document);
	} finally {
		signal.removeEventListener('abort', onAbort);
		await destroy();
	}
}

export function inspectUploadPageCount(bytes: Uint8Array, signal: AbortSignal): Promise<number> {
	return inspectUpload(bytes, signal, pdf => pdf.numPages);
}

export function inspectLocalPdf(bytes: Uint8Array, signal: AbortSignal) {
	return inspectUpload(bytes, signal, async pdf => {
		const page = await pdf.getPage(1);
		signal.throwIfAborted();
		return { pages: pdf.numPages, firstPage: pageBounds(page) };
	});
}

function loadCachedPage(cached: CachedPdfDocument, pageNumber: number): Promise<PDFPageProxy> {
	const existing = cached.pageProxies.get(pageNumber);
	if (existing) return existing;
	const page = cached.document.then((document) => document.getPage(pageNumber));
	cached.pageProxies.set(pageNumber, page);
	void page.catch(() => {
		if (cached.pageProxies.get(pageNumber) === page) cached.pageProxies.delete(pageNumber);
	});
	return page;
}

function selectedPageNumbers(pageNumbers: readonly number[], pageCount: number, maximum = MAX_PDF_RENDER_PAGES): number[] {
	const requested = pageNumbers
		.map((pageNumber) => Number.isFinite(pageNumber) ? Math.floor(pageNumber) : 0)
		.filter((pageNumber) => pageNumber >= 1 && pageNumber <= pageCount);
	const unique = [...new Set(requested)].sort((left, right) => left - right);
	return maximum === Number.POSITIVE_INFINITY ? unique : unique.slice(0, maximum);
}

async function renderCachedPages(
	cached: CachedPdfDocument,
	pageNumbers: readonly number[],
	scalesForBounds: (bounds: PdfPageBounds[]) => number[],
	signal?: AbortSignal,
	maximum = MAX_PDF_RENDER_PAGES,
	rasterBudget: PdfRasterBudget = { perPagePixels: MAX_PDF_RASTER_PIXELS_PER_PAGE, totalPixels: MAX_PDF_RASTER_PIXELS_TOTAL },
): Promise<PdfPageCanvasRender[]> {
	const pdfDocument = await waitForCurrentPdfWork(cached.document, cached, signal);
	const numbers = selectedPageNumbers(pageNumbers, pdfDocument.numPages, maximum);
	const pages = await Promise.all(numbers.map((pageNumber) => waitForCurrentPdfWork(loadCachedPage(cached, pageNumber), cached, signal)));
	const bounds = pages.map(pageBounds);
	const scales = boundPdfRasterScales(bounds, scalesForBounds(bounds), rasterBudget.perPagePixels, rasterBudget.totalPixels);
	const results: PdfPageCanvasRender[] = [];
	for (let index = 0; index < pages.length; index++) {
		assertRenderCurrent(cached, signal);
		const page = pages[index]!;
		const pageNumber = numbers[index]!;
		const viewport = page.getViewport({ scale: scales[index] ?? 1 });
		const canvas = document.createElement('canvas');
		canvas.width = Math.max(1, Math.floor(viewport.width));
		canvas.height = Math.max(1, Math.floor(viewport.height));
		canvas.className = 'pdf-page';
		const ctx = canvas.getContext('2d');
		if (!ctx) throw new Error('Canvas 2D rendering is unavailable');
		const renderTask = page.render({ canvas, viewport, intent: 'print' });
		const cancelRender = () => renderTask.cancel();
		if (signal) {
			if (signal.aborted) {
				cancelRender();
				throw cancelledError();
			}
			signal.addEventListener('abort', cancelRender, { once: true });
		}
		try {
			await renderTask.promise;
			assertRenderCurrent(cached, signal);
			results.push({ pageNumber, canvas, bounds: bounds[index]! });
		} finally {
			if (signal) signal.removeEventListener('abort', cancelRender);
		}
	}
	return results;
}

export async function destroyPdfRenderCache(): Promise<void> {
	await withCacheTransition(async () => {
		const previous = cachedDocument;
		cachedDocument = null;
		previous?.pageProxies.clear();
		if (previous) await previous.loadingTask.destroy();
	});
}

/** Load an immutable publication through bounded PDF.js range requests. */
export async function loadRangedPdfDocument(
	url: string,
	byteLength: number,
	etag: string,
	signal?: AbortSignal,
): Promise<PDFDocumentProxy> {
	const source = createPdfRangeSource(url, byteLength, etag);
	const task = await createRangedTask(source, signal);
	if (signal?.aborted) {
		await task.destroy().catch(() => undefined);
		assertNotAborted(signal);
	}
	if (signal) signal.addEventListener('abort', () => void task.destroy(), { once: true });
	return task.promise;
}

async function createRangedTask(source: ReturnType<typeof createPdfRangeSource>, signal?: AbortSignal): Promise<PDFDocumentLoadingTask> {
	const pdfjs = await loadPdfJs();
	assertNotAborted(signal);
	// A bounded pair of marks lets the browser benchmark distinguish PDF.js document open from page raster work.
	performance.clearMarks('preview-range-document-start');
	performance.clearMarks('preview-range-document-open');
	performance.mark('preview-range-document-start');
	const transport = new pdfjs.PDFDataRangeTransport(source.byteLength, new Uint8Array(), false);
	let task: PDFDocumentLoadingTask | null = null;
	transport.requestDataRange = (begin, end) => { void source.fetchRange(begin, end, signal).then((bytes) => transport.onDataRange(begin, bytes)).catch(() => { void task?.destroy(); }); };
	task = pdfjs.getDocument({ range: transport, disableStream: true, disableAutoFetch: true, rangeChunkSize: PDF_RANGE_CHUNK_SIZE, ...PDFJS_RESOURCES });
	void task.promise.then(() => performance.mark('preview-range-document-open'), () => undefined);
	return task;
}

/** Render only the requested page window with an optional truthful zoom ratio. */
export async function renderPdfPageWindow(
	bytes: ArrayBuffer | ReturnType<typeof createPdfRangeSource>,
	pageNumbers: readonly number[],
	options: PdfWindowRenderOptions | number = {},
	legacyZoom = 1,
	legacyFit: Omit<PdfScaleOptions, 'maxWidthPx' | 'zoom'> = {},
	legacyRevision = 0,
): Promise<PdfPageCanvasRender[]> {
	const normalized: PdfWindowRenderOptions = typeof options === 'number'
		? { ...legacyFit, maxWidthPx: options, zoom: legacyZoom, revision: legacyRevision }
		: options;
	assertNotAborted(normalized.signal);
	const cached = await loadCachedDocument(bytes, normalized.revision ?? 0, normalized.publicationId, normalized.knownPdfSha256, normalized.signal);
	const directZoom = normalized.zoomRatio;
	return renderCachedPages(cached, pageNumbers, (bounds) => directZoom !== undefined || normalized.maxWidthPx === undefined
		? bounds.map((page) => calculatePdfScaleAtZoom(page, directZoom ?? 1))
		: calculatePdfPageScales(bounds, {
			maxWidthPx: normalized.maxWidthPx!,
			maxHeightPx: normalized.maxHeightPx,
			zoom: normalized.zoom,
			fitMode: normalized.fitMode,
			pageGapPx: normalized.pageGapPx,
			pageLabelHeightPx: normalized.pageLabelHeightPx,
		}), normalized.signal, normalized.fittedDocument ? MAX_PDF_VIEWER_WINDOW_PAGES : MAX_PDF_RENDER_PAGES, normalized.rasterBudget);
}

/** Render every page while retaining the legacy all-pages result contract. */
export async function renderPdfToCanvases(
	bytes: ArrayBuffer,
	maxWidthPx: number,
	zoom = 1,
	fit: Omit<PdfScaleOptions, 'maxWidthPx' | 'zoom'> = {},
	revision = 0,
): Promise<PdfCanvasRender> {
	const cached = await loadCachedDocument(bytes, revision);
	const pdfDocument = await waitForCurrentPdfWork(cached.document, cached);
	const pageNumbers = Array.from({ length: pdfDocument.numPages }, (_, index) => index + 1);
	const rendered = await renderCachedPages(
		cached,
		pageNumbers,
		(bounds) => calculatePdfPageScales(bounds, { maxWidthPx, zoom, ...fit }),
		undefined,
		Number.POSITIVE_INFINITY,
	);
	return {
		canvases: rendered.map((page) => page.canvas),
		bounds: rendered.map((page) => page.bounds),
	};
}
