import schema from '../../../../product/yampdf/core/contract/job.schema.json';

export const FILE_MERGE_CONTENT_TYPE = 'application/vnd.yampdf.file-merge';
export const FILE_MERGE_MAX_FILES = schema.properties.filePaths.maxItems;
export const FILE_MERGE_MAX_FILE_BYTES = schema['x-yampdf-file-merge-limits'].inputFileBytes;
export const FILE_MERGE_REQUEST_BYTES = schema['x-yampdf-inline-pdf-limits'].requestBytes;

/** Validate the same framed length for queue snapshots and actual upload manifests. */
export function validateFileMergeSizes<T>(files: readonly T[], sizeOf: (file: T) => number, manifest?: DataView): number {
	if (files.length < 1 || files.length > FILE_MERGE_MAX_FILES) throw new Error('Invalid local PDF count');
	let total = (1 + files.length) * 4;
	for (let index = 0; index < files.length; index++) {
		const size = sizeOf(files[index]!);
		if (!Number.isSafeInteger(size) || size < 1 || size > FILE_MERGE_MAX_FILE_BYTES) throw new Error('Invalid local PDF size');
		total += size;
		if (total > FILE_MERGE_REQUEST_BYTES) throw new Error('Local PDF batch exceeds the request limit');
		manifest?.setUint32((index + 1) * 4, size);
	}
	return total;
}

/** Big-endian count, then one big-endian byte length per file, followed by ordered file bytes. */
export function fileMergeManifest(files: readonly Pick<Blob, 'size'>[]): Uint8Array<ArrayBuffer> {
	if (files.length < 1 || files.length > FILE_MERGE_MAX_FILES) throw new Error('Invalid local PDF count');
	const manifest = new Uint8Array((1 + files.length) * 4);
	const view = new DataView(manifest.buffer);
	view.setUint32(0, files.length);
	validateFileMergeSizes(files, (file) => file.size, view);
	return manifest;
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
