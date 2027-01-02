#!/usr/bin/env bun
// Reconcile source SDK worker pins with a certified public release.
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { CANONICAL_RELEASE_REPOSITORY } from '../../../../libs/package-downloads/downloads.registry.ts';
import { parseWorkerAssetManifest, verifyWorkerBuildReceipts } from '../../../../libs/native/worker-assets.service.ts';
import { loadRegistry } from './registry.helper.ts';
import { git, ROOT } from './git.helper.ts';
import { admitManagedWorkerManifest, phpManifestPath } from './php-worker-adoption.service.ts';
import { compareVersions, tryParseVersion } from './version.helper.ts';

const assetLimit = (name: string) => name === 'worker-notices.tar.gz' ? 4 * 1024 * 1024 : 128 * 1024;
const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const downloadedNames = ['worker-assets.json', 'worker-builds.json', 'SHA256SUMS', 'worker-notices.tar.gz'] as const;
interface ReleaseAsset {
	name: string;
	size: number;
	digest: string;
}
export interface Release {
	tag_name: string;
	draft: boolean;
	assets: ReleaseAsset[];
}
export interface ReleaseFiles {
	manifest: Buffer;
	builds: Buffer;
	checksums: Buffer;
	notices: Buffer;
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
	if (!asset || bytes.length < 1 || bytes.length > assetLimit(name) || bytes.length !== asset.size || `sha256:${digest(bytes)}` !== asset.digest) {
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

function verifyTarget(tag: string, release: Release, files: ReleaseFiles, root = ROOT) {
	exactTag(tag);
	const assets = verifiedReleaseAssets(release, tag);
	verifyBytes('worker-assets.json', files.manifest, assets);
	verifyBytes('worker-builds.json', files.builds, assets);
	verifyBytes('SHA256SUMS', files.checksums, assets);
	verifyBytes('worker-notices.tar.gz', files.notices, assets);
	const raw = files.manifest.toString('utf8');
	const manifest = parseWorkerAssetManifest(JSON.parse(raw));
	// Use the strict canonical serialization shared by official releases and the PHP loader.
	const next = admitManagedWorkerManifest(raw, root, 'PHP');
	if (next.releaseTag !== tag) throw new Error('Worker manifest does not describe the selected project release');
	verifyWorkerBuildReceipts(JSON.parse(files.builds.toString('utf8')), manifest);
	for (const worker of manifest.assets) {
		const asset = assets.get(worker.filename);
		if (!asset || asset.size !== worker.bytes || asset.digest !== `sha256:${worker.sha256}`) {
			throw new Error(`Published worker asset differs from the certified manifest: ${worker.target}`);
		}
	}
	verifyChecksums(files.checksums, new Set(['worker-assets.json', 'worker-builds.json', 'worker-notices.tar.gz', ...manifest.assets.map(asset => asset.filename)]), assets);
	return {
		target: next,
		manifestSha256: digest(files.manifest),
		verifiedWorkerTargets: manifest.assets.map(asset => asset.target),
	};
}

function sourceManifests(root: string) {
	const entries = new Map([['php', phpManifestPath(root)]]);
	for (const [component, definition] of Object.entries(loadRegistry(root).components)) {
		if (definition.workerManifest) entries.set(component, definition.workerManifest);
	}
	return entries;
}

function applyManifest(file: string, original: Buffer, manifest: Buffer): void {
	const staged = join(dirname(file), `.worker-assets-${randomUUID()}.tmp`);
	try {
		writeFileSync(staged, manifest, { flag: 'wx', mode: 0o644 });
		if (!readFileSync(file).equals(original)) throw new Error('Worker manifest changed during adoption');
		renameSync(staged, file);
	} finally {
		rmSync(staged, { force: true });
	}
}

export function adoptWorker(component: string, tag: string, release: Release, files: ReleaseFiles, apply: boolean, root = ROOT) {
	const paths = sourceManifests(root);
	if (component !== 'all' && !paths.has(component)) throw new Error('Expected a managed source SDK');
	if (apply && component === 'all') throw new Error('Select one SDK to apply a worker release');
	const verified = verifyTarget(tag, release, files, root);
	return [...paths].filter(([id]) => component === 'all' || id === component).map(([id, relative]) => {
		const file = join(root, relative);
		if (!lstatSync(file).isFile()) throw new Error('Expected a regular SDK worker manifest');
		const original = readFileSync(file);
		const current = admitManagedWorkerManifest(original.toString('utf8'), root, id === 'php' ? 'PHP' : id);
		const change = compareVersions(verified.target.coreVersion, current.coreVersion);
		if (change < 0) throw new Error('Refusing to downgrade the admitted ' + id + ' worker version');
		const applied = apply && change > 0;
		if (applied) {
			if (git(['status', '--porcelain', '--', relative], root).trim()) throw new Error(id + ' worker manifest has uncommitted changes');
			const branch = git(['symbolic-ref', '--short', 'HEAD'], root).trim();
			if (!branch.startsWith('wip/') || !process.env.DELENDAI_AGENT_ID) throw new Error('Apply inside an owned Delendai worktree');
			applyManifest(file, original, files.manifest);
		}
		return { component: id, status: change === 0 ? 'unchanged' as const : 'adopt' as const, current, ...verified, applied };
	});
}

function readOfficialRelease(tag: string): { release: Release; files: ReleaseFiles } {
	exactTag(tag);
	const release = JSON.parse(execFileSync('gh', ['api', `repos/${CANONICAL_RELEASE_REPOSITORY}/releases/tags/${tag}`], {
		encoding: 'utf8', timeout: 30_000, maxBuffer: 2 * 1024 * 1024,
	})) as Release;
	const assets = verifiedReleaseAssets(release, tag);
	for (const name of downloadedNames) {
		const asset = assets.get(name);
		if (!asset || asset.size > assetLimit(name)) throw new Error(`Missing or oversized published ${name}`);
	}
	const scratch = mkdtempSync(join(tmpdir(), 'yampdf-worker-adoption-'));
	try {
		execFileSync('gh', ['release', 'download', tag, '--repo', CANONICAL_RELEASE_REPOSITORY, '--dir', scratch,
			...downloadedNames.flatMap(name => ['--pattern', name])], { timeout: 60_000, maxBuffer: 1024 * 1024 });
		const read = (name: typeof downloadedNames[number]) => {
			const path = join(scratch, name);
			const info = lstatSync(path);
			if (!info.isFile() || info.size > assetLimit(name)) throw new Error(`Invalid downloaded ${name}`);
			return readFileSync(path);
		};
		return { release, files: { manifest: read('worker-assets.json'), builds: read('worker-builds.json'), checksums: read('SHA256SUMS'), notices: read('worker-notices.tar.gz') } };
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
}

export function phpResult(plans: ReturnType<typeof adoptWorker>) {
	const { component: _component, ...plan } = plans[0]!;
	return plan;
}

export function runAdoption(phpOnly = false): void {
	try {
		const { values } = parseArgs({ options: {
			component: { type: 'string' }, tag: { type: 'string' }, apply: { type: 'boolean' }, help: { type: 'boolean' },
		}, strict: true });
		if (values.help) {
			console.log('Usage: bun run release:adopt-worker --tag=vPROJECT_VERSION [--component=SDK] [--apply]. Default lists all source SDKs.');
			return;
		}
		if (!values.tag) throw new Error('Pass --tag=vPROJECT_VERSION from the certified worker release');
		if (phpOnly && values.component) throw new Error('Use release:adopt-worker to select an SDK');
		const { release, files } = readOfficialRelease(values.tag);
		const plans = adoptWorker(phpOnly ? 'php' : values.component ?? 'all', values.tag, release, files, values.apply === true);
		console.log(JSON.stringify(phpOnly ? phpResult(plans) : plans, null, 2));
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
}

if (import.meta.main) runAdoption();
