// YamPdf TS binding client — spawns the private contract worker (one process
// per call batch), speaks the framed protocol, surfaces stable error codes.
// Never searches PATH for an engine; never downloads anything on import.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { parseFrames, YamPdfBindingError } from './worker-frame.service.ts';
import type { InspectResult } from './index.ts';
import { nativeTargetForCurrentRuntime } from '../../../../../libs/native/platform-package.service.ts';
import { parseWorkerAssetManifest, type WorkerAssetManifest } from '../../../../../libs/native/worker-assets.service.ts';
import { cachedWorkerPath, provisionWorker } from './worker-download.service.ts';
import workerEnvironmentPolicy from '../../../core/toolchain/worker-environment.json';
import { signingJobs, workerEnvironment } from './worker-environment.service.ts';

const workerDownloadTimeoutMs = 30_000;

export { parseFrames, YamPdfBindingError } from './worker-frame.service.ts';
export type { Diagnostic } from './worker-frame.service.ts';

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

function nativeWorkerCandidates(target = nativeTargetForCurrentRuntime()): string[] {
	if (!target) return [];
	const candidates: string[] = [];
	try {
		const nativeManifest = packageRequire.resolve(`${target.packageName}/package.json`);
		candidates.push(join(dirname(nativeManifest), target.binaryFilename));
	} catch {
		// Slim and workspace layouts also supply the native worker.
	}
	candidates.push(join(packageRoot, target.binaryFilename));
	if (slimRoot) candidates.push(join(slimRoot, target.binaryFilename));
	if (checkout) candidates.push(join(productRoot, 'core/target/release', target.binaryFilename));
	return candidates;
}

interface WorkerCommand {
	cmd: string;
	args: string[];
	cwd: string;
	provisioned: boolean;
}

interface WorkerDownload {
	manifest: WorkerAssetManifest;
	target: string;
	cacheDirectory?: string;
}

function unavailableWorker(message: string): YamPdfBindingError {
	return new YamPdfBindingError({ code: 'ENGINE_UNAVAILABLE', operation: 'worker', message });
}

function workerCommand(cmd: string, provisioned = false): WorkerCommand {
	return { cmd, args: [], cwd: checkout ? workspaceRoot : process.cwd(), provisioned };
}

function workerResolution(): WorkerCommand | WorkerDownload {
	const explicit = process.env.YAMPDF_WORKER;
	if (explicit) {
		const path = resolve(explicit);
		if (existsSync(path)) return workerCommand(path);
		throw unavailableWorker('native yampdf-worker not found: check the configured YAMPDF_WORKER path');
	}
	const target = nativeTargetForCurrentRuntime();
	if (!target) {
		throw unavailableWorker(`native yampdf-worker not found: unsupported native target ${process.platform}/${process.arch} (or libc could not be detected); set YAMPDF_WORKER to an explicit binary path`);
	}
	const manifestPath = join(packageRoot, 'dist/worker-assets.json');
	if (!existsSync(manifestPath)) {
		const cmd = nativeWorkerCandidates(target).find((candidate) => existsSync(candidate));
		if (cmd) return workerCommand(cmd);
		throw unavailableWorker(`native yampdf-worker not found: matching optional package ${target.packageName}@the certified core version is not installed; set YAMPDF_WORKER to an explicit binary path`);
	}
	let manifest: WorkerAssetManifest;
	try { manifest = parseWorkerAssetManifest(JSON.parse(readFileSync(manifestPath, 'utf8'))); }
	catch { throw unavailableWorker('Invalid packaged worker asset manifest'); }
	const cacheDirectory = process.env.YAMPDF_WORKER_CACHE || undefined;
	const cached = cachedWorkerPath(manifest, target.id, cacheDirectory);
	return cached ? workerCommand(cached, true) : { manifest, target: target.id, cacheDirectory };
}

export async function provisionPackagedWorker(timeoutMs: number, signal?: AbortSignal): Promise<WorkerCommand> {
	const resolution = workerResolution();
	if ('cmd' in resolution) return resolution;
	try {
		const path = await provisionWorker(resolution.manifest, resolution.target, {
			cacheDirectory: resolution.cacheDirectory,
			offline: offlineRequested(),
			timeoutMs: Math.min(timeoutMs, workerDownloadTimeoutMs),
			signal,
		});
		return workerCommand(path, true);
	} catch (error) {
		if (signal?.aborted) throw signal.reason;
		throw unavailableWorker(`Could not provision the YamPdf worker: ${String(error instanceof Error ? error.message : error).slice(0, 220)}`);
	}
}

