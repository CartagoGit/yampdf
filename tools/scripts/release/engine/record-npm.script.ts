#!/usr/bin/env bun
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { npmChannel, npmLatest } from '../../package/npm-release.script.ts';
import { verifyRegistryReceipt } from '../../package/registry-candidate.script.ts';
import { git, ROOT } from './git.helper.ts';
import { compareVersions, tryParseVersion } from './version.helper.ts';

const repository = 'CartagoGit/yampdf';
const workflowPath = '.github/workflows/publish-npm.yml';
const publishStep = 'Publish the exact certified archive through npm trusted publishing';
const registry = 'https://registry.npmjs.org';
const sha = /^[a-f0-9]{40}$/u;
const maxArtifactBytes = 16 * 1024 * 1024;

type GithubRead = (path: string) => Buffer;
type RegistryRead = (url: string, options: RequestInit) => Promise<Response>;
const githubRead: GithubRead = (path) => {
	try {
		return execFileSync('gh', ['api', '--hostname', 'github.com', '--method', 'GET', `repos/${repository}/${path}`], {
			timeout: 30_000, maxBuffer: maxArtifactBytes, stdio: ['ignore', 'pipe', 'pipe'],
		});
	} catch {
		throw new Error(`Could not read GitHub Actions evidence at ${path}`);
	}
};

interface ReleaseRequest { projectTag: string; tsTag: string; run: number; attempt: number }
interface JobResult { name: string; status: string; conclusion: string; completed_at?: string }
interface WorkflowRun {
	id: number;
	run_attempt: number;
	event: string;
	status: string;
	conclusion: string;
	path: string;
	head_branch: string;
	head_sha: string;
	repository: { full_name: string };
	head_repository: { full_name: string };
}
interface WorkflowArtifact {
	id: number;
	name: string;
	digest: string;
	expired: boolean;
	workflow_run: { id: number; head_branch: string; head_sha: string };
}

function positiveId(id: number): boolean {
	return Number.isSafeInteger(id) && id > 0;
}

function taggedRelease({ projectTag, tsTag, run, attempt }: ReleaseRequest, root: string) {
	const version = tsTag.startsWith('ts/v') ? tsTag.slice(4) : '';
	const channel = npmChannel(projectTag);
	if (!tryParseVersion(version) || !positiveId(run) || !positiveId(attempt)) throw new Error('Expected the TypeScript tag, run ID and attempt');
	const tagCommit = (tag: string) => {
		const ref = `refs/tags/${tag}`;
		if (git(['cat-file', '-t', ref], root).trim() !== 'tag') throw new Error(`Expected annotated tag ${tag}`);
		return git(['rev-parse', '--verify', `${ref}^{commit}`], root).trim();
	};
	const commit = tagCommit(projectTag);
	if (!sha.test(commit) || tagCommit(tsTag) !== commit) throw new Error('Project and TypeScript tags must point at the same commit');
	git(['merge-base', '--is-ancestor', commit, 'refs/remotes/origin/main'], root);
	const ledger = JSON.parse(git(['show', `${commit}:releases/state.json`], root)) as { versions: { ts?: string } };
	if (ledger.versions.ts !== version) throw new Error('TypeScript tag version disagrees with the tagged release ledger');
	return { commit, version, channel };
}

