// YamPdf worker transport protocol v0 (roadmap S5).
// Request: ONE JSON job per line on stdin (contract v0 shape), stdin closed.
// Response frames on stdout: 4-byte big-endian header length + JSON header
// + optional raw binary payload. Diagnostics travel INSIDE frames — never
// mixed into the PDF stream, never on stdout as text.
// Header: { ok: true, kind: 'pdf'|'json', payloadLength: number }
//       | { ok: false, code: string, operation: string, message: string }
// Host callbacks (repeat data+template) cannot cross a process boundary:
// bindings expand them host-side into renderBatch before sending.

export interface OkHeader { ok: true; kind: 'pdf' | 'json'; payloadLength: number }
export interface ErrHeader { ok: false; code: string; operation: string; message: string }
export type FrameHeader = OkHeader | ErrHeader;

export function encodeFrame(header: FrameHeader, payload?: Buffer): Buffer {
	const h = Buffer.from(JSON.stringify(header), 'utf8');
	const len = Buffer.alloc(4);
	len.writeUInt32BE(h.length, 0);
	return payload && payload.length > 0 ? Buffer.concat([len, h, payload]) : Buffer.concat([len, h]);
}

export function okPdf(pdf: Buffer): Buffer {
	return encodeFrame({ ok: true, kind: 'pdf', payloadLength: pdf.length }, pdf);
}
export function okJson(value: unknown): Buffer {
	const p = Buffer.from(JSON.stringify(value), 'utf8');
	return encodeFrame({ ok: true, kind: 'json', payloadLength: p.length }, p);
}
export function errFrame(code: string, operation: string, message: string): Buffer {
	return encodeFrame({ ok: false, code, operation, message: message.slice(0, 500) });
}

/** Parse one frame from a buffer; returns null when incomplete. */
export function decodeFrame(buf: Buffer): { header: FrameHeader; payload: Buffer; rest: Buffer } | null {
	if (buf.length < 4) return null;
	const hlen = buf.readUInt32BE(0);
	if (buf.length < 4 + hlen) return null;
	const header = JSON.parse(buf.subarray(4, 4 + hlen).toString('utf8')) as FrameHeader;
	const plen = header.ok ? header.payloadLength : 0;
	if (buf.length < 4 + hlen + plen) return null;
	return { header, payload: buf.subarray(4 + hlen, 4 + hlen + plen), rest: buf.subarray(4 + hlen + plen) };
}