import { FILE_MERGE_MAX_FRAMED_BYTES, FILE_MERGE_REQUEST_BYTES, fileMergeFramedBytes, validateFileMergeSizes } from '../domain/file-merge-upload.model.ts';
import jobSchema from '../../../../product/yampdf/core/contract/job.schema.json';

const limits = jobSchema['x-yampdf-inline-pdf-limits'];
const MAX_INPUTS = jobSchema.properties.inputsBase64.maxItems;
const MAX_PDF_BYTES = limits.decodedPdfBytes;
const MAX_TOTAL_BYTES = limits.aggregateDecodedBytes;
const MAX_TOTAL_PAGES = limits.pages;
export const PDF_MERGE_LIMITS = Object.freeze({
	maxInputs: MAX_INPUTS,
	maxPdfBytes: MAX_PDF_BYTES,
	maxTotalBytes: MAX_TOTAL_BYTES,
	maxPages: MAX_TOTAL_PAGES,
});

export type PdfMergeErrorCode = 'INVALID_INPUT' | 'PDF_INVALID';

export class PdfMergeInputError extends Error {
	readonly operation = 'merge';

	constructor(readonly code: PdfMergeErrorCode, message: string) {
		super(`[${code}] merge: ${message}`);
		this.name = 'PdfMergeInputError';
	}
}

/** An owned immutable byte source; copies are made only when a consumer asks. */
class PdfMergeBytes {
	readonly byteLength: number;
	readonly #owned: Uint8Array;

	private constructor(raw: ArrayBuffer) {
		this.#owned = new Uint8Array(raw).slice();
		this.byteLength = this.#owned.byteLength;
		Object.freeze(this);
	}

	static fromArrayBuffer(raw: ArrayBuffer): PdfMergeBytes {
		return new PdfMergeBytes(raw);
	}

	copy(): Uint8Array {
		return this.#owned.slice();
	}
}

export interface PdfMergeEntry {
	readonly id: string;
	readonly name: string;
	readonly byteLength: number;
	readonly pageCount: number;
	readonly bytes: PdfMergeBytes;
}

export interface PdfMergeSnapshot {
	readonly mode: 'inline';
	readonly entries: readonly PdfMergeEntry[];
	readonly inputByteLength: number;
	readonly retainedByteLength: number;
	readonly totalPages: number;
}

export type PdfMergeSortDirection = 'ascending' | 'descending';

export interface PdfMergeOutputPageRange {
	readonly entry: PdfMergeEntry;
	readonly firstPage: number;
	readonly lastPage: number;
}

export type PdfPageCounter = (bytes: Uint8Array) => number | Promise<number>;

function invalid(message: string): PdfMergeInputError {
	return new PdfMergeInputError('INVALID_INPUT', message);
}

function inputBytes(entries: readonly { byteLength: number }[]): number {
	return entries.reduce((total, entry) => total + entry.byteLength, 0);
}

function uniqueBytes(entries: readonly PdfMergeEntry[]): number {
	const sources = new Set(entries.map((entry) => entry.bytes));
	return [...sources].reduce((total, source) => total + source.byteLength, 0);
}

function totalPages(entries: readonly PdfMergeEntry[]): number {
	return entries.reduce((total, entry) => total + entry.pageCount, 0);
}

/** Plan the one-based output page range for each input in its current order. */
export function planOutputPageRanges(entries: readonly PdfMergeEntry[]): readonly PdfMergeOutputPageRange[] {
	let nextPage = 1;
	return Object.freeze(entries.map((entry) => {
		const firstPage = nextPage;
		const lastPage = firstPage + entry.pageCount - 1;
		nextPage = lastPage + 1;
		return Object.freeze({ entry, firstPage, lastPage });
	}));
}

function snapshot(entries: readonly PdfMergeEntry[]): PdfMergeSnapshot {
	return Object.freeze({
		mode: 'inline',
		entries: Object.freeze([...entries]),
		inputByteLength: inputBytes(entries),
		retainedByteLength: uniqueBytes(entries),
		totalPages: totalPages(entries),
	});
}

