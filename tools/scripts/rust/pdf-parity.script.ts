#!/usr/bin/env bun
// PDF-backend parity gate: lopdf merge/split/inspect vs the independent qpdf
// oracle on the SAME real PDFs. Tools convention §3.1 (TS+Bun). The Rust
// side runs pure in-process (no Docker); qpdf runs only here as the oracle.
// Usage: bun tools/scripts/rust/pdf-parity.script.ts
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { dlopen, FFIType, CString, ptr, read } from 'bun:ffi';
import { qpdfInspect, qpdfMerge } from '../../../libs/native/qpdf.helper.ts';
import { ensureWorker, workerCall, workerPdf, workerJson } from '../../../libs/native/worker.helper.ts';
import { canonicalBuildOutputs, runCachedCargo } from './cargo-cache.service.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const CRATE = productPaths(ROOT).core;
const LIB = join(CRATE, 'target/release/libyampdf.so');

function fail(msg: string): never { console.error(`PDF PARITY FAIL: ${msg}`); process.exit(1); }
const sh = (cmd: string, args: string[], cwd = ROOT) => spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

console.log('· cargo build + pdf tests');
if (runCachedCargo({ cwd: CRATE, root: ROOT, profile: 'release', cargoArgs: ['build', '--release'], outputs: canonicalBuildOutputs(['build', '--release']) }).exitCode !== 0) fail('cargo build');
const t = sh(process.execPath, ['tools/scripts/rust/cargo-cache.script.ts', '--run', ROOT, 'release', '--', 'test', '--release', '--test', 'pdf_parity_spec', '--', '--test-threads=1']);
if (t.status !== 0) fail(`cargo pdf tests:\n${(t.stdout + t.stderr).slice(-1200)}`);
const rustTests = [...(t.stdout + t.stderr).matchAll(/(\d+) passed/g)].reduce((a, m) => a + Number(m[1]), 0);

if (!existsSync(LIB)) fail('libyampdf.so missing');
const lib = dlopen(LIB, {
	yampdf_render_json: { args: [FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr], returns: FFIType.i32 },
	yampdf_free: { args: [FFIType.ptr, FFIType.u64], returns: FFIType.void },
});
function ffiRender(job: unknown): Uint8Array {
	const jb = Buffer.from(JSON.stringify(job) + '\0');
	const op = new BigUint64Array(1), ol = new BigUint64Array(1), oj = new BigUint64Array(1);
	const rc = lib.symbols.yampdf_render_json(ptr(jb), null, ptr(op), ptr(ol), ptr(oj));
	if (rc !== 0) { const e = new CString(Number(oj[0])).toString(); lib.symbols.yampdf_free(Number(oj[0]) as unknown as null, 0); fail(`render: ${e}`); }
	const p = Number(op[0]), len = Number(ol[0]);
	const out = new Uint8Array(len);
	for (let i = 0; i < len; i++) out[i] = read.u8(p, i);
	lib.symbols.yampdf_free(p as unknown as null, len);
	return out;
}

// Real fixtures: label 100x50 + A4 doc, rendered by the RUST core.
const label = ffiRender({ contractVersion: 0, operation: 'render', html: '<style>@page{size:100mm 50mm;margin:0}h1{font-size:12pt}</style><h1>label</h1>', size: ['100mm', '50mm'] });
const a4 = ffiRender({ contractVersion: 0, operation: 'render', html: '<style>@page{size:A4;margin:20mm}h1{font-size:14pt}</style><h1>doc</h1>', size: 'A4' });

