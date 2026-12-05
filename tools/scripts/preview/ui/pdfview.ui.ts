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

/** Render every page of the PDF bytes into canvases at a readable scale.
 * `zoom` multiplies the fit-width scale (1 = fit). Caller keeps a copy of the
 * bytes: pdf.js transfers (detaches) the buffer it receives. */
export async function renderPdfToCanvases(bytes: ArrayBuffer, maxWidthPx: number, zoom = 1): Promise<HTMLCanvasElement[]> {
	const loadingTask = pdfjs.getDocument({ data: bytes, isEvalSupported: false, ...PDFJS_RESOURCES });
	try {
		const doc = await loadingTask.promise;
		const out: HTMLCanvasElement[] = [];
		for (let p = 1; p <= doc.numPages; p++) {
			const page = await doc.getPage(p);
			const base = page.getViewport({ scale: 1 });
			const fit = Math.min(2, Math.max(0.25, maxWidthPx / base.width));
			const scale = Math.min(6, Math.max(0.1, fit * zoom));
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