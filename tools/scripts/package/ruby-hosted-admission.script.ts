import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { CANONICAL_RELEASE_REPOSITORY } from '../../../libs/package-downloads/downloads.model.ts';
import { git } from '../release/engine/git.helper.ts';
import { readRegistryGithub, readRegistryWorkflowArchive } from '../release/engine/registry-workflow-artifact.service.ts';
import { verifyRegistryCandidateProvenance } from './registry-candidate-provenance.script.ts';
import { admitCertifiedRubyBundle } from './ruby-registry-admission.script.ts';
import { rubyVersionFromLedger } from './ruby-registry-candidate.script.ts';
import { observePublicRubyGem } from './ruby-default-proof.script.ts';

const workflowPath = '.github/workflows/publish-rubygems.yml';

export function readRubyWorkflowAttempt(run: number, attempt: number, read = readRegistryGithub) {
	if (![run, attempt].every(value => Number.isSafeInteger(value) && value > 0)) throw new Error('Invalid Ruby workflow attempt');
	const value = JSON.parse(read(`actions/runs/${run}/attempts/${attempt}`).toString());
	if (value?.id !== run || value.run_attempt !== attempt || value.path !== workflowPath || value.event !== 'workflow_dispatch'
		|| value.status !== 'completed' || value.conclusion !== 'success'
		|| (value.head_branch !== 'main' && value.head_branch !== 'develop')
		|| value.repository?.full_name !== CANONICAL_RELEASE_REPOSITORY || value.head_repository?.full_name !== CANONICAL_RELEASE_REPOSITORY
		|| typeof value.head_sha !== 'string' || !/^[a-f0-9]{40}$/u.test(value.head_sha)) {
		throw new Error('Expected a successful canonical Ruby candidate workflow attempt');
	}
	return { commit: value.head_sha as string, branch: value.head_branch as 'main' | 'develop' };
}

export function verifyHostedRubyCandidate(tag: string, promotion: number, run: number, attempt: number) {
	const workflow = readRubyWorkflowAttempt(run, attempt);
	git(['merge-base', '--is-ancestor', workflow.commit, `refs/remotes/origin/${workflow.branch}`]);
	const provenance = verifyRegistryCandidateProvenance({ component: 'ruby', tag, pullRequest: promotion });
	const name = `ruby-gem-candidate-${provenance.commit}-${attempt}`;
	const artifact = readRegistryWorkflowArchive(run, name, workflow.commit);
	const gemName = `yampdf-${rubyVersionFromLedger(provenance.version)}.gem`;
	const required = ['admission.json', 'managed-consumer.json', 'provenance.json', 'receipt.json', gemName, 'yampdf-ruby.cdx.json'];
	const inventory = [...required, 'consumer.log', 'gem-metadata.json'].sort();
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-ruby-hosted-'));
	try {
		const archive = join(directory, 'artifact.zip');
		writeFileSync(archive, artifact.zip, { mode: 0o600 });
		const members = execFileSync('unzip', ['-Z1', archive], { encoding: 'utf8', timeout: 10_000, maxBuffer: 8 * 1024 }).trimEnd().split('\n').sort();
		if (!isDeepStrictEqual(members, inventory)) throw new Error('Unexpected certified Ruby artifact inventory');
		let hostedAdmission: unknown;
		for (const member of required) {
			const bytes = execFileSync('unzip', ['-p', archive, member], { timeout: 10_000, maxBuffer: member === gemName ? 8 * 1024 * 1024 : 64 * 1024 });
			if (member === 'admission.json') hostedAdmission = JSON.parse(bytes.toString());
			else writeFileSync(join(directory, member), bytes, { flag: 'wx', mode: 0o600 });
		}
		const admission = admitCertifiedRubyBundle(directory, provenance);
		if (!isDeepStrictEqual(hostedAdmission, admission)) throw new Error('Hosted Ruby admission differs from the verified bundle');
		return { ...admission, hosted: { run, attempt, workflow, artifactId: artifact.id, artifactSha256: artifact.sha256 } };
	} finally { rmSync(directory, { recursive: true, force: true }); }
}

if (import.meta.main) {
	try {
		const { values } = parseArgs({ options: { tag: { type: 'string' }, promotion: { type: 'string' }, run: { type: 'string' }, attempt: { type: 'string' }, 'observe-public': { type: 'boolean' } }, strict: true });
		const { tag, promotion, run, attempt } = values;
		if (!tag || ![promotion, run, attempt].every(value => value && /^[1-9]\d*$/u.test(value))) throw new Error('Supply --tag=RUBY_TAG --promotion=MERGED_PR --run=RUN --attempt=ATTEMPT');
		const admission = verifyHostedRubyCandidate(tag, Number(promotion), Number(run), Number(attempt));
		const source = `https://github.com/${CANONICAL_RELEASE_REPOSITORY}/tree/${admission.provenance.commit}/product/yampdf/bindings/ruby`;
		const publicObservation = values['observe-public']
			? await observePublicRubyGem(admission.version, admission.archive as { sha256: string; bytes: number }, source)
			: undefined;
		console.log(JSON.stringify({ ...admission, ...(publicObservation && { publicObservation }) }, null, 2));
	} catch (error) {
		console.error(error instanceof Error ? error.message : 'Hosted Ruby candidate verification failed');
		process.exitCode = 1;
	}
}
