// YamPdf native client for the Bun preview server.
// The preview runs on the Rust core through its C ABI (bun:ffi). One job
// JSON in, PDF bytes or stable error out.
// The library is built on demand (cargo) so `bun …preview.script.ts` is the
// single deployable command. Tools convention §3.1 (TS + Bun).
import { dlopen, FFIType, CString, ptr, read } from 'bun:ffi';
import { spawn, spawnSync } from 'node:child_process';
import { isNativeProjectionEvidence, type NativeProjectionEvidence } from './image-evidence.model.ts';
export type { NativeImagePlacementEvidence, NativeProjectionEvidence, NativeRenderImageEvidence } from './image-evidence.model.ts';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, join, dirname, win32 as win32Path } from 'node:path';
import { fileURLToPath } from 'node:url';
import { productCorePath } from './product-path.helper.ts';
import { ensureTestChrome, managedChromeTarget } from './chrome-toolchain.helper.ts';
import jobSchema from '../../product/yampdf/core/contract/job.schema.json';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../..');
const CRATE = productCorePath(ROOT);
const RELEASE = join(CRATE, 'target', 'release');
const EXE_SUFFIX = process.platform === 'win32' ? '.exe' : '';
const LIB = join(RELEASE, ({
	darwin: 'libyampdf.dylib',
	win32: 'yampdf.dll',
} as Partial<Record<NodeJS.Platform, string>>)[process.platform] ?? 'libyampdf.so');

export function preparePreviewTestBrowser(): string {
	return ensureTestChrome(ROOT);
}

export function verifyPinnedPreviewTestBrowser(enginePath: string): { version: string; sha256: string } {
	const pin = managedChromeTarget();
	if (!pin || !usesManagedRenderEngine()) throw new Error('Native Preview qualification requires the managed browser pin');
	const verification = spawnSync(process.execPath, ['run', 'fetch-engine', 'verify'], {
		cwd: ROOT, encoding: 'utf8', timeout: 45_000,
	});
	if (verification.status !== 0) throw new Error(verification.stderr || String(verification.error));
	const installed = JSON.parse(verification.stdout) as { ok: boolean; path: string; sha256: string; version: string };
	if (!installed.ok || installed.sha256 !== pin.sha256 || realpathSync(installed.path) !== realpathSync(enginePath)) {
		throw new Error('Preview browser does not match the verified engine pin');
	}
	return { version: installed.version, sha256: installed.sha256 };
}
export const NATIVE_AUX_MONITOR_FLAG = '--native-auxiliary-monitor';
const NATIVE_AUX_MONITOR_SCRIPT = join(ROOT, 'tools/scripts/rust/native-auxiliary-monitor.script.ts');
export const NATIVE_AUX_OUTPUT_BYTES = 64 * 1024;
const NATIVE_BUILD_OUTPUT_BYTES = 1024 * 1024;
const NATIVE_BUILD_TIMEOUT_MS = 600_000;
const NATIVE_BUILD_SCRIPT = join(ROOT, 'tools/scripts/rust/cargo-cache.service.ts');
// Read developer configuration once at process startup. A request cannot switch the loaded ABI or probed worker.
const NATIVE_OVERRIDE = process.env.YAMPDF_NATIVE;
const WORKER_OVERRIDE = process.env.YAMPDF_WORKER;
const NATIVE_WORKER_TIMEOUT_MS = 60_000;
const NATIVE_ENGINE_STATUS_TIMEOUT_MS = 30_000;
const NATIVE_AUX_TIMEOUT_GRACE_MS = 500;
const NATIVE_AUX_PROCESS_SWEEP_MS = 5;
const NATIVE_AUX_CLEANUP_SWEEP_COUNT = 3;
const NATIVE_AUX_EXIT_SWEEP_COUNT = 10;
const NATIVE_WORKER_EVIDENCE_OUTPUT_BYTES = 64 * 1024 * 1024;
// Each page box has two serialized f64 values and JSON punctuation. Keep
// space for every box at the default page limit, plus the framing overhead.
const NATIVE_INSPECTION_BOX_BYTES = 64;
export const NATIVE_WORKER_INSPECTION_OUTPUT_BYTES = NATIVE_AUX_OUTPUT_BYTES
	+ jobSchema.definitions.defaultRepeatCount.maximum * NATIVE_INSPECTION_BOX_BYTES;

export interface NativeDiagnostic { ok: false; code: string; operation: string; message: string }
export class NativeError extends Error {
	readonly diagnostic: NativeDiagnostic;
	constructor(d: NativeDiagnostic) { super(`[${d.code}] ${d.operation}: ${d.message}`); this.diagnostic = d; }
}

export interface NativeAuxiliaryOptions {
	readonly cwd?: string;
	readonly input?: string | Buffer;
	readonly timeoutMs: number;
	readonly outputBytes?: number;
	readonly stderrBytes?: number;
	readonly environment?: NodeJS.ProcessEnv;
	readonly signal?: AbortSignal;
}

interface NativeAuxiliaryMonitorRequest {
	readonly program: string;
	readonly args: string[];
	readonly cwd: string;
	readonly environment?: NodeJS.ProcessEnv;
	readonly inputBase64: string;
	readonly timeoutMs: number;
	readonly outputBytes: number;
	readonly stderrBytes?: number;
	readonly ownerMarker: string;
}

interface NativeAuxiliaryMonitorResult {
	readonly stdoutBase64: string;
	readonly stderrBase64: string;
	readonly exitCode: number | null;
	readonly signal: string | null;
	readonly timedOut: boolean;
	readonly overflow: 'stdout' | 'stderr' | null;
	readonly cleanupFailed: boolean;
	readonly startError: string | null;
	readonly monitorError: string | null;
}

interface NativeProcIdentity {
	readonly pid: number;
	readonly parent: number;
	readonly group: number;
	readonly session: number;
	readonly startTicks: string;
}

class NativeOwnedProcessTree {
	private readonly processes = new Map<number, string>();
	private readonly escapedSessions = new Map<number, string>();
	private readonly rootStartTicks?: bigint;

	constructor(
		private readonly rootPid: number,
		private readonly ownerMarker: string,
		private readonly preexisting?: ReadonlyMap<number, number | undefined>,
	) {
		const root = nativeProcIdentity(rootPid);
		if (root) {
			this.rootStartTicks = BigInt(root.startTicks);
			this.remember(root);
		}
	}

