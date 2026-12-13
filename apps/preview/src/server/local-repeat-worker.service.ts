import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { lstat, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { callWorkerAsync } from '../../../../product/yampdf/bindings/ts/src/client.service.ts';
import jobSchema from '../../../../product/yampdf/core/contract/job.schema.json';
import type { RepeatedPageGeometry, SourcePageBoxRun } from '../domain/document-publication.model.ts';

export type LargeRepeatGeometry = RepeatedPageGeometry;

export interface LocalRepeatPublication {
	readonly directory: string;
	readonly path: string;
	readonly byteLength: number;
	readonly pdfSha256: string;
	readonly geometry: LargeRepeatGeometry;
	readonly body: (start: number, end: number) => BodyInit;
	readonly release: () => Promise<void>;
}

type Receipt = {
	path?: unknown;
	copies?: unknown;
	pages?: unknown;
	byteLength?: unknown;
	sourceBoxesMm?: unknown;
	sourceBoxesComplete?: unknown;
};

const MAX_SOURCE_BOX_RUNS = jobSchema['x-yampdf-file-repeat-limits'].sourceBoxRuns;

async function removeOwnedDirectory(directory: string): Promise<void> {
	const options = { recursive: true, force: true, maxRetries: 2, retryDelay: 50 };
	try {
		await rm(directory, options);
	} catch (error) {
		// Node's recursive removal retries EPERM but omits EACCES.
		if ((error as NodeJS.ErrnoException).code !== 'EACCES') throw error;
		await Bun.sleep(100);
		await rm(directory, options);
	}
}

export function reportOwnedRepeatCleanup(error: unknown): void {
	console.warn('[preview repeat] Unable to remove an owned PDF publication', error);
}

function invalid(message: string): Error {
	return new Error(`[INVALID_INPUT] repeat: ${message}`);
}

function isSafeInteger(value: unknown): value is number {
	return typeof value === 'number' && Number.isSafeInteger(value);
}

export function sourceBoxMetadata(
	value: unknown,
	completeValue: unknown,
	sourcePageCount: number,
): Pick<LargeRepeatGeometry, 'sourceBoxesMm' | 'sourceBoxesComplete'> {
	if (!Array.isArray(value) || value.length > MAX_SOURCE_BOX_RUNS) return { sourceBoxesComplete: false };
	if (completeValue !== undefined && typeof completeValue !== 'boolean') return { sourceBoxesComplete: false };
	const runs: SourcePageBoxRun[] = [];
	let pages = 0;
	for (const item of value) {
		if (!item || typeof item !== 'object' || Array.isArray(item)) return { sourceBoxesComplete: false };
		const run = item as Record<string, unknown>;
		if (typeof run.width !== 'number' || !Number.isFinite(run.width) || run.width <= 0
			|| typeof run.height !== 'number' || !Number.isFinite(run.height) || run.height <= 0
			|| !isSafeInteger(run.pages) || run.pages < 1
			|| run.pages > sourcePageCount - pages) return { sourceBoxesComplete: false };
		pages += run.pages;
		runs.push(Object.freeze({ w: run.width, h: run.height, pages: run.pages }));
	}
	const complete = completeValue === true && pages === sourcePageCount;
	if (completeValue === true && !complete) return { sourceBoxesComplete: false };
	return {
		sourceBoxesMm: Object.freeze(runs),
		sourceBoxesComplete: complete,
	};
}

/** Execute an explicit large repeat into a private, worker-owned file. */
export async function renderLocalRepeatToFile(
	job: Record<string, unknown>,
	signal: AbortSignal,
	options: { readonly scratchRoot?: string; readonly timeoutMs?: number } = {},
): Promise<LocalRepeatPublication> {
	const repeat = job.repeat;
	if (!repeat || typeof repeat !== 'object' || Array.isArray(repeat)) throw invalid('repeat is required');
	const copies = (repeat as Record<string, unknown>).count;
	if ((repeat as Record<string, unknown>).allowLargeOutput !== true || !isSafeInteger(copies) || copies < 1) {
		throw invalid('large output requires a positive repeat count and explicit opt-in');
	}
	if (Object.hasOwn(job, 'outputPath')) throw invalid('caller-supplied outputPath is not allowed');
	const root = resolve(options.scratchRoot ?? tmpdir());
	await mkdir(root, { recursive: true });
	const directory = await mkdtemp(join(root, 'yampdf-preview-repeat-'));
	const path = join(directory, 'publication.pdf');
	try {
		const request = { ...job, contractVersion: 0, operation: 'repeat', outputPath: path, overwrite: false };
		const frames = await callWorkerAsync([request], { signal, timeoutMs: options.timeoutMs, linuxOwnedProcessGroup: true }, 1, '.');
		if (frames.length !== 1 || !frames[0] || Buffer.isBuffer(frames[0]) || typeof frames[0] !== 'object') throw invalid('worker returned an invalid receipt');
		const receipt = frames[0] as Receipt;
		if (typeof receipt.path !== 'string' || resolve(receipt.path) !== resolve(path)) throw invalid('worker returned an unexpected output path');
		if (receipt.copies !== copies || !isSafeInteger(receipt.pages) || receipt.pages < copies || receipt.pages % copies !== 0) throw invalid('worker returned invalid repeat geometry');
		const sourcePageCount = receipt.pages / copies;
		const sourceBoxes = sourceBoxMetadata(receipt.sourceBoxesMm, receipt.sourceBoxesComplete, sourcePageCount);
		if (!isSafeInteger(receipt.byteLength) || receipt.byteLength < 1) throw invalid('worker returned invalid byte length');
		const file = await lstat(path);
		if (!file.isFile() || relative(directory, resolve(path)).startsWith('..')) throw invalid('worker output is not a private regular file');
		if (file.size !== receipt.byteLength) throw invalid('worker byte length does not match output');
		const hash = createHash('sha256');
		await new Promise<void>((resolvePromise, reject) => {
			const stream = createReadStream(path);
			stream.on('data', (chunk) => hash.update(chunk));
			stream.once('error', reject);
			stream.once('end', resolvePromise);
			signal.addEventListener('abort', () => stream.destroy(signal.reason as Error), { once: true });
		});
		let active = 0;
		let retired = false;
		let removal: Promise<void> | undefined;
		let idle = Promise.resolve();
		let resolveIdle: (() => void) | undefined;
		const release = (): Promise<void> => {
			retired = true;
			removal ??= idle.then(() => removeOwnedDirectory(directory)).catch((error: unknown) => {
				removal = undefined;
				throw error;
			});
			return removal;
		};
		const body = (start: number, end: number): BodyInit => {
			if (retired) throw new Error('publication file has been retired');
			const stream = createReadStream(path, { start, end: end - 1 });
			if (active === 0) idle = new Promise<void>((resolve) => { resolveIdle = resolve; });
			active += 1;
			const closed = new Promise<void>((resolve) => stream.once('close', resolve));
			let finished = false;
			const finish = async () => {
				if (finished) return;
				finished = true;
				await closed;
				active -= 1;
				if (active !== 0) return;
				resolveIdle?.();
				resolveIdle = undefined;
			};
			const web = Readable.toWeb(stream) as unknown as ReadableStream<Uint8Array>;
			const reader = web.getReader();
			return new ReadableStream<Uint8Array>({
				async pull(controller) {
					try {
						const next = await reader.read();
						if (next.done) { await finish(); controller.close(); return; }
						controller.enqueue(next.value);
					} catch (error) { await finish(); controller.error(error); }
				},
				async cancel(reason) { try { await reader.cancel(reason); } finally { await finish(); } },
			});
		};
		return {
			directory, path, byteLength: file.size, pdfSha256: hash.digest('hex'),
			geometry: Object.freeze({ copyCount: copies, sourcePageCount, totalPageCount: receipt.pages, order: 'sequential', ...sourceBoxes }),
			body,
			release,
		};
	} catch (error) {
		await removeOwnedDirectory(directory).catch(reportOwnedRepeatCleanup);
		throw error;
	}
}
