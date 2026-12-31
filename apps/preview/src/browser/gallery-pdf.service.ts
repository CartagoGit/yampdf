import { resolveMediaSourceReferences, type MediaAsset } from '../client/media.ui.ts';
import { pdfBytesSha256 } from '../client/pdfview.ui.ts';
import type { PageSize } from '../client/page-size.ui.ts';
import type { PdfSessionInfo } from '../application/preview-command.service.ts';

export interface GalleryPdfEntry extends Pick<PdfSessionInfo, 'pages' | 'boxesMm'> {
	readonly templateId?: string;
	sha256: string;
	bytes: number;
}

export const MAX_GALLERY_PDF_BYTES = 5 * 1024 * 1024;

export function gallerySource(html: string, css: string, type: string, size: PageSize | null, assets: readonly MediaAsset[]) {
	return {
		html: resolveMediaSourceReferences(html, assets),
		styles: [{ type, content: resolveMediaSourceReferences(css, assets) }],
		size,
	};
}

// Bind the output to the actual editor contents, including referenced images.
// A cached site index from a different release must never produce an unrelated PDF.
export function gallerySourceKey(source: ReturnType<typeof gallerySource>): Promise<string> {
	return pdfBytesSha256(new TextEncoder().encode(JSON.stringify(source)).buffer);
}

export const exampleTemplates = ['label', 'proposal'] as const;
type ExampleTemplate = typeof exampleTemplates[number];

export function galleryPdfLoader(directory: URL, onAvailable?: (ids: ReadonlySet<string>) => void) {
	let index: Promise<Record<string, GalleryPdfEntry>> | undefined;
	return async (source: ReturnType<typeof gallerySource> | ExampleTemplate, signal: AbortSignal) => {
		index ??= fetch(new URL('gallery.json', directory)).then(async response => {
			if (!response.ok) throw new Error('Gallery unavailable');
			const entries: Record<string, GalleryPdfEntry> = await response.json();
			onAvailable?.(new Set(Object.values(entries).map(entry => entry.templateId ?? '')));
			return entries;
		}).catch(error => {
			index = undefined;
			throw error;
		});
		const entries = await index;
		const key = typeof source === 'string'
			? Object.keys(entries).find(key => entries[key]?.templateId === source)
			: await gallerySourceKey(source);
		if (!key) return null;
		signal.throwIfAborted();
		const entry = entries[key];
		if (!entry || !/^[a-f0-9]{64}$/.test(entry.sha256) || !Number.isSafeInteger(entry.bytes)
			|| entry.bytes <= 0 || entry.bytes > MAX_GALLERY_PDF_BYTES || !Number.isSafeInteger(entry.pages)
			|| entry.pages <= 0 || !Array.isArray(entry.boxesMm) || entry.boxesMm.length !== entry.pages
			|| !entry.boxesMm.every(box => Number.isFinite(box?.w) && box.w > 0 && Number.isFinite(box.h) && box.h > 0)) return null;
		const response = await fetch(new URL(entry.sha256 + '.pdf', directory), { signal });
		if (!response.ok) return null;
		const pdf = await response.arrayBuffer();
		if (pdf.byteLength !== entry.bytes || await pdfBytesSha256(pdf, signal) !== entry.sha256) return null;
		signal.throwIfAborted();
		return { pdf, info: entry, publicationId: 'gallery:' + key, verifiedPdfSha256: entry.sha256 };
	};
}
