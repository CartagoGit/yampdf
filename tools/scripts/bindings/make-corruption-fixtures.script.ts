#!/usr/bin/env bun
// Build the corrupted-frame fixtures the three bindings read.
//
// The framed protocol the worker speaks is: a 4-byte big-endian header
// length, then that many bytes of JSON header, then the payload the header
// announces. A transport that lies — or one that dies halfway — breaks that
// contract in exactly four ways:
//
//   short_header.bin      the header announces more bytes than arrived
//   truncated_payload.bin the payload announces more bytes than arrived
//   trailing_bytes.bin    a whole frame, then bytes no frame claims
//   two_frames.bin        two whole frames where the caller asked for one
//
// These bytes are SHARED: the same file is copied into the three bindings so
// the three parsers are proven against the same corruption and cannot drift
// apart. The generator is deterministic — running it again reproduces the
// same bytes, so the fixtures are reviewable instead of opaque blobs.
//
//   bun tools/scripts/bindings/make-corruption-fixtures.ts [--check]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');

/** One framed answer: 4-byte header length + JSON header + payload. */
function frame(header: Record<string, unknown>, payload: Buffer): Buffer {
	const json = Buffer.from(JSON.stringify(header), 'utf8');
	const len = Buffer.alloc(4);
	len.writeUInt32BE(json.length, 0);
	return Buffer.concat([len, json, payload]);
}

/** A frame that declares the payload it carries — the honest shape. */
function wholeFrame(payload: string): Buffer {
	const bytes = Buffer.from(payload, 'utf8');
	return frame({ ok: true, kind: 'pdf', payloadLength: bytes.length }, bytes);
}

const PDF_HEADER: Record<string, unknown> = { ok: true, kind: 'pdf' };

const FIXTURES: Record<string, Buffer> = {
	// The header announces 200 bytes; 11 arrived.
	short_header: Buffer.concat([
		Buffer.from([0x00, 0x00, 0x00, 0xc8]),
		Buffer.from('{"ok":true', 'utf8'),
	]),
	// The header announces a 100-byte payload; 27 arrived.
	truncated_payload: Buffer.concat([
		frame({ ...PDF_HEADER, payloadLength: 100 }, Buffer.alloc(0)),
		Buffer.from('%PDF-1.7 only 30 bytes here', 'utf8'),
	]),
	// A whole frame (no payload) followed by bytes no frame claims.
	trailing_bytes: Buffer.concat([
		frame(PDF_HEADER, Buffer.alloc(0)),
		Buffer.from('%PDF-1.7 wholeJUNK', 'utf8'),
	]),
	// Two whole frames where the caller asked for one.
	two_frames: Buffer.concat([
		wholeFrame('PDF-A1\n\n'),
		wholeFrame('PDF-B1\n\n'),
	]),
};

const TARGETS = [
	join(ROOT, 'bindings/ts/test/fixtures'),
	join(ROOT, 'bindings/python/tests/fixtures'),
	join(ROOT, 'bindings/php/tests/fixtures'),
];

const check = process.argv.includes('--check');
let drift = 0;

// Every fixture must be EXACTLY what it claims: a frame whose header lies
// about its own payload length is the corruption these fixtures reproduce,
// not a fixture to ship.
for (const [name, bytes] of Object.entries(FIXTURES)) {
	if (name === 'short_header' || name === 'truncated_payload' || name === 'trailing_bytes') continue;
	let pos = 0;
	while (pos < bytes.length) {
		const hlen = bytes.readUInt32BE(pos);
		const header = JSON.parse(bytes.subarray(pos + 4, pos + 4 + hlen).toString('utf8')) as { payloadLength?: number };
		const plen = header.payloadLength ?? 0;
		const actual = bytes.length - pos - 4 - hlen;
		if (plen > actual) {
			console.error(`${name}: frame at ${pos} announces ${plen} payload bytes but only ${actual} arrived`);
			process.exit(1);
		}
		pos += 4 + hlen + plen;
	}
	if (pos !== bytes.length) {
		console.error(`${name}: the frames consume ${pos} bytes but the fixture holds ${bytes.length}`);
		process.exit(1);
	}
}

for (const [name, bytes] of Object.entries(FIXTURES)) {
	for (const dir of TARGETS) {
		const path = join(dir, `${name}.bin`);
		if (check) {
			if (!existsSync(path)) {
				console.error(`missing: ${path}`);
				drift++;
				continue;
			}
			const current = readFileSync(path);
			if (!current.equals(bytes)) {
				console.error(`drift: ${path}`);
				drift++;
			}
			continue;
		}
		mkdirSync(dir, { recursive: true });
		writeFileSync(path, bytes);
	}
}

if (check) {
	if (drift > 0) {
		console.error(`corruption fixtures: ${drift} mismatch(es) — run without --check`);
		process.exit(1);
	}
	console.log(`corruption fixtures OK (${Object.keys(FIXTURES).length} fixtures x ${TARGETS.length} bindings)`);
} else {
	console.log(`corruption fixtures written (${Object.keys(FIXTURES).length} fixtures x ${TARGETS.length} bindings)`);
}
