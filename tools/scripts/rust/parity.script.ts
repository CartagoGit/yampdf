#!/usr/bin/env bun
// YamPdf S10 parity gate — Rust core vs the provisional TS oracle.
// Tools convention §3.1 (TS+Bun). Proves, with real PDFs:
//   1. cargo builds + unit/integration tests pass (cargo test)
//   2. the Rust core renders the neutral label fixture through the C ABI
//      (bun:ffi) to real PDF bytes
//   3. qpdf-inspected dimensions match the TS core within 0.2 mm
//   4. invalid jobs return the same stable error codes through the ABI
//   5. no orphan engine processes remain
//   6. cold/warm timings recorded to .cache/yampdf/bench/rust-parity.json
// Usage: bun tools/scripts/rust/parity.script.ts
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dlopen, FFIType, CString, ptr, read } from 'bun:ffi';
import { Planner } from '../../../core/planner/planner.service.ts';
import { inspect } from '../../../core/pdf/backend.service.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const CRATE = join(ROOT, 'rust-core');
const LIB = join(CRATE, 'target/release/libyampdf.so');

function sh(cmd: string, args: string[], cwd = ROOT): { status: number; out: string } {
	const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
	return { status: r.status ?? 1, out: (r.stdout ?? '') + (r.stderr ?? '') };
}
function fail(msg: string): never { console.error(`PARITY FAIL: ${msg}`); process.exit(1); }

// 1. Build + Rust tests (real renders; engine must be provisioned).
console.log('· cargo build --release');
if (sh('cargo', ['build', '--release'], CRATE).status !== 0) fail('cargo build');
console.log('· cargo test --release -- --test-threads=1');
const rt = sh('cargo', ['test', '--release', '--', '--test-threads=1'], CRATE);
if (rt.status !== 0) fail(`cargo test:\n${rt.out.slice(-1500)}`);
const rustPassed = [...rt.out.matchAll(/(\d+) passed/g)].reduce((a, m) => a + Number(m[1]), 0);

// 2. Load the C ABI through bun:ffi — the exact path a TS adapter will use.
if (!existsSync(LIB)) fail(`missing ${LIB}`);
const lib = dlopen(LIB, {
	yampdf_render_json: { args: [FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr], returns: FFIType.i32 },
	yampdf_free: { args: [FFIType.ptr, FFIType.u64], returns: FFIType.void },
	yampdf_version: { args: [], returns: FFIType.cstring },
});
const version = String(lib.symbols.yampdf_version());
console.log(`· native core loaded (version ${version})`);

function ffiRender(job: unknown): { pdf?: Uint8Array; error?: { code: string; message: string } } {
	const jobBuf = Buffer.from(JSON.stringify(job) + '\0');
	const outPdf = new BigUint64Array(1);
	const outLen = new BigUint64Array(1);
	const outJson = new BigUint64Array(1);
	const rc = lib.symbols.yampdf_render_json(ptr(jobBuf), null, ptr(outPdf), ptr(outLen), ptr(outJson));
	if (rc === 0) {
		const p = Number(outPdf[0]); const len = Number(outLen[0]);
		// copy out of the native buffer, then free it (ownership contract)
		const pdf = new Uint8Array(len);
		for (let i = 0; i < len; i++) pdf[i] = read.u8(p, i);
		lib.symbols.yampdf_free(p as unknown as null, len);
		return { pdf };
	}
	const jp = Number(outJson[0]);
	const cstr = new CString(jp);
	const error = JSON.parse(cstr.toString()) as { code: string; message: string };
	lib.symbols.yampdf_free(jp as unknown as null, 0);
	return { error };
}

const LABEL = {
	contractVersion: 0, operation: 'render',
	html: '<style>@page{size:100mm 50mm;margin:0}h1{font-size:14pt;color:#0A1E5E}</style><h1>Producto A</h1>',
	size: ['100mm', '50mm'],
};

