import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseWorkerAssetManifest, type WorkerAsset, type WorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { git } from '../release/engine/git.helper.ts';
import { githubReleaseRevisionPattern } from './release-asset-plan.service.ts';

export function npmReleaseVersionsAt(commit: string, root?: string): Readonly<Record<string, string>> {
	if (!githubReleaseRevisionPattern.test(commit)) throw new Error('Expected the certified commit SHA');
	const state = JSON.parse(git(['show', `${commit}:releases/state.json`], root)) as { versions: Record<string, string> };
	return state.versions;
}

export function npmCoreVersionAt(commit: string, root?: string): string {
	const version = npmReleaseVersionsAt(commit, root).core;
	if (!version) throw new Error('The certified commit has no recorded core version');
	return version;
}

export async function readNpmWorkerManifest(directory: string, revision: string, coreVersion: string): Promise<WorkerAssetManifest> {
	const file = join(directory, 'worker-assets.json');
	const metadata = await lstat(file);
	if (!metadata.isFile() || metadata.size > 64 * 1024) throw new Error('Invalid worker-assets.json candidate file');
	const manifest = parseWorkerAssetManifest(JSON.parse(await readFile(file, 'utf8')));
	verifyNpmWorkerManifestIdentity(manifest, revision, coreVersion);
	return manifest;
}

export function verifyNpmWorkerManifestIdentity(manifest: WorkerAssetManifest, revision: string, coreVersion: string, root?: string): void {
	const tag = `refs/tags/${manifest.releaseTag}`;
	if (manifest.revision !== revision || manifest.coreVersion !== coreVersion
		|| git(['cat-file', '-t', tag], root).trim() !== 'tag'
		|| git(['rev-parse', '--verify', `${tag}^{commit}`], root).trim() !== revision) {
		throw new Error('The worker manifest must match the exact annotated release, source revision and core version');
	}
}

export async function verifyNpmWorkerFile(directory: string, asset: WorkerAsset): Promise<string> {
	const file = join(directory, asset.filename);
	const metadata = await lstat(file);
	if (!metadata.isFile() || metadata.size !== asset.bytes) throw new Error(`Invalid file for worker target ${asset.target}`);
	const digest = createHash('sha256');
	let bytes = 0;
	for await (const chunk of createReadStream(file)) {
		bytes += chunk.length;
		if (bytes > asset.bytes) throw new Error(`Worker size mismatch for ${asset.target}`);
		digest.update(chunk);
	}
	if (bytes !== asset.bytes || digest.digest('hex') !== asset.sha256) throw new Error(`Worker integrity mismatch for ${asset.target}`);
	return file;
}
