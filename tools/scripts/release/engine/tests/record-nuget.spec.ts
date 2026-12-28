import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { updateNugetLedger, validateNugetPublicationEvidence, validateNugetPublicEvidence, validateNugetRecoveryJobs, verifyNugetRecoveryCandidate, validateNugetSubmissionEvidence, type NugetWorkflowIdentity } from '../record-nuget.script.ts';
import { type AdmittedNugetCandidate } from '../../../package/nuget-publication.script.ts';
import { nugetSha256 } from '../../../package/nuget-publication.service.ts';

const version = '0.2.9';
const commit = 'a'.repeat(40);
const candidateArchive = { sha256: 'a'.repeat(64), bytes: 42, contentSha256: 'b'.repeat(64), members: 3 };
const publicArchive = { ...candidateArchive, sha256: 'c'.repeat(64), bytes: 60 };
const archive = { kind: 'archive' as const, name: `YamPdf.${version}.nupkg`, bytes: candidateArchive.bytes, sha256: candidateArchive.sha256 };
const candidate: AdmittedNugetCandidate = { version, tag: `dotnet/v${version}`, commit, promotion: 79, certifiedCandidate: 'b'.repeat(40), status: 'awaiting-registry-verification',
	archives: [archive], directory: '/fixture', path: '/fixture/package.nupkg', archive, identity: candidateArchive, registryAuthorized: true,
	manifestSha256: 'd'.repeat(64), worker: { release: 'v0.37.0', revision: 'c'.repeat(40), sha256: 'e'.repeat(64), bytes: 42 },
	engine: { version: '158.0.8127.107', archiveSha256: 'f'.repeat(64) } };
const workflow: NugetWorkflowIdentity = { commit: 'd'.repeat(40), promotion: 80, certifiedCandidate: 'e'.repeat(40), run: 1, attempt: 2 };
const privateProofSha256 = 'f'.repeat(64);
const publication = { kind: 'verified-nuget-publication', registry: 'nuget.org', package: 'YamPdf', version, commit, componentTag: candidate.tag,
	promotion: candidate.promotion, certifiedCandidate: candidate.certifiedCandidate, workflowCommit: workflow.commit, workflowPromotion: workflow.promotion,
	workflowCertifiedCandidate: workflow.certifiedCandidate, run: workflow.run, attempt: workflow.attempt, privateProofSha256, registryAuthorized: true,
	candidateArchive, observation: { status: 'verified', archive: publicArchive, repositorySignaturesVerified: true } };
const phase = { bytes: 100, milliseconds: 42, sha256: 'a'.repeat(64), mergedPages: 2, mergedSha256: 'b'.repeat(64) };
const proof = { kind: 'dotnet-public-installed-default-render-v1', status: 'passed', version, source: commit, packageSha256: publicArchive.sha256,
	origin: 'https://api.nuget.org/v3/index.json', manifestSha256: candidate.manifestSha256, scratchRemoved: true, runtime: '10.0.405',
	worker: candidate.worker, engine: { ...candidate.engine, binarySha256: 'c'.repeat(64), recordSha256: 'd'.repeat(64) },
	cold: { ...phase, network: 'bridge', log: 'managed cold passed: 100 bytes' }, warm: { ...phase, network: 'none', log: 'managed warm passed: 100 bytes' } };
const publicEvidence = { kind: 'verified-nuget-public-consumer', version, commit, workflowCommit: workflow.commit, run: workflow.run, attempt: workflow.attempt,
	candidateArchive, publicationArchive: publicArchive, repositorySignaturesVerified: true, proof, proofSha256: nugetSha256(JSON.stringify(proof, null, 2) + '\n') };

test('requires exact NuGet signed archive, original candidate, private proof and same protected workflow attempt', () => {
	expect(validateNugetPublicationEvidence(publication, candidate, publicArchive, privateProofSha256, workflow)).toEqual(publication);
	for (const wrong of [{ ...publication, attempt: 3 }, { ...publication, commit: 'wrong' }, { ...publication, privateProofSha256: 'wrong' },
		{ ...publication, candidateArchive: { ...candidateArchive, sha256: 'wrong' } }, { ...publication, observation: { ...publication.observation, repositorySignaturesVerified: false } },
		{ ...publication, observation: { ...publication.observation, archive: { ...publicArchive, sha256: 'wrong' } } }])
		expect(() => validateNugetPublicationEvidence(wrong, candidate, publicArchive, privateProofSha256, workflow)).toThrow('differs');
});

test('requires ordinary actual public installed signed bytes and unchanged proof with disconnected warm operation', () => {
	expect(validateNugetPublicEvidence(publicEvidence, candidate, publicArchive, workflow)).toEqual(proof);
	for (const wrong of [{ ...publicEvidence, attempt: 1 }, { ...publicEvidence, proofSha256: 'e'.repeat(64) },
		{ ...publicEvidence, proof: { ...proof, packageSha256: candidateArchive.sha256 } }, { ...publicEvidence, proof: { ...proof, warm: { ...proof.warm, network: 'bridge' } } },
		{ ...publicEvidence, publicationArchive: { ...publicArchive, contentSha256: 'wrong' } }])
		expect(() => validateNugetPublicEvidence(wrong, candidate, publicArchive, workflow)).toThrow();
});