function certifiedWorkflow({ run, attempt }: ReleaseRequest, commit: string, read: GithubRead) {
	const path = `actions/runs/${run}`;
	const attemptPath = `${path}/attempts/${attempt}`;
	const workflow = JSON.parse(read(attemptPath).toString()) as WorkflowRun;
	if (workflow.id !== run || workflow.run_attempt !== attempt || workflow.event !== 'workflow_dispatch'
		|| workflow.status !== 'completed' || workflow.conclusion !== 'success' || workflow.path !== workflowPath
		|| workflow.head_branch !== 'main' || workflow.head_sha !== commit
		|| workflow.repository?.full_name !== repository || workflow.head_repository?.full_name !== repository) {
		throw new Error('Expected a successful protected npm workflow attempt at the tagged main commit');
	}
	const jobs = JSON.parse(read(`${attemptPath}/jobs?per_page=100`).toString()) as { jobs: (JobResult & { steps: JobResult[] })[] };
	const publish = jobs.jobs.find(({ name }) => name === 'publish-npm');
	const step = publish?.steps.find(({ name }) => name === publishStep);
	if (publish?.status !== 'completed' || publish.conclusion !== 'success'
		|| step?.status !== 'completed' || step.conclusion !== 'success' || !step.completed_at
		|| !Number.isFinite(Date.parse(step.completed_at))) {
		throw new Error('The protected job must have successfully published the certified archive');
	}
	const { artifacts } = JSON.parse(read(`${path}/artifacts?per_page=100`).toString()) as { artifacts: WorkflowArtifact[] };
	const candidates = artifacts.filter(({ name }) => name === `registry-candidate-${run}-${attempt}`);
	const artifact = candidates[0];
	if (candidates.length !== 1 || !artifact || !positiveId(artifact.id) || artifact.expired !== false
		|| artifact.workflow_run?.id !== run || artifact.workflow_run.head_branch !== 'main' || artifact.workflow_run.head_sha !== commit) {
		throw new Error('Expected the registry candidate artifact from the exact npm workflow attempt');
	}
	const zip = read(`actions/artifacts/${artifact.id}/zip`);
	if (zip.length > maxArtifactBytes || artifact.digest !== `sha256:${digest(zip)}`) throw new Error('Registry candidate ZIP digest mismatch');
	return { zip, artifactId: artifact.id, artifactDigest: artifact.digest, publishedAt: step.completed_at };
}

function digest(bytes: Buffer): string {
	return createHash('sha256').update(bytes).digest('hex');
}

async function certifiedCandidate(zip: Buffer, release: ReturnType<typeof taggedRelease>, request: ReleaseRequest) {
	const { commit, version } = release;
	const filename = `yampdf-${version}.tgz`;
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-npm-receipt-'));
	try {
		const zipPath = join(directory, 'certified.zip');
		writeFileSync(zipPath, zip);
		const entries = ['provenance.json', 'receipt.json', filename];
		const unzip = (args: string[]) => execFileSync('unzip', args, { timeout: 10_000, maxBuffer: maxArtifactBytes });
		const members = unzip(['-Z1', zipPath]).toString().trimEnd().split('\n');
		if (members.length !== entries.length + 1 || ![...entries, 'SHA256SUMS'].every((name) => members.includes(name))) {
			throw new Error('Unexpected registry candidate ZIP contents');
		}
		const contents = entries.map((name) => unzip(['-p', zipPath, name]));
		const [provenanceBytes, receiptBytes, archive] = contents as [Buffer, Buffer, Buffer];
		const checksums = entries.map((name, index) => `${digest(contents[index]!)}  ${name}`).join('\n');
		if (unzip(['-p', zipPath, 'SHA256SUMS']).toString().trimEnd() !== checksums) throw new Error('Invalid registry candidate checksums');
		const provenance = JSON.parse(provenanceBytes.toString()) as Record<string, unknown>;
		const { pullRequest, certifiedCandidate } = provenance;
		if (provenance.schemaVersion !== 1 || provenance.component !== 'ts' || provenance.commit !== commit
			|| provenance.version !== version || provenance.tag !== request.tsTag || typeof pullRequest !== 'number'
			|| !positiveId(pullRequest) || typeof certifiedCandidate !== 'string' || !sha.test(certifiedCandidate)) {
			throw new Error('Registry candidate provenance disagrees with the tagged release');
		}
		writeFileSync(join(directory, filename), archive);
		const receipt = await verifyRegistryReceipt(directory, { component: 'ts', commit, version }, JSON.parse(receiptBytes.toString()));
		const [artifact] = receipt.artifacts;
		if (receipt.artifacts.length !== 1 || artifact?.file !== filename) throw new Error('Expected one certified yampdf SDK tarball');
		const integrity = `sha512-${createHash('sha512').update(archive).digest('base64')}`;
		return { archive, artifact, integrity, pullRequest, certifiedCandidate };
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
}

async function readRegistry(url: string, request: RegistryRead): Promise<Response> {
	return request(url, { method: 'GET', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20_000) });
}

