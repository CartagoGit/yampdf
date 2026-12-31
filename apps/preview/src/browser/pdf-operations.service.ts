export type BrowserPdfOperationCode = 'INVALID_INPUT' | 'PDF_INVALID' | 'OVERFLOW' | 'CANCELLED' | 'ENGINE_UNAVAILABLE';
export type BrowserPdfOperation = 'merge' | 'repeat';

export class BrowserPdfOperationError extends Error {
	readonly name = 'BrowserPdfOperationError';

	constructor(
		readonly code: BrowserPdfOperationCode,
		readonly operation: BrowserPdfOperation,
		message: string,
	) {
		super(message);
	}
}

export interface BrowserPdfOperationOptions {
	signal?: AbortSignal;
}

export interface BrowserPdfOperations {
	merge(inputs: readonly Uint8Array[], options?: BrowserPdfOperationOptions): Promise<Uint8Array<ArrayBuffer>>;
	repeat(input: Uint8Array, copies: number, options?: BrowserPdfOperationOptions): Promise<Uint8Array<ArrayBuffer>>;
	dispose(): void;
}

export const BROWSER_PDF_OPERATION_LIMITS = Object.freeze({
	inputBytes: 32 * 1024 * 1024,
	aggregateInputBytes: 128 * 1024 * 1024,
	mergeInputs: 64,
	repeatCopies: 100_000,
	outputBytes: 128 * 1024 * 1024,
	idleMilliseconds: 30_000,
	requestMilliseconds: 120_000,
	pendingRequests: 8,
});

interface WorkerRequest {
	id: number;
	operation: 'merge' | 'repeat';
	inputs?: readonly ArrayBuffer[];
	input?: ArrayBuffer;
	copies?: number;
}

type WorkerResponse =
	| { id: number; ok: true; bytes: ArrayBuffer }
	| { id: number; ok: false; code: BrowserPdfOperationCode; message: string };

interface PendingRequest {
	id: number;
	operation: BrowserPdfOperation;
	request: WorkerRequest;
	inputBytes: number;
	deadline?: ReturnType<typeof setTimeout>;
	signal?: AbortSignal;
	resolve(bytes: Uint8Array<ArrayBuffer>): void;
	reject(error: BrowserPdfOperationError): void;
	removeAbortListener?: () => void;
}

const failure = (operation: BrowserPdfOperation, message: string, code: BrowserPdfOperationCode = 'INVALID_INPUT') =>
	new BrowserPdfOperationError(code, operation, message);

function exactCopy(bytes: Uint8Array): ArrayBuffer {
	const copy = new Uint8Array(bytes.byteLength);
	copy.set(bytes);
	return copy.buffer;
}

function validateMergeInputs(inputs: readonly Uint8Array[]): number {
	if (!Array.isArray(inputs) || inputs.length < 1 || inputs.length > BROWSER_PDF_OPERATION_LIMITS.mergeInputs) {
		throw failure('merge', `merge requires between 1 and ${BROWSER_PDF_OPERATION_LIMITS.mergeInputs} PDF inputs`);
	}
	let total = 0;
	for (const [index, input] of inputs.entries()) {
		if (!(input instanceof Uint8Array) || input.byteLength < 1 || input.byteLength > BROWSER_PDF_OPERATION_LIMITS.inputBytes) {
			throw failure('merge', `input ${index} must contain between 1 and ${BROWSER_PDF_OPERATION_LIMITS.inputBytes} bytes`);
		}
		total += input.byteLength;
		if (total > BROWSER_PDF_OPERATION_LIMITS.aggregateInputBytes) {
			throw failure('merge', `aggregate PDF inputs exceed ${BROWSER_PDF_OPERATION_LIMITS.aggregateInputBytes} bytes`);
		}
	}
	return total;
}

function validateRepeatInput(input: Uint8Array, copies: number): void {
	if (!(input instanceof Uint8Array) || input.byteLength < 1 || input.byteLength > BROWSER_PDF_OPERATION_LIMITS.inputBytes) {
		throw failure('repeat', `input PDF must contain between 1 and ${BROWSER_PDF_OPERATION_LIMITS.inputBytes} bytes`);
	}
	if (!Number.isSafeInteger(copies) || copies < 1 || copies > BROWSER_PDF_OPERATION_LIMITS.repeatCopies) {
		throw failure('repeat', `copies must be an integer between 1 and ${BROWSER_PDF_OPERATION_LIMITS.repeatCopies}`);
	}
}

function isWorkerResponse(value: unknown): value is WorkerResponse {
	if (!value || typeof value !== 'object') return false;
	const response = value as { id?: unknown; ok?: unknown; bytes?: unknown; code?: unknown; message?: unknown };
	if (!Number.isSafeInteger(response.id) || typeof response.ok !== 'boolean') return false;
	if (response.ok) return response.bytes instanceof ArrayBuffer;
	return typeof response.message === 'string'
		&& typeof response.code === 'string' && ['INVALID_INPUT', 'PDF_INVALID', 'OVERFLOW', 'CANCELLED', 'ENGINE_UNAVAILABLE'].includes(response.code);
}

