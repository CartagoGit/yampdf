import schema from '../../../../product/yampdf/core/contract/job.schema.json';

export const FILE_MERGE_CONTENT_TYPE = 'application/vnd.yampdf.file-merge';
export const FILE_MERGE_MAX_FILES = schema.properties.filePaths.maxItems;
export const FILE_MERGE_MAX_FILE_BYTES = schema['x-yampdf-file-merge-limits'].inputFileBytes;
export const FILE_MERGE_REQUEST_BYTES = schema['x-yampdf-inline-pdf-limits'].requestBytes;
export const FILE_MERGE_MAX_INPUT_BYTES = schema['x-yampdf-file-merge-limits'].totalInputFileBytes;
export const FILE_MERGE_MAX_MANIFEST_BYTES = (1 + FILE_MERGE_MAX_FILES) * 4;
export const FILE_MERGE_MAX_FRAMED_BYTES = FILE_MERGE_MAX_INPUT_BYTES + FILE_MERGE_MAX_MANIFEST_BYTES;
export const FILE_MERGE_UPLOAD_TIMEOUT_MS = 120_000;
export const FILE_MERGE_UPLOAD_PATH = '/api/merge/upload';
export const FILE_MERGE_UPLOAD_COMMIT_PATH = '/api/merge/upload/commit';
export const FILE_MERGE_UPLOAD_ID_HEADER = 'x-yampdf-upload-id';
export const FILE_MERGE_UPLOAD_INDEX_HEADER = 'x-yampdf-upload-index';
export const FILE_MERGE_UPLOAD_COUNT_HEADER = 'x-yampdf-upload-count';

export interface FileMergeUploadProgress {
	readonly uploadId: string;
	readonly nextIndex: number;
	readonly inputCount: number;
	readonly inputBytes: number;
	readonly receivedBytes: number;
	readonly requestBytes: number;
}

export type FileMergeProgress = { readonly phase: 'uploading'; readonly upload: FileMergeUploadProgress }
	| { readonly phase: 'generating' | 'viewer' };

export function isFileMergeUploadId(value: unknown): value is string {
	return typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(value);
}

/** Reject any acknowledgement inconsistent with the exact ordered body just sent. */
export function verifyFileMergeUploadProgress(value: unknown, expected: Omit<FileMergeUploadProgress, 'uploadId' | 'requestBytes'> & Partial<Pick<FileMergeUploadProgress, 'uploadId' | 'requestBytes'>>): FileMergeUploadProgress {
	const progress = value as Partial<FileMergeUploadProgress> | null;
	if (!progress || !isFileMergeUploadId(progress.uploadId)
		|| (expected.uploadId !== undefined && progress.uploadId !== expected.uploadId)
		|| progress.nextIndex !== expected.nextIndex || progress.inputCount !== expected.inputCount
		|| progress.inputBytes !== expected.inputBytes || progress.receivedBytes !== expected.receivedBytes
		|| !Number.isSafeInteger(progress.requestBytes) || progress.requestBytes! < 1 || progress.requestBytes! > FILE_MERGE_REQUEST_BYTES
		|| (expected.requestBytes !== undefined && progress.requestBytes !== expected.requestBytes)) {
		throw new Error('Local PDF upload acknowledgement mismatch');
	}
	return progress as FileMergeUploadProgress;
}

export function fileMergeFramedBytes(count: number, inputBytes: number): number {
	return (1 + count) * 4 + inputBytes;
}

export interface FileMergeManifest {
	readonly bytes: Uint8Array;
	readonly lengths: readonly number[];
	readonly inputBytes: number;
}

/** Validate the same framed length for queue snapshots and actual upload manifests. */
export function validateFileMergeSizes<T>(files: readonly T[], sizeOf: (file: T) => number, manifest?: DataView, framedLimit = FILE_MERGE_REQUEST_BYTES): number {
	if (files.length < 1 || files.length > FILE_MERGE_MAX_FILES) throw new Error('Invalid local PDF count');
	const headerBytes = fileMergeFramedBytes(files.length, 0);
	let total = headerBytes;
	for (let index = 0; index < files.length; index++) {
		const size = sizeOf(files[index]!);
		if (!Number.isSafeInteger(size) || size < 1 || size > FILE_MERGE_MAX_FILE_BYTES) throw new Error('Invalid local PDF size');
		total += size;
		if (total - headerBytes > FILE_MERGE_MAX_INPUT_BYTES) throw new Error('Local PDF batch exceeds the native aggregate byte limit');
		if (total > framedLimit) throw new Error('Local PDF batch exceeds the request limit');
		manifest?.setUint32((index + 1) * 4, size);
	}
	return total;
}

/** Big-endian count, then one big-endian byte length per file, followed by ordered file bytes. */
export function fileMergeManifest(files: readonly Pick<Blob, 'size'>[], aggregate = false): Uint8Array<ArrayBuffer> {
	if (files.length < 1 || files.length > FILE_MERGE_MAX_FILES) throw new Error('Invalid local PDF count');
	const manifest = new Uint8Array((1 + files.length) * 4);
	const view = new DataView(manifest.buffer);
	view.setUint32(0, files.length);
	validateFileMergeSizes(files, (file) => file.size, view, aggregate ? FILE_MERGE_MAX_INPUT_BYTES + manifest.byteLength : FILE_MERGE_REQUEST_BYTES);
	return manifest;
}

/** Both transport lanes use exactly this ordered header and aggregate validation. */
export function parseFileMergeManifest(bytes: Uint8Array, aggregate = false): FileMergeManifest {
	if (bytes.byteLength < 4 || bytes.byteLength > FILE_MERGE_MAX_MANIFEST_BYTES) throw new Error('Invalid local PDF manifest size');
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const count = view.getUint32(0);
	if (count < 1 || count > FILE_MERGE_MAX_FILES || bytes.byteLength !== (count + 1) * 4) throw new Error('Invalid local PDF count or manifest length');
	const lengths = Array.from({ length: count }, (_, index) => view.getUint32((index + 1) * 4));
	const framed = validateFileMergeSizes(lengths, (length) => length, undefined,
		aggregate ? FILE_MERGE_MAX_INPUT_BYTES + bytes.byteLength : FILE_MERGE_REQUEST_BYTES);
	return { bytes, lengths, inputBytes: framed - bytes.byteLength };
}

const FILE_MERGE_BLOB_BATCH = 2048;

/** Bound the next whole-file group by both handle count and advertised request bytes. */
export function nextFileMergeUploadGroup(files: readonly Pick<Blob, 'size'>[], start: number, requestBytes: number): { end: number; bytes: number } {
	let end = start;
	let bytes = 0;
	while (end < files.length && end - start < FILE_MERGE_BLOB_BATCH && bytes + files[end]!.size <= requestBytes) {
		bytes += files[end]!.size;
		end++;
	}
	if (end === start) throw new Error('Local PDF file exceeds the upload request limit');
	return { end, bytes };
}

/** Keep HTTP/1.1 Blob framing, yielding between bounded groups of file handles. */
export async function assembleFileMergeBlob(files: readonly File[], signal: AbortSignal, includeManifest = true): Promise<Blob> {
	signal.throwIfAborted();
	const parts: BlobPart[] = includeManifest ? [fileMergeManifest(files)] : [];
	for (let offset = 0; offset < files.length; offset += FILE_MERGE_BLOB_BATCH) {
		if (offset > 0) {
			await new Promise<void>((resolve) => setTimeout(resolve, 0));
			signal.throwIfAborted();
		}
		parts.push(new Blob(files.slice(offset, offset + FILE_MERGE_BLOB_BATCH)));
	}
	return new Blob(parts);
}
