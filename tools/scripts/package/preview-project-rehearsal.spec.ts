import { expect, test } from 'bun:test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SURFACES } from '../ci/certification.script.ts';
import { type CommandRunner } from '../release/release.script.ts';
import { verifyPreviewProjectRehearsal } from './preview-project-rehearsal.service.ts';

const commit = 'a'.repeat(40);
const candidate = 'b'.repeat(40);
const tree = 'c'.repeat(40);
const versions = { ts: '0.11.5', python: '0.11.2', php: '0.10.2' };
const request = { tag: 'v0.22.0', pullRequest: 49 };
const jobs = ['ci', 'gate'];

function fixture(overrides: {
	tagType?: string; version?: string; merge?: string; candidateTree?: string; certified?: string;
	docsInWorkflow?: boolean; docsInReceipt?: boolean;
} = {}): CommandRunner {
	const success = (data: unknown) => ({
		status: 0, stdout: typeof data === 'string' ? data : JSON.stringify(data), stderr: '',
	});
	return (command, args) => {
		const [action, target] = args;
		if (command === 'git') {
			if (action === 'cat-file') return success(overrides.tagType ?? 'tag');
			if (action === 'rev-parse' && target === '--verify') return success(commit);
			if (action === 'rev-parse') return success(target === `${candidate}^{tree}` ? overrides.candidateTree ?? tree : tree);
			if (action === 'merge-base') return success('');
			if (action === 'show' && target === `${candidate}:.github/workflows/pr.yml`) {
				return success({ jobs: {
					gate: {},
					ci: { needs: overrides.docsInWorkflow ? ['gate', 'docs-suite'] : ['gate'] },
					...(overrides.docsInWorkflow ? { 'docs-suite': {} } : {}),
				} });
			}
			if (action === 'show' && target === `${commit}:package.json`) return success({ version: overrides.version ?? '0.22.0' });
			if (action === 'show' && target === `${commit}:releases/state.json`) return success({ versions });
		}
		if (command === 'gh') {
			if (action === 'pr' && target === 'view') return success({
				number: 49, state: 'MERGED', baseRefName: 'main', headRefName: 'develop', headRefOid: candidate,
				mergeCommit: { oid: overrides.merge ?? commit },
			});
			if (action === 'pr' && target === 'checks') return success(jobs.map((name) => ({
				name, state: 'SUCCESS', link: 'https://github.com/example/yampdf/actions/runs/50/job/1',
			})));
			if (action === 'run' && target === 'list') return success([{
				databaseId: 50, attempt: 1, workflowName: 'pr', headBranch: 'develop', headSha: candidate,
				event: args.includes('pull_request') ? 'pull_request' : 'push', status: 'completed', conclusion: 'success',
			}]);
			if (action === 'run' && target === 'view') return success({
				headSha: candidate, event: 'push', status: 'completed', conclusion: 'success',
				jobs: jobs.map((name) => ({ name, conclusion: 'success' })),
			});
			if (action === 'run' && target === 'download') {
				writeFileSync(join(args[args.indexOf('--dir') + 1]!, 'yampdf-certification.json'), JSON.stringify({
					candidateSha: overrides.certified ?? candidate, covered: true,
					surfaces: SURFACES.filter(({ name }) => name !== 'docs' || overrides.docsInReceipt)
						.map(({ name }) => ({ name, covered: true })),
				}));
				return success('');
			}
		}
		throw new Error(`Unexpected fixture command ${command} ${args.join(' ')}`);
	};
}

test('admits independently versioned SDKs from a single certified project release', () => {
	expect(verifyPreviewProjectRehearsal(request, 'unused', fixture())).toEqual({
		...request, kind: 'preview-project-rehearsal', commit, certifiedCandidate: candidate, versions,
	});
});

test('rejects project evidence that diverges from the annotated tag, merge, or certification', () => {
	expect(() => verifyPreviewProjectRehearsal(request, 'unused', fixture({ tagType: 'commit' }))).toThrow('annotated');
	expect(() => verifyPreviewProjectRehearsal(request, 'unused', fixture({ version: '0.22.1' }))).toThrow('tag disagrees');
	expect(() => verifyPreviewProjectRehearsal(request, 'unused', fixture({ merge: candidate }))).toThrow('exact merged');
	expect(() => verifyPreviewProjectRehearsal(request, 'unused', fixture({ candidateTree: candidate }))).toThrow('tree differs');
	expect(() => verifyPreviewProjectRehearsal(request, 'unused', fixture({ certified: commit }))).toThrow('does not cover exact candidate');
});

test('requires Docs in the exact tagged candidate receipt when that workflow certifies Docs', () => {
	expect(() => verifyPreviewProjectRehearsal(request, 'unused', fixture({ docsInWorkflow: true })))
		.toThrow('does not cover exact candidate');
	expect(verifyPreviewProjectRehearsal(request, 'unused', fixture({ docsInWorkflow: true, docsInReceipt: true })).certifiedCandidate)
		.toBe(candidate);
});