function synchronousWorkerCommand(timeoutMs: number): WorkerCommand {
	const resolution = workerResolution();
	if ('cmd' in resolution) return resolution;
	if (offlineRequested()) {
		throw unavailableWorker('The YamPdf worker is absent from the offline cache; set YAMPDF_WORKER to a local binary');
	}
	const installer = join(packageRoot, 'dist/worker-provision.js');
	if (!existsSync(installer)) throw unavailableWorker('The packaged YamPdf worker installer is missing');
	const childTimeout = Math.min(timeoutMs, workerDownloadTimeoutMs + 500);
	const downloadTimeout = Math.max(1, childTimeout - Math.min(500, Math.floor(childTimeout / 10)));
	const result = spawnSync(process.execPath, [installer, 'setup', String(downloadTimeout)], {
		encoding: 'utf8', stdio: ['ignore', 'ignore', 'pipe'], timeout: childTimeout, maxBuffer: 4096, killSignal: 'SIGKILL',
		env: workerEnvironment('provisioner'),
	});
	if ((result.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT') throw workerTimeout(timeoutMs);
	if (result.error || result.status !== 0) {
		throw unavailableWorker(`Could not provision the YamPdf worker: ${(result.stderr || result.error?.message || 'installer failed').trim().slice(0, 220)}`);
	}
	const path = cachedWorkerPath(resolution.manifest, resolution.target, resolution.cacheDirectory);
	if (!path) throw unavailableWorker('The installer did not publish the verified YamPdf worker');
	return workerCommand(path, true);
}

function offlineRequested(): boolean {
	return ['1', 'true', 'yes'].includes((process.env.YAMPDF_OFFLINE ?? '').trim().toLowerCase());
}

function workerEnv(
	opts: ClientOptions & { readonly environmentOverrides?: NodeJS.ProcessEnv },
	workingDirectory?: string,
	needsSigner = false,
): NodeJS.ProcessEnv {
	const env = workerEnvironment('worker', { overrides: opts.environmentOverrides, needsSigner });
	if (opts.enginePath) env.YAMPDF_CHROME = opts.enginePath;
	if (checkout) {
		for (const key of workerEnvironmentPolicy.development) {
			if (process.env[key] !== undefined) env[key] = process.env[key];
		}
	}
	if (checkout && workingDirectory === '.' && env.YAMPDF_HOME === undefined) {
		env.YAMPDF_HOME = workspaceRoot;
	}
	return env;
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

// Deno's spawnSync returns only stdin/stdout/stderr, even if a fourth
// pipe is requested. Negotiate the owner-only status channel before a job.
const standardStreamsOnly = Boolean(process.versions.deno);
const supervisorProbe = standardStreamsOnly ? ['--sdk-supervisor-version', '--stdio'] : ['--sdk-supervisor-version'];
const supervisorVersion = standardStreamsOnly ? 'stdio-v1\n' : '1\n';
const supervisorMode = standardStreamsOnly ? '--sdk-supervise-stdio-v1' : '--sdk-supervise-v1';
const supervisorVersions = new Map<string, boolean>();

function workerTimeout(timeout: number): YamPdfBindingError {
	return new YamPdfBindingError({
		code: 'RENDER_TIMEOUT', operation: 'worker', message: `worker exceeded ${timeout}ms`,
	});
}

function remainingWorkerTimeout(deadline: number, timeout: number): number {
	const remaining = Math.ceil(deadline - performance.now());
	if (remaining <= 0) throw workerTimeout(timeout);
	return remaining;
}

function linuxSupervisor(deadline: number, timeout: number, worker: WorkerCommand): string | undefined {
	const candidates = worker.provisioned ? [worker.cmd] : nativeWorkerCandidates();
	for (const path of candidates) {
		if (!existsSync(path)) continue;
		let available = supervisorVersions.get(path);
		if (available === undefined) {
			const env = workerEnvironment('probe');
			const probe = spawnSync(path, supervisorProbe, {
				stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8', env, maxBuffer: 64,
				timeout: Math.min(500, remainingWorkerTimeout(deadline, timeout)), killSignal: 'SIGKILL',
			});
			if (standardStreamsOnly && (probe.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT') {
				throw workerTimeout(timeout);
			}
			available = probe.status === 0 && probe.stdout === supervisorVersion;
			if (!probe.error && typeof probe.status === 'number') supervisorVersions.set(path, available);
		}
		if (available) return path;
	}
	if (standardStreamsOnly && worker.provisioned) {
		remainingWorkerTimeout(deadline, timeout);
		throw unavailableWorker('Managed worker lacks an accessible three-stream supervisor');
	}
	return undefined;
}

function synchronousWorker(input: string, opts: ClientOptions, operation: string, workingDirectory: string | undefined, needsSigner: boolean): Buffer {
	const timeout = opts.timeoutMs ?? 120000;
	const deadline = Number.isInteger(timeout) && timeout > 0 && timeout <= 0x7fffffff ? performance.now() + timeout : undefined;
	const worker = synchronousWorkerCommand(deadline === undefined ? timeout : remainingWorkerTimeout(deadline, timeout));
	const options = {
		input, cwd: workingDirectory ?? worker.cwd, encoding: null, maxBuffer: 512 * 1024 * 1024,
		env: workerEnv(opts, workingDirectory, needsSigner),
	};
	const supervisor = deadline !== undefined && process.platform === 'linux' && !process.versions.bun
		? linuxSupervisor(deadline, timeout, worker) : undefined;
	const remaining = deadline === undefined ? timeout : remainingWorkerTimeout(deadline, timeout);
	if (supervisor) {
		// The outer watchdog shares the remaining caller budget. Its SIGTERM
		// requests bounded group cleanup from the supervisor before Node returns.
		const response = spawnSync(supervisor, [supervisorMode, String(remaining), worker.cmd], {
			...options, timeout: remaining, stdio: standardStreamsOnly ? 'pipe' : ['pipe', 'pipe', 'pipe', 'pipe'],
		});
		const errorCode = (response.error as NodeJS.ErrnoException | undefined)?.code;
		if (errorCode === 'ETIMEDOUT') throw workerTimeout(timeout);
		if (response.error && errorCode !== 'EPIPE') throw spawnFailure(response.error, operation);
		// Closing an unread worker input may make Node report EPIPE even when
		// the owner delivered a valid timeout or startup diagnostic.
		let status: { exit?: number | null; code?: string; message?: string } | null = null;
		const control = standardStreamsOnly ? response.stderr : response.output[3];
		try { status = JSON.parse(control?.toString() ?? ''); } catch { /* handled below */ }
		if (status?.code === 'RENDER_TIMEOUT') throw workerTimeout(timeout);
		if ((status?.code === 'ENGINE_UNAVAILABLE' || status?.code === 'IO_ERROR') && typeof status.message === 'string') {
			throw new YamPdfBindingError({ code: status.code, operation, message: status.message.slice(0, 300) });
		}
		if (response.status === 0 && status?.exit === 0) {
			if (response.error) throw spawnFailure(response.error, operation);
			return response.stdout;
		}
		const diagnostics = standardStreamsOnly ? null : response.stderr;
		if (response.status !== 0) throw workerExitFailure(response.status, diagnostics, operation);
		if (typeof status?.exit === 'number' || status?.exit === null) {
			throw workerExitFailure(status.exit, diagnostics, operation);
		}
		throw new YamPdfBindingError({ code: 'IO_ERROR', operation, message: 'invalid native supervisor status' });
	}
	// An older installation can still opt into a custom worker without a
	// current native supervisor. Keep its direct transport compatible.
	const response = spawnSync(worker.cmd, worker.args, { ...options, timeout: remaining });
	if (response.error) throw spawnFailure(response.error, operation);
	if (response.status !== 0) throw workerExitFailure(response.status, response.stderr, operation);
	return response.stdout;
}

function workerExitFailure(status: number | null, stderr: Buffer | null, operation: string): YamPdfBindingError {
	const detail = operation === 'split' ? '' : `: ${stderr?.toString().slice(0, 300) ?? ''}`;
	return new YamPdfBindingError({ code: 'IO_ERROR', operation, message: `worker exit ${status}${detail}` });
}

/** Send jobs, receive one result per job (Buffer for pdf, parsed JSON for json).
 * split returns multiple pdf frames for one job — use callSplit. */
export function callWorker(
	jobs: unknown[],
	opts: ClientOptions = {},
	results = jobs.length,
	workingDirectory?: string,
): (Buffer | unknown)[] {
	const input = jobs.map((job) => JSON.stringify(job)).join('\n');
	return parseFrames(synchronousWorker(input, opts, 'worker', workingDirectory, signingJobs(jobs)), results);
}

/** Async counterpart for Promise-based consumers that need to cancel owned worker work. */
export async function callWorkerAsync(
	jobs: unknown[],
	opts: ClientOptions & {
		readonly signal?: AbortSignal;
		readonly linuxOwnedProcessGroup?: boolean;
		readonly environmentOverrides?: NodeJS.ProcessEnv;
	} = {},
	results = jobs.length,
	workingDirectory?: string,
	spawnWorker: typeof spawn = spawn,
): Promise<(Buffer | unknown)[]> {
	if (opts.signal?.aborted) return Promise.reject(opts.signal.reason ?? new DOMException('The operation was aborted', 'AbortError'));
	const timeoutMs = opts.timeoutMs ?? 120000;
	const deadline = performance.now() + timeoutMs;
	const w = await provisionPackagedWorker(timeoutMs, opts.signal);
	if (opts.signal?.aborted) throw opts.signal.reason ?? new DOMException('The operation was aborted', 'AbortError');
	const workerBudget = remainingWorkerTimeout(deadline, timeoutMs);
	const maxOutputBytes = 512 * 1024 * 1024;
	const input = jobs.map((job) => JSON.stringify(job)).join('\n');
	return new Promise((resolvePromise, rejectPromise) => {
		let settled = false;
		let outputBytes = 0;
		let inputError: Error | undefined;
		let terminationRequested = false;
		let terminationError: Error | undefined;
		let terminationKillAttempts = 0;
		let spawned = false;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let onAbort: (() => void) | undefined;
		const stdout: Buffer[] = [];
		const stderr: Buffer[] = [];
		let stderrBytes = 0;
		let stderrTotalBytes = 0;
		const finish = (error?: Error, value?: (Buffer | unknown)[]) => {
			if (settled) return;
			settled = true;
			if (timer) clearTimeout(timer);
			if (onAbort) opts.signal?.removeEventListener('abort', onAbort);
			if (error) rejectPromise(error);
			else resolvePromise(value ?? []);
		};
		let child: ReturnType<typeof spawn>;
		try {
			child = spawnWorker(w.cmd, w.args, {
				cwd: workingDirectory ?? w.cwd,
				env: workerEnv(opts, workingDirectory, signingJobs(jobs)),
				stdio: ['pipe', 'pipe', 'pipe'],
				...(opts.linuxOwnedProcessGroup && process.platform === 'linux' ? { detached: true } : {}),
			});
		} catch (error) {
			finish(spawnFailure(error, 'worker'));
			return;
		}
		const terminateAndFinish = (error: Error) => {
			if (settled) return;
			if (!terminationRequested) {
				terminationRequested = true;
				terminationError = error;
				requestTerminationSignal();
				child.stdin?.destroy();
				child.stdout?.destroy();
				child.stderr?.destroy();
			}
		};
		const requestTerminationSignal = () => {
			if (terminationKillAttempts >= 2) return;
			terminationKillAttempts += 1;
			if (opts.linuxOwnedProcessGroup && child.pid !== undefined && process.platform === 'linux') {
				try { process.kill(-child.pid, 'SIGKILL'); return; }
				catch { /* fall through to the exact child */ }
			}
			try { child.kill('SIGKILL'); } catch { /* keep ownership until close confirms termination */ }
		};
		onAbort = () => terminateAndFinish(opts.signal?.reason instanceof Error
			? opts.signal.reason
			: new DOMException('The operation was aborted', 'AbortError'));
		opts.signal?.addEventListener('abort', onAbort, { once: true });
		if (opts.signal?.aborted) onAbort();
		timer = setTimeout(() => {
			if (settled) return;
			terminateAndFinish(classifyFailure(`worker timed out after ${timeoutMs} ms`, 'worker'));
		}, workerBudget);
		child.stdout!.on('data', (chunk: Buffer) => {
			if (settled || terminationRequested) return;
			outputBytes += chunk.length;
			if (outputBytes > maxOutputBytes) {
				terminateAndFinish(new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `worker output exceeds ${maxOutputBytes} bytes` }));
				return;
			}
			stdout.push(Buffer.from(chunk));
		});
		child.stderr!.on('data', (chunk: Buffer) => {
			if (settled || terminationRequested) return;
			stderrTotalBytes += chunk.length;
			if (stderrTotalBytes > maxOutputBytes) {
				terminateAndFinish(new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `worker output exceeds ${maxOutputBytes} bytes` }));
				return;
			}
			if (stderrBytes >= 4096) return;
			const kept = chunk.subarray(0, 4096 - stderrBytes);
			stderr.push(Buffer.from(kept));
			stderrBytes += kept.length;
		});
		child.stdin!.on('error', (error: Error) => { if (!terminationRequested) inputError = error; });
		child.on('spawn', () => {
			spawned = true;
			// Cancellation can race process creation. Retry after spawn so a
			// signal sent before the child existed cannot leave it unowned.
			if (terminationRequested) requestTerminationSignal();
		});
		child.on('error', (error: Error) => {
			if (terminationError) {
				// A failed kill can emit `error` while the child is still alive.
				// Keep the request owner until `close` confirms termination,
				// including when the error races the initial `spawn` event.
				// If it never closes, retain ownership rather than assume it died.
				if (spawned) requestTerminationSignal();
				return;
			}
			if (!spawned) {
				finish(spawnFailure(error, 'worker'));
				return;
			}
			terminateAndFinish(spawnFailure(error, 'worker'));
		});
		child.on('close', (code: number | null) => {
			if (settled) return;
			if (terminationError) {
				finish(terminationError);
				return;
			}
			if (inputError) {
				finish(new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `worker input failed: ${inputError.message.slice(0, 250)}` }));
				return;
			}
			if (code !== 0) {
				finish(new YamPdfBindingError({ code: 'IO_ERROR', operation: 'worker', message: `worker exit ${code}: ${Buffer.concat(stderr).toString().slice(0, 300)}` }));
				return;
			}
			try { finish(undefined, parseFrames(Buffer.concat(stdout, outputBytes), results)); }
			catch (error) { finish(error as Error); }
		});
		child.stdin!.end(input);
	});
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

