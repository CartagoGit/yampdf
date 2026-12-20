#!/usr/bin/env bun
// YamPdf parity gate — the Rust core vs RECORDED baseline geometry
// (qpdf-measured). The independent judge is real qpdf, never another yampdf
// path.
// Tools convention §3.1 (TS+Bun). Proves, with real PDFs:
//   1. cargo builds + unit/integration tests pass (cargo test)
//   2. the Rust core renders the neutral label fixture through the C ABI
//      (bun:ffi) to real PDF bytes
//   3. qpdf-inspected dimensions match the recorded baseline within 0.2 mm
//   4. invalid jobs return the same stable error codes through the ABI
//   5. no orphan engine processes remain
//   6. cold/warm timings recorded to .cache/yampdf/bench/rust-parity.json
// Usage: bun tools/scripts/rust/parity.script.ts
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dlopen, FFIType, CString, ptr, read } from 'bun:ffi';
import { qpdfInspect } from '../../../libs/native/qpdf.helper.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { orphanEnginePidsForScope } from './engine-process.helper.ts';
import { prepareCargoCache } from './cargo-cache.service.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const CRATE = productPaths(ROOT).core;
const cargoCache = prepareCargoCache(ROOT, 'release');
process.once('exit', () => cargoCache.finish());
const LIB = join(cargoCache.targetDir, 'release/libyampdf.so');
const ENGINE_SCOPE = `native-parity-${process.pid}-${randomUUID()}`;
process.env.YAMPDF_TEST_ENGINE_SCOPE = ENGINE_SCOPE;

function sh(cmd: string, args: string[], cwd = ROOT): { status: number; out: string } {
	const lockCargo = cmd === 'cargo' && process.platform === 'linux' && cargoCache.lockPath;
	const executable = lockCargo ? 'flock' : cmd;
	const invocation = lockCargo ? ['--exclusive', cargoCache.lockPath!, cmd, ...args] : args;
	const r = spawnSync(executable, invocation, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: cargoCache.env });
	return { status: r.status ?? 1, out: (r.stdout ?? '') + (r.stderr ?? '') };
}
function fail(msg: string): never { console.error(`PARITY FAIL: ${msg}`); process.exit(1); }

// 1. Build + Rust tests (real renders; engine must be provisioned).
console.log('· cargo build --release');
if (sh('cargo', ['build', '--release'], CRATE).status !== 0) fail('cargo build');
const corpus = sh(process.execPath, ['run', 'fixtures:images']);
if (corpus.status !== 0) fail(`shared image corpus:\n${corpus.out.slice(-1500)}`);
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

// 3. Dimension parity against the recorded baseline (qpdf measures).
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

// 3. Dimension check against the RECORDED baseline (qpdf-measured): a
// 100mm×50mm @page with margin 0
// renders exactly one 100×50mm page. Tolerance 0.2mm as before.
const BASELINE = { pages: 1, wMm: 100, hMm: 50 };
const rustInfo = qpdfInspect(Buffer.from(rust.pdf));
if (rustInfo.pages !== BASELINE.pages) fail(`pages: rust=${rustInfo.pages} baseline=${BASELINE.pages}`);
const dw = Math.abs(rustInfo.boxesMm[0]!.w - BASELINE.wMm);
const dh = Math.abs(rustInfo.boxesMm[0]!.h - BASELINE.hMm);
if (dw > 0.2 || dh > 0.2) fail(`dimension delta ${dw.toFixed(3)}×${dh.toFixed(3)} mm exceeds 0.2 mm`);
console.log(`· dimensions match recorded baseline: rust ${rustInfo.boxesMm[0]!.w}×${rustInfo.boxesMm[0]!.h} mm (Δ ${dw.toFixed(3)}/${dh.toFixed(3)})`);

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
const leakedEngines = orphanEnginePidsForScope(ENGINE_SCOPE);
if (leakedEngines.length > 0) fail(`orphan engines owned by this parity run: ${leakedEngines.join(', ')}`);
console.log('· no orphan engines owned by this parity run');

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
		rustPdfBytes: rust.pdf.length,
		dimensionDeltaMm: { w: +dw.toFixed(3), h: +dh.toFixed(3) },
	},
	note: 'Cold includes engine spawn per call (ABI renders one session per job); warm is a second back-to-back call. Baseline geometry is qpdf-measured; qpdf is the independent judge.',
};
writeFileSync(join(benchDir, 'rust-parity.json'), JSON.stringify(report, null, 2));
console.log(`· timings: rust cold ${report.label100x50.rustFfiColdMs} ms / warm ${report.label100x50.rustFfiWarmMs} ms`);
console.log(`PARITY PASS (${rustPassed} rust tests; report: .cache/yampdf/bench/rust-parity.json)`);
