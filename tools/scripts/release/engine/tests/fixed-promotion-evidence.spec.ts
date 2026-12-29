import { afterAll, beforeAll, expect, test } from 'bun:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SURFACES } from '../../../ci/certification.script.ts';
import { assertFixedPromotionEvidence, type FixedPromotionGit, type FixedPromotionObservation, type FixedPromotionPin } from '../fixed-promotion-evidence.service.ts';

let directory: string;
let pin: FixedPromotionPin;
let observed: FixedPromotionObservation;
let actualMerge: string;

const jobs = ['ci', 'gate'].map(name => ({ name, conclusion: 'success' }));
const certify = (candidateSha: string) => JSON.stringify({
	candidateSha, covered: true, surfaces: SURFACES.map(({ name }) => ({ name, covered: true })),
});

function git(...args: string[]): string {
	return execFileSync('git', args, { cwd: directory, encoding: 'utf8' }).trim();
}

const inspector: FixedPromotionGit = {
	isAncestor(ancestor, commit) {
		return spawnSync('git', ['merge-base', '--is-ancestor', ancestor, commit], { cwd: directory }).status === 0;
	},
	readCommit(commit) {
		const [tree, parents] = git('show', '-s', '--format=%T%n%P', commit).split('\n');
		return { tree: tree!, parents: parents?.split(' ') ?? [] };
	},
};

beforeAll(() => {
	directory = mkdtempSync(join(tmpdir(), 'yampdf-fixed-promotion-'));
	git('init', '-q', '-b', 'main');
	git('config', 'user.name', 'YamPdf Tests');
	git('config', 'user.email', 'tests@example.invalid');
	git('config', 'commit.gpgsign', 'false');
	git('config', 'core.hooksPath', '/dev/null');
	git('commit', '-qm', 'main', '--allow-empty');
	const base = git('rev-parse', 'HEAD');
	git('switch', '-qc', 'develop');
	writeFileSync(join(directory, 'release.txt'), 'Certified inputs\n');
	git('add', 'release.txt');
	git('commit', '-qm', 'candidate');
	const candidate = git('rev-parse', 'HEAD');
	const ref = 'release/candidate/rehearsal';
	git('branch', ref, candidate);
	git('commit', '-qm', 'unrelated development', '--allow-empty');
	const develop = git('rev-parse', 'HEAD');
	git('switch', '-q', 'main');
	git('merge', '-q', '--no-ff', '-m', 'test merge', ref);
	const testedMergeResult = git('rev-parse', 'HEAD');
	git('commit', '--amend', '-qm', 'actual protected merge');
	actualMerge = git('rev-parse', 'HEAD');
	pin = { ref, candidate, base, tree: git('rev-parse', candidate + '^{tree}'), pushRun: 200, pushAttempt: 2 };
	const run = { workflowName: 'pr', status: 'completed', conclusion: 'success', headSha: candidate };
	observed = {
		main: base, develop, candidateRef: git('rev-parse', ref), testedMergeResult, competingPromotions: [],
		beforeOpening: { main: base, candidateRef: candidate },
		beforeMerge: { main: base, candidateRef: candidate },
		pr: { number: 42, state: 'OPEN', headRefName: ref, headRefOid: candidate, baseRefName: 'main' },
		checks: jobs.map(({ name }) => ({ name, state: 'SUCCESS', runId: 201 })),
		push: { run: { ...run, databaseId: 200, attempt: 2, event: 'push', headBranch: 'develop' }, jobs, artifact: { runId: 200, attempt: 2, content: certify(candidate) } },
		pull: { run: { ...run, databaseId: 201, attempt: 1, event: 'pull_request', headBranch: ref }, jobs, artifact: { runId: 201, attempt: 1, content: certify(testedMergeResult) }, pullRequests: [42] },
	};
});

afterAll(() => rmSync(directory, { recursive: true, force: true }));

