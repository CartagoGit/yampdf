// YamPdf TS binding client — spawns the private contract worker (one process
// per call batch), speaks the framed protocol, surfaces stable error codes.
// Never searches PATH for an engine; never downloads anything on import.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';

export const packageRequire = createRequire(import.meta.url);
export const packageRoot = dirname(packageRequire.resolve('../package.json'));
const productRoot = join(packageRoot, '../..');
const productLayout = basename(packageRoot) === 'ts' && basename(dirname(packageRoot)) === 'bindings';
const checkout = productLayout && existsSync(join(productRoot, 'core/Cargo.toml'));
const workspaceRoot = checkout && basename(productRoot) === 'yampdf' && basename(dirname(productRoot)) === 'product'
	&& existsSync(join(productRoot, '../../releases/components.json'))
	? resolve(productRoot, '../..') : productRoot;
export const slimRoot = productLayout && existsSync(join(productRoot, 'core/contract/job.schema.json'))
	? productRoot : null;

function workerCmd(): { cmd: string; args: string[]; cwd: string } {
	const explicit = process.env.YAMPDF_WORKER;
	const candidates = explicit ? [resolve(explicit)] : [join(packageRoot, 'yampdf-worker')];
	if (!explicit && slimRoot) candidates.push(join(slimRoot, 'yampdf-worker'));
	if (!explicit && checkout) candidates.push(join(productRoot, 'core/target/release/yampdf-worker'));
	const cmd = candidates.find((candidate) => existsSync(candidate));
	if (cmd) return { cmd, args: [], cwd: checkout ? workspaceRoot : process.cwd() };
	throw new YamPdfBindingError({
		code: 'ENGINE_UNAVAILABLE', operation: 'worker',
		message: 'native yampdf-worker not found in package; build core or set YAMPDF_WORKER to an explicit binary path',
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

/**
 * The code a caller may rely on, decided from the failure the SAME WAY the
 * core decides it (core/src/contract/errors_constant.rs, classify_engine_failure).
 *
 * A worker that ran out of time is RENDER_TIMEOUT — not IO_ERROR. A
 * caller that catches IO_ERROR to mean "the transport broke" must not
 * also catch a render that simply took too long, and the core has said
 * so since the classification was introduced: a socket that had nothing
 * to read until its timeout is a timeout, not a broken pipe.
 *
 * A worker that could not be STARTED is ENGINE_UNAVAILABLE — the core's
 * own rule maps a spawn failure and "No such file" to that code. The
 * distinction is the one every binding now answers the same way: a
 * failure BEFORE the worker ran is an unavailable engine, a failure
 * AFTER it ran is a broken transport.
 *
 * ONE function, so callWorker and callSplit can never drift apart.
 */
export function classifyFailure(message: string, operation: string): YamPdfBindingError {
        const code = /RENDER_TIMEOUT|timed out|ETIMEDOUT/i.test(message) ? 'RENDER_TIMEOUT'
                : /Resource temporarily unavailable|WouldBlock|os error 11/i.test(message) ? 'RENDER_TIMEOUT'
                // A failure to START the worker: the binary is missing, it
                // cannot be executed, or its interpreter is not there. The
                // core maps "No such file" and "spawn" to ENGINE_UNAVAILABLE.
                : /ENGINE_UNAVAILABLE|No such file|ENOENT|EACCES|EPERM|ENOEXEC|spawn/i.test(message) ? 'ENGINE_UNAVAILABLE'
                : /version/i.test(message) && /mismatch/i.test(message) ? 'ENGINE_VERSION_MISMATCH'
                : 'IO_ERROR';
        return new YamPdfBindingError({ code, operation, message: message.slice(0, 300) });
}

/**
 * The failure of a spawn, in one place: both worker paths call it, so the
 * same failure is always reported the same way.
 */
function spawnFailure(error: unknown, operation: string): YamPdfBindingError {
        const err = error as NodeJS.ErrnoException;
        const code = err?.code ?? '';
        const message = code ? `${code}: ${err.message}` : String(error);
        return classifyFailure(message, operation);
}

/** Send jobs, receive one result per job (Buffer for pdf, parsed JSON for json).
 * split returns multiple pdf frames for one job — use callSplit. */
export function callWorker(jobs: unknown[], opts: ClientOptions = {}, results = jobs.length): (Buffer | unknown)[] {
        const w = workerCmd();
        const r = spawnSync(w.cmd, w.args, {
                input: jobs.map((j) => JSON.stringify(j)).join('\n'),
                cwd: w.cwd, encoding: null, maxBuffer: 512 * 1024 * 1024,
                timeout: opts.timeoutMs ?? 120000,
                env: { ...process.env, ...(opts.enginePath ? { YAMPDF_CHROME: opts.enginePath } : {}) },
        });
        if (r.error) throw spawnFailure(r.error, 'worker');
        if (r.status !== 0) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `worker exit ${r.status}: ${(r.stderr ?? Buffer.alloc(0)).toString().slice(0, 300)}` });
        return parseFrames(r.stdout, results);
}

export interface InspectResult { pages: number; boxesMm: { w: number; h: number }[]; encrypted: boolean }

function isInspection(value: unknown): value is InspectResult {
	if (!value || typeof value !== 'object') return false;
	const { pages, boxesMm, encrypted } = value as Partial<InspectResult>;
	return Number.isSafeInteger(pages) && Array.isArray(boxesMm) && pages === boxesMm.length
		&& typeof encrypted === 'boolean'
		&& boxesMm.every((size) => size && Number.isFinite(size.w) && Number.isFinite(size.h));
}

/** Transport for a local caller that already holds base64 and needs final geometry. */
export function mergeEncodedWithInspection(inputsBase64: readonly string[], opts?: ClientOptions): { pdf: Buffer; info: InspectResult } {
	const [pdf, info] = callWorker(
		[{ contractVersion: 0, operation: 'merge', inputsBase64, includeInspection: true }],
		opts,
		2,
	);
	if (!Buffer.isBuffer(pdf) || !isInspection(info)) {
		throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'merge', message: 'invalid PDF or inspection frame' });
	}
	return { pdf, info };
}