test('records independent NuGet release monotonically, preserves other receipts and exact retry is inert', () => {
	const raw = JSON.stringify({ components: { dotnet: { releasedVersion: version, releasedCommit: commit, publishedVersion: null }, core: { publishedVersion: '0.15.0' } },
		published: { core: '0.15.0' }, publicationReceipts: { core: { version: '0.15.0' } }, publicationHistory: { core: { '0.15.0': { version: '0.15.0' } } } });
	const receipt = { version, commit, candidateArchive, publicArchive, repositorySignaturesVerified: true, publicConsumer: proof };
	const updated = updateNugetLedger(raw, receipt);
	expect(JSON.parse(updated)).toMatchObject({ published: { core: '0.15.0', dotnet: version }, publicationReceipts: { core: { version: '0.15.0' }, dotnet: receipt }, publicationHistory: { core: { '0.15.0': { version: '0.15.0' } }, dotnet: { [version]: receipt } } });
	expect(updateNugetLedger(updated, receipt)).toBe(updated);
	expect(() => updateNugetLedger(updated, { ...receipt, publicArchive: { ...publicArchive, sha256: 'wrong' } })).toThrow('conflict');
	expect(() => updateNugetLedger(raw, { ...receipt, version: '0.2.8' })).toThrow('independently released');
});

const publishStep = 'Publish exact admitted package or verify matching existing signed bytes';
const indexingLog = `publish\t${publishStep}\t2026-12-21T00:32:59Z Exact public NuGet package did not become visible within the bounded observation window`;
const recoveryJobs = [
	{ name: 'candidate / stage-candidate', conclusion: 'success' }, { name: 'qualify', conclusion: 'success' },
	{ name: 'publish', conclusion: 'failure', steps: [
		{ name: 'Verify exact candidate and signature-aware public preflight before OIDC', conclusion: 'success' },
		{ name: 'Exchange trusted publisher identity', conclusion: 'success' }, { name: publishStep, conclusion: 'failure' },
	] }, { name: 'public-consumer', conclusion: 'skipped' },
];
test('indexing recovery requires completed original qualification, OIDC and exact original visibility failure', () => {
	expect(() => validateNugetRecoveryJobs(recoveryJobs, indexingLog)).not.toThrow();
	for (const jobs of [recoveryJobs.slice(1), recoveryJobs.map(job => job.name === 'qualify' ? { ...job, conclusion: 'failure' } : job),
		recoveryJobs.map(job => job.name === 'publish' ? { ...job, steps: job.steps?.slice(1) } : job), recoveryJobs.map(job => job.name === 'publish' ? { ...job, conclusion: 'success' } : job)])
		expect(() => validateNugetRecoveryJobs(jobs, indexingLog)).toThrow();
	expect(() => validateNugetRecoveryJobs(recoveryJobs, 'invalid API key')).toThrow('reason differs');
});
test('indexing recovery rechecks exact original GitHub candidate ZIP identity and retained bytes', () => {
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-nuget-recovery-test-'));
	try {
		const archive = `YamPdf.${version}.nupkg`;
		const names = ['SHA256SUMS', 'provenance.json', 'receipt.json', archive];
		for (const name of names) writeFileSync(join(directory, name), name);
		execFileSync('zip', ['-q', 'candidate.zip', ...names], { cwd: directory });
		const zip = readFileSync(join(directory, 'candidate.zip'));
		const artifact = { name: `registry-candidate-${workflow.run}-${workflow.attempt}`, id: 33, expired: false, digest: `sha256:${nugetSha256(zip)}`, workflow_run: { id: workflow.run, head_sha: workflow.commit } };
		const read = (path: string) => path.endsWith('/zip') ? zip : Buffer.from(JSON.stringify({ total_count: 1, artifacts: [artifact] }));
		expect(verifyNugetRecoveryCandidate(directory, archive, workflow, read)).toEqual({ artifactId: 33, artifactSha256: nugetSha256(zip) });
		writeFileSync(join(directory, archive), 'changed');
		expect(() => verifyNugetRecoveryCandidate(directory, archive, workflow, read)).toThrow('bytes differ');
		expect(() => verifyNugetRecoveryCandidate(directory, archive, workflow, path => path.endsWith('/zip') ? zip : Buffer.from(JSON.stringify({ total_count: 1, artifacts: [{ ...artifact, digest: 'wrong' }] })))).toThrow('digest differs');
	} finally { rmSync(directory, { recursive: true, force: true }); }
});


test('new NuGet recovery submission receipt requires original exact candidate, qualification and workflow attempt', () => {
	const submission = { ...publication, kind: 'nuget-submission', schemaVersion: 1, status: 'accepted' };
	expect(validateNugetSubmissionEvidence(submission, candidate, privateProofSha256, workflow)).toEqual(submission);
	expect(validateNugetSubmissionEvidence({ ...submission, status: 'uncertain', diagnostic: 'timeout' }, candidate, privateProofSha256, workflow)).toMatchObject({ status: 'uncertain' });
	for (const wrong of [{ ...submission, status: 'prepared' }, { ...submission, status: 'rejected' }, { ...submission, status: 'uncertain', diagnostic: 'http-403' }, { ...submission, attempt: 9 }, { ...submission, privateProofSha256: 'wrong' }])
		expect(() => validateNugetSubmissionEvidence(wrong, candidate, privateProofSha256, workflow)).toThrow('differs');
});
