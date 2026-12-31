import { afterEach, describe, expect, test } from 'bun:test';
import {
	BROWSER_PDF_OPERATION_LIMITS,
	BrowserPdfOperationError,
	createBrowserPdfOperations,
} from '../src/browser/pdf-operations.service.ts';

const originalWorker = globalThis.Worker;
afterEach(() => {
	Object.defineProperty(globalThis, 'Worker', { configurable: true, writable: true, value: originalWorker });
});

describe('browser PDF operation bridge', () => {
	test('checks inline limits before lazily starting a worker', () => {
		let created = 0;
		Object.defineProperty(globalThis, 'Worker', {
			configurable: true,
			value: class {
				constructor() { created += 1; }
			},
		});
		const operations = createBrowserPdfOperations(new URL('https://example.test/reader-assets/'));
		expect(created).toBe(0);
		expect(() => operations.merge([])).toThrow(BrowserPdfOperationError);
		expect(() => operations.repeat(new Uint8Array([1]), 0)).toThrow(BrowserPdfOperationError);
		expect(BROWSER_PDF_OPERATION_LIMITS.inputBytes).toBe(32 * 1024 * 1024);
		expect(created).toBe(0);
		operations.dispose();
	});

	test('starts the worker on demand, returns an owned exact ArrayBuffer, and points beside reader assets', async () => {
		const workerUrls: string[] = [];
		class MockWorker {
			onmessage: ((event: MessageEvent<unknown>) => void) | null = null;
			onerror: (() => void) | null = null;
			onmessageerror: (() => void) | null = null;
			terminated = false;
			constructor(url: URL) { workerUrls.push(url.href); }
			postMessage(request: { id: number }) {
				const backing = new Uint8Array([99, 7, 8, 99]);
				const bytes = backing.slice(1, 3).buffer;
				queueMicrotask(() => this.onmessage?.({ data: { id: request.id, ok: true, bytes } } as MessageEvent<unknown>));
			}
			terminate() { this.terminated = true; }
		}
		Object.defineProperty(globalThis, 'Worker', { configurable: true, value: MockWorker });
		const operations = createBrowserPdfOperations(new URL('https://example.test/reader-assets/'));
		const result = await operations.repeat(new Uint8Array([1, 2]), 2);
		expect(workerUrls).toEqual(['https://example.test/reader-assets/inspect.worker.js']);
		expect(result).toBeInstanceOf(Uint8Array);
		expect(result).toEqual(new Uint8Array([7, 8]));
		expect(result.buffer.byteLength).toBe(2);
		operations.dispose();
	});
});

function controlledBridge() {
	const workers: ControlledWorker[] = [];
	class ControlledWorker {
		onmessage?: (message: { data: unknown }) => void;
		onerror?: () => void;
		terminated = false;
		requests: { id: number; input?: ArrayBuffer; inputs?: ArrayBuffer[] }[] = [];
		constructor() { workers.push(this); }
		postMessage(data: { id: number }, transfer: ArrayBuffer[]) {
			this.requests.push(structuredClone(data, { transfer }));
		}
		terminate() { this.terminated = true; }
	}
	Object.defineProperty(globalThis, 'Worker', { configurable: true, value: ControlledWorker });
	const bridge = createBrowserPdfOperations(new URL('https://example.test/'));
	return { bridge, workers };
}