async function publicPublication(release: ReturnType<typeof taggedRelease>, candidate: Awaited<ReturnType<typeof certifiedCandidate>>, request: RegistryRead) {
	const { version, channel } = release;
	const tarball = `${registry}/yampdf/-/${candidate.artifact.file}`;
	const record = await readRegistry(`${registry}/yampdf/${encodeURIComponent(version)}`, request);
	if (!record.ok) throw new Error(`Could not read the public npm version (HTTP ${record.status})`);
	const metadata = await record.json() as { name?: string; version?: string; dist?: { integrity?: string; tarball?: string } };
	if (metadata.name !== 'yampdf' || metadata.version !== version || metadata.dist?.integrity !== candidate.integrity
		|| metadata.dist.tarball !== tarball) throw new Error('Public npm metadata differs from the certified SDK');

	let response = await readRegistry(tarball, request);
	if (response.status === 404) {
		await response.body?.cancel();
		// The npm CDN can temporarily cache a 404 for a newly published tarball.
		response = await readRegistry(`${tarball}?yampdf-verification=${randomUUID()}`, request);
	}
	if (!response.ok || !response.body) throw new Error(`Could not download the public npm tarball (HTTP ${response.status})`);
	const reader = response.body.getReader();
	let offset = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			const next = offset + value.byteLength;
			if (next > candidate.archive.byteLength || !candidate.archive.subarray(offset, next).equals(value)) {
				throw new Error('Public npm tarball bytes differ from the certified SDK');
			}
			offset = next;
		}
	} finally {
		await reader.cancel();
	}
	if (offset !== candidate.archive.byteLength) throw new Error('Public npm tarball is incomplete');

	const tagsResponse = await readRegistry(`${registry}/-/package/yampdf/dist-tags`, request);
	if (!tagsResponse.ok) throw new Error(`Could not read public npm dist-tags (HTTP ${tagsResponse.status})`);
	const tags = await tagsResponse.json() as Record<string, unknown>;
	const channelVersion = tags[channel];
	if (typeof channelVersion !== 'string' || !tryParseVersion(channelVersion)
		|| compareVersions(channelVersion, version) < 0) {
		throw new Error(`Public npm ${channel} tag does not point at or beyond the certified SDK`);
	}
	const { latest } = tags;
	if (typeof latest !== 'string' || latest !== npmLatest(tags, channelVersion, channel)) {
		throw new Error('Public npm latest tag disagrees with the verified lifecycle channels');
	}
	return { tarball, channel, channelVersion, latest };
}

interface Ledger {
	published: Record<string, string>;
	components: { ts: { releasedVersion: string; releasedCommit: string; publishedVersion: string | null } };
	publicationReceipts?: Record<string, PublicationReceipt & {
		versions?: Record<string, PublicationReceipt>;
		channelObservation?: { channel: string; version: string; latest: string; observedAt: string };
	}>;
}

interface PublicationReceipt {
	version: string;
	commit: string;
	sha256: string;
	channel?: string;
	channelVersion?: string;
	latest?: string;
	[key: string]: unknown;
}

function recordReceipt(root: string, receipt: PublicationReceipt): boolean {
	const lockDirectory = join(root, '.cache', 'yampdf', 'locks');
	mkdirSync(lockDirectory, { recursive: true });
	const lockPath = join(lockDirectory, 'record-npm.lock');
	let fd: number;
	try {
		fd = openSync(lockPath, 'wx');
	} catch (error) {
		if (error instanceof Error && 'code' in error && error.code === 'EEXIST') {
			throw new Error(`The npm ledger lock is held at ${lockPath}`);
		}
		throw error;
	}
	try {
		writeFileSync(fd, `${process.pid}\n`);
		return updateLedger(join(root, 'releases/state.json'), receipt);
	} finally {
		closeSync(fd);
		rmSync(lockPath);
	}
}

