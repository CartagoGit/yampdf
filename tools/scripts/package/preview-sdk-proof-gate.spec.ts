import { dotnetSdkProofTests } from '../../../apps/preview/tests/sdk-proof.helper.ts';
import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { git } from '../release/engine/git.helper.ts';
import {
	canRetainPreviewSdkProof,
	provesDotnetSdkRun,
	fingerprintPreviewSdkProof,
	type PreviewSdkProofIdentity,
	type PreviewSdkProofReceipt,
} from './preview-sdk-proof-gate.service.ts';

const versions = { ts: '0.11.8', python: '0.11.5', php: '0.10.5' };

test('fingerprints the certified object tree and retains evidence for prose-only updates', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-preview-sdk-gate-'));
	const write = (file: string, value: string) => {
		const path = join(root, file);
		mkdirSync(dirname(path), { recursive: true });
		writeFileSync(path, value);
	};
	const commit = (message: string) => {
		git(['add', '.'], root);
		git(['commit', '-qm', message], root);
		return git(['rev-parse', 'HEAD'], root).trim();
	};
	const identity = (revision: string) => fingerprintPreviewSdkProof({ commit: revision, versions }, root);
	try {
		git(['init', '-q'], root);
		git(['config', 'user.email', 'test@example.invalid'], root);
		git(['config', 'user.name', 'YamPdf test'], root);
		write('releases/components.json', JSON.stringify({
			schemaVersion: 1,
			components: {
				core: { path: 'core', kind: 'rust', contract: 'contract/job.json', dependsOn: [] },
				preview: { path: 'apps/preview', kind: 'typescript', dependsOn: ['core'] },
				ts: { path: 'bindings/ts', kind: 'typescript', dependsOn: ['core'] },
				python: { path: 'bindings/python', kind: 'python', dependsOn: ['core'] },
				php: { path: 'bindings/php', kind: 'php', dependsOn: ['core'] },
			},
		}));
		write('package.json', JSON.stringify({ version: '0.25.0', scripts: { build: 'bun build.script.ts' } }));
		write('core/engine.rs', 'initial engine');
		write('README.md', 'initial overview');
		const original = commit('original');
		const originalIdentity = identity(original);

		write('package.json', JSON.stringify({ version: '0.26.0', scripts: { build: 'bun build.script.ts' } }));
		write('README.md', 'updated overview');
		write('apps/preview/README.md', 'updated help');
		write('bindings/php/CHANGELOG.md', 'updated notes');
		write('tools/scripts/package/README.md', 'updated tool documentation');
		const docs = commit('prose only');
		expect(identity(docs)).toBe(originalIdentity);

		let lastIdentity = originalIdentity;
		for (const file of [
			'contract/job.json',
			'core/toolchain/chrome-headless-shell.json',
			'.github/.node-lts-version',
			'bun.lock',
			'bunfig.toml',
			'.github/workflows/publish-npm.yml',
			'apps/preview/src/server/selected-sdk.ts',
			'apps/preview/tests/sdk-execution.spec.ts',
			'bindings/python/src/client.py',
			'tools/scripts/package/preview-sdk-proof.service.ts',
			'tools/scripts/release/release.script.ts',
			'.github/workflows/registry-candidate.yml',
		]) {
			write(file, 'changed proof input');
			const updated = identity(commit(file));
			expect(updated).not.toBe(lastIdentity);
			lastIdentity = updated;
		}
		expect(identity(original)).toBe(originalIdentity);
		const allVersions = { ...versions, docs: '0.5.0' };
		expect(fingerprintPreviewSdkProof({ commit: original, versions: allVersions }, root)).toBe(originalIdentity);
		expect(fingerprintPreviewSdkProof({ commit: original, versions: { ...versions, ts: '0.11.9' } }, root)).not.toBe(originalIdentity);
		expect(() => identity('HEAD')).toThrow('full certified commit SHA');
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test('retains only successful, unexpired evidence for the same worker and SDK archives', () => {
	const current: PreviewSdkProofIdentity = {
		inputDigest: `sha256:${'a'.repeat(64)}`,
		workerDigest: 'b'.repeat(64),
		archives: { ts: 'c'.repeat(64), python: 'd'.repeat(64), php: 'e'.repeat(64) },
	};
	const verified: PreviewSdkProofReceipt = {
		...current,
		commit: 'a'.repeat(40),
		workflowRunId: 12345,
		expiresAt: 2000,
		result: 'success',
		tests: { passed: 75, failed: 0, skipped: 0 },
	};
	expect(canRetainPreviewSdkProof(current, verified, 1000)).toBe(true);
	expect(canRetainPreviewSdkProof(current, verified, 2000)).toBe(false);
	expect(canRetainPreviewSdkProof(current, { ...verified, result: 'failure' }, 1000)).toBe(false);
	expect(canRetainPreviewSdkProof(current, { ...verified, tests: { passed: 74, failed: 0, skipped: 1 } }, 1000)).toBe(false);
	expect(canRetainPreviewSdkProof(current, { ...verified, workerDigest: 'f'.repeat(64) }, 1000)).toBe(false);
	expect(canRetainPreviewSdkProof(current, { ...verified, archives: { ...verified.archives, php: 'f'.repeat(64) } }, 1000)).toBe(false);
	expect(canRetainPreviewSdkProof(current, { ...verified, inputDigest: `sha256:${'f'.repeat(64)}` }, 1000)).toBe(false);
});

test('requires both executed .NET proof cases and refuses missing or repeated evidence', () => {
	const worker = `<testcase name="${dotnetSdkProofTests.worker}"/>`;
	const browser = `<testcase name="${dotnetSdkProofTests.browser}"></testcase>`;
	const report = (cases: string) => `<testsuites><testsuite>${cases}</testsuite></testsuites>`;
	expect(provesDotnetSdkRun(report(worker + browser))).toBe(true);
	expect(provesDotnetSdkRun(report(worker))).toBe(false);
	expect(provesDotnetSdkRun(report(worker + browser + browser))).toBe(false);
	expect(provesDotnetSdkRun(report(worker + `<testcase name="${dotnetSdkProofTests.browser}"><skipped/></testcase>`))).toBe(false);
	expect(provesDotnetSdkRun(report(worker + `<testcase name="${dotnetSdkProofTests.browser}"><failure/></testcase>`))).toBe(false);
});
