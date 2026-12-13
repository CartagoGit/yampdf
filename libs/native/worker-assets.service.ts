import { nativePlatformTargets } from './platform-package.service.ts';

const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:alpha|beta)\.(0|[1-9]\d*))?$/u;
const digestPattern = /^[a-f0-9]{64}$/u;
const revisionPattern = /^[a-f0-9]{40}$/u;
const releaseDownloadBase = 'https://github.com/CartagoGit/yampdf/releases/download/';
const maximumWorkerBytes = 64 * 1024 * 1024;

export interface WorkerAsset {
	readonly target: string;
	readonly filename: string;
	readonly bytes: number;
	readonly sha256: string;
}

export interface WorkerAssetManifest {
	readonly schemaVersion: 1;
	readonly releaseTag: string;
	readonly revision: string;
	readonly coreVersion: string;
	readonly assets: readonly WorkerAsset[];
}

function record(value: unknown): Record<string, unknown> {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) {
		throw new Error('Expected an object in the worker asset manifest');
	}
	return value as Record<string, unknown>;
}

export function workerAssetFilename(targetId: string): string {
	const target = nativePlatformTargets().find(({ id }) => id === targetId);
	if (!target) throw new Error(`Unknown worker target: ${targetId}`);
	return `yampdf-worker-${target.id}${target.npmOs === 'win32' ? '.exe' : ''}`;
}

function checkReleaseTag(tag: unknown): string {
	if (typeof tag !== 'string' || !tag.startsWith('v') || !versionPattern.test(tag.slice(1))) {
		throw new Error('Worker assets require an exact project version tag');
	}
	return tag;
}

export function workerAssetUrl(releaseTag: string, targetId: string): string {
	return `${releaseDownloadBase}${checkReleaseTag(releaseTag)}/${workerAssetFilename(targetId)}`;
}

export function parseWorkerAssetManifest(value: unknown): WorkerAssetManifest {
	const { schemaVersion, releaseTag, revision, coreVersion, assets } = record(value);
	const tag = checkReleaseTag(releaseTag);
	if (schemaVersion !== 1 || typeof revision !== 'string' || !revisionPattern.test(revision)
		|| typeof coreVersion !== 'string' || !versionPattern.test(coreVersion) || !Array.isArray(assets)) {
		throw new Error('Invalid worker asset manifest identity');
	}
	const sizesAndDigests = new Map<string, WorkerAsset>();
	for (const value of assets) {
		const { target, filename, bytes, sha256 } = record(value);
		if (typeof target !== 'string' || typeof bytes !== 'number' || !Number.isSafeInteger(bytes)
			|| bytes < 1 || bytes > maximumWorkerBytes || typeof sha256 !== 'string' || !digestPattern.test(sha256)) {
			throw new Error('Invalid worker asset metadata');
		}
		if (filename !== workerAssetFilename(target)) throw new Error(`Invalid worker asset filename for ${target}`);
		if (sizesAndDigests.has(target)) throw new Error(`Duplicate worker target: ${target}`);
		sizesAndDigests.set(target, { target, filename, bytes, sha256 });
	}
	const orderedAssets = nativePlatformTargets().map(({ id }) => {
		const asset = sizesAndDigests.get(id);
		if (!asset) throw new Error(`Missing worker asset for ${id}`);
		return asset;
	});
	return { schemaVersion: 1, releaseTag: tag, revision, coreVersion, assets: orderedAssets };
}