	refresh(): void {
		if (process.platform !== 'linux') return;
		const table = nativeProcTable(this.preexisting, this.rootStartTicks);
		for (const [pid, startTicks] of this.processes) {
			if (table.get(pid)?.startTicks !== startTicks) this.processes.delete(pid);
		}
		for (const [session, startTicks] of this.escapedSessions) {
			const leader = table.get(session);
			if (leader && leader.startTicks !== startTicks) this.escapedSessions.delete(session);
		}
		for (const identity of table.values()) {
			if (this.processes.get(identity.pid) === identity.startTicks) this.remember(identity);
		}
		let added: boolean;
		do {
			added = false;
			for (const identity of table.values()) {
				if (this.processes.get(identity.pid) === identity.startTicks) continue;
				const ownedByParent = this.processes.has(identity.parent);
				const sessionStartTicks = this.escapedSessions.get(identity.session);
				const sessionLeader = table.get(identity.session);
				const ownedByEscapedSession = sessionStartTicks !== undefined
					&& (!sessionLeader || sessionLeader.startTicks === sessionStartTicks);
				if (!ownedByParent && !ownedByEscapedSession && !nativeProcHasOwner(identity.pid, this.ownerMarker)) continue;
				this.remember(identity);
				added = true;
			}
		} while (added);
	}

	terminate(): void {
		if (process.platform === 'win32') {
			try {
				spawnSync('taskkill.exe', ['/T', '/F', '/PID', String(this.rootPid)], {
					stdio: 'ignore',
					windowsHide: true,
					timeout: 100,
				});
			} catch {}
			return;
		}
		if (process.platform !== 'linux') {
			try { process.kill(this.rootPid, 'SIGKILL'); } catch {}
			return;
		}
		this.refresh();
		for (const [pid, startTicks] of this.processes) {
			if (nativeProcIdentity(pid)?.startTicks !== startTicks) continue;
			try { process.kill(pid, 'SIGKILL'); } catch {}
		}
	}

	private remember(identity: NativeProcIdentity): void {
		this.processes.set(identity.pid, identity.startTicks);
		if (identity.pid !== this.rootPid && identity.session === identity.pid) {
			this.escapedSessions.set(identity.session, identity.startTicks);
		}
	}
}

function nativeProcIdentity(pid: number): NativeProcIdentity | null {
	try {
		const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
		const separator = stat.lastIndexOf(') ');
		if (separator < 0) return null;
		const fields = stat.slice(separator + 2).trim().split(/\s+/);
		const parent = Number(fields[1]);
		const group = Number(fields[2]);
		const session = Number(fields[3]);
		const startTicks = fields[19];
		if (!Number.isSafeInteger(parent) || !Number.isSafeInteger(group) || !Number.isSafeInteger(session) || !startTicks) {
			return null;
		}
		return { pid, parent, group, session, startTicks };
	} catch {
		return null;
	}
}

function nativeProcHasOwner(pid: number, ownerMarker: string): boolean {
	try {
		const expected = `YAMPDF_AUX_OWNER=${ownerMarker}`;
		return readFileSync(`/proc/${pid}/environ`, 'utf8').split('\0').includes(expected);
	} catch {
		return false;
	}
}

function linuxProcessIds(): number[] {
	return readdirSync('/proc').filter(name => /^\d+$/.test(name)).map(Number);
}

function procDirectoryInode(pid: number): number | undefined {
	try {
		const inode = statSync(`/proc/${pid}`).ino;
		return Number.isSafeInteger(inode) && inode > 0 ? inode : undefined;
	} catch { return undefined; }
}

// Keep the PID even if procfs temporarily denies the directory lookup.
function snapshotLinuxProcesses(): ReadonlyMap<number, number | undefined> | undefined {
	if (process.platform !== 'linux') return undefined;
	const snapshot = new Map<number, number | undefined>();
	try {
		for (const pid of linuxProcessIds()) snapshot.set(pid, procDirectoryInode(pid));
	} catch { return undefined; }
	return snapshot;
}

function nativeProcTable(preexisting?: ReadonlyMap<number, number | undefined>, rootStartTicks?: bigint): Map<number, NativeProcIdentity> {
	const table = new Map<number, NativeProcIdentity>();
	try {
		for (const pid of linuxProcessIds()) {
			const inode = preexisting?.get(pid);
			if (inode !== undefined && inode === procDirectoryInode(pid)) continue;
			const identity = nativeProcIdentity(pid);
			if (!identity) continue;
			// A changed inode alone cannot establish PID reuse. A previously seen
			// PID must be provably newer than the root before we read its marker.
			if (preexisting?.has(pid) && (rootStartTicks === undefined || BigInt(identity.startTicks) <= rootStartTicks)) continue;
			table.set(pid, identity);
		}
	} catch {}
	return table;
}

/** Terminate only descendants carrying the unique owner marker assigned to one auxiliary operation. */
function terminateNativeAuxiliaryOwner(ownerMarker: string): void {
	if (process.platform !== 'linux') return;
	const identities = [...nativeProcTable().values()]
		.filter(({ pid }) => nativeProcHasOwner(pid, ownerMarker));
	const ownedPids = new Set(identities.map(({ pid }) => pid));
	for (const identity of identities) {
		if (ownedPids.has(identity.parent)) continue;
		new NativeOwnedProcessTree(identity.pid, ownerMarker).terminate();
	}
}

function auxiliaryUnavailable(operation: string, message: string): NativeError {
	return new NativeError({ ok: false, code: 'ENGINE_UNAVAILABLE', operation, message });
}

