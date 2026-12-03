// YamPdf TS binding — NATIVE client (roadmap S10/S11): consumes the Rust core
// through its C ABI via bun:ffi. Thin adapter per the committed architecture:
// no render logic here, only marshalling + memory ownership + error mapping.
// The worker transport (client.service.ts) spawns the SAME native core as a
// framed-protocol binary; both paths are Rust (TS core retired, r-6d636c78).
// Importing this module starts NOTHING (no engine, no downloads).
import { dlopen, FFIType, CString, ptr, read } from 'bun:ffi';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { YamPdfBindingError, type Diagnostic } from './client.service.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
// repo: bindings/ts/src → root; packaged layout resolves via YAMPDF_NATIVE.
const ROOT = join(HERE, '../../..');
const DEFAULT_LIB = join(ROOT, 'rust-core/target/release/libyampdf.so');

export interface NativeOptions {
	/** Explicit native library path (packaged installs set YAMPDF_NATIVE). */
	libPath?: string;
	/** Explicit approved engine binary (never a PATH search). */
	chrome?: string;
}

type NativeLib = ReturnType<typeof loadLib>;
let cached: { path: string; lib: NativeLib } | null = null;

function loadLib(path: string) {
	return dlopen(path, {
		yampdf_render_json: { args: [FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr], returns: FFIType.i32 },
		yampdf_free: { args: [FFIType.ptr, FFIType.u64], returns: FFIType.void },
		yampdf_version: { args: [], returns: FFIType.cstring },
	});
}

function resolveLib(opts?: NativeOptions): string {
	const p = opts?.libPath ?? process.env.YAMPDF_NATIVE ?? DEFAULT_LIB;
	if (!existsSync(p)) {
		throw new YamPdfBindingError({
			code: 'ENGINE_UNAVAILABLE', operation: 'render',
			message: `native core not built: ${p} (run bun tools/scripts/rust/build.script.ts; the worker transport uses the same native build)`,
		});
	}
	return p;
}

function lib(opts?: NativeOptions): NativeLib {
	const path = resolveLib(opts);
	if (!cached || cached.path !== path) cached = { path, lib: loadLib(path) };
	return cached!.lib;
}

/** Native core version (static string from the library). */
export function nativeVersion(opts?: NativeOptions): string {
	return String(lib(opts).symbols.yampdf_version());
}

/** Render one resolved document through the Rust core's C ABI.
 * Returns PDF bytes; stable contract errors map to YamPdfBindingError.
 * Memory: the native buffer is copied out and freed exactly once. */
export function renderNative(
	job: { html?: string; htmlFile?: string; baseDir?: string; styles?: { type: 'css'; content?: string; file?: string }[]; size?: string | [string, string]; js?: boolean; waitForNetwork?: boolean },
	opts?: NativeOptions,
): Buffer {
	const l = lib(opts);
	const neutral = { ...job, contractVersion: 0, operation: 'render' };
	const jobBuf = Buffer.from(JSON.stringify(neutral) + '\0');
	const chromeBuf = opts?.chrome ? Buffer.from(opts.chrome + '\0') : null;
	const outPdf = new BigUint64Array(1);
	const outLen = new BigUint64Array(1);
	const outJson = new BigUint64Array(1);
	const rc = l.symbols.yampdf_render_json(
		ptr(jobBuf), chromeBuf ? ptr(chromeBuf) : null,
		ptr(outPdf), ptr(outLen), ptr(outJson),
	);
	if (rc === 0) {
		const p = Number(outPdf[0]); const len = Number(outLen[0]);
		const buf = Buffer.allocUnsafe(len);
		for (let i = 0; i < len; i++) buf[i] = read.u8(p, i);
		l.symbols.yampdf_free(p as unknown as null, len);
		return buf;
	}
	const jp = Number(outJson[0]);
	const diagnostic = JSON.parse(new CString(jp).toString()) as Diagnostic;
	l.symbols.yampdf_free(jp as unknown as null, 0);
	throw new YamPdfBindingError(diagnostic);
}