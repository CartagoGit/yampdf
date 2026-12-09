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
import { buildWith, resolveToolchain } from './native-toolchain.helper.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../../..');
const CRATE = join(ROOT, 'core');
const LIB = join(CRATE, 'target/release/libyampdf.so');

export interface NativeDiagnostic { ok: false; code: string; operation: string; message: string }
export class NativeError extends Error {
	readonly diagnostic: NativeDiagnostic;
	constructor(d: NativeDiagnostic) { super(`[${d.code}] ${d.operation}: ${d.message}`); this.diagnostic = d; }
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

/**
 * The library to load: an explicit YAMPDF_NATIVE wins over the repo build
 * path, so a packaged install never reaches for the sources.
 */
function nativeLibraryPath(): string {
	return process.env.YAMPDF_NATIVE || LIB;
}

/** Build the native core if missing; returns the loaded library. */
export function ensureNative(): Lib {
	const lib = nativeLibraryPath();
	if (!existsSync(lib)) {
		const toolchain = resolveToolchain();
		const status = buildWith(toolchain, ['build', '--release']);
		if (status !== 0) throw new Error(`native core build failed (${toolchain.describe()})`);
	}
	if (!existsSync(lib)) throw new Error(`native core library missing after the build: ${lib}`);
	if (!cached) cached = load(lib);
	return cached;
}

export function nativeVersion(): string {
	return String(ensureNative().symbols.yampdf_version());
}

/** Execute ANY neutral contract job through the Rust core → PDF bytes. */
export function nativeExecute(job: unknown): Buffer {
	const lib = ensureNative();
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
/** The worker to run: an explicit YAMPDF_WORKER wins over the repo build path. */
function nativeWorkerPath(): string {
	return process.env.YAMPDF_WORKER || WORKER;
}
export function nativeInspect(pdfPath: string): { pages: number; boxesMm: { w: number; h: number }[]; encrypted: boolean } {
	ensureNative();
	const worker = nativeWorkerPath();
	if (!existsSync(worker)) {
		const toolchain = resolveToolchain();
		const status = buildWith(toolchain, ['build', '--release', '--bin', 'yampdf-worker']);
		if (status !== 0) throw new Error(`native worker build failed (${toolchain.describe()})`);
	}
	const job = { contractVersion: 0, operation: 'inspect', inputs: [pdfPath] };
	const r = spawnSync(worker, [], { input: JSON.stringify(job), cwd: ROOT, encoding: null, maxBuffer: 64 * 1024 * 1024, timeout: 60000 });
	if (r.status !== 0) throw new Error(`native inspect exit ${r.status}: ${(r.stderr ?? Buffer.alloc(0)).toString().slice(0, 200)}`);
	const buf = r.stdout as Buffer;
	const hlen = buf.readUInt32BE(0);
	const header = JSON.parse(buf.subarray(4, 4 + hlen).toString('utf8')) as { ok: boolean; code?: string; message?: string; payloadLength?: number };
	if (!header.ok) throw new NativeError({ ok: false, code: header.code ?? 'IO_ERROR', operation: 'inspect', message: header.message ?? '' });
	return JSON.parse(buf.subarray(4 + hlen, 4 + hlen + (header.payloadLength ?? 0)).toString('utf8'));
}
/** Engine status from the native Rust manager (yampdf-engine status). */
const ENGINE_BIN = join(CRATE, 'target/release/yampdf-engine');
export function nativeEngineStatus(): { available: boolean; version: string | null; path: string | null; policy: string; state: string } {
        ensureNative();
        if (!existsSync(ENGINE_BIN)) {
                const toolchain = resolveToolchain();
                const status = buildWith(toolchain, ['build', '--release', '--bin', 'yampdf-engine']);
                if (status !== 0) throw new Error(`native engine manager build failed (${toolchain.describe()})`);
        }
        const r = spawnSync(ENGINE_BIN, ['status', 'pinned'], { cwd: ROOT, encoding: 'utf8', timeout: 30000 });
        if (r.status !== 0) return { available: false, version: null, path: null, policy: 'pinned', state: 'missing' };
        return JSON.parse(r.stdout) as { available: boolean; version: string | null; path: string | null; policy: string; state: string };
}
