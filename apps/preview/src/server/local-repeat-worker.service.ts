import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { lstat, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { callWorkerAsync } from '../../../../product/yampdf/bindings/ts/src/client.service.ts';

export interface LargeRepeatGeometry {
	readonly copyCount: number;
	readonly sourcePageCount: number;
	readonly totalPageCount: number;
	readonly order: 'sequential';
}

export interface LocalRepeatPublication {
	readonly directory: string;
	readonly path: string;
	readonly byteLength: number;
	readonly pdfSha256: string;
	readonly geometry: LargeRepeatGeometry;
	readonly body: (start: number, end: number) => BodyInit;
	readonly release: () => Promise<void>;
}

type Receipt = { path?: unknown; copies?: unknown; pages?: unknown; byteLength?: unknown };

function invalid(message: string): Error {
	return new Error(`[INVALID_INPUT] repeat: ${message}`);
}

function isSafeInteger(value: unknown): value is number {
	return typeof value === 'number' && Number.isSafeInteger(value);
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
		let removed: Promise<void> | undefined;
		let releaseResolve: (() => void) | undefined;
		const releaseDone = new Promise<void>((resolve) => { releaseResolve = resolve; });
		const dispose = () => removed ??= rm(directory, { recursive: true, force: true });
		const disposeWhenIdle = () => {
			if (active !== 0) return;
			void dispose().finally(() => releaseResolve?.());
		};
		const body = (start: number, end: number): BodyInit => {
			if (retired) throw new Error('publication file has been retired');
			active += 1;
			const stream = createReadStream(path, { start, end: end - 1 });
			const web = Readable.toWeb(stream) as unknown as ReadableStream<Uint8Array>;
			const reader = web.getReader();
			let finished = false;
			const finish = () => { if (finished) return; finished = true; active -= 1; if (retired) disposeWhenIdle(); };
			return new ReadableStream<Uint8Array>({
				async pull(controller) {
					try {
						const next = await reader.read();
						if (next.done) { finish(); controller.close(); return; }
						controller.enqueue(next.value);
					} catch (error) { finish(); controller.error(error); }
				},
				async cancel(reason) { try { await reader.cancel(reason); } finally { finish(); } },
			});
		};
		return {
			directory, path, byteLength: file.size, pdfSha256: hash.digest('hex'),
			geometry: { copyCount: copies, sourcePageCount: receipt.pages / copies, totalPageCount: receipt.pages, order: 'sequential' },
			body,
			release: async () => { retired = true; disposeWhenIdle(); await releaseDone; },
		};
	} catch (error) {
		await rm(directory, { recursive: true, force: true });
		throw error;
	}
}
