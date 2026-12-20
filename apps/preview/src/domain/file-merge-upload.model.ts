import schema from '../../../../product/yampdf/core/contract/job.schema.json';

export const FILE_MERGE_CONTENT_TYPE = 'application/vnd.yampdf.file-merge';
export const FILE_MERGE_MAX_FILES = schema.properties.filePaths.maxItems;
export const FILE_MERGE_MAX_FILE_BYTES = schema['x-yampdf-file-merge-limits'].inputFileBytes;
export const FILE_MERGE_REQUEST_BYTES = schema['x-yampdf-inline-pdf-limits'].requestBytes;

/** Big-endian count, then one big-endian byte length per file, followed by ordered file bytes. */
export function fileMergeManifest(files: readonly Pick<Blob, 'size'>[]): Uint8Array<ArrayBuffer> {
	if (files.length < 1 || files.length > FILE_MERGE_MAX_FILES) throw new Error('Invalid local PDF count');
	const manifest = new Uint8Array((1 + files.length) * 4);
	const view = new DataView(manifest.buffer);
	view.setUint32(0, files.length);
	let total = manifest.byteLength;
	for (const [index, file] of files.entries()) {
		if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > FILE_MERGE_MAX_FILE_BYTES) throw new Error('Invalid local PDF size');
		total += file.size;
		if (total > FILE_MERGE_REQUEST_BYTES) throw new Error('Local PDF batch exceeds the request limit');
		view.setUint32((index + 1) * 4, file.size);
	}
	return manifest;
}
