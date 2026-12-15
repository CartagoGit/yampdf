import { createHash, randomUUID } from 'node:crypto';
import { constants, closeSync, fstatSync, lstatSync, openSync, readSync } from 'node:fs';
import { chmod, mkdir, open, rename, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { nativePlatformTargets } from '../../../../../libs/native/platform-package.service.ts';
import { workerAssetFilename, workerAssetUrl } from '../../../../../libs/native/worker-assets.service.ts';
import type { WorkerAsset, WorkerAssetManifest } from '../../../../../libs/native/worker-assets.service.ts';

const MAXIMUM_WORKER_BYTES = 64 * 1024 * 1024;
const WORKER_CACHE_READ_BYTES = 256 * 1024;
const DEFAULT_TIMEOUT_MS = 120_000;
const MAXIMUM_TIMEOUT_MS = 300_000;
const MAXIMUM_REDIRECTS = 5;
const RELEASE_HOST = 'github.com';
const ASSET_REDIRECT_HOSTS = new Set(['release-assets.githubusercontent.com', 'objects.githubusercontent.com']);
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

function defaultCacheDirectory(): string {
	const home = homedir();
	if (!home) throw new Error('Cannot determine the home directory for the worker cache');
	return process.platform === 'win32' && process.env.LOCALAPPDATA
		? join(process.env.LOCALAPPDATA, 'YamPdf', 'worker-cache')
		: join(home, '.cache', 'yampdf', 'workers');
}

function assetFor(manifest: WorkerAssetManifest, target: string): WorkerAsset {
	if (!nativePlatformTargets().some((candidate) => candidate.id === target)) throw new Error(`Unknown worker target: ${target}`);
	const asset = manifest.assets.find((candidate) => candidate.target === target);
	if (!asset || asset.filename !== workerAssetFilename(target)) throw new Error(`Worker manifest has no valid asset for ${target}`);
	if (!Number.isSafeInteger(asset.bytes) || asset.bytes < 1 || asset.bytes > MAXIMUM_WORKER_BYTES
		|| !/^[a-f0-9]{64}$/u.test(asset.sha256)) throw new Error(`Worker manifest has invalid integrity metadata for ${target}`);
	workerAssetUrl(manifest.releaseTag, target);
	return asset;
}

function cachePath(manifest: WorkerAssetManifest, asset: WorkerAsset, cacheDirectory?: string): string {
	return join(resolve(cacheDirectory ?? defaultCacheDirectory()), manifest.releaseTag, asset.sha256, asset.filename);
}

/** Return a cached worker only when it is a regular file with exact manifest size and digest. */
export function cachedWorkerPath(manifest: WorkerAssetManifest, target: string, cacheDirectory?: string): string | undefined {
	const asset = assetFor(manifest, target);
	const path = cachePath(manifest, asset, cacheDirectory);
	let descriptor: number | undefined;
	try {
		const linkInfo = lstatSync(path);
		if (!linkInfo.isFile() || linkInfo.size !== asset.bytes) return undefined;
		const noFollow = typeof constants.O_NOFOLLOW === 'number' ? constants.O_NOFOLLOW : 0;
		descriptor = openSync(path, constants.O_RDONLY | noFollow);
		const info = fstatSync(descriptor);
		if (!info.isFile() || info.size !== asset.bytes || info.dev !== linkInfo.dev || info.ino !== linkInfo.ino
			|| (process.platform !== 'win32' && (info.mode & 0o111) === 0)) return undefined;
		const buffer = Buffer.allocUnsafe(Math.min(asset.bytes, WORKER_CACHE_READ_BYTES));
		const hash = createHash('sha256');
		let remaining = asset.bytes;
		while (remaining > 0) {
			const count = readSync(descriptor, buffer, 0, Math.min(buffer.length, remaining), null);
			if (count === 0) return undefined;
			hash.update(buffer.subarray(0, count));
			remaining -= count;
		}
		if (readSync(descriptor, buffer, 0, 1, null) !== 0 || hash.digest('hex') !== asset.sha256) return undefined;
		return path;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
		throw error;
	} finally {
		if (descriptor !== undefined) closeSync(descriptor);
	}
}

function abortError(signal?: AbortSignal): Error {
	if (signal?.reason instanceof Error) return signal.reason;
	const error = new Error('Worker download was aborted');
	error.name = 'AbortError';
	return error;
}

function validateTimeout(timeoutMs: number): void {
	if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > MAXIMUM_TIMEOUT_MS) {
		throw new Error(`Worker download timeout must be between 1 and ${MAXIMUM_TIMEOUT_MS} milliseconds`);
	}
}

function validateRedirectUrl(value: string, currentUrl: URL, initialUrl: URL): URL {
	const next = new URL(value, currentUrl);
	const safeBase = next.protocol === 'https:' && next.port === '' && next.username === '' && next.password === '' && next.hash === '';
	const canonicalReleasePath = next.hostname === RELEASE_HOST && next.pathname === initialUrl.pathname;
	const approvedAssetHost = ASSET_REDIRECT_HOSTS.has(next.hostname);
	if (!safeBase || (!canonicalReleasePath && !approvedAssetHost)) throw new Error(`Refusing worker asset redirect to ${next.origin}`);
	return next;
}

