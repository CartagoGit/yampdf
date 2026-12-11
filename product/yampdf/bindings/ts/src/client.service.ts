// YamPdf TS binding client — spawns the private contract worker (one process
// per call batch), speaks the framed protocol, surfaces stable error codes.
// Never searches PATH for an engine; never downloads anything on import.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { parseFrames, YamPdfBindingError } from './worker-frame.service.ts';
import type { InspectResult } from './index.ts';

export { parseFrames, YamPdfBindingError, type Diagnostic } from './worker-frame.service.ts';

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
export function callWorker(
	jobs: unknown[],
	opts: ClientOptions = {},
	results = jobs.length,
	workingDirectory?: string,
): (Buffer | unknown)[] {
        const w = workerCmd();
        const r = spawnSync(w.cmd, w.args, {
                input: jobs.map((j) => JSON.stringify(j)).join('\n'),
                cwd: workingDirectory ?? w.cwd, encoding: null, maxBuffer: 512 * 1024 * 1024,
                timeout: opts.timeoutMs ?? 120000,
                env: { ...process.env, ...(opts.enginePath ? { YAMPDF_CHROME: opts.enginePath } : {}) },
        });
        if (r.error) throw spawnFailure(r.error, 'worker');
        if (r.status !== 0) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `worker exit ${r.status}: ${(r.stderr ?? Buffer.alloc(0)).toString().slice(0, 300)}` });
        return parseFrames(r.stdout, results);
}

function isInspection(value: unknown): value is InspectResult {
	if (!value || typeof value !== 'object') return false;
	const { pages, boxesMm, encrypted } = value as Partial<InspectResult>;
	return Number.isSafeInteger(pages) && Array.isArray(boxesMm) && pages === boxesMm.length
		&& typeof encrypted === 'boolean'
		&& boxesMm.every((size) => size && Number.isFinite(size.w) && Number.isFinite(size.h));
}

const MERGE_WORK_KEYS = [
	'decodedDocuments', 'decodedBytes', 'sourcePages', 'sourceObjectIds', 'importedObjects',
	'remappedReferences', 'cumulativeEstimatedParsedGraphBytes', 'estimatedOutputGraphBytes',
	'estimatedPeakRetainedGraphBytes', 'outputBytes', 'requestBytes',
] as const;

export type MergeWork = Readonly<Record<(typeof MERGE_WORK_KEYS)[number], number>>;

function isMergeWork(value: unknown): value is MergeWork {
	if (!value || typeof value !== 'object') return false;
	const candidate = value as Partial<MergeWork>;
	return MERGE_WORK_KEYS.every((key) => Number.isSafeInteger(candidate[key]) && candidate[key]! >= 0);
}

/** Transport for a local caller that already holds base64 and needs final geometry. */
export function mergeEncodedWithInspection(
	inputsBase64: readonly string[],
	opts?: ClientOptions & { readonly includeMergeMetrics?: boolean },
): { pdf: Buffer; info: InspectResult; mergeMetrics?: MergeWork } {
	const measure = opts?.includeMergeMetrics === true;
	const [pdf, info] = callWorker(
		[{ contractVersion: 0, operation: 'merge', inputsBase64, includeInspection: true,
			...(measure ? { includeMergeMetrics: true } : {}) }],
		opts,
		2,
	);
	if (!Buffer.isBuffer(pdf) || !isInspection(info)) {
		throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'merge', message: 'invalid PDF or inspection frame' });
	}
	if (!measure) return { pdf, info };
	const { mergeMetrics, ...inspection } = info as InspectResult & { mergeMetrics?: unknown };
	if (!isMergeWork(mergeMetrics) || mergeMetrics.outputBytes !== pdf.byteLength || mergeMetrics.sourcePages !== info.pages) {
		throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'merge', message: 'invalid merge work metrics' });
	}
	return { pdf, info: inspection, mergeMetrics };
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
