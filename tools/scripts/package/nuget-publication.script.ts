import { copyFileSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { parseWorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { git, ROOT } from '../release/engine/git.helper.ts';
import { verifyRegistryWorkflowSource } from '../release/release.script.ts';
import { planRegistryPublication } from './registry-publication-plan.script.ts';
import { awaitNugetPublication, inspectNugetArchive, nugetPackage, nugetSha256, nugetSource, observeNugetVersion, preflightNugetPublication, pushNugetArchive, NugetUploadFailure, type NugetUploadDiagnostic, type NugetArchiveIdentity, type NugetObservation } from './nuget-publication.service.ts';

const repository = 'CartagoGit/yampdf';
const workflow = 'publish-nuget.yml';
const digest = /^[a-f0-9]{64}$/u;
const managed = 'product/yampdf/bindings/dotnet/src';
const manifestPath = `${managed}/worker-assets.json`;
function ensure(value: unknown, detail: string): asserts value { if (!value) throw new Error(detail); }

export interface NugetPublicationRequest {
	directory: string;
	tag: string;
	promotion: number;
	proof?: string;
	submissionProof?: string;
	apply: boolean;
}

export async function admitNugetCandidate(request: NugetPublicationRequest, root = ROOT) {
	const plan = await planRegistryPublication('dotnet', { directory: request.directory, tag: request.tag, promotion: request.promotion }, root);
	const admitted = plan.verifiedCandidate;
	ensure(admitted && admitted.archives.length === 1 && plan.registry === 'nuget.org' && plan.onboarding.package === nugetPackage, 'Certified NuGet candidate admission failed');
	const archive = admitted.archives[0]!;
	ensure(archive.name === `YamPdf.${admitted.version}.nupkg`, 'Certified NuGet archive name differs');
	const path = join(request.directory, archive.name);
	const identity = inspectNugetArchive(path, admitted.version, false);
	ensure(identity.sha256 === archive.sha256 && identity.bytes === archive.bytes, 'Certified NuGet archive bytes differ');
	for (const required of [`${managed}/WorkerProvisionService.cs`, `${managed}/WorkerCacheSecurityService.cs`, 'tools/scripts/package/dotnet-default-proof.script.ts'])
		git(['cat-file', '-e', `${admitted.commit}:${required}`], root);
	const manifestRaw = git(['show', `${admitted.commit}:${manifestPath}`], root);
	const manifest = parseWorkerAssetManifest(JSON.parse(manifestRaw));
	const worker = manifest.assets.find(asset => asset.target === 'linux-x64-glibc');
	ensure(worker, 'Certified managed NuGet worker has no public consumer platform');
	const pin = JSON.parse(git(['show', `${manifest.revision}:product/yampdf/core/toolchain/chrome-headless-shell.json`], root));
	const target = pin.targets['linux-x64-glibc'];
	ensure(typeof pin.version === 'string' && typeof target?.sha256 === 'string' && digest.test(target.sha256), 'Certified NuGet worker lacks exact engine pin');
	return { ...admitted, directory: request.directory, path, archive, identity, registryAuthorized: plan.onboarding.registryWriteAuthorized,
		manifestSha256: nugetSha256(manifestRaw), worker: { release: manifest.releaseTag, revision: manifest.revision, sha256: worker.sha256, bytes: worker.bytes },
		engine: { version: pin.version as string, archiveSha256: target.sha256 as string } };
}
export type AdmittedNugetCandidate = Awaited<ReturnType<typeof admitNugetCandidate>>;

export function validateNugetConsumerProof(proof: unknown, candidate: AdmittedNugetCandidate, origin: 'private' | 'public', packageSha256: string): Record<string, unknown> {
	ensure(proof && typeof proof === 'object' && !Array.isArray(proof), 'Expected actual NuGet consumer proof');
	const row = proof as Record<string, unknown>;
	const actualOrigin = origin === 'private' ? '/proof/feed' : nugetSource;
	const record = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
	const hash = (value: unknown) => typeof value === 'string' && digest.test(value);
	const positiveInteger = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
	ensure(row.kind === `dotnet-${origin}-installed-default-render-v1` && row.status === 'passed'
		&& row.version === candidate.version && row.source === candidate.commit && row.packageSha256 === packageSha256
		&& row.origin === actualOrigin && row.manifestSha256 === candidate.manifestSha256 && row.scratchRemoved === true
		&& typeof row.runtime === 'string' && /^\d+\.\d+\.\d+$/u.test(row.runtime), 'NuGet installed package proof identity differs');
	const worker = record(row.worker);
	const engine = record(row.engine);
	ensure(Object.entries(candidate.worker).every(([key, value]) => worker[key] === value)
		&& Object.entries(candidate.engine).every(([key, value]) => engine[key] === value)
		&& hash(engine.binarySha256) && hash(engine.recordSha256), 'NuGet installed worker or engine proof differs');
	for (const mode of ['cold', 'warm']) {
		const phase = record(row[mode]);
		ensure(phase.network === (mode === 'cold' ? 'bridge' : 'none') && positiveInteger(phase.bytes)
			&& typeof phase.milliseconds === 'number' && Number.isSafeInteger(phase.milliseconds) && phase.milliseconds >= 0 && hash(phase.sha256)
			&& phase.mergedPages === 2 && hash(phase.mergedSha256) && phase.log === `managed ${mode} passed: ${phase.bytes} bytes`, 'NuGet actual cold/warm PDF consumer proof differs');
	}
	return row;
}

function proofFromFile(path: string | undefined, candidate: AdmittedNugetCandidate) {
	ensure(path, 'Exact private NuGet proof is required before publication');
	const bytes = readFileSync(path);
	ensure(bytes.length > 0 && bytes.length <= 64 * 1024, 'NuGet private consumer proof exceeds its bound');
	validateNugetConsumerProof(JSON.parse(bytes.toString()), candidate, 'private', candidate.identity.sha256);
	return nugetSha256(bytes);
}

function workflowContext() {
	const values = { commit: process.env.GITHUB_SHA ?? '', run: Number(process.env.GITHUB_RUN_ID), attempt: Number(process.env.GITHUB_RUN_ATTEMPT) };
	ensure(process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REPOSITORY === repository && process.env.GITHUB_REF === 'refs/heads/main'
		&& process.env.GITHUB_WORKFLOW_REF === `${repository}/.github/workflows/${workflow}@refs/heads/main`
		&& /^[a-f0-9]{40}$/u.test(values.commit) && Number.isSafeInteger(values.run) && values.run > 0 && Number.isSafeInteger(values.attempt) && values.attempt > 0,
		'NuGet publication requires the exact canonical protected main workflow');
	return values;
}

export interface NugetPublicationDependencies {
	admit: typeof admitNugetCandidate;
	observe: typeof observeNugetVersion;
	context: typeof workflowContext;
	source: typeof verifyRegistryWorkflowSource;
	proof: typeof proofFromFile;
	ancestor: (ancestor: string, descendant: string, root: string) => void;
	credential: () => string;
	upload: typeof pushNugetArchive;
	report: (message: string) => void;
	pause: (milliseconds: number) => Promise<void>;
}
const defaults: NugetPublicationDependencies = { admit: admitNugetCandidate, observe: observeNugetVersion, context: workflowContext,
	source: verifyRegistryWorkflowSource, proof: proofFromFile, ancestor: (ancestor, descendant, root) => { git(['merge-base', '--is-ancestor', ancestor, descendant], root); },
	credential: () => process.env.NUGET_API_KEY ?? '', upload: pushNugetArchive, report: message => console.error(message),
	pause: ms => new Promise(resolve => setTimeout(resolve, ms)) };

type SubmissionStatus = 'prepared' | 'accepted' | 'uncertain' | 'rejected' | 'already-public';
function submissionJournal(path: string, identity: Record<string, unknown>) {
	let initialized = false;
	return (status: SubmissionStatus, diagnostic?: NugetUploadDiagnostic) => {
		const bytes = JSON.stringify({ ...identity, schemaVersion: 1, kind: 'nuget-submission', status,
			...(diagnostic ? { diagnostic } : {}), observedAt: new Date().toISOString() }, null, 2) + '\n';
		if (!initialized) { writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 }); initialized = true; return; }
		const pending = `${path}.${randomUUID()}.pending`;
		try { writeFileSync(pending, bytes, { flag: 'wx', mode: 0o600 }); renameSync(pending, path); }
		finally { rmSync(pending, { force: true }); }
	};
}

