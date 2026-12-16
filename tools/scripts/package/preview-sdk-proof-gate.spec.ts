import { dotnetSdkProofTests } from '../../../apps/preview/tests/sdk-proof.helper.ts';
import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { git } from '../release/engine/git.helper.ts';
import {
	canRetainPreviewSdkProof,
	parsePreviewJUnit,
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

const counts = (tests: number, skipped = 0) => `tests="${tests}" failures="0" skipped="${skipped}"`;
const junit = (cases: string, tests: number, skipped = 0) =>
	`<testsuites ${counts(tests, skipped)}><testsuite ${counts(tests, skipped)}>${cases}</testsuite></testsuites>`;
const parse = (xml: string, requireDotnet = false) => parsePreviewJUnit(Buffer.from(xml), requireDotnet);

test('counts actual Bun cases through nested suites with omitted errors and separate skips', () => {
	const xml = `<?xml version="1.0" encoding="UTF-8"?>
		<testsuites ${counts(4, 1)}>
			<testsuite ${counts(4, 1)}>
				<testcase name="direct with &amp; and &quot;"/>
				<testsuite ${counts(3, 1)}>
					<testcase name="parametrized %s"><system-out><![CDATA[<failure/>]]></system-out></testcase>
					<testcase name="parametrized %s" />
					<testcase name="optional"><skipped/></testcase>
				</testsuite>
			</testsuite>
		</testsuites>`;
	expect(parse(xml)).toEqual({ tests: { passed: 3, failed: 0, skipped: 1 }, requiredCasesPassed: true });
});

const passing = '<testcase name="valid"/>';
const erroneous = '<testcase name="unrelated"><error/></testcase>';
test.each([
	['hidden unrelated error', junit(passing + erroneous, 2)],
	['declared error', junit(passing, 1).replace('<testsuite ', '<testsuite errors="1" ')],
	['consistent nonzero errors', junit(passing + erroneous, 2).replaceAll('tests="2"', 'tests="2" errors="1"')],
	['hidden unrelated failure', junit(passing + '<testcase name="unrelated"><failure/></testcase>', 2)],
	['inconsistent nested counts', junit(`<testsuite ${counts(2)}>${passing}</testsuite>`, 1)],
	['inconsistent aggregate counts', junit(passing, 1).replace('<testsuites tests="1"', '<testsuites tests="2"')],
	['empty suite', junit('', 0)],
	['missing cases', junit('', 1)],
	['unsafe total', junit(passing, 1).replace('tests="1"', 'tests="9007199254740992"')],
	['negative total', junit(passing, 1).replace('tests="1"', 'tests="-1"')],
	['missing counter', junit(passing, 1).replace(' skipped="0"', '')],
	['duplicate counter', junit(passing, 1).replace('tests="1"', 'tests="1" tests="1"')],
	['unclosed suite', junit(passing, 1).replace('</testsuite>', '')],
	['second root', junit(passing, 1) + '<testsuites/>'],
	['DTD declaration', '<!DOCTYPE testsuites [<!ENTITY alias "valid">]>' + junit(passing, 1)],
	['case hidden under an unexpected container', junit(`<wrapper>${passing}</wrapper>`, 1)],
] as const)('rejects %s in the packaged Bun report', (_problem, xml) => {
	expect(() => parse(xml)).toThrow();
});

test('requires each .NET proof name exactly once and only when .NET is part of the proof', () => {
	const worker = `<testcase name="${dotnetSdkProofTests.worker}"/>`;
	const browser = `<testcase name="${dotnetSdkProofTests.browser}"/>`;
	const skipped = `<testcase name="${dotnetSdkProofTests.browser}"><skipped/></testcase>`;
	expect(parse(junit(worker + browser, 2), true).requiredCasesPassed).toBe(true);
	expect(parse(junit(worker, 1), true).requiredCasesPassed).toBe(false);
	expect(parse(junit(worker, 1)).requiredCasesPassed).toBe(true);
	expect(parse(junit(worker + browser + browser, 3), true).requiredCasesPassed).toBe(false);
	expect(parse(junit(worker + skipped, 2, 1), true).requiredCasesPassed).toBe(false);
	expect(() => parse(junit(worker + browser.replace('/>', '><error/></testcase>'), 2), true)).toThrow();
});
