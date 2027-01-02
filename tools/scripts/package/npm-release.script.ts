import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseWorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { assertLiveReleaseStage, lifecycleStageAt, LIFECYCLE_STAGES, versionStage, type LifecycleStage } from '../release/engine/lifecycle.helper.ts';
import { ROOT } from '../release/engine/registry.helper.ts';
import { git } from '../release/engine/git.helper.ts';
import { readRegistryWorkflowArchive, registryEvidenceSha256 } from '../release/engine/registry-workflow-artifact.service.ts';
import { verifyRegistryWorkflowSource } from '../release/release.script.ts';
import { compareParsedVersions, tryParseVersion } from '../release/engine/version.helper.ts';
import { npmCoreVersionAt, readNpmWorkerManifest, verifyNpmWorkerFile, verifyNpmWorkerManifestIdentity } from './npm-worker-input.service.ts';
import { verifyRegistryReceipt } from './registry-candidate.script.ts';
import { githubReleaseRevisionPattern, releaseAssetChecksum, releaseAssetLimit, releaseAssetSizeLimit } from './release-asset-plan.service.ts';

const registry = 'https://registry.npmjs.org';
const npmRequestTimeout = 20_000;
const npmTagsUrl = registry + '/-/package/yampdf/dist-tags';
const npmConfirmationWindow = 5 * 60_000;
const npmConfirmationInterval = 20_000;
const repository = 'CartagoGit/yampdf';

const npmChannels = ['prealpha', 'alpha', 'beta', 'stable'] as const;
type NpmChannel = (typeof npmChannels)[number];

function channelForStage(stage: LifecycleStage): NpmChannel {
	return npmChannels[LIFECYCLE_STAGES.indexOf(stage)]!;
}

export function npmChannel(projectTag: string, stage?: LifecycleStage): NpmChannel {
	const version = projectTag.startsWith('v') && tryParseVersion(projectTag.slice(1));
	if (!version) throw new Error('Expected a project version tag');
	if (!version.prerelease && version.major === 0 && (stage === 'alpha' || stage === 'beta')) return channelForStage(stage);
	return channelForStage(versionStage(projectTag.slice(1)));
}

export function acceptsNpmChannel(version: string, channel: string): channel is NpmChannel {
	const parsed = tryParseVersion(version);
	if (!parsed) return false;
	return npmChannel(`v${version}`) === channel
		|| (!parsed.prerelease && parsed.major === 0 && (channel === 'alpha' || channel === 'beta'));
}

export function npmLatest(tags: Record<string, unknown>, version: string, channel: NpmChannel, stage: LifecycleStage): string | null {
	const candidate = tryParseVersion(version);
	if (!candidate) throw new Error('Expected the certified npm package version');

	const maximumPriority = LIFECYCLE_STAGES.indexOf(stage);
	const candidatePriority = npmChannels.indexOf(channel);
	let selected = candidatePriority <= maximumPriority && acceptsNpmChannel(version, channel)
		? { text: version, version: candidate, priority: candidatePriority } : null;
	for (const tag of [...npmChannels, 'latest'] as const) {
		const text = tags[tag];
		if (typeof text !== 'string') continue;
		const tagged = tryParseVersion(text);
		if (!tagged) continue;
		const actualChannel = tag === 'latest' ? npmChannel(`v${text}`) : tag;
		if (!acceptsNpmChannel(text, actualChannel)) continue;
		const priority = npmChannels.indexOf(actualChannel);
		if (priority <= maximumPriority && (!selected || priority > selected.priority
			|| (priority === selected.priority && compareParsedVersions(tagged, selected.version) > 0))) {
			selected = { text, version: tagged, priority };
		}
	}
	return selected?.text ?? null;
}

const historicalAlphaVersion = '0.14.0-alpha.1';

