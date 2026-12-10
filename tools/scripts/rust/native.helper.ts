// YamPdf native client for the Bun preview server.
// The preview runs on the Rust core through its C ABI (bun:ffi). One job
// JSON in, PDF bytes or stable error out.
// The library is built on demand (cargo) so `bun …preview.script.ts` is the
// single deployable command. Tools convention §3.1 (TS + Bun).
import { dlopen, FFIType, CString, ptr, read } from 'bun:ffi';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../../..');
const CRATE = join(ROOT, 'core');
const LIB = join(CRATE, 'target/release/libyampdf.so');
const AUX_TIMEOUT = '/usr/bin/timeout';
export const NATIVE_AUX_OUTPUT_BYTES = 64 * 1024;
const NATIVE_BUILD_OUTPUT_BYTES = 1024 * 1024;
const NATIVE_BUILD_TIMEOUT_MS = 600_000;
const NATIVE_WORKER_TIMEOUT_MS = 60_000;
const NATIVE_ENGINE_STATUS_TIMEOUT_MS = 30_000;
const NATIVE_AUX_TIMEOUT_GRACE_MS = 5_000;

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
}

function auxiliaryUnavailable(operation: string, message: string): NativeError {
	return new NativeError({ ok: false, code: 'ENGINE_UNAVAILABLE', operation, message });
}