function monitorNativeAuxiliary(request: NativeAuxiliaryMonitorRequest): Promise<NativeAuxiliaryMonitorResult> {
	return new Promise((resolve) => {
		const stdoutChunks: Buffer[] = [];
		const stderrChunks: Buffer[] = [];
		let stdoutBytes = 0;
		let stderrBytes = 0;
		let timedOut = false;
		let overflow: 'stdout' | 'stderr' | null = null;
		let cleanupFailed = false;
		let startError: string | null = null;
		let exitCode: number | null = null;
		let signal: string | null = null;
		let settled = false;
		let cancelling = false;
		let trackingTimer: ReturnType<typeof setInterval> | undefined;
		let deadlineTimer: ReturnType<typeof setTimeout> | undefined;
		let exitGraceTimer: ReturnType<typeof setTimeout> | undefined;
		let cleanupTimer: ReturnType<typeof setTimeout> | undefined;
		const preexisting = snapshotLinuxProcesses();
		let child;
		try {
			child = spawn(request.program, request.args, {
				cwd: request.cwd,
				env: { ...(request.environment ?? process.env), YAMPDF_AUX_OWNER: request.ownerMarker },
				detached: process.platform !== 'win32',
				stdio: ['pipe', 'pipe', 'pipe'],
				windowsHide: true,
			});
		} catch (error) {
			resolve({
				stdoutBase64: '',
				stderrBase64: '',
				exitCode: null,
				signal: null,
				timedOut: false,
				overflow: null,
				cleanupFailed: false,
				startError: error instanceof Error ? error.message : String(error),
				monitorError: null,
			});
			return;
		}
		const ownedTree = child.pid === undefined ? null : new NativeOwnedProcessTree(child.pid, request.ownerMarker, preexisting);
		const destroyPipes = () => {
			child.stdin.destroy();
			child.stdout.destroy();
			child.stderr.destroy();
		};
		const finish = () => {
			if (settled) return;
			settled = true;
			if (trackingTimer) clearInterval(trackingTimer);
			if (deadlineTimer) clearTimeout(deadlineTimer);
			if (exitGraceTimer) clearTimeout(exitGraceTimer);
			if (cleanupTimer) clearTimeout(cleanupTimer);
			process.removeListener('SIGTERM', terminateFromMonitorSignal);
			process.removeListener('SIGINT', terminateFromMonitorSignal);
			resolve({
				stdoutBase64: Buffer.concat(stdoutChunks).toString('base64'),
				stderrBase64: Buffer.concat(stderrChunks).toString('base64'),
				exitCode,
				signal,
				timedOut,
				overflow,
				cleanupFailed,
				startError,
				monitorError: null,
			});
		};
		const cancel = (reason: 'timeout' | 'stdout' | 'stderr' | 'start') => {
			if (cancelling || settled) return;
			cancelling = true;
			timedOut = reason === 'timeout';
			if (reason === 'stdout' || reason === 'stderr') overflow = reason;
			if (trackingTimer) clearInterval(trackingTimer);
			if (deadlineTimer) clearTimeout(deadlineTimer);
			if (exitGraceTimer) clearTimeout(exitGraceTimer);
			ownedTree?.terminate();
			try { child.kill('SIGKILL'); } catch {}
			destroyPipes();
			child.unref();
			let sweep = 0;
			const finishAfterCleanup = () => {
				ownedTree?.terminate();
				sweep += 1;
				if (sweep >= NATIVE_AUX_CLEANUP_SWEEP_COUNT) finish();
				else cleanupTimer = setTimeout(finishAfterCleanup, NATIVE_AUX_PROCESS_SWEEP_MS);
			};
			finishAfterCleanup();
		};
		function terminateFromMonitorSignal() {
			cancel('timeout');
		}
		process.once('SIGTERM', terminateFromMonitorSignal);
		process.once('SIGINT', terminateFromMonitorSignal);
		child.stdout.on('data', (chunk: Buffer) => {
			const remaining = request.outputBytes - stdoutBytes;
			const kept = chunk.subarray(0, Math.max(0, remaining));
			if (kept.byteLength > 0) stdoutChunks.push(Buffer.from(kept));
			stdoutBytes += kept.byteLength;
			if (chunk.byteLength > Math.max(0, remaining)) cancel('stdout');
		});
		child.stderr.on('data', (chunk: Buffer) => {
			const remaining = (request.stderrBytes ?? request.outputBytes) - stderrBytes;
			const kept = chunk.subarray(0, Math.max(0, remaining));
			if (kept.byteLength > 0) stderrChunks.push(Buffer.from(kept));
			stderrBytes += kept.byteLength;
			if (chunk.byteLength > Math.max(0, remaining)) cancel('stderr');
		});
		child.on('error', (error) => {
			startError = error.message;
			cancel('start');
		});
		child.on('exit', (code, receivedSignal) => {
			exitCode = code;
			signal = receivedSignal;
			if (cancelling) return;
			let sweep = 0;
			const finishAfterExit = () => {
				if (settled || cancelling) return;
				ownedTree?.terminate();
				sweep += 1;
				if (sweep >= NATIVE_AUX_EXIT_SWEEP_COUNT) {
					cleanupFailed = true;
					destroyPipes();
					finish();
					return;
				}
				exitGraceTimer = setTimeout(finishAfterExit, NATIVE_AUX_PROCESS_SWEEP_MS);
			};
			finishAfterExit();
		});
		child.on('close', (code, receivedSignal) => {
			exitCode = code;
			signal = receivedSignal;
			ownedTree?.terminate();
			if (!cancelling) finish();
		});
		child.stdin.on('error', () => {});
		child.stdin.end(Buffer.from(request.inputBase64, 'base64'));
		trackingTimer = setInterval(() => ownedTree?.refresh(), NATIVE_AUX_PROCESS_SWEEP_MS);
		deadlineTimer = setTimeout(() => cancel('timeout'), request.timeoutMs);
	});
}

export async function runNativeAuxiliaryMonitor(): Promise<void> {
	try {
		// The dedicated monitor has one request. Reading stdin before its first
		// asynchronous operation keeps the Windows process alive to handle it.
		const request = JSON.parse(readFileSync(0, 'utf8')) as NativeAuxiliaryMonitorRequest;
		const result = await monitorNativeAuxiliary(request);
		process.stdout.write(JSON.stringify(result));
	} catch (error) {
		const result: NativeAuxiliaryMonitorResult = {
			stdoutBase64: '',
			stderrBase64: '',
			exitCode: null,
			signal: null,
			timedOut: false,
			overflow: null,
			cleanupFailed: false,
			startError: null,
			monitorError: error instanceof Error ? error.message : String(error),
		};
		process.stdout.write(JSON.stringify(result));
	}
}

