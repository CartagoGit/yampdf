import { BROWSER_PDF_OPERATION_LIMITS } from './pdf-operations.service.ts';

/** Validate the declared size before allocating either JS or WebAssembly memory. */
export async function readLocalPdf(file: File): Promise<ArrayBuffer> {
	const size = file.size;
	if (!Number.isSafeInteger(size) || size <= 0 || size > BROWSER_PDF_OPERATION_LIMITS.inputBytes) {
		throw new RangeError('PDF exceeds the browser input budget or is empty');
	}
	const bytes = await file.arrayBuffer();
	if (bytes.byteLength !== size) throw new RangeError('PDF size changed while reading');
	return bytes;
}
