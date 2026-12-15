// YamPdf TS binding — native client: consumes the Rust core through its
// C ABI via bun:ffi. Thin adapter per the architecture: no render logic here,
// only marshalling + memory ownership + error mapping. The worker transport
// (client.service.ts) spawns the SAME core as a framed-protocol binary.
// Importing this module starts NOTHING (no engine, no downloads).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { packageRequire, packageRoot, slimRoot, YamPdfBindingError } from './client.service.ts';
import type { Diagnostic } from './client.service.ts';

// Direct C-ABI calls load Bun FFI on demand. The worker API can be imported by Node.
type BunFfi = typeof import('bun:ffi');
let bunFfi: BunFfi | undefined;
function ffi(): BunFfi {
	try { return bunFfi ??= packageRequire('bun:ffi') as BunFfi; }
	catch {
		throw new YamPdfBindingError({
			code: 'UNSUPPORTED_CAPABILITY', operation: 'native',
			message: 'direct native calls require Bun bun:ffi; use the worker-backed API on Node',
		});
	}
}

export interface NativeOptions {
	/** Explicit native library path (packaged installs set YAMPDF_NATIVE). */
	libPath?: string;
	/** Explicit approved engine binary (never a PATH search). */
	chrome?: string;
}

type NativeLib = ReturnType<typeof loadLib>;
let cached: { path: string; lib: NativeLib } | null = null;

function loadLib(path: string) {
	const { dlopen, FFIType } = ffi();
	return dlopen(path, {
		yampdf_render_json: { args: [FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.ptr], returns: FFIType.i32 },
		yampdf_free: { args: [FFIType.ptr, FFIType.u64], returns: FFIType.void },
		yampdf_version: { args: [], returns: FFIType.cstring },
	});
}

function resolveLib(opts?: NativeOptions): string {
	const candidates = [join(packageRoot, 'libyampdf.so')];
	if (slimRoot) candidates.push(join(slimRoot, 'libyampdf.so'), join(slimRoot, 'core/target/release/libyampdf.so'));
	const p = opts?.libPath ?? process.env.YAMPDF_NATIVE
		?? candidates.find((candidate) => existsSync(candidate)) ?? candidates[0]!;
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
	ffi();
	return String(lib(opts).symbols.yampdf_version());
}

/** Render one resolved document through the Rust core's C ABI.
 * Returns PDF bytes; stable contract errors map to YamPdfBindingError.
 * Memory: the native buffer is copied out and freed exactly once. */
export function renderNative(
	job: { html?: string; htmlFile?: string; baseDir?: string; styles?: { type: 'css'; content?: string; file?: string }[]; size?: string | [string, string]; js?: boolean; network?: boolean; waitForNetwork?: boolean },
	opts?: NativeOptions,
): Buffer {
	const { ptr, read, CString } = ffi();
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