/** Read-only qualification and immutable registry publication share the exact admission path. */
export async function publishNugetCandidate(request: NugetPublicationRequest, root = ROOT, deps = defaults) {
	const candidate = await deps.admit(request, root);
	const privateProofSha256 = deps.proof(request.proof, candidate);
	const observe = () => deps.observe(candidate.version, candidate.identity);
	let observation: NugetObservation = await preflightNugetPublication(observe, deps.pause);
	const identity = { kind: 'verified-nuget-publication', registry: 'nuget.org', package: nugetPackage, version: candidate.version, commit: candidate.commit,
		componentTag: candidate.tag, promotion: candidate.promotion, certifiedCandidate: candidate.certifiedCandidate,
		candidateArchive: candidate.identity, privateProofSha256, registryAuthorized: candidate.registryAuthorized };
	if (!request.apply) return { ...identity, observation, needsWrite: observation.status === 'missing', registryWrites: 0 };
	ensure(request.submissionProof && isAbsolute(request.submissionProof) && request.submissionProof.endsWith('.json'), 'Exact submission proof output is required for hosted publication');
	const context = deps.context();
	const authority = deps.source(context.commit, 'dotnet', workflow, 'publish-nuget');
	ensure(candidate.registryAuthorized && authority.authorized, 'Certified NuGet registry publication is unauthorized');
	deps.ancestor(candidate.commit, authority.commit, root);
	const journal = submissionJournal(request.submissionProof, { ...identity, workflowCommit: context.commit, workflowPromotion: authority.promotion,
		workflowCertifiedCandidate: authority.certifiedCandidate, run: context.run, attempt: context.attempt });
	let uploaded = false;
	let failure: NugetUploadFailure | undefined;
	if (observation.status === 'missing') {
		const scratch = mkdtempSync(join(tmpdir(), 'yampdf-nuget-publish-'));
		try {
			const archivePath = join(scratch, candidate.archive.name);
			copyFileSync(candidate.path, archivePath);
			const exact: NugetArchiveIdentity = inspectNugetArchive(archivePath, candidate.version, false);
			ensure(exact.sha256 === candidate.identity.sha256 && exact.bytes === candidate.identity.bytes, 'NuGet exact candidate changed before upload');
			ensure(deps.source(context.commit, 'dotnet', workflow, 'publish-nuget').authorized, 'NuGet workflow authority changed before upload');
			const credential = deps.credential();
			ensure(credential, 'NuGet trusted publication credential is unavailable');
			journal('prepared');
			try { deps.upload(scratch, candidate.archive.name, credential); uploaded = true; }
			catch (error) { failure = error instanceof NugetUploadFailure ? error : new NugetUploadFailure('unknown'); }
			journal(uploaded ? 'accepted' : failure?.definitive ? 'rejected' : 'uncertain', failure?.diagnostic);
		} finally { rmSync(scratch, { recursive: true, force: true }); }
		if (failure?.definitive) {
			observation = await preflightNugetPublication(observe, deps.pause);
			if (observation.status !== 'verified') throw failure;
		} else {
			const status = failure ? `NuGet submission outcome uncertain (${failure.diagnostic})` : `NuGet accepted ${nugetPackage} ${candidate.version}`;
			deps.report(`${status}. Waiting for the signed public package. If indexing times out, recover this attempt without resubmitting.`);
			observation = await awaitNugetPublication(observe, deps.pause);
		}
	} else journal('already-public');
	return { ...identity, observation, uploaded, workflowCommit: context.commit, workflowPromotion: authority.promotion,
		workflowCertifiedCandidate: authority.certifiedCandidate, run: context.run, attempt: context.attempt };
}

