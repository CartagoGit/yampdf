import { Worker } from 'node:worker_threads';
import { NativeError, type NativeDiagnostic } from '../../../../tools/scripts/rust/native.helper.ts';

type DraftPdf = { pdf: Uint8Array<ArrayBuffer>; pages: number };
export type DraftRenderReply = ({ ok: true } & DraftPdf) | { ok: false; diagnostic: NativeDiagnostic };

interface DraftRequest {
	job: Record<string, unknown>;
	signal: AbortSignal;
	resolve: (result: DraftPdf) => void;
	reject: (error: unknown) => void;
	abort: () => void;
}

export class DraftRenderUnavailable extends Error {}

export class DraftRenderService {
	private worker?: Worker;
	private active?: DraftRequest;
	private readonly queued: DraftRequest[] = [];
	private stopped = false;

	render(job: Record<string, unknown>, signal: AbortSignal): Promise<DraftPdf> {
		if (signal.aborted) return Promise.reject(signal.reason);
		if (this.stopped || this.queued.length >= 2) {
			return Promise.reject(new DraftRenderUnavailable('The preview renderer is busy'));
		}
		return new Promise((resolve, reject) => {
			const request: DraftRequest = {
				job, signal, resolve, reject,
				abort: () => {
					const index = this.queued.indexOf(request);
					if (index !== -1) this.queued.splice(index, 1);
					reject(signal.reason);
				},
			};
			signal.addEventListener('abort', request.abort, { once: true });
			this.queued.push(request);
			this.dispatch();
		});
	}

	close(): void {
		this.stopped = true;
		const error = new DraftRenderUnavailable('The preview renderer stopped');
		for (const request of this.queued.splice(0)) this.reject(request, error);
		if (this.active) this.reject(this.active, error);
		else this.stopWorker();
	}

	private stopWorker(): void {
		const worker = this.worker;
		this.worker = undefined;
		if (worker) void worker.terminate().catch(() => undefined);
	}

	private dispatch(): void {
		if (this.stopped || this.active || !this.queued.length) return;
		const request = this.queued.shift()!;
		this.active = request;
		try {
			const worker = this.worker ??= this.startWorker();
			worker.postMessage(request.job);
		} catch {
			this.workerFailed(new DraftRenderUnavailable('The preview renderer could not start'));
		}
	}

	private startWorker(): Worker {
		const worker = new Worker(new URL('./draft-render.worker.ts', import.meta.url));
		worker.on('message', (reply: DraftRenderReply) => {
			if (this.worker !== worker) return;
			const request = this.active;
			this.active = undefined;
			if (request) {
				request.signal.removeEventListener('abort', request.abort);
				if (!request.signal.aborted && !this.stopped) {
					if (reply.ok) request.resolve(reply);
					else request.reject(new NativeError(reply.diagnostic));
				}
			}
			if (this.stopped) this.stopWorker();
			else this.dispatch();
		});
		const fail = () => {
			if (this.worker === worker) this.workerFailed(new DraftRenderUnavailable('The preview renderer stopped unexpectedly'));
		};
		worker.on('error', fail);
		worker.on('exit', fail);
		return worker;
	}

	private workerFailed(error: Error): void {
		this.stopWorker();
		if (this.active) this.reject(this.active, error);
		this.active = undefined;
		for (const request of this.queued.splice(0)) this.reject(request, error);
	}

	private reject(request: DraftRequest, error: Error): void {
		request.signal.removeEventListener('abort', request.abort);
		request.reject(error);
	}
}
