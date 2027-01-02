#!/usr/bin/env bun
// Reconcile the PHP SDK's exact worker pin with a certified public release.
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { CANONICAL_RELEASE_REPOSITORY } from '../../../../libs/package-downloads/downloads.registry.ts';
import { parseWorkerAssetManifest, verifyWorkerBuildReceipts } from '../../../../libs/native/worker-assets.service.ts';
import { git, ROOT } from './git.helper.ts';
import { admitPhpWorkerManifest, phpManifestPath, phpWorkerAdoptionFromWorkingTree } from './php-worker-adoption.service.ts';
import { compareVersions, tryParseVersion } from './version.helper.ts';

const METADATA_LIMIT = 128 * 1024;
const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const downloadedNames = ['worker-assets.json', 'worker-builds.json', 'SHA256SUMS'] as const;
interface ReleaseAsset {
	name: string;
	size: number;
	digest: string;
}
interface Release {
	tag_name: string;
	draft: boolean;
	assets: ReleaseAsset[];
}
interface ReleaseFiles {
	manifest: Buffer;
	builds: Buffer;
	checksums: Buffer;
}

function exactTag(tag: string): void {
	if (!tag.startsWith('v') || !tryParseVersion(tag.slice(1))) throw new Error('Expected an exact project version tag');
}

function verifiedReleaseAssets(release: Release, tag: string): Map<string, ReleaseAsset> {
	if (release.tag_name !== tag || release.draft !== false || !Array.isArray(release.assets) || release.assets.length > 1000) {
		throw new Error('Expected the exact published GitHub release');
	}
	const assets = new Map<string, ReleaseAsset>();
	for (const asset of release.assets) {
		if (typeof asset.name !== 'string' || assets.has(asset.name)) {
			throw new Error('Release asset metadata is ambiguous');
		}
		assets.set(asset.name, asset);
	}
	return assets;
}

function verifyBytes(name: string, bytes: Buffer, assets: ReadonlyMap<string, ReleaseAsset>): void {
	const asset = assets.get(name);
	if (!asset || bytes.length < 1 || bytes.length > METADATA_LIMIT || bytes.length !== asset.size || `sha256:${digest(bytes)}` !== asset.digest) {
		throw new Error(`Published ${name} bytes do not match the official asset digest`);
	}
}

function verifyChecksums(bytes: Buffer, expected: ReadonlySet<string>, assets: ReadonlyMap<string, ReleaseAsset>): void {
	const seen = new Set<string>();
	for (const line of bytes.toString('utf8').trimEnd().split(/\r?\n/u)) {
		const match = /^([a-f0-9]{64}) [ *]([A-Za-z0-9_.-]+)$/u.exec(line);
		const name = match?.[2];
		const asset = name ? assets.get(name) : undefined;
		if (!name || !expected.has(name) || seen.has(name) || !asset || !Number.isSafeInteger(asset.size)
			|| asset.size < 1 || asset.digest !== `sha256:${match?.[1]}`) {
			throw new Error('Worker release checksums do not match the exact official asset inventory');
		}
		seen.add(name);
	}
	if (seen.size !== expected.size) throw new Error('Worker release checksum inventory is incomplete');
}

export function planPhpWorkerAdoption(tag: string, release: Release, files: ReleaseFiles, root = ROOT) {
	exactTag(tag);
	const assets = verifiedReleaseAssets(release, tag);
	verifyBytes('worker-assets.json', files.manifest, assets);
	verifyBytes('worker-builds.json', files.builds, assets);
	verifyBytes('SHA256SUMS', files.checksums, assets);
	const raw = files.manifest.toString('utf8');
	const manifest = parseWorkerAssetManifest(JSON.parse(raw));
	const next = admitPhpWorkerManifest(raw, root);
	if (next.releaseTag !== tag) throw new Error('Worker manifest does not describe the selected project release');
	verifyWorkerBuildReceipts(JSON.parse(files.builds.toString('utf8')), manifest);
	for (const worker of manifest.assets) {
		const asset = assets.get(worker.filename);
		if (!asset || asset.size !== worker.bytes || asset.digest !== `sha256:${worker.sha256}`) {
			throw new Error(`Published worker asset differs from the certified manifest: ${worker.target}`);
		}
	}
	verifyChecksums(files.checksums, new Set(['worker-assets.json', 'worker-builds.json', 'worker-notices.tar.gz', ...manifest.assets.map(asset => asset.filename)]), assets);
	const current = phpWorkerAdoptionFromWorkingTree(root, true);
	const change = compareVersions(next.coreVersion, current.coreVersion);
	if (change < 0) throw new Error('Refusing to downgrade the admitted PHP worker version');
	return {
		status: change === 0 ? 'unchanged' as const : 'adopt' as const,
		current,
		target: next,
		manifestSha256: digest(files.manifest),
		verifiedWorkerTargets: manifest.assets.map(asset => asset.target),
	};
}

