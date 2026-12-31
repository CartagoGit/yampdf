// YamPdf TS/JS binding (contract v0) — functional API.
// Importing this module starts NOTHING: no engine, no downloads, no daemon.
// Host callbacks (repeat data+template) run HERE, in the caller's runtime,
// and convenience callbacks are expanded before crossing the worker transport.
import { callWorker, callWorkerAsync, callSplit, pdfResult, YamPdfBindingError } from './client.service.ts';
import type { ClientOptions, Diagnostic } from './client.service.ts';
import { types } from 'node:util';
import { resolve } from 'node:path';
import jobSchema from '../../../core/contract/job.schema.json';

export { YamPdfBindingError };
export type { ClientOptions, Diagnostic };
export { version } from './version.service.ts';
export type { YamPdfVersion } from './version.service.ts';

export type ImageOptimization = {
	mode: 'none' | 'lossless' | 'lossy';
	qualityPercent?: number;
};

type RenderFields = {
	html?: string; htmlFile?: string; baseDir?: string;
	styles?: { type: 'css' | 'scss' | 'sass'; content?: string; file?: string }[];
	size?: string | [string, string]; margin?: string; js?: boolean; network?: boolean; waitForNetwork?: boolean;
	imageOptimization?: ImageOptimization;
	enginePolicy?: 'pinned' | 'offline' | 'managed';
};

/** An exact neutral render request. Unlike renderBatch/repeat convenience helpers, this preserves contract fields such as renderBatch.repeatOrder. */
export type NeutralRenderJob = {
	contractVersion: 0;
	operation: 'render' | 'renderBatch' | 'repeat';
	[key: string]: unknown;
};

