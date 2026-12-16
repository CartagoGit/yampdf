import { dotnetSdkProofTests } from '../../../apps/preview/tests/sdk-proof.helper.ts';
import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { dispatchPreviewProof, type CommandResult, type CommandRunner } from '../release/release.script.ts';
import { git } from '../release/engine/git.helper.ts';
import { fingerprintPreviewSdkProof, type PreviewSdkProofInputs, type PreviewSdkProofReceipt } from './preview-sdk-proof-gate.service.ts';

const root = resolve(import.meta.dir, '../../..');
const cli = join(root, 'tools/scripts/package/preview-sdk-proof.script.ts');
const commit = git(['rev-parse', 'HEAD'], root).trim();
const ledger = JSON.parse(readFileSync(join(root, 'releases/state.json'), 'utf8')) as { versions: PreviewSdkProofInputs['versions'] };
const proof: PreviewSdkProofInputs = {
	commit,
	versions: { ts: ledger.versions.ts, python: ledger.versions.python, php: ledger.versions.php },
};
const digest = fingerprintPreviewSdkProof(proof, root);
const rehearsal = {
	...proof,
	worker: { sha256: '1'.repeat(64) },
	installations: Object.fromEntries(['ts', 'python', 'php'].map((component) => [component, {
		archive: { sha256: `${component.length}`.repeat(64) },
	}])) as Record<string, { archive: { sha256: string } }>,
};

function cliCall(args: string[], env: NodeJS.ProcessEnv = {}) {
	return spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, ...env } });
}

function junitReport(names: readonly string[]) {
	const counts = `tests="${names.length}" failures="0" skipped="0"`;
	const cases = names.map((name) => `<testcase name="${name}"/>`).join('');
	return `<testsuites ${counts}><testsuite ${counts}>${cases}</testsuite></testsuites>\n`;
}

function fixture() {
	const parent = join(root, '.cache/yampdf');
	mkdirSync(parent, { recursive: true });
	const directory = mkdtempSync(join(parent, 'preview-proof-receipt-test-'));
	const output = join(directory, 'proof');
	mkdirSync(output);
	writeFileSync(join(output, 'project-rehearsal.json'), `${JSON.stringify(rehearsal)}\n`);
	const junit = join(directory, 'junit.xml');
	writeFileSync(junit, junitReport(['installed worker renders successfully']));
	const recorded = cliCall(['--output', output, '--record-junit', junit], { GITHUB_RUN_ID: '59' });
	if (recorded.status !== 0) throw new Error(recorded.stderr);
	const receiptPath = join(output, 'proof-receipt.json');
	const receipt = JSON.parse(readFileSync(receiptPath, 'utf8')) as PreviewSdkProofReceipt;
	return { directory, output, receiptPath, receipt };
}

function retainedRunner(directory: string, receipt: PreviewSdkProofReceipt, rehearsalValue = rehearsal, rehearsalCopies = 1) {
	const calls: string[] = [];
	const main = 'b'.repeat(40);
	const success = (stdout = ''): CommandResult => ({ status: 0, stdout, stderr: '' });
	const runner: CommandRunner = (command, args) => {
		calls.push(`${command} ${args.join(' ')}`);
		if (command === 'git' && args[0] === 'show' && args[1]?.endsWith('preview-sdk-proof.yml')) {
			return success('on: {workflow_dispatch: {inputs: {build_worker_proof: {type: boolean}}}}');
		}
		if (command === 'git' && args[0] === 'show') return success(JSON.stringify({ lastRelease: { revision: commit } }));
		if (command === 'bun' && args[1]?.startsWith('--fingerprint-commit=')) return success(digest);
		if (command === 'git' && args[0] === 'ls-remote' && args[1] === '--heads') return success(`${main}\trefs/heads/main\n`);
		if (command === 'git' && args[0] === 'ls-remote' && args[1] === '--tags') return success(`${'a'.repeat(40)}\trefs/tags/v0.25.0\n${main}\trefs/tags/v0.25.0^{}\n`);
		if (command === 'gh' && args[0] === 'run' && args[1] === 'list') return success(JSON.stringify([{ databaseId: 59, attempt: 1, headSha: commit }]));
		if (command === 'git' && args[0] === 'merge-base') return success();
		if (command === 'gh' && args[0] === 'run' && args[1] === 'download') {
			const target = args[args.indexOf('--dir') + 1]!;
			writeFileSync(join(target, 'proof-receipt.json'), `${JSON.stringify(receipt)}\n`);
			for (let index = 0; index < rehearsalCopies; index++) {
				const rehearsalPath = join(target, ...(index ? [String(index)] : []), 'project-rehearsal.json');
				mkdirSync(resolve(rehearsalPath, '..'), { recursive: true });
				writeFileSync(rehearsalPath, `${JSON.stringify(rehearsalValue)}\n`);
			}
			return success();
		}
		if (command === 'bun' && args[1]?.startsWith('--check-evidence=')) {
			const checked = spawnSync(process.execPath, [join(root, args[0]!), ...args.slice(1)], { cwd: root, encoding: 'utf8' });
			return { status: checked.status ?? 1, stdout: checked.stdout ?? '', stderr: checked.stderr ?? '' };
		}
		if (command === 'gh' && args[0] === 'workflow') return success('queued');
		return { status: 1, stdout: '', stderr: `unexpected ${command} ${args.join(' ')}` };
	};
	return { main, calls, runner };
}