function updateLedger(path: string, receipt: PublicationReceipt): boolean {
	const before = readFileSync(path, 'utf8');
	const ledger = JSON.parse(before) as Ledger;
	const component = ledger.components.ts;
	const previous = ledger.publicationReceipts?.ts;
	const existingVersions = previous?.versions ?? (previous?.version ? { [previous.version]: previous } : {});
	const releaseOrder = compareVersions(receipt.version, component.releasedVersion);
	if (releaseOrder > 0 || (releaseOrder === 0 && component.releasedCommit !== receipt.commit)) {
		throw new Error('The verified npm version must already have a matching Git release in the ledger');
	}
	const established = existingVersions[receipt.version];
	if (established && (established.commit !== receipt.commit || established.sha256 !== receipt.sha256)) {
		throw new Error('The verified npm receipt conflicts with the existing version');
	}
	const versions = { ...existingVersions, [receipt.version]: established ?? receipt };
	const channelOf = (value: PublicationReceipt): Parameters<typeof npmLatest>[2] | undefined => {
		if (value.channel && ['prealpha', 'alpha', 'beta', 'stable'].includes(value.channel)) return value.channel as Parameters<typeof npmLatest>[2];
		if (typeof value.projectTag === 'string') {
			try { return npmChannel(value.projectTag); } catch { return undefined; }
		}
		return undefined;
	};
	const verifiedByChannel = new Map<string, PublicationReceipt>();
	for (const candidate of Object.values(versions)) {
		const channel = channelOf(candidate);
		if (!channel) continue;
		const prior = verifiedByChannel.get(channel);
		if (!prior || compareVersions(candidate.version, prior.version) > 0) verifiedByChannel.set(channel, candidate);
	}
	const observedTags: Record<string, unknown> = {};
	for (const [channel, candidate] of verifiedByChannel) observedTags[channel] = candidate.version;
	const seed = [...verifiedByChannel.values()][0] ?? receipt;
	const selectedVersion = npmLatest(observedTags, seed.version, channelOf(seed) ?? 'prealpha');
	const nextCurrent = [...verifiedByChannel.values()].find((candidate) => candidate.version === selectedVersion)
		?? established ?? receipt;
	const priorObservation = previous?.channelObservation;
	const observedVersion = receipt.channelVersion ?? receipt.version;
	const observation = priorObservation && priorObservation.channel === (receipt.channel ?? 'unknown')
		&& (compareVersions(observedVersion, priorObservation.version) < 0
			|| (compareVersions(observedVersion, priorObservation.version) === 0 && priorObservation.latest === (receipt.latest ?? receipt.version)))
		? priorObservation
		: {
			channel: receipt.channel ?? 'unknown',
			version: observedVersion,
			latest: receipt.latest ?? receipt.version,
			observedAt: new Date().toISOString(),
		};
	ledger.published.ts = nextCurrent.version;
	component.publishedVersion = ledger.published.ts;
	ledger.publicationReceipts = { ...ledger.publicationReceipts, ts: { ...nextCurrent, versions, channelObservation: observation } };
	const after = `${JSON.stringify(ledger, null, 2)}\n`;
	if (after === before) return false;
	const pending = mkdtempSync(join(dirname(path), '.record-npm-'));
	try {
		const temporaryPath = join(pending, 'state.json');
		writeFileSync(temporaryPath, after);
		renameSync(temporaryPath, path);
	} finally {
		rmSync(pending, { recursive: true, force: true });
	}
	return true;
}

export async function recordNpmPublication(
	request: ReleaseRequest,
	{ root = ROOT, read = githubRead, fetchRegistry = fetch }: { root?: string; read?: GithubRead; fetchRegistry?: RegistryRead } = {},
): Promise<boolean> {
	const release = taggedRelease(request, root);
	const workflow = certifiedWorkflow(request, release.commit, read);
	const candidate = await certifiedCandidate(workflow.zip, release, request);
	const published = await publicPublication(release, candidate, fetchRegistry);
	return recordReceipt(root, {
		registry: 'npm', package: 'yampdf', version: release.version, commit: release.commit,
		projectTag: request.projectTag, componentTag: request.tsTag, pullRequest: candidate.pullRequest,
		certifiedCandidate: candidate.certifiedCandidate, ...candidate.artifact, integrity: candidate.integrity,
		...published, publishedAt: workflow.publishedAt,
		workflow: {
			repository, path: workflowPath, run: request.run, attempt: request.attempt,
			artifactId: workflow.artifactId, artifactDigest: workflow.artifactDigest,
		},
	});
}

if (import.meta.main) {
	try {
		const [projectTag, tsTag, run, attempt, ...extra] = process.argv.slice(2);
		if (!projectTag || !tsTag || !run || !attempt || extra.length || !/^[1-9]\d*$/u.test(run) || !/^[1-9]\d*$/u.test(attempt)) {
			throw new Error('Usage: record-npm.script.ts PROJECT_TAG TS_TAG WORKFLOW_RUN WORKFLOW_ATTEMPT');
		}
		const changed = await recordNpmPublication({ projectTag, tsTag, run: Number(run), attempt: Number(attempt) });
		console.log(changed ? `Recorded the verified npm receipt for ${tsTag}` : `Verified the existing npm receipt for ${tsTag}`);
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
}