function isJobObject(value: unknown): boolean {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function rejectPdfOnlyWorkerOptions(job: NeutralRenderJob): NeutralRenderJob['operation'] {
	if (!isJobObject(job)) {
		throw new YamPdfBindingError({ code: 'INVALID_INPUT', operation: 'renderJob', message: 'neutral render job must be an object' });
	}
	const { operation } = job;
	if (typeof operation !== 'string' || !jobSchema.definitions.renderOperation.enum.includes(operation)) {
		throw new YamPdfBindingError({ code: 'INVALID_INPUT', operation: 'renderJob', message: 'neutral render job requires a supported operation' });
	}
	if (job.includeImageEvidence === true) {
		throw new YamPdfBindingError({ code: 'INVALID_INPUT', operation, message: 'PDF-only render helpers do not return image evidence' });
	}
	if (operation === 'repeat') {
		const repeat = job.repeat;
		const repeatObject = repeat !== null && typeof repeat === 'object' && !Array.isArray(repeat)
			? repeat as Record<string, unknown> : undefined;
		if (repeatObject?.allowLargeOutput === true) {
			throw new YamPdfBindingError({ code: 'INVALID_INPUT', operation, message: 'PDF-only repeat helpers do not return file receipts' });
		}
	}
	return operation;
}

/** Send an already-formed neutral render job through the checked-in worker transport without normalizing its fields. */
export function renderJob(job: NeutralRenderJob, opts?: ClientOptions): Buffer {
	const operation = rejectPdfOnlyWorkerOptions(job);
	return pdfResult(callWorker([job], opts, 1, '.')[0], operation);
}

/** Render one resolved HTML document to PDF bytes. */
export function render(job: RenderFields, opts?: ClientOptions): Buffer {
	const neutral = { ...job, contractVersion: 0 as const, operation: 'render' as const };
	rejectPdfOnlyWorkerOptions(neutral);
	return pdfResult(callWorker([neutral], opts, 1, '.')[0], 'render');
}

function renderBatchJob(documents: RenderFields[]) {
	return { contractVersion: 0 as const, operation: 'renderBatch' as const, documents: documents.map((d) => ({ ...d, contractVersion: 0 as const, operation: 'render' as const })) };
}

/** Render independent documents and concatenate in order. */
export function renderBatch(documents: RenderFields[], opts?: ClientOptions): Buffer {
	const job = renderBatchJob(documents);
	return pdfResult(callWorker([job], opts, 1, '.')[0], 'renderBatch');
}

function snapshotRepeatDocument(document: RenderFields, index: number): RenderFields {
	try {
		if (isJobObject(document)) {
			const snapshot: unknown = JSON.parse(JSON.stringify({ ...document }));
			if (isJobObject(snapshot)) return snapshot as RenderFields;
		}
	} catch {
		// Getters and JSON hooks may throw arbitrary values containing private data.
	}
	throw new YamPdfBindingError({
		code: 'INVALID_INPUT', operation: 'repeat',
		message: `template result at item ${index} must be a JSON-serializable document object`,
	});
}

/** Repeat: identical source count times, or a HOST callback per data item.
 * The callback runs in this runtime. Each result is copied before the next item. */
export function repeat(
	job: { repeat: { count: number; data?: never; template?: never } & RenderFields } | { repeat: { count?: never; data: unknown[]; template: (item: unknown, index: number) => RenderFields | Promise<RenderFields> } },
	opts?: ClientOptions,
): Buffer | Promise<Buffer> {
	const invalid = (message: string): never => {
		throw new YamPdfBindingError({ code: 'INVALID_INPUT', operation: 'repeat', message });
	};
	if (!isJobObject(job) || !isJobObject(job.repeat)) {
		invalid('repeat requires an object repeat specification');
	}
	const rep = job.repeat as Record<string, unknown>;
	const hasCount = Object.prototype.hasOwnProperty.call(rep, 'count');
	const hasData = Object.prototype.hasOwnProperty.call(rep, 'data');
	const hasTemplate = Object.prototype.hasOwnProperty.call(rep, 'template');
	if (hasCount && (hasData || hasTemplate)) invalid('repeat requires exactly one mode: count or data with template');
	if (!hasCount && !hasData) invalid('repeat requires exactly one mode: count or data with template');
	if (hasCount) {
		const { count, ...source } = rep as { count: number } & RenderFields;
		if (!Number.isSafeInteger(count) || count < 1) invalid('repeat count must be a positive safe integer');
		const neutral = { ...source, contractVersion: 0 as const, operation: 'repeat' as const, repeat: rep };
		rejectPdfOnlyWorkerOptions(neutral);
		return pdfResult(callWorker([{ ...neutral, repeat: { count } }], opts, 1, '.')[0], 'repeat');
	}
	if (!Array.isArray(rep.data)) invalid('repeat data must be an array');
	if (!hasTemplate || typeof rep.template !== 'function') invalid('repeat data requires a template callback');
	const { data, template } = rep as { data: unknown[]; template: (item: unknown, i: number) => RenderFields | Promise<RenderFields> };
	return (async () => {
		const docs: RenderFields[] = [];
		for (let i = 0; i < data.length; i++) {
			let document: RenderFields;
			try { document = await template(data[i], i); }
			catch (e) {
				let detail = 'unknown host callback failure';
				try { detail = e instanceof Error && typeof e.message === 'string' ? e.message : String(e); } catch { /* hostile conversion */ }
				throw new YamPdfBindingError({ code: 'CANCELLED', operation: 'repeat', message: `host callback failed at item ${i}: ${detail.slice(0, 200)}` });
			}
			docs.push(snapshotRepeatDocument(document, i));
		}
		return pdfResult((await callWorkerAsync([renderBatchJob(docs)], opts, 1, '.'))[0], 'renderBatch');
	})();
}

/** Concatenate PDF files (explicit paths) in order. */
export function merge(inputs: string[], opts?: ClientOptions): Buffer {
	return pdfResult(callWorker([{ contractVersion: 0, operation: 'merge', inputs }], opts, 1, '.')[0], 'merge');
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

function pdfByteView(input: PdfBytes): Uint8Array | undefined {
	if (types.isArrayBuffer(input) && input.byteLength > 0) return new Uint8Array(input);
	if (types.isUint8Array(input) && types.isArrayBuffer(input.buffer) && input.byteLength > 0) return input;
	return undefined;
}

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
		const view = pdfByteView(input);
		if (!view) throw invalid(`${field} requires a non-empty Buffer, Uint8Array or ArrayBuffer`);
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
	return pdfResult(callWorker([{ contractVersion: 0, operation: 'merge', inputsBase64 }], opts)[0], 'merge');
}

/** Split a PDF by 1-based ranges; one Buffer per range. */
export function split(pdfPath: string, ranges: string[], opts?: ClientOptions): Buffer[] {
	return callSplit({ contractVersion: 0, operation: 'split', inputs: [pdfPath], ranges }, ranges.length, opts, '.');
}

/** One ordered, 1-based selection from a source in `arrangePages` inputs. */
export interface PageSelection {
	sourceIndex: number;
	from: number;
	to?: number;
	parity?: 'all' | 'odd' | 'even';
	reverse?: boolean;
	rotation?: 0 | 90 | 180 | 270;
}

export interface PageArrangementOptions extends ClientOptions {
	discardTaggedStructure?: boolean;
	selectionOrder?: 'sequential' | 'interleaved';
}

/** Select, reorder and rotate pages from local PDF files into one PDF. */
export function arrangePages(
	inputs: readonly string[],
	selections: readonly PageSelection[],
	opts: PageArrangementOptions = {},
): Buffer {
	const { discardTaggedStructure = false, selectionOrder, ...client } = opts;
	return pdfResult(callWorker([{
		contractVersion: jobSchema.properties.contractVersion.const,
		operation: 'arrangePages',
		inputs,
		selections,
		discardTaggedStructure,
		...(selectionOrder === undefined ? {} : { selectionOrder }),
	}], client, 1, '.')[0], 'arrangePages');
}

export interface CatalogInspection {
	metadata: Record<string, string>;
	formNames: string[];
	formNamesTruncated: boolean;
	pageLabels: string[];
	bookmarks: { title: string; page: number | null }[];
	attachments: string[];
}
export interface InspectResult { pages: number; boxesMm: { w: number; h: number }[]; encrypted: boolean; catalog?: CatalogInspection }
function inspectionRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function inspectionStrings(value: unknown): boolean {
	return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function validCatalog(value: unknown, pages: number): boolean {
	if (!inspectionRecord(value)) return false;
	const { metadata, formNames, formNamesTruncated, pageLabels, bookmarks, attachments } = value;
	return inspectionRecord(metadata) && Object.values(metadata).every((item) => typeof item === 'string')
		&& inspectionStrings(formNames) && typeof formNamesTruncated === 'boolean'
		&& inspectionStrings(pageLabels) && inspectionStrings(attachments)
		&& Array.isArray(bookmarks) && bookmarks.every((bookmark) => inspectionRecord(bookmark)
			&& typeof bookmark.title === 'string'
			&& (bookmark.page === null || (typeof bookmark.page === 'number' && Number.isSafeInteger(bookmark.page)
				&& bookmark.page >= 1 && bookmark.page <= pages)));
}

function validInspectResult(value: unknown): value is InspectResult {
	if (!inspectionRecord(value)) return false;
	const { pages, boxesMm, encrypted, catalog } = value;
	const dimension = (item: unknown) => typeof item === 'number' && Number.isFinite(item) && item >= 0;
	return typeof pages === 'number' && Number.isSafeInteger(pages) && pages >= 0 && typeof encrypted === 'boolean'
		&& Array.isArray(boxesMm) && boxesMm.length === pages
		&& boxesMm.every((box) => inspectionRecord(box) && dimension(box.w) && dimension(box.h))
		&& (!Object.hasOwn(value, 'catalog') || validCatalog(catalog, pages));
}

export interface InspectOptions extends ClientOptions { includeCatalog?: boolean }
/** Inspect page count, mm dimensions and encryption. */
export function inspect(pdfPath: string, opts?: InspectOptions): InspectResult {
	const { includeCatalog = false, ...client } = opts ?? {};
	if (typeof includeCatalog !== 'boolean') throw new YamPdfBindingError({ code: 'INVALID_INPUT', operation: 'inspect', message: 'includeCatalog must be a boolean' });
	const result = callWorker([{ contractVersion: 0, operation: 'inspect', inputs: [pdfPath], ...(includeCatalog ? { includeCatalog: true } : {}) }], client, 1, '.')[0];
	if (!validInspectResult(result)) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'inspect', message: 'worker returned an invalid inspection result' });
	if (includeCatalog && !Object.hasOwn(result, 'catalog')) throw new YamPdfBindingError({ code: 'UNSUPPORTED_CAPABILITY', operation: 'inspect', message: 'the selected YamPdf worker does not return a catalog inventory; update the worker or use ordinary inspection' });
	return result;
}

