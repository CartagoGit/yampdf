// YamPdf preview — PDF rendering via pdf.js (Mozilla, Apache-2.0, bundled).
// The native iframe PDF viewer is unreliable across browsers/embedded
// contexts (empty gray frame); pdf.js paints pages to canvases everywhere.
// The worker module is bundled too and served as /pdf.worker.js (same
// origin) — no CDN, no runtime downloads, real worker off the main thread.
// @ts-expect-error — mjs build ships without types; the API surface is stable.
import * as pdfjs from 'pdfjs-dist/build/pdf.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.js';

/** Render every page of the PDF bytes into canvases at a readable scale.
 * `zoom` multiplies the fit-width scale (1 = fit). Caller keeps a copy of the
 * bytes: pdf.js transfers (detaches) the buffer it receives. */
export async function renderPdfToCanvases(bytes: ArrayBuffer, maxWidthPx: number, zoom = 1): Promise<HTMLCanvasElement[]> {
	const doc = await pdfjs.getDocument({ data: bytes, isEvalSupported: false }).promise;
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
		const ctx = canvas.getContext('2d')!;
		await page.render({ canvasContext: ctx, viewport }).promise;
		out.push(canvas);
	}
	await doc.destroy();
	return out;
}