import { Worker } from 'node:worker_threads';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { NativeError, type NativeDiagnostic } from '../../../../tools/scripts/rust/native.helper.ts';
import { callWorkerAsync, YamPdfBindingError } from '../../../../product/yampdf/bindings/ts/src/client.service.ts';

type DraftPdf = { pdf: Uint8Array<ArrayBuffer>; pages: number };
export type DraftRenderReply = ({ ok: true } & DraftPdf) | { ok: false; diagnostic: NativeDiagnostic };

interface DraftInspection {
	readonly pages: number;
	readonly boxesMm: readonly { readonly w: number; readonly h: number }[];
	readonly encrypted: boolean;
}

interface DraftRequest {
	job: Record<string, unknown>;
	signal: AbortSignal;
	resolve: (result: DraftPdf) => void;
	reject: (error: unknown) => void;
	abort: () => void;
}

export class DraftRenderUnavailable extends Error {}

export function draftCancellationMode(platform: NodeJS.Platform = process.platform): 'linux-process-group' | 'worker-thread' {
	return platform === 'linux' ? 'linux-process-group' : 'worker-thread';
}

export class DraftRenderService {
	private worker?: Worker;
	private active?: DraftRequest;
	private activeController?: AbortController;
	private readonly queued: DraftRequest[] = [];
	private stopped = false;
	private readonly useOwnedCancellation: boolean;

	constructor(
		private readonly scratchRoot = tmpdir(),
		platform: NodeJS.Platform = process.platform,
	) {
		this.useOwnedCancellation = draftCancellationMode(platform) === 'linux-process-group';
	}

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
					if (index !== -1) {
						this.queued.splice(index, 1);
						this.reject(request, signal.reason);
					} else if (this.active === request) {
						if (this.useOwnedCancellation) this.activeController?.abort(this.abortReason(signal.reason));
						else this.reject(request, signal.reason);
					}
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
		if (this.useOwnedCancellation) this.activeController?.abort(error);
		else if (this.active) this.reject(this.active, error);
		else this.stopWorker();
	}

	private dispatch(): void {
		if (this.stopped || this.active || !this.queued.length) return;
		const request = this.queued.shift()!;
		this.active = request;
		if (this.useOwnedCancellation) {
			const controller = new AbortController();
			this.activeController = controller;
			void this.executeOwned(request, controller);
			return;
		}
		try {
			const worker = this.worker ??= this.startWorker();
			worker.postMessage(request.job);
		} catch {
			this.workerFailed(new DraftRenderUnavailable('The preview renderer could not start'));
		}
	}

	private async executeOwned(request: DraftRequest, controller: AbortController): Promise<void> {
		let result: DraftPdf | undefined;
		let failure: unknown;
		let workspace: string | undefined;
		try {
			workspace = mkdtempSync(join(this.scratchRoot, 'yampdf-preview-draft-'));
			const environmentOverrides = { TMPDIR: workspace, TMP: workspace, TEMP: workspace };
			const renderFrames = await callWorkerAsync([request.job], {
				signal: controller.signal,
				linuxOwnedProcessGroup: true,
				environmentOverrides,
			}, 1, '.');
			this.ensureActive(controller.signal);
			const pdf = renderFrames[0];
			if (!Buffer.isBuffer(pdf)) throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'preview', message: 'render worker returned no PDF frame' });
			const pdfPath = join(workspace, 'draft.pdf');
			writeFileSync(pdfPath, pdf, { flag: 'wx', mode: 0o600 });
			const inspectFrames = await callWorkerAsync([{
				contractVersion: 0,
				operation: 'inspect',
				inputs: [pdfPath],
			}], {
				signal: controller.signal,
				linuxOwnedProcessGroup: true,
				environmentOverrides,
			}, 1, '.');
			this.ensureActive(controller.signal);
			const info = inspectFrames[0] as Partial<DraftInspection> | undefined;
			if (!info || !Number.isSafeInteger(info.pages) || !Array.isArray(info.boxesMm)
				|| info.pages !== info.boxesMm.length || typeof info.encrypted !== 'boolean'
				|| !info.boxesMm.every((box) => Number.isFinite(box.w) && Number.isFinite(box.h))) {
				throw new YamPdfBindingError({ code: 'IO_ERROR', operation: 'preview', message: 'inspect worker returned invalid PDF metadata' });
			}
			result = { pdf: new Uint8Array(pdf), pages: info.pages };
		} catch (error) {
			failure = error;
		} finally {
			if (workspace) {
				try { rmSync(workspace, { recursive: true, force: true }); }
				catch {
					failure = new YamPdfBindingError({ code: 'IO_ERROR', operation: 'preview', message: 'owned draft render files could not be removed' });
					result = undefined;
				}
			}
			this.finishOwned(request, controller, result, failure);
		}
	}

	private finishOwned(request: DraftRequest, controller: AbortController, result: DraftPdf | undefined, failure: unknown): void {
		request.signal.removeEventListener('abort', request.abort);
		if (this.active === request) this.active = undefined;
		if (this.activeController === controller) this.activeController = undefined;
		if (!request.signal.aborted && !this.stopped) {
			if (result) request.resolve(result);
			else request.reject(failure);
		} else request.reject(this.abortReason(request.signal.reason ?? failure));
		this.dispatch();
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

	private stopWorker(): void {
		const worker = this.worker;
		this.worker = undefined;
		if (worker) void worker.terminate().catch(() => undefined);
	}

	private ensureActive(signal: AbortSignal): void {
		if (signal.aborted) throw signal.reason ?? new DOMException('Draft render cancelled', 'AbortError');
		if (this.stopped) throw new DraftRenderUnavailable('The preview renderer stopped');
	}

	private abortReason(reason: unknown): Error {
		return reason instanceof Error ? reason : new DOMException('Draft render cancelled', 'AbortError');
	}

	private reject(request: DraftRequest, error: unknown): void {
		request.signal.removeEventListener('abort', request.abort);
		request.reject(error);
	}
}
