// YamPdf TS binding client — spawns the private contract worker (one process
// per call batch), speaks the framed protocol, surfaces stable error codes.
// Never searches PATH for an engine; never downloads anything on import.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
/** Repo root (workspace layout; packaging resolves this at build time). */
const ROOT = join(HERE, '../../..');
/** The ONLY worker is the native Rust binary: packaged layout (yampdf-worker
 * at the package root, slim TAR) or the repo build (core/target/release).
 * Missing binary is an actionable diagnostic, never a silent degraded path. */
const COMPILED_WORKER = join(ROOT, 'yampdf-worker');
const NATIVE_WORKER = join(ROOT, 'core/target/release/yampdf-worker');
function workerCmd(_runtime?: string): { cmd: string; args: string[] } {
	const explicit = process.env.YAMPDF_WORKER;
	if (explicit && existsSync(explicit)) return { cmd: explicit, args: [] };
	if (existsSync(COMPILED_WORKER)) return { cmd: COMPILED_WORKER, args: [] };
	if (existsSync(NATIVE_WORKER)) return { cmd: NATIVE_WORKER, args: [] };
	throw new YamPdfBindingError({
		code: 'ENGINE_UNAVAILABLE', operation: 'worker',
		message: 'native yampdf-worker not built: run `cargo build --release` in core/ (or bun tools/scripts/rust/build.script.ts), or set YAMPDF_WORKER to the binary',
	});
}

export interface ClientOptions {
	/** Explicit approved engine path (never PATH search). */
	enginePath?: string;
	/** Per-call timeout ms (default 120000). */
	timeoutMs?: number;
	/** Deprecated no-op: the worker is always the native Rust binary; kept
	 * for API compatibility, ignored. */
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

/// Parse the worker's framed answer. Exported so the corruption cases can be
/// proven against the very bytes a hostile or broken transport would send.
export function parseFrames(stdout: Buffer, expected: number): (Buffer | unknown)[] {
	const results: (Buffer | unknown)[] = [];
	let buf = stdout;
	while (buf.length > 0) {
		if (buf.length < 4) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: 'truncated frame header' });
		const hlen = buf.readUInt32BE(0);
		// The header must be WHOLE: a header that announces more bytes than
		// arrived is a truncated frame, not a shorter one.
		if (buf.length < 4 + hlen) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `truncated frame header: ${hlen} bytes announced, ${Math.max(0, buf.length - 4)} available` });
		const header = JSON.parse(buf.subarray(4, 4 + hlen).toString('utf8')) as Frame;
		if (!header.ok) throw new YamPdfBindingError({ code: header.code!, operation: header.operation!, message: header.message! });
		const plen = header.payloadLength ?? 0;
		// The payload must be EXACTLY as long as it announces: a shorter one is
		// a truncated document, and returning those bytes would hand the caller
		// half a PDF as if it were whole.
		const available = buf.length - 4 - hlen;
		if (available < plen) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `truncated frame payload: ${plen} bytes announced, ${Math.max(0, available)} available` });
		const payload = buf.subarray(4 + hlen, 4 + hlen + plen);
		results.push(header.kind === 'pdf' ? Buffer.from(payload) : JSON.parse(payload.toString('utf8')));
		buf = buf.subarray(4 + hlen + plen);
	}
	// The count is EXACT: extra frames are as much a lie as missing ones.
	if (results.length !== expected) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `expected ${expected} results, got ${results.length}` });
	return results;
}