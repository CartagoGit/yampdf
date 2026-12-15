// Frame parsing is independent of native worker discovery.
export interface Diagnostic { code: string; operation: string; message: string }
export class YamPdfBindingError extends Error {
	readonly diagnostic: Diagnostic;
	constructor(d: Diagnostic) { super(`[${d.code}] ${d.operation}: ${d.message}`); this.diagnostic = d; }
}

interface Frame { ok: boolean; kind?: 'pdf' | 'json'; payloadLength?: number; code?: string; operation?: string; message?: string }

/// Parse the worker's framed answer. Exported so the corruption cases can be
/// proven against the very bytes a hostile or broken transport would send.
/** The cap on a frame header: JSON metadata, never a document. */
const HEADER_CAP = 64 * 1024;

export function parseFrames(stdout: Buffer, expected: number): (Buffer | unknown)[] {
	const results: (Buffer | unknown)[] = [];
	let buf = stdout;
	while (buf.length > 0) {
		if (buf.length < 4) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: 'truncated frame header' });
		const hlen = buf.readUInt32BE(0);
		// The header is JSON METADATA: a header that announces more than the
		// cap allows is a lie, and it is refused before anything is allocated
		// for it.
		if (hlen > HEADER_CAP) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `frame header too large: ${hlen} bytes announced (the cap is ${HEADER_CAP})` });
		// The header must be WHOLE: a header that announces more bytes than
		// arrived is a truncated frame, not a shorter one.
		if (buf.length < 4 + hlen) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `truncated frame header: ${hlen} bytes announced, ${Math.max(0, buf.length - 4)} available` });
		// The header must be JSON: a raw parse error is the LANGUAGE's
		// exception, and the contract promises the binding's own stable
		// diagnostic.
		let header: Frame;
		try {
			header = JSON.parse(buf.subarray(4, 4 + hlen).toString('utf8')) as Frame;
		} catch {
			throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: 'frame header is not JSON' });
		}
		if (header === null || typeof header !== 'object') {
			throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: 'frame header is not an object' });
		}
		if (header.ok === false) {
			// An error frame must CARRY its diagnostic: a frame that says
			// "not ok" and names no code is still a broken frame.
			if (typeof header.code !== 'string' || typeof header.operation !== 'string' || typeof header.message !== 'string') {
				throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: 'the error frame carries no diagnostic' });
			}
			throw new YamPdfBindingError({ code: header.code, operation: header.operation, message: header.message });
		}
		if (header.ok !== true) {
			throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: 'the frame header has no ok flag' });
		}
		// The kind is WHITELISTED: an unknown kind is not a document and not
		// an answer, and parsing it as JSON would throw the language's own
		// exception.
		if (header.kind !== 'pdf' && header.kind !== 'json') {
			throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `unknown frame kind: ${String(header.kind)}` });
		}
		// The payloadLength is a NON-NEGATIVE INTEGER: a string makes the
		// slice arithmetic throw, a fraction truncates it and a negative one
		// produces an empty payload where a document was announced.
		// A MISSING length is refused too: a frame that says "ok" and
		// names no length is a frame that lies about carrying a document,
		// and reading it as an empty payload hands the caller a document
		// with no pages.
		if (header.payloadLength === undefined) {
			throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: 'the frame header announces no payload length' });
		}
		const plen = header.payloadLength;
		if (typeof plen !== 'number' || !Number.isInteger(plen) || plen < 0) {
			throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `the frame header announces an invalid payload length: ${String(header.payloadLength)}` });
		}
		// The payload must be EXACTLY as long as it announces: a shorter one is
		// a truncated document, and returning those bytes would hand the caller
		// half a PDF as if it were whole.
		const available = buf.length - 4 - hlen;
		if (available < plen) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `truncated frame payload: ${plen} bytes announced, ${Math.max(0, available)} available` });
		const payload = buf.subarray(4 + hlen, 4 + hlen + plen);
		if (header.kind === 'pdf') {
			results.push(Buffer.from(payload));
		} else {
			// A JSON answer is JSON: a payload that is not JSON is a broken
			// frame, answered with the stable code.
			try {
				results.push(JSON.parse(payload.toString('utf8')));
			} catch {
				throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: 'the frame payload is not JSON' });
			}
		}
		buf = buf.subarray(4 + hlen + plen);
	}
	// The count is EXACT: extra frames are as much a lie as missing ones.
	if (results.length !== expected) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `expected ${expected} results, got ${results.length}` });
	return results;
}
