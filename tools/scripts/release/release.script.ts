#!/usr/bin/env bun
// Guarded Git release flow. A separate main-only workflow owns npm publication.
// Promotion and rehydration use the configured Delendai routes; tags are
// pushed only after the exact promotion and certification have been verified.
import { assertLiveReleaseStage, lifecycleStageFromPolicy } from './engine/lifecycle.helper.ts';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { SURFACES } from '../ci/certification.script.ts';
import { decodeCertificationAudit } from '../ci/certification.service.ts';
import { compareVersions, tryParseVersion } from './engine/version.helper.ts';
import { configuredRubyPublicationScope, RUBY_BOOTSTRAP_TAG, rubyVersionAtComponentTag } from '../package/ruby-publication-scope.service.ts';
import { updatePromotionCache } from '../cache/promotion-cache.service.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const SHA = /^[a-f0-9]{40}$/u;

export interface CommandResult {
	readonly status: number | null;
	readonly stdout: string;
	readonly stderr: string;
}
export type CommandRunner = (command: string, args: readonly string[], cwd?: string) => CommandResult;
type PromotionCacheObserver = (event: Parameters<typeof updatePromotionCache>[1]) => void;

const systemRunner: CommandRunner = (command, args, cwd = ROOT) => {
	const result = spawnSync(command, [...args], { cwd, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
	return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? String(result.error ?? '') };
};

function invoke(runner: CommandRunner, command: string, args: readonly string[]): string {
	const result = runner(command, args);
	if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed: ${result.stderr.trim() || result.stdout.trim()}`);
	return result.stdout.trim();
}

function fetchOriginTags(runner: CommandRunner): void {
	const args = ['fetch', 'origin', '--tags'];
	try {
		invoke(runner, 'git', args);
	} catch (error) {
		const trackingRefRace = /error: cannot lock ref 'refs\/remotes\/origin\/(?:main|develop)': is at [a-f0-9]{40} but expected [a-f0-9]{40}(?:\r?\n|$)/u;
		if (!(error instanceof Error) || !trackingRefRace.test(error.message)) throw error;
		// A separate fetch won the local ref update. Re-read before checking the release identity.
		invoke(runner, 'git', args);
	}
}

function parseJson<T>(raw: string, label: string): T {
	try { return JSON.parse(raw) as T; }
	catch { throw new Error(`${label} did not return valid JSON`); }
}

export interface CertificationRecord {
	readonly candidateSha: string;
	readonly covered: boolean;
	readonly surfaces: readonly { readonly name: string; readonly covered: boolean }[];
}

const CERTIFICATION_SURFACES = SURFACES.map(({ name }) => name).sort();

export function assertCertification(raw: string, expectedSha: string): CertificationRecord {
	return assertCertificationSurfaces(raw, expectedSha, CERTIFICATION_SURFACES);
}

function assertCertificationSurfaces(raw: string, expectedSha: string, expectedSurfaces: readonly string[]): CertificationRecord {
	const parsed = parseJson<unknown>(raw, 'CI certification artifact');
	const record = typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
		&& [2, 3].includes((parsed as Record<string, unknown>).version as number)
		? decodeCertificationAudit(parsed) as unknown as CertificationRecord
		: parsed as CertificationRecord;
	const actualSurfaces = Array.isArray(record.surfaces) ? record.surfaces.map((surface) => surface.name).sort() : [];
	if (record.candidateSha !== expectedSha || record.covered !== true || !Array.isArray(record.surfaces)
		|| actualSurfaces.length !== expectedSurfaces.length
		|| new Set(actualSurfaces).size !== actualSurfaces.length
		|| actualSurfaces.some((name, index) => name !== expectedSurfaces[index])
		|| record.surfaces.some((surface) => surface.covered !== true)) {
		throw new Error(`CI certification does not cover exact candidate ${expectedSha}`);
	}
	return record;
}

export interface CheckRecord {
	readonly name: string;
	readonly state: string;
	readonly workflow?: string;
	readonly link?: string;
}

const consumerAdmissions = [
	['public-npm-consumer.yml', 'public-consumer', 'admit-public-receipt', "needs.admit-public-receipt.outputs.release_tag != ''"],
	['github-packages.yml', 'mirror', 'select', "needs.select.outputs.channels != '[]'"],
	['package-downloads.yml', 'collect', 'versions', "needs.versions.outputs.changed == 'true'"],
] as const;

function admittedConsumerSkip(check: CheckRecord, checks: readonly CheckRecord[]): boolean {
	const run = (item: CheckRecord) => item.link?.match(/^https:\/\/github\.com\/CartagoGit\/yampdf\/actions\/runs\/([0-9]+)\/job\/[0-9]+$/u)?.[1];
	const runId = run(check);
	if (!runId) return false;
	return consumerAdmissions.some(([file, jobId, admission, condition]) => {
		const workflow = Bun.YAML.parse(readFileSync(join(ROOT, '.github/workflows', file), 'utf8')) as {
			name: string;
			jobs: Record<string, { name?: string; needs?: string; if?: string }>;
		};
		const job = workflow.jobs[jobId];
		if (!job || !workflow.jobs[admission] || check.workflow !== workflow.name || check.name !== (job.name ?? jobId)
			|| job.needs !== admission || job.if !== condition) return false;
		return checks.some((item) => item.workflow === workflow.name && item.name === admission
			&& item.state === 'SUCCESS' && item.link !== check.link && run(item) === runId);
	});
}

function conditionalCertificationCheckNames(): ReadonlySet<string> {
	const workflow = Bun.YAML.parse(readFileSync(join(ROOT, '.github/workflows/pr.yml'), 'utf8')) as {
		readonly jobs: Readonly<Record<string, { readonly if?: string; readonly name?: string }>>;
	};
	const names = new Set<string>();
	for (const surface of SURFACES) {
		for (const jobId of surface.requiredJobNames) {
			const job = workflow.jobs[jobId];
			if (!job?.if) continue;
			names.add(job.name ?? jobId);
			if ('workflowJobNames' in surface) {
				for (const name of surface.workflowJobNames) names.add(name);
			}
		}
	}
	return names;
}

export function assertGreenChecks(checks: readonly CheckRecord[]): void {
	if (!Array.isArray(checks) || checks.length === 0) throw new Error('Release PR has no check results');
	const normalized = checks.map((check) => ({ ...check, state: check.state.toUpperCase() }));
	for (const name of ['ci', 'gate']) {
		if (!normalized.some((check) => check.name === name && check.state === 'SUCCESS')) {
			throw new Error(`Release PR requires a successful ${name} check`);
		}
	}
	const allowedSkipped = conditionalCertificationCheckNames();
	for (const check of normalized) {
		if (check.state === 'SUCCESS') continue;
		if (['SKIPPING', 'SKIPPED'].includes(check.state) && (allowedSkipped.has(check.name) || admittedConsumerSkip(check, normalized))) continue;
		throw new Error(`Release PR check ${check.name} is ${check.state}`);
	}
}

export interface Promotion {
	readonly number: number;
	readonly state: string;
	readonly baseRefName: string;
	readonly headRefName: string;
	readonly headRefOid: string;
	readonly mergeCommit?: { readonly oid: string } | null;
}

export interface PullRequestWorkflowRun {
	readonly databaseId: number;
	readonly attempt: number;
	readonly event: string;
	readonly workflowName: string;
	readonly headBranch: string;
	readonly headSha: string;
	readonly status: string;
	readonly conclusion: string;
}

export function assertExactPullRequestRun(runs: readonly PullRequestWorkflowRun[], pr: Promotion): PullRequestWorkflowRun {
	const matches = runs.filter((run) => ['pr', 'pr.yml'].includes(run.workflowName.toLowerCase())
		&& run.event === 'pull_request' && run.headBranch === 'develop' && run.headSha === pr.headRefOid)
		.sort((left, right) => right.databaseId - left.databaseId);
	const exact = matches[0];
	if (!exact || exact.status !== 'completed' || exact.conclusion !== 'success') {
		throw new Error(`No successful pr.yml pull_request run is associated with PR #${pr.number} and exact head ${pr.headRefOid}`);
	}
	return exact;
}

export function assertMergedPromotion(pr: Promotion, candidateSha: string, mainSha: string): void {
	if (pr.state !== 'MERGED' || pr.baseRefName !== 'main' || pr.headRefName !== 'develop'
		|| pr.headRefOid !== candidateSha || pr.mergeCommit?.oid !== mainSha) {
		throw new Error('Release PR is not the exact merged develop candidate on main');
	}
}

export function assertSameTree(candidateTree: string, mergeTree: string): void {
	if (!SHA.test(candidateTree) || !SHA.test(mergeTree) || candidateTree !== mergeTree) {
		throw new Error('Main merge tree differs from the exact certified develop candidate tree');
	}
}

function assertVersion(version: string): void {
	if (!tryParseVersion(version)) throw new Error(`Invalid release version: ${version}`);
}

function findFiles(directory: string): string[] {
	return readdirSync(directory).flatMap((name) => {
		const path = join(directory, name);
		return statSync(path).isDirectory() ? findFiles(path) : [path];
	});
}

export function verifyHostedCertification(runner: CommandRunner, candidateSha: string): void {
	verifyCertification(runner, candidateSha, CERTIFICATION_SURFACES);
}

// Historical package consumers reach this function only after verifying the tag,
// merged promotion and exact tree. Check the original workflow's scope, never an
// expected surface set inferred from the received receipt.
export function verifyTaggedCandidateCertification(runner: CommandRunner, candidateSha: string): void {
	if (!SHA.test(candidateSha)) throw new Error('Invalid tagged certification candidate');
	const source = invoke(runner, 'git', ['show', `${candidateSha}:.github/workflows/pr.yml`]);
	const workflow = Bun.YAML.parse(source) as { jobs?: Record<string, { needs?: readonly string[] }> } | null;
	const jobs = workflow?.jobs;
	const ciNeeds = jobs?.ci?.needs;
	if (!jobs?.gate || !Array.isArray(ciNeeds)) throw new Error('Invalid tagged candidate certification workflow');
	const docsJobs = SURFACES.find(({ name }) => name === 'docs')!.requiredJobNames;
	const docsDeclared = docsJobs.some((job) => Object.hasOwn(jobs, job) || ciNeeds.includes(job));
	if (docsDeclared && !docsJobs.every((job) => Object.hasOwn(jobs, job) && ciNeeds.includes(job))) {
		throw new Error('Tagged candidate does not require the declared Docs certification jobs');
	}
	const expected = docsDeclared ? CERTIFICATION_SURFACES : CERTIFICATION_SURFACES.filter((name) => name !== 'docs');
	verifyCertification(runner, candidateSha, expected);
}

function verifyCertification(runner: CommandRunner, candidateSha: string, expectedSurfaces: readonly string[]): void {
	const runs = parseJson<Array<{
		databaseId: number; attempt: number; headSha: string; event: string;
		status: string; conclusion: string; workflowName: string;
	}>>(invoke(runner, 'gh', ['run', 'list', '--workflow', 'pr.yml', '--branch', 'develop', '--commit', candidateSha,
		'--event', 'push', '--limit', '20', '--json', 'databaseId,attempt,headSha,event,status,conclusion,workflowName']), 'GitHub run list');
	const candidates = runs.filter((run) => run.headSha === candidateSha && run.event === 'push'
		&& ['pr', 'pr.yml'].includes(run.workflowName.toLowerCase()) && run.status === 'completed' && run.conclusion === 'success')
		.sort((a, b) => b.databaseId - a.databaseId);
	const run = candidates[0];
	if (!run || !Number.isSafeInteger(run.databaseId) || !Number.isSafeInteger(run.attempt)) {
		throw new Error(`No successful develop CI run certifies exact candidate ${candidateSha}`);
	}
	const details = parseJson<{
		headSha: string; event: string; status: string; conclusion: string;
		jobs: readonly { name: string; conclusion: string }[];
	}>(invoke(runner, 'gh', ['run', 'view', String(run.databaseId), '--attempt', String(run.attempt),
		'--json', 'headSha,event,status,conclusion,jobs']), 'GitHub run details');
	if (details.headSha !== candidateSha || details.event !== 'push' || details.status !== 'completed'
		|| details.conclusion !== 'success'
		|| !['ci', 'gate'].every((name) => details.jobs.filter((job) => job.name === name && job.conclusion === 'success').length === 1)) {
		throw new Error(`CI run ${run.databaseId} is not a successful exact-candidate certification`);
	}
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-release-cert-'));
	try {
		for (const version of [3, 2, 1]) {
			try {
				invoke(runner, 'gh', ['run', 'download', String(run.databaseId),
					'--name', `yampdf-certification-v${version}-${run.attempt}`, '--dir', directory]);
				break;
			} catch (error) {
				if (version === 1 || !(error instanceof Error) || !/(?:no|could not find|not found).{0,80}artifacts?/iu.test(error.message)) throw error;
			}
		}
		const artifact = findFiles(directory).find((path) => path.endsWith('yampdf-certification.json'));
		if (!artifact) throw new Error('CI certification artifact does not contain yampdf-certification.json');
		assertCertificationSurfaces(readFileSync(artifact, 'utf8'), candidateSha, expectedSurfaces);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
}

function assertCleanDevelopCandidate(runner: CommandRunner): string {
	const branch = invoke(runner, 'git', ['branch', '--show-current']);
	if (branch !== 'develop') throw new Error(`Run promotion from the develop checkout (current branch: ${branch})`);
	if (invoke(runner, 'git', ['status', '--porcelain']).length > 0) throw new Error('Release candidate checkout must be clean');
	const head = invoke(runner, 'git', ['rev-parse', 'HEAD']);
	const remote = invoke(runner, 'git', ['rev-parse', 'origin/develop']);
	if (!SHA.test(head) || head !== remote) throw new Error('Local develop must equal exact origin/develop before promotion');
	return head;
}

export function releasePlan(runner: CommandRunner, candidateSha: string, prerelease?: 'alpha' | 'beta'): { version: string; blockers: readonly unknown[] } {
	const plan = parseJson<{
		target: string; blockers: readonly unknown[]; project?: { nextVersion?: string };
	}>(invoke(runner, 'bun', ['tools/scripts/release/engine/plan.script.ts', '--json', ...(prerelease ? [`--prerelease=${prerelease}`] : [])]), 'Release Engine plan');
	if (plan.target !== candidateSha || !Array.isArray(plan.blockers) || plan.blockers.length > 0
		|| !plan.project?.nextVersion) throw new Error('Release Engine plan is blocked or does not target the exact candidate');
	assertVersion(plan.project.nextVersion);
	return { version: plan.project.nextVersion, blockers: plan.blockers };
}

function findOpenPromotion(runner: CommandRunner): Promotion[] {
	return parseJson<Promotion[]>(invoke(runner, 'gh', ['pr', 'list', '--base', 'main', '--head', 'develop', '--state', 'open',
		'--json', 'number,state,baseRefName,headRefName,headRefOid,mergeCommit']), 'Open release PR list');
}

function openPromotion(runner: CommandRunner, candidateSha: string, version: string): void {
	const existing = findOpenPromotion(runner);
	if (existing.length > 1) throw new Error('More than one open develop-to-main promotion exists');
	if (existing.length === 1) {
		if (existing[0]!.headRefOid !== candidateSha) throw new Error('Open release PR does not match the certified develop candidate');
		console.log(`Release PR #${existing[0]!.number} already promotes exact candidate ${candidateSha} (v${version}).`);
		return;
	}
	const promotion = runner('delendai', ['release', 'promote', 'main']);
	if (promotion.status !== 0) {
		const reason = `${promotion.stdout}\n${promotion.stderr}`.replaceAll('`', '').toLowerCase();
		if (!reason.includes('main declares no promotedfrom in development.branches.rules.')) {
			throw new Error(`Delendai release promotion failed: ${promotion.stderr.trim() || promotion.stdout.trim()}`);
		}
		// This guarded fallback still opens only the already certified, exact
		// develop head. It never merges the PR or bypasses its check gate.
		invoke(runner, 'gh', ['pr', 'create', '--base', 'main', '--head', 'develop', '--title', `release: v${version}`,
			'--body', `Validated Git-only release v${version}. Candidate: ${candidateSha}. Merge only after exact PR checks pass.`]);
	}
	const opened = findOpenPromotion(runner);
	if (opened.length !== 1 || opened[0]!.headRefOid !== candidateSha) {
		throw new Error('Delendai promotion did not open exactly one PR for the certified candidate');
	}
	console.log(`Opened Delendai release promotion PR #${opened[0]!.number} for v${version} at ${candidateSha}.`);
}

function open(runner: CommandRunner, requestedVersion?: string, prerelease?: 'alpha' | 'beta', observeCache?: PromotionCacheObserver): void {
	fetchOriginTags(runner);
	const candidateSha = assertCleanDevelopCandidate(runner);
	observeCache?.({ action: 'open', candidate: candidateSha });
	invoke(runner, 'delendai', ['validate']);
	const plan = releasePlan(runner, candidateSha, prerelease);
	if (requestedVersion && requestedVersion !== plan.version) {
		throw new Error(`Requested v${requestedVersion} disagrees with Release Engine v${plan.version}`);
	}
	const stage = lifecycleStageFromPolicy(invoke(runner, 'git', ['show', `${candidateSha}:releases/policy.json`]));
	assertLiveReleaseStage(plan.version, stage);
	if (componentVersionAt(runner, candidateSha) !== plan.version) {
		throw new Error(`package.json must be mechanically prepared for v${plan.version}`);
	}
	if (stage !== 'pre-alpha') {
		invoke(runner, 'bun', ['tools/scripts/release/engine/alpha-distribution-check.script.ts', candidateSha]);
	}
	verifyHostedCertification(runner, candidateSha);
	openPromotion(runner, candidateSha, plan.version);
}

function allPromotions(runner: CommandRunner): Promotion[] {
	return parseJson<Promotion[]>(invoke(runner, 'gh', ['pr', 'list', '--base', 'main', '--head', 'develop', '--state', 'merged',
		'--limit', '100', '--json', 'number,state,baseRefName,headRefName,headRefOid,mergeCommit']), 'Merged release PR list');
}

function componentVersionAt(runner: CommandRunner, sha: string): string {
	const raw = invoke(runner, 'git', ['show', `${sha}:package.json`]);
	const manifest = parseJson<{ version?: string }>(raw, 'candidate package.json');
	if (!manifest.version) throw new Error('Release candidate has no project version');
	assertVersion(manifest.version);
	return manifest.version;
}

function getMergedPromotion(runner: CommandRunner, version: string): Promotion {
	const matching = allPromotions(runner).filter((pr) => {
		if (pr.baseRefName !== 'main' || pr.headRefName !== 'develop' || !SHA.test(pr.headRefOid)) return false;
		try { return componentVersionAt(runner, pr.headRefOid) === version; }
		catch { return false; }
	});
	if (matching.length !== 1) throw new Error(`Expected exactly one merged develop-to-main PR for v${version}`);
	return matching[0]!;
}

interface ReleaseLedgerAtMain {
	readonly components?: Readonly<Record<string, { readonly releasedVersion?: string; readonly releasedCommit?: string }>>;
	readonly versions?: Readonly<Record<string, string>>;
	readonly lastRelease?: { readonly revision?: string; readonly versions?: Readonly<Record<string, string>> };
	readonly publicationReceipts?: Readonly<Record<string, { readonly version?: string; readonly kind?: string }>>;
}

interface NpmWorkflowRun {
	readonly databaseId: number;
	readonly attempt: number;
	readonly headSha: string;
	readonly status: string;
	readonly conclusion: string | null;
	readonly url: string;
	readonly createdAt: string;
}

/** A published release has exactly one source commit; never infer a run from a nearby release. */
function exactNpmRuns(runner: CommandRunner, mainSha: string): NpmWorkflowRun[] {
	const runs = parseJson<NpmWorkflowRun[]>(invoke(runner, 'gh', ['run', 'list', '--workflow', 'publish-npm.yml',
		'--branch', 'main', '--event', 'workflow_dispatch', '--commit', mainSha, '--limit', '50',
		'--json', 'databaseId,attempt,headSha,status,conclusion,url,createdAt']), 'Exact npm workflow runs');
	if (!Array.isArray(runs) || runs.length >= 50 || runs.some(run => run.headSha !== mainSha
		|| !Number.isSafeInteger(run.databaseId) || run.databaseId < 1 || !Number.isSafeInteger(run.attempt) || run.attempt < 1
		|| typeof run.status !== 'string')) throw new Error('Unable to identify a bounded exact npm dispatch history');
	return runs;
}

function exactRemoteTagTarget(runner: CommandRunner, tag: string, expectedSha: string): void {
	const output = invoke(runner, 'git', ['ls-remote', '--tags', 'origin', `refs/tags/${tag}`, `refs/tags/${tag}^{}`]);
	const refs = output.split('\n').filter(Boolean).map((line) => {
		const [sha, name] = line.split('\t');
		return { sha, name };
	});
	const tagRefs = refs.filter((ref) => ref.name === `refs/tags/${tag}`);
	const peeledRefs = refs.filter((ref) => ref.name === `refs/tags/${tag}^{}`);
	const [tagRef] = tagRefs;
	const [peeledRef] = peeledRefs;
	if (refs.length !== 2 || tagRefs.length !== 1 || peeledRefs.length !== 1
		|| !tagRef?.sha || !peeledRef?.sha || tagRef.sha === peeledRef.sha || peeledRef.sha !== expectedSha) {
		throw new Error(`Remote ${tag} must be an annotated tag whose peeled target is exact main commit ${expectedSha}`);
	}
}

export function dispatchNpmRelease(
	runner: CommandRunner,
	mainSha: string,
	projectVersion: string,
	promotionNumber: number,
	retry?: readonly NpmWorkflowRun[],
): boolean {
	assertVersion(projectVersion);
	if (!SHA.test(mainSha) || !Number.isSafeInteger(promotionNumber) || promotionNumber < 1) {
		throw new Error('npm publication dispatch requires the exact main commit and promotion number');
	}
	const workflow = invoke(runner, 'git', ['ls-tree', '--name-only', mainSha, '--', '.github/workflows/publish-npm.yml']);
	if (!workflow.split('\n').includes('.github/workflows/publish-npm.yml')) {
		console.log(`No publish-npm.yml exists at historical main commit ${mainSha}; skipping npm dispatch.`);
		return false;
	}
	const ledger = parseJson<ReleaseLedgerAtMain>(invoke(runner, 'git', ['show', `${mainSha}:releases/state.json`]), 'Release ledger at main merge');
	const tsVersion = ledger.versions?.ts;
	if (!tsVersion) {
		console.log(`Main commit ${mainSha} has no TypeScript component version; skipping npm dispatch.`);
		return false;
	}
	assertVersion(tsVersion);
	if (tsVersion === ledger.lastRelease?.versions?.ts) {
		console.log(`TypeScript ${tsVersion} did not change in project v${projectVersion}; skipping npm dispatch.`);
		return false;
	}
	const liveMainOutput = invoke(runner, 'git', ['ls-remote', '--heads', 'origin', 'refs/heads/main']);
	const mainRefs = liveMainOutput.split('\n').filter(Boolean).map((line) => {
		const [sha, ref] = line.split('\t');
		return { sha, ref };
	}).filter((ref) => ref.ref === 'refs/heads/main');
	const liveMain = mainRefs.length === 1 ? mainRefs[0]!.sha : undefined;
	if (liveMain !== mainSha) throw new Error(`npm publication dispatch requires origin/main at exact tagged commit ${mainSha}`);
	exactRemoteTagTarget(runner, `ts/v${tsVersion}`, mainSha);
	const existing = exactNpmRuns(runner, mainSha);
	if (existing.length && !retry) {
		console.log(`Existing exact npm dispatch for ts/v${tsVersion}: ${existing.map(run => `${run.databaseId} (${run.status})`).join(', ')}. Use release npm-status to observe it.`);
		return true;
	}
	if (retry && (!existing.length || existing.length !== retry.length || existing.some(run =>
		!retry.some(observed => observed.databaseId === run.databaseId && observed.attempt === run.attempt
			&& observed.status === run.status && observed.conclusion === run.conclusion)))) {
		throw new Error('The exact npm dispatch history changed; inspect it again before retrying');
	}
	const output = invoke(runner, 'gh', ['workflow', 'run', 'publish-npm.yml', '--ref', 'main', '-f', `project_tag=v${projectVersion}`,
		'-f', `ts_tag=ts/v${tsVersion}`, '-f', `promotion=${promotionNumber}`]);
	const runUrl = /https:\/\/github\.com\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\/actions\/runs\/\d+/u.exec(output)?.[0];
	console.log(`Dispatched publish-npm.yml for v${projectVersion} / ts/v${tsVersion} from promotion #${promotionNumber}.${runUrl ? ` ${runUrl}` : ' Run identity is discoverable with release npm-status.'}`);
	return true;
}

type NpmRegistryRead = (url: string, options: RequestInit) => Promise<Response>;

async function observeNpmVersion(version: string, read: NpmRegistryRead) {
	const response = await read(`https://registry.npmjs.org/yampdf/${encodeURIComponent(version)}`, {
		redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(15_000),
		headers: { accept: 'application/json', 'cache-control': 'no-cache' },
	});
	if (response.status === 404) { await response.body?.cancel(); return { status: 'absent' } as const; }
	if (response.status !== 200 || !response.body) throw new Error('Live npm version metadata is unavailable');
	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let bytes = 0;
	try {
		for (;;) {
			const chunk = await reader.read();
			if (chunk.done) break;
			bytes += chunk.value.length;
			if (bytes > 1024 * 1024) throw new Error('Live npm version metadata exceeds the byte limit');
			chunks.push(chunk.value);
		}
	} finally { await reader.cancel().catch(() => undefined); }
	const metadata = parseJson<{ name?: string; version?: string; gitHead?: string; dist?: { integrity?: string } }>(Buffer.concat(chunks).toString('utf8'), 'Live npm version metadata');
	if (metadata.name !== 'yampdf' || metadata.version !== version || !metadata.dist?.integrity) throw new Error('Live npm version metadata has a different identity');
	return { status: 'present', integrity: metadata.dist.integrity, gitHead: metadata.gitHead ?? null } as const;
}

/** Observing an accepted dispatch is read-only. Registry presence alone is not a verified receipt. */
export async function inspectNpmPublication(runner: CommandRunner, projectVersion: string, read: NpmRegistryRead = fetch) {
	assertVersion(projectVersion);
	fetchOriginTags(runner);
	const pr = getMergedPromotion(runner, projectVersion);
	const mainSha = pr.mergeCommit?.oid;
	if (!mainSha || !SHA.test(mainSha)) throw new Error('Merged release PR has no exact main commit');
	exactRemoteTagTarget(runner, `v${projectVersion}`, mainSha);
	const ledger = parseJson<ReleaseLedgerAtMain>(invoke(runner, 'git', ['show', `${mainSha}:releases/state.json`]), 'Release ledger at main merge');
	const tsVersion = ledger.versions?.ts;
	if (!tsVersion || tsVersion === ledger.lastRelease?.versions?.ts) throw new Error('This project release has no new npm component tag');
	assertVersion(tsVersion);
	exactRemoteTagTarget(runner, `ts/v${tsVersion}`, mainSha);
	const runs = exactNpmRuns(runner, mainSha).map(run => {
		const snapshot = parseJson<{ headSha: string; status: string; conclusion: string | null; jobs: unknown[] }>(invoke(runner, 'gh', ['run', 'view', String(run.databaseId), '--attempt', String(run.attempt), '--json', 'headSha,status,conclusion,jobs']), 'Exact npm workflow snapshot');
		if (snapshot.headSha !== mainSha || !Array.isArray(snapshot.jobs)) throw new Error('npm workflow snapshot has a different identity');
		return { ...run, status: snapshot.status, conclusion: snapshot.conclusion, jobs: snapshot.jobs.length,
			consistent: snapshot.status === run.status && snapshot.conclusion === run.conclusion };
	});
	const registry = await observeNpmVersion(tsVersion, read).catch(() => ({ status: 'unavailable' } as const));
	const current = parseJson<{ publicationReceipts?: { ts?: { versions?: Record<string, { commit?: string; integrity?: string }> } } }>(invoke(runner, 'git', ['show', 'HEAD:releases/state.json']), 'Current release ledger');
	const receipt = current.publicationReceipts?.ts?.versions?.[tsVersion];
	const verified = registry.status === 'present' && receipt?.commit === mainSha && receipt.integrity === registry.integrity
		&& (registry.gitHead === null || registry.gitHead === mainSha);
	return { projectTag: `v${projectVersion}`, componentTag: `ts/v${tsVersion}`, promotion: pr.number, mainSha, registry, verified, runs };
}

async function retryNpmPublication(runner: CommandRunner, projectVersion: string, read: NpmRegistryRead): Promise<void> {
	const observed = await inspectNpmPublication(runner, projectVersion, read);
	if (observed.registry.status !== 'absent' || !observed.runs.length || observed.runs.some(run => !run.consistent || run.status !== 'completed'
		|| !['failure', 'cancelled', 'timed_out', 'startup_failure', 'stale'].includes(run.conclusion ?? ''))) {
		throw new Error('Safe npm retry requires consistent terminal failures and a currently absent public version');
	}
	// Repeat the exact main/tag and workflow-state checks immediately before dispatch.
	dispatchNpmRelease(runner, observed.mainSha, projectVersion, observed.promotion, observed.runs);
}

interface HistoricalNpmJob {
	readonly name: string;
	readonly status: string;
	readonly conclusion: string | null;
	readonly head_sha: string;
	readonly run_id: number;
	readonly run_attempt: number;
	readonly steps: readonly unknown[];
}

export function assertNpmRecoveryBeforeRegistry(
	jobs: readonly HistoricalNpmJob[], run: number, attempt: number, source: string,
): boolean {
	const publish = jobs.filter(job => job.name === 'publish-npm');
	const archive = jobs.filter(job => job.name === 'attach-npm-assets');
	const proof = jobs.filter(job => job.name === 'packaged-preview-proof / package-execution');
	if (jobs.some(job => job.head_sha !== source || job.run_id !== run || job.run_attempt !== attempt || job.status !== 'completed')
		|| publish.length !== 1 || archive.length !== 1 || proof.length !== 1
		|| !['failure', 'cancelled', 'timed_out', 'skipped'].includes(proof[0]!.conclusion ?? '')
		|| ![...publish, ...archive].every(job => job.conclusion === 'skipped' && Array.isArray(job.steps) && job.steps.length === 0)) {
		throw new Error('npm recovery requires conclusive evidence that no earlier registry write was possible');
	}
	const candidate = jobs.filter(job => job.name === 'registry-candidate / stage-candidate');
	return candidate.length === 1 && candidate[0]!.conclusion === 'success';
}

/** Read-only recovery admission. It never dispatches or mutates a public release. */
export async function inspectHistoricalNpmRecovery(
	runner: CommandRunner, projectVersion: string, workflowCommit: string, read: NpmRegistryRead = fetch,
) {
	const observed = await inspectNpmPublication(runner, projectVersion, read);
	if (observed.registry.status !== 'absent' || observed.runs.length === 0 || observed.runs.length > 8
		|| observed.runs.some(run => !run.consistent || run.status !== 'completed' || run.attempt > 5
			|| !['failure', 'cancelled', 'timed_out'].includes(run.conclusion ?? ''))) {
		throw new Error('npm recovery requires a publicly absent version and a bounded terminal original dispatch history');
	}
	if (!SHA.test(workflowCommit) || workflowCommit === observed.mainSha
		|| runner('git', ['merge-base', '--is-ancestor', observed.mainSha, workflowCommit]).status !== 0) {
		throw new Error('npm recovery requires a later protected workflow commit');
	}
	const protectedWorkflow = verifyRegistryWorkflowSource(workflowCommit, 'ts', 'publish-npm.yml', 'publish-npm', runner);
	if (!protectedWorkflow.authorized) throw new Error('The protected workflow is not authorized to publish npm');
	const originalPromotion = getMergedPromotion(runner, projectVersion);
	assertMergedPromotion(originalPromotion, originalPromotion.headRefOid, observed.mainSha);
	if (originalPromotion.number !== observed.promotion) throw new Error('Original npm recovery promotion changed');
	assertSameTree(invoke(runner, 'git', ['rev-parse', `${originalPromotion.headRefOid}^{tree}`]),
		invoke(runner, 'git', ['rev-parse', `${observed.mainSha}^{tree}`]));
	verifyPrChecks(runner, originalPromotion);
	verifyTaggedCandidateCertification(runner, originalPromotion.headRefOid);
	const confirmed = [];
	for (const run of observed.runs) {
		const resource = `repos/CartagoGit/yampdf/actions/runs/${run.databaseId}`;
		const hosted = parseJson<{
			id: number; run_attempt: number; head_sha: string; head_branch: string; event: string;
			path: string; status: string; conclusion: string; repository: { full_name: string }; head_repository: { full_name: string };
		}>(invoke(runner, 'gh', ['api', '--method', 'GET', resource]), 'Original npm workflow run');
		if (hosted.id !== run.databaseId || hosted.run_attempt !== run.attempt || hosted.head_sha !== observed.mainSha
			|| hosted.head_branch !== 'main' || hosted.event !== 'workflow_dispatch' || hosted.status !== 'completed'
			|| hosted.conclusion !== run.conclusion || !/^\.github\/workflows\/publish-npm\.yml(?:@(?:refs\/heads\/)?main)?$/u.test(hosted.path)
			|| hosted.repository?.full_name !== 'CartagoGit/yampdf' || hosted.head_repository?.full_name !== 'CartagoGit/yampdf') {
			throw new Error('Original npm workflow changed or does not match the canonical dispatch');
		}
		for (let attempt = 1; attempt <= run.attempt; attempt++) {
			const audit = parseJson<{ total_count: number; jobs: HistoricalNpmJob[] }>(
				invoke(runner, 'gh', ['api', '--method', 'GET', `${resource}/attempts/${attempt}/jobs?per_page=100`]),
				'Original npm workflow job evidence');
			if (!Array.isArray(audit.jobs) || audit.total_count !== audit.jobs.length || audit.total_count > 100) {
				throw new Error('Original npm workflow job inventory is incomplete');
			}
			const candidateReady = assertNpmRecoveryBeforeRegistry(audit.jobs, run.databaseId, attempt, observed.mainSha);
			confirmed.push({ run: run.databaseId, attempt, candidateReady });
		}
	}
	return { projectTag: observed.projectTag, componentTag: observed.componentTag, source: observed.mainSha,
		promotion: observed.promotion, workflowCommit, workflowPromotion: protectedWorkflow.promotion, confirmed };
}

async function dispatchHistoricalNpmRecovery(runner: CommandRunner, projectVersion: string, workflowCommit: string, read: NpmRegistryRead): Promise<void> {
	const plan = await inspectHistoricalNpmRecovery(runner, projectVersion, workflowCommit, read);
	const workflow = Bun.YAML.parse(invoke(runner, 'git', ['show', `${workflowCommit}:.github/workflows/publish-npm.yml`])) as {
		on?: { workflow_dispatch?: { inputs?: Record<string, { type?: string }> } };
	} | null;
	if (workflow?.on?.workflow_dispatch?.inputs?.recover_unpublished?.type !== 'boolean'
		|| workflow.on.workflow_dispatch.inputs.recovery_workflow?.type !== 'string') {
		throw new Error('The certified main workflow does not support historical npm recovery');
	}
	const output = invoke(runner, 'gh', ['workflow', 'run', 'publish-npm.yml', '--ref', 'main',
		'-f', `project_tag=${plan.projectTag}`, '-f', `ts_tag=${plan.componentTag}`, '-f', `promotion=${plan.promotion}`,
		'-f', 'recover_unpublished=true', '-f', `recovery_workflow=${plan.workflowCommit}`]);
	console.log(output || `Requested protected npm recovery for ${plan.componentTag}.`);
}

function previewProofFingerprint(runner: CommandRunner, commit: string): string | undefined {
	const result = runner('bun', ['tools/scripts/package/preview-sdk-proof.script.ts', `--fingerprint-commit=${commit}`]);
	const digest = result.stdout.trim();
	if (result.status !== 0 || !/^sha256:[a-f0-9]{64}$/u.test(digest)) return undefined;
	return digest;
}

function retainedPreviewProof(runner: CommandRunner, mainSha: string, digest: string): number | undefined {
	for (const workflow of ['preview-sdk-proof.yml', 'publish-npm.yml']) {
		const listed = runner('gh', ['run', 'list', '--workflow', workflow, '--branch', 'main', '--status', 'success', '--limit', '8',
			'--json', 'databaseId,attempt,headSha']);
		if (listed.status !== 0) continue;
		const runs = parseJson<Array<{ databaseId: number; attempt: number; headSha: string }>>(listed.stdout, 'Hosted Preview proof runs');
		for (const run of runs) {
			if (!Number.isSafeInteger(run.databaseId) || !Number.isSafeInteger(run.attempt) || !SHA.test(run.headSha)
				|| run.headSha === mainSha || runner('git', ['merge-base', '--is-ancestor', run.headSha, mainSha]).status !== 0) continue;
			const directory = mkdtempSync(join(tmpdir(), 'yampdf-retained-preview-'));
			try {
				const downloaded = runner('gh', ['run', 'download', String(run.databaseId), '--name',
					`preview-sdk-proof-${run.databaseId}-${run.attempt}`, '--dir', directory]);
				if (downloaded.status !== 0) continue;
				const receipts = findFiles(directory).filter((file) => basename(file) === 'proof-receipt.json');
				const rehearsals = findFiles(directory).filter((file) => basename(file) === 'project-rehearsal.json');
				if (receipts.length !== 1 || rehearsals.length !== 1) continue;
				const checked = runner('bun', ['tools/scripts/package/preview-sdk-proof.script.ts', `--check-evidence=${receipts[0]}`,
					`--expected-rehearsal=${rehearsals[0]}`, `--expected-digest=${digest}`,
					`--expected-commit=${run.headSha}`, `--expected-run=${run.databaseId}`]);
				if (checked.status === 0) return run.databaseId;
			} finally {
				rmSync(directory, { recursive: true, force: true });
			}
		}
	}
	return undefined;
}

function previewProofRequired(runner: CommandRunner, mainSha: string): boolean {
	const ledger = parseJson<ReleaseLedgerAtMain>(invoke(runner, 'git', ['show', `${mainSha}:releases/state.json`]), 'Release ledger at main merge');
	const previous = ledger.lastRelease?.revision;
	if (!previous || !SHA.test(previous) || previous === mainSha) return true;
	const expected = previewProofFingerprint(runner, mainSha);
	if (!expected || expected !== previewProofFingerprint(runner, previous)) return true;
	const retained = retainedPreviewProof(runner, mainSha, expected);
	if (retained) console.log(`Retained matching packaged Preview evidence from Actions run ${retained}.`);
	return retained === undefined;
}

export function dispatchPreviewProof(
	runner: CommandRunner,
	mainSha: string,
	projectVersion: string,
	promotionNumber: number,
): boolean {
	assertVersion(projectVersion);
	if (!SHA.test(mainSha) || !Number.isSafeInteger(promotionNumber) || promotionNumber < 1) {
		throw new Error('Preview proof dispatch requires the exact main commit and promotion number');
	}
	const path = '.github/workflows/preview-sdk-proof.yml';
	const workflow = runner('git', ['show', `${mainSha}:${path}`]);
	if (workflow.status !== 0) return false;
	const definition = Bun.YAML.parse(workflow.stdout) as {
		on?: { workflow_dispatch?: { inputs?: Record<string, { type?: string }> } };
	} | null;
	if (definition?.on?.workflow_dispatch?.inputs?.build_worker_proof?.type !== 'boolean'
		|| !previewProofRequired(runner, mainSha)) return false;
	const liveMainOutput = invoke(runner, 'git', ['ls-remote', '--heads', 'origin', 'refs/heads/main']);
	const liveMain = liveMainOutput.split('\n').map((line) => line.split('\t')).find(([, ref]) => ref === 'refs/heads/main')?.[0];
	if (liveMain !== mainSha) throw new Error(`Preview proof dispatch requires origin/main at exact main commit ${mainSha}`);
	exactRemoteTagTarget(runner, `v${projectVersion}`, mainSha);
	invoke(runner, 'gh', ['workflow', 'run', 'preview-sdk-proof.yml', '--ref', 'main', '-f', `project_tag=v${projectVersion}`, '-f', `promotion=${promotionNumber}`, '-f', 'build_worker_proof=true']);
	console.log(`Dispatched packaged Preview proof for v${projectVersion} from promotion #${promotionNumber}.`);
	return true;
}

export function verifyPrChecks(runner: CommandRunner, pr: Promotion): void {
	const checks = parseJson<CheckRecord[]>(invoke(runner, 'gh', ['pr', 'checks', String(pr.number),
		'--json', 'name,state,link,workflow']), `PR #${pr.number} check results`);
	assertGreenChecks(checks);
	const runIds = new Set(checks.flatMap((check) => {
		const match = check.link?.match(/\/actions\/runs\/(\d+)\/job\//u);
		return match ? [Number(match[1])] : [];
	}));
	if (runIds.size === 0) throw new Error(`PR #${pr.number} checks do not link to an Actions run`);
	const runs = parseJson<PullRequestWorkflowRun[]>(invoke(runner, 'gh', [
		'run', 'list', '--workflow', 'pr.yml', '--event', 'pull_request', '--branch', 'develop',
		'--commit', pr.headRefOid, '--json', 'databaseId,attempt,workflowName,headBranch,headSha,event,status,conclusion',
	]), `PR #${pr.number} linked workflow runs`);
	const exact = assertExactPullRequestRun(runs.filter((run) => runIds.has(run.databaseId)), pr);
	const exactDetails = parseJson<{ jobs: readonly { name: string; conclusion: string }[] }>(invoke(runner, 'gh', [
		'run', 'view', String(exact.databaseId), '--attempt', String(exact.attempt), '--json', 'jobs',
	]), `PR #${pr.number} workflow jobs`);
	if (!['ci', 'gate'].every((name) => exactDetails.jobs.filter((job) => job.name === name && job.conclusion === 'success').length === 1)) {
		throw new Error(`PR #${pr.number} pr.yml did not certify exact head ${pr.headRefOid}`);
	}
}

/** Independently bind registry workflow source to the current exact certified main merge. */
export function verifyRegistryWorkflowSource(commit: string, component: string, workflow: string, environment: string, runner: CommandRunner = systemRunner) {
	if (!SHA.test(commit) || !/^[a-z0-9-]+\.yml$/u.test(workflow) || !/^[a-z0-9-]+$/u.test(component) || !/^[a-z0-9-]+$/u.test(environment)) throw new Error('Invalid registry authority identity');
	if (invoke(runner, 'git', ['rev-parse', 'HEAD']) !== commit || invoke(runner, 'git', ['status', '--porcelain', '--untracked-files=no']) !== '') throw new Error('Workflow source is modified or differs from exact requested main');
	if (invoke(runner, 'git', ['ls-remote', '--heads', 'origin', 'refs/heads/main']) !== `${commit}\trefs/heads/main`) throw new Error('Workflow main changed before publication');
	const path = `.github/workflows/${workflow}`;
	if (invoke(runner, 'git', ['ls-tree', '--name-only', commit, '--', path]) !== path) throw new Error('Certified main lacks registry workflow');
	const catalog = parseJson<{publishers?: Record<string, {workflow?: string; environment?: string; registryWriteAuthorized?: boolean}>}>(invoke(runner, 'git', ['show', `${commit}:releases/distribution.json`]), 'Registry authority catalog');
	const publisher = catalog.publishers?.[component];
	if (publisher?.workflow !== workflow || publisher.environment !== environment) throw new Error('Publisher identity differs from approved policy');
	const associated = parseJson<Array<{number: number; base?: {ref: string}; head?: {ref: string}; merge_commit_sha: string; merged_at?: string}>>(invoke(runner, 'gh', ['api', '--method', 'GET', `repos/CartagoGit/yampdf/commits/${commit}/pulls`]), 'Registry source promotions');
	if (!Array.isArray(associated) || associated.length > 100) throw new Error('Unbounded workflow promotion list');
	const matches = associated.filter(value => value.base?.ref === 'main' && value.head?.ref === 'develop' && value.merge_commit_sha === commit && value.merged_at);
	if (matches.length !== 1 || !Number.isSafeInteger(matches[0]!.number) || matches[0]!.number < 1) throw new Error('Workflow source lacks one exact merged promotion');
	const promotion = parseJson<Promotion>(invoke(runner, 'gh', ['pr', 'view', String(matches[0]!.number), '--json', 'number,state,baseRefName,headRefName,headRefOid,mergeCommit']), 'Registry source promotion');
	assertMergedPromotion(promotion, promotion.headRefOid, commit);
	assertSameTree(invoke(runner, 'git', ['rev-parse', `${promotion.headRefOid}^{tree}`]), invoke(runner, 'git', ['rev-parse', `${commit}^{tree}`]));
	verifyPrChecks(runner, promotion);
	verifyTaggedCandidateCertification(runner, promotion.headRefOid);
	return {commit, promotion: promotion.number, certifiedCandidate: promotion.headRefOid, authorized: publisher.registryWriteAuthorized === true};
}

interface RegistryDispatch {
	component: 'python' | 'core' | 'dotnet' | 'java' | 'ruby';
	workflow: string;
	environment: string;
	label: string;
	receiptKind: string;
	requiredSourcePaths?: readonly string[];
	mode: (priorVerified: boolean) => string;
}

/** A late NuGet index entry can still belong to an earlier trusted submission. */
function nugetSubmissionMayHaveStarted(runner: CommandRunner, runId: number): boolean {
	if (!Number.isSafeInteger(runId) || runId <= 0) throw new Error('NuGet original workflow run identity unavailable');
	const base = `repos/CartagoGit/yampdf/actions/runs/${runId}`;
	const artifacts = parseJson<{ total_count: number; artifacts: { name: string; workflow_run?: { id: number } }[] }>(
		invoke(runner, 'gh', ['api', '--method', 'GET', `${base}/artifacts?per_page=100`]), 'NuGet original submission artifacts');
	if (!Array.isArray(artifacts.artifacts) || artifacts.total_count !== artifacts.artifacts.length || artifacts.total_count > 100) {
		throw new Error('NuGet original submission artifact inventory unavailable');
	}
	const receiptPattern = new RegExp(`^nuget-submission-${runId}-[1-9]\\d*$`, 'u');
	if (artifacts.artifacts.some(item => receiptPattern.test(item.name) && item.workflow_run?.id === runId)) return true;
	const jobs = parseJson<{ total_count: number; jobs: { name: string; steps?: { name: string; conclusion?: string; started_at?: string }[] }[] }>(
		invoke(runner, 'gh', ['api', '--method', 'GET', `${base}/jobs?filter=all&per_page=100`]), 'NuGet original workflow jobs');
	if (!Array.isArray(jobs.jobs) || jobs.total_count !== jobs.jobs.length || jobs.total_count > 100) {
		throw new Error('NuGet original workflow job inventory unavailable');
	}
	return jobs.jobs.filter(job => job.name === 'publish').some(job => {
		const publishStep = job.steps?.find(step => step.name === 'Publish exact admitted package or verify matching existing signed bytes');
		return !publishStep || (Boolean(publishStep.started_at) && publishStep.conclusion !== 'skipped');
	});
}

/** The gem embeds its source SHA. Its first exact grant can be certified in a later release. */
function rubyDispatchSource(runner: CommandRunner, mainSha: string, ledger: ReleaseLedgerAtMain, catalog: unknown, tag: string) {
	const scope = configuredRubyPublicationScope(catalog, tag);
	const version = ledger.versions?.ruby;
	const previous = ledger.lastRelease?.versions?.ruby;
	const baseline = ledger.lastRelease?.revision;
	const receipt = ledger.publicationReceipts?.ruby;
	if (!scope || tag === RUBY_BOOTSTRAP_TAG || !version || !previous || compareVersions(version, previous) < 0
		|| !baseline || !SHA.test(baseline) || baseline === mainSha || !receipt?.version
		|| receipt.kind !== 'verified-rubygems-publication' || compareVersions(version, receipt.version) <= 0) return null;
	const prior = parseJson<{ publishers?: { ruby?: { updates?: Record<string, unknown> } } }>(
		invoke(runner, 'git', ['show', `${baseline}:releases/distribution.json`]), 'Previous Ruby publisher catalog');
	if (Object.hasOwn(prior.publishers?.ruby?.updates ?? {}, tag)) return null;
	invoke(runner, 'git', ['merge-base', '--is-ancestor', baseline, mainSha]);
	let source = mainSha;
	if (version === previous) {
		const released = ledger.components?.ruby;
		if (released?.releasedVersion !== version || !released.releasedCommit || !SHA.test(released.releasedCommit)) return null;
		source = released.releasedCommit;
		invoke(runner, 'git', ['merge-base', '--is-ancestor', source, baseline]);
		const original = parseJson<ReleaseLedgerAtMain>(invoke(runner, 'git', ['show', `${source}:releases/state.json`]), 'Original Ruby ledger');
		if (original.versions?.ruby !== version || original.lastRelease?.versions?.ruby === version) return null;
	}
	const definitions = parseJson<{ components: { ruby: { workerManifest: string } } }>(
		invoke(runner, 'git', ['show', `${source}:releases/components.json`]), 'Ruby component registry');
	const pin = parseJson<{ releaseTag: string }>(invoke(runner, 'git', ['show',
		`${source}:${definitions.components.ruby.workerManifest}`]), 'Ruby worker manifest');
	return pin.releaseTag === scope.workerTag ? { ...scope, source } : null;
}

const RUBY_HISTORY_LIMIT = 500;

/** Before run-name, rehearsal and publication shared a title. Only immutable source evidence can exclude a run. */
function excludesRubyPublication(runner: CommandRunner, revision: string, mainSha: string, source: string, tag: string): boolean {
	if (revision === mainSha) return false;
	const ancestor = (before: string, after: string) => runner('git', ['merge-base', '--is-ancestor', before, after]).status;
	if (revision !== source && ancestor(revision, source) === 0) return true;
	if (ancestor(revision, mainSha) !== 0 || (revision !== source && ancestor(source, revision) !== 0)) return false;
	const historical = runner('git', ['show', `${revision}:releases/distribution.json`]);
	if (historical.status !== 0) return false;
	try {
		const catalog = parseJson<{ publishers?: { ruby?: { workflow?: string; environment?: string;
			bootstrap?: { componentTag?: string }; updates?: Record<string, unknown> } } }>(historical.stdout, 'Historical Ruby publisher catalog');
		const publisher = catalog.publishers?.ruby;
		if (publisher?.workflow !== 'publish-rubygems.yml' || publisher.environment !== 'publish-rubygems'
			|| publisher.bootstrap?.componentTag !== RUBY_BOOTSTRAP_TAG) return false;
		const updates = publisher.updates;
		return updates === undefined || (updates !== null && typeof updates === 'object'
			&& !Array.isArray(updates) && !Object.hasOwn(updates, tag));
	} catch {
		// An unreadable historical catalog cannot rule out a submission.
		return false;
	}
}

function rubyDispatchHistoryClear(runner: CommandRunner, runs: readonly { headSha?: string; displayTitle: string }[],
	mainSha: string, source: string, tag: string): boolean {
	if (!Array.isArray(runs) || runs.length >= RUBY_HISTORY_LIMIT) return false;
	const excluded = new Set<string>();
	return runs.every(run => {
		if (!run?.headSha || !SHA.test(run.headSha) || typeof run.displayTitle !== 'string') return false;
		const title = /^RubyGems (ruby\/v\S+) \((publish|rehearse)\)$/u.exec(run.displayTitle);
		if (title && rubyVersionAtComponentTag(title[1]!)) return title[1] !== tag || title[2] === 'rehearse';
		if (excluded.has(run.headSha)) return true;
		if (!excludesRubyPublication(runner, run.headSha, mainSha, source, tag)) return false;
		excluded.add(run.headSha);
		return true;
	});
}

/** Dispatch the independent component or its newly certified exact Ruby grant. */
function dispatchRegistryRelease(runner: CommandRunner, mainSha: string, registry: RegistryDispatch, certified?: Promotion): boolean {
	const { component, workflow, environment, label, receiptKind } = registry;
	const path = `.github/workflows/${workflow}`;
	if (invoke(runner, 'git', ['ls-tree', '--name-only', mainSha, '--', path]) !== path) return false;
	const catalog = parseJson<{ publishers?: Record<string, { registryWriteAuthorized?: boolean; workflow?: string; environment?: string }> }>(invoke(runner, 'git', ['show', `${mainSha}:releases/distribution.json`]), 'Registry publisher catalog');
	const publisher = catalog.publishers?.[component];
	if (publisher?.registryWriteAuthorized !== true || publisher.workflow !== workflow || publisher.environment !== environment) return false;
	const ledger = parseJson<ReleaseLedgerAtMain>(invoke(runner, 'git', ['show', `${mainSha}:releases/state.json`]), 'Registry release ledger');
	const version = ledger.versions?.[component];
	if (!version || (component !== 'ruby' && version === ledger.lastRelease?.versions?.[component])) return false;
	assertVersion(version);
	const receipt = ledger.publicationReceipts?.[component];
	const verified = receipt?.kind === receiptKind;
	if (verified && receipt?.version === version) return false;
	const tag = `${component}/v${version}`;
	const ruby = component === 'ruby' ? rubyDispatchSource(runner, mainSha, ledger, catalog, tag) : null;
	if (component === 'ruby' && !ruby) return false;
	if (invoke(runner, 'git', ['ls-remote', '--heads', 'origin', 'refs/heads/main']) !== `${mainSha}\trefs/heads/main`) throw new Error(`${label} dispatch requires exact live main`);
	const commit = invoke(runner, 'git', ['rev-parse', `refs/tags/${tag}^{commit}`]);
	if (commit !== (ruby?.source ?? mainSha)) return false;
	exactRemoteTagTarget(runner, tag, commit);
	if (registry.requiredSourcePaths?.some(path => invoke(runner, 'git', ['ls-tree', '--name-only', mainSha, '--', path]) !== path)) return false;
	const matches = allPromotions(runner).filter(pr => pr.mergeCommit?.oid === mainSha);
	if (matches.length !== 1) throw new Error(`${label} component requires one exact merged promotion`);
	const promotion = matches[0]!;
	if (ruby) {
		if (!certified || promotion.number !== certified.number) return false;
		assertMergedPromotion(promotion, certified.headRefOid, mainSha);
		if (commit === mainSha) {
			if (promotion.number !== ruby.promotion) return false;
		} else {
			const original = parseJson<Promotion>(invoke(runner, 'gh', ['pr', 'view', String(ruby.promotion), '--json',
				'number,state,baseRefName,headRefName,headRefOid,mergeCommit']), 'Original Ruby promotion');
			if (original.number !== ruby.promotion || !SHA.test(original.headRefOid)) return false;
			assertMergedPromotion(original, original.headRefOid, commit);
			assertSameTree(invoke(runner, 'git', ['rev-parse', `${original.headRefOid}^{tree}`]), invoke(runner, 'git', ['rev-parse', `${commit}^{tree}`]));
		}
	}
	const mode = registry.mode(verified);
	const fields = 'databaseId,displayTitle,status,conclusion';
	// Non-Ruby component tags must peel to this main commit; Ruby grants may certify an earlier source commit.
	const runs = parseJson<{ databaseId: number; displayTitle: string; status: string; conclusion: string | null; headSha?: string }[]>(
		invoke(runner, 'gh', ['run', 'list', '--workflow', workflow, '--branch', 'main', '--event', 'workflow_dispatch',
			...(ruby ? [] : ['--commit', mainSha]), '--limit', ruby ? String(RUBY_HISTORY_LIMIT) : '100',
			'--json', ruby ? `${fields},headSha` : fields]),
		'Registry workflow history');
	if (ruby && !rubyDispatchHistoryClear(runner, runs, mainSha, ruby.source, tag)) {
		console.log(`RubyGems ${tag} has a previous attempt or ambiguous history. Verify it before recovery.`);
		return false;
	}
	const prior = runs.filter(run => run.displayTitle === `${label} ${tag} (${mode})`);
	if (prior.some(run => run.status !== 'completed' || !['failure', 'cancelled'].includes(run.conclusion ?? ''))) return false;
	if (component === 'dotnet') {
		try {
			if (runs.length >= 100 || prior.some(run => nugetSubmissionMayHaveStarted(runner, run.databaseId))) {
				console.log(`NuGet ${tag} may have an original submission attempt. Verify its public evidence before another dispatch.`);
				return false;
			}
		} catch {
			console.error(`NuGet ${tag} original submission state unavailable. Defer dispatch until it can be verified.`);
			return false;
		}
	}
	const inputs = ruby
		? [`component_tag=${tag}`, `promotion=${ruby.promotion}`, `worker_tag=${ruby.workerTag}`, 'publish=true', 'bootstrap=false',
			`expected_component=${ruby.source}`, `expected_gem_sha256=${ruby.gemSha256}`]
		: [`tag=${tag}`, `promotion=${promotion.number}`, `mode=${mode}`];
	invoke(runner, 'gh', ['workflow', 'run', workflow, '--ref', 'main', ...inputs.flatMap(input => ['-f', input]), '-f', `expected_main=${mainSha}`]);
	return true;
}

function dispatchRubyRelease(runner: CommandRunner, mainSha: string, promotion: Promotion): boolean {
	return dispatchRegistryRelease(runner, mainSha, { component: 'ruby', workflow: 'publish-rubygems.yml', environment: 'publish-rubygems',
		label: 'RubyGems', receiptKind: 'verified-rubygems-publication', mode: () => 'publish' }, promotion);
}

export function dispatchPythonRelease(runner: CommandRunner, mainSha: string): boolean {
	return dispatchRegistryRelease(runner, mainSha, { component: 'python', workflow: 'publish-pypi.yml', environment: 'publish-pypi',
		label: 'PyPI', receiptKind: 'verified-pypi-publication', mode: () => 'publish' });
}

export function dispatchCratesRelease(runner: CommandRunner, mainSha: string): boolean {
	return dispatchRegistryRelease(runner, mainSha, { component: 'core', workflow: 'publish-crates.yml', environment: 'publish-crates',
		label: 'crates.io', receiptKind: 'verified-crates-publication', mode: prior => prior ? 'oidc' : 'bootstrap' });
}

export function dispatchNugetRelease(runner: CommandRunner, mainSha: string): boolean {
	return dispatchRegistryRelease(runner, mainSha, { component: 'dotnet', workflow: 'publish-nuget.yml', environment: 'publish-nuget',
		label: 'NuGet', receiptKind: 'verified-nuget-publication', mode: () => 'publish',
		requiredSourcePaths: ['product/yampdf/bindings/dotnet/src/WorkerCacheSecurityService.cs', 'product/yampdf/bindings/dotnet/src/worker-assets.json', 'tools/scripts/package/dotnet-default-proof.script.ts'] });
}

export function dispatchMavenRelease(runner: CommandRunner, mainSha: string): boolean {
	return dispatchRegistryRelease(runner, mainSha, { component: 'java', workflow: 'publish-maven.yml', environment: 'publish-maven',
		label: 'Maven Central', receiptKind: 'verified-maven-publication', mode: () => 'publish',
		requiredSourcePaths: ['product/yampdf/bindings/java/src/main/resources/io/yampdf/worker-assets.json'] });
}

export function dispatchNativeSdkRelease(
	runner: CommandRunner,
	mainSha: string,
	projectVersion: string,
	promotionNumber: number,
): boolean {
	assertVersion(projectVersion);
	if (!SHA.test(mainSha) || !Number.isSafeInteger(promotionNumber) || promotionNumber < 1) {
		throw new Error('Native SDK dispatch requires the exact main commit and promotion number');
	}
	const workflow = 'publish-native-sdk.yml';
	const source = runner('git', ['show', `${mainSha}:.github/workflows/${workflow}`]);
	if (source.status !== 0) return false;
	const definition = Bun.YAML.parse(source.stdout) as {
		on?: { workflow_dispatch?: { inputs?: Record<string, { type?: string }> } };
	} | null;
	if (definition?.on?.workflow_dispatch?.inputs?.expected_main?.type !== 'string') return false;
	const catalog = parseJson<{ releaseAssets?: { nativeSdk?: { repository?: string; workflow?: string; target?: string } } }>(
		invoke(runner, 'git', ['show', `${mainSha}:releases/distribution.json`]), 'Native SDK release catalog',
	);
	const channel = catalog.releaseAssets?.nativeSdk;
	if (channel?.repository !== 'CartagoGit/yampdf' || channel.workflow !== workflow || channel.target !== 'linux-x64-glibc') return false;
	const ledger = parseJson<ReleaseLedgerAtMain>(
		invoke(runner, 'git', ['show', `${mainSha}:releases/state.json`]), 'Native SDK release ledger',
	);
	const version = ledger.versions?.core;
	if (!version || version === ledger.lastRelease?.versions?.core) return false;
	assertVersion(version);
	if (invoke(runner, 'git', ['ls-remote', '--heads', 'origin', 'refs/heads/main']) !== `${mainSha}\trefs/heads/main`) {
		throw new Error('Native SDK dispatch requires exact live main');
	}
	const projectTag = `v${projectVersion}`;
	const coreTag = `core/v${version}`;
	exactRemoteTagTarget(runner, projectTag, mainSha);
	exactRemoteTagTarget(runner, coreTag, mainSha);
	const runs = parseJson<{ headSha: string; displayTitle: string; status: string; conclusion: string | null }[]>(
		invoke(runner, 'gh', ['run', 'list', '--workflow', workflow, '--branch', 'main', '--commit', mainSha,
			'--event', 'workflow_dispatch', '--limit', '50', '--json', 'headSha,displayTitle,status,conclusion']),
		'Exact native SDK workflow runs',
	);
	if (!Array.isArray(runs) || runs.length >= 50 || runs.some(run => run.headSha !== mainSha
		|| typeof run.displayTitle !== 'string' || typeof run.status !== 'string')) {
		throw new Error('Unable to identify a bounded exact native SDK dispatch history');
	}
	if (runs.some(run => run.displayTitle === `Native SDK ${coreTag} (${projectTag})`
		&& (run.status !== 'completed' || !['failure', 'cancelled'].includes(run.conclusion ?? '')))) return false;
	invoke(runner, 'gh', ['workflow', 'run', workflow, '--ref', 'main', '-f', `project_tag=${projectTag}`,
		'-f', `core_tag=${coreTag}`, '-f', `promotion=${promotionNumber}`, '-f', `expected_main=${mainSha}`]);
	return true;
}

/** Produce the exact project bundle for a Python release with no new npm owner. */
export function dispatchPythonWorkers(runner: CommandRunner, mainSha: string, projectVersion: string, promotion: number): boolean {
	assertVersion(projectVersion);
	if (!SHA.test(mainSha) || !Number.isSafeInteger(promotion) || promotion < 1) throw new Error('Expected the exact project worker promotion');
	const workflow = 'publish-project-workers.yml';
	const paths = [`.github/workflows/${workflow}`, 'product/yampdf/bindings/python/src/yampdf/worker_assets.py'];
	if (paths.some(path => invoke(runner, 'git', ['ls-tree', '--name-only', mainSha, '--', path]) !== path)) return false;
	const ledger = parseJson<ReleaseLedgerAtMain>(invoke(runner, 'git', ['show', `${mainSha}:releases/state.json`]), 'Project worker ledger');
	const version = ledger.versions?.python;
	if (!version || version === ledger.lastRelease?.versions?.python || !ledger.versions?.ts
		|| ledger.versions.ts !== ledger.lastRelease?.versions?.ts
		|| (ledger.publicationReceipts?.python?.version === version && ledger.publicationReceipts.python.kind === 'verified-pypi-publication')) return false;
	const catalog = parseJson<{ publishers?: { python?: { registryWriteAuthorized?: boolean; workflow?: string; environment?: string } } }>(
		invoke(runner, 'git', ['show', `${mainSha}:releases/distribution.json`]), 'Project worker distribution policy',
	);
	const publisher = catalog.publishers?.python;
	if (publisher?.registryWriteAuthorized !== true || publisher.workflow !== 'publish-pypi.yml' || publisher.environment !== 'publish-pypi') return false;
	assertVersion(version);
	if (invoke(runner, 'git', ['ls-remote', '--heads', 'origin', 'refs/heads/main']) !== `${mainSha}\trefs/heads/main`) {
		throw new Error('Project worker dispatch requires exact live main');
	}
	const projectTag = `v${projectVersion}`;
	const pythonTag = `python/v${version}`;
	exactRemoteTagTarget(runner, projectTag, mainSha);
	exactRemoteTagTarget(runner, pythonTag, mainSha);
	const runs = parseJson<{ headSha: string; displayTitle: string; status: string; conclusion: string | null }[]>(
		invoke(runner, 'gh', ['run', 'list', '--workflow', workflow, '--branch', 'main', '--commit', mainSha, '--event',
			'workflow_dispatch', '--limit', '50', '--json', 'headSha,displayTitle,status,conclusion']),
		'Project worker workflow history',
	);
	if (!Array.isArray(runs) || runs.length >= 50 || runs.some(run => run.headSha !== mainSha)) {
		throw new Error('Expected bounded project worker workflow history');
	}
	if (!runs.some(run => run.displayTitle === `Project workers ${projectTag}` && (run.status !== 'completed' || run.conclusion === 'success'))) {
		invoke(runner, 'gh', ['workflow', 'run', workflow, '--ref', 'main', '-f', `project_tag=${projectTag}`,
			'-f', `python_tag=${pythonTag}`, '-f', `promotion=${promotion}`, '-f', `expected_main=${mainSha}`]);
	}
	return true;
}

function finish(runner: CommandRunner, requestedVersion: string, npmOnly: boolean, observeCache?: PromotionCacheObserver): void {
	assertVersion(requestedVersion);
	fetchOriginTags(runner);
	const pr = getMergedPromotion(runner, requestedVersion);
	const candidateSha = pr.headRefOid;
	const mainSha = pr.mergeCommit?.oid;
	if (!mainSha || !SHA.test(mainSha)) throw new Error('Merged release PR has no merge commit');
	// The tag command is the single entry point for exact final certification.
	invoke(runner, 'bun', ['tools/scripts/release/engine/tag.script.ts', `--revision=${mainSha}`,
		`--candidate=${candidateSha}`, `--pr=${pr.number}`, `--version=${requestedVersion}`, ...(npmOnly ? ['--npm-only'] : [])]);
	console.log(`Tagged v${requestedVersion} and published its GitHub release notes on validated main commit ${mainSha}.`);
	const npmDispatched = dispatchNpmRelease(runner, mainSha, requestedVersion, pr.number);
	const projectWorkerProof = !npmOnly && !npmDispatched
		&& dispatchPythonWorkers(runner, mainSha, requestedVersion, pr.number);
	if (!npmOnly) {
		dispatchPythonRelease(runner, mainSha);
		dispatchCratesRelease(runner, mainSha);
		dispatchNugetRelease(runner, mainSha);
		dispatchMavenRelease(runner, mainSha);
		dispatchRubyRelease(runner, mainSha, pr);
		dispatchNativeSdkRelease(runner, mainSha, requestedVersion, pr.number);
	}
	if (!npmDispatched && !projectWorkerProof) dispatchPreviewProof(runner, mainSha, requestedVersion, pr.number);
	observeCache?.({ action: 'finish', candidate: candidateSha, revision: mainSha, version: requestedVersion });
	console.log('No certified release-follow route is configured. Reconcile main into develop in a separate certified Delendai work unit, then record the tag there with the Release Engine.');
}

export function runRelease(
	args: readonly string[],
	runner: CommandRunner = systemRunner,
	read: NpmRegistryRead = fetch,
	observeCache: PromotionCacheObserver | undefined = runner === systemRunner ? event => updatePromotionCache(ROOT, event) : undefined,
): void | Promise<void> {
	const [command, ...options] = args;
	if (command === 'open') {
		const version = options.find((option) => !option.startsWith('--'));
		const prereleaseFlags = options.filter((option) => option === '--prerelease' || option.startsWith('--prerelease='));
		const prereleaseValue = prereleaseFlags.length === 1 ? prereleaseFlags[0]!.slice('--prerelease='.length) : undefined;
		const unknownOptions = options.filter((option) => option.startsWith('--') && !prereleaseFlags.includes(option));
		if (unknownOptions.length > 0 || options.length > 2 || options.filter((option) => !option.startsWith('--')).length > 1
			|| prereleaseFlags.length > 1 || (prereleaseFlags.length === 1 && prereleaseValue !== 'alpha' && prereleaseValue !== 'beta')) {
			throw new Error('usage: release.script.ts open [engine-version] [--prerelease=alpha|beta]');
		}
		const prerelease = prereleaseValue === 'alpha' || prereleaseValue === 'beta' ? prereleaseValue : undefined;
		return open(runner, version, prerelease, observeCache);
	}
	const [version] = options;
	if (command === 'finish' && version) {
		const npmOnly = options.length === 2 && options[1] === '--npm-only';
		if (options.length === 1 || npmOnly) return finish(runner, version, npmOnly, observeCache);
	}
	if (command === 'npm-status' && version && args.length === 2) {
		return inspectNpmPublication(runner, version, read).then(status => { console.log(JSON.stringify(status, null, 2)); });
	}
	if (command === 'npm-recovery-plan' && version && options[1] && args.length === 3) {
		return inspectHistoricalNpmRecovery(runner, version, options[1], read).then(plan => { console.log(JSON.stringify(plan, null, 2)); });
	}
	if (command === 'npm-recover' && version && options[1] && args.length === 3) {
		return dispatchHistoricalNpmRecovery(runner, version, options[1], read);
	}
	if (command === 'npm-retry' && version && args.length === 2) return retryNpmPublication(runner, version, read);
	if (command === 'reconcile' && args.slice(1).every((arg) => arg === '--apply' || arg === '--json')) {
		fetchOriginTags(runner);
		console.log(invoke(runner, 'bun', ['tools/scripts/release/engine/publish.script.ts', '--all', ...args.slice(1)]));
		return;
	}
	throw new Error('usage: release.script.ts open [engine-version] [--prerelease=alpha|beta] | finish <engine-version> [--npm-only] | npm-status <engine-version> | npm-retry <engine-version> | npm-recovery-plan <engine-version> <workflow-commit> | npm-recover <engine-version> <workflow-commit> | reconcile [--apply] [--json]');
}

if (import.meta.main) {
	try { await runRelease(process.argv.slice(2)); }
	catch (error) {
		console.error(`RELEASE REFUSED: ${error instanceof Error ? error.message : String(error)}`);
		process.exitCode = 1;
	}
}
