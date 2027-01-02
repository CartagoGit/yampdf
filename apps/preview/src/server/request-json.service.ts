import { YamPdfBindingError } from '../../../../product/yampdf/bindings/ts/src/client.service.ts';

// Keep the pinned Bun server's existing limit on ordinary Preview requests.
export const PREVIEW_JSON_LIMIT = 128 * 1024 * 1024;
export const PREVIEW_REQUEST_BODY_TIMEOUT_MS = 30_000;
const INITIAL_CAPACITY = 64 * 1024;

export async function readBoundedJson(
	request: Request,
	operation: string,
	limit: number,
	timeoutMs = PREVIEW_REQUEST_BODY_TIMEOUT_MS,
	timeoutCode = 'RENDER_TIMEOUT',
): Promise<unknown> {
	const invalid = (message: string) => new YamPdfBindingError({ code: 'INVALID_INPUT', operation, message });
	const declared = request.headers.get('content-length');
	if (declared !== null && Number(declared) > limit) throw invalid('requestBytes exceeds the request limit');
	if (!request.body) throw invalid('request body is required');

	const reader = request.body.getReader();
	const cancel = () => { void reader.cancel().catch(() => undefined); };
	request.signal.addEventListener('abort', cancel, { once: true });
	let timedOut = false;
	const timeout = timeoutMs > 0 ? setTimeout(() => {
		timedOut = true;
		cancel();
	}, timeoutMs) : undefined;
	let buffer = new Uint8Array(Math.min(limit, INITIAL_CAPACITY));
	let bytes = 0;
	try {
		for (;;) {
			const read = await reader.read();
			if (read.done) break;
			const required = bytes + read.value.byteLength;
			if (required > limit) throw invalid('requestBytes exceeds the request limit');
			if (required > buffer.length) {
				const grown = new Uint8Array(Math.min(limit, Math.max(required, buffer.length * 2)));
				grown.set(buffer.subarray(0, bytes));
				buffer = grown;
			}
			buffer.set(read.value, bytes);
			bytes = required;
		}
		if (timedOut) throw new YamPdfBindingError({ code: timeoutCode, operation, message: 'request upload exceeded its deadline' });
		if (request.signal.aborted) throw invalid('request was cancelled');
		const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, bytes));
		return JSON.parse(text);
	} catch (error) {
		cancel();
		if (error instanceof YamPdfBindingError) throw error;
		if (timedOut) throw new YamPdfBindingError({ code: timeoutCode, operation, message: 'request upload exceeded its deadline' });
		throw invalid('request body must be valid UTF-8 JSON');
	} finally {
		clearTimeout(timeout);
		request.signal.removeEventListener('abort', cancel);
		reader.releaseLock();
	}
}
