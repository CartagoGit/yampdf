import { randomUUID } from 'node:crypto';
import { YamPdfBindingError } from '../../../../product/yampdf/bindings/ts/src/client.service.ts';
import {
	FILE_MERGE_CONTENT_TYPE, FILE_MERGE_MAX_MANIFEST_BYTES, FILE_MERGE_REQUEST_BYTES,
	FILE_MERGE_UPLOAD_COUNT_HEADER, FILE_MERGE_UPLOAD_ID_HEADER, FILE_MERGE_UPLOAD_INDEX_HEADER,
	FILE_MERGE_UPLOAD_TIMEOUT_MS, parseFileMergeManifest, type FileMergeManifest,
} from '../domain/file-merge-upload.model.ts';
import { mergeLocalFileStream, type LocalFileMergePublication } from './local-file-merge.service.ts';
import { reportOwnedPublicationCleanup } from './local-pdf-publication.service.ts';
import { expectedMergeRevision } from './pdf-merge.service.ts';

function mergeError(message: string, code = 'INVALID_INPUT'): YamPdfBindingError {
	return new YamPdfBindingError({ code, operation: 'merge', message });
}

function stale(message: string): YamPdfBindingError { return mergeError(message, 'STALE_RENDER'); }

function requireFileContentType(request: Request): void {
	if (request.headers.get('content-type')?.split(';')[0]?.trim() !== FILE_MERGE_CONTENT_TYPE) {
		throw mergeError('Local PDF upload requires the framed merge content type');
	}
}

function integerHeader(request: Request, name: string): number {
	const raw = request.headers.get(name);
	const value = Number(raw);
	if (!raw || !/^\d+$/u.test(raw) || !Number.isSafeInteger(value)) throw mergeError(`${name} must be a non-negative integer`);
	return value;
}

/** Read actual body bytes within one request deadline; the caller owns any staged output. */
async function consumeRequest(
	request: Request, limit: number, timeoutMs: number, signal: AbortSignal,
	write: (chunk: Uint8Array) => void | Promise<void>, onAbort?: (reason: unknown) => void,
): Promise<number> {
	const declared = request.headers.get('content-length');
	if (declared !== null && (!/^\d+$/u.test(declared) || Number(declared) > limit)) throw mergeError('Local PDF upload exceeds the request limit');
	if (!request.body) throw mergeError('Local PDF upload body is required');
	const reader = request.body.getReader();
	const deadline = AbortSignal.timeout(timeoutMs);
	const lifetime = AbortSignal.any([request.signal, signal, deadline]);
	const abort = () => {
		void reader.cancel(lifetime.reason).catch(() => undefined);
		onAbort?.(lifetime.reason);
	};
	lifetime.addEventListener('abort', abort, { once: true });
	let received = 0;
	try {
		for (;;) {
			lifetime.throwIfAborted();
			const chunk = await reader.read();
			lifetime.throwIfAborted();
			if (chunk.done) break;
			received += chunk.value.byteLength;
			if (received > limit) throw mergeError('Local PDF upload exceeds the request limit or expected chunk length');
			await write(chunk.value);
			lifetime.throwIfAborted();
		}
		if (declared !== null && Number(declared) !== received) throw mergeError('Local PDF upload body length does not match Content-Length');
		return received;
	} catch (error) {
		if (deadline.aborted && !request.signal.aborted) throw mergeError('Local PDF upload exceeded its deadline', 'RENDER_TIMEOUT');
		if (request.signal.aborted) throw mergeError('Local PDF upload was cancelled', 'RUNTIME_CANCELLED');
		throw error;
	} finally {
		lifetime.removeEventListener('abort', abort);
		await reader.cancel().catch(() => undefined);
		reader.releaseLock();
	}
}

interface UploadSession {
	readonly id: string;
	readonly revision: number;
	readonly startedAt: number;
	readonly controller: AbortController;
	nextIndex: number;
	receivedBytes: number;
	manifest?: FileMergeManifest;
	writer?: WritableStreamDefaultWriter<Uint8Array>;
	publication?: Promise<LocalFileMergePublication>;
	inFlight?: Promise<unknown>;
	disposal?: Promise<void>;
	idleTimer?: ReturnType<typeof setTimeout>;
	failure?: unknown;
	transferred: boolean;
}

type ReadyUploadSession = UploadSession & Required<Pick<UploadSession, 'manifest' | 'writer' | 'publication'>>;

interface UploadProgress {
	readonly uploadId: string;
	readonly nextIndex: number;
	readonly inputCount: number;
	readonly inputBytes: number;
	readonly receivedBytes: number;
	readonly requestBytes: number;
}

export interface LocalFileMergeSessionLimits {
	readonly requestBytes?: number;
	readonly idleMs?: number;
	readonly requestTimeoutMs?: number;
}