// Rust merge/split/inspect via cargo test already proved internal consistency;
// here we cross-check the RUST-produced bytes against the QPDF oracle and
// vice versa (qpdf merge of the same inputs → Rust inspect must agree).
const dir = mkdtempSync(join(ROOT, '.cache/yampdf/pdf-parity-'));
try {
	const lp = join(dir, 'label.pdf'), ap = join(dir, 'a4.pdf');
	writeFileSync(lp, label); writeFileSync(ap, a4);

	// qpdf oracle merge (mixed sizes) → Rust inspect via cargo? Use qpdf inspect
	// on both and compare boxes; then Rust merge output is validated by qpdf.
	const qMerged = qpdfMerge([lp, ap, lp]);
	const qInfo = qpdfInspect(qMerged);
	if (qInfo.pages !== 3) fail(`qpdf merged pages=${qInfo.pages}`);

	// Rust merge/split/inspect of the same bytes through the REAL native
	// worker (framed protocol v0 — the exact surface the bindings consume).
	// No ad-hoc rustc harness: cargo test + cargo build emit differently-
	// hashed dep rlibs into target/release/deps and rustc cannot pick the
	// right serde_json on a fresh runner (E0463). The worker binary is
	// cargo-linked, always consistent.
	ensureWorker();

	const rMergedPath = join(dir, 'rust-merged.pdf');
	const rMerged = workerPdf({ contractVersion: 0, operation: 'merge', inputs: [lp, ap, lp] });
	writeFileSync(rMergedPath, rMerged);
	// qpdf oracle judges the RUST merge:
	const rInfo = qpdfInspect(rMerged);
	if (rInfo.pages !== 3) fail(`rust merged pages=${rInfo.pages}`);
	for (let i = 0; i < 3; i++) {
		const dw = Math.abs(rInfo.boxesMm[i]!.w - qInfo.boxesMm[i]!.w);
		const dh = Math.abs(rInfo.boxesMm[i]!.h - qInfo.boxesMm[i]!.h);
		if (dw > 0.01 || dh > 0.01) fail(`box ${i} delta ${dw.toFixed(4)}/${dh.toFixed(4)} mm > 0.01`);
	}
	console.log(`· merge parity: 3 pages, boxes Δ≤0.01mm (rust ${rInfo.boxesMm.map(b => `${b.w}×${b.h}`).join(', ')})`);

	// Rust inspect of the qpdf merge must agree with qpdf inspect:
	writeFileSync(join(dir, 'q-merged.pdf'), qMerged);
	const rj = workerJson<{ pages: number; boxesMm: { w: number; h: number }[]; encrypted: boolean }>(
		{ contractVersion: 0, operation: 'inspect', inputs: [join(dir, 'q-merged.pdf')] });
	if (rj.pages !== qInfo.pages) fail(`inspect pages rust=${rj.pages} qpdf=${qInfo.pages}`);
	for (let i = 0; i < rj.pages; i++) {
		if (Math.abs(rj.boxesMm[i]!.w - qInfo.boxesMm[i]!.w) > 0.01) fail(`inspect w delta page ${i}`);
		if (Math.abs(rj.boxesMm[i]!.h - qInfo.boxesMm[i]!.h) > 0.01) fail(`inspect h delta page ${i}`);
	}
	console.log('· inspect parity: rust == qpdf on the same merged PDF');

	// split parity: rust split of qpdf merge, judged by qpdf
	const sp = join(dir, 'rust-split.pdf');
	const sr = workerCall([{ contractVersion: 0, operation: 'split', inputs: [join(dir, 'q-merged.pdf')], ranges: ['1-2'] }]);
	const sf = sr.frames[0];
	if (!sf || !sf.header.ok || sf.header.kind !== 'pdf') fail(`split: ${sf ? sf.header.code + ' ' + sf.header.message : 'no frame'}`);
	writeFileSync(sp, sf.payload);
	const sInfo = qpdfInspect(readFileSync(sp));
	if (sInfo.pages !== 2) fail(`split pages=${sInfo.pages}`);
	console.log('· split parity: 1-2 → 2 pages, qpdf-verified');
	console.log(`PDF PARITY PASS (${rustTests} rust pdf tests + cross-oracle checks)`);
} finally { rmSync(dir, { recursive: true, force: true }); }