export interface MergeInspectionResult {
	readonly pdf: Buffer;
	readonly info: InspectResult;
	readonly mergeMetrics?: MergeWork;
}

function isMergeWork(value: unknown): value is MergeWork {
	if (!value || typeof value !== 'object') return false;
	const candidate = value as Partial<MergeWork>;
	return MERGE_WORK_KEYS.every((key) => Number.isSafeInteger(candidate[key]) && candidate[key]! >= 0);
}

/** Transport for a local caller that already holds base64 and needs final geometry. */
function mergeRequest(inputsBase64: readonly string[], measure: boolean): Record<string, unknown> {
	return { contractVersion: 0, operation: 'merge', inputsBase64, includeInspection: true,
		...(measure ? { includeMergeMetrics: true } : {}) };
}

function validateMergeFrames(
	frames: readonly (Buffer | unknown)[],
	measure: boolean,
): MergeInspectionResult {
	const [pdf, info] = frames;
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

export function mergeEncodedWithInspection(
	inputsBase64: readonly string[],
	opts?: ClientOptions & { readonly includeMergeMetrics?: boolean },
): MergeInspectionResult {
	const measure = opts?.includeMergeMetrics === true;
	return validateMergeFrames(callWorker([mergeRequest(inputsBase64, measure)], opts, 2), measure);
}

export async function mergeEncodedWithInspectionAsync(
	inputsBase64: readonly string[],
	opts?: ClientOptions & { readonly includeMergeMetrics?: boolean; readonly signal?: AbortSignal },
): Promise<MergeInspectionResult> {
	const measure = opts?.includeMergeMetrics === true;
	return validateMergeFrames(await callWorkerAsync([mergeRequest(inputsBase64, measure)], opts, 2), measure);
}

export function pdfResult(result: unknown, operation: string): Buffer {
	if (!Buffer.isBuffer(result) || result.length === 0) {
		throw new YamPdfBindingError({ code: 'IO_ERROR', operation, message: 'worker returned a non-PDF result' });
	}
	return result;
}

/** split emits one pdf frame per range; collect them all. */
export function callSplit(job: unknown, ranges: number, opts: ClientOptions = {}, workingDirectory?: string): Buffer[] {
	const output = synchronousWorker(JSON.stringify(job), opts, 'split', workingDirectory, false);
	return parseFrames(output, ranges).map((result) => pdfResult(result, 'split'));
}
