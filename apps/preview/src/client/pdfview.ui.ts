// YamPdf preview — PDF rendering via pdf.js (Mozilla, Apache-2.0, bundled).
// The native iframe PDF viewer is unreliable across browsers/embedded
// contexts (empty gray frame); pdf.js paints pages to canvases everywhere.
// The worker module is bundled too and served as /pdf.worker.js (same
// origin) — no CDN, no runtime downloads, real worker off the main thread.
import * as pdfjs from 'pdfjs-dist/build/pdf.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.js';

/** pdf.js v6 loads binary resources (standard fonts, CMaps, ICC profiles,
 * wasm decoders) from same-origin URLs — served by the preview from
 * node_modules, never a CDN, never a runtime download. */
const PDFJS_RESOURCES = {
	standardFontDataUrl: '/pdfjs/standard_fonts/',
	cMapUrl: '/pdfjs/cmaps/',
	cMapPacked: true,
	iccUrl: '/pdfjs/iccs/',
	wasmUrl: '/pdfjs/wasm/',
};

import type { PDFDocumentLoadingTask, PDFPageProxy } from 'pdfjs-dist/types/src/display/api';

export type PdfFitMode = 'width' | 'page-height' | 'document-height';
export interface PdfPageBounds { width: number; height: number }
export interface PdfScaleOptions {
	maxWidthPx: number;
	maxHeightPx?: number;
	zoom?: number;
	fitMode?: PdfFitMode;
	pageGapPx?: number;
	pageLabelHeightPx?: number;
}
export interface PdfCanvasRender {
	canvases: HTMLCanvasElement[];
	bounds: PdfPageBounds[];
}

interface CachedPdfDocument {
	revision: number;
	loadingTask: PDFDocumentLoadingTask;
	pages: Promise<PDFPageProxy[]>;
	bounds: Promise<PdfPageBounds[]>;
}

let cachedDocument: CachedPdfDocument | null = null;

function bounded(value: number, minimum: number, maximum: number): number {
	return Math.min(maximum, Math.max(minimum, value));
}

/** Calculate one scale per page for width, single-page-height, or full-document-height fit. */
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

async function loadCachedDocument(bytes: ArrayBuffer, revision: number): Promise<CachedPdfDocument> {
	if (cachedDocument?.revision === revision) return cachedDocument;
	const previous = cachedDocument;
	const loadingTask = pdfjs.getDocument({ data: bytes.slice(0), ...PDFJS_RESOURCES });
	const pages = loadingTask.promise.then((doc) => Promise.all(
		Array.from({ length: doc.numPages }, (_, index) => doc.getPage(index + 1)),
	));
	const bounds = pages.then((items) => items.map((page) => {
		const viewport = page.getViewport({ scale: 1 });
		return { width: viewport.width, height: viewport.height };
	}));
	cachedDocument = { revision, loadingTask, pages, bounds };
	if (previous) void previous.loadingTask.destroy().catch(() => undefined);
	return cachedDocument;
}

export async function destroyPdfRenderCache(): Promise<void> {
	const loadingTask = cachedDocument?.loadingTask;
	cachedDocument = null;
	if (loadingTask) await loadingTask.destroy();
}

/** Render every page while retaining one PDF.js loading task for the same revision.
 * pdf.js receives a copy because its loader detaches the transfer buffer. */
export async function renderPdfToCanvases(
	bytes: ArrayBuffer,
	maxWidthPx: number,
	zoom = 1,
	fit: Omit<PdfScaleOptions, 'maxWidthPx' | 'zoom'> = {},
	revision = 0,
): Promise<PdfCanvasRender> {
	const cached = await loadCachedDocument(bytes, revision);
	const [pages, bounds] = await Promise.all([cached.pages, cached.bounds]);
	const scales = calculatePdfPageScales(bounds, { maxWidthPx, zoom, ...fit });
	const canvases: HTMLCanvasElement[] = [];
	for (let index = 0; index < pages.length; index++) {
		const page = pages[index]!;
		const viewport = page.getViewport({ scale: scales[index]! });
		const canvas = document.createElement('canvas');
		canvas.width = Math.floor(viewport.width);
		canvas.height = Math.floor(viewport.height);
		canvas.className = 'pdf-page';
		const ctx = canvas.getContext('2d');
		if (!ctx) throw new Error('Canvas 2D rendering is unavailable');
		// Hidden tabs do not run requestAnimationFrame; print intent completes via
		// microtasks and produces identical pixels for this preview.
		await page.render({ canvas, viewport, intent: 'print' }).promise;
		canvases.push(canvas);
	}
	return { canvases, bounds };
}