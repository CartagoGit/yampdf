import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { expect, test } from 'bun:test';
import { nativePlatformTargets } from '../../../../../libs/native/platform-package.service.ts';
import { workerAssetFilename } from '../../../../../libs/native/worker-assets.service.ts';
import type { WorkerAssetManifest } from '../../../../../libs/native/worker-assets.service.ts';
import { cachedWorkerPath, provisionWorker } from '../src/worker-download.service.ts';

const target = nativePlatformTargets()[0]!.id;
const bytes = Buffer.from('synthetic worker bytes');
const digest = createHash('sha256').update(bytes).digest('hex');
const manifest: WorkerAssetManifest = {
	schemaVersion: 1,
	releaseTag: 'v0.21.0-alpha.1',
	revision: 'a'.repeat(40),
	coreVersion: '0.10.3-alpha.1',
	assets: nativePlatformTargets().map(({ id }) => ({ target: id, filename: workerAssetFilename(id), bytes: bytes.length, sha256: digest })),
};
type FetchMock = (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => Promise<Response>;

async function temporaryDirectory(): Promise<string> {
	return mkdtemp(join(tmpdir(), 'yampdf-worker-provision-'));
}

function streamedResponse(chunks: readonly Uint8Array[], headers: Record<string, string> = {}): Response {
	let index = 0;
	return new Response(new ReadableStream<Uint8Array>({
		pull(controller) {
			const chunk = chunks[index++];
			if (chunk) controller.enqueue(chunk);
			else controller.close();
		},
	}), { status: 200, headers });
}

async function withFetch(fetcher: FetchMock, action: () => Promise<void>): Promise<void> {
	const original = globalThis.fetch;
	globalThis.fetch = Object.assign(fetcher, { preconnect: original.preconnect }) as typeof fetch;
	try { await action(); }
	finally { globalThis.fetch = original; }
}

test('downloads the canonical asset, verifies the stream and reuses the exact cache entry', async () => {
	const cache = await temporaryDirectory();
	let calls = 0;
	try {
		await withFetch(async (input, init) => {
			calls++;
			expect(String(input)).toBe(`https://github.com/CartagoGit/yampdf/releases/download/${manifest.releaseTag}/${workerAssetFilename(target)}`);
			expect(init?.redirect).toBe('manual');
			expect(init?.credentials).toBe('omit');
			return streamedResponse([bytes.subarray(0, 5), bytes.subarray(5)], { 'content-length': String(bytes.length) });
		}, async () => {
			expect(cachedWorkerPath(manifest, target, cache)).toBeUndefined();
			const path = await provisionWorker(manifest, target, { cacheDirectory: cache });
			expect(await readFile(path)).toEqual(bytes);
			expect(cachedWorkerPath(manifest, target, cache)).toBe(path);
			expect(await provisionWorker(manifest, target, { cacheDirectory: cache })).toBe(path);
		});
		expect(calls).toBe(1);
	} finally {
		await rm(cache, { recursive: true, force: true });
	}
});

test('verifies a multi-chunk cached worker and rejects a changed tail of the same size', async () => {
	const cache = await temporaryDirectory();
	try {
		const worker = Buffer.alloc(512 * 1024 + 1, 0xab);
		worker[worker.length - 1] = 0x7f;
		const sha256 = createHash('sha256').update(worker).digest('hex');
		const asset = { target, filename: workerAssetFilename(target), bytes: worker.length, sha256 };
		const workerManifest = { ...manifest, assets: [asset] };
		const path = join(cache, manifest.releaseTag, sha256, asset.filename);
		await mkdir(dirname(path), { recursive: true });
		await writeFile(path, worker, { mode: 0o700 });
		expect(cachedWorkerPath(workerManifest, target, cache)).toBe(path);

		worker[worker.length - 1] = 0xff;
		await writeFile(path, worker);
		expect(cachedWorkerPath(workerManifest, target, cache)).toBeUndefined();
	} finally {
		await rm(cache, { recursive: true, force: true });
	}
});

test('rejects short, oversized and digest-mismatched responses and removes partial cache files', async () => {
	for (const [label, chunks, expectedError] of [
		['short', [bytes.subarray(0, bytes.length - 1)], 'size does not match'],
		['oversized', [Buffer.concat([bytes, Buffer.from('x')])], 'exceeded the manifest size'],
		['digest', [Buffer.from('x'.repeat(bytes.length))], 'SHA-256 does not match'],
	] as const) {
		const cache = await temporaryDirectory();
		try {
			await withFetch(async () => streamedResponse(chunks), async () => {
				await expect(provisionWorker(manifest, target, { cacheDirectory: cache })).rejects.toThrow(expectedError);
			});
			expect(cachedWorkerPath(manifest, target, cache)).toBeUndefined();
			expect(await readdir(join(cache, manifest.releaseTag, digest))).toEqual([]);
		} finally {
			await rm(cache, { recursive: true, force: true });
		}
	}
});

test('follows only constrained HTTPS GitHub release asset redirects', async () => {
	const cache = await temporaryDirectory();
	let calls = 0;
	try {
		await withFetch(async (input) => {
			calls++;
			if (calls === 1) return new Response(null, { status: 302, headers: { location: 'https://release-assets.githubusercontent.com/download/asset' } });
			expect(String(input)).toBe('https://release-assets.githubusercontent.com/download/asset');
			return streamedResponse([bytes]);
		}, async () => {
			await provisionWorker(manifest, target, { cacheDirectory: cache });
		});
		expect(calls).toBe(2);
		calls = 0;
		await withFetch(async () => {
			calls++;
			return new Response(null, { status: 302, headers: { location: 'https://attacker.example/worker' } });
		}, async () => {
			await expect(provisionWorker({ ...manifest, releaseTag: 'v0.21.0-alpha.2' }, target, { cacheDirectory: cache })).rejects.toThrow('Refusing worker asset redirect');
		});
		expect(calls).toBe(1);
	} finally {
		await rm(cache, { recursive: true, force: true });
	}
});

test('offline mode reuses verified cache and refuses cache misses without fetching', async () => {
	const cache = await temporaryDirectory();
	let calls = 0;
	try {
		await withFetch(async () => { calls++; return streamedResponse([bytes]); }, async () => {
			const path = await provisionWorker(manifest, target, { cacheDirectory: cache });
			expect(await provisionWorker(manifest, target, { cacheDirectory: cache, offline: true })).toBe(path);
			await expect(provisionWorker({ ...manifest, releaseTag: 'v0.21.0-alpha.2' }, target, { cacheDirectory: cache, offline: true }))
				.rejects.toThrow('not available in the offline cache');
		});
		expect(calls).toBe(1);
	} finally {
		await rm(cache, { recursive: true, force: true });
	}
});

test('a tampered cache entry is not reused and is replaced only by verified bytes', async () => {
	const cache = await temporaryDirectory();
	let calls = 0;
	try {
		await withFetch(async () => { calls++; return streamedResponse([bytes]); }, async () => {
			const path = await provisionWorker(manifest, target, { cacheDirectory: cache });
			await writeFile(path, Buffer.from('tampered'));
			expect(cachedWorkerPath(manifest, target, cache)).toBeUndefined();
			expect(await provisionWorker(manifest, target, { cacheDirectory: cache })).toBe(path);
			expect(await readFile(path)).toEqual(bytes);
		});
		expect(calls).toBe(2);
	} finally {
		await rm(cache, { recursive: true, force: true });
	}
});

test('timeout, caller cancellation and invalid timeout fail with no partial cache file', async () => {
	const cache = await temporaryDirectory();
	const fetchWaitForAbort: FetchMock = async (_input, init) => new Promise((_resolve, reject) => {
		init?.signal?.addEventListener('abort', () => reject(new Error('fetch aborted')), { once: true });
	});
	try {
		await withFetch(fetchWaitForAbort, async () => {
			await expect(provisionWorker(manifest, target, { cacheDirectory: cache, timeoutMs: 10 })).rejects.toThrow('timed out after 10 milliseconds');
			const controller = new AbortController();
			const pending = provisionWorker({ ...manifest, releaseTag: 'v0.21.0-alpha.2' }, target, { cacheDirectory: cache, signal: controller.signal });
			controller.abort(new Error('caller cancelled worker provision'));
			await expect(pending).rejects.toThrow('caller cancelled worker provision');
		});
		await expect(provisionWorker(manifest, target, { cacheDirectory: cache, timeoutMs: 0 })).rejects.toThrow('timeout must be between');
		expect(await readdir(join(cache, manifest.releaseTag, digest)).catch(() => [])).toEqual([]);
		const bodyCache = await temporaryDirectory();
		try {
			const controller = new AbortController();
			await withFetch(async () => new Response(new ReadableStream<Uint8Array>({ start(stream) { stream.enqueue(bytes.subarray(0, 3)); } })), async () => {
				const pending = provisionWorker({ ...manifest, releaseTag: 'v0.21.0-alpha.3' }, target, { cacheDirectory: bodyCache, signal: controller.signal });
				await new Promise((resolvePromise) => setTimeout(resolvePromise, 5));
				controller.abort(new Error('cancel during response body'));
				await expect(pending).rejects.toThrow('cancel during response body');
			});
			expect(await readdir(join(bodyCache, 'v0.21.0-alpha.3', digest)).catch(() => [])).toEqual([]);
		} finally {
			await rm(bodyCache, { recursive: true, force: true });
		}
	} finally {
		await rm(cache, { recursive: true, force: true });
	}
});

test('default cache path is shared by lookup and provisioning', async () => {
	const cacheRoot = await temporaryDirectory();
	const oldHome = process.env.HOME;
	process.env.HOME = cacheRoot;
	try {
		await withFetch(async () => streamedResponse([bytes]), async () => {
			const path = await provisionWorker(manifest, target);
			expect(cachedWorkerPath(manifest, target)).toBe(path);
		});
	} finally {
		if (oldHome === undefined) delete process.env.HOME;
		else process.env.HOME = oldHome;
		await rm(cacheRoot, { recursive: true, force: true });
	}
});
