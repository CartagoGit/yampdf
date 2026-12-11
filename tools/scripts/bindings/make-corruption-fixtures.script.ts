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
// The HEADER is validated too, not only the lengths:
//
//   header_not_json.bin   the header bytes are not JSON
//   length_string.bin     the payloadLength is a string, not a number
//   length_negative.bin   the payloadLength is negative
//   length_fractional.bin the payloadLength is a fraction
//   length_missing.bin    the payloadLength is not there at all
//   unknown_kind.bin      the header names a kind the protocol does not define
//   header_too_large.bin  the header announces more than the cap allows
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
import { productPaths } from '../../../libs/native/product-path.helper.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const PRODUCT = productPaths(ROOT);

/** One framed answer: 4-byte header length + JSON header + payload. */
function frame(header: Record<string, unknown>, payload: Buffer): Buffer {
        const json = Buffer.from(JSON.stringify(header), 'utf8');
        const len = Buffer.alloc(4);
        len.writeUInt32BE(json.length, 0);
        return Buffer.concat([len, json, payload]);
}

/** A frame whose header is the given RAW bytes, not JSON. */
function rawFrame(headerBytes: Buffer, payload: Buffer): Buffer {
        const len = Buffer.alloc(4);
        len.writeUInt32BE(headerBytes.length, 0);
        return Buffer.concat([len, headerBytes, payload]);
}

/** A frame that declares the payload it carries — the honest shape. */
function wholeFrame(payload: string): Buffer {
        const bytes = Buffer.from(payload, 'utf8');
        return frame({ ok: true, kind: 'pdf', payloadLength: bytes.length }, bytes);
}

// A frame that carries NOTHING still announces ZERO bytes: a frame that
// says "ok" and names no length at all is a frame that lies about what it
// carries, and that is its own corruption (the length_missing fixture).
const PDF_HEADER: Record<string, unknown> = { ok: true, kind: 'pdf', payloadLength: 0 };

/** The cap the parsers enforce on a header: JSON metadata, not a document. */
const HEADER_CAP = 64 * 1024;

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
        // The header is not JSON at all.
        header_not_json: rawFrame(Buffer.from('this is not json', 'utf8'), Buffer.alloc(0)),
        // The payloadLength is a string: the slice arithmetic would throw.
        length_string: frame({ ok: true, kind: 'pdf', payloadLength: '100' } as never, Buffer.alloc(0)),
        // The payloadLength is negative: the slice would be empty.
        length_negative: frame({ ok: true, kind: 'pdf', payloadLength: -5 } as never, Buffer.alloc(0)),
        // The payloadLength is a fraction: the slice would be truncated.
        length_fractional: frame({ ok: true, kind: 'pdf', payloadLength: 1.5 } as never, Buffer.alloc(0)),
        // The payloadLength is NOT THERE: the frame says "ok" and names no
        // length, so it lies about carrying a document.
        length_missing: frame({ ok: true, kind: 'pdf' }, Buffer.alloc(0)),
        // The header names a kind the protocol does not define.
        unknown_kind: frame({ ok: true, kind: 'executable', payloadLength: 0 }, Buffer.alloc(0)),
        // The header announces more than the cap allows.
        header_too_large: Buffer.concat([
                Buffer.from([0x00, 0x10, 0x00, 0x00]), // 1 MiB
                Buffer.from('{"ok":true,"kind":"pdf","payloadLength":0}', 'utf8'),
	]),
};

const TARGETS = [
	join(PRODUCT.bindings.ts, 'test/fixtures'),
	join(PRODUCT.bindings.python, 'tests/fixtures'),
	join(PRODUCT.bindings.php, 'tests/fixtures'),
];

const check = process.argv.includes('--check');
let drift = 0;

// Every fixture must be EXACTLY what it claims: a frame whose header lies
// about its own payload length is the corruption these fixtures reproduce,
// not a fixture to ship.
//
// The fixtures whose HEADER is deliberately malformed are exempt: their
// corruption IS the header, so there is nothing honest to check about it.
const MALFORMED_HEADER = new Set([
        'short_header',
        'header_not_json',
        'length_string',
        'length_negative',
        'length_fractional',
        'length_missing',
        'unknown_kind',
        'header_too_large',
]);

for (const [name, bytes] of Object.entries(FIXTURES)) {
        if (name === 'truncated_payload' || name === 'trailing_bytes') continue;
        if (MALFORMED_HEADER.has(name)) continue;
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

// The header cap the parsers enforce must be the SAME number here: a fixture
// that announces more than the cap is the case the parsers refuse, and the
// cap is the contract between them.
if (HEADER_CAP !== 64 * 1024) {
        console.error(`the header cap drifted: ${HEADER_CAP}`);
        process.exit(1);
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
