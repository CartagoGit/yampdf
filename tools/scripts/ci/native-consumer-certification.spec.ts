import { afterEach, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { git } from '../release/engine/git.helper.ts';
import {
	buildNativeConsumerReceipt, matchesNativeConsumerPath, nativeConsumerFingerprint, nativeConsumerPaths,
	NATIVE_CONSUMER_PLATFORMS, nativeConsumerRequiredSteps, verifyNativeConsumerEvidence,
	type NativeConsumerJob, type NativeConsumerRun,
} from './native-consumer-certification.service.ts';

const directories: string[] = [];
const WORKFLOW = '.github/workflows/native-consumer.yml';
const workflow = `on:\n  push:\n    paths:\n      - '${WORKFLOW}'\n      - 'product/yampdf/core/**'\n      - 'product/yampdf/bindings/ts/**'\n      - 'apps/preview/tests/design.spec.ts'\n      - 'libs/**'\n`;

function write(root: string, path: string, contents: string): void {
	const file = join(root, path);
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, contents);
}
function commit(root: string, description: string): string {
	git(['add', '.'], root);
	git(['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'core.hooksPath=/dev/null', 'commit', '-m', description], root);
	return git(['rev-parse', 'HEAD'], root).trim();
}
function repository(): { root: string; source: string } {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-native-certification-'));
	directories.push(root);
	git(['init', '--quiet'], root);
	write(root, WORKFLOW, workflow);
	write(root, 'product/yampdf/core/worker.rs', 'worker');
	write(root, 'product/yampdf/bindings/ts/src/index.ts', 'sdk');
	write(root, 'apps/preview/tests/design.spec.ts', 'browser');
	write(root, 'libs/native/helper.ts', 'helper');
	return { root, source: commit(root, 'Native proof inputs') };
}
afterEach(() => {
	for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

test('native evidence fingerprints exact workflow inputs and retains unrelated proposal changes', () => {
	const { root, source } = repository();
	const fingerprint = nativeConsumerFingerprint(source, root);
	write(root, 'docs/delendai/proposals/example.md', 'review');
	const metadata = commit(root, 'Review only');
	expect(nativeConsumerFingerprint(metadata, root)).toBe(fingerprint);
	for (const path of ['product/yampdf/core/worker.rs', 'product/yampdf/bindings/ts/src/index.ts',
		'apps/preview/tests/design.spec.ts', 'libs/native/helper.ts']) {
		write(root, path, `changed ${path}`);
		expect(nativeConsumerFingerprint(commit(root, path), root)).not.toBe(fingerprint);
	}
	expect(matchesNativeConsumerPath('libs/native/helper.ts', nativeConsumerPaths(workflow))).toBe(true);
	expect(matchesNativeConsumerPath('libs-fake/helper.ts', nativeConsumerPaths(workflow))).toBe(false);
	expect(() => nativeConsumerPaths(workflow.replace('libs/**', 'libs/*/helper.ts'))).toThrow();
});

function proofFixture() {
	const { root, source } = repository();
	const artifactsRoot = mkdtempSync(join(tmpdir(), 'yampdf-native-artifacts-'));
	directories.push(artifactsRoot);
	const run: NativeConsumerRun = { id: 8, run_attempt: 2, head_sha: source, head_branch: 'develop',
		event: 'push', status: 'completed', conclusion: 'success', path: WORKFLOW };
	const jobs: NativeConsumerJob[] = [];
	const artifacts = new Map<string, string>();
	for (const platform of NATIVE_CONSUMER_PLATFORMS) {
		const directory = join(artifactsRoot, platform.target);
		artifacts.set(platform.target, directory);
		const worker = 'a'.repeat(64);
		write(directory, 'npm.json', JSON.stringify({ result: 'passed', platform: platform.target, workerBinarySha256: worker, noWorkerProcessRemained: true, consumerRemoved: true }));
		write(directory, 'render.json', JSON.stringify({ target: platform.target, workerSha256: worker, revision: source, ownedOrphans: 0, pageMm: { w: 120, h: 60 } }));
		for (const log of ['startup.log', 'preview.log', ...(platform.linux ? ['cancel.log'] : []),
			...(platform.target === 'windows-x64' ? ['java-installed.log', 'java-environment.log'] : [])]) write(directory, log, 'actual fixture log');
		write(directory, 'certification.json', JSON.stringify(buildNativeConsumerReceipt(root, directory, source, run.id, run.run_attempt, platform.target)));
		jobs.push({ name: platform.job, head_sha: source, run_id: run.id, run_attempt: run.run_attempt, conclusion: 'success',
			steps: nativeConsumerRequiredSteps(platform.target).map((name) => ({ name, conclusion: 'success' })) });
	}
	return { root, source, run, jobs, artifacts };
}

test('the current native workflow includes all proof steps and the Windows ACL action in the fingerprint', () => {
	const source = readFileSync(join(import.meta.dir, '../../..', WORKFLOW), 'utf8');
	const { jobs } = Bun.YAML.parse(source) as { jobs: Record<string, { steps: {name?: string}[] }> };
	expect(matchesNativeConsumerPath('.github/actions/verify-native-windows-cache/action.yml', nativeConsumerPaths(source))).toBeTrue();
	for (const { target } of NATIVE_CONSUMER_PLATFORMS) {
		const steps = jobs[target === 'windows-x64' ? 'windows-renderer' : 'managed-renderer']!.steps;
		for (const name of nativeConsumerRequiredSteps(target)) expect(steps.filter(step => step.name === name)).toHaveLength(1);
	}
});

test('refuse incorrect physical page evidence even when the worker identities match', () => {
	const { root, source, run, artifacts } = proofFixture();
	const directory = artifacts.get('linux-x64-glibc')!;
	const render = JSON.parse(readFileSync(join(directory, 'render.json'), 'utf8'));
	write(directory, 'render.json', JSON.stringify({ ...render, pageMm: { w: 119, h: 60 } }));
	expect(() => buildNativeConsumerReceipt(root, directory, source, run.id, run.run_attempt, render.target)).toThrow('identity');
});

test('requires exact five-platform jobs, attempts, receipts and unchanged candidate fingerprint', () => {
	const { root, source, run, jobs, artifacts } = proofFixture();
	const verify = (overrides: Partial<NativeConsumerRun> = {}, selectedJobs: readonly NativeConsumerJob[] = jobs, selectedArtifacts = artifacts, candidate = source) =>
		verifyNativeConsumerEvidence(root, candidate, 'develop', { ...run, ...overrides }, selectedJobs, selectedArtifacts);
	expect(verify).not.toThrow();
	write(root, 'docs/review.md', 'metadata only');
	const metadata = commit(root, 'Review');
	expect(() => verify({}, jobs, artifacts, metadata)).not.toThrow();
	write(root, 'product/yampdf/core/worker.rs', 'different worker');
	const changed = commit(root, 'Worker change');
	expect(() => verify({}, jobs, artifacts, changed)).toThrow('does not cover');
	expect(() => verify({ conclusion: 'failure' })).toThrow();
	expect(() => verify({ run_attempt: 3 })).toThrow();
	expect(() => verify({ head_sha: 'f'.repeat(40) })).toThrow();
	expect(() => verify({}, jobs.slice(1))).toThrow();
	expect(() => verify({}, jobs.map(job => ({ ...job, steps: job.steps.filter(step => step.name !== 'Verify the native Windows engine cache ACL') })))).toThrow();
	expect(() => verify({}, [jobs[1]!, ...jobs.slice(1)])).toThrow();
	expect(() => verify({}, [{ ...jobs[0]!, conclusion: 'cancelled' }, ...jobs.slice(1)])).toThrow();
	expect(() => verify({}, [{ ...jobs[0]!, steps: jobs[0]!.steps.map((step, index) => index ? step : { ...step, conclusion: 'skipped' }) }, ...jobs.slice(1)])).toThrow();
	const missing = new Map(artifacts);
	missing.delete('windows-x64');
	expect(() => verify({}, jobs, missing)).toThrow();
	const incorrect = new Map(artifacts);
	incorrect.set('windows-x64', artifacts.get('linux-x64-glibc')!);
	expect(() => verify({}, jobs, incorrect)).toThrow();
	write(artifacts.get('windows-x64')!, 'java-installed.log', 'tampered output');
	expect(verify).toThrow('identity mismatch');
});
