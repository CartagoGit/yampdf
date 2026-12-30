import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'bun:test';
import { planPagesRelease, type ReleaseState } from './pages-release.script';

const base: ReleaseState = { lastRelease: { tag: 'v0.60.0', revision: 'a'.repeat(40), versions: { docs: '0.1.0', preview: '0.11.1' } }, publicationReceipts: { ts: { version: '0.19.0' } } };
const next: ReleaseState = { lastRelease: { tag: 'v0.61.0', revision: 'b'.repeat(40), versions: { docs: '0.1.0', preview: '0.12.0' } }, publicationReceipts: { ts: { version: '0.19.0' } } };

describe('Pages release handoff planner', () => {
	test('dispatches when a tracked app version changes in a new release', () => {
		expect(planPagesRelease(base, next)).toMatchObject({ dispatch: true, tag: 'v0.61.0', revision: 'b'.repeat(40) });
	});
	test('dispatches the first certified app release', () => {
		expect(planPagesRelease({}, next).dispatch).toBe(true);
	});
	test('dispatches relevant public receipt updates without a new tag', () => {
		expect(planPagesRelease(base, { ...base, publicationReceipts: { ts: { version: '0.20.0' } } }).dispatch).toBe(true);
	});
	test('dispatches native SDK availability and withdrawal without an accompanying registry update', () => {
		const native = { ...base, nativeSdkPublications: { '0.19.3': { target: 'linux-x64-glibc', version: '0.19.3' } } };
		expect(planPagesRelease(base, native)).toMatchObject({ dispatch: true, reason: 'public receipts changed: native-sdk' });
		expect(planPagesRelease(native, base).dispatch).toBe(true);
		expect(planPagesRelease(native, { ...base, nativeSdkPublications: {
			'0.19.3': { version: '0.19.3', target: 'linux-x64-glibc' },
		} }).dispatch).toBe(false);
		expect(planPagesRelease(base, { ...base, nativeSdkPublications: {} }).dispatch).toBe(false);
	});
	test('keeps receipt changes when an SDK-only release advances in the same commit', () => {
		const combined = { ...base, lastRelease: { ...base.lastRelease!, tag: 'v0.61.0', revision: 'b'.repeat(40) },
			publicationReceipts: { ts: { version: '0.19.1' } } };
		expect(planPagesRelease(base, combined)).toMatchObject({
			dispatch: true, tag: 'v0.61.0', revision: 'b'.repeat(40), reason: 'public receipts changed: ts',
		});
	});
	test('ignores unchanged records and non app release metadata changes', () => {
		expect(planPagesRelease(base, structuredClone(base)).dispatch).toBe(false);
		expect(planPagesRelease(next, structuredClone(next)).dispatch).toBe(false);
		expect(planPagesRelease(base, { ...base, lastRelease: { ...base.lastRelease!, tag: 'v0.61.0', revision: 'b'.repeat(40) } }).dispatch).toBe(false);
	});
	test('rejects missing or malformed release identity', () => {
		expect(planPagesRelease(base, { lastRelease: { tag: 'bad', revision: 'abc', versions: { docs: '0.2.0' } } }).dispatch).toBe(false);
	});
	test('does not dispatch on irrelevant private receipt changes', () => {
		expect(planPagesRelease(base, { ...base, publicationReceipts: { ...base.publicationReceipts, preview: { digest: 'new' } } }).dispatch).toBe(false);
	});
});

describe('late benchmark handoff', () => {
	const workflow = Bun.YAML.parse(readFileSync(new URL('../../../.github/workflows/pages-release.yml', import.meta.url), 'utf8')) as {
		on: { workflow_run: { branches: string[]; workflows: string[]; types: string[] } };
		jobs: { 'release-handoff': { if: string; steps: { id?: string; run?: string }[] } };
	};
	const job = workflow.jobs['release-handoff'];
	const plan = job.steps.find(step => step.id === 'plan')!.run!;
	const docs = job.steps.find(step => step.id === 'docs')!.run!;

	test('only a successful canonical develop benchmark push can replay a current ledger change', () => {
		expect(workflow.on.workflow_run).toEqual({ branches: ['develop'], workflows: ['Verified benchmark refresh'], types: ['completed'] });
		for (const condition of ["event == 'push'", "path == '.github/workflows/benchmarks.yml'", 'head_repository.full_name == github.repository', "conclusion == 'success'"]) {
			expect(job.if).toContain('github.event.workflow_run.' + condition);
		}
		expect(plan).toContain('git merge-base --is-ancestor "$AFTER_SHA" refs/remotes/origin/develop');
		expect(plan).toContain('git rev-parse "$AFTER_SHA^1"');
		expect(plan).toContain('if [[ "$event_blob" != "$live_blob" ]]');
		expect(plan).toContain('if [[ "$tag_sha" != "$(git rev-parse refs/remotes/origin/main)" ]]');
	});

	test('replays late evidence once and never selects a previous same-title Docs build', () => {
		const run = { head_sha: 'abc', display_title: 'docs tag ledger', conclusion: 'success', id: 12, created_at: '2026-12-30T02:45:00Z' };
		const replay = (finished: string) => {
			const script = docs.slice(docs.indexOf('prior=$(list_docs)'), docs.indexOf('gh workflow run docs.yml'));
			return execFileSync('bash', ['-euc', 'list_docs() { echo "$HISTORY"; }\n' + script + '\necho dispatch'], {
				env: { ...process.env, GITHUB_EVENT_NAME: 'workflow_run', BENCHMARK_FINISHED: finished,
					RELEASE_REVISION: run.head_sha, run_title: run.display_title, HISTORY: JSON.stringify({ workflow_runs: [run] }) },
				encoding: 'utf8',
			}).trim();
		};
		expect(replay('2026-12-30T02:46:00Z')).toBe('dispatch');
		expect(replay('2026-12-30T02:44:00Z')).not.toBe('dispatch');
		expect(docs).toContain('select(.id > $floor and .head_sha == $sha and .display_title == $title)');
		for (const script of [plan, docs]) execFileSync('bash', ['-n'], { input: script });
	});
});