export interface VerifiedSignature {
	signedRevisionBytes: number;
	coversCurrentRevision: boolean;
	cryptographicallyValid: boolean;
	trustedChain: boolean | null;
	signerCertificateFingerprintsSha256: string[];
}
export interface VerifySignaturesResult { signatures: VerifiedSignature[] }
export type SignatureVerificationOptions = ClientOptions & { trustedRootsPem?: readonly string[] };

export type SignatureKind = 'certification' | 'approval';
export interface SignatureSigningOptions extends ClientOptions {
	signatureKind?: SignatureKind;
	certifierAlias?: string;
	outputPath?: string;
	overwrite?: boolean;
}

function signingFields(signerAlias: string, opts: SignatureSigningOptions | undefined) {
	const invalid = (message: string) => new YamPdfBindingError({ code: 'INVALID_INPUT', operation: 'signPdf', message });
	const { signatureKind = 'certification', certifierAlias, outputPath, overwrite = false, ...client } = opts ?? {};
	if (signatureKind !== 'certification' && signatureKind !== 'approval') throw invalid('signatureKind must be certification or approval');
	if (outputPath !== undefined && (typeof outputPath !== 'string' || outputPath.length === 0)) throw invalid('outputPath must be a non-empty path');
	if (typeof overwrite !== 'boolean') throw invalid('overwrite must be boolean');
	if (outputPath === undefined && overwrite) throw invalid('overwrite requires outputPath');
	return { signatureKind, signerAlias, ...(certifierAlias !== undefined ? { certifierAlias } : {}), ...(outputPath !== undefined ? { outputPath } : {}), ...(outputPath !== undefined ? { overwrite } : {}), client };
}

