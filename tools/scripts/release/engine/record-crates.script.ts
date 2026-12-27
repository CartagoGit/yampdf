import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { assertMergedPromotion, assertSameTree, verifyPrChecks, verifyTaggedCandidateCertification, type CommandRunner, type Promotion } from '../release.script.ts';
import { ROOT, git, treeRevision } from './git.helper.ts';
import { compareVersions, tryParseVersion } from './version.helper.ts';
import { matchesStandaloneCrateCli, requiresStandaloneCrateCli } from '../../package/crates-public-consumer-proof.script.ts';
import { inspectPublicCrate } from '../../package/crates-publication.service.ts';
import { planRegistryPublication } from '../../package/registry-publication-plan.script.ts';
import { readRegistryGithub, readRegistryWorkflowArtifact, registryEvidenceSha256 } from './registry-workflow-artifact.service.ts';

const repository = 'CartagoGit/yampdf';
const shaPattern = /^[a-f0-9]{64}$/u;
function ensure(value: unknown, detail: string): asserts value { if (!value) throw new Error(detail); }
export interface CrateProofIdentity {
	version: string; commit: string; promotion: number; certifiedCandidate: string; workflowCommit: string; run: number; attempt: number; archiveSha256: string;
}
export function validateCratesConsumerProof(proof: unknown, expected: CrateProofIdentity, requireNativeCli = false): Record<string, unknown> {
	ensure(proof && typeof proof === 'object' && !Array.isArray(proof), 'Expected public crate proof');
	const row = proof as Record<string, unknown>;
	ensure(row.schemaVersion === 1 && row.kind === 'crates-public-default-consumer' && row.registry === 'crates.io' && row.package === 'yampdf'
		&& Object.entries(expected).every(([key, value]) => row[key] === value)
		&& row.defaultRender === true && row.inspectPages === 1 && row.mergedPages === 2 && row.save === true && row.warmNetwork === 'none' && row.oracle === 'qpdf+pdftotext' && row.geometry === 'A5' && row.cleanup === true
		&& ['coldPdfSha256', 'warmPdfSha256', 'cargoLockSha256', 'engineRecordSha256', 'mergedPdfSha256'].every(key => typeof row[key] === 'string' && shaPattern.test(row[key] as string))
		&& typeof row.toolboxImage === 'string' && /^sha256:[a-f0-9]{64}$/u.test(row.toolboxImage), 'Public crate consumer proof differs');
	ensure(matchesStandaloneCrateCli(row.nativeCli, expected.version, requireNativeCli), 'Public crate standalone CLI proof differs');
	return row;
}
export function updateCratesLedger(raw: string, receipt: Record<string, unknown>): string {
	const ledger = JSON.parse(raw);
	const version = String(receipt.version); const commit = String(receipt.commit);
	ensure(tryParseVersion(version) && ledger.components?.core?.releasedVersion === version && ledger.components.core.releasedCommit === commit,
		'Public crate receipt must match current independently released core');
	const existing = ledger.publicationReceipts?.core;
	if (existing?.version) ensure(compareVersions(version, existing.version) >= 0, 'Cannot regress crate publication');
	if (existing?.version === version) {
		ensure(existing.commit === commit && existing.archiveSha256 === receipt.archiveSha256, 'Immutable crate receipt conflict');
		return raw;
	}
	ledger.published ??= {}; ledger.published.core = version;
	ledger.components.core.publishedVersion = version;
	ledger.publicationReceipts ??= {}; ledger.publicationReceipts.core = receipt;
	ledger.publicationHistory ??= {}; ledger.publicationHistory.core ??= {}; ledger.publicationHistory.core[version] = receipt;
	return JSON.stringify(ledger, null, 2) + '\n';
}
async function main() {
	const { values } = parseArgs({ options: {
		candidate: { type: 'string' }, tag: { type: 'string' }, promotion: { type: 'string' },
		'workflow-promotion': { type: 'string' }, run: { type: 'string' }, attempt: { type: 'string' }, record: { type: 'boolean' },
	}, strict: true });
	const { candidate, tag } = values;
	const numbers = [values.promotion, values['workflow-promotion'], values.run, values.attempt];
	ensure(candidate && tag && numbers.every(value => /^[1-9]\d*$/u.test(value ?? '') && Number.isSafeInteger(Number(value))), 'Exact candidate, tag, promotion, workflow promotion, run and attempt required');
	const [promotion, workflowPromotion, run, attempt] = numbers.map(Number) as [number, number, number, number];
	const plan = await planRegistryPublication('core', { directory: candidate, tag, promotion });
	const admitted = plan.verifiedCandidate;
	ensure(admitted && admitted.archives.length === 1 && plan.registry === 'crates.io' && plan.onboarding.package === 'yampdf', 'Certified crate admission failed');
	const archive = admitted.archives[0]!;
	const workflow = JSON.parse(readRegistryGithub(`actions/runs/${run}/attempts/${attempt}`).toString());
	ensure(workflow.id === run && workflow.run_attempt === attempt && workflow.path === '.github/workflows/publish-crates.yml'
		&& workflow.event === 'workflow_dispatch' && workflow.status === 'completed' && workflow.conclusion === 'success'
		&& workflow.head_branch === 'main' && workflow.repository?.full_name === repository && workflow.head_repository?.full_name === repository
		&& /^[a-f0-9]{40}$/u.test(workflow.head_sha), 'Expected successful exact crate workflow');
	const jobs = JSON.parse(readRegistryGithub(`actions/runs/${run}/attempts/${attempt}/jobs?per_page=100`).toString());
	ensure(jobs.total_count <= 100 && ['publish', 'public-consumer'].every(name => jobs.jobs.filter((job: any) => job.name === name && job.conclusion === 'success').length === 1), 'Missing successful publication or public consumer job');
	const authority = JSON.parse(execFileSync('gh', ['pr', 'view', String(workflowPromotion), '--json', 'number,state,baseRefName,headRefName,headRefOid,mergeCommit'], { cwd: ROOT, encoding: 'utf8', timeout: 30_000 })) as Promotion;
	const runner: CommandRunner = (command, args, cwd = ROOT) => { const result = spawnSync(command, [...args], { cwd, encoding: 'utf8', timeout: 60_000, maxBuffer: 8 * 1024 * 1024 }); return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' }; };
	assertMergedPromotion(authority, authority.headRefOid, workflow.head_sha);
	assertSameTree(treeRevision(authority.headRefOid, ROOT), treeRevision(workflow.head_sha, ROOT));
	verifyPrChecks(runner, authority); verifyTaggedCandidateCertification(runner, authority.headRefOid);
	git(['merge-base', '--is-ancestor', admitted.commit, workflow.head_sha], ROOT);
	git(['merge-base', '--is-ancestor', workflow.head_sha, 'refs/remotes/origin/main'], ROOT);
	const catalog = JSON.parse(git(['show', `${workflow.head_sha}:releases/distribution.json`], ROOT));
	ensure(catalog.publishers?.core?.registryWriteAuthorized === true && catalog.publishers.core.workflow === 'publish-crates.yml' && catalog.publishers.core.environment === 'publish-crates', 'Workflow authority differs');
	const publication = JSON.parse(readRegistryWorkflowArtifact(run, attempt, 'crates-publication', 'crates-publication.json', workflow.head_sha).toString());
	ensure(publication.kind === 'verified-crates-publication' && publication.registry === 'crates.io' && publication.package === 'yampdf'
		&& publication.version === admitted.version && publication.commit === admitted.commit && publication.certifiedCandidate === admitted.certifiedCandidate
		&& publication.promotion === promotion && publication.sha256 === archive.sha256 && publication.workflowCommit === workflow.head_sha
		&& publication.run === run && publication.attempt === attempt, 'Publication evidence differs');
	const publicBytes = readRegistryWorkflowArtifact(run, attempt, 'crates-public-consumer', 'crates-public-consumer.json', workflow.head_sha);
	const proof = validateCratesConsumerProof(JSON.parse(publicBytes.toString()), { version: admitted.version, commit: admitted.commit,
		promotion, certifiedCandidate: admitted.certifiedCandidate, workflowCommit: workflow.head_sha, run, attempt, archiveSha256: archive.sha256 }, requiresStandaloneCrateCli(admitted.commit));
	ensure((await inspectPublicCrate(admitted.version, archive.sha256)).matching, 'Public crate not verified');
	const receipt = { schemaVersion: 1, kind: 'verified-crates-publication', registry: 'crates.io', package: 'yampdf',
		version: admitted.version, commit: admitted.commit, componentTag: admitted.tag, packagePromotion: promotion,
		workflowCommit: workflow.head_sha, workflowPromotion, run, attempt, archiveSha256: archive.sha256, archiveBytes: archive.bytes,
		publicConsumer: proof, publicProofSha256: registryEvidenceSha256(publicBytes), observedAt: new Date().toISOString() };
	const path = join(ROOT, 'releases/state.json'); const raw = readFileSync(path, 'utf8'); const after = updateCratesLedger(raw, receipt);
	if (values.record && after !== raw) {
		const pending = `${path}.${randomUUID()}.pending`;
		try { writeFileSync(pending, after, { flag: 'wx', mode: 0o644 }); ensure(readFileSync(path, 'utf8') === raw, 'Concurrent ledger modification'); renameSync(pending, path); }
		finally { rmSync(pending, { force: true }); }
	}
	console.log(JSON.stringify({ receipt, recorded: Boolean(values.record) }, null, 2));
}
if (import.meta.main) {
	try { await main(); }
	catch { console.error('Crate publication recording requires exact successful workflow evidence and ordinary public consumer proof.'); process.exitCode = 1; }
}