describe('browser PDF queue recovery', () => {
	for (const response of [{ id: 1, ok: false, code: 'UNKNOWN_ERROR', message: 'failed' }, null, { id: 42, ok: true, bytes: new ArrayBuffer(1) }]) {
		test(`rejects active and queued work after a broken response: ${JSON.stringify(response)}`, async () => {
			const { bridge, workers } = controlledBridge();
			const input = new Uint8Array([0, 7, 8, 0]).subarray(1, 3);
			const active = bridge.repeat(input, 2).catch(error => error);
			const pending = bridge.merge([input]).catch(error => error);
			const first = workers[0]!;
			expect(input.byteLength).toBe(2);
			expect(first.requests[0]?.input?.byteLength).toBe(2);
			first.onmessage!({ data: response });
			expect(await active).toMatchObject({ operation: 'repeat', code: 'ENGINE_UNAVAILABLE' });
			expect(await pending).toMatchObject({ operation: 'merge', code: 'ENGINE_UNAVAILABLE' });
			expect(first.terminated).toBe(true);
			const recovered = bridge.merge([input]);
			first.onerror!();
			const second = workers[1]!;
			const bytes = second.requests[0]!.inputs![0]!;
			second.onmessage!({ data: { id: second.requests[0]!.id, ok: true, bytes } });
			expect(await recovered).toEqual(input);
			bridge.dispose();
		});
	}

	test('preserves WASM I/O errors and continues processing the next operation', async () => {
		const { bridge, workers } = controlledBridge();
		const input = new Uint8Array([5]);
		const active = bridge.repeat(input, 2).catch(error => error);
		const queued = bridge.merge([input]);
		const first = workers[0]!;
		first.onmessage!({ data: { id: 1, ok: false, code: 'IO_ERROR', message: 'failed' } });
		expect(await active).toMatchObject({ operation: 'repeat', code: 'IO_ERROR', message: 'failed' });
		expect(first.requests[1]!.id).toBe(2);
		first.onmessage!({ data: { id: 2, ok: true, bytes: input.buffer } });
		expect(await queued).toEqual(input);
		bridge.dispose();
	});

	test('times out a silent worker and releases the pending queue', async () => {
		const { bridge, workers } = controlledBridge();
		const original = globalThis.setTimeout;
		let deadline: (() => void) | undefined;
		const input = new Uint8Array([1]);
		try {
			Object.defineProperty(globalThis, 'setTimeout', { configurable: true, writable: true,
				value: (fn: () => void, ms: number) => {
					if (ms === BROWSER_PDF_OPERATION_LIMITS.requestMilliseconds) deadline = fn;
					return original(fn, ms);
				} });
			const result = bridge.repeat(input, 1).catch(error => error);
			deadline!();
			expect(await result).toMatchObject({ code: 'ENGINE_UNAVAILABLE', operation: 'repeat' });
			expect(workers[0]!.terminated).toBe(true);
			const retry = bridge.repeat(input, 1);
			workers[0]!.onmessage!({ data: { id: 1, ok: true, bytes: new ArrayBuffer(0) } });
			workers[1]!.onmessage!({ data: { id: 2, ok: true, bytes: input.buffer } });
			expect(await retry).toEqual(input);
		} finally {
			globalThis.setTimeout = original;
			bridge.dispose();
		}
	});

	test('counts active bytes after transfer and rejects an over-budget merge before copying', async () => {
		const { bridge } = controlledBridge();
		const result = bridge.repeat(new Uint8Array([1]), 1).catch(error => error);
		const chunk = new Uint8Array(BROWSER_PDF_OPERATION_LIMITS.inputBytes);
		const count = BROWSER_PDF_OPERATION_LIMITS.aggregateInputBytes / chunk.byteLength;
		await expect(bridge.merge(Array(count).fill(chunk))).rejects.toMatchObject({ code: 'OVERFLOW', operation: 'merge' });
		bridge.dispose();
		expect(await result).toMatchObject({ code: 'CANCELLED' });
	});

	test('bounds requests before copying and frees a queued slot on cancellation', async () => {
		const { bridge } = controlledBridge();
		const input = new Uint8Array([4]);
		const controller = new AbortController();
		const pending = Array.from({ length: BROWSER_PDF_OPERATION_LIMITS.pendingRequests }, (_, i) =>
			bridge.merge([input], i === 1 ? { signal: controller.signal } : {}).catch(error => error));
		await expect(bridge.repeat(input, 1)).rejects.toMatchObject({ code: 'OVERFLOW' });
		controller.abort();
		const replacement = bridge.repeat(input, 1).catch(error => error);
		bridge.dispose();
		expect(await replacement).toMatchObject({ code: 'CANCELLED', operation: 'repeat' });
		for (const error of await Promise.all(pending)) expect(error.code).toBe('CANCELLED');
	});
});
