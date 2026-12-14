import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseWorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { git } from '../release/engine/git.helper.ts';
import { compareParsedVersions, tryParseVersion } from '../release/engine/version.helper.ts';
import { readNpmWorkerManifest, verifyNpmWorkerFile, verifyNpmWorkerManifestIdentity } from './npm-worker-input.service.ts';
import { verifyRegistryReceipt } from './registry-candidate.script.ts';

const registry = 'https://registry.npmjs.org';
const revisionPattern = /^[a-f0-9]{40}$/u;

const npmChannels = ['prealpha', 'alpha', 'beta', 'stable'] as const;
type NpmChannel = (typeof npmChannels)[number];

export function npmChannel(projectTag: string): NpmChannel {
	const version = projectTag.startsWith('v') ? tryParseVersion(projectTag.slice(1)) : null;
	if (!version) throw new Error('Expected a project version tag');
	return version.prerelease?.channel ?? (version.major === 0 ? 'prealpha' : 'stable');
}

export function npmLatest(tags: Record<string, unknown>, version: string, channel: NpmChannel): string {
	const candidate = tryParseVersion(version);
	if (!candidate) throw new Error('Expected the certified npm package version');

	let selected = { text: version, version: candidate, priority: npmChannels.indexOf(channel) };
	for (const tag of [...npmChannels, 'latest'] as const) {
		const text = tags[tag];
		if (typeof text !== 'string') continue;
		const tagged = tryParseVersion(text);
		if (!tagged) continue;
		const priority = npmChannels.indexOf(tag === 'latest' ? npmChannel(`v${text}`) : tag);
		if (priority > selected.priority || (priority === selected.priority && compareParsedVersions(tagged, selected.version) > 0)) {
			selected = { text, version: tagged, priority };
		}
	}
	return selected.text;
}

async function npmLatestUpdate(version: string, channel: string): Promise<string> {
	const certifiedChannel = npmChannels.find((entry) => entry === channel);
	if (!certifiedChannel) throw new Error('Expected the certified npm lifecycle channel');
	const response = await fetch(`${registry}/-/package/yampdf/dist-tags`, {
		cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20_000),
	});
	if (!response.ok) throw new Error(`Could not read the public npm dist-tags (HTTP ${response.status})`);
	const tags = await response.json() as Record<string, unknown>;
	const selected = npmLatest(tags, version, certifiedChannel);
	return selected === tags.latest ? '' : selected;
}

type ReleaseAsset = { name: string; digest: string | null };

export function missingReleaseAssets(expected: ReadonlyMap<string, string>, existing: readonly ReleaseAsset[]): string[] {
	const missing: string[] = [];
	for (const [name, digest] of expected) {
		const matches = existing.filter((asset) => asset.name === name);
		if (matches.length === 0) missing.push(name);
		else if (matches.length !== 1 || matches[0]?.digest !== `sha256:${digest}`) {
			throw new Error(`The release already has a conflicting asset named ${name}`);
		}
	}
	return missing;
}

async function hashFile(path: string, algorithm: string, encoding: 'hex' | 'base64'): Promise<string> {
	if (!(await lstat(path)).isFile()) throw new Error(`Expected a regular release file: ${path}`);
	const hash = createHash(algorithm);
	for await (const chunk of createReadStream(path)) hash.update(chunk);
	return hash.digest(encoding);
}

function coreAt(commit: string): string {
	if (!revisionPattern.test(commit)) throw new Error('Expected the certified commit SHA');
	const state = JSON.parse(git(['show', `${commit}:releases/state.json`])) as { versions: { core: string } };
	return state.versions.core;
}

async function attachWorkerAssets(projectTag: string, commit: string, directory: string): Promise<void> {
	const manifest = await readNpmWorkerManifest(directory, commit, coreAt(commit));
	if (manifest.releaseTag !== projectTag) throw new Error('The worker archive names a different project release');
	const files = ['worker-assets.json', 'worker-builds.json', 'worker-notices.tar.gz', ...manifest.assets.map(({ filename }) => filename)];
	const checksumFile = join(directory, 'SHA256SUMS');
	const expected = new Map<string, string>();
	if (!(await lstat(checksumFile)).isFile()) throw new Error('The worker checksums must be a regular file');
	for (const line of (await readFile(checksumFile, 'utf8')).trimEnd().split('\n')) {
		const match = /^([a-f0-9]{64})  (\S+)$/u.exec(line);
		const name = match?.[2];
		if (!name || !files.includes(name) || expected.has(name)) throw new Error('Invalid worker bundle checksums');
		expected.set(name, match[1]!);
	}
	if (expected.size !== files.length) throw new Error('Incomplete worker bundle checksums');
	for (const asset of manifest.assets) {
		if (expected.get(asset.filename) !== asset.sha256) throw new Error(`Worker manifest and checksums disagree for ${asset.filename}`);
		await verifyNpmWorkerFile(directory, asset);
	}
	for (const name of ['worker-assets.json', 'worker-builds.json', 'worker-notices.tar.gz']) {
		if (await hashFile(join(directory, name), 'sha256', 'hex') !== expected.get(name)) throw new Error(`Worker bundle digest mismatch for ${name}`);
	}
	expected.set('SHA256SUMS', await hashFile(checksumFile, 'sha256', 'hex'));
	const repository = process.env.GITHUB_REPOSITORY;
	if (repository !== 'CartagoGit/yampdf') throw new Error('Worker attachment requires the canonical YamPdf repository');
	const release = (): { draft: boolean; immutable: boolean; assets: ReleaseAsset[] } => JSON.parse(execFileSync('gh', [
		'api', `repos/${repository}/releases/tags/${encodeURIComponent(projectTag)}`,
	], { encoding: 'utf8', timeout: 30_000 }));
	const current = release();
	if (current.draft) throw new Error('Expected the already certified public GitHub release');
	const missing = missingReleaseAssets(expected, current.assets);
	if (missing.length === 0) return;
	if (current.immutable) throw new Error('The release became immutable before worker attachment');
	execFileSync('gh', ['release', 'upload', projectTag, '--repo', repository, ...missing.map((name) => join(directory, name))], {
		stdio: 'inherit', timeout: 300_000,
	});
	if (missingReleaseAssets(expected, release().assets).length) throw new Error('The published GitHub release is missing worker assets');
}

