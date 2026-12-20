import { execFileSync } from 'node:child_process';
import { closeSync, existsSync, fsyncSync, lstatSync, openSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { randomUUID } from 'node:crypto';
import catalog from '../../../releases/distribution.json';
import { git, ROOT } from '../release/engine/git.helper.ts';
import { verifyRegistryWorkflowSource } from '../release/release.script.ts';
import { readRegistryWorkflowArtifact } from '../release/engine/registry-workflow-artifact.service.ts';
import { admitMavenCandidate } from './maven-public-consumer-proof.script.ts';
import { inspectPublicMaven, mavenBearer, publishCertifiedMaven, signMavenBundle, validateMavenAuthority, mavenPublicationIdentity, type MavenJournal } from './maven-publication.service.ts';
import { validateMavenConsumerReceipt } from './public-consumer-receipt.service.ts';

function readJournal(path: string): MavenJournal | null {
	if (!existsSync(path)) return null;
	const metadata = lstatSync(path);
	if (!metadata.isFile() || metadata.isSymbolicLink() || metadata.size > 4096) throw new Error('Invalid Maven journal file');
	return JSON.parse(readFileSync(path, 'utf8')) as MavenJournal;
}

function writeJournal(path: string, value: MavenJournal): void {
	const pending = `${path}.${randomUUID()}.pending`;
	const descriptor = openSync(pending, 'wx', 0o600);
	try { writeFileSync(descriptor, JSON.stringify(value)); fsyncSync(descriptor); }
	finally { closeSync(descriptor); }
	renameSync(pending, path);
	const directory = openSync(dirname(path), 'r');
	try { fsyncSync(directory); } finally { closeSync(directory); }
}

const ghRead = (path: string) => JSON.parse(execFileSync('gh', ['api', '--method', 'GET', path],
	{ cwd: ROOT, timeout: 30_000, maxBuffer: 8 * 1024 * 1024, encoding: 'utf8' }));
interface PreviousRun { id: number; run_attempt: number; display_title: string; head_sha: string; status: string }
interface RunJobs { total_count: number; jobs: { name: string; steps?: { name: string; conclusion: string | null }[] }[] }

/** Recover exact journal from any previous upload-bearing attempt. A missing journal after an ambiguous attempt is a blocker. */
export function recoverMavenJournal(tag: string, currentRun: number, currentAttempt: number, identity: string, since: string,
	read = ghRead, artifact = readRegistryWorkflowArtifact): MavenJournal | null {
	const endpoint = 'repos/CartagoGit/yampdf/actions';
	const prefix = `${endpoint}/workflows/publish-maven.yml/runs?branch=main&event=workflow_dispatch&per_page=100&created=${encodeURIComponent(`>=${since}`)}`;
	const history = read(prefix) as { total_count: number; workflow_runs: PreviousRun[] };
	if (!Array.isArray(history.workflow_runs) || history.total_count > 100) throw new Error('Maven workflow history requires bounded recovery');
	const matches = history.workflow_runs.filter(run => run.display_title === `Maven Central ${tag} (publish)`)
		.sort((a, b) => a.id - b.id);
	let latest: MavenJournal | null = null;
	for (const run of matches) {
		const lastAttempt = run.id === currentRun ? currentAttempt - 1 : run.run_attempt;
		if (run.id !== currentRun && run.status !== 'completed') throw new Error('Another Maven release attempt is active');
		if (!Number.isSafeInteger(lastAttempt) || lastAttempt < 0 || lastAttempt > 20) throw new Error('Maven workflow attempts exceed recovery bound');
		for (let attempt = 1; attempt <= lastAttempt; attempt++) {
			const jobs = read(`${endpoint}/runs/${run.id}/attempts/${attempt}/jobs?per_page=100`) as RunJobs;
			if (!Array.isArray(jobs.jobs) || jobs.total_count > 100) throw new Error('Maven workflow job history unavailable');
			const publish = jobs.jobs.find(job => job.name === 'publish');
			const step = publish?.steps?.find(item => item.name === 'Publish Maven artifacts');
			if (!step || step.conclusion === 'skipped') continue;
			let journal: MavenJournal;
			try { journal = JSON.parse(artifact(run.id, attempt, 'maven-deployment', 'maven-deployment.json', run.head_sha).toString()); }
			catch { throw new Error('Prior Maven upload-bearing attempt lacks a recoverable deployment receipt'); }
			if (journal.identity !== identity || (latest?.bundleSha256 && latest.bundleSha256 !== journal.bundleSha256)
				|| (latest?.deploymentId && latest.deploymentId !== journal.deploymentId))
				throw new Error('Prior Maven deployment journals conflict');
			latest = journal;
		}
	}
	return latest;
}

async function main() {
	const { values } = parseArgs({ options: {
		candidate: { type: 'string' }, tag: { type: 'string' }, promotion: { type: 'string' }, proof: { type: 'string' },
		journal: { type: 'string' }, publish: { type: 'boolean', default: false },
		'recover-journal': { type: 'boolean', default: false },
	}, strict: true });
	const { candidate: directory, tag, promotion, proof, journal } = values;
	if (!directory || !tag || !promotion || !/^[1-9]\d*$/u.test(promotion)) throw new Error('Provide exact Maven candidate, tag and promotion');
	const admission = await admitMavenCandidate({ directory, tag, promotion: Number(promotion) });
	const { plan, admitted, candidate, proofExpectation } = admission;
	const policy = catalog.publishers.java;
	const fingerprint = validateMavenAuthority(candidate.package, policy.verifiedNamespace, policy.signingFingerprint);
	if (!plan.onboarding.registryWriteAuthorized || !policy.registryWriteAuthorized || !policy.signingKeyVerified) {
		if (values.publish || values['recover-journal']) throw new Error('Maven registry publication is unauthorized');
		console.log(JSON.stringify({ admitted, authorized: false, registryWrites: 0 }));
		return;
	}
	if (process.env.GITHUB_ACTIONS !== 'true' || process.env.GITHUB_REPOSITORY !== 'CartagoGit/yampdf'
		|| process.env.GITHUB_REF !== 'refs/heads/main'
		|| process.env.GITHUB_WORKFLOW_REF !== 'CartagoGit/yampdf/.github/workflows/publish-maven.yml@refs/heads/main')
		throw new Error('Maven publication requires the owner-authorized canonical main workflow');
	const workflowCommit = process.env.GITHUB_SHA ?? '';
	const run = Number(process.env.GITHUB_RUN_ID), attempt = Number(process.env.GITHUB_RUN_ATTEMPT);
	if (!Number.isSafeInteger(run) || run <= 0 || !Number.isSafeInteger(attempt) || attempt <= 0)
		throw new Error('Maven workflow run identity unavailable');
	const authority = verifyRegistryWorkflowSource(workflowCommit, 'java', 'publish-maven.yml', 'publish-maven');
	if (!authority.authorized) throw new Error('Certified Maven publication is unauthorized');
	git(['merge-base', '--is-ancestor', admitted.commit, authority.commit], ROOT);
	if (!proof) throw new Error('Maven requires a same-run managed Java candidate proof');
	const metadata = lstatSync(proof);
	if (!metadata.isFile() || metadata.isSymbolicLink() || metadata.size > 64 * 1024) throw new Error('Invalid Maven proof file');
	const privateProof = JSON.parse(readFileSync(proof, 'utf8'));
	validateMavenConsumerReceipt(privateProof, { ...proofExpectation, origin: 'candidate' });
	if (privateProof.workflowCommit !== workflowCommit || privateProof.run !== run || privateProof.attempt !== attempt)
		throw new Error('Maven managed candidate proof is from a different workflow run');
	if (!values.publish && !values['recover-journal']) {
		console.log(JSON.stringify({ admitted, authorized: true, registryWrites: 0 }));
		return;
	}
	if (!journal) throw new Error('Maven publication requires a durable journal path');
	if (values['recover-journal']) {
		if (process.env.MAVEN_GPG_FINGERPRINT !== fingerprint) throw new Error('Maven environment signing fingerprint differs from certified policy');
		if (await inspectPublicMaven(candidate) === 'matching') return;
		const since = git(['show', '-s', '--format=%cI', admitted.commit], ROOT).trim();
		const prior = recoverMavenJournal(tag, run, attempt, mavenPublicationIdentity(candidate, fingerprint), since);
		if (prior) writeJournal(journal, prior);
		return;
	}
	if (process.env.MAVEN_GPG_FINGERPRINT !== fingerprint) throw new Error('Maven environment signing fingerprint differs from certified policy');
	const result = await publishCertifiedMaven(candidate, fingerprint, {
		request: fetch, sleep: Bun.sleep, readJournal: () => readJournal(journal), writeJournal: value => writeJournal(journal, value),
		authorization: () => mavenBearer(process.env.MAVEN_CENTRAL_USERNAME ?? '', process.env.MAVEN_CENTRAL_PASSWORD ?? ''),
		signedBundle: () => signMavenBundle(directory, candidate, { fingerprint,
			privateKey: process.env.MAVEN_GPG_PRIVATE_KEY ?? '', passphrase: process.env.MAVEN_GPG_PASSPHRASE ?? '' }),
	});
	console.log(JSON.stringify({ ...result, kind: 'verified-maven-publication', registry: 'maven-central', package: candidate.package,
		version: candidate.version, commit: candidate.commit, tag, promotion: admitted.promotion, certifiedCandidate: admitted.certifiedCandidate,
		workflowCommit, run, attempt, archives: candidate.archives, signingFingerprint: fingerprint }));
}
if (import.meta.main) {
	try { await main(); }
	catch { console.error('Maven publication failed closed; verify certified candidate, managed proof, configured namespace/signing and any pending Portal deployment.'); process.exitCode = 1; }
}