function checkLimits(entries: readonly PdfMergeEntry[]): void {
	if (entries.length > MAX_INPUTS) throw invalid(`inputsBase64[${MAX_INPUTS}] exceeds the ${MAX_INPUTS}-input limit`);
	const inputSize = inputBytes(entries);
	if (inputSize > MAX_TOTAL_BYTES) throw invalid(`inputsBase64 exceeds aggregateDecodedBytes (${MAX_TOTAL_BYTES})`);
	const pages = totalPages(entries);
	if (pages > MAX_TOTAL_PAGES) throw invalid(`inputsBase64 exceeds pages (${MAX_TOTAL_PAGES})`);
}

interface OrderedPdfEntry {
	readonly id: string;
	readonly name: string;
	readonly byteLength: number;
}

abstract class OrderedPdfQueue<Entry extends OrderedPdfEntry> {
	protected entries: Entry[] = [];
	protected nextId = 1;
	protected abstract checkLimits(entries: readonly Entry[]): void;

	duplicate(id: string): string {
		const source = this.entries.find((entry) => entry.id === id);
		if (!source) throw invalid(`unknown PDF entry: ${id}`);
		const duplicate = Object.freeze({ ...source, id: `pdf-${this.nextId}` });
		const next = [...this.entries, duplicate];
		this.checkLimits(next);
		this.entries = next;
		this.nextId++;
		return duplicate.id;
	}

	remove(id: string): boolean {
		const index = this.entries.findIndex((entry) => entry.id === id);
		if (index < 0) return false;
		this.entries = this.entries.filter((entry) => entry.id !== id);
		return true;
	}

	move(id: string, toIndex: number): void {
		const fromIndex = this.entries.findIndex((entry) => entry.id === id);
		if (fromIndex < 0) throw invalid(`unknown PDF entry: ${id}`);
		if (!Number.isInteger(toIndex) || toIndex < 0 || toIndex >= this.entries.length) {
			throw invalid(`destination index must be between 0 and ${this.entries.length - 1}`);
		}
		if (fromIndex === toIndex) return;
		const next = [...this.entries];
		const [entry] = next.splice(fromIndex, 1);
		next.splice(toIndex, 0, entry!);
		this.entries = next;
	}

	sortByName(direction: PdfMergeSortDirection, locale: string): void {
		const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
		const order = direction === 'ascending' ? 1 : -1;
		this.entries = [...this.entries].sort((left, right) => order * collator.compare(left.name, right.name));
	}

}

/** Ordered browser-side intake state. No file paths, workers, or network calls. */
export class PdfMergeModel extends OrderedPdfQueue<PdfMergeEntry> {
	protected checkLimits(entries: readonly PdfMergeEntry[]): void { checkLimits(entries); }

	read(): PdfMergeSnapshot {
		return snapshot(this.entries);
	}

