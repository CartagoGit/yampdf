import { expect, test } from 'bun:test';
import { readRubyWorkflowAttempt } from './ruby-hosted-admission.script.ts';
import { readRegistryWorkflowArchive, registryEvidenceSha256 } from '../release/engine/registry-workflow-artifact.service.ts';

const run = 52211344714;
const commit = 'a'.repeat(40);
const candidate = 'b'.repeat(40);
const name = `ruby-gem-candidate-${candidate}-1`;
const repository = { full_name: 'CartagoGit/yampdf' };
const workflow = { id: run, run_attempt: 1, path: '.github/workflows/publish-rubygems.yml', event: 'workflow_dispatch',
	status: 'completed', conclusion: 'success', head_branch: 'develop', head_sha: commit, repository, head_repository: repository };

function fakeRun(changes: Partial<typeof workflow> = {}) {
	return (path: string) => {
		expect(path).toBe(`actions/runs/${run}/attempts/1`);
		return Buffer.from(JSON.stringify({ ...workflow, ...changes }));
	};
}

test('admits only a successful canonical Ruby rehearsal attempt', () => {
	expect(readRubyWorkflowAttempt(run, 1, fakeRun())).toEqual({ commit, branch: 'develop' });
	for (const changes of [{ run_attempt: 2 }, { conclusion: 'failure' }, { status: 'in_progress' }, { path: '.github/workflows/other.yml' },
		{ head_repository: { full_name: 'Someone/fork' } }, { head_branch: 'topic' }, { head_sha: 'invalid' }, { event: 'pull_request' }]) {
		expect(() => readRubyWorkflowAttempt(run, 1, fakeRun(changes))).toThrow('successful canonical Ruby');
	}
});

test('binds the ZIP to the exact workflow and provider digest before consuming it', () => {
	const zip = Buffer.from('synthetic ZIP digest fixture');
	const sha256 = registryEvidenceSha256(zip);
	const record = { name, id: 8, expired: false, workflow_run: { id: run, head_sha: commit }, digest: `sha256:${sha256}` };
	const fake = (items: unknown[], bytes = zip) => (path: string) => {
		if (path === `actions/runs/${run}/artifacts?per_page=100`) return Buffer.from(JSON.stringify({ total_count: items.length, artifacts: items }));
		expect(path).toBe('actions/artifacts/8/zip');
		return bytes;
	};
	expect(readRegistryWorkflowArchive(run, name, commit, fake([record]))).toEqual({ zip, id: 8, sha256 });
	for (const change of [{ expired: true }, { workflow_run: { id: run, head_sha: candidate } }, { workflow_run: { id: 9, head_sha: commit } }]) {
		expect(() => readRegistryWorkflowArchive(run, name, commit, fake([{ ...record, ...change }]))).toThrow('Artifact source differs');
	}
	expect(() => readRegistryWorkflowArchive(run, name, commit, fake([record, record]))).toThrow('one exact registry workflow artifact');
	expect(() => readRegistryWorkflowArchive(run, name, commit, fake([record], Buffer.from('changed')))).toThrow('Artifact digest differs');
});
