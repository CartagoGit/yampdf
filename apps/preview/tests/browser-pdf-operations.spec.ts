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