export function runNativeAuxiliary(
	operation: string,
	program: string,
	args: string[],
	options: NativeAuxiliaryOptions,
): { stdout: Buffer; stderr: Buffer } {
	const label = operation.replaceAll('.', ' ');
	const timeoutMs = Math.max(1, Math.floor(options.timeoutMs));
	const outputBytes = Math.max(1, Math.floor(options.outputBytes ?? NATIVE_AUX_OUTPUT_BYTES));
	const request: NativeAuxiliaryMonitorRequest = {
		program,
		args,
		cwd: options.cwd ?? ROOT,
		environment: options.environment ?? process.env,
		inputBase64: Buffer.from(options.input ?? '').toString('base64'),
		timeoutMs,
		outputBytes,
		stderrBytes: options.stderrBytes,
		ownerMarker: randomUUID(),
	};
	const result = spawnSync(process.execPath, [NATIVE_AUX_MONITOR_SCRIPT, NATIVE_AUX_MONITOR_FLAG], {
		cwd: ROOT,
		input: JSON.stringify(request),
		env: process.env,
		encoding: null,
		maxBuffer: outputBytes * 4 + 64 * 1024,
		timeout: timeoutMs + NATIVE_AUX_TIMEOUT_GRACE_MS,
		killSignal: 'SIGTERM',
		stdio: ['pipe', 'pipe', 'pipe'],
	});
	const errorCode = (result.error as NodeJS.ErrnoException | undefined)?.code;
	if (errorCode === 'ENOBUFS') {
		throw auxiliaryUnavailable(operation, `${label} output exceeded ${outputBytes} bytes`);
	}
	if (errorCode === 'ETIMEDOUT') {
		throw auxiliaryUnavailable(operation, `${label} exceeded ${timeoutMs} ms`);
	}
	if (result.error || result.status !== 0 || !result.stdout) {
		throw auxiliaryUnavailable(operation, `${label} monitor could not start`);
	}
	let monitored: NativeAuxiliaryMonitorResult;
	try {
		monitored = JSON.parse(Buffer.from(result.stdout).toString('utf8')) as NativeAuxiliaryMonitorResult;
	} catch {
		throw auxiliaryUnavailable(operation, `${label} monitor returned invalid output`);
	}
	if (monitored.monitorError) {
		throw auxiliaryUnavailable(operation, `${label} monitor failed`);
	}
	if (monitored.overflow === 'stdout') {
		throw auxiliaryUnavailable(operation, `${label} stdout exceeded ${outputBytes} bytes`);
	}
	if (monitored.overflow === 'stderr') {
		throw auxiliaryUnavailable(operation, `${label} stderr exceeded ${options.stderrBytes ?? outputBytes} bytes`);
	}
	if (monitored.timedOut) {
		throw auxiliaryUnavailable(operation, `${label} exceeded ${timeoutMs} ms`);
	}
	if (monitored.cleanupFailed) {
		throw auxiliaryUnavailable(operation, `${label} left process pipes open after exit`);
	}
	if (monitored.startError) {
		throw auxiliaryUnavailable(operation, `${label} could not start`);
	}
	if (monitored.exitCode !== 0) {
		throw auxiliaryUnavailable(operation, `${label} exited unsuccessfully`);
	}
	return {
		stdout: Buffer.from(monitored.stdoutBase64, 'base64'),
		stderr: Buffer.from(monitored.stderrBase64, 'base64'),
	};
}

/** Async variant of the owned-process monitor for work that must remain cancellable on the host event loop. */
export async function runNativeAuxiliaryAsync(
	operation: string,
	program: string,
	args: string[],
	options: NativeAuxiliaryOptions,
): Promise<{ stdout: Buffer; stderr: Buffer }> {
	const label = operation.replaceAll('.', ' ');
	const timeoutMs = Math.max(1, Math.floor(options.timeoutMs));
	const outputBytes = Math.max(1, Math.floor(options.outputBytes ?? NATIVE_AUX_OUTPUT_BYTES));
	if (options.signal?.aborted) {
		throw new NativeError({ ok: false, code: 'RUNTIME_CANCELLED', operation, message: `${label} was cancelled` });
	}
	const request: NativeAuxiliaryMonitorRequest = {
		program,
		args,
		cwd: options.cwd ?? ROOT,
		environment: options.environment ?? process.env,
		inputBase64: Buffer.from(options.input ?? '').toString('base64'),
		timeoutMs,
		outputBytes,
		stderrBytes: options.stderrBytes,
		ownerMarker: randomUUID(),
	};
	const parentOutputLimit = outputBytes * 4 + 64 * 1024;
	return await new Promise((resolve, reject) => {
		const stdoutChunks: Buffer[] = [];
		const stderrChunks: Buffer[] = [];
		let stdoutBytes = 0;
		let stderrBytes = 0;
		let settled = false;
		let terminationError: NativeError | undefined;
		let child: ReturnType<typeof spawn>;
		try {
			child = spawn(process.execPath, [NATIVE_AUX_MONITOR_SCRIPT, NATIVE_AUX_MONITOR_FLAG], {
				cwd: ROOT,
				env: process.env,
				stdio: ['pipe', 'pipe', 'pipe'],
				windowsHide: true,
			});
		} catch {
			reject(auxiliaryUnavailable(operation, `${label} monitor could not start`));
			return;
		}
		const finish = (error?: Error, value?: { stdout: Buffer; stderr: Buffer }): void => {
			if (settled) return;
			settled = true;
			clearTimeout(deadlineTimer);
			clearTimeout(monitorKillTimer);
			options.signal?.removeEventListener('abort', abortMonitor);
			if (error) reject(error);
			else resolve(value!);
		};
		const forceStopMonitor = (): void => {
			// If the monitor itself is unresponsive, clean up its uniquely marked
			// child tree from this process before removing the monitor wrapper.
			terminateNativeAuxiliaryOwner(request.ownerMarker);
			try { child.kill('SIGKILL'); } catch {}
			let cleanupSweeps = 0;
			const finishForcedStop = (): void => {
				if (settled) return;
				terminateNativeAuxiliaryOwner(request.ownerMarker);
				cleanupSweeps += 1;
				if (cleanupSweeps < NATIVE_AUX_CLEANUP_SWEEP_COUNT) {
					setTimeout(finishForcedStop, NATIVE_AUX_PROCESS_SWEEP_MS);
					return;
				}
				monitorStdin?.destroy();
				monitorStdout?.destroy();
				monitorStderr?.destroy();
				finish(terminationError ?? auxiliaryUnavailable(operation, `${label} monitor stopped`));
			};
			finishForcedStop();
		};
		let monitorKillTimer: ReturnType<typeof setTimeout> | undefined;
		const terminateMonitor = (error: NativeError): void => {
			if (settled || terminationError) return;
			terminationError = error;
			try { child.kill('SIGTERM'); } catch {}
			monitorKillTimer = setTimeout(forceStopMonitor, NATIVE_AUX_TIMEOUT_GRACE_MS);
		};
		const abortMonitor = (): void => terminateMonitor(new NativeError({
			ok: false, code: 'RUNTIME_CANCELLED', operation, message: `${label} was cancelled`,
		}));
		options.signal?.addEventListener('abort', abortMonitor, { once: true });
		const deadlineTimer = setTimeout(() => {
			terminateMonitor(new NativeError({
				ok: false, code: 'RENDER_TIMEOUT', operation, message: `${label} exceeded ${timeoutMs} ms`,
			}));
		}, timeoutMs + NATIVE_AUX_TIMEOUT_GRACE_MS);
		const monitorStdin = child.stdin;
		const monitorStdout = child.stdout;
		const monitorStderr = child.stderr;
		if (!monitorStdin || !monitorStdout || !monitorStderr) {
			terminateMonitor(auxiliaryUnavailable(operation, `${label} monitor pipes could not start`));
			return;
		}
		monitorStdout.on('data', (chunk: Buffer) => {
			const remaining = parentOutputLimit - stdoutBytes;
			if (chunk.byteLength > remaining) {
				if (remaining > 0) stdoutChunks.push(Buffer.from(chunk.subarray(0, remaining)));
				stdoutBytes = parentOutputLimit;
				terminateMonitor(new NativeError({
					ok: false, code: 'RUNTIME_OUTPUT_LIMIT', operation, message: `${label} monitor output exceeded its finite limit`,
				}));
				return;
			}
			stdoutChunks.push(Buffer.from(chunk));
			stdoutBytes += chunk.byteLength;
		});
		monitorStderr.on('data', (chunk: Buffer) => {
			const remaining = 64 * 1024 - stderrBytes;
			if (chunk.byteLength > remaining) {
				if (remaining > 0) stderrChunks.push(Buffer.from(chunk.subarray(0, remaining)));
				stderrBytes = 64 * 1024;
				terminateMonitor(new NativeError({
					ok: false, code: 'RUNTIME_OUTPUT_LIMIT', operation, message: `${label} monitor output exceeded its finite limit`,
				}));
				return;
			}
			stderrChunks.push(Buffer.from(chunk));
			stderrBytes += chunk.byteLength;
		});
		child.on('error', () => finish(terminationError ?? auxiliaryUnavailable(operation, `${label} monitor could not start`)));
		child.on('close', (exitCode) => {
			if (terminationError) {
				finish(terminationError);
				return;
			}
			if (options.signal?.aborted) {
				finish(new NativeError({ ok: false, code: 'RUNTIME_CANCELLED', operation, message: `${label} was cancelled` }));
				return;
			}
			if (exitCode !== 0) {
				finish(auxiliaryUnavailable(operation, `${label} monitor could not complete`));
				return;
			}
			let monitored: NativeAuxiliaryMonitorResult;
			try {
				monitored = JSON.parse(Buffer.concat(stdoutChunks, stdoutBytes).toString('utf8')) as NativeAuxiliaryMonitorResult;
			} catch {
				finish(auxiliaryUnavailable(operation, `${label} monitor returned invalid output`));
				return;
			}
			if (monitored.monitorError || monitored.cleanupFailed) {
				finish(auxiliaryUnavailable(operation, `${label} monitor failed to clean up`));
				return;
			}
			if (monitored.timedOut) {
				finish(new NativeError({ ok: false, code: 'RENDER_TIMEOUT', operation, message: `${label} exceeded ${timeoutMs} ms` }));
				return;
			}
			if (monitored.overflow) {
				const limit = monitored.overflow === 'stderr' ? (options.stderrBytes ?? outputBytes) : outputBytes;
				finish(new NativeError({ ok: false, code: 'RUNTIME_OUTPUT_LIMIT', operation, message: `${label} ${monitored.overflow} exceeded ${limit} bytes` }));
				return;
			}
			if (monitored.startError) {
				finish(auxiliaryUnavailable(operation, `${label} could not start`));
				return;
			}
			if (monitored.exitCode !== 0) {
				finish(auxiliaryUnavailable(operation, `${label} exited unsuccessfully`));
				return;
			}
			finish(undefined, {
				stdout: Buffer.from(monitored.stdoutBase64, 'base64'),
				stderr: Buffer.from(monitored.stderrBase64, 'base64'),
			});
		});
		monitorStdin.on('error', () => {});
		monitorStdin.end(JSON.stringify(request));
	});
}

