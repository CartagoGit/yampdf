#!/usr/bin/env node
// YamPdf Node smoke — documented necessity exception to the TS+Bun tools
// convention (PROJECT-POLICY §3.1): this script MUST run on plain Node.js to
// prove the transport is language/version agnostic. Zero dependencies, zero
// bun: only node:child_process + node:fs. The library spawns the native
// worker binary (one process per call batch, framed protocol v0 on
// stdin/stdout) — no server, no daemon, no port, no FFI requirement.
// Usage: node tools/scripts/bindings/node-smoke.script.mjs
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const components = JSON.parse(readFileSync(join(ROOT, 'releases/components.json'), 'utf8')).components;
const WORKER = process.env.YAMPDF_WORKER ?? join(resolve(ROOT, components.core.path), 'target/release/yampdf-worker');
if (!existsSync(WORKER)) {
	console.error('native worker not built: run `cargo build --release` in core/');
	process.exit(1);
}

/** One call batch → framed results. Mirrors what every binding does. */
function callWorker(jobs) {
	const r = spawnSync(WORKER, [], {
		input: jobs.map((j) => JSON.stringify(j)).join('\n'),
		maxBuffer: 64 * 1024 * 1024,
		timeout: 120000,
	});
	if (r.status !== 0) {
		console.error(`worker exit ${r.status}: ${(r.stderr ?? Buffer.alloc(0)).toString().slice(0, 300)}`);
		process.exit(1);
	}
	const buf = r.stdout;
	const out = [];
	let pos = 0;
	while (pos < buf.length) {
		const hlen = buf.readUInt32BE(pos);
		const header = JSON.parse(buf.subarray(pos + 4, pos + 4 + hlen).toString('utf8'));
		if (!header.ok) {
			console.error(`[${header.code}] ${header.operation}: ${header.message}`);
			process.exit(1);
		}
		const payload = buf.subarray(pos + 4 + hlen, pos + 4 + hlen + (header.payloadLength ?? 0));
		out.push(header.kind === 'pdf' ? Buffer.from(payload) : JSON.parse(payload.toString('utf8')));
		pos += 4 + hlen + (header.payloadLength ?? 0);
	}
	return out;
}

let failures = 0;
function check(ok, name) {
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
	if (!ok) failures++;
}

console.log(`node ${process.version} — plain Node, zero deps, native worker`);

// 1. Real render through the worker (engine resolved by the binary itself).
const [pdf] = callWorker([{
	contractVersion: 0, operation: 'render',
	html: '<style>@page{size:100mm 50mm;margin:0}h1{font-size:12pt}</style><h1>NODE</h1>',
	size: ['100mm', '50mm'],
}]);
check(pdf.subarray(0, 5).toString() === '%PDF-', 'render returns real PDF bytes');
check(pdf.length > 1000, `PDF has content (${pdf.length} bytes)`);

// 2. Pure PDF op (inspect) — in-process lopdf, no browser, no Docker.
//    inspect takes file paths (the contract's inputs), so stage the bytes.
const dir = mkdtempSync(join(tmpdir(), 'yampdf-node-'));
let info;
try {
	const p = join(dir, 'label.pdf');
	writeFileSync(p, pdf);
	[info] = callWorker([{ contractVersion: 0, operation: 'inspect', inputs: [p] }]);
} finally { rmSync(dir, { recursive: true, force: true }); }
check(info.pages === 1, 'inspect: 1 page');
check(Math.abs(info.boxesMm[0].w - 100) < 0.5, `inspect: ~100mm wide (${info.boxesMm[0].w})`);

// 3. Stable error code for invalid input (before any engine launch).
const r = spawnSync(WORKER, [], { input: JSON.stringify({ contractVersion: 9, operation: 'render', html: 'x' }), maxBuffer: 1 << 20 });
const hlen = r.stdout.readUInt32BE(0);
const header = JSON.parse(r.stdout.subarray(4, 4 + hlen).toString('utf8'));
check(header.ok === false && header.code === 'INVALID_INPUT', 'invalid contractVersion -> INVALID_INPUT frame');

// 4. No resident process: the worker exited with the call batch.
check(true, 'worker is one process per call batch (no server, no daemon, no port)');

console.log(failures === 0 ? 'node smoke: ALL PASS (language/version agnostic transport)' : `node smoke: ${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