export function historicAlphaAliasAction(
	tags: Readonly<Record<string, unknown>>, version: string, stage: LifecycleStage,
): 'remove' | 'absent' {
	if (stage !== 'pre-alpha' || npmChannel('v' + version) !== 'prealpha') {
		throw new Error('Legacy npm alpha alias repair requires a certified pre-alpha release');
	}
	if (tags.latest !== version || tags.prealpha !== version) {
		throw new Error('The active pre-alpha and latest aliases do not match the certified npm package');
	}
	if (tags.alpha === undefined) return 'absent';
	if (tags.alpha !== historicalAlphaVersion) throw new Error('The npm alpha alias changed since the historical observation');
	return 'remove';
}

export function assertNpmRecoveryChannel(
	tags: Record<string, unknown>, version: string, channel: NpmChannel,
	sourceStage: LifecycleStage, protectedStage: LifecycleStage,
): void {
	if (sourceStage !== protectedStage || channel !== channelForStage(protectedStage)
		|| npmLatest(tags, version, channel, protectedStage) !== version) {
		throw new Error('npm recovery would change the active lifecycle channel to an older release');
	}
}

async function publicNpmTags(): Promise<Record<string, unknown>> {
	const response = await fetch(npmTagsUrl, {
		cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(npmRequestTimeout),
	});
	if (!response.ok) throw new Error('Could not read the public npm dist-tags (HTTP ' + response.status + ')');
	return await response.json() as Record<string, unknown>;
}

async function certifiedAlphaAliasAction(projectTag: string, commit: string, promotion: string, tsTag: string) {
	if (process.env.GITHUB_REPOSITORY !== repository || process.env.GITHUB_REF !== 'refs/heads/main'
		|| process.env.GITHUB_SHA !== commit || !/^v[0-9]+\.[0-9]+\.[0-9]+$/u.test(projectTag)
		|| !/^ts\/v[0-9]+\.[0-9]+\.[0-9]+$/u.test(tsTag) || !/^[1-9][0-9]*$/u.test(promotion)) {
		throw new Error('Legacy npm alpha alias repair requires the canonical exact pre-alpha promotion');
	}
	const source = verifyRegistryWorkflowSource(commit, 'ts', 'publish-npm.yml', 'publish-npm');
	if (!source.authorized || String(source.promotion) !== promotion) throw new Error('npm repair source is not authorized');
	const version = tsTag.slice('ts/v'.length);
	const manifest = JSON.parse(git(['show', commit + ':package.json'], ROOT)) as { version: string };
	const ledger = JSON.parse(git(['show', commit + ':releases/state.json'], ROOT)) as {
		versions: { ts: string };
		components: { ts: { releasedCommit: string } };
	};
	const annotatedTagCommit = (tag: string): string => {
		const ref = 'refs/tags/' + tag;
		if (git(['cat-file', '-t', ref], ROOT).trim() !== 'tag') throw new Error('npm repair requires an annotated release tag');
		return git(['rev-parse', ref + '^{commit}'], ROOT).trim();
	};
	if (projectTag !== 'v' + manifest.version || ledger.versions.ts !== version
		|| annotatedTagCommit(projectTag) !== commit || annotatedTagCommit(tsTag) !== ledger.components.ts.releasedCommit) {
		throw new Error('npm repair does not match the exact project and TypeScript release identities');
	}
	return historicAlphaAliasAction(await publicNpmTags(), version, lifecycleStageAt(commit, ROOT));
}