test('records a bounded successful JUnit report and accepts its exact retained receipt through the real CLI', () => {
	const value = fixture();
	try {
		expect(value.receipt.workflowRunId).toBe(59);
		expect(value.receipt.tests).toEqual({ passed: 1, failed: 0, skipped: 0 });
		expect(value.receipt.expiresAt).toBeGreaterThan(Date.now());
		const scenario = retainedRunner(value.directory, value.receipt);
		expect(dispatchPreviewProof(scenario.runner, scenario.main, '0.25.0', 42)).toBe(false);
		expect(scenario.calls.some((call) => call.startsWith('gh run download 59'))).toBe(true);
		expect(scenario.calls.some((call) => call.startsWith('gh workflow run'))).toBe(false);
	} finally {
		rmSync(value.directory, { recursive: true, force: true });
	}
});

test.each([
	['an expired receipt', (receipt: PreviewSdkProofReceipt) => ({ ...receipt, expiresAt: 1 })],
	['a receipt from another run', (receipt: PreviewSdkProofReceipt) => ({ ...receipt, workflowRunId: 60 })],
	['a receipt from another exact commit', (receipt: PreviewSdkProofReceipt) => ({ ...receipt, commit: 'c'.repeat(40) })],
	['a receipt with mismatching archive bytes', (receipt: PreviewSdkProofReceipt) => ({
		...receipt, archives: { ...receipt.archives, ts: 'f'.repeat(64) },
	})],
] as const)('dispatches fresh proof rather than retaining %s', (_reason, mutate) => {
	const value = fixture();
	try {
		const scenario = retainedRunner(value.directory, mutate(value.receipt));
		expect(dispatchPreviewProof(scenario.runner, scenario.main, '0.25.0', 42)).toBe(true);
		expect(scenario.calls.at(-1)).toContain('gh workflow run preview-sdk-proof.yml');
	} finally {
		rmSync(value.directory, { recursive: true, force: true });
	}
});

test.each([
	['a missing rehearsal sibling', 0],
	['ambiguous rehearsal siblings', 2],
] as const)('dispatches fresh proof for %s', (_reason, copies) => {
	const value = fixture();
	try {
		const scenario = retainedRunner(value.directory, value.receipt, rehearsal, copies);
		expect(dispatchPreviewProof(scenario.runner, scenario.main, '0.25.0', 42)).toBe(true);
		expect(scenario.calls.at(-1)).toContain('gh workflow run preview-sdk-proof.yml');
	} finally {
		rmSync(value.directory, { recursive: true, force: true });
	}
});