type Lib = ReturnType<typeof load>;
let cached: Lib | null = null;

function load(path: string) {
	return dlopen(path, {
		yampdf_render_json: { args: [FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr], returns: FFIType.i32 },
		yampdf_free: { args: [FFIType.ptr, FFIType.u64], returns: FFIType.void },
		yampdf_version: { args: [], returns: FFIType.cstring },
	});
}

function configuredTimeout(variable: string, fallbackMs: number): number {
	const configured = Number.parseInt(process.env[variable] ?? '', 10);
	return Number.isFinite(configured) && configured > 0
		? Math.min(configured, fallbackMs)
		: fallbackMs;
}

function developerArtifact(variable: 'YAMPDF_NATIVE' | 'YAMPDF_WORKER', value: string | undefined, fallback: string): string {
	if (value === undefined) return fallback;
	const operation = variable === 'YAMPDF_NATIVE' ? 'native.resolve' : 'worker.resolve';
	if (isAbsolute(value)) {
		try {
			const path = realpathSync(value);
			if (statSync(path).isFile()) return path;
		} catch { /* Invalid explicit paths never trigger a source build. */ }
	}
	throw auxiliaryUnavailable(operation, `${variable} must name an existing absolute file`);
}

const buildRequests = {
	library: ['native.build', 'YAMPDF_NATIVE_BUILD_TIMEOUT_MS'],
	worker: ['worker.build', 'YAMPDF_NATIVE_WORKER_TIMEOUT_MS'],
	engine: ['engine.build', 'YAMPDF_NATIVE_ENGINE_STATUS_TIMEOUT_MS'],
} as const;

function nativeBuildRequest(kind: keyof typeof buildRequests, signal?: AbortSignal) {
	const [operation, timeout] = buildRequests[kind];
	const container = `yampdf-local-cargo-${randomUUID()}`;
	const command = [NATIVE_BUILD_SCRIPT, '--preview-build', ROOT, kind];
	const environment: NodeJS.ProcessEnv = { ...process.env, YAMPDF_PREVIEW_CARGO_CONTAINER: container };
	const toolbox = environment.YAMPDF_TOOLCHAIN?.trim();
	const mayUseToolbox = process.platform === 'linux' && (toolbox === 'toolbox'
		|| (!toolbox && environment.CI !== 'true' && !Bun.which('cargo', { cwd: CRATE, PATH: environment.PATH })));
	const options = {
		cwd: ROOT,
		timeoutMs: configuredTimeout(timeout, NATIVE_BUILD_TIMEOUT_MS),
		outputBytes: NATIVE_BUILD_OUTPUT_BYTES,
		environment,
		signal,
	};
	return {
		args: [operation, process.execPath, command, options] as const,
		cancel() {
			// A Docker daemon can outlive the monitored CLI. Resolve this invocation's random name to an immutable ID.
			if (!mayUseToolbox) return;
			const identity = spawnSync('/usr/bin/docker', ['container', 'inspect', '--format', '{{.Id}}', container],
				{ encoding: 'utf8', env: options.environment, timeout: 500 });
			const id = identity.stdout?.trim();
			if (identity.status === 0 && id && /^[a-f0-9]{64}$/u.test(id)) {
				spawnSync('/usr/bin/docker', ['rm', '--force', id], { stdio: 'ignore', env: options.environment, timeout: 1_000 });
			}
		},
	};
}

