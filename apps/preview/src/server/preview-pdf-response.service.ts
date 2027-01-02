import type { SessionGeneration } from '../domain/document-publication.model.ts';

interface PreviewPdfSource {
	readonly generation: SessionGeneration;
	readonly sourceKind: 'render' | 'merge';
	body(start: number, end: number): BodyInit;
}

interface ByteRange {
	readonly start: number;
	readonly end: number;
}

/** Resolve one supported bytes range. End positions are exclusive. */
function requestedRange(header: string, size: number): ByteRange | 'unsatisfiable' | null {
	const match = /^bytes=(\d*)-(\d*)$/iu.exec(header.trim());
	if (!match) return null;
	const [, first, last] = match;
	if (!first && !last) return null;
	if (!first) {
		const suffix = Number(last);
		if (size === 0 || suffix === 0) return 'unsatisfiable';
		return { start: Math.max(0, size - suffix), end: size };
	}
	const start = Number(first);
	const lastByte = last ? Number(last) : size - 1;
	if (last && lastByte < start) return null;
	if (start >= size) return 'unsatisfiable';
	return { start, end: Math.min(lastByte + 1, size) };
}

export function previewPdfResponse(source: PreviewPdfSource, download = false, request?: Request): Response {
	const { generation, sourceKind } = source;
	const { byteLength } = generation;
	const etag = `"${generation.pdfSha256}"`;
	const headers = new Headers({
		'content-type': 'application/pdf',
		'content-disposition': `${download ? 'attachment' : 'inline'}; filename="yampdf-preview.pdf"`,
		'cache-control': 'no-store',
		'accept-ranges': 'bytes',
		'etag': etag,
		'content-length': String(byteLength),
		'x-yampdf-publication-id': generation.publicationId,
		'x-yampdf-template-id': generation.templateId ?? '',
		'x-yampdf-application-intent-id': generation.applicationIntentId ?? '',
		'x-yampdf-generation-revision': String(generation.generationRevision),
		'x-yampdf-byte-length': String(byteLength),
		'x-yampdf-page-count': String(generation.finalPageCount),
		'x-yampdf-render-duration-ms': String(generation.renderDurationMs),
		'x-yampdf-pdf-sha256': generation.pdfSha256,
		'x-yampdf-source-kind': sourceKind,
	});
	if (request?.method === 'HEAD') return new Response(null, { headers });
	const range = request?.method === 'GET' ? request.headers.get('range') : null;
	const ifRange = request?.headers.get('if-range');
	const selection = range && (!ifRange || ifRange === etag) ? requestedRange(range, byteLength) : null;
	if (selection === 'unsatisfiable') {
		headers.set('content-range', `bytes */${byteLength}`);
		headers.set('content-length', '0');
		return new Response(null, { status: 416, headers });
	}
	if (!selection) return new Response(source.body(0, byteLength), { headers });
	const { start, end } = selection;
	headers.set('content-range', `bytes ${start}-${end - 1}/${byteLength}`);
	headers.set('content-length', String(end - start));
	return new Response(source.body(start, end), { status: 206, headers });
}