/** One owner-bound logical stream over bounded HTTP requests. Native merge starts only on commit. */
export class LocalFileMergeSessions {
	private current: UploadSession | null = null;
	private stopped = false;
	private readonly requestBytes: number;
	private readonly idleMs: number;
	private readonly requestTimeoutMs: number;

	constructor(
		private readonly scratchRoot: string,
		private readonly currentRevision: () => number,
		options: LocalFileMergeSessionLimits = {},
	) {
		this.requestBytes = options.requestBytes ?? FILE_MERGE_REQUEST_BYTES;
		this.idleMs = options.idleMs ?? FILE_MERGE_UPLOAD_TIMEOUT_MS;
		this.requestTimeoutMs = options.requestTimeoutMs ?? FILE_MERGE_UPLOAD_TIMEOUT_MS;
		if (!Number.isSafeInteger(this.requestBytes) || this.requestBytes < 1 || this.requestBytes > FILE_MERGE_REQUEST_BYTES
			|| !Number.isSafeInteger(this.idleMs) || this.idleMs < 1 || this.idleMs > FILE_MERGE_UPLOAD_TIMEOUT_MS
			|| !Number.isSafeInteger(this.requestTimeoutMs) || this.requestTimeoutMs < 1 || this.requestTimeoutMs > FILE_MERGE_UPLOAD_TIMEOUT_MS) {
			throw new Error('Invalid local PDF upload session limits');
		}
	}

	get active(): boolean { return this.current !== null; }

	async begin(request: Request): Promise<UploadProgress> {
		if (this.stopped || this.current) throw stale('Another PDF upload is already in progress or the server is stopping');
		const revision = expectedMergeRevision(request);
		if (revision !== this.currentRevision()) throw stale('The preview changed before the merge');
		const session: UploadSession = {
			id: randomUUID(), revision, startedAt: performance.now(), controller: new AbortController(),
			nextIndex: 0, receivedBytes: 0, transferred: false,
		};
		this.current = session;
		return this.run(session, request, async () => {
			requireFileContentType(request);
			const header = new Uint8Array(FILE_MERGE_MAX_MANIFEST_BYTES);
			let offset = 0;
			await consumeRequest(request, header.byteLength, this.requestTimeoutMs, session.controller.signal, (chunk) => {
				header.set(chunk, offset);
				offset += chunk.byteLength;
			});
			try { session.manifest = parseFileMergeManifest(header.slice(0, offset), true); }
			catch (error) { throw mergeError((error as Error).message); }
			this.assertRevision(session, request);
			const stream = new TransformStream<Uint8Array, Uint8Array>();
			session.writer = stream.writable.getWriter();
			let ready!: () => void;
			let refuse!: (error: unknown) => void;
			const accepted = new Promise<void>((resolve, reject) => { ready = resolve; refuse = reject; });
			session.publication = mergeLocalFileStream(stream.readable, session.controller.signal, this.scratchRoot,
				{ manifest: session.manifest, onManifest: ready }, () => this.assertCurrent(session));
			void session.publication.catch((error: unknown) => {
				session.failure = error;
				refuse(error);
				if (!session.inFlight && this.current === session) void this.cancelSession(session, error).catch(reportOwnedPublicationCleanup);
			});
			await accepted;
			this.assertRevision(session, request);
			return this.progress(this.ready(session));
		});
	}

	async append(request: Request): Promise<UploadProgress> {
		const session = this.requireOwner(request);
		return this.run(session, request, async () => {
			this.assertRevision(session, request);
			requireFileContentType(request);
			const index = integerHeader(request, FILE_MERGE_UPLOAD_INDEX_HEADER);
			const count = integerHeader(request, FILE_MERGE_UPLOAD_COUNT_HEADER);
			const { manifest, writer } = this.ready(session);
			if (index !== session.nextIndex || count < 1 || count > manifest.lengths.length - index) throw mergeError('Local PDF upload chunk is missing, duplicate or out of order');
			let expected = 0;
			for (let file = index; file < index + count; file++) expected += manifest.lengths[file]!;
			if (expected > this.requestBytes) throw mergeError('Local PDF upload chunk exceeds the request limit');
			const received = await consumeRequest(request, expected, this.requestTimeoutMs, session.controller.signal,
				(chunk) => writer.write(chunk), (reason) => session.controller.abort(reason));
			if (received !== expected) throw mergeError('Local PDF upload chunk is truncated');
			this.assertRevision(session, request);
			session.nextIndex += count;
			session.receivedBytes += received;
			return this.progress(this.ready(session));
		});
	}

