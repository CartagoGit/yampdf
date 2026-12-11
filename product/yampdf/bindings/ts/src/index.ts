// YamPdf TS/JS binding (pre-alpha, contract v0) — functional API.
// Importing this module starts NOTHING: no engine, no downloads, no daemon.
// Host callbacks (repeat data+template) run HERE, in the caller's runtime,
// and are expanded to renderBatch before crossing the worker transport.
import { callWorker, callSplit, YamPdfBindingError, type ClientOptions, type Diagnostic } from './client.service.ts';
import { resolve } from 'node:path';

export { YamPdfBindingError, type ClientOptions, type Diagnostic };
export { version, type YamPdfVersion } from './version.service.ts';

export type ImageOptimization = {
	mode: 'none' | 'lossless' | 'lossy';
	qualityPercent?: number;
};

type RenderFields = {
	html?: string; htmlFile?: string; baseDir?: string;
	styles?: { type: 'css' | 'scss' | 'sass'; content?: string; file?: string }[];
	size?: string | [string, string]; margin?: string; js?: boolean; network?: boolean; waitForNetwork?: boolean;
	imageOptimization?: ImageOptimization;
};

/** Render one resolved HTML document to PDF bytes. */
export function render(job: RenderFields, opts?: ClientOptions): Buffer {
	return callWorker([{ ...job, contractVersion: 0, operation: 'render' }], opts)[0] as Buffer;
}

/** Render independent documents and concatenate in order. */
export function renderBatch(documents: RenderFields[], opts?: ClientOptions): Buffer {
	return callWorker([{ contractVersion: 0, operation: 'renderBatch', documents: documents.map((d) => ({ ...d, contractVersion: 0, operation: 'render' })) }], opts)[0] as Buffer;
}

/** Repeat: identical source count times, or a HOST callback per data item.
 * The callback never crosses the transport — it runs in this runtime. */
export function repeat(
	job: { repeat: { count: number } & RenderFields } | { repeat: { data: unknown[]; template: (item: unknown, index: number) => RenderFields | Promise<RenderFields> } },
	opts?: ClientOptions,
): Buffer | Promise<Buffer> {
	const rep = job.repeat as Record<string, unknown>;
	if ('count' in rep) {
		const { count, ...source } = rep as { count: number } & RenderFields;
		return callWorker([{ ...source, contractVersion: 0, operation: 'repeat', repeat: { count } }], opts)[0] as Buffer;
	}
	const { data, template } = rep as { data: unknown[]; template: (item: unknown, i: number) => RenderFields | Promise<RenderFields> };
	return (async () => {
		const docs: RenderFields[] = [];
		for (let i = 0; i < data.length; i++) {
			try { docs.push(await template(data[i], i)); }
			catch (e) { throw new YamPdfBindingError({ code: 'CANCELLED', operation: 'repeat', message: `host callback failed at item ${i}: ${String((e as Error).message ?? e).slice(0, 200)}` }); }
		}
		return renderBatch(docs, opts);
	})();
}

/** Concatenate PDF files (explicit paths) in order. */
export function merge(inputs: string[], opts?: ClientOptions): Buffer {
	return callWorker([{ contractVersion: 0, operation: 'merge', inputs }], opts)[0] as Buffer;
}

/** Split a PDF by 1-based ranges; one Buffer per range. */
export function split(pdfPath: string, ranges: string[], opts?: ClientOptions): Buffer[] {
	return callSplit({ contractVersion: 0, operation: 'split', inputs: [pdfPath], ranges }, ranges.length, opts);
}

export interface InspectResult { pages: number; boxesMm: { w: number; h: number }[]; encrypted: boolean }
/** Inspect page count, mm dimensions and encryption. */
export function inspect(pdfPath: string, opts?: ClientOptions): InspectResult {
	return callWorker([{ contractVersion: 0, operation: 'inspect', inputs: [pdfPath] }], opts)[0] as InspectResult;
}

/** Impose PDF pages onto physical sheets; no implicit scaling, OVERFLOW explicit. */
export function compose(inputs: string[], sheet: string | [string, string], opts?: ClientOptions & { margin?: string; gap?: string }): Buffer {
	const { margin, gap, ...client } = opts ?? {};
	return callWorker([{ contractVersion: 0, operation: 'compose', inputs, sheet, ...(margin !== undefined ? { margin } : {}), ...(gap !== undefined ? { gap } : {}) }], client)[0] as Buffer;
}

/** Explicit atomic write; refuses overwrite unless opts.overwrite. */
export function save(pdf: Buffer, path: string, opts: { overwrite?: boolean } = {}): string {
    const target = resolve(path);
    // The write happens in the CORE (the worker calls the core's save), so
    // the guarantee is the core's: the target is created with an exclusive
    // create, which never replaces an existing file and never leaves a
    // partial one. This binding keeps no second implementation that could
    // drift from it.
    const result = callWorker([{
        operation: 'save',
        path: target,
        bytesBase64: pdf.toString('base64'),
        overwrite: opts.overwrite === true,
    }], {})[0] as { path: string };
    return result.path;
}
// Native core: direct transport through the C ABI (bun:ffi). The worker
// binary is the universal transport; both run the same Rust core.
export { renderNative, nativeVersion, type NativeOptions } from './native.client.ts';