test('retains the original candidate after develop advances without recertification', () => {
	expect(observed.develop).not.toBe(pin.candidate);
	expect(() => assertFixedPromotionEvidence(pin, observed, inspector)).not.toThrow();
});

test('accepts a protected merge with a different commit ID and identical parents and tree', () => {
	expect(actualMerge).not.toBe(observed.testedMergeResult);
	const merged = { ...observed, main: actualMerge, pr: { ...observed.pr, state: 'MERGED', mergeCommit: { oid: actualMerge } } };
	expect(() => assertFixedPromotionEvidence(pin, merged, inspector)).not.toThrow();
});

test('rejects a merge with correct parents and a different tree', () => {
	const main = git('commit-tree', git('rev-parse', pin.base + '^{tree}'),
		'-p', pin.base, '-p', pin.candidate, '-m', 'unexpected merge tree');
	const merged = { ...observed, main, pr: { ...observed.pr, state: 'MERGED', mergeCommit: { oid: main } } };
	expect(() => assertFixedPromotionEvidence(pin, merged, inspector)).toThrow('differs from the exact certified');
});

const cases: readonly [name: string, change: (value: FixedPromotionObservation) => Partial<FixedPromotionObservation>, error: string][] = [
	['moved candidate ref', value => ({ candidateRef: value.develop }), 'ref or pull request changed'],
	['candidate changed just before opening', value => ({ beforeOpening: { ...value.beforeOpening, candidateRef: value.develop } }), 'between fixed promotion checkpoints'],
	['main changed just before merge', value => ({ beforeMerge: { ...value.beforeMerge, main: value.develop } }), 'between fixed promotion checkpoints'],
	['moved PR head', value => ({ pr: { ...value.pr, headRefOid: value.develop } }), 'ref or pull request changed'],
	['moved main', value => ({ main: value.develop }), 'promotion state changed'],
	['duplicate promotion', () => ({ competingPromotions: [43] }), 'exactly one'],
	['candidate lost from develop', value => ({ develop: value.main }), 'preserve the main base'],
	['wrong test merge', value => ({ testedMergeResult: value.develop }), 'merge parents differ'],
	['mistaken push attempt', value => ({ push: { ...value.push, run: { ...value.push.run, attempt: 3 } } }), 'develop push certification'],
	['non-push source', value => ({ push: { ...value.push, run: { ...value.push.run, event: 'pull_request' } } }), 'develop push certification'],
	['cancelled PR run', value => ({ pull: { ...value.pull, run: { ...value.pull.run, conclusion: 'cancelled' } } }), 'PR certification'],
	['artifact from another attempt', value => ({ push: { ...value.push, artifact: { ...value.push.artifact, attempt: 1 } } }), 'develop push certification'],
	['artifact from another run', value => ({ pull: { ...value.pull, artifact: { ...value.pull.artifact, runId: 202 } } }), 'PR certification'],
	['wrong PR number', value => ({ pull: { ...value.pull, pullRequests: [43] } }), 'PR certification'],
	['duplicate gate job', value => ({ pull: { ...value.pull, jobs: [...jobs, jobs[1]!] } }), 'PR certification'],
	['cancelled protected check', value => ({ checks: [...value.checks, { name: 'another', state: 'CANCELLED' }] }), 'CANCELLED'],
	['green checks from another run', value => ({ checks: value.checks.map(check => ({ ...check, runId: 202 })) }), 'link to the exact'],
	['PR artifact only covers head', value => ({ pull: { ...value.pull, artifact: { ...value.pull.artifact, content: certify(value.candidateRef) } } }), 'does not cover exact candidate'],
	['merge points to another commit', value => ({ main: actualMerge, pr: { ...value.pr, state: 'MERGED', mergeCommit: { oid: value.testedMergeResult } } }), 'promotion state changed'],
];
for (const [name, change, error] of cases) {
	test('rejects ' + name, () => {
		expect(() => assertFixedPromotionEvidence(pin, { ...observed, ...change(observed) }, inspector)).toThrow(error);
	});
}
