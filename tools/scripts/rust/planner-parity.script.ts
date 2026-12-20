#!/usr/bin/env bun
// Planner parity gate: execute() vs RECORDED expected geometry (qpdf-
// measured) — page counts + dimensions within 0.2mm, batch order, stable
// errors. Tools convention §3.1 (TS+Bun).
// Usage: bun tools/scripts/rust/planner-parity.script.ts
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { qpdfInspect } from '../../../libs/native/qpdf.helper.ts';
import { ensureWorker, workerCall } from '../../../libs/native/worker.helper.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { canonicalBuildOutputs, runCachedCargo } from './cargo-cache.service.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const CRATE = productPaths(ROOT).core;
function fail(msg: string): never { console.error(`PLANNER PARITY FAIL: ${msg}`); process.exit(1); }
const sh = (cmd: string, args: string[], cwd = ROOT) => spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

console.log('· cargo build + planner tests');
if (runCachedCargo({ cwd: CRATE, root: ROOT, profile: 'release', cargoArgs: ['build', '--release'], outputs: canonicalBuildOutputs(['build', '--release']) }).exitCode !== 0) fail('cargo build');
const t = sh(process.execPath, ['tools/scripts/rust/cargo-cache.script.ts', '--run', ROOT, 'release', '--', 'test', '--release', '--test', 'planner_parity_spec', '--', '--test-threads=1']);
if (t.status !== 0) fail(`cargo planner tests:\n${(t.stdout + t.stderr).slice(-1500)}`);
const rustTests = [...(t.stdout + t.stderr).matchAll(/(\d+) passed/g)].reduce((a, m) => a + Number(m[1]), 0);

// Cross-oracle: same jobs through the REAL native worker (framed protocol
// v0 — the surface bindings consume), qpdf judges the outputs. No ad-hoc
// rustc harness (E0463 on fresh runners: cargo test/build dep-hash split).
ensureWorker();
const dir = mkdtempSync(join(ROOT, '.cache/yampdf/planner-parity-'));
try {
	// worker resolves the engine itself (YAMPDF_ENGINE/cache walk-up).
	const H = (jobPath: string, outPath: string) => {
		const job = JSON.parse(readFileSync(jobPath, 'utf8')) as unknown;
		const r = workerCall([job]);
		const f = r.frames[0];
		if (!f || !f.header.ok || f.header.kind !== 'pdf') {
			return { status: 1, stderr: f ? `${f.header.code} ${f.header.message}` : `no frame (exit ${r.status}) ${r.stderr.slice(0, 200)}` };
		}
		writeFileSync(outPath, f.payload);
		return { status: 0, stderr: '' };
	};

	const jobs: { name: string; job: Record<string, unknown>; expect: { pages: number; boxes: [number, number][]; contentBoxes?: [number, number][]; contentMarginsMm?: number[] } }[] = [
		{ name: 'label', expect: { pages: 1, boxes: [[99.822, 50.123]] }, job: { contractVersion: 0, operation: 'render', html: '<style>@page{size:100mm 50mm;margin:0}h1{font-size:12pt}</style><h1>label</h1>', size: ['100mm', '50mm'] } },
		{ name: 'a4-margin-20mm', expect: { pages: 1, boxes: [[209.889, 297.011]], contentBoxes: [[169.672, 256.794]], contentMarginsMm: [20] }, job: { contractVersion: 0, operation: 'render', html: '<h1>margin</h1>', size: 'A4', margin: '20mm' } },
		{ name: 'batch-mixed', expect: { pages: 3, boxes: [[99.822, 50.123], [209.889, 297.011], [148.167, 209.889]] }, job: { contractVersion: 0, operation: 'renderBatch', documents: [
			{ contractVersion: 0, operation: 'render', html: '<style>@page{size:100mm 50mm;margin:0}</style><h1>a</h1>', size: ['100mm', '50mm'] },
			{ contractVersion: 0, operation: 'render', html: '<style>@page{size:A4;margin:20mm}</style><h1>b</h1>', size: 'A4' },
			{ contractVersion: 0, operation: 'render', html: '<style>@page{size:A5;margin:10mm}</style><h1>c</h1>', size: 'A5' },
		] } },
		{ name: 'repeat-25', expect: { pages: 25, boxes: Array.from({ length: 25 }, () => [99.822, 50.123] as [number, number]) }, job: { contractVersion: 0, operation: 'repeat', html: '<style>@page{size:100mm 50mm;margin:0}</style><h1>x</h1>', size: ['100mm', '50mm'], repeat: { count: 25 } } },
	];
	for (const { name, job, expect } of jobs) {
		const jp = join(dir, `${name}.json`);
		writeFileSync(jp, JSON.stringify(job));
		const rp = join(dir, `${name}-rust.pdf`);
		const t0 = performance.now();
		const rr = H(jp, rp);
		const rustMs = performance.now() - t0;
		if (rr.status !== 0) fail(`${name} rust: ${rr.stderr.slice(0, 300)}`);
		const ri = qpdfInspect(rp);
		if (ri.pages !== expect.pages) fail(`${name} pages rust=${ri.pages} expected=${expect.pages}`);
		for (let i = 0; i < ri.pages; i++) {
			const dw = Math.abs(ri.boxesMm[i]!.w - expect.boxes[i]![0]);
			const dh = Math.abs(ri.boxesMm[i]!.h - expect.boxes[i]![1]);
			if (dw > 0.2 || dh > 0.2) fail(`${name} page ${i} delta ${dw.toFixed(3)}/${dh.toFixed(3)}mm`);
			if (expect.contentBoxes) {
				const contentBox = ri.contentBoxesMm?.[i];
				if (!contentBox) fail(`${name} page ${i} qpdf content box unavailable`);
				const cw = Math.abs(contentBox.w - expect.contentBoxes[i]![0]);
				const ch = Math.abs(contentBox.h - expect.contentBoxes[i]![1]);
				if (cw > 0.3 || ch > 0.3) fail(`${name} page ${i} content delta ${cw.toFixed(3)}/${ch.toFixed(3)}mm`);
				const marginMm = expect.contentMarginsMm?.[i];
				if (marginMm !== undefined) {
					const relationW = Math.abs(contentBox.w - (ri.boxesMm[i]!.w - 2 * marginMm));
					const relationH = Math.abs(contentBox.h - (ri.boxesMm[i]!.h - 2 * marginMm));
					if (relationW > 0.3 || relationH > 0.3) fail(`${name} page ${i} content box does not equal page minus ${marginMm}mm margins: ${relationW.toFixed(3)}/${relationH.toFixed(3)}mm`);
				}
			}
		}
		console.log(`· ${name}: ${ri.pages} pages, Δ≤0.3mm content / 0.2mm page vs recorded baseline — rust ${rustMs.toFixed(0)}ms`);
	}
	// stable error parity before engine
	for (const [job, code] of [
		[{ contractVersion: 0, operation: 'render' }, 'INVALID_INPUT'],
		[{ contractVersion: 0, operation: 'render', htmlFile: '/nonexistent-r11.html' }, 'RESOURCE_MISSING'],
	] as const) {
		const jp = join(dir, 'bad.json'); writeFileSync(jp, JSON.stringify(job));
		const rr = H(jp, join(dir, 'bad.pdf'));
		if (rr.status === 0 || !rr.stderr.includes(code)) fail(`error parity expected ${code}: ${rr.stderr.slice(0, 200)}`);
	}
	console.log('· stable error codes match before engine spawn');
	console.log(`PLANNER PARITY PASS (${rustTests} rust planner tests + qpdf-judged baseline)`);
} finally { rmSync(dir, { recursive: true, force: true }); }