	async commit(request: Request): Promise<{ file: LocalFileMergePublication; startedAt: number; expectedRevision: number }> {
		const session = this.requireOwner(request);
		return this.run(session, request, async () => {
			this.assertRevision(session, request);
			const { manifest, writer, publication } = this.ready(session);
			if (request.body) throw mergeError('Local PDF upload commit must not carry a body');
			if (session.nextIndex !== manifest.lengths.length || session.receivedBytes !== manifest.inputBytes) throw mergeError('Local PDF upload is incomplete');
			await writer.close();
			const file = await publication;
			this.assertRevision(session, request);
			writer.releaseLock();
			session.transferred = true;
			return { file, startedAt: session.startedAt, expectedRevision: session.revision };
		});
	}

	async cancel(request: Request): Promise<void> {
		const session = this.requireOwner(request);
		await this.cancelSession(session, mergeError('Local PDF upload was cancelled', 'RUNTIME_CANCELLED'));
	}

	async invalidateRevision(): Promise<void> {
		const session = this.current;
		if (session && session.revision !== this.currentRevision()) await this.cancelSession(session, stale('The preview changed before the merge was published'));
	}

	async stop(): Promise<void> {
		this.stopped = true;
		if (this.current) await this.cancelSession(this.current, mergeError('Preview server stopped', 'RUNTIME_CANCELLED'));
	}

	private requireOwner(request: Request): UploadSession {
		const session = this.current;
		if (!session || request.headers.get(FILE_MERGE_UPLOAD_ID_HEADER) !== session.id) throw stale('Unknown or expired local PDF upload');
		return session;
	}

	private assertCurrent(session: UploadSession): void {
		if (session.failure !== undefined) throw session.failure;
		session.controller.signal.throwIfAborted();
		if (this.current !== session || session.revision !== this.currentRevision()) throw stale('The preview changed before the merge was published');
	}

	private assertRevision(session: UploadSession, request: Request): void {
		if (request.signal.aborted) throw mergeError('Local PDF upload was cancelled', 'RUNTIME_CANCELLED');
		this.assertCurrent(session);
		if (expectedMergeRevision(request) !== session.revision) throw stale('Local PDF upload revision does not match its owner');
	}

	private ready(session: UploadSession): ReadyUploadSession {
		if (!session.manifest || !session.writer || !session.publication) throw stale('Local PDF upload is still starting');
		return session as ReadyUploadSession;
	}

	private progress(session: ReadyUploadSession): UploadProgress {
		return { uploadId: session.id, nextIndex: session.nextIndex, inputCount: session.manifest.lengths.length,
			inputBytes: session.manifest.inputBytes, receivedBytes: session.receivedBytes, requestBytes: this.requestBytes };
	}

	private run<T>(session: UploadSession, request: Request, operation: () => Promise<T>): Promise<T> {
		if (session.inFlight || session.disposal) throw stale('Another operation already owns this PDF upload');
		clearTimeout(session.idleTimer);
		const abort = () => session.controller.abort(request.signal.reason);
		request.signal.addEventListener('abort', abort, { once: true });
		if (request.signal.aborted) abort();
		const pending = (async () => {
			try {
				const result = await operation();
				if (!session.transferred) this.assertCurrent(session);
				return result;
			} catch (error) {
				const failure = request.signal.aborted ? mergeError('Local PDF upload was cancelled', 'RUNTIME_CANCELLED')
					: session.controller.signal.aborted && session.controller.signal.reason instanceof YamPdfBindingError ? session.controller.signal.reason : error;
				await this.dispose(session, failure);
				throw failure;
			} finally {
				request.signal.removeEventListener('abort', abort);
				delete session.inFlight;
				if (session.transferred || session.disposal) this.clear(session);
				else session.idleTimer = setTimeout(() => void this.cancelSession(session, stale('Local PDF upload expired')).catch(reportOwnedPublicationCleanup), this.idleMs);
			}
		})();
		session.inFlight = pending;
		return pending;
	}

	private clear(session: UploadSession): void {
		clearTimeout(session.idleTimer);
		if (this.current === session) this.current = null;
	}

	private dispose(session: UploadSession, reason: unknown): Promise<void> {
		if (session.disposal) return session.disposal;
		clearTimeout(session.idleTimer);
		session.controller.abort(reason);
		session.disposal = (async () => {
			await session.writer?.abort(reason).catch(() => undefined);
			const file = await session.publication?.catch(() => undefined);
			if (file && !session.transferred) await file.release().catch(reportOwnedPublicationCleanup);
			if (!session.transferred) session.writer?.releaseLock();
		})();
		return session.disposal;
	}

	private async cancelSession(session: UploadSession, reason: unknown): Promise<void> {
		const pending = session.inFlight;
		await this.dispose(session, reason);
		await pending?.catch(() => undefined);
		this.clear(session);
	}
}