async function npmLatestUpdate(version: string, channel: string, commit: string): Promise<string> {
	const certifiedChannel = npmChannels.find((entry) => entry === channel);
	if (!certifiedChannel || !githubReleaseRevisionPattern.test(commit)) throw new Error('Expected the certified npm lifecycle channel and commit');
	const stage = lifecycleStageAt(commit, ROOT);
	if (channelForStage(stage) !== certifiedChannel || !acceptsNpmChannel(version, certifiedChannel)) {
		throw new Error('npm channel does not match the certified version and configured lifecycle');
	}
	const tags = await publicNpmTags();
	const selected = npmLatest(tags, version, certifiedChannel, stage);
	if (!selected) throw new Error('No eligible npm default for the configured lifecycle');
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

async function attachWorkerAssets(projectTag: string, commit: string, directory: string): Promise<void> {
	const manifest = await readNpmWorkerManifest(directory, commit, npmCoreVersionAt(commit));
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
	if (process.env.GITHUB_REPOSITORY !== repository) throw new Error('Worker attachment requires the canonical YamPdf repository');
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
type Request = (url: string, options: RequestInit) => Promise<Response>;
type Wait = (milliseconds: number, signal: AbortSignal) => Promise<void>;

async function npmVersionMatches(version: string, integrity: string, request: Request, signal: AbortSignal): Promise<boolean> {
	const response = await request(`${registry}/yampdf/${encodeURIComponent(version)}`, {
		cache: 'no-store', redirect: 'error', signal,
	});
	if (response.status === 200) {
		const record = await response.json() as { name?: string; version?: string; dist?: { integrity?: string } };
		if (record.name !== 'yampdf' || record.version !== version) throw new Error('Unexpected public npm package identity');
		if (record.dist?.integrity !== integrity) throw new Error('The registered yampdf version differs from the certified tarball');
		return true;
	}
	await response.body?.cancel();
	if (response.status === 404) return false;
	throw new Error(`Could not verify the npm version (HTTP ${response.status})`);
}

export async function npmRegistryAction(version: string, integrity: string, request: Request = fetch): Promise<RegistryAction> {
	const signal = AbortSignal.timeout(npmRequestTimeout);
	if (await npmVersionMatches(version, integrity, request, signal)) return 'existing';
	const nameResponse = await request(`${registry}/yampdf`, { cache: 'no-store', redirect: 'error', signal });
	await nameResponse.body?.cancel();
	if (nameResponse.status === 404) return 'bootstrap';
	if (nameResponse.ok) return 'publish';
	throw new Error(`Could not verify the npm package name (HTTP ${nameResponse.status})`);
}

async function confirmPublicNpmVersion(version: string, integrity: string, request: Request, wait: Wait): Promise<void> {
	const deadline = AbortSignal.timeout(npmConfirmationWindow);
	const attempts = Math.ceil(npmConfirmationWindow / npmConfirmationInterval);
	try {
		for (let attempt = 1; attempt <= attempts; attempt++) {
			const signal = AbortSignal.any([deadline, AbortSignal.timeout(npmRequestTimeout)]);
			if (await npmVersionMatches(version, integrity, request, signal)) return;
			if (attempt < attempts) await wait(npmConfirmationInterval, deadline);
		}
	} catch (error) {
		if (!deadline.aborted) throw error;
	}
	throw new Error(`npm did not confirm yampdf@${version} within five minutes. Retry the attachment job once that version is public.`);
}

async function readNpmCandidate(tsTag: string, commit: string, directory: string, sizeLimit = Infinity) {
	const prefix = 'ts/v';
	const version = tsTag.startsWith(prefix) ? tsTag.slice(prefix.length) : '';
	if (!tryParseVersion(version) || !githubReleaseRevisionPattern.test(commit)) throw new Error('Expected the certified TypeScript tag and commit');
	const filename = `yampdf-${version}.tgz`;
	const provenance = JSON.parse(await readFile(join(directory, 'provenance.json'), 'utf8')) as Record<string, unknown>;
	if (provenance.component !== 'ts' || provenance.commit !== commit || provenance.version !== version || provenance.tag !== tsTag) {
		throw new Error('The registry candidate provenance differs from the TypeScript release');
	}
	const archive = join(directory, filename);
	const info = await lstat(archive);
	if (!info.isFile()) throw new Error('Expected a regular release file for the certified yampdf tarball');
	if (info.size >= sizeLimit) throw new Error('A GitHub Release asset must be under 2 GiB');
	const receipt = await verifyRegistryReceipt(directory, { component: 'ts', commit, version },
		JSON.parse(await readFile(join(directory, 'receipt.json'), 'utf8')));
	const [artifact] = receipt.artifacts;
	if (receipt.artifacts.length !== 1 || artifact?.file !== filename) throw new Error('Expected the single certified yampdf tarball');
	const integrity = `sha512-${await hashFile(archive, 'sha512', 'base64')}`;
	return { archive, filename, version, integrity, sha256: artifact.sha256 };
}

async function planNpmPublish(tsTag: string, commit: string, directory: string) {
	const { archive, filename, version, integrity } = await readNpmCandidate(tsTag, commit, directory);
	const readMember = (name: string) => JSON.parse(execFileSync('tar', ['-xOf', archive, `package/${name}`], {
		encoding: 'utf8', maxBuffer: 64 * 1024, timeout: 10_000,
	}));
	const sdk = readMember('package.json') as { name?: string; version?: string; private?: boolean; repository?: { url?: string } };
	if (sdk.name !== 'yampdf' || sdk.version !== version || sdk.private
		|| sdk.repository?.url !== `git+https://github.com/${repository}.git`) {
		throw new Error('Invalid public SDK archive identity or trusted publishing repository');
	}
	const manifest = parseWorkerAssetManifest(readMember('dist/worker-assets.json'));
	verifyNpmWorkerManifestIdentity(manifest, commit, npmCoreVersionAt(commit));
	const stage = lifecycleStageAt(commit, ROOT);
	assertLiveReleaseStage(manifest.releaseTag.slice(1), stage);
	assertLiveReleaseStage(version, stage);
	const channel = npmChannel(manifest.releaseTag, stage);
	const action = await npmRegistryAction(version, integrity);
	return { action, filename, channel, version, integrity };
}

async function planNpmRecovery(tsTag: string, commit: string, directory: string, protectedCommit: string) {
	if (protectedCommit === commit || !githubReleaseRevisionPattern.test(protectedCommit)) {
		throw new Error('npm recovery requires a separate protected workflow revision');
	}
	const plan = await planNpmPublish(tsTag, commit, directory);
	if (plan.action !== 'publish') throw new Error('npm recovery requires a missing version of an existing package');
	assertNpmRecoveryChannel(await publicNpmTags(), plan.version, plan.channel, lifecycleStageAt(commit, ROOT), lifecycleStageAt(protectedCommit, ROOT));
	return plan;
}

async function stageNpmRecovery(tsTag: string, commit: string, output: string, run: string, attempt: string, protectedCommit: string) {
	const version = tsTag.startsWith('ts/v') ? tsTag.slice('ts/v'.length) : '';
	if (!tryParseVersion(version) || !/^[1-9]\d*$/u.test(run) || !/^[1-9]\d*$/u.test(attempt)) {
		throw new Error('Invalid npm recovery archive identity');
	}
	const name = `registry-candidate-${run}-${attempt}`;
	const archive = readRegistryWorkflowArchive(Number(run), name, commit);
	const temporary = await mkdtemp(join(dirname(output), 'npm-recovery-'));
	try {
		const zipPath = join(temporary, 'archive.zip');
		const directory = join(temporary, 'candidate');
		await writeFile(zipPath, archive.zip, { flag: 'wx', mode: 0o600 });
		const expected = [`yampdf-${version}.tgz`, 'SHA256SUMS', 'receipt.json', 'provenance.json'];
		const members = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8', timeout: 10_000, maxBuffer: 64 * 1024 }).trimEnd().split('\n');
		if (members.length !== expected.length || expected.some(file => !members.includes(file))) {
			throw new Error('Unexpected npm recovery artifact inventory');
		}
		await mkdir(directory, { mode: 0o700 });
		const actual = new Map<string, string>();
		for (const file of expected) {
			const bytes = execFileSync('unzip', ['-p', zipPath, file], { timeout: 10_000, maxBuffer: 8 * 1024 * 1024 });
			if (bytes.length === 0) throw new Error('An npm recovery artifact member is empty');
			if (file !== 'SHA256SUMS') actual.set(file, registryEvidenceSha256(bytes));
			await writeFile(join(directory, file), bytes, { flag: 'wx', mode: 0o600 });
		}
		const sums = (await readFile(join(directory, 'SHA256SUMS'), 'utf8')).trimEnd().split('\n');
		if (sums.length !== actual.size || [...actual].some(([file, sha]) => !sums.includes(`${sha}  ${file}`))) {
			throw new Error('npm recovery archive checksums disagree with its certified members');
		}
		const plan = await planNpmRecovery(tsTag, commit, directory, protectedCommit);
		await rename(directory, output);
		return { ...plan, artifact: { id: archive.id, name, sha256: archive.sha256 } };
	} finally {
		await rm(temporary, { recursive: true, force: true });
	}
}

export async function attachNpmAssets(
	tsTag: string, commit: string, directory: string, plannedIntegrity: string, token: string, request: Request = fetch,
	wait: Wait = (milliseconds, signal) => sleep(milliseconds, undefined, { signal }),
): Promise<void> {
	const candidate = await readNpmCandidate(tsTag, commit, directory, releaseAssetSizeLimit);
	if (candidate.integrity !== plannedIntegrity) throw new Error('Certified npm archive differs from the publication plan');
	await confirmPublicNpmVersion(candidate.version, candidate.integrity, request, wait);

	const repositoryPath = `/repos/${repository}`;
	const api = `https://api.github.com${repositoryPath}`;
	const githubJson = async <T>(url: string, body?: Blob): Promise<T> => {
		const response = await request(url, {
			method: body ? 'POST' : 'GET',
			body,
			headers: {
				Authorization: `Bearer ${token}`,
				Accept: 'application/vnd.github+json',
				...(body && { 'Content-Type': body.type }),
			},
			redirect: 'error',
			signal: AbortSignal.timeout(body ? 300_000 : 30_000),
		});
		if (!response.ok) {
			await response.body?.cancel();
			throw new Error(`GitHub release request failed (HTTP ${response.status})`);
		}
		return await response.json() as T;
	};
	const refName = `tags/${tsTag}`;
	const ref = await githubJson<{ ref: string; object: { type: string; sha: string } }>(
		`${api}/git/ref/${encodeURIComponent(refName)}`,
	);
	if (ref.ref !== `refs/${refName}` || ref.object.type !== 'tag' || !githubReleaseRevisionPattern.test(ref.object.sha)) {
		throw new Error('Expected the exact annotated TypeScript release tag on GitHub');
	}
	const annotated = await githubJson<{ sha: string; tag: string; object: { type: string; sha: string } }>(
		`${api}/git/tags/${ref.object.sha}`,
	);
	if (annotated.sha !== ref.object.sha || annotated.tag !== tsTag || annotated.object.type !== 'commit' || annotated.object.sha !== commit) {
		throw new Error('The TypeScript tag does not point to the certified main commit');
	}

	const release = await githubJson<{ id: number; tag_name: string; draft: boolean; immutable: boolean }>(
		`${api}/releases/tags/${encodeURIComponent(tsTag)}`,
	);
	if (!Number.isSafeInteger(release.id) || release.id <= 0 || release.tag_name !== tsTag || release.draft !== false) {
		throw new Error('Expected the certified public TypeScript GitHub release');
	}
	const assetPath = `/releases/${release.id}/assets`;
	const existing: ReleaseAsset[] = [];
	const pageSize = 100;
	for (let page = 1; ; page++) {
		const assets = await githubJson<ReleaseAsset[]>(`${api}${assetPath}?per_page=${pageSize}&page=${page}`);
		existing.push(...assets);
		if (existing.length > releaseAssetLimit) throw new Error('GitHub Release asset count exceeds 1000');
		if (assets.length < pageSize) break;
	}

	const checksum = releaseAssetChecksum(candidate.filename, candidate.sha256);
	const expected = new Map([
		[candidate.filename, candidate.sha256],
		[checksum.name, checksum.sha256],
	]);
	const missing = missingReleaseAssets(expected, existing);
	if (missing.length === 0) return;
	if (release.immutable !== false) throw new Error('The TypeScript release is immutable');
	if (existing.length + missing.length > releaseAssetLimit) throw new Error('GitHub Release asset count would exceed 1000');

	for (const name of missing) {
		const body = name === candidate.filename
			? Bun.file(candidate.archive, { type: 'application/octet-stream' })
			: new Blob([checksum.text], { type: 'text/plain' });
		const published = await githubJson<ReleaseAsset & { state: string; size: number }>(
			`https://uploads.github.com${repositoryPath}${assetPath}?name=${encodeURIComponent(name)}`, body,
		);
		if (published.name !== name || published.digest !== `sha256:${expected.get(name)}`
			|| published.state !== 'uploaded' || published.size !== body.size) {
			throw new Error(`GitHub returned an unexpected upload receipt for ${name}`);
		}
	}
}

if (import.meta.main) {
	const [command, tag, revision, path, ...extra] = process.argv.slice(2);
	if (command === 'attach' && tag && revision && path && extra.length === 0) {
		await attachWorkerAssets(tag, revision, resolve(path));
	} else if (command === 'attach-npm' && tag && revision && path && extra.length === 1 && extra[0]) {
		const token = process.env.GH_TOKEN;
		if (process.env.GITHUB_REPOSITORY !== repository || process.env.GITHUB_REF !== 'refs/heads/main'
			|| process.env.GITHUB_SHA !== revision || !token) {
			throw new Error('npm attachment requires the exact certified main workflow in the canonical YamPdf repository');
		}
		await attachNpmAssets(tag, revision, resolve(path), extra[0], token);
	} else if (command === 'attach-npm-recovery' && tag && revision && path && extra.length === 2 && extra[0] && extra[1]) {
		const [integrity, protectedCommit] = extra;
		const token = process.env.GH_TOKEN;
		if (process.env.GITHUB_REPOSITORY !== repository || process.env.GITHUB_REF !== 'refs/heads/main'
			|| process.env.GITHUB_SHA !== protectedCommit || revision === protectedCommit
			|| !githubReleaseRevisionPattern.test(protectedCommit) || !token) {
			throw new Error('npm recovery attachment requires the certified protected workflow in the canonical YamPdf repository');
		}
		await attachNpmAssets(tag, revision, resolve(path), integrity, token);
	} else if (command === 'stage-recovery' && tag && revision && path && extra.length === 3 && extra[0] && extra[1] && extra[2]) {
		console.log(JSON.stringify(await stageNpmRecovery(tag, revision, resolve(path), extra[0], extra[1], extra[2])));
	} else if (command === 'recovery-plan' && tag && revision && path && extra.length === 1 && extra[0]) {
		console.log(JSON.stringify(await planNpmRecovery(tag, revision, resolve(path), extra[0])));
	} else if (command === 'plan' && tag && revision && path && extra.length === 0) {
		console.log(JSON.stringify(await planNpmPublish(tag, revision, resolve(path))));
	} else if (command === 'latest' && tag && revision && path && extra.length === 0) {
		console.log(await npmLatestUpdate(tag, revision, path));
	} else if (command === 'legacy-alpha-action' && tag && revision && path && extra.length === 1 && extra[0]) {
		console.log(await certifiedAlphaAliasAction(tag, revision, path, extra[0]));
	} else if (command === '--help') {
		console.log('Usage: npm-release.script.ts attach PROJECT_TAG SHA WORKER_DIRECTORY | attach-npm TS_TAG SHA REGISTRY_CANDIDATE_DIRECTORY INTEGRITY | plan TS_TAG SHA REGISTRY_CANDIDATE_DIRECTORY | stage-recovery TS_TAG SHA OUTPUT RUN ATTEMPT PROTECTED_SHA | recovery-plan TS_TAG SHA REGISTRY_CANDIDATE_DIRECTORY PROTECTED_SHA | attach-npm-recovery TS_TAG SHA REGISTRY_CANDIDATE_DIRECTORY INTEGRITY PROTECTED_SHA | latest VERSION CHANNEL CERTIFIED_COMMIT | legacy-alpha-action PROJECT_TAG CERTIFIED_COMMIT PROMOTION TS_TAG');
	} else {
		throw new Error('Pass --help for the certified npm release commands');
	}
}
