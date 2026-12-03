// YamPdf TS binding client — spawns the private contract worker (one process
// per call batch), speaks the framed protocol, surfaces stable error codes.
// Never searches PATH for an engine; never downloads anything on import.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
/** Repo root (workspace layout; packaging resolves this at build time, S6). */
const ROOT = join(HERE, '../../..');
const WORKER = join(ROOT, 'core/worker/worker.service.ts');
/** Packaged layout: a compiled yampdf-worker sits at the package root and
 * needs no bun runtime; prefer it when present (S6 slim TAR). */
const COMPILED_WORKER = join(ROOT, 'yampdf-worker');
/** S11: the NATIVE Rust worker (repo build) — same framed protocol, no bun
 * needed. Preferred when built; YAMPDF_WORKER overrides explicitly. */
const NATIVE_WORKER = join(ROOT, 'rust-core/target/release/yampdf-worker');
function workerCmd(runtime?: string): { cmd: string; args: string[] } {
	const explicit = process.env.YAMPDF_WORKER;
	if (explicit && existsSync(explicit)) return { cmd: explicit, args: [] };
	if (existsSync(COMPILED_WORKER)) return { cmd: COMPILED_WORKER, args: [] };
	if (existsSync(NATIVE_WORKER)) return { cmd: NATIVE_WORKER, args: [] };
	return { cmd: runtime ?? 'bun', args: [WORKER] };
}

export interface ClientOptions {
	/** Explicit approved engine path (never PATH search). */
	enginePath?: string;
	/** Per-call timeout ms (default 120000). */
	timeoutMs?: number;
	/** Worker runtime command (default 'bun'). */
	runtime?: string;
}

export interface Diagnostic { code: string; operation: string; message: string }
export class YamPdfBindingError extends Error {
	readonly diagnostic: Diagnostic;
	constructor(d: Diagnostic) { super(`[${d.code}] ${d.operation}: ${d.message}`); this.diagnostic = d; }
}

interface Frame { ok: boolean; kind?: 'pdf' | 'json'; payloadLength?: number; code?: string; operation?: string; message?: string }

/** Send jobs, receive one result per job (Buffer for pdf, parsed JSON for json).
 * split returns multiple pdf frames for one job — use callSplit. */
export function callWorker(jobs: unknown[], opts: ClientOptions = {}): (Buffer | unknown)[] {
	const w = workerCmd(opts.runtime);
	const r = spawnSync(w.cmd, w.args, {
		input: jobs.map((j) => JSON.stringify(j)).join('\n'),
		cwd: ROOT, encoding: null, maxBuffer: 512 * 1024 * 1024,
		timeout: opts.timeoutMs ?? 120000,
		env: { ...process.env, ...(opts.enginePath ? { YAMPDF_CHROME: opts.enginePath } : {}) },
	});
	if (r.error) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: String(r.error) });
	if (r.status !== 0) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `worker exit ${r.status}: ${(r.stderr ?? Buffer.alloc(0)).toString().slice(0, 300)}` });
	return parseFrames(r.stdout, jobs.length);
}

/** split emits one pdf frame per range; collect them all. */
export function callSplit(job: unknown, ranges: number, opts: ClientOptions = {}): Buffer[] {
	const w = workerCmd(opts.runtime);
	const r = spawnSync(w.cmd, w.args, {
		input: JSON.stringify(job), cwd: ROOT, encoding: null, maxBuffer: 512 * 1024 * 1024,
		timeout: opts.timeoutMs ?? 120000,
		env: { ...process.env, ...(opts.enginePath ? { YAMPDF_CHROME: opts.enginePath } : {}) },
	});
	if (r.status !== 0) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'split', message: `worker exit ${r.status}` });
	const out = parseFrames(r.stdout, ranges);
	return out as Buffer[];
}

function parseFrames(stdout: Buffer, expected: number): (Buffer | unknown)[] {
	const results: (Buffer | unknown)[] = [];
	let buf = stdout;
	while (buf.length > 0) {
		if (buf.length < 4) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: 'truncated frame header' });
		const hlen = buf.readUInt32BE(0);
		const header = JSON.parse(buf.subarray(4, 4 + hlen).toString('utf8')) as Frame;
		if (!header.ok) throw new YamPdfBindingError({ code: header.code!, operation: header.operation!, message: header.message! });
		const plen = header.payloadLength ?? 0;
		const payload = buf.subarray(4 + hlen, 4 + hlen + plen);
		results.push(header.kind === 'pdf' ? Buffer.from(payload) : JSON.parse(payload.toString('utf8')));
		buf = buf.subarray(4 + hlen + plen);
	}
	if (results.length < expected) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `expected ${expected} results, got ${results.length}` });
	return results;
}