/** Sign a local PDF with an alias installed by the trusted worker bootstrap. */
export function signPdf(pdfPath: string, signerAlias: string, opts?: SignatureSigningOptions): Buffer {
	const { signatureKind, certifierAlias, outputPath, overwrite, client } = signingFields(signerAlias, opts);
	const maxPath = jobSchema['x-yampdf-signing-limits'].pathBytes;
	if (typeof pdfPath !== 'string' || pdfPath.length === 0 || Buffer.byteLength(pdfPath, 'utf8') > maxPath) {
		throw new YamPdfBindingError({ code: 'INVALID_INPUT', operation: 'signPdf', message: `inputs[0] must be a non-empty path no longer than ${maxPath} bytes` });
	}
	return pdfResult(callWorker([{
		contractVersion: 0, operation: 'signPdf', inputs: [pdfPath], signatureKind, signerAlias,
		...(certifierAlias !== undefined ? { certifierAlias } : {}), ...(outputPath !== undefined ? { outputPath, overwrite } : {}),
	}], client, 1, '.')[0], 'signPdf');
}

/** Sign in-memory PDF bytes; optional publication remains an atomic core save. */
export function signPdfBytes(pdf: PdfBytes, signerAlias: string, opts?: SignatureSigningOptions): Buffer {
	const { signatureKind, certifierAlias, outputPath, overwrite, client } = signingFields(signerAlias, opts);
	const invalid = (message: string) => new YamPdfBindingError({ code: 'INVALID_INPUT', operation: 'signPdf', message });
	const view = pdfByteView(pdf);
	if (!view) throw invalid('bytesBase64 requires non-empty Buffer, Uint8Array or ArrayBuffer');
	const maxBytes = jobSchema['x-yampdf-inline-pdf-limits'].decodedPdfBytes;
	if (view.byteLength > maxBytes) throw invalid(`PDF exceeds decodedPdfBytes (${maxBytes})`);
	return pdfResult(callWorker([{
		contractVersion: 0, operation: 'signPdf', bytesBase64: Buffer.from(view.buffer, view.byteOffset, view.byteLength).toString('base64'),
		signatureKind, signerAlias, ...(certifierAlias !== undefined ? { certifierAlias } : {}),
		...(outputPath !== undefined ? { outputPath, overwrite } : {}),
	}], client, 1, '.')[0], 'signPdf');
}