function ensureArtifact(kind: keyof typeof buildRequests, path: string): void {
	if (existsSync(path)) return;
	const request = nativeBuildRequest(kind);
	try {
		runNativeAuxiliary(...request.args);
		if (!existsSync(path)) throw auxiliaryUnavailable(request.args[0], `build did not produce the ${kind}`);
	} catch (error) {
		request.cancel();
		throw error;
	}
}

async function ensureArtifactAsync(kind: 'worker' | 'engine', path: string, signal: AbortSignal): Promise<void> {
	if (existsSync(path)) return;
	const request = nativeBuildRequest(kind, signal);
	try {
		await runNativeAuxiliaryAsync(...request.args);
		if (!existsSync(path)) throw auxiliaryUnavailable(request.args[0], `build did not produce the ${kind}`);
	} catch (error) {
		request.cancel();
		throw error;
	}
}

/** Build only a missing repository library. An explicit path is authoritative. */
export function ensureNative(): Lib {
	if (cached) return cached;
	const path = developerArtifact('YAMPDF_NATIVE', NATIVE_OVERRIDE, LIB);
	if (NATIVE_OVERRIDE === undefined) ensureArtifact('library', path);
	try { cached = load(path); }
	catch { throw auxiliaryUnavailable('native.resolve', 'native library could not be loaded'); }
	return cached;
}

export function nativeVersion(): string {
	return String(ensureNative().symbols.yampdf_version());
}

function operationOf(job: unknown): string | null {
	if (!job || typeof job !== 'object' || Array.isArray(job)) return null;
	const operation = (job as Record<string, unknown>).operation;
	return typeof operation === 'string' ? operation : null;
}

function isRenderOperation(operation: string | null): boolean {
	return operation === 'render' || operation === 'renderBatch' || operation === 'repeat';
}

function usesManagedRenderEngine(): boolean {
	for (const variable of ['YAMPDF_ENGINE', 'YAMPDF_CHROME']) {
		const override = process.env[variable];
		if (override === undefined) continue;
		if (!existsSync(override)) {
			throw auxiliaryUnavailable('engine.status', `${variable} points at a path that does not exist`);
		}
		return false;
	}
	return true;
}

function assertVerifiedRenderEngine(status: NativeEngineStatus): void {
	if (!status.available || status.state !== 'verified') {
		const code = status.state === 'corrupted' || status.state === 'revoked'
			? 'SECURITY_POLICY'
			: 'ENGINE_UNAVAILABLE';
		throw new NativeError({
			ok: false,
			code,
			operation: 'engine.status',
			message: `engine status is ${status.state}`,
		});
	}
}

/** Execute ANY neutral contract job through the Rust core → PDF bytes. */
export function nativeExecute(job: unknown): Buffer {
	const lib = ensureNative();
	if (isRenderOperation(operationOf(job))) prepareNativeRenderer();
	const jb = Buffer.from(JSON.stringify(job) + '\0');
	const op = new BigUint64Array(1), ol = new BigUint64Array(1), oj = new BigUint64Array(1);
	const rc = lib.symbols.yampdf_render_json(ptr(jb), null, ptr(op), ptr(ol), ptr(oj));
	if (rc === 0) {
		const p = Number(op[0]), len = Number(ol[0]);
		const buf = Buffer.allocUnsafe(len);
		for (let i = 0; i < len; i++) buf[i] = read.u8(p, i);
		lib.symbols.yampdf_free(p as unknown as null, len);
		return buf;
	}
	const jp = Number(oj[0]);
	const d = JSON.parse(new CString(jp).toString()) as NativeDiagnostic;
	lib.symbols.yampdf_free(jp as unknown as null, 0);
	throw new NativeError(d);
}

/** Inspect is a PDF op: the native worker binary (framed protocol) runs it
 * in-process via lopdf — no qpdf/Docker in the preview. */
const WORKER = join(RELEASE, `yampdf-worker${EXE_SUFFIX}`);
let readyWorker: string | undefined;

interface WorkerFrameHeader {
	ok: boolean;
	kind?: 'pdf' | 'json';
	code?: string;
	operation?: string;
	message?: string;
	payloadLength?: number;
}

function workerFrames(stdout: Buffer, operation: string): Array<{ header: WorkerFrameHeader; payload: Buffer }> {
	const frames: Array<{ header: WorkerFrameHeader; payload: Buffer }> = [];
	let cursor = 0;
	while (cursor < stdout.byteLength) {
		if (stdout.byteLength - cursor < 4) throw auxiliaryUnavailable(operation, `${operation.replaceAll('.', ' ')} returned a truncated frame header`);
		const headerLength = stdout.readUInt32BE(cursor);
		const headerStart = cursor + 4;
		const headerEnd = headerStart + headerLength;
		if (!Number.isSafeInteger(headerEnd) || headerLength === 0 || headerEnd > stdout.byteLength) {
			throw auxiliaryUnavailable(operation, `${operation.replaceAll('.', ' ')} returned a truncated frame header`);
		}
		let header: WorkerFrameHeader;
		try { header = JSON.parse(stdout.subarray(headerStart, headerEnd).toString('utf8')) as WorkerFrameHeader; }
		catch { throw auxiliaryUnavailable(operation, `${operation.replaceAll('.', ' ')} returned an invalid frame header`); }
		const payloadLength = header.payloadLength ?? 0;
		const frameEnd = headerEnd + payloadLength;
		if (!Number.isSafeInteger(payloadLength) || payloadLength < 0 || frameEnd > stdout.byteLength) {
			throw auxiliaryUnavailable(operation, `${operation.replaceAll('.', ' ')} returned a truncated frame payload`);
		}
		frames.push({ header, payload: stdout.subarray(headerEnd, frameEnd) });
		cursor = frameEnd;
	}
	if (frames.length === 0) throw auxiliaryUnavailable(operation, `${operation.replaceAll('.', ' ')} returned no frame header`);
	return frames;
}

