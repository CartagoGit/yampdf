#!/usr/bin/env bun
// Native-worker client for the parity gates: spawn the REAL yampdf-worker
// binary and speak framed protocol v0 (4B BE header length + JSON header +
// payload), exactly like the TS/Python/PHP bindings do. Test-time only.
// Replaces ad-hoc `rustc --extern … -L target/release/deps` harnesses:
// those broke on fresh CI runners (E0463 can't find crate serde_json)
// because cargo test and cargo build emit differently-hashed dep rlibs
// into the same deps dir, and rustc cannot disambiguate them. The worker
// binary is cargo-linked (always consistent) and is the product surface
// the bindings actually consume — judging through it is stronger parity.
// Tools convention §3.1 (TS+Bun).
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { productPaths } from './product-path.helper.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const PRODUCT = productPaths(ROOT);
export const WORKER_BIN = join(PRODUCT.core, 'target/release/yampdf-worker');

export function ensureWorker(): void {
	if (existsSync(WORKER_BIN)) return;
	const cargoCacheScript = join(ROOT, 'tools/scripts/rust/cargo-cache.script.ts');
	const r = spawnSync(process.execPath, ['run', cargoCacheScript, '--run', ROOT, 'release', '--', 'build', '--release', '--bin', 'yampdf-worker'], {
		cwd: PRODUCT.core, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
		timeout: 300000,
	});
	if (r.status !== 0 || r.error || !existsSync(WORKER_BIN)) {
		throw new Error(`worker build failed: ${(r.stderr ?? '').slice(-400)}`);
	}
}

interface Frame { ok: boolean; kind?: 'pdf' | 'json'; payloadLength?: number; code?: string; operation?: string; message?: string }

export interface WorkerResult {
	frames: Array<{ header: Frame; payload: Buffer }>;
	status: number | null;
	stderr: string;
}

/** Send job lines (one JSON per line) to a fresh worker process; parse all frames. */
export function workerCall(jobs: unknown[], env: Record<string, string> = {}): WorkerResult {
	ensureWorker();
	const input = jobs.map((j) => JSON.stringify(j)).join('\n') + '\n';
	const r = spawnSync(WORKER_BIN, [], {
		input, maxBuffer: 256 * 1024 * 1024, timeout: 300000,
		env: { ...process.env, ...env },
	});
	const buf = (r.stdout ?? Buffer.alloc(0)) as Buffer;
	const frames: Array<{ header: Frame; payload: Buffer }> = [];
	let off = 0;
	while (off + 4 <= buf.length) {
		const hlen = buf.readUInt32BE(off); off += 4;
		if (off + hlen > buf.length) throw new Error('truncated frame header');
		const header = JSON.parse(buf.subarray(off, off + hlen).toString('utf8')) as Frame; off += hlen;
		const plen = header.payloadLength ?? 0;
		if (off + plen > buf.length) throw new Error('truncated frame payload');
		frames.push({ header, payload: buf.subarray(off, off + plen) }); off += plen;
	}
	return { frames, status: r.status, stderr: (r.stderr ?? Buffer.alloc(0)).toString('utf8') };
}

/** One job expected to succeed with a PDF payload. Throws with the frame diagnostic otherwise. */
export function workerPdf(job: unknown, env: Record<string, string> = {}): Buffer {
	const r = workerCall([job], env);
	const f = r.frames[0];
	if (!f || !f.header.ok || f.header.kind !== 'pdf') {
		throw new Error(`worker pdf: ${f ? `${f.header.code} ${f.header.message}` : `no frame (exit ${r.status}) ${r.stderr.slice(0, 200)}`}`);
	}
	return f.payload;
}

/** One job expected to succeed with a JSON payload. */
export function workerJson<T>(job: unknown, env: Record<string, string> = {}): T {
	const r = workerCall([job], env);
	const f = r.frames[0];
	if (!f || !f.header.ok || f.header.kind !== 'json') {
		throw new Error(`worker json: ${f ? `${f.header.code} ${f.header.message}` : `no frame (exit ${r.status}) ${r.stderr.slice(0, 200)}`}`);
	}
	return JSON.parse(f.payload.toString('utf8')) as T;
}