/** split emits one pdf frame per range; collect them all. */
export function callSplit(job: unknown, ranges: number, opts: ClientOptions = {}): Buffer[] {
        const w = workerCmd();
        const r = spawnSync(w.cmd, w.args, {
                input: JSON.stringify(job), cwd: w.cwd, encoding: null, maxBuffer: 512 * 1024 * 1024,
                timeout: opts.timeoutMs ?? 120000,
                env: { ...process.env, ...(opts.enginePath ? { YAMPDF_CHROME: opts.enginePath } : {}) },
        });
        if (r.error) throw spawnFailure(r.error, 'split');
	if (r.status !== 0) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'split', message: `worker exit ${r.status}` });
	const out = parseFrames(r.stdout, ranges);
	return out as Buffer[];
}

/// Parse the worker's framed answer. Exported so the corruption cases can be
/// proven against the very bytes a hostile or broken transport would send.
/** The cap on a frame header: JSON metadata, never a document. */
const HEADER_CAP = 64 * 1024;

export function parseFrames(stdout: Buffer, expected: number): (Buffer | unknown)[] {
	const results: (Buffer | unknown)[] = [];
	let buf = stdout;
	while (buf.length > 0) {
		if (buf.length < 4) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: 'truncated frame header' });
		const hlen = buf.readUInt32BE(0);
		// The header is JSON METADATA: a header that announces more than the
		// cap allows is a lie, and it is refused before anything is allocated
		// for it.
		if (hlen > HEADER_CAP) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `frame header too large: ${hlen} bytes announced (the cap is ${HEADER_CAP})` });
		// The header must be WHOLE: a header that announces more bytes than
		// arrived is a truncated frame, not a shorter one.
		if (buf.length < 4 + hlen) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `truncated frame header: ${hlen} bytes announced, ${Math.max(0, buf.length - 4)} available` });
		// The header must be JSON: a raw parse error is the LANGUAGE's
		// exception, and the contract promises the binding's own stable
		// diagnostic.
		let header: Frame;
		try {
			header = JSON.parse(buf.subarray(4, 4 + hlen).toString('utf8')) as Frame;
		} catch {
			throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: 'frame header is not JSON' });
		}
		if (header === null || typeof header !== 'object') {
			throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: 'frame header is not an object' });
		}
		if (header.ok === false) {
			// An error frame must CARRY its diagnostic: a frame that says
			// "not ok" and names no code is still a broken frame.
			if (typeof header.code !== 'string' || typeof header.operation !== 'string' || typeof header.message !== 'string') {
				throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: 'the error frame carries no diagnostic' });
			}
			throw new YamPdfBindingError({ code: header.code, operation: header.operation, message: header.message });
		}
		if (header.ok !== true) {
			throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: 'the frame header has no ok flag' });
		}
		// The kind is WHITELISTED: an unknown kind is not a document and not
		// an answer, and parsing it as JSON would throw the language's own
		// exception.
		if (header.kind !== 'pdf' && header.kind !== 'json') {
			throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `unknown frame kind: ${String(header.kind)}` });
		}
		// The payloadLength is a NON-NEGATIVE INTEGER: a string makes the
		// slice arithmetic throw, a fraction truncates it and a negative one
		// produces an empty payload where a document was announced.
		// A MISSING length is refused too: a frame that says "ok" and
		// names no length is a frame that lies about carrying a document,
		// and reading it as an empty payload hands the caller a document
		// with no pages.
		if (header.payloadLength === undefined) {
			throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: 'the frame header announces no payload length' });
		}
		const plen = header.payloadLength;
		if (typeof plen !== 'number' || !Number.isInteger(plen) || plen < 0) {
			throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `the frame header announces an invalid payload length: ${String(header.payloadLength)}` });
		}
		// The payload must be EXACTLY as long as it announces: a shorter one is
		// a truncated document, and returning those bytes would hand the caller
		// half a PDF as if it were whole.
		const available = buf.length - 4 - hlen;
		if (available < plen) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `truncated frame payload: ${plen} bytes announced, ${Math.max(0, available)} available` });
		const payload = buf.subarray(4 + hlen, 4 + hlen + plen);
		if (header.kind === 'pdf') {
			results.push(Buffer.from(payload));
		} else {
			// A JSON answer is JSON: a payload that is not JSON is a broken
			// frame, answered with the stable code.
			try {
				results.push(JSON.parse(payload.toString('utf8')));
			} catch {
				throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: 'the frame payload is not JSON' });
			}
		}
		buf = buf.subarray(4 + hlen + plen);
	}
	// The count is EXACT: extra frames are as much a lie as missing ones.
	if (results.length !== expected) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `expected ${expected} results, got ${results.length}` });
	return results;
}