// 3. Dimension parity against the TS oracle (qpdf measures both).
console.log('· rendering label via Rust C ABI…');
const t0 = performance.now();
const rust = ffiRender(LABEL);
const rustColdMs = performance.now() - t0;
if (!rust.pdf) fail(`rust render error: ${JSON.stringify(rust.error)}`);
if (Buffer.from(rust.pdf.slice(0, 5)).toString() !== '%PDF-') fail('rust output is not a PDF');
const t1 = performance.now();
const rustWarm = ffiRender(LABEL);
const rustWarmMs = performance.now() - t1;
if (!rustWarm.pdf) fail('rust warm render failed');

console.log('· rendering same job via TS oracle…');
const planner = new Planner();
const t2 = performance.now();
const tsPdf = await planner.execute(LABEL);
const tsMs = performance.now() - t2;

const rustInfo = inspect(Buffer.from(rust.pdf));
const tsInfo = inspect(tsPdf);
if (rustInfo.pages !== 1 || tsInfo.pages !== 1) fail(`pages: rust=${rustInfo.pages} ts=${tsInfo.pages}`);
const dw = Math.abs(rustInfo.boxesMm[0]!.w - tsInfo.boxesMm[0]!.w);
const dh = Math.abs(rustInfo.boxesMm[0]!.h - tsInfo.boxesMm[0]!.h);
if (dw > 0.2 || dh > 0.2) fail(`dimension delta ${dw.toFixed(3)}×${dh.toFixed(3)} mm exceeds 0.2 mm`);
console.log(`· dimensions match: rust ${rustInfo.boxesMm[0]!.w}×${rustInfo.boxesMm[0]!.h} mm, ts ${tsInfo.boxesMm[0]!.w}×${tsInfo.boxesMm[0]!.h} mm (Δ ${dw.toFixed(3)}/${dh.toFixed(3)})`);

// 4. Stable error codes through the ABI.
for (const [job, code] of [
	[{ contractVersion: 9, operation: 'render', html: 'x' }, 'INVALID_INPUT'],
	[{ contractVersion: 0, operation: 'render' }, 'INVALID_INPUT'],
	[{ contractVersion: 0, operation: 'render', htmlFile: '/nonexistent/yampdf-parity.html' }, 'RESOURCE_MISSING'],
	[{ contractVersion: 0, operation: 'merge' }, 'INVALID_INPUT'],
] as const) {
	const r = ffiRender(job);
	if (!r.error || r.error.code !== code) fail(`error parity: expected ${code}, got ${JSON.stringify(r.error ?? r.pdf?.length)}`);
}
console.log('· stable error codes match through the C ABI');

// 5. No orphan engines.
const ps = sh('sh', ['-c', "ps -eo args | grep '[c]hrome-headless-shell' | wc -l"]);
if (Number(ps.out.trim()) > 0) fail(`orphan engines: ${ps.out.trim()}`);
console.log('· no orphan engine processes');

// 6. Record measurements (evidence, not promises).
const benchDir = join(ROOT, '.cache/yampdf/bench');
mkdirSync(benchDir, { recursive: true });
const report = {
	date: new Date().toISOString(),
	engine: '158.0.8127.107 (pinned headless-shell)',
	rustCoreVersion: version,
	rustTestsPassed: rustPassed,
	label100x50: {
		rustFfiColdMs: +rustColdMs.toFixed(1),
		rustFfiWarmMs: +rustWarmMs.toFixed(1),
		tsOracleMs: +tsMs.toFixed(1),
		rustPdfBytes: rust.pdf.length,
		tsPdfBytes: tsPdf.length,
		dimensionDeltaMm: { w: +dw.toFixed(3), h: +dh.toFixed(3) },
	},
	note: 'Cold includes engine spawn per call (S10 ABI renders one session per job); warm is a second back-to-back call. TS oracle uses its planner session. Batch/session-reuse economics measured in S11.',
};
writeFileSync(join(benchDir, 'rust-parity.json'), JSON.stringify(report, null, 2));
console.log(`· timings: rust cold ${report.label100x50.rustFfiColdMs} ms / warm ${report.label100x50.rustFfiWarmMs} ms; ts ${report.label100x50.tsOracleMs} ms`);
console.log(`PARITY PASS (${rustPassed} rust tests; report: .cache/yampdf/bench/rust-parity.json)`);