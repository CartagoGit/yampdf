import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, open, rm, statfs, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import schema from '../../../../product/yampdf/core/contract/job.schema.json';
import { callWorkerAsync, provisionPackagedWorker, YamPdfBindingError } from '../../../../product/yampdf/bindings/ts/src/client.service.ts';
import { FILE_MERGE_MAX_FILES, FILE_MERGE_MAX_FILE_BYTES, FILE_MERGE_REQUEST_BYTES } from '../domain/file-merge-upload.model.ts';
import { hashLocalFile, localPdfPublication, removeOwnedDirectory, reportOwnedPublicationCleanup, type LocalPdfPublication } from './local-pdf-publication.service.ts';

const limits = schema['x-yampdf-file-merge-limits'];
const nativeDeadline = schema.properties.deadlineMs.maximum;
const uploadTimeoutMs = 120_000;
// At most 2 MiB of owned small-file buffers and 32 exclusive writes in flight.
const smallFileBytes = 64 * 1024;
const stagingConcurrency = 32;

function invalid(message: string): YamPdfBindingError {
	return new YamPdfBindingError({ code: 'INVALID_INPUT', operation: 'merge', message });
}

/** Internal wall-clock observations. Upload and staging overlap by design. */
export interface LocalMergeMetrics {
	readonly uploadAndStagingMs: number;
	readonly workerProvisionMs: number;
	readonly workerIdentityHashMs: number;
	readonly workerCallMs: number;
	readonly inputCleanupMs: number;
	readonly outputHashMs: number;
}

export interface LocalFileMergePublication extends LocalPdfPublication {
	readonly metrics: LocalMergeMetrics;
	readonly pages: number;
	readonly inputCount: number;
	readonly inputBytes: number;
	readonly sourceSha256: string;
	readonly workerSha256: string;
}

async function stageBatch(request: Request, directory: string, signal: AbortSignal) {
	if (!request.body) throw invalid('Local PDF batch body is required');
	const reader = request.body.getReader();
	const deadline = AbortSignal.timeout(uploadTimeoutMs);
	const stagingFailure = new AbortController();
	const upload = AbortSignal.any([signal, deadline, stagingFailure.signal]);
	const writes: Promise<void>[] = [];
	const drainWrites = async () => {
		await Promise.all(writes);
		writes.length = 0;
	};
	const abort = () => { void reader.cancel(upload.reason).catch(() => undefined); };
	upload.addEventListener('abort', abort, { once: true });
	let chunk = new Uint8Array(0);
	let offset = 0;
	let received = 0;
	const nextChunk = async (): Promise<boolean> => {
		while (offset === chunk.length) {
			upload.throwIfAborted();
			const next = await reader.read();
			upload.throwIfAborted();
			if (next.done) return false;
			chunk = next.value;
			offset = 0;
			received += chunk.length;
			if (received > FILE_MERGE_REQUEST_BYTES) throw invalid('Local PDF batch exceeds the request limit');
		}
		return true;
	};
	const consume = async (length: number, write: (part: Uint8Array) => Promise<void>): Promise<void> => {
		let remaining = length;
		while (remaining > 0) {
			if (!await nextChunk()) throw invalid('Truncated local PDF batch');
			const count = Math.min(remaining, chunk.length - offset);
			await write(chunk.subarray(offset, offset + count));
			offset += count;
			remaining -= count;
		}
	};
	const read = async (length: number): Promise<Uint8Array> => {
		const bytes = new Uint8Array(length);
		let at = 0;
		await consume(length, async (part) => { bytes.set(part, at); at += part.length; });
		return bytes;
	};
	try {
		const countBytes = await read(4);
		const count = new DataView(countBytes.buffer).getUint32(0);
		if (count < 1 || count > FILE_MERGE_MAX_FILES) throw invalid('Invalid local PDF count');
		const manifest = await read(count * 4);
		const lengths = new DataView(manifest.buffer);
		let inputBytes = 0;
		for (let index = 0; index < count; index++) {
			const bytes = lengths.getUint32(index * 4);
			if (bytes < 1 || bytes > FILE_MERGE_MAX_FILE_BYTES) throw invalid('Invalid local PDF size');
			inputBytes += bytes;
			if (inputBytes > limits.totalInputFileBytes || inputBytes + manifest.byteLength + 4 > FILE_MERGE_REQUEST_BYTES) throw invalid('Local PDF batch exceeds the request limit');
		}
		const disk = await statfs(directory, { bigint: true });
		if (BigInt(inputBytes) > disk.bavail * disk.bsize) throw invalid('Insufficient disk space for local PDF staging');
		const sourceHash = createHash('sha256').update(countBytes).update(manifest);
		const filePaths: string[] = [];
		let pathBytes = 0;
		for (let index = 0; index < count; index++) {
			upload.throwIfAborted();
			const path = join(directory, `${index}.pdf`);
			const bytes = Buffer.byteLength(path);
			pathBytes += bytes;
			if (bytes > limits.inputPathBytes || pathBytes > limits.totalInputPathBytes) throw invalid('Local PDF batch exceeds native path limits');
			const length = lengths.getUint32(index * 4);
			if (length <= smallFileBytes) {
				const data = await read(length);
				upload.throwIfAborted();
				sourceHash.update(data);
				// A failed write cancels a pending read immediately, but the remaining
				// writes must settle before the caller can remove the directory.
				writes.push(writeFile(path, data, { flag: 'wx', mode: 0o600 }).catch((error: unknown) => {
					stagingFailure.abort(error);
				}));
				if (writes.length === stagingConcurrency) await drainWrites();
				upload.throwIfAborted();
				filePaths.push(path);
				continue;
			}
			await drainWrites();
			upload.throwIfAborted();
			const file = await open(path, 'wx', 0o600);
			try {
				await consume(length, async (part) => {
					sourceHash.update(part);
					let written = 0;
					while (written < part.byteLength) {
						const result = await file.write(part, written, part.byteLength - written);
						if (result.bytesWritten === 0) throw new Error('Unable to stage local PDF');
						written += result.bytesWritten;
					}
				});
			} finally { await file.close(); }
			filePaths.push(path);
		}
		await drainWrites();
		upload.throwIfAborted();
		if (await nextChunk()) throw invalid('Unexpected trailing local PDF batch bytes');
		return { filePaths, inputCount: count, inputBytes, sourceSha256: sourceHash.digest('hex') };
	} catch (error) {
		if (stagingFailure.signal.aborted && error === stagingFailure.signal.reason) throw error;
		if (deadline.aborted && !signal.aborted) throw new YamPdfBindingError({ code: 'RENDER_TIMEOUT', operation: 'merge', message: 'request upload exceeded its deadline' });
		throw error;
	} finally {
		upload.removeEventListener('abort', abort);
		await drainWrites();
		await reader.cancel().catch(() => undefined);
		reader.releaseLock();
	}
}