function auxiliaryBuffer(value: Buffer | null): Buffer {
	return value ? Buffer.from(value) : Buffer.alloc(0);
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
	const result = spawnSync(AUX_TIMEOUT, [
		'--signal=TERM',
		'--kill-after=1s',
		`${timeoutMs / 1000}s`,
		program,
		...args,
	], {
		cwd: options.cwd ?? ROOT,
		input: options.input,
		env: process.env,
		encoding: null,
		maxBuffer: outputBytes,
		timeout: timeoutMs + NATIVE_AUX_TIMEOUT_GRACE_MS,
		killSignal: 'SIGTERM',
		stdio: ['pipe', 'pipe', 'pipe'],
	});
	const stdout = auxiliaryBuffer(result.stdout);
	const stderr = auxiliaryBuffer(result.stderr);
	if (stdout.byteLength > outputBytes) {
		throw auxiliaryUnavailable(operation, `${label} stdout exceeded ${outputBytes} bytes`);
	}
	if (stderr.byteLength > outputBytes) {
		throw auxiliaryUnavailable(operation, `${label} stderr exceeded ${outputBytes} bytes`);
	}
	const errorCode = (result.error as NodeJS.ErrnoException | undefined)?.code;
	if (errorCode === 'ENOBUFS') {
		throw auxiliaryUnavailable(operation, `${label} output exceeded ${outputBytes} bytes`);
	}
	if (errorCode === 'ETIMEDOUT' || result.status === 124) {
		throw auxiliaryUnavailable(operation, `${label} exceeded ${timeoutMs} ms`);
	}
	if (result.error) {
		throw auxiliaryUnavailable(operation, `${label} could not start`);
	}
	if (result.status !== 0) {
		throw auxiliaryUnavailable(operation, `${label} exited unsuccessfully`);
	}
	return { stdout, stderr };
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

/** Build the native core if missing; returns the loaded library. */
export function ensureNative(): Lib {
	if (!existsSync(LIB)) {
		runNativeAuxiliary('native.build', 'cargo', ['build', '--release'], {
			cwd: CRATE,
			timeoutMs: configuredTimeout('YAMPDF_NATIVE_BUILD_TIMEOUT_MS', NATIVE_BUILD_TIMEOUT_MS),
			outputBytes: NATIVE_BUILD_OUTPUT_BYTES,
		});
		if (!existsSync(LIB)) {
			throw auxiliaryUnavailable('native.build', 'native build did not produce the core library');
		}
	}
	if (!cached) cached = load(LIB);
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

function assertRenderPrerequisites(job: unknown): void {
	const operation = operationOf(job);
	if (operation !== 'render' && operation !== 'renderBatch' && operation !== 'repeat') return;
	ensureWorker();
	for (const variable of ['YAMPDF_ENGINE', 'YAMPDF_CHROME']) {
		const override = process.env[variable];
		if (override === undefined) continue;
		if (!existsSync(override)) {
			throw auxiliaryUnavailable('engine.status', `${variable} points at a path that does not exist`);
		}
		return;
	}
	const status = nativeEngineStatus();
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
	assertRenderPrerequisites(job);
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
const WORKER = join(CRATE, 'target/release/yampdf-worker');
let workerReady = false;

interface WorkerFrameHeader {
	ok: boolean;
	code?: string;
	operation?: string;
	message?: string;
	payloadLength?: number;
}

function workerFrame(stdout: Buffer, operation: string): { header: WorkerFrameHeader; payload: Buffer } {
	if (stdout.byteLength < 4) {
		throw auxiliaryUnavailable(operation, `${operation.replaceAll('.', ' ')} returned no frame header`);
	}
	const headerLength = stdout.readUInt32BE(0);
	const headerEnd = 4 + headerLength;
	if (!Number.isSafeInteger(headerEnd) || headerEnd > stdout.byteLength) {
		throw auxiliaryUnavailable(operation, `${operation.replaceAll('.', ' ')} returned a truncated frame header`);
	}
	let header: WorkerFrameHeader;
	try {
		header = JSON.parse(stdout.subarray(4, headerEnd).toString('utf8')) as WorkerFrameHeader;
	} catch {
		throw auxiliaryUnavailable(operation, `${operation.replaceAll('.', ' ')} returned an invalid frame header`);
	}
	const payloadLength = header.payloadLength ?? 0;
	const frameEnd = headerEnd + payloadLength;
	if (!Number.isSafeInteger(payloadLength) || payloadLength < 0 || frameEnd !== stdout.byteLength) {
		throw auxiliaryUnavailable(operation, `${operation.replaceAll('.', ' ')} returned a truncated frame payload`);
	}
	return { header, payload: stdout.subarray(headerEnd, frameEnd) };
}

function ensureWorker(): void {
	if (!existsSync(WORKER)) {
		runNativeAuxiliary('worker.build', 'cargo', ['build', '--release', '--bin', 'yampdf-worker'], {
			cwd: CRATE,
			timeoutMs: configuredTimeout('YAMPDF_NATIVE_WORKER_TIMEOUT_MS', NATIVE_BUILD_TIMEOUT_MS),
			outputBytes: NATIVE_BUILD_OUTPUT_BYTES,
		});
		if (!existsSync(WORKER)) throw auxiliaryUnavailable('worker.build', 'worker build did not produce the worker binary');
	}
	if (workerReady) return;
	const probe = runNativeAuxiliary('worker.resolve', WORKER, [], {
		cwd: ROOT,
		input: JSON.stringify({ contractVersion: 0, operation: 'inspect', inputs: [] }),
		timeoutMs: configuredTimeout('YAMPDF_NATIVE_WORKER_TIMEOUT_MS', NATIVE_WORKER_TIMEOUT_MS),
	});
	const { header } = workerFrame(probe.stdout, 'worker.resolve');
	if (header.ok !== false || header.code !== 'INVALID_INPUT' || header.operation !== 'inspect') {
		throw auxiliaryUnavailable('worker.resolve', 'worker resolve returned an invalid response');
	}
	workerReady = true;
}

export function nativeInspect(pdfPath: string): { pages: number; boxesMm: { w: number; h: number }[]; encrypted: boolean } {
	ensureNative();
	ensureWorker();
	const job = { contractVersion: 0, operation: 'inspect', inputs: [pdfPath] };
	const result = runNativeAuxiliary('worker.inspect', WORKER, [], {
		cwd: ROOT,
		input: JSON.stringify(job),
		timeoutMs: configuredTimeout('YAMPDF_NATIVE_WORKER_TIMEOUT_MS', NATIVE_WORKER_TIMEOUT_MS),
	});
	const { header, payload } = workerFrame(result.stdout, 'worker.inspect');
	if (!header.ok) {
		throw new NativeError({
			ok: false,
			code: header.code ?? 'IO_ERROR',
			operation: header.operation ?? 'inspect',
			message: header.message ?? '',
		});
	}
	try {
		return JSON.parse(payload.toString('utf8'));
	} catch {
		throw auxiliaryUnavailable('worker.inspect', 'worker inspect returned invalid payload');
	}
}
/** Engine status from the native Rust manager (yampdf-engine status). */
const ENGINE_BIN = join(CRATE, 'target/release/yampdf-engine');
export interface NativeEngineStatus {
	available: boolean;
	version: string | null;
	path: string | null;
	policy: string;
	state: 'missing' | 'unverified' | 'verified' | 'revoked' | 'corrupted';
}

export function nativeEngineStatus(): NativeEngineStatus {
	ensureNative();
	if (!existsSync(ENGINE_BIN)) {
		runNativeAuxiliary('engine.build', 'cargo', ['build', '--release', '--bin', 'yampdf-engine'], {
			cwd: CRATE,
			timeoutMs: configuredTimeout('YAMPDF_NATIVE_ENGINE_STATUS_TIMEOUT_MS', NATIVE_BUILD_TIMEOUT_MS),
			outputBytes: NATIVE_BUILD_OUTPUT_BYTES,
		});
		if (!existsSync(ENGINE_BIN)) {
			throw auxiliaryUnavailable('engine.build', 'engine build did not produce the engine manager binary');
		}
	}
	const result = runNativeAuxiliary('engine.status', ENGINE_BIN, ['status', 'pinned'], {
		cwd: ROOT,
		timeoutMs: configuredTimeout('YAMPDF_NATIVE_ENGINE_STATUS_TIMEOUT_MS', NATIVE_ENGINE_STATUS_TIMEOUT_MS),
	});
	try {
		const status = JSON.parse(result.stdout.toString('utf8')) as NativeEngineStatus;
		if (!['missing', 'unverified', 'verified', 'revoked', 'corrupted'].includes(status.state)) {
			throw new Error('unknown engine state');
		}
		return status;
	} catch {
		throw auxiliaryUnavailable('engine.status', 'engine status returned invalid JSON');
	}
}