async function responseFor(initialUrl: URL, signal: AbortSignal): Promise<Response> {
	let current = initialUrl;
	for (let redirects = 0; ; redirects++) {
		const response = await fetch(current, {
			method: 'GET', redirect: 'manual', signal, credentials: 'omit',
			headers: { accept: 'application/octet-stream', 'accept-encoding': 'identity' },
		});
		if (!REDIRECT_STATUSES.has(response.status)) return response;
		const location = response.headers.get('location');
		await response.body?.cancel();
		if (!location) throw new Error('Worker asset redirect omitted its Location header');
		if (redirects >= MAXIMUM_REDIRECTS) throw new Error('Worker asset exceeded the redirect limit');
		current = validateRedirectUrl(location, current, initialUrl);
	}
}

async function writeVerifiedResponse(response: Response, temporaryPath: string, asset: WorkerAsset, signal: AbortSignal): Promise<void> {
	if (response.status !== 200 || !response.body) {
		await response.body?.cancel();
		throw new Error(`Worker download returned HTTP ${response.status}`);
	}
	const contentLength = response.headers.get('content-length');
	if (contentLength !== null && (!/^\d+$/u.test(contentLength) || Number(contentLength) !== asset.bytes)) {
		await response.body.cancel();
		throw new Error('Worker download Content-Length does not match the manifest');
	}
	const reader = response.body.getReader();
	const cancelReader = () => { void reader.cancel().catch(() => undefined); };
	signal.addEventListener('abort', cancelReader, { once: true });
	let file: Awaited<ReturnType<typeof open>> | undefined;
	const hash = createHash('sha256');
	let bytes = 0;
	try {
		file = await open(temporaryPath, 'wx', 0o600);
		while (true) {
			if (signal.aborted) throw abortError(signal);
			const chunk = await reader.read();
			if (chunk.done) break;
			bytes += chunk.value.byteLength;
			if (bytes > asset.bytes) throw new Error('Worker download exceeded the manifest size');
			hash.update(chunk.value);
			await file.writeFile(chunk.value);
		}
		if (signal.aborted) throw abortError(signal);
		if (bytes !== asset.bytes) throw new Error('Worker download size does not match the manifest');
		if (hash.digest('hex') !== asset.sha256) throw new Error('Worker download SHA-256 does not match the manifest');
		await file.sync();
	} catch (error) {
		await reader.cancel().catch(() => undefined);
		throw error;
	} finally {
		signal.removeEventListener('abort', cancelReader);
		reader.releaseLock();
		await file?.close();
	}
}

/** Provision one exact worker release asset into the verified per-user cache. */
export async function provisionWorker(
	manifest: WorkerAssetManifest,
	target: string,
	opts: { readonly cacheDirectory?: string; readonly timeoutMs?: number; readonly signal?: AbortSignal; readonly offline?: boolean } = {},
): Promise<string> {
	const asset = assetFor(manifest, target);
	if (opts.signal?.aborted) throw abortError(opts.signal);
	const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
	validateTimeout(timeoutMs);
	const hit = cachedWorkerPath(manifest, target, opts.cacheDirectory);
	if (hit) return hit;
	if (opts.signal?.aborted) throw abortError(opts.signal);
	if (opts.offline) throw new Error(`Verified worker ${asset.filename} is not available in the offline cache`);
	const finalPath = cachePath(manifest, asset, opts.cacheDirectory);
	const parent = dirname(finalPath);
	await mkdir(parent, { recursive: true, mode: 0o700 });
	const temporaryPath = join(parent, `.${asset.filename}.${process.pid}.${randomUUID()}.partial`);
	const controller = new AbortController();
	let abortKind: 'caller' | 'timeout' | undefined;
	const onAbort = () => { abortKind = 'caller'; controller.abort(opts.signal?.reason); };
	opts.signal?.addEventListener('abort', onAbort, { once: true });
	const timer = setTimeout(() => { abortKind = 'timeout'; controller.abort(); }, timeoutMs);
	timer.unref?.();
	try {
		if (opts.signal?.aborted) { onAbort(); throw abortError(opts.signal); }
		const source = new URL(workerAssetUrl(manifest.releaseTag, target));
		const response = await responseFor(source, controller.signal);
		await writeVerifiedResponse(response, temporaryPath, asset, controller.signal);
		if (controller.signal.aborted) throw abortError(opts.signal);
		if (process.platform !== 'win32') await chmod(temporaryPath, 0o755);
		const racedHit = cachedWorkerPath(manifest, target, opts.cacheDirectory);
		if (racedHit) {
			await rm(temporaryPath, { force: true });
			return racedHit;
		}
		if (controller.signal.aborted) throw abortError(opts.signal);
		await rename(temporaryPath, finalPath);
		return finalPath;
	} catch (error) {
		if (abortKind === 'timeout') throw new Error(`Worker download timed out after ${timeoutMs} milliseconds`);
		if (abortKind === 'caller' || opts.signal?.aborted) throw abortError(opts.signal);
		const racedHit = cachedWorkerPath(manifest, target, opts.cacheDirectory);
		if (racedHit) return racedHit;
		throw error;
	} finally {
		clearTimeout(timer);
		opts.signal?.removeEventListener('abort', onAbort);
		await rm(temporaryPath, { force: true });
	}
}