function signatureRoots(roots: readonly string[] | undefined): string[] {
	const limits = jobSchema['x-yampdf-signature-verification-limits'];
	if (roots === undefined) return [];
	const invalid = (message: string) => new YamPdfBindingError({ code: 'INVALID_INPUT', operation: 'verifySignatures', message });
	if (!Array.isArray(roots) || roots.length > limits.trustAnchors) throw invalid(`trustedRootsPem exceeds the ${limits.trustAnchors}-anchor limit`);
	let total = 0;
	return roots.map((pem, i) => {
		if (typeof pem !== 'string' || pem.length === 0) throw invalid(`trustedRootsPem[${i}] must be a non-empty PEM string`);
		const bytes = Buffer.byteLength(pem, 'utf8');
		if (bytes > limits.trustAnchorPemBytes) throw invalid(`trustedRootsPem[${i}] exceeds the ${limits.trustAnchorPemBytes}-byte limit`);
		total += bytes;
		if (total > limits.aggregateTrustAnchorPemBytes) throw invalid(`trustedRootsPem exceeds the ${limits.aggregateTrustAnchorPemBytes}-byte aggregate limit`);
		return pem;
	});
}

/** Verify PDF signatures using only explicitly supplied public trust anchors. */
export function verifySignatures(pdfPath: string, opts?: SignatureVerificationOptions): VerifySignaturesResult {
	const { trustedRootsPem, ...client } = opts ?? {};
	const maxPath = jobSchema['x-yampdf-signature-verification-limits'].pathBytes;
	if (typeof pdfPath !== 'string' || !pdfPath || Buffer.byteLength(pdfPath, 'utf8') > maxPath) {
		throw new YamPdfBindingError({ code: 'INVALID_INPUT', operation: 'verifySignatures', message: `inputs[0] must be a non-empty path no longer than ${maxPath} bytes` });
	}
	return callWorker([{ contractVersion: 0, operation: 'verifySignatures', inputs: [pdfPath], trustedRootsPem: signatureRoots(trustedRootsPem) }], client, 1, '.')[0] as VerifySignaturesResult;
}

/** Verify in-memory PDF bytes without staging them to disk. */
export function verifySignaturesBytes(pdf: PdfBytes, opts?: SignatureVerificationOptions): VerifySignaturesResult {
	const invalid = (message: string) => new YamPdfBindingError({ code: 'INVALID_INPUT', operation: 'verifySignatures', message });
	const view = pdfByteView(pdf);
	if (!view) throw invalid('bytesBase64 requires non-empty Buffer, Uint8Array or ArrayBuffer');
	const maxBytes = jobSchema['x-yampdf-inline-pdf-limits'].decodedPdfBytes;
	if (view.byteLength > maxBytes) throw invalid(`PDF exceeds the ${maxBytes}-byte signature verification limit`);
	const { trustedRootsPem, ...client } = opts ?? {};
	const roots = signatureRoots(trustedRootsPem);
	return callWorker([{
		contractVersion: 0,
		operation: 'verifySignatures',
		bytesBase64: Buffer.from(view.buffer, view.byteOffset, view.byteLength).toString('base64'),
		trustedRootsPem: roots,
	}], client)[0] as VerifySignaturesResult;
}

/** Impose PDF pages onto physical sheets; no implicit scaling, OVERFLOW explicit. */
export function compose(inputs: string[], sheet: string | [string, string], opts?: ClientOptions & { margin?: string; gap?: string }): Buffer {
	const { margin, gap, ...client } = opts ?? {};
	return pdfResult(callWorker([{ contractVersion: 0, operation: 'compose', inputs, sheet, ...(margin !== undefined ? { margin } : {}), ...(gap !== undefined ? { gap } : {}) }], client, 1, '.')[0], 'compose');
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
export { renderNative, nativeVersion } from './native.client.ts';
export type { NativeOptions } from './native.client.ts';