	async addFiles(files: readonly File[], countPages: PdfPageCounter): Promise<readonly string[]> {
		if (!Array.isArray(files) || files.length === 0) throw invalid('at least one PDF file is required');
		if (this.entries.length + files.length > MAX_INPUTS) {
			throw invalid(`inputsBase64[${MAX_INPUTS}] exceeds the ${MAX_INPUTS}-input limit`);
		}
		let declaredTotal = inputBytes(this.entries);
		for (const [index, file] of files.entries()) {
			if (!(file instanceof File) || !Number.isSafeInteger(file.size) || file.size <= 0) {
				throw invalid(`inputsBase64[${this.entries.length + index}] requires a non-empty PDF file`);
			}
			if (file.size > MAX_PDF_BYTES) {
				throw invalid(`inputsBase64[${this.entries.length + index}] exceeds decodedPdfBytes (${MAX_PDF_BYTES})`);
			}
			declaredTotal += file.size;
			if (declaredTotal > MAX_TOTAL_BYTES) {
				throw invalid(`inputsBase64[${this.entries.length + index}] exceeds aggregateDecodedBytes (${MAX_TOTAL_BYTES})`);
			}
		}

		const inspected: Array<{ name: string; bytes: PdfMergeBytes; pageCount: number }> = [];
		for (const [index, file] of files.entries()) {
			const field = `inputsBase64[${this.entries.length + index}]`;
			let raw: ArrayBuffer;
			try {
				raw = await file.arrayBuffer();
			} catch (error) {
				throw invalid(`${field} could not be read: ${String(error)}`);
			}
			const byteLength = raw.byteLength;
			if (byteLength !== file.size || byteLength === 0 || byteLength > MAX_PDF_BYTES) {
				throw invalid(`${field} changed size or is outside the permitted byte range`);
			}
			const bytes = PdfMergeBytes.fromArrayBuffer(raw);
			let pages: number;
			try {
				pages = await countPages(bytes.copy());
			} catch (error) {
				throw new PdfMergeInputError('PDF_INVALID', `${field} could not be inspected: ${String(error)}`);
			}
			if (!Number.isSafeInteger(pages) || pages < 1) {
				throw new PdfMergeInputError('PDF_INVALID', `${field} has an invalid page count`);
			}
			inspected.push({
				name: file.name,
				bytes,
				pageCount: pages,
			});
		}

		const additions = inspected.map((item, index) => Object.freeze({
			id: `pdf-${this.nextId + index}`,
			name: item.name,
			byteLength: item.bytes.byteLength,
			pageCount: item.pageCount,
			bytes: item.bytes,
		}));
		const next = [...this.entries, ...additions];
		checkLimits(next);
		this.entries = next;
		this.nextId += additions.length;
		return Object.freeze(additions.map((entry) => entry.id));
	}

	copyInputs(): readonly Uint8Array[] {
		return Object.freeze(this.entries.map((entry) => entry.bytes.copy()));
	}
}

export interface LocalPdfMergeEntry extends OrderedPdfEntry {
	readonly file: File;
}

export interface LocalPdfMergeSnapshot {
	readonly mode: 'local';
	readonly entries: readonly LocalPdfMergeEntry[];
	readonly inputByteLength: number;
	readonly totalPages: null;
	readonly framedByteLength: number;
	readonly requiresLargeBatch: boolean;
	readonly largeBatchConsent: boolean;
}

export type MergeSelection = PdfMergeSnapshot | LocalPdfMergeSnapshot;

/** Native file intake retains browser-owned File references without inspecting bytes. */
export class LocalPdfMergeModel extends OrderedPdfQueue<LocalPdfMergeEntry> {
	private largeBatchConsent = false;

	setLargeBatchConsent(enabled: boolean): void { this.largeBatchConsent = enabled; }

	protected checkLimits(entries: readonly LocalPdfMergeEntry[]): void {
		try { validateFileMergeSizes(entries, (entry) => entry.byteLength, undefined, FILE_MERGE_MAX_FRAMED_BYTES); }
		catch (error) { throw invalid(String(error)); }
	}

	read(): LocalPdfMergeSnapshot {
		const inputByteLength = inputBytes(this.entries);
		const framedByteLength = fileMergeFramedBytes(this.entries.length, inputByteLength);
		return Object.freeze({
			mode: 'local', entries: Object.freeze([...this.entries]), inputByteLength, totalPages: null,
			framedByteLength, requiresLargeBatch: framedByteLength > FILE_MERGE_REQUEST_BYTES, largeBatchConsent: this.largeBatchConsent,
		});
	}

	addFiles(files: readonly File[]): readonly string[] {
		if (!files.length || files.some((file) => !(file instanceof File))) throw invalid('at least one PDF file is required');
		const additions = files.map((file, index) => Object.freeze({
			id: `pdf-${this.nextId + index}`, name: file.name, byteLength: file.size, file,
		}));
		const next = [...this.entries, ...additions];
		this.checkLimits(next);
		this.entries = next;
		this.nextId += additions.length;
		return Object.freeze(additions.map(({ id }) => id));
	}
}
