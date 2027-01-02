import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, realpath, rm } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import { Readable } from 'node:stream';

export interface LocalPdfPublication {
	readonly directory: string;
	readonly path: string;
	readonly byteLength: number;
	readonly pdfSha256: string;
	readonly body: (start: number, end: number) => BodyInit;
	readonly release: () => Promise<void>;
}

export async function removeOwnedDirectory(directory: string): Promise<void> {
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

export function reportOwnedPublicationCleanup(error: unknown): void {
	console.warn('[preview] Unable to remove an owned PDF publication', error);
}

export async function hashLocalFile(path: string, signal: AbortSignal): Promise<string> {
	signal.throwIfAborted();
	const hash = createHash('sha256');
	const stream = createReadStream(path);
	const abort = () => stream.destroy(signal.reason as Error);
	signal.addEventListener('abort', abort, { once: true });
	try {
		for await (const chunk of stream) {
			signal.throwIfAborted();
			hash.update(chunk);
		}
		signal.throwIfAborted();
		return hash.digest('hex');
	} finally {
		signal.removeEventListener('abort', abort);
		stream.destroy();
	}
}

/** Validate and lease an owned output without materializing its bytes. */
export async function localPdfPublication(
	directory: string, path: string, receipt: { path?: unknown; byteLength?: unknown },
	signal: AbortSignal, invalid: (message: string) => Error,
): Promise<LocalPdfPublication> {
	if (typeof receipt.path !== 'string') throw invalid('worker returned an unexpected output path');
	if (typeof receipt.byteLength !== 'number' || !Number.isSafeInteger(receipt.byteLength) || receipt.byteLength < 1) throw invalid('worker returned invalid byte length');
	const file = await lstat(path);
	if (!file.isFile() || relative(directory, resolve(path)).startsWith('..')) throw invalid('worker output is not a private regular file');
	const expectedPath = await realpath(path);
	const returnedPath = await realpath(receipt.path).catch(() => undefined);
	if (returnedPath !== expectedPath) throw invalid('worker returned an unexpected output path');
	if (file.size !== receipt.byteLength) throw invalid('worker byte length does not match output');
	const pdfSha256 = await hashLocalFile(path, signal);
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
	return { directory, path, byteLength: file.size, pdfSha256, body, release };
}
