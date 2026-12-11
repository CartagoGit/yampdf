// YamPdf TS/JS binding (pre-alpha, contract v0) — functional API.
// Importing this module starts NOTHING: no engine, no downloads, no daemon.
// Host callbacks (repeat data+template) run HERE, in the caller's runtime,
// and are expanded to renderBatch before crossing the worker transport.
import { callWorker, callWorkerAsync, callSplit, YamPdfBindingError, type ClientOptions, type Diagnostic } from './client.service.ts';
import { types } from 'node:util';
import { resolve } from 'node:path';
import jobSchema from '../../../core/contract/job.schema.json';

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

function renderBatchJob(documents: RenderFields[]) {
	return { contractVersion: 0, operation: 'renderBatch', documents: documents.map((d) => ({ ...d, contractVersion: 0, operation: 'render' })) };
}

/** Render independent documents and concatenate in order. */
export function renderBatch(documents: RenderFields[], opts?: ClientOptions): Buffer {
	return callWorker([renderBatchJob(documents)], opts)[0] as Buffer;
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
		return (await callWorkerAsync([renderBatchJob(docs)], opts))[0] as Buffer;
	})();
}

/** Concatenate PDF files (explicit paths) in order. */
export function merge(inputs: string[], opts?: ClientOptions): Buffer {
	return callWorker([{ contractVersion: 0, operation: 'merge', inputs }], opts)[0] as Buffer;
}

export interface FileMergeOptions extends ClientOptions {
	overwrite?: boolean;
	deadlineMs?: number;
}

/** Merge ordered regular PDF files into one atomic destination. */
export function mergeFiles(filePaths: readonly string[], outputPath: string, opts: FileMergeOptions = {}): string {
	const { overwrite = false, deadlineMs = jobSchema.properties.deadlineMs.maximum, ...client } = opts;
	if (!Number.isSafeInteger(deadlineMs) || deadlineMs < 1 || deadlineMs > jobSchema.properties.deadlineMs.maximum) {
		throw new YamPdfBindingError({ code: 'INVALID_INPUT', operation: 'mergeFiles', message: 'deadlineMs is outside the native file merge bounds' });
	}
	const [result] = callWorker([{
		contractVersion: jobSchema.properties.contractVersion.const,
		operation: 'mergeFiles',
		filePaths,
		outputPath,
		overwrite,
		deadlineMs,
	}], { ...client, timeoutMs: client.timeoutMs ?? deadlineMs + jobSchema['x-yampdf-file-merge-limits'].transportGraceMs }, 1, '.');
	const path = (result as { path?: unknown } | null)?.path;
	if (typeof path !== 'string' || path.length === 0) {
		throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'mergeFiles', message: 'worker returned no published path' });
	}
	return path;
}

export type PdfBytes = Buffer | Uint8Array | ArrayBuffer;

/** Concatenate in-memory PDFs in input order without staging them to disk. */
export function mergeBytes(inputs: readonly PdfBytes[], opts?: ClientOptions): Buffer {
	const maxInputs = jobSchema.properties.inputsBase64.maxItems;
	const limits = jobSchema['x-yampdf-inline-pdf-limits'];
	const invalid = (message: string) => new YamPdfBindingError({ code: 'INVALID_INPUT', operation: 'merge', message });
	if (!Array.isArray(inputs) || inputs.length === 0) throw invalid('inputsBase64 must be a non-empty array');
	if (inputs.length > maxInputs) throw invalid(`inputsBase64[${maxInputs}] exceeds the ${maxInputs}-input limit`);
	const views: Uint8Array[] = [];
	let decodedBytes = 0;
	for (const [index, input] of inputs.entries()) {
		const field = `inputsBase64[${index}]`;
		let view: Uint8Array;
		if (types.isArrayBuffer(input) && input.byteLength > 0) {
			view = new Uint8Array(input);
		} else if (types.isUint8Array(input) && types.isArrayBuffer(input.buffer) && input.byteLength > 0) {
			view = input;
		} else {
			throw invalid(`${field} requires a non-empty Buffer, Uint8Array or ArrayBuffer`);
		}
		if (view.byteLength > limits.decodedPdfBytes) {
			throw invalid(`${field} exceeds decodedPdfBytes (${limits.decodedPdfBytes})`);
		}
		decodedBytes += view.byteLength;
		if (decodedBytes > limits.aggregateDecodedBytes) {
			throw invalid(`${field} exceeds aggregateDecodedBytes (${limits.aggregateDecodedBytes})`);
		}
		views.push(view);
	}
	const inputsBase64 = views.map((view) => Buffer.from(view).toString('base64'));
	return callWorker([{ contractVersion: 0, operation: 'merge', inputsBase64 }], opts)[0] as Buffer;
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