function workerFrame(stdout: Buffer, operation: string): { header: WorkerFrameHeader; payload: Buffer } {
	const frames = workerFrames(stdout, operation);
	if (frames.length !== 1) throw auxiliaryUnavailable(operation, `${operation.replaceAll('.', ' ')} returned an unexpected number of frames`);
	const frame = frames.at(0);
	if (!frame) throw auxiliaryUnavailable(operation, `${operation.replaceAll('.', ' ')} returned no frame header`);
	return frame;
}

export interface NativeProjectionResult {
	pdf: Buffer;
	imageEvidence: NativeProjectionEvidence;
}

export function nativeImageEvidenceMetadataLimit(): number {
	try {
		const schema = JSON.parse(readFileSync(join(CRATE, 'contract/job.schema.json'), 'utf8')) as Record<string, unknown>;
		const limits = schema['x-yampdf-image-evidence-limits'] as Record<string, unknown> | undefined;
		const value = limits?.metadataBytes;
		if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) throw new Error('invalid limit');
		return value;
	} catch {
		throw auxiliaryUnavailable('worker.renderEvidence', 'image evidence limits are unavailable');
	}
}

export function decodeNativeImageEvidenceResult(stdout: Buffer): NativeProjectionResult {
	if (stdout.byteLength > NATIVE_WORKER_EVIDENCE_OUTPUT_BYTES) throw auxiliaryUnavailable('worker.renderEvidence', 'worker render evidence output exceeded its limit');
	const metadataLimit = nativeImageEvidenceMetadataLimit();
	const frames = workerFrames(stdout, 'worker.renderEvidence');
	if (frames.length === 1 && frames[0]?.header.ok === false) assertWorkerSuccess(frames[0].header, 'render');
	if (frames.length !== 2) throw auxiliaryUnavailable('worker.renderEvidence', 'worker render evidence returned an invalid frame count');
	const pdfFrame = frames.at(0);
	const metadataFrame = frames.at(1);
	if (!pdfFrame || !metadataFrame) throw auxiliaryUnavailable('worker.renderEvidence', 'worker render evidence returned an incomplete frame pair');
	if (!pdfFrame.header.ok || pdfFrame.header.kind !== 'pdf' || !metadataFrame.header.ok || metadataFrame.header.kind !== 'json' || metadataFrame.payload.byteLength > metadataLimit) {
		throw auxiliaryUnavailable('worker.renderEvidence', 'worker render evidence returned invalid frame metadata');
	}
	const metadata = metadataFrame.payload.toString('utf8');
	let imageEvidence: unknown;
	try { imageEvidence = JSON.parse(metadata) as unknown; }
	catch { throw auxiliaryUnavailable('worker.renderEvidence', 'worker render evidence returned invalid JSON metadata'); }
	if (!isNativeProjectionEvidence(imageEvidence)) {
		throw auxiliaryUnavailable('worker.renderEvidence', 'worker render evidence returned an invalid metadata shape');
	}
	return { pdf: Buffer.from(pdfFrame.payload), imageEvidence };
}

/** Render through the owned framed worker, with image evidence when requested. */
export async function nativeExecutePdfAsync(
	job: Record<string, unknown>,
	options: { readonly signal: AbortSignal; readonly includeImageEvidence: boolean; readonly scratchDirectory: string },
): Promise<{ pdf: Buffer; imageEvidence: NativeProjectionEvidence | null }> {
	const operation = operationOf(job);
	if (!isRenderOperation(operation)) {
		if (options.includeImageEvidence) {
			throw new NativeError({ ok: false, code: 'INVALID_INPUT', operation: operation ?? 'unknown', message: 'image evidence requires render, renderBatch, or repeat' });
		}
		return { pdf: nativeExecute(job), imageEvidence: null };
	}
	const worker = await ensureWorkerAsync(options.signal);
	if (usesManagedRenderEngine()) assertVerifiedRenderEngine(await nativeEngineStatusAsync(options.signal));
	const workerOperation = options.includeImageEvidence ? 'worker.renderEvidence' : 'worker.render';
	const result = await runNativeAuxiliaryAsync(workerOperation, worker, [], {
		cwd: ROOT,
		input: JSON.stringify({ ...job, includeImageEvidence: options.includeImageEvidence }),
		timeoutMs: nativeWorkerTimeoutMs(),
		outputBytes: NATIVE_WORKER_EVIDENCE_OUTPUT_BYTES,
		environment: { ...process.env, TMPDIR: options.scratchDirectory, TMP: options.scratchDirectory, TEMP: options.scratchDirectory },
		signal: options.signal,
	});
	if (options.includeImageEvidence) return decodeNativeImageEvidenceResult(result.stdout);
	const { header, payload } = workerFrame(result.stdout, workerOperation);
	assertWorkerSuccess(header, operation ?? 'render');
	if (header.kind !== 'pdf' || payload.byteLength === 0) {
		throw auxiliaryUnavailable(workerOperation, 'worker render returned no PDF payload');
	}
	return { pdf: payload, imageEvidence: null };
}

function workerProbeOptions(signal?: AbortSignal): NativeAuxiliaryOptions {
	return {
		cwd: ROOT,
		input: JSON.stringify({ contractVersion: 0, operation: 'inspect', inputs: [] }),
		timeoutMs: nativeWorkerTimeoutMs(),
		signal,
	};
}

function verifyWorkerProbe(path: string, stdout: Buffer): void {
	const { header } = workerFrame(stdout, 'worker.resolve');
	if (header.ok !== false || header.code !== 'INVALID_INPUT' || header.operation !== 'inspect') {
		throw auxiliaryUnavailable('worker.resolve', 'worker resolve returned an invalid response');
	}
	readyWorker = path;
}

function ensureWorker(): string {
	const path = developerArtifact('YAMPDF_WORKER', WORKER_OVERRIDE, WORKER);
	if (!existsSync(path) && WORKER_OVERRIDE === undefined) {
		readyWorker = undefined;
		ensureArtifact('worker', path);
	}
	if (readyWorker !== path) verifyWorkerProbe(path, runNativeAuxiliary('worker.resolve', path, [], workerProbeOptions()).stdout);
	return path;
}

async function ensureWorkerAsync(signal: AbortSignal): Promise<string> {
	const path = developerArtifact('YAMPDF_WORKER', WORKER_OVERRIDE, WORKER);
	if (!existsSync(path) && WORKER_OVERRIDE === undefined) {
		readyWorker = undefined;
		await ensureArtifactAsync('worker', path, signal);
	}
	if (readyWorker !== path) {
		const probe = await runNativeAuxiliaryAsync('worker.resolve', path, [], workerProbeOptions(signal));
		verifyWorkerProbe(path, probe.stdout);
	}
	return path;
}