export function adoptPhpWorker(tag: string, release: Release, files: ReleaseFiles, apply: boolean, root = ROOT) {
	const plan = planPhpWorkerAdoption(tag, release, files, root);
	if (!apply || plan.status === 'unchanged') return { ...plan, applied: false };
	const branch = git(['symbolic-ref', '--short', 'HEAD'], root).trim();
	if (!branch.startsWith('wip/') || !process.env.DELENDAI_AGENT_ID) throw new Error('Apply the PHP worker adoption inside an owned Delendai worktree');
	const relative = phpManifestPath(root);
	if (git(['status', '--porcelain', '--', relative], root).trim()) throw new Error('PHP worker manifest has uncommitted changes');
	const file = join(root, relative);
	const original = readFileSync(file);
	const admitted = admitPhpWorkerManifest(original.toString('utf8'), root);
	if (admitted.releaseTag !== plan.current.releaseTag || admitted.revision !== plan.current.revision || admitted.coreVersion !== plan.current.coreVersion) {
		throw new Error('PHP worker manifest changed since planning');
	}
	const staged = join(dirname(file), `.worker-assets-${randomUUID()}.tmp`);
	try {
		writeFileSync(staged, files.manifest, { flag: 'wx', mode: 0o644 });
		if (!readFileSync(file).equals(original)) throw new Error('PHP worker manifest changed during adoption');
		renameSync(staged, file);
	} finally {
		rmSync(staged, { force: true });
	}
	return { ...plan, applied: true };
}

function readOfficialRelease(tag: string): { release: Release; files: ReleaseFiles } {
	exactTag(tag);
	const release = JSON.parse(execFileSync('gh', ['api', `repos/${CANONICAL_RELEASE_REPOSITORY}/releases/tags/${tag}`], {
		encoding: 'utf8', timeout: 30_000, maxBuffer: 2 * 1024 * 1024,
	})) as Release;
	const assets = verifiedReleaseAssets(release, tag);
	for (const name of downloadedNames) {
		const asset = assets.get(name);
		if (!asset || asset.size > METADATA_LIMIT) throw new Error(`Missing or oversized published ${name}`);
	}
	const scratch = mkdtempSync(join(tmpdir(), 'yampdf-php-worker-adoption-'));
	try {
		execFileSync('gh', ['release', 'download', tag, '--repo', CANONICAL_RELEASE_REPOSITORY, '--dir', scratch,
			...downloadedNames.flatMap(name => ['--pattern', name])], { timeout: 60_000, maxBuffer: 1024 * 1024 });
		const read = (name: typeof downloadedNames[number]) => {
			const path = join(scratch, name);
			const info = lstatSync(path);
			if (!info.isFile() || info.size > METADATA_LIMIT) throw new Error(`Invalid downloaded ${name}`);
			const data = readFileSync(path);
			verifyBytes(name, data, assets);
			return data;
		};
		return { release, files: { manifest: read('worker-assets.json'), builds: read('worker-builds.json'), checksums: read('SHA256SUMS') } };
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
}

if (import.meta.main) {
	try {
		const { values } = parseArgs({ options: { tag: { type: 'string' }, apply: { type: 'boolean' }, help: { type: 'boolean' } }, strict: true });
		if (values.help) console.log('Usage: bun run release:adopt-php-worker --tag=vPROJECT_VERSION [--apply]. Default is read-only.');
		else {
			if (!values.tag) throw new Error('Pass --tag=vPROJECT_VERSION from the certified worker release');
			const { release, files } = readOfficialRelease(values.tag);
			console.log(JSON.stringify(adoptPhpWorker(values.tag, release, files, values.apply === true), null, 2));
		}
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
}
