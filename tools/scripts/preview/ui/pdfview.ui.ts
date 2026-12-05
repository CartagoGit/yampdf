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

/** Render every page of the PDF bytes into canvases at a readable scale.
 * `zoom` multiplies the selected fit scale (1 = fit). Caller keeps a copy of
 * the bytes: pdf.js transfers (detaches) the buffer it receives. */
export async function renderPdfToCanvases(
	bytes: ArrayBuffer,
	maxWidthPx: number,
	zoom = 1,
	fit: Omit<PdfScaleOptions, 'maxWidthPx' | 'zoom'> = {},
): Promise<HTMLCanvasElement[]> {
	// pdf.js v6 removed the JavaScript evaluation path from the library
// (there is no `eval` and no `new Function` in the build), so the option
// that used to switch it off does not exist any more: passing it was
// saying nothing. The document is read, never executed.
const loadingTask = pdfjs.getDocument({ data: bytes, ...PDFJS_RESOURCES });
	try {
		const doc = await loadingTask.promise;
		const pages = await Promise.all(Array.from({ length: doc.numPages }, (_, index) => doc.getPage(index + 1)));
		const bounds = pages.map((page) => page.getViewport({ scale: 1 }));
		const scales = calculatePdfPageScales(bounds, { maxWidthPx, zoom, ...fit });
		const out: HTMLCanvasElement[] = [];
		for (let index = 0; index < pages.length; index++) {
			const page = pages[index]!;
			const scale = scales[index]!;
			const viewport = page.getViewport({ scale });
			const canvas = document.createElement('canvas');
			canvas.width = Math.floor(viewport.width);
			canvas.height = Math.floor(viewport.height);
			canvas.className = 'pdf-page';
			const ctx = canvas.getContext('2d');
			if (!ctx) throw new Error('Canvas 2D rendering is unavailable');
			// intent 'print' renders via microtasks instead of requestAnimationFrame:
			// rAF never fires in hidden/background tabs, which would hang the preview
			// forever. Painted pixels are identical for our documents (no annotations).
			await page.render({ canvas, viewport, intent: 'print' }).promise;
			out.push(canvas);
		}
		return out;
	} finally {
		await loadingTask.destroy();
	}
}