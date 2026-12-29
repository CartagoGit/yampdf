#!/usr/bin/env bun
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { lifecycleStageAt, type LifecycleStage } from './lifecycle.helper.ts';
import { acceptsNpmChannel, npmChannel, npmLatest } from '../../package/npm-release.script.ts';
import { verifyRegistryReceipt } from '../../package/registry-candidate.script.ts';
import { git, readFile, ROOT } from './git.helper.ts';
import { parseWorkerAssetManifest } from '../../../../libs/native/worker-assets.service.ts';
import { consumerRecord, readPublicConsumerReceipt, validatePublicConsumerReceipt, type PublicConsumerValidation } from '../../package/public-consumer-receipt.service.ts';
import { loadRegistryAt } from './registry.helper.ts';
import { compactReleaseCandidates } from '../../cache/release-candidate-cache.service.ts';
import { compareVersions, tryParseVersion } from './version.helper.ts';

const repository = 'CartagoGit/yampdf';
const workflowPath = '.github/workflows/publish-npm.yml';
const publishStep = 'Publish the exact certified archive through npm trusted publishing';
const attachmentJob = 'attach-npm-assets';
const attachmentStep = 'Archive the exact public npm tarball on the TypeScript release';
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

function validateNpmConsumer(proof: unknown, archive: Buffer, integrity: string, version: string, commit: string, root: string): PublicConsumerValidation {
	const producer = readFile(commit, 'tools/scripts/package/public-consumer-proof.script.ts', root);
	if (producer === null || consumerRecord(proof).producerSourceSha256 !== digest(Buffer.from(producer))) {
		throw new Error('Public consumer proof rejected: producer differs from the tagged source');
	}
	const manifest = execFileSync('tar', ['-xOzf', '-', 'package/dist/worker-assets.json'], {
		input: archive, encoding: 'utf8', timeout: 10_000, maxBuffer: 64 * 1024,
	});
	const worker = parseWorkerAssetManifest(JSON.parse(manifest));
	const core = loadRegistryAt(worker.revision, root)?.components.core;
	const pin = JSON.parse(core ? readFile(worker.revision, `${core.path}/toolchain/chrome-headless-shell.json`, root) ?? '{}' : '{}');
	const archiveSha256 = pin.targets?.['linux-x64-glibc']?.sha256;
	if (typeof pin.version !== 'string' || typeof archiveSha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(archiveSha256)
		|| pin.revoked?.includes(pin.version)) throw new Error('Public consumer browser pin unavailable');
	const evidence = validatePublicConsumerReceipt(proof, { kind: 'npm', version, commit, worker,
		engine: { version: pin.version, archiveSha256 }, npmIntegrity: integrity, exactConstraint: false });
	if (evidence.protocol !== 'public-installed-default-render-v1') throw new Error('Current ordinary npm consumer protocol required');
	return evidence;
}
interface JobResult { name: string; status: string; conclusion: string; started_at?: string; completed_at?: string }
interface WorkflowJob extends JobResult {
	id: number;
	run_id: number;
	run_attempt: number;
	head_branch: string;
	head_sha: string;
	steps: JobResult[];
}
interface WorkflowJobs { total_count: number; jobs: WorkflowJob[] }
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
	if (!projectTag.startsWith('v') || !tryParseVersion(projectTag.slice(1))) throw new Error('Expected a project version tag');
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
	const channel = npmChannel(projectTag, lifecycleStageAt(commit, root));
	if (!acceptsNpmChannel(version, channel)) throw new Error('The TypeScript version disagrees with the tagged lifecycle');
	return { commit, version, channel };
}

function matchesWorkflow(workflow: WorkflowRun, run: number, attempt: number, commit: string): boolean {
	return workflow.id === run && workflow.run_attempt === attempt && workflow.event === 'workflow_dispatch'
		&& workflow.status === 'completed' && workflow.path === workflowPath
		&& workflow.head_branch === 'main' && workflow.head_sha === commit
		&& workflow.repository?.full_name === repository && workflow.head_repository?.full_name === repository;
}

function namedJobResult<Result extends JobResult>(results: readonly Result[], name: string): Result | undefined {
	const matches = results.filter((result) => result.name === name);
	return matches.length === 1 ? matches[0] : undefined;
}

function successfulPublisher({ jobs }: WorkflowJobs) {
	const job = namedJobResult(jobs, 'publish-npm');
	const step = job && namedJobResult(job.steps, publishStep);
	if (job?.status !== 'completed' || job.conclusion !== 'success'
		|| step?.status !== 'completed' || step.conclusion !== 'success' || !step.completed_at
		|| !Number.isFinite(Date.parse(step.completed_at))) {
		throw new Error('The protected job must have successfully published the certified archive');
	}
	return { job, step, publishedAt: step.completed_at };
}

function checkedJobPage({ total_count: totalCount, jobs }: WorkflowJobs, run: number, attempt: number, commit: string) {
	const byName = new Map(jobs.map((job) => [job.name, job]));
	if (totalCount !== jobs.length || byName.size !== jobs.length || jobs.some((job) =>
		!positiveId(job.id) || job.run_id !== run || job.run_attempt !== attempt || job.head_branch !== 'main'
		|| job.head_sha !== commit || job.status !== 'completed')) {
		throw new Error('Expected complete job evidence for the protected npm workflow attempt');
	}
	return byName;
}

function executionWindow(result: JobResult) {
	const start = Date.parse(result.started_at ?? '');
	const end = Date.parse(result.completed_at ?? '');
	return Number.isFinite(start) && start <= end ? { start, end } : undefined;
}

function sameExecution(original: JobResult, replay: JobResult): boolean {
	return executionWindow(original) !== undefined
		&& replay.started_at === original.started_at && replay.completed_at === original.completed_at;
}

function attachmentEvidence(job: WorkflowJob | undefined, conclusion: 'failure' | 'success') {
	if (!job || job.conclusion !== conclusion) return undefined;
	const step = namedJobResult(job.steps, attachmentStep);
	if (step?.status !== 'completed' || step.conclusion !== conclusion) return undefined;
	const jobTime = executionWindow(job);
	const stepTime = executionWindow(step);
	if (jobTime && stepTime && jobTime.start <= stepTime.start && stepTime.end <= jobTime.end) return jobTime;
	return undefined;
}

function recoveredAttachmentAttempt(
	{ run, attempt }: ReleaseRequest, commit: string, original: WorkflowJobs,
	publisher: ReturnType<typeof successfulPublisher>, read: GithubRead,
): number {
	const initialJobs = checkedJobPage(original, run, attempt, commit);
	const initialAttachment = attachmentEvidence(initialJobs.get(attachmentJob), 'failure');
	if (!initialAttachment || Array.from(initialJobs.values()).some(({ name, conclusion }) =>
		name !== attachmentJob && conclusion !== 'success' && conclusion !== 'skipped')) {
		throw new Error('Only failure of the npm release attachment can be recovered');
	}
	const path = `actions/runs/${run}`;
	const retry = JSON.parse(read(path).toString()) as WorkflowRun;
	const laterAttempt = retry.run_attempt;
	if (!positiveId(laterAttempt) || laterAttempt <= attempt || !matchesWorkflow(retry, run, laterAttempt, commit)
		|| retry.conclusion !== 'success') {
		throw new Error('Expected a later successful attempt of the same protected npm workflow');
	}
	const retryPage = JSON.parse(read(`${path}/attempts/${laterAttempt}/jobs?per_page=100`).toString()) as WorkflowJobs;
	const retryJobs = checkedJobPage(retryPage, run, laterAttempt, commit);
	const retryAttachment = attachmentEvidence(retryJobs.get(attachmentJob), 'success');
	if (!retryAttachment || retryAttachment.start < initialAttachment.end) {
		throw new Error('The later attempt must have archived the exact public npm tarball');
	}
	const replayedPublisher = successfulPublisher(retryPage);
	if (!sameExecution(publisher.job, replayedPublisher.job) || !sameExecution(publisher.step, replayedPublisher.step)) {
		throw new Error('The later attempt must not repeat the successful npm publication');
	}
	if (retryJobs.size !== initialJobs.size || Array.from(initialJobs.values()).some((job) => {
		if (job.name === attachmentJob) return false;
		const replay = retryJobs.get(job.name);
		return !replay || replay.conclusion !== job.conclusion || (job.conclusion === 'success' && !sameExecution(job, replay));
	})) {
		throw new Error('The later npm workflow must only retry the release attachment');
	}
	return laterAttempt;
}

function certifiedWorkflow(request: ReleaseRequest, commit: string, read: GithubRead) {
	const { run, attempt } = request;
	const path = `actions/runs/${run}`;
	const attemptPath = `${path}/attempts/${attempt}`;
	const workflow = JSON.parse(read(attemptPath).toString()) as WorkflowRun;
	if (!matchesWorkflow(workflow, run, attempt, commit) || (workflow.conclusion !== 'success' && workflow.conclusion !== 'failure')) {
		throw new Error('Expected a completed protected npm workflow attempt at the tagged main commit');
	}
	const jobs = JSON.parse(read(`${attemptPath}/jobs?per_page=100`).toString()) as WorkflowJobs;
	const publisher = successfulPublisher(jobs);
	const attachmentAttempt = workflow.conclusion === 'failure' ? recoveredAttachmentAttempt(request, commit, jobs, publisher, read) : undefined;
	const { artifacts } = JSON.parse(read(`${path}/artifacts?per_page=100`).toString()) as { artifacts: WorkflowArtifact[] };
	const candidates = artifacts.filter(({ name }) => name === `registry-candidate-${run}-${attempt}`);
	const artifact = candidates[0];
	if (candidates.length !== 1 || !artifact || !positiveId(artifact.id) || artifact.expired !== false
		|| artifact.workflow_run?.id !== run || artifact.workflow_run.head_branch !== 'main' || artifact.workflow_run.head_sha !== commit) {
		throw new Error('Expected the registry candidate artifact from the exact npm workflow attempt');
	}
	const zip = read(`actions/artifacts/${artifact.id}/zip`);
	if (zip.length > maxArtifactBytes || artifact.digest !== `sha256:${digest(zip)}`) throw new Error('Registry candidate ZIP digest mismatch');
	return { zip, artifactId: artifact.id, artifactDigest: artifact.digest, publishedAt: publisher.publishedAt, attachmentAttempt };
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

async function publicPublication(release: ReturnType<typeof taggedRelease>, candidate: Awaited<ReturnType<typeof certifiedCandidate>>, request: RegistryRead, stage: LifecycleStage) {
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
		|| !acceptsNpmChannel(channelVersion, channel) || compareVersions(channelVersion, version) < 0) {
		throw new Error(`Public npm ${channel} tag does not point at or beyond the certified SDK`);
	}
	const { latest } = tags;
	if (typeof latest !== 'string' || latest !== npmLatest(tags, channelVersion, channel, stage)) {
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
	publicDefaultConsumer?: PublicConsumerValidation;
	channel?: string;
	channelVersion?: string;
	latest?: string;
	[key: string]: unknown;
}

function recordReceipt(root: string, receipt: PublicationReceipt, stage: LifecycleStage): boolean {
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
		return updateLedger(join(root, 'releases/state.json'), receipt, stage);
	} finally {
		closeSync(fd);
		rmSync(lockPath);
	}
}

function updateLedger(path: string, receipt: PublicationReceipt, stage: LifecycleStage): boolean {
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
	const recorded = established && !established.publicDefaultConsumer && receipt.publicDefaultConsumer
		? { ...established, publicDefaultConsumer: receipt.publicDefaultConsumer } : established ?? receipt;
	const versions = { ...existingVersions, [receipt.version]: recorded };
	const channelOf = (value: PublicationReceipt): Parameters<typeof npmLatest>[2] | undefined => {
		if (!tryParseVersion(value.version)) return undefined;
		const channel = value.channel ?? npmChannel(`v${value.version}`);
		if (!acceptsNpmChannel(value.version, channel)) return undefined;
		if (typeof value.projectTag === 'string'
			&& (!value.projectTag.startsWith('v') || !acceptsNpmChannel(value.projectTag.slice(1), channel))) return undefined;
		return channel;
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
	const selectedVersion = npmLatest(observedTags, seed.version, channelOf(seed) ?? 'prealpha', stage);
	const nextCurrent = [...verifiedByChannel.values()].find((candidate) => candidate.version === selectedVersion);
	if (!nextCurrent) throw new Error('No verified npm publication is eligible for the configured lifecycle');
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
	{ root = ROOT, read = githubRead, fetchRegistry = fetch, consumerProof }: {
		root?: string; read?: GithubRead; fetchRegistry?: RegistryRead; consumerProof?: unknown;
	} = {},
): Promise<boolean> {
	const release = taggedRelease(request, root);
	const workflow = certifiedWorkflow(request, release.commit, read);
	const candidate = await certifiedCandidate(workflow.zip, release, request);
	const stage = lifecycleStageAt('HEAD', root);
	const published = await publicPublication(release, candidate, fetchRegistry, stage);
	const publicDefaultConsumer = consumerProof === undefined ? undefined
		: validateNpmConsumer(consumerProof, candidate.archive, candidate.integrity, release.version, release.commit, root);
	const changed = recordReceipt(root, {
		registry: 'npm', package: 'yampdf', version: release.version, commit: release.commit,
		projectTag: request.projectTag, componentTag: request.tsTag, pullRequest: candidate.pullRequest,
		certifiedCandidate: candidate.certifiedCandidate, ...candidate.artifact, integrity: candidate.integrity,
		...published, publishedAt: workflow.publishedAt,
		...(publicDefaultConsumer ? { publicDefaultConsumer } : {}),
		workflow: {
			repository, path: workflowPath, run: request.run, attempt: request.attempt,
			artifactId: workflow.artifactId, artifactDigest: workflow.artifactDigest,
			...(workflow.attachmentAttempt === undefined ? {} : { attachmentAttempt: workflow.attachmentAttempt }),
		},
	}, stage);
	compactReleaseCandidates(root, git(['rev-parse', 'HEAD'], root).trim());
	return changed;
}

if (import.meta.main) {
	try {
		const [projectTag, tsTag, run, attempt, proofArg, ...extra] = process.argv.slice(2);
		const proofPrefix = '--consumer-proof=';
		const proofPath = proofArg?.startsWith(proofPrefix) ? proofArg.slice(proofPrefix.length) : undefined;
		if (!projectTag || !tsTag || !run || !attempt || extra.length || (proofArg !== undefined && !proofPath) || !/^[1-9]\d*$/u.test(run) || !/^[1-9]\d*$/u.test(attempt)) {
			throw new Error('Usage: record-npm.script.ts PROJECT_TAG TS_TAG WORKFLOW_RUN WORKFLOW_ATTEMPT [--consumer-proof=PATH]');
		}
		const changed = await recordNpmPublication({ projectTag, tsTag, run: Number(run), attempt: Number(attempt) },
			{ consumerProof: proofPath ? readPublicConsumerReceipt(proofPath) : undefined });
		console.log(changed ? `Recorded the verified npm receipt for ${tsTag}` : `Verified the existing npm receipt for ${tsTag}`);
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
}
