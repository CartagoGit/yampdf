import schema from '../../../../product/yampdf/core/contract/job.schema.json';

export const FILE_MERGE_CONTENT_TYPE = 'application/vnd.yampdf.file-merge';
export const FILE_MERGE_MAX_FILES = schema.properties.filePaths.maxItems;
export const FILE_MERGE_MAX_FILE_BYTES = schema['x-yampdf-file-merge-limits'].inputFileBytes;
export const FILE_MERGE_REQUEST_BYTES = schema['x-yampdf-inline-pdf-limits'].requestBytes;
export const FILE_MERGE_MAX_INPUT_BYTES = schema['x-yampdf-file-merge-limits'].totalInputFileBytes;
export const FILE_MERGE_MAX_MANIFEST_BYTES = (1 + FILE_MERGE_MAX_FILES) * 4;
export const FILE_MERGE_UPLOAD_TIMEOUT_MS = 120_000;
export const FILE_MERGE_UPLOAD_PATH = '/api/merge/upload';
export const FILE_MERGE_UPLOAD_COMMIT_PATH = '/api/merge/upload/commit';
export const FILE_MERGE_UPLOAD_ID_HEADER = 'x-yampdf-upload-id';
export const FILE_MERGE_UPLOAD_INDEX_HEADER = 'x-yampdf-upload-index';
export const FILE_MERGE_UPLOAD_COUNT_HEADER = 'x-yampdf-upload-count';

export interface FileMergeManifest {
	readonly bytes: Uint8Array;
	readonly lengths: readonly number[];
	readonly inputBytes: number;
}

/** Validate the same framed length for queue snapshots and actual upload manifests. */
export function validateFileMergeSizes<T>(files: readonly T[], sizeOf: (file: T) => number, manifest?: DataView, framedLimit = FILE_MERGE_REQUEST_BYTES): number {
	if (files.length < 1 || files.length > FILE_MERGE_MAX_FILES) throw new Error('Invalid local PDF count');
	const headerBytes = (1 + files.length) * 4;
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

/** Keep HTTP/1.1 Blob framing, yielding between bounded groups of file handles. */
export async function assembleFileMergeBlob(files: readonly File[], signal: AbortSignal): Promise<Blob> {
	signal.throwIfAborted();
	const parts: BlobPart[] = [fileMergeManifest(files)];
	for (let offset = 0; offset < files.length; offset += FILE_MERGE_BLOB_BATCH) {
		if (offset > 0) {
			await new Promise<void>((resolve) => setTimeout(resolve, 0));
			signal.throwIfAborted();
		}
		parts.push(new Blob(files.slice(offset, offset + FILE_MERGE_BLOB_BATCH)));
	}
	return new Blob(parts);
}
