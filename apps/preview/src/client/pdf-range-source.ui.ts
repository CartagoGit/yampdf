export interface PdfRangeSource {
	readonly url: string;
	readonly byteLength: number;
	readonly etag: string;
	readonly fetchRange: (begin: number, end: number, signal?: AbortSignal) => Promise<Uint8Array>;
}

export const PDF_RANGE_CHUNK_SIZE = 512 * 1024;

export function createPdfRangeSource(url: string, byteLength: number, etag: string): PdfRangeSource {
	if (!Number.isSafeInteger(byteLength) || byteLength < 1 || !/^"[0-9a-f]{64}"$/u.test(etag)) throw new Error('invalid PDF range source identity');
	return {
		url, byteLength, etag,
		async fetchRange(begin, end, signal) {
			if (!Number.isSafeInteger(begin) || !Number.isSafeInteger(end) || begin < 0 || end <= begin || end > byteLength) throw new Error('invalid PDF range');
			const response = await fetch(url, { signal, headers: { range: `bytes=${begin}-${end - 1}`, 'if-range': etag } });
			const contentLength = response.headers.get('content-length');
			if (response.status !== 206 || response.headers.get('etag') !== etag || (contentLength !== null && contentLength !== String(end - begin))
				|| response.headers.get('content-range') !== `bytes ${begin}-${end - 1}/${byteLength}`) {
				await response.body?.cancel();
				throw new Error('PDF range response identity mismatch');
			}
			const bytes = new Uint8Array(await response.arrayBuffer());
			if (bytes.byteLength !== end - begin) throw new Error('PDF range response length mismatch');
			return bytes;
		},
	};
}