type RegistryAction = 'bootstrap' | 'existing' | 'publish';

export async function npmRegistryAction(version: string, integrity: string, request: (url: string, options: RequestInit) => Promise<Response> = fetch): Promise<RegistryAction> {
	const options = { redirect: 'error' as const, signal: AbortSignal.timeout(20_000) };
	const versionResponse = await request(`${registry}/yampdf/${encodeURIComponent(version)}`, options);
	if (versionResponse.ok) {
		const record = await versionResponse.json() as { dist?: { integrity?: string } };
		if (record.dist?.integrity !== integrity) throw new Error('The registered yampdf version differs from the certified tarball');
		return 'existing';
	}
	await versionResponse.body?.cancel();
	if (versionResponse.status !== 404) throw new Error(`Could not verify the npm version (HTTP ${versionResponse.status})`);
	const nameResponse = await request(`${registry}/yampdf`, options);
	await nameResponse.body?.cancel();
	if (nameResponse.status === 404) return 'bootstrap';
	if (nameResponse.ok) return 'publish';
	throw new Error(`Could not verify the npm package name (HTTP ${nameResponse.status})`);
}

async function planNpmPublish(tsTag: string, commit: string, directory: string) {
	const prefix = 'ts/v';
	const version = tsTag.startsWith(prefix) ? tsTag.slice(prefix.length) : '';
	if (!tryParseVersion(version) || !revisionPattern.test(commit)) throw new Error('Expected the certified TypeScript tag and commit');
	const filename = `yampdf-${version}.tgz`;
	const provenance = JSON.parse(await readFile(join(directory, 'provenance.json'), 'utf8')) as Record<string, unknown>;
	if (provenance.component !== 'ts' || provenance.commit !== commit || provenance.version !== version || provenance.tag !== tsTag) {
		throw new Error('The registry candidate provenance differs from the TypeScript release');
	}
	const receipt = await verifyRegistryReceipt(directory, { component: 'ts', commit, version },
		JSON.parse(await readFile(join(directory, 'receipt.json'), 'utf8')));
	if (receipt.artifacts.length !== 1 || receipt.artifacts[0]?.file !== filename) throw new Error('Expected the single certified yampdf tarball');
	const archive = join(directory, filename);
	const readMember = (name: string) => JSON.parse(execFileSync('tar', ['-xOf', archive, `package/${name}`], {
		encoding: 'utf8', maxBuffer: 64 * 1024, timeout: 10_000,
	}));
	const sdk = readMember('package.json') as { name?: string; version?: string; private?: boolean; repository?: { url?: string } };
	if (sdk.name !== 'yampdf' || sdk.version !== version || sdk.private
		|| sdk.repository?.url !== 'git+https://github.com/CartagoGit/yampdf.git') {
		throw new Error('Invalid public SDK archive identity or trusted publishing repository');
	}
	const manifest = parseWorkerAssetManifest(readMember('dist/worker-assets.json'));
	verifyNpmWorkerManifestIdentity(manifest, commit, coreAt(commit));
	const channel = npmChannel(manifest.releaseTag);
	const integrity = `sha512-${await hashFile(archive, 'sha512', 'base64')}`;
	const action = await npmRegistryAction(version, integrity);
	return { action, filename, channel, version, integrity };
}

if (import.meta.main) {
	const [command, tag, revision, path, ...extra] = process.argv.slice(2);
	if (command === 'attach' && tag && revision && path && extra.length === 0) {
		await attachWorkerAssets(tag, revision, resolve(path));
	} else if (command === 'plan' && tag && revision && path && extra.length === 0) {
		console.log(JSON.stringify(await planNpmPublish(tag, revision, resolve(path))));
	} else if (command === 'latest' && tag && revision && !path) {
		console.log(await npmLatestUpdate(tag, revision));
	} else if (command === '--help') {
		console.log('Usage: npm-release.script.ts attach PROJECT_TAG SHA WORKER_DIRECTORY | plan TS_TAG SHA REGISTRY_CANDIDATE_DIRECTORY | latest VERSION CHANNEL');
	} else {
		throw new Error('Pass --help for the certified npm release commands');
	}
}
