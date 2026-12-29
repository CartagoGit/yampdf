import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { assertMergedPromotion, assertSameTree, verifyPrChecks, verifyTaggedCandidateCertification, type CommandRunner, type Promotion } from '../release.script.ts';
import { ROOT, git, treeRevision } from './git.helper.ts';
import { compareVersions, tryParseVersion } from './version.helper.ts';
import { admitMavenCandidate } from '../../package/maven-public-consumer-proof.script.ts';
import { inspectPublicMaven } from '../../package/maven-publication.service.ts';
import { validateMavenConsumerReceipt } from '../../package/public-consumer-receipt.service.ts';
import { readRegistryGithub, readRegistryWorkflowArtifact, registryEvidenceSha256 } from './registry-workflow-artifact.service.ts';

function ensure(value: unknown, detail: string): asserts value { if (!value) throw new Error(detail); }
export function updateMavenLedger(raw: string, receipt: Record<string, unknown>): string {
	const ledger = JSON.parse(raw);
	const version = String(receipt.version); const commit = String(receipt.commit);
	const proof = receipt.publicConsumer as Record<string, unknown> | undefined;
	ensure(receipt.kind === 'verified-maven-publication' && receipt.registry === 'maven-central'
		&& Array.isArray(receipt.archives) && receipt.archives.length === 4
		&& receipt.archives.every(archive => archive && typeof archive.name === 'string' && /^[a-f0-9]{64}$/u.test(archive.sha256))
		&& proof?.protocol === 'maven-public-installed-default-render-v1' && proof.version === version && proof.commit === commit
		&& proof.result === 'passed' && proof.scratchRemoved === true
		&& tryParseVersion(version) && ledger.components?.java?.releasedVersion === version && ledger.components.java.releasedCommit === commit,
	'Public Maven receipt must match current independently released Java component');
	const existing = ledger.publicationReceipts?.java;
	if (existing?.version) ensure(compareVersions(version, existing.version) >= 0, 'Cannot regress Maven publication');
	if (existing?.version === version) {
		ensure(existing.commit === commit && JSON.stringify(existing.archives) === JSON.stringify(receipt.archives), 'Immutable Maven receipt conflict');
		return raw;
	}
	ledger.published ??= {}; ledger.published.java = version;
	ledger.components.java.publishedVersion = version;
	ledger.publicationReceipts ??= {}; ledger.publicationReceipts.java = receipt;
	ledger.publicationHistory ??= {}; ledger.publicationHistory.java ??= {}; ledger.publicationHistory.java[version] = receipt;
	return JSON.stringify(ledger, null, 2) + '\n';
}

interface MavenResult {
	name: string;
	conclusion: string | null;
}

interface MavenJob extends MavenResult {
	steps?: MavenResult[];
}

function requireSuccess<T extends MavenResult>(entries: T[], name: string): T {
	const matching = entries.filter(entry => entry.name === name);
	ensure(matching.length === 1 && matching[0]?.conclusion === 'success', `Expected one successful Maven job or step: ${name}`);
	return matching[0];
}

export function validateMavenPublisherJobs(page: { total_count: number; jobs: MavenJob[] }, source: string): void {
	const { jobs, total_count } = page;
	ensure(Array.isArray(jobs) && jobs.length === total_count && total_count <= 100, 'Incomplete or unbounded Maven job inventory');
	// Older publishers qualified in a dedicated job. Only the certified caller can select the newer combined job.
	const workflow = Bun.YAML.parse(source) as { jobs?: {
		candidate?: { uses?: string; with?: { qualify_maven?: boolean } };
		qualify?: object;
	} } | null;
	const candidate = workflow?.jobs?.candidate;
	ensure(candidate?.uses === './.github/workflows/registry-candidate.yml', 'Unknown Maven candidate workflow');
	const integrated = candidate.with?.qualify_maven === true && workflow?.jobs?.qualify === undefined;
	const standalone = candidate.with?.qualify_maven === undefined && Boolean(workflow?.jobs?.qualify);
	ensure(integrated || standalone, 'Unknown Maven qualification workflow');
	const stage = requireSuccess(jobs, 'candidate / stage-candidate');
	requireSuccess(jobs, 'publish');
	requireSuccess(jobs, 'public-consumer');
	if (integrated) ensure(!jobs.some(job => job.name === 'qualify'), 'Unexpected separate Maven qualification job');
	const qualification = integrated ? stage : requireSuccess(jobs, 'qualify');
	ensure(Array.isArray(qualification.steps), 'Missing Maven qualification steps');
	requireSuccess(qualification.steps, 'Prove installed private candidate with isolated managed runtime');
	requireSuccess(qualification.steps, 'Admit exact candidate and same-run proof');
}

async function main() {
	const { values } = parseArgs({ options: {
		candidate: { type: 'string' }, tag: { type: 'string' }, promotion: { type: 'string' },
		'workflow-promotion': { type: 'string' }, run: { type: 'string' }, attempt: { type: 'string' }, record: { type: 'boolean' },
	}, strict: true });
	const { candidate: directory, tag } = values;
	const numbers = [values.promotion, values['workflow-promotion'], values.run, values.attempt];
	ensure(directory && tag && numbers.every(value => /^[1-9]\d*$/u.test(value ?? '') && Number.isSafeInteger(Number(value))),
		'Exact Maven candidate, tag, promotion, workflow promotion, run and attempt required');
	const [promotion, workflowPromotion, run, attempt] = numbers.map(Number) as [number, number, number, number];
	const { admitted, candidate, proofExpectation } = await admitMavenCandidate({ directory, tag, promotion });
	const workflow = JSON.parse(readRegistryGithub(`actions/runs/${run}/attempts/${attempt}`).toString());
	ensure(workflow.id === run && workflow.run_attempt === attempt && workflow.path === '.github/workflows/publish-maven.yml'
		&& workflow.event === 'workflow_dispatch' && workflow.status === 'completed' && workflow.conclusion === 'success'
		&& workflow.head_branch === 'main' && workflow.repository?.full_name === 'CartagoGit/yampdf' && workflow.head_repository?.full_name === 'CartagoGit/yampdf'
		&& /^[a-f0-9]{40}$/u.test(workflow.head_sha), 'Expected successful exact Maven workflow');
	const jobs = JSON.parse(readRegistryGithub(`actions/runs/${run}/attempts/${attempt}/jobs?per_page=100`).toString());
	validateMavenPublisherJobs(jobs, git(['show', `${workflow.head_sha}:.github/workflows/publish-maven.yml`], ROOT));
	const authority = JSON.parse(execFileSync('gh', ['pr', 'view', String(workflowPromotion), '--json', 'number,state,baseRefName,headRefName,headRefOid,mergeCommit'], {
		cwd: ROOT, encoding: 'utf8', timeout: 30_000,
	})) as Promotion;
	const runner: CommandRunner = (command, args, cwd = ROOT) => { const result = spawnSync(command, [...args], { cwd, encoding: 'utf8', timeout: 60_000, maxBuffer: 8 * 1024 * 1024 }); return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' }; };
	assertMergedPromotion(authority, authority.headRefOid, workflow.head_sha);
	assertSameTree(treeRevision(authority.headRefOid, ROOT), treeRevision(workflow.head_sha, ROOT));
	verifyPrChecks(runner, authority); verifyTaggedCandidateCertification(runner, authority.headRefOid);
	git(['merge-base', '--is-ancestor', admitted.commit, workflow.head_sha], ROOT);
	git(['merge-base', '--is-ancestor', workflow.head_sha, 'refs/remotes/origin/main'], ROOT);
	const policy = JSON.parse(git(['show', `${workflow.head_sha}:releases/distribution.json`], ROOT)).publishers?.java;
	ensure(policy?.registryWriteAuthorized === true && policy.workflow === 'publish-maven.yml' && policy.environment === 'publish-maven'
		&& policy.signingKeyVerified === true && policy.verifiedNamespace === candidate.package.split(':')[0], 'Maven workflow authority differs');
	const publication = JSON.parse(readRegistryWorkflowArtifact(run, attempt, 'maven-publication', 'maven-publication.json', workflow.head_sha).toString());
	ensure(publication.kind === 'verified-maven-publication' && publication.registry === 'maven-central' && publication.package === candidate.package
		&& publication.version === admitted.version && publication.commit === admitted.commit && publication.certifiedCandidate === admitted.certifiedCandidate
		&& publication.promotion === promotion && JSON.stringify(publication.archives) === JSON.stringify(candidate.archives)
		&& publication.workflowCommit === workflow.head_sha && publication.run === run && publication.attempt === attempt
		&& publication.signingFingerprint === policy.signingFingerprint, 'Maven publisher evidence identity differs');
	const privateBytes = readRegistryWorkflowArtifact(run, attempt, 'maven-candidate-proof', 'maven-candidate-proof.json', workflow.head_sha);
	const publicBytes = readRegistryWorkflowArtifact(run, attempt, 'maven-public-consumer', 'maven-public-consumer.json', workflow.head_sha);
	const privateProof = JSON.parse(privateBytes.toString()), publicProof = JSON.parse(publicBytes.toString());
	validateMavenConsumerReceipt(privateProof, { ...proofExpectation, origin: 'candidate' });
	validateMavenConsumerReceipt(publicProof, { ...proofExpectation, origin: 'public' });
	ensure([privateProof, publicProof].every(proof => proof.workflowCommit === workflow.head_sha && proof.run === run && proof.attempt === attempt),
		'Maven consumer workflow identities differ');
	ensure(await inspectPublicMaven(candidate) === 'matching', 'Exact public Maven artifacts not verified');
	const projectTag = `v${JSON.parse(git(['show', `${admitted.commit}:package.json`], ROOT)).version}`;
	ensure(/^v[0-9]+\.[0-9]+\.[0-9]+(?:-[a-zA-Z0-9.-]+)?$/u.test(projectTag)
		&& git(['cat-file', '-t', `refs/tags/${projectTag}`], ROOT).trim() === 'tag'
		&& git(['rev-parse', `refs/tags/${projectTag}^{commit}`], ROOT).trim() === admitted.commit, 'Maven package release project tag differs');

	const receipt = { schemaVersion: 1, kind: 'verified-maven-publication', registry: 'maven-central', package: candidate.package,
		version: candidate.version, commit: candidate.commit, componentTag: admitted.tag, projectTag, packagePromotion: promotion,
		workflowCommit: workflow.head_sha, workflowPromotion, run, attempt, signingFingerprint: policy.signingFingerprint,
		archives: candidate.archives, deploymentId: publication.deploymentId,
		privateProofSha256: registryEvidenceSha256(privateBytes), publicConsumer: publicProof, publicProofSha256: registryEvidenceSha256(publicBytes), observedAt: new Date().toISOString() };
	const path = join(ROOT, 'releases/state.json'); const raw = readFileSync(path, 'utf8'); const after = updateMavenLedger(raw, receipt);
	if (values.record && after !== raw) {
		const pending = `${path}.${randomUUID()}.pending`;
		try { writeFileSync(pending, after, { flag: 'wx', mode: 0o644 }); ensure(readFileSync(path, 'utf8') === raw, 'Concurrent release ledger modification'); renameSync(pending, path); }
		finally { rmSync(pending, { force: true }); }
	}
	console.log(JSON.stringify({ receipt, recorded: Boolean(values.record) }, null, 2));
}
if (import.meta.main) {
	try { await main(); }
	catch { console.error('Maven publication recording requires exact successful workflow evidence and ordinary public consumer proof.'); process.exitCode = 1; }
}