test.each([
	['malformed JUnit', '<testsuites>not a summary</testsuites>\n'],
	['an unrelated testcase error hidden by clean counters', junitReport(['named worker', 'unrelated']).replace('<testcase name="unrelated"/>', '<testcase name="unrelated"><error/></testcase>')],
	['zero passing tests', '<testsuites tests="1" failures="1" skipped="0"></testsuites>\n'],
	['JUnit larger than the bound', `<testsuites tests="75" failures="0" skipped="0">${'x'.repeat(2 * 1024 * 1024)}</testsuites>`],
] as const)('refuses %s instead of recording a successful receipt', (_reason, xml) => {
	const parent = join(root, '.cache/yampdf');
	mkdirSync(parent, { recursive: true });
	const directory = mkdtempSync(join(parent, 'preview-proof-bad-junit-'));
	try {
		const output = join(directory, 'proof');
		mkdirSync(output);
		const descriptor = join(output, 'project-rehearsal.json');
		writeFileSync(descriptor, JSON.stringify(rehearsal));
		const report = join(directory, 'junit.xml');
		writeFileSync(report, xml);
		const record = ['--output', output, '--record-junit', report];
		expect(cliCall(record, { GITHUB_RUN_ID: '59' }).status).not.toBe(0);
		writeFileSync(descriptor, JSON.stringify({
			...rehearsal, evidenceScope: 'local-package-rehearsal-no-hosted-run', previewSource: commit,
		}));
		expect(cliCall([...record, '--local-evidence']).status).not.toBe(0);
		expect(() => readFileSync(join(output, 'proof-receipt.json'))).toThrow();
		expect(() => readFileSync(join(output, 'local-proof-evidence.json'))).toThrow();
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
});

test('refuses to record a receipt without a positive actual workflow run ID', () => {
	const value = fixture();
	try {
		const junit = join(value.directory, 'junit.xml');
		const output = join(value.directory, 'second-proof');
		mkdirSync(output);
		writeFileSync(join(output, 'project-rehearsal.json'), `${JSON.stringify(rehearsal)}\n`);
		const result = cliCall(['--output', output, '--record-junit', junit], { GITHUB_RUN_ID: '0' });
		expect(result.status).not.toBe(0);
		expect(() => readFileSync(join(output, 'proof-receipt.json'))).toThrow();
	} finally {
		rmSync(value.directory, { recursive: true, force: true });
	}
});

test('requires exact .NET execution evidence before recording the packaged receipt', () => {
	const value = fixture();
	try {
		const output = join(value.directory, 'dotnet-proof');
		mkdirSync(output);
		const dotnet = { archiveSha256: 'a'.repeat(64), launcherSha256: 'b'.repeat(64), toolboxImageId: `sha256:${'c'.repeat(64)}` };
		const rehearsalRecord = { ...rehearsal, versions: { ...rehearsal.versions, dotnet: '0.2.2' },
			engine: { sha256: 'e'.repeat(64) },
			installations: { ...rehearsal.installations, dotnet: { dotnet, archive: { sha256: dotnet.archiveSha256 } } },
		};
		writeFileSync(join(output, 'project-rehearsal.json'), JSON.stringify(rehearsalRecord));
		const report = join(value.directory, 'junit.xml');
		const run = () => cliCall(['--output', output, '--record-junit', report], { GITHUB_RUN_ID: '59' });
		expect(run().stderr).toContain('Expected executed .NET worker and browser evidence');
		const names = Object.values(dotnetSdkProofTests);
		writeFileSync(report, junitReport(names));
		const execution = { ...dotnet, binding: 'dotnet', sdkVersion: '0.2.2', sdkRevision: commit, runtimeVersion: '10.0.16',
			worker: rehearsal.worker, engine: rehearsalRecord.engine, jobSha256: 'f'.repeat(64), pdfSha256: '0'.repeat(64) };
		const observation = join(output, 'dotnet-execution.json');
		writeFileSync(observation, JSON.stringify({ ...execution, launcherSha256: '8'.repeat(64) }));
		expect(run().stderr).toContain('Expected exact installed .NET render provenance');
		writeFileSync(observation, JSON.stringify(execution));
		const browser = `<testcase name="${dotnetSdkProofTests.browser}"/>`;
		const validJUnit = junitReport(names);
		for (const invalidJUnit of [
			junitReport([dotnetSdkProofTests.worker]),
			junitReport([...names, dotnetSdkProofTests.browser]),
			validJUnit.replaceAll('skipped="0"', 'skipped="1"').replace(browser, browser.replace('/>', '><skipped/></testcase>')),
			validJUnit.replaceAll('failures="0"', 'failures="1"').replace(browser, browser.replace('/>', '><failure/></testcase>')),
		]) {
			writeFileSync(report, invalidJUnit);
			expect(run().status).not.toBe(0);
			expect(() => readFileSync(join(output, 'proof-receipt.json'))).toThrow();
		}
		writeFileSync(report, validJUnit);
		const verified = run();
		expect(verified.stderr).toBe('');
		expect(verified.status).toBe(0);
		const receipt = JSON.parse(readFileSync(join(output, 'proof-receipt.json'), 'utf8')) as PreviewSdkProofReceipt;
		expect(receipt.archives.dotnet).toBe(dotnet.archiveSha256);
	} finally {
		rmSync(value.directory, { recursive: true, force: true });
	}
});

test('records local .NET results with their tested source and keeps them outside hosted certification', () => {
	const value = fixture();
	try {
		const output = join(value.directory, 'local');
		mkdirSync(output);
		const dotnet = { archiveSha256: 'a'.repeat(64), launcherSha256: 'b'.repeat(64), toolboxImageId: `sha256:${'c'.repeat(64)}` };
		const local = { ...rehearsal, versions: { ...rehearsal.versions, dotnet: '0.2.2' },
			engine: { sha256: 'e'.repeat(64) }, evidenceScope: 'local-package-rehearsal-no-hosted-run',
			previewSource: commit, installations: { ...rehearsal.installations, dotnet: { dotnet, archive: { sha256: dotnet.archiveSha256 } } },
		};
		const descriptor = join(output, 'project-rehearsal.json');
		writeFileSync(descriptor, JSON.stringify(local));
		const report = join(value.directory, 'local-junit.xml');
		const names = Object.values(dotnetSdkProofTests);
		const junit = junitReport(names);
		writeFileSync(report, junit);
		const record = ['--output', output, '--record-junit', report];
		const recordLocal = () => cliCall([...record, '--local-evidence'], { GITHUB_RUN_ID: '0' });
		expect(recordLocal().stderr).toContain('Expected executed .NET worker and browser evidence');
		const execution = JSON.stringify({ ...dotnet, binding: 'dotnet', sdkVersion: '0.2.2', sdkRevision: commit,
			runtimeVersion: '10.0.16', worker: rehearsal.worker, engine: local.engine,
			jobSha256: 'f'.repeat(64), pdfSha256: '0'.repeat(64),
		});
		writeFileSync(join(output, 'dotnet-execution.json'), execution);
		writeFileSync(descriptor, JSON.stringify({ ...local, previewSource: 'invalid' }));
		expect(recordLocal().stderr).toContain('requires the exact tested Preview commit');
		writeFileSync(descriptor, JSON.stringify(local));
		expect(cliCall(record, { GITHUB_RUN_ID: '59' }).stderr).toContain('evidence scope does not match');
		expect(recordLocal().status).toBe(0);
		const localPath = join(output, 'local-proof-evidence.json');
		const result = JSON.parse(readFileSync(localPath, 'utf8'));
		expect(result).toMatchObject({
			kind: 'local-preview-sdk-rehearsal', previewCommit: commit, commit,
			previewInputDigest: fingerprintPreviewSdkProof({ commit, versions: local.versions }, root),
			archives: { dotnet: dotnet.archiveSha256 }, tests: { passed: 2, failed: 0, skipped: 0 },
			junitSha256: createHash('sha256').update(junit).digest('hex'),
			dotnetExecutionSha256: createHash('sha256').update(execution).digest('hex'),
		});
		expect(result.workflowRunId).toBeUndefined();
		expect(result.expiresAt).toBeUndefined();
		expect(() => readFileSync(join(output, 'proof-receipt.json'))).toThrow();
		const check = cliCall(['--check-evidence', localPath, '--expected-digest', result.inputDigest,
			'--expected-commit', commit, '--expected-run', '59', '--expected-rehearsal', descriptor]);
		expect(check.stderr).toContain('The previous workflow receipt cannot certify');
	} finally {
		rmSync(value.directory, { recursive: true, force: true });
	}
});