/** Create the optional local PDF operation bridge. The worker starts on first use. */
export function createBrowserPdfOperations(assetsUrl: URL): BrowserPdfOperations {
	const workerUrl = new URL('inspect.worker.js', assetsUrl);
	let worker: Worker | undefined;
	let idleTimer: ReturnType<typeof setTimeout> | undefined;
	let nextRequestId = 0;
	let active: PendingRequest | undefined;
	const queued: PendingRequest[] = [];

	function clearIdleTimer(): void {
		if (idleTimer !== undefined) clearTimeout(idleTimer);
		idleTimer = undefined;
	}

	function releaseRequest(request: PendingRequest): void {
		clearTimeout(request.deadline);
		request.removeAbortListener?.();
		request.removeAbortListener = undefined;
	}

	function terminateWorker(): void {
		clearIdleTimer();
		worker?.terminate();
		worker = undefined;
	}

	function scheduleWorkerDisposal(): void {
		clearIdleTimer();
		if (!worker || active || queued.length) return;
		idleTimer = setTimeout(terminateWorker, BROWSER_PDF_OPERATION_LIMITS.idleMilliseconds);
	}

	function failAll(message: string, code: BrowserPdfOperationCode = 'ENGINE_UNAVAILABLE'): void {
		const failed = [...(active ? [active] : []), ...queued];
		active = undefined;
		queued.length = 0;
		terminateWorker();
		for (const request of failed) {
			releaseRequest(request);
			request.reject(failure(request.operation, message, code));
		}
	}

	function startWorker(): Worker {
		if (worker) return worker;
		let instance: Worker;
		try {
			instance = new Worker(workerUrl);
		} catch {
			throw failure('merge', 'The browser PDF worker is unavailable', 'ENGINE_UNAVAILABLE');
		}
		worker = instance;
		instance.onmessage = ({ data }: MessageEvent<unknown>) => {
			if (worker !== instance || !active) return;
			if (!isWorkerResponse(data) || data.id !== active.id) {
				failAll('The browser PDF worker returned an invalid response');
				return;
			}
			const request = active;
			active = undefined;
			releaseRequest(request);
			if (!data.ok) request.reject(failure(request.operation, data.message, data.code));
			else if (data.bytes.byteLength > BROWSER_PDF_OPERATION_LIMITS.outputBytes) {
				request.reject(failure(request.operation, 'The browser PDF output exceeds the size limit', 'OVERFLOW'));
			} else request.resolve(new Uint8Array(data.bytes));
			scheduleWorkerDisposal();
			pump();
		};
		instance.onerror = instance.onmessageerror = () => {
			if (worker === instance) failAll('The browser PDF worker stopped unexpectedly');
		};
		return instance;
	}

	function pump(): void {
		if (active || !queued.length) {
			scheduleWorkerDisposal();
			return;
		}
		clearIdleTimer();
		const request = queued.shift()!;
		if (request.signal?.aborted) {
			releaseRequest(request);
			request.reject(failure(request.operation, 'The browser PDF operation was cancelled', 'CANCELLED'));
			pump();
			return;
		}
		active = request;
		try {
			const instance = startWorker();
			request.deadline = setTimeout(() => {
				if (active === request) failAll('The browser PDF worker timed out');
			}, BROWSER_PDF_OPERATION_LIMITS.requestMilliseconds);
			const buffers = request.request.inputs ?? [request.request.input!];
			instance.postMessage(request.request, [...buffers]);
		} catch {
			active = undefined;
			releaseRequest(request);
			request.reject(failure(request.operation, 'The browser PDF worker is unavailable', 'ENGINE_UNAVAILABLE'));
			terminateWorker();
			pump();
		}
	}

	function abort(request: PendingRequest): void {
		if (active === request) {
			active = undefined;
			releaseRequest(request);
			terminateWorker();
			request.reject(failure(request.operation, 'The browser PDF operation was cancelled', 'CANCELLED'));
			pump();
			return;
		}
		const index = queued.indexOf(request);
		if (index >= 0) queued.splice(index, 1);
		releaseRequest(request);
		request.reject(failure(request.operation, 'The browser PDF operation was cancelled', 'CANCELLED'));
	}

	function send(operation: BrowserPdfOperation, inputBytes: number, prepare: () => Omit<WorkerRequest, 'id'>, signal?: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
		if (signal?.aborted) return Promise.reject(failure(operation, 'The browser PDF operation was cancelled', 'CANCELLED'));
		// Transferred buffers are detached on this thread, but still occupy worker memory.
		const pendingBytes = queued.reduce((sum, item) => sum + item.inputBytes, active?.inputBytes ?? 0);
		if (queued.length + (active ? 1 : 0) >= BROWSER_PDF_OPERATION_LIMITS.pendingRequests
			|| pendingBytes + inputBytes > BROWSER_PDF_OPERATION_LIMITS.aggregateInputBytes) {
			return Promise.reject(failure(operation, 'The browser PDF queue is full', 'OVERFLOW'));
		}
		const id = ++nextRequestId;
		return new Promise((resolve, reject) => {
			const request: PendingRequest = { id, operation, inputBytes, request: { ...prepare(), id }, signal, resolve, reject };
			if (signal) {
				const onAbort = () => abort(request);
				signal.addEventListener('abort', onAbort, { once: true });
				request.removeAbortListener = () => signal.removeEventListener('abort', onAbort);
			}
			queued.push(request);
			pump();
		});
	}

	return {
		merge(inputs, options) {
			const bytes = validateMergeInputs(inputs);
			return send('merge', bytes, () => ({ operation: 'merge', inputs: inputs.map(exactCopy) }), options?.signal);
		},
		repeat(input, copies, options) {
			validateRepeatInput(input, copies);
			return send('repeat', input.byteLength, () => ({ operation: 'repeat', input: exactCopy(input), copies }), options?.signal);
		},
		dispose() {
			failAll('The browser PDF worker was disposed', 'CANCELLED');
		},
	};
}
