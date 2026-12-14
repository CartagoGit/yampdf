import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inspect, render, save, type PdfBytes } from '../../../product/yampdf/bindings/ts/src/index.ts';

export type YamPdfScriptJob = Parameters<typeof render>[0];

/** The only SDK capability supplied to a trusted local script. */
export interface YamPdfScriptApi {
	render: (job: YamPdfScriptJob) => Buffer;
}

/** A local script default-exports this function and returns the rendered PDF bytes. */
export type YamPdfScript = (api: YamPdfScriptApi) => PdfBytes | Promise<PdfBytes>;

export type HostDiagnosticCode =
	| 'SCRIPT_LOAD_FAILED'
	| 'SCRIPT_EXPORT_INVALID'
	| 'SCRIPT_EXECUTION_FAILED'
	| 'PDF_INVALID'
	| 'PDF_INSPECTION_FAILED'
	| 'OUTPUT_WRITE_FAILED';

export class YamPdfHostError extends Error {
	constructor(readonly code: HostDiagnosticCode, message: string) {
		super(message);
		this.name = 'YamPdfHostError';
	}
}

function pdfBuffer(value: unknown): Buffer {
	if (value instanceof Uint8Array) return Buffer.from(value);
	if (value instanceof ArrayBuffer) return Buffer.from(new Uint8Array(value));
	throw new YamPdfHostError('PDF_INVALID', 'script must return PDF bytes');
}

/**
 * Run one explicitly trusted local script. Its default export receives only
 * the public binding's render function and returns PDF bytes. Scripts execute
 * as the current user; this runner does not sandbox JavaScript.
 *
 * The candidate is saved and inspected in a private temporary directory. The
 * requested destination is written only after script execution and inspection
 * succeed. The public core save operation refuses to replace an existing file.
 */
export async function runYamPdfScript(scriptPath: string, outputPath: string): Promise<{ path: string; pages: number }> {
	const scriptUrl = pathToFileURL(resolve(scriptPath));
	let loaded: { default?: unknown };
	try {
		loaded = await import(scriptUrl.href) as { default?: unknown };
	} catch {
		throw new YamPdfHostError('SCRIPT_LOAD_FAILED', 'could not load local script');
	}
	if (typeof loaded.default !== 'function') {
		throw new YamPdfHostError('SCRIPT_EXPORT_INVALID', 'script must default-export a function');
	}

	let bytes: Buffer;
	try {
		const script = loaded.default as YamPdfScript;
		bytes = pdfBuffer(await script(Object.freeze({ render })));
	} catch (error) {
		if (error instanceof YamPdfHostError) throw error;
		throw new YamPdfHostError('SCRIPT_EXECUTION_FAILED', 'local script failed');
	}
	if (bytes.length < 8 || bytes.subarray(0, 5).toString('ascii') !== '%PDF-') {
		throw new YamPdfHostError('PDF_INVALID', 'script did not return a PDF document');
	}

	const destination = resolve(outputPath);
	const temporaryDirectory = mkdtempSync(join(tmpdir(), 'yampdf-script-'));
	let pages: number;
	try {
		const candidatePath = join(temporaryDirectory, 'candidate.pdf');
		try {
			save(bytes, candidatePath);
			const inspected = inspect(candidatePath);
			if (!Number.isSafeInteger(inspected.pages) || inspected.pages < 1) throw new Error('invalid page count');
			pages = inspected.pages;
		} catch {
			throw new YamPdfHostError('PDF_INSPECTION_FAILED', 'core inspection rejected generated PDF');
		}
	} finally {
		try {
			rmSync(temporaryDirectory, { recursive: true, force: true });
		} catch {
			throw new YamPdfHostError('OUTPUT_WRITE_FAILED', 'could not clean temporary output');
		}
	}

	try {
		return { path: save(bytes, destination), pages };
	} catch {
		throw new YamPdfHostError('OUTPUT_WRITE_FAILED', 'could not write output PDF');
	}
}