/** Prepare the framed worker before the Preview begins accepting projection requests. */
export function prepareNativeWorker(): void {
	ensureWorker();
}

/** Prepare the same worker and managed engine used for native render jobs. */
export function prepareNativeRenderer(): void {
	prepareNativeWorker();
	if (usesManagedRenderEngine()) assertVerifiedRenderEngine(nativeEngineStatus());
}

type NativeInspection = { pages: number; boxesMm: { w: number; h: number }[]; encrypted: boolean };

export function nativeWorkerTimeoutMs(): number {
	return configuredTimeout('YAMPDF_NATIVE_WORKER_TIMEOUT_MS', NATIVE_WORKER_TIMEOUT_MS);
}

function workerInspectionOptions(pdfPath: string): NativeAuxiliaryOptions {
	return {
		cwd: ROOT,
		input: JSON.stringify({ contractVersion: 0, operation: 'inspect', inputs: [pdfPath] }),
		timeoutMs: nativeWorkerTimeoutMs(),
		outputBytes: NATIVE_WORKER_INSPECTION_OUTPUT_BYTES,
		stderrBytes: NATIVE_AUX_OUTPUT_BYTES,
	};
}

export function nativeInspect(pdfPath: string): NativeInspection {
	const worker = ensureWorker();
	const result = runNativeAuxiliary('worker.inspect', worker, [], workerInspectionOptions(pdfPath));
	return decodeWorkerInspection(result.stdout);
}

export async function nativeInspectAsync(pdfPath: string, signal: AbortSignal): Promise<NativeInspection> {
	const worker = await ensureWorkerAsync(signal);
	const result = await runNativeAuxiliaryAsync('worker.inspect', worker, [], { ...workerInspectionOptions(pdfPath), signal });
	return decodeWorkerInspection(result.stdout);
}

function assertWorkerSuccess(header: WorkerFrameHeader, operation: string): void {
	if (header.ok !== true) {
		throw new NativeError({
			ok: false,
			code: header.code ?? 'IO_ERROR',
			operation: header.operation ?? operation,
			message: header.message ?? '',
		});
	}
}

function decodeWorkerInspection(stdout: Buffer): NativeInspection {
	const { header, payload } = workerFrame(stdout, 'worker.inspect');
	assertWorkerSuccess(header, 'inspect');
	try {
		return JSON.parse(payload.toString('utf8'));
	} catch {
		throw auxiliaryUnavailable('worker.inspect', 'worker inspect returned invalid payload');
	}
}
/** Engine status from the native Rust manager (yampdf-engine status). */
const ENGINE_BIN = join(RELEASE, `yampdf-engine${EXE_SUFFIX}`);

const WINDOWS_PROCESS_QUERY_TIMEOUT_MS = 30_000;

/** Quote a process name as a WQL string literal for a server-side Win32_Process filter. */
export function windowsProcessNameFilter(name: string): string {
	if (!name) throw new Error('Windows process evidence requires a non-empty process name');
	const escaped = name.replace(/\\/gu, '\\\\').replace(/'/gu, "\\'");
	return `Name = '${escaped}'`;
}

/** Keep the evidence query small while still checking the exact executable path. */
export const WINDOWS_PROCESS_EVIDENCE_SCRIPT = `
		$ErrorActionPreference = 'Stop'
		$expected = [IO.Path]::GetFullPath($env:YAMPDF_SMOKE_EXECUTABLE)
		Get-CimInstance -ClassName Win32_Process -Filter $env:YAMPDF_SMOKE_PROCESS_FILTER -Property ProcessId,ExecutablePath | Where-Object {
			[System.StringComparer]::OrdinalIgnoreCase.Equals($_.ExecutablePath, $expected)
		} | ForEach-Object { $_.ProcessId }
`;

/** Inspect only the exact executable owned by a Windows smoke run. */
export function windowsProcessIdsForExecutable(executable: string): number[] {
	const processName = win32Path.basename(executable);
	const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', WINDOWS_PROCESS_EVIDENCE_SCRIPT], {
		encoding: 'utf8',
		timeout: WINDOWS_PROCESS_QUERY_TIMEOUT_MS,
		env: {
			...process.env,
			YAMPDF_SMOKE_EXECUTABLE: executable,
			YAMPDF_SMOKE_PROCESS_FILTER: windowsProcessNameFilter(processName),
		},
	});
	if (result.status !== 0) throw new Error(`Windows process evidence failed: ${result.stderr || result.error}`);
	return result.stdout.trim().split(/\s+/u).map(Number).filter((pid) => Number.isSafeInteger(pid) && pid > 0);
}
export interface NativeEngineStatus {
	available: boolean;
	version: string | null;
	path: string | null;
	policy: string;
	state: 'missing' | 'unverified' | 'verified' | 'revoked' | 'corrupted';
}

export function nativeEngineStatus(): NativeEngineStatus {
	ensureArtifact('engine', ENGINE_BIN);
	const result = runNativeAuxiliary('engine.status', ENGINE_BIN, ['status', 'pinned'], {
		cwd: ROOT,
		timeoutMs: configuredTimeout('YAMPDF_NATIVE_ENGINE_STATUS_TIMEOUT_MS', NATIVE_ENGINE_STATUS_TIMEOUT_MS),
	});
	return decodeEngineStatus(result.stdout);
}

export async function nativeEngineStatusAsync(signal: AbortSignal): Promise<NativeEngineStatus> {
	await ensureArtifactAsync('engine', ENGINE_BIN, signal);
	const result = await runNativeAuxiliaryAsync('engine.status', ENGINE_BIN, ['status', 'pinned'], {
		cwd: ROOT,
		timeoutMs: configuredTimeout('YAMPDF_NATIVE_ENGINE_STATUS_TIMEOUT_MS', NATIVE_ENGINE_STATUS_TIMEOUT_MS),
		signal,
	});
	return decodeEngineStatus(result.stdout);
}

function decodeEngineStatus(stdout: Buffer): NativeEngineStatus {
	try {
		const status = JSON.parse(stdout.toString('utf8')) as NativeEngineStatus;
		if (!['missing', 'unverified', 'verified', 'revoked', 'corrupted'].includes(status.state)) {
			throw new Error('unknown engine state');
		}
		return status;
	} catch {
		throw auxiliaryUnavailable('engine.status', 'engine status returned invalid JSON');
	}
}
