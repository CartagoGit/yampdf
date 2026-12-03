#!/usr/bin/env bun
// S11 PDF-backend parity gate: Rust lopdf merge/split/inspect vs the qpdf
// oracle on the SAME real PDFs. Tools convention §3.1 (TS+Bun). The Rust
// side runs pure in-process (no Docker); qpdf runs only here as the oracle.
// Usage: bun tools/scripts/rust/pdf-parity.script.ts
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { dlopen, FFIType, CString, ptr, read } from 'bun:ffi';
import { inspect as qpdfInspect, merge as qpdfMerge } from '../../../core/pdf/backend.service.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const CRATE = join(ROOT, 'rust-core');
const LIB = join(CRATE, 'target/release/libyampdf.so');

function fail(msg: string): never { console.error(`PDF PARITY FAIL: ${msg}`); process.exit(1); }
const sh = (cmd: string, args: string[], cwd = ROOT) => spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

console.log('· cargo build + pdf tests');
if (sh('cargo', ['build', '--release'], CRATE).status !== 0) fail('cargo build');
const t = sh('cargo', ['test', '--release', '--test', 'pdf_parity_spec', '--', '--test-threads=1'], CRATE);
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

	// Rust merge of the same bytes (through a tiny cargo run harness):
	const harness = join(dir, 'harness.rs');
	writeFileSync(harness, `
fn main() {
    let args: Vec<String> = std::env::args().collect();
    let op = &args[1];
    let read = |p: &str| std::fs::read(p).unwrap();
    match op.as_str() {
        "merge" => {
            let inputs: Vec<Vec<u8>> = args[2..args.len()-1].iter().map(|p| read(p)).collect();
            let out = yampdf::pdf_service::merge(&inputs, "merge").unwrap();
            std::fs::write(args.last().unwrap(), out).unwrap();
        }
        "inspect" => {
            let info = yampdf::pdf_service::inspect(&read(&args[2]), "inspect").unwrap();
            let boxes: Vec<String> = info.boxes_mm.iter().map(|(w,h)| format!("[{},{}]", w, h)).collect();
            println!("{{\\"pages\\":{},\\"boxes\\":[{}],\\"encrypted\\":{}}}", info.pages, boxes.join(","), info.encrypted);
        }
        "split" => {
            let parts = yampdf::pdf_service::split(&read(&args[2]), &[args[3].clone()], "split").unwrap();
            std::fs::write(&args[4], &parts[0]).unwrap();
        }
        _ => panic!("bad op"),
    }
}
`);
	// compile the harness against the built rlib
	const rlib = join(CRATE, 'target/release/libyampdf.rlib');
	const deps = join(CRATE, 'target/release/deps');
	const hc = sh('rustc', ['--edition', '2021', '-O', harness, '--extern', `yampdf=${rlib}`, '-L', deps, '-o', join(dir, 'harness')], CRATE);
	if (hc.status !== 0) fail(`harness compile:\n${(hc.stderr ?? '').slice(-800)}`);
	const H = join(dir, 'harness');

	const rMergedPath = join(dir, 'rust-merged.pdf');
	const rm = sh(H, ['merge', lp, ap, lp, rMergedPath]);
	if (rm.status !== 0) fail(`rust merge run: ${rm.stderr}`);
	const rMerged = readFileSync(rMergedPath);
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
	const ri2 = sh(H, ['inspect', join(dir, 'q-merged.pdf')]);
	if (ri2.status !== 0) fail(`rust inspect run: ${ri2.stderr}`);
	const rj = JSON.parse(ri2.stdout.trim()) as { pages: number; boxes: [number, number][] };
	if (rj.pages !== qInfo.pages) fail(`inspect pages rust=${rj.pages} qpdf=${qInfo.pages}`);
	for (let i = 0; i < rj.pages; i++) {
		if (Math.abs(rj.boxes[i]![0] - qInfo.boxesMm[i]!.w) > 0.01) fail(`inspect w delta page ${i}`);
		if (Math.abs(rj.boxes[i]![1] - qInfo.boxesMm[i]!.h) > 0.01) fail(`inspect h delta page ${i}`);
	}
	console.log('· inspect parity: rust == qpdf on the same merged PDF');

	// split parity: rust split of qpdf merge, judged by qpdf
	const sp = join(dir, 'rust-split.pdf');
	const sr = sh(H, ['split', join(dir, 'q-merged.pdf'), '1-2', sp]);
	if (sr.status !== 0) fail(`rust split run: ${sr.stderr}`);
	const sInfo = qpdfInspect(readFileSync(sp));
	if (sInfo.pages !== 2) fail(`split pages=${sInfo.pages}`);
	console.log('· split parity: 1-2 → 2 pages, qpdf-verified');
	console.log(`PDF PARITY PASS (${rustTests} rust pdf tests + cross-oracle checks)`);
} finally { rmSync(dir, { recursive: true, force: true }); }