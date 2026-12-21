/** Admit exact signed public NuGet evidence without any registry write. */
import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstatSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parseArgs } from 'node:util';
import { assertMergedPromotion, assertSameTree, verifyPrChecks, verifyTaggedCandidateCertification, type CommandRunner, type Promotion } from '../release.script.ts';
import { ROOT, git, treeRevision } from './git.helper.ts';
import { compareVersions, tryParseVersion } from './version.helper.ts';
import { admitNugetCandidate, validateNugetConsumerProof, type AdmittedNugetCandidate } from '../../package/nuget-publication.script.ts';
import { nugetPackage, nugetSha256, observeNugetVersion, type NugetArchiveIdentity } from '../../package/nuget-publication.service.ts';
import { readRegistryGithub, readRegistryWorkflowArtifact, registryEvidenceSha256 } from './registry-workflow-artifact.service.ts';

const repository = 'CartagoGit/yampdf';
const shaPattern = /^[a-f0-9]{64}$/u;
function ensure(value: unknown, detail: string): asserts value { if (!value) throw new Error(detail); }
function object(value: unknown): Record<string, unknown> {
	ensure(value && typeof value === 'object' && !Array.isArray(value), 'Expected NuGet evidence object');
	return value as Record<string, unknown>;
}
function archiveMatches(value: unknown, expected: NugetArchiveIdentity): boolean {
	const archive = object(value);
	return Object.entries(expected).every(([key, item]) => archive[key] === item);
}

export interface NugetWorkflowIdentity { commit: string; promotion: number; certifiedCandidate: string; run: number; attempt: number }

export function validateNugetPublicationEvidence(publication: unknown, candidate: AdmittedNugetCandidate, signedArchive: NugetArchiveIdentity,
	privateProofSha256: string, workflow: NugetWorkflowIdentity): Record<string, unknown> {
	const row = object(publication);
	const observation = object(row.observation);
	ensure(row.kind === 'verified-nuget-publication' && row.registry === 'nuget.org' && row.package === nugetPackage && row.version === candidate.version
		&& row.commit === candidate.commit && row.componentTag === candidate.tag && row.promotion === candidate.promotion && row.certifiedCandidate === candidate.certifiedCandidate
		&& row.workflowCommit === workflow.commit && row.workflowPromotion === workflow.promotion && row.workflowCertifiedCandidate === workflow.certifiedCandidate
		&& row.run === workflow.run && row.attempt === workflow.attempt && row.privateProofSha256 === privateProofSha256 && row.registryAuthorized === true
		&& archiveMatches(row.candidateArchive, candidate.identity) && observation.status === 'verified' && observation.repositorySignaturesVerified === true
		&& archiveMatches(observation.archive, signedArchive), 'Exact NuGet publisher evidence differs');
	return row;
}

export function validateNugetPublicEvidence(value: unknown, candidate: AdmittedNugetCandidate, signedArchive: NugetArchiveIdentity,
	workflow: NugetWorkflowIdentity): Record<string, unknown> {
	const row = object(value);
	ensure(row.kind === 'verified-nuget-public-consumer' && row.version === candidate.version && row.commit === candidate.commit
		&& row.workflowCommit === workflow.commit && row.run === workflow.run && row.attempt === workflow.attempt
		&& row.repositorySignaturesVerified === true && archiveMatches(row.candidateArchive, candidate.identity)
		&& archiveMatches(row.publicationArchive, signedArchive) && typeof row.proofSha256 === 'string' && shaPattern.test(row.proofSha256), 'Exact public NuGet consumer evidence differs');
	const proof = validateNugetConsumerProof(row.proof, candidate, 'public', signedArchive.sha256);
	ensure(nugetSha256(JSON.stringify(proof, null, 2) + '\n') === row.proofSha256, 'Public NuGet proof changed between producer and receipt');
	return proof;
}

export function updateNugetLedger(raw: string, receipt: Record<string, unknown>): string {
	const ledger = JSON.parse(raw);
	const version = String(receipt.version); const commit = String(receipt.commit);
	ensure(tryParseVersion(version) && ledger.components?.dotnet?.releasedVersion === version && ledger.components.dotnet.releasedCommit === commit, 'NuGet receipt must match current independently released .NET component');
	const existing = ledger.publicationReceipts?.dotnet;
	if (existing?.version) ensure(compareVersions(version, existing.version) >= 0, 'Cannot regress NuGet publication');
	if (existing?.version === version) {
		ensure(existing.commit === commit && JSON.stringify(existing.candidateArchive) === JSON.stringify(receipt.candidateArchive)
			&& JSON.stringify(existing.publicArchive) === JSON.stringify(receipt.publicArchive), 'Immutable NuGet receipt conflict');
		return raw;
	}
	ledger.published ??= {}; ledger.published.dotnet = version;
	ledger.components.dotnet.publishedVersion = version;
	ledger.publicationReceipts ??= {}; ledger.publicationReceipts.dotnet = receipt;
	ledger.publicationHistory ??= {}; ledger.publicationHistory.dotnet ??= {}; ledger.publicationHistory.dotnet[version] = receipt;
	return JSON.stringify(ledger, null, 2) + '\n';
}

const indexingFailure = 'Exact public NuGet package did not become visible within the bounded observation window';
const publishStep = 'Publish exact admitted package or verify matching existing signed bytes';
interface NugetJob { name: string; conclusion: string; steps?: { name: string; conclusion: string }[] }
export function validateNugetRecoveryJobs(jobs: NugetJob[], log: string): void {
	const exactly = (name: string, conclusion: string) => jobs.filter(job => job.name === name && job.conclusion === conclusion).length === 1;
	ensure(exactly('candidate / stage-candidate', 'success') && exactly('qualify', 'success') && exactly('publish', 'failure') && exactly('public-consumer', 'skipped'), 'Original NuGet run lacks exact failed observation jobs');
	const steps = jobs.find(job => job.name === 'publish')?.steps ?? [];
	const step = (name: string, conclusion: string) => steps.findIndex(value => value.name === name && value.conclusion === conclusion);
	const preflight = step('Verify exact candidate and signature-aware public preflight before OIDC', 'success');
	const oidc = step('Exchange trusted publisher identity', 'success');
	const failed = step(publishStep, 'failure');
	ensure(preflight >= 0 && oidc > preflight && failed > oidc && steps.filter(value => value.conclusion === 'failure').length === 1, 'Original NuGet publisher steps differ');
	const failure = log.split('\n').filter(line => line.includes(`publish\t${publishStep}\t`) && line.trim().endsWith(indexingFailure));
	ensure(failure.length === 1, 'Original NuGet indexing failure reason differs');
}

export function verifyNugetRecoveryCandidate(directory: string, archiveName: string, workflow: NugetWorkflowIdentity, read = readRegistryGithub): { artifactId: number; artifactSha256: string } {
	const list = JSON.parse(read(`actions/runs/${workflow.run}/artifacts?per_page=100`).toString());
	ensure(Array.isArray(list.artifacts) && Number.isSafeInteger(list.total_count) && list.total_count >= 0 && list.total_count <= 100
		&& list.artifacts.length <= 100 && list.artifacts.length === list.total_count, 'Original NuGet artifact list exceeds bound');
	const matches = list.artifacts.filter((item: any) => item.name === `registry-candidate-${workflow.run}-${workflow.attempt}`);
	ensure(matches.length === 1, 'Expected one original NuGet candidate artifact');
	const artifact = matches[0];
	ensure(!artifact.expired && Number.isSafeInteger(artifact.id) && artifact.id > 0 && artifact.workflow_run?.id === workflow.run
		&& artifact.workflow_run.head_sha === workflow.commit, 'Original NuGet candidate artifact source differs');
	const bytes = read(`actions/artifacts/${artifact.id}/zip`);
	const artifactSha256 = registryEvidenceSha256(bytes);
	ensure(artifact.digest === `sha256:${artifactSha256}`, 'Original NuGet candidate ZIP digest differs');
	const scratch = mkdtempSync(join(tmpdir(), 'yampdf-nuget-original-candidate-'));
	try {
		const file = join(scratch, 'candidate.zip'); writeFileSync(file, bytes, { mode: 0o600 });
		const inventory = ['SHA256SUMS', 'provenance.json', 'receipt.json', archiveName].sort();
		ensure(JSON.stringify(execFileSync('unzip', ['-Z1', file], { encoding: 'utf8', timeout: 10_000, maxBuffer: 64 * 1024 }).trim().split('\n').sort()) === JSON.stringify(inventory), 'Original NuGet candidate inventory differs');
		for (const name of inventory) ensure(execFileSync('unzip', ['-p', file, name], { timeout: 10_000, maxBuffer: 8 * 1024 * 1024 }).equals(readFileSync(join(directory, name))), 'Original NuGet candidate bytes differ');
	} finally { rmSync(scratch, { recursive: true, force: true }); }
	return { artifactId: artifact.id, artifactSha256 };
}

/** New publisher attempts persist the exact submission result before waiting for indexing. */
export function validateNugetSubmissionEvidence(value: unknown, candidate: AdmittedNugetCandidate, privateProofSha256: string,
	workflow: NugetWorkflowIdentity): Record<string, unknown> {
	const row = object(value);
	ensure(row.schemaVersion === 1 && row.kind === 'nuget-submission' && row.registry === 'nuget.org' && row.package === nugetPackage
		&& row.version === candidate.version && row.commit === candidate.commit && row.componentTag === candidate.tag && row.promotion === candidate.promotion
		&& row.certifiedCandidate === candidate.certifiedCandidate && archiveMatches(row.candidateArchive, candidate.identity)
		&& row.privateProofSha256 === privateProofSha256 && row.registryAuthorized === true
		&& row.workflowCommit === workflow.commit && row.workflowPromotion === workflow.promotion && row.workflowCertifiedCandidate === workflow.certifiedCandidate
		&& row.run === workflow.run && row.attempt === workflow.attempt
		&& (row.status === 'accepted' && row.diagnostic === undefined || row.status === 'uncertain' && ['http-409', 'http-429', 'http-5xx', 'timeout', 'unknown'].includes(String(row.diagnostic))),
		'Original NuGet submission evidence differs');
	return row;
}

async function main() {
	const { values, positionals } = parseArgs({ options: { candidate: { type: 'string' }, tag: { type: 'string' }, promotion: { type: 'string' },
		'workflow-promotion': { type: 'string' }, run: { type: 'string' }, attempt: { type: 'string' }, 'recover-public-proof': { type: 'string' }, record: { type: 'boolean', default: false } }, strict: true });
	const { candidate: directory, tag } = values;
	const recoverProof = values['recover-public-proof'];
	const numbers = [values.promotion, values['workflow-promotion'], values.run, values.attempt];
	ensure(!positionals.length && directory && tag && numbers.every(value => /^[1-9]\d*$/u.test(value ?? '') && Number.isSafeInteger(Number(value))), 'Exact NuGet candidate, tag, promotion, workflow promotion, run and attempt required');
	const [promotion, workflowPromotion, run, attempt] = numbers.map(Number) as [number, number, number, number];
	const candidate = await admitNugetCandidate({ directory, tag, promotion, apply: false });
	const runRecord = JSON.parse(readRegistryGithub(`actions/runs/${run}/attempts/${attempt}`).toString());
	ensure(runRecord.id === run && runRecord.run_attempt === attempt && runRecord.path === '.github/workflows/publish-nuget.yml'
		&& runRecord.display_title === `NuGet ${tag} (publish)` && runRecord.event === 'workflow_dispatch' && runRecord.status === 'completed'
		&& runRecord.conclusion === (recoverProof ? 'failure' : 'success') && runRecord.head_branch === 'main' && runRecord.repository?.full_name === repository && runRecord.head_repository?.full_name === repository
		&& /^[a-f0-9]{40}$/u.test(runRecord.head_sha), 'Expected exact successful protected NuGet workflow');
	const jobs = JSON.parse(readRegistryGithub(`actions/runs/${run}/attempts/${attempt}/jobs?per_page=100`).toString());
	ensure(Array.isArray(jobs.jobs) && jobs.total_count <= 100, 'NuGet jobs exceed bound');
	if (recoverProof) validateNugetRecoveryJobs(jobs.jobs, execFileSync('gh', ['run', 'view', String(run), '--attempt', String(attempt), '--log-failed'], { cwd: ROOT, encoding: 'utf8', timeout: 60_000, maxBuffer: 16 * 1024 * 1024 }));
	else ensure(['candidate / stage-candidate', 'qualify', 'publish', 'public-consumer']
		.every(name => jobs.jobs.filter((job: { name: string; conclusion: string }) => job.name === name && job.conclusion === 'success').length === 1), 'Missing successful NuGet qualification/publication/public consumer jobs');
	const currentCommit = runRecord.head_sha as string;
	const authority = JSON.parse(execFileSync('gh', ['pr', 'view', String(workflowPromotion), '--json', 'number,state,baseRefName,headRefName,headRefOid,mergeCommit'], { cwd: ROOT, encoding: 'utf8', timeout: 30_000 })) as Promotion;
	const runner: CommandRunner = (command, args, cwd = ROOT) => { const result = spawnSync(command, [...args], { cwd, encoding: 'utf8', timeout: 60_000, maxBuffer: 8 * 1024 * 1024 }); return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' }; };
	assertMergedPromotion(authority, authority.headRefOid, currentCommit);
	assertSameTree(treeRevision(authority.headRefOid, ROOT), treeRevision(currentCommit, ROOT));
	verifyPrChecks(runner, authority); verifyTaggedCandidateCertification(runner, authority.headRefOid);
	git(['merge-base', '--is-ancestor', candidate.commit, currentCommit], ROOT);
	git(['merge-base', '--is-ancestor', currentCommit, 'refs/remotes/origin/main'], ROOT);
	const catalog = JSON.parse(git(['show', `${currentCommit}:releases/distribution.json`], ROOT));
	ensure(catalog.publishers?.dotnet?.registryWriteAuthorized === true && catalog.publishers.dotnet.workflow === 'publish-nuget.yml' && catalog.publishers.dotnet.environment === 'publish-nuget', 'NuGet workflow authority differs');
	const workflowIdentity = { commit: currentCommit, promotion: workflowPromotion, certifiedCandidate: authority.headRefOid, run, attempt };
	const privateBytes = readRegistryWorkflowArtifact(run, attempt, 'nuget-candidate-proof', 'nuget-private-proof.json', currentCommit);
	validateNugetConsumerProof(JSON.parse(privateBytes.toString()), candidate, 'private', candidate.identity.sha256);
	const observation = await observeNugetVersion(candidate.version, candidate.identity);
	ensure(observation.status === 'verified', 'Expected exact signed public NuGet package');
	let publicBytes: Buffer;
	let proof: Record<string, unknown>;
	let recovery: Record<string, unknown> | undefined;
	if (recoverProof) {
		const original = verifyNugetRecoveryCandidate(directory, candidate.archive.name, workflowIdentity);
		const info = lstatSync(recoverProof);
		ensure(info.isFile() && !info.isSymbolicLink() && info.size > 0 && info.size <= 64 * 1024, 'Recovered public NuGet proof must be a bounded regular file');
		publicBytes = readFileSync(recoverProof);
		ensure(publicBytes.length > 0 && publicBytes.length <= 64 * 1024, 'Recovered public NuGet proof exceeds its bound');
		proof = validateNugetConsumerProof(JSON.parse(publicBytes.toString()), candidate, 'public', observation.archive.sha256);
		recovery = { kind: 'original-nuget-indexing-timeout', reason: indexingFailure, ...original, privateProofSha256: registryEvidenceSha256(privateBytes), publicProofSha256: registryEvidenceSha256(publicBytes) };
		// Older immutable workflows did not journal the submission separately. For new source the exact receipt is mandatory.
		if (git(['show', `${currentCommit}:.github/workflows/publish-nuget.yml`], ROOT).includes('nuget-submission-')) {
			const submissionBytes = readRegistryWorkflowArtifact(run, attempt, 'nuget-submission', 'nuget-submission.json', currentCommit);
			const submission = validateNugetSubmissionEvidence(JSON.parse(submissionBytes.toString()), candidate, registryEvidenceSha256(privateBytes), workflowIdentity);
			recovery.submissionStatus = submission.status;
			recovery.submissionProofSha256 = registryEvidenceSha256(submissionBytes);
			if (submission.diagnostic) recovery.submissionDiagnostic = submission.diagnostic;
		}
	} else {
		const publication = JSON.parse(readRegistryWorkflowArtifact(run, attempt, 'nuget-publication', 'nuget-publication.json', currentCommit).toString());
		validateNugetPublicationEvidence(publication, candidate, observation.archive, registryEvidenceSha256(privateBytes), workflowIdentity);
		publicBytes = readRegistryWorkflowArtifact(run, attempt, 'nuget-public-consumer', 'nuget-public-consumer.json', currentCommit);
		proof = validateNugetPublicEvidence(JSON.parse(publicBytes.toString()), candidate, observation.archive, workflowIdentity);
	}
	const projectTags = git(['tag', '--points-at', candidate.commit, '--list', 'v[0-9]*'], ROOT).trim().split('\n').filter(value => /^v\d+\.\d+\.\d+(?:-(?:alpha|beta)\.\d+)?$/u.test(value));
	ensure(projectTags.length === 1 && git(['cat-file', '-t', `refs/tags/${projectTags[0]}`], ROOT).trim() === 'tag', 'NuGet component lacks exact annotated project release tag');
	const receipt = { schemaVersion: 1, kind: 'verified-nuget-publication', registry: 'nuget.org', package: nugetPackage, version: candidate.version, commit: candidate.commit,
		componentTag: candidate.tag, projectTag: projectTags[0], packagePromotion: promotion, workflowCommit: currentCommit, workflowPromotion, run, attempt,
		candidateArchive: candidate.identity, publicArchive: observation.archive, repositorySignaturesVerified: true, publicConsumer: proof,
		publicProofSha256: registryEvidenceSha256(publicBytes), ...(recovery ? { recovery } : {}), observedAt: new Date().toISOString() };
	const path = join(ROOT, 'releases/state.json'); const raw = readFileSync(path, 'utf8'); const after = updateNugetLedger(raw, receipt);
	if (values.record && after !== raw) {
		const pending = `${path}.${randomUUID()}.pending`;
		try { writeFileSync(pending, after, { flag: 'wx', mode: 0o644 }); ensure(readFileSync(path, 'utf8') === raw, 'Concurrent ledger modification'); renameSync(pending, path); }
		finally { rmSync(pending, { force: true }); }
	}
	console.log(JSON.stringify({ receipt, recorded: Boolean(values.record) }, null, 2));
}
if (import.meta.main) {
	try { await main(); }
	catch { console.error('NuGet publication recording requires exact successful workflow evidence, signed public archive and ordinary public consumer proof.'); process.exitCode = 1; }
}