export async function mergeLocalFiles(request: Request, signal: AbortSignal, scratchRoot: string, afterUpload: () => void): Promise<LocalFileMergePublication> {
	await mkdir(scratchRoot, { recursive: true });
	const directory = await mkdtemp(join(resolve(scratchRoot), 'yampdf-preview-merge-'));
	try {
		const inputDirectory = join(directory, 'inputs');
		await mkdir(inputDirectory, { mode: 0o700 });
		const uploadStarted = performance.now();
		const { filePaths, inputCount, inputBytes, sourceSha256 } = await stageBatch(request, inputDirectory, signal);
		const uploadAndStagingMs = performance.now() - uploadStarted;
		afterUpload();
		const path = join(directory, 'publication.pdf');
		const timeoutMs = nativeDeadline + limits.transportGraceMs;
		const provisionStarted = performance.now();
		const worker = await provisionPackagedWorker(timeoutMs, signal);
		const workerProvisionMs = performance.now() - provisionStarted;
		const identityStarted = performance.now();
		const workerSha256 = await hashLocalFile(worker.cmd, signal);
		const workerIdentityHashMs = performance.now() - identityStarted;
		const workerStarted = performance.now();
		const frames = await callWorkerAsync([{
			contractVersion: 0, operation: 'mergeFiles', filePaths, outputPath: path, overwrite: false,
			deadlineMs: nativeDeadline, includeFileMergeReceipt: true,
		}], { signal, timeoutMs, linuxOwnedProcessGroup: true }, 1, '.');
		const workerCallMs = performance.now() - workerStarted;
		const raw = frames[0];
		if (!raw || typeof raw !== 'object' || Buffer.isBuffer(raw) || Array.isArray(raw)) throw invalid('Worker returned an invalid file merge receipt');
		const receipt = raw as { path?: unknown; pages?: unknown; byteLength?: unknown };
		if (typeof receipt.pages !== 'number' || !Number.isSafeInteger(receipt.pages) || receipt.pages < 1 || receipt.pages > limits.pages) throw invalid('Worker returned an invalid page count');
		const cleanupStarted = performance.now();
		await rm(inputDirectory, { recursive: true, force: true });
		const inputCleanupMs = performance.now() - cleanupStarted;
		if (typeof receipt.byteLength !== 'number' || receipt.byteLength > limits.outputBytes) throw invalid('Worker returned an invalid output byte length');
		const hashStarted = performance.now();
		const publication = await localPdfPublication(directory, path, receipt, signal, invalid);
		const outputHashMs = performance.now() - hashStarted;
		const metrics = { uploadAndStagingMs, workerProvisionMs, workerIdentityHashMs, workerCallMs, inputCleanupMs, outputHashMs };
		return { ...publication, pages: receipt.pages, inputCount, inputBytes, sourceSha256, workerSha256, metrics };
	} catch (error) {
		await removeOwnedDirectory(directory).catch(reportOwnedPublicationCleanup);
		throw error;
	}
}