async function main() {
	const { values } = parseArgs({ options: { candidate: { type: 'string' }, tag: { type: 'string' }, promotion: { type: 'string' }, proof: { type: 'string' }, apply: { type: 'boolean', default: false }, 'public-proof': { type: 'string' }, 'publication-proof': { type: 'string' }, 'submission-proof': { type: 'string' } }, strict: true });
	ensure(values.candidate && values.tag && /^[1-9]\d*$/u.test(values.promotion ?? '') && Number.isSafeInteger(Number(values.promotion)), 'Supply exact candidate, component tag and historical promotion');
	const request: NugetPublicationRequest = { submissionProof: values['submission-proof'], directory: values.candidate, tag: values.tag, promotion: Number(values.promotion), proof: values.proof, apply: values.apply };
	if (values['public-proof']) {
		ensure(!values.apply && values['publication-proof'], 'Public consumer verification is read-only and requires publication proof');
		const candidate = await admitNugetCandidate(request);
		const observation = await observeNugetVersion(candidate.version, candidate.identity);
		ensure(observation.status === 'verified', 'Expected exact signed public NuGet package');
		const publication = JSON.parse(readFileSync(values['publication-proof'], 'utf8'));
		const context = workflowContext();
		ensure(publication.kind === 'verified-nuget-publication' && publication.workflowCommit === context.commit && publication.run === context.run && publication.attempt === context.attempt && publication.commit === candidate.commit && publication.version === candidate.version
			&& publication.candidateArchive?.sha256 === candidate.identity.sha256 && publication.observation?.status === 'verified'
			&& publication.observation?.archive?.sha256 === observation.archive.sha256 && publication.observation?.repositorySignaturesVerified === true,
			'Public NuGet archive differs from publication evidence');
		const bytes = readFileSync(values['public-proof']);
		ensure(bytes.length > 0 && bytes.length <= 64 * 1024, 'NuGet public consumer proof exceeds its bound');
		const proof = validateNugetConsumerProof(JSON.parse(bytes.toString()), candidate, 'public', observation.archive.sha256);
		console.log(JSON.stringify({ kind: 'verified-nuget-public-consumer', version: candidate.version, commit: candidate.commit, candidateArchive: candidate.identity,
			publicationArchive: observation.archive, repositorySignaturesVerified: true, proof, proofSha256: nugetSha256(bytes), workflowCommit: publication.workflowCommit,
			run: publication.run, attempt: publication.attempt }));
		return;
	}
	console.log(JSON.stringify(await publishNugetCandidate(request)));
}
if (import.meta.main) {
	try { await main(); }
	catch (error) { console.error(error instanceof Error ? error.message : 'Exact NuGet publication admission failed'); process.exitCode = 1; }
}
