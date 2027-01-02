import { dotnetSdkProofTests } from '../../../apps/preview/tests/sdk-proof.helper.ts';
import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { dispatchPreviewProof, type CommandResult, type CommandRunner } from '../release/release.script.ts';
import { git } from '../release/engine/git.helper.ts';
import { workerAssetFilename } from '../../../libs/native/worker-assets.service.ts';
import { nativePlatformTargets } from '../../../libs/native/platform-package.service.ts';
import { admitPreviewWorkerReuse, findPreviewWorkerReuse, projectRetainedPreviewWorkers } from './preview-sdk-proof.service.ts';
import type { PreviewProjectRelease, PreviewProjectRehearsal } from './preview-project-rehearsal.service.ts';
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

test('admits only an exact earlier worker artifact with matching native build inputs', async () => {
	const directory = mkdtempSync(join(root, '.cache', 'yampdf-preview-worker-reuse-'));
	const digestOf = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
	const prior: PreviewProjectRehearsal = {
		kind: 'preview-project-rehearsal', tag: 'v0.50.1', pullRequest: 94,
		commit: git(['rev-parse', 'v0.50.1^{commit}'], root).trim(),
		certifiedCandidate: 'a'.repeat(40), versions: proof.versions,
	};
	const current: PreviewProjectRehearsal = {
		...prior, tag: 'v0.50.2', pullRequest: 95,
		commit: git(['rev-parse', 'v0.50.2^{commit}'], root).trim(),
	};
	const targets = nativePlatformTargets();
	const coreVersion = '0.17.3';
	const run = 42;
	const attempt = 2;
	const artifactId = 19;
	const artifactName = `certified-workers-${prior.tag}-${run}-${attempt}`;
	const repository = 'CartagoGit/yampdf';
	const output = join(directory, 'restored');
	const input = { current, previous: prior, workflowRun: run, attempt, output, repositoryRoot: root };
	const fromJson = (value: unknown) => Buffer.from(JSON.stringify(value));
	try {
		const files = new Map<string, Buffer>();
		const assets = targets.map(({ id }) => {
			const bytes = Buffer.from(`fixture-${id}`);
			const filename = workerAssetFilename(id);
			files.set(filename, bytes);
			return { target: id, filename, bytes: bytes.length, sha256: digestOf(bytes) };
		});
		const manifest = { schemaVersion: 1, releaseTag: prior.tag, revision: prior.commit, coreVersion, assets };
		files.set('worker-assets.json', fromJson(manifest));
		files.set('worker-builds.json', fromJson(assets.map(asset => ({
			...asset, revision: prior.commit, coreVersion, inspectionPages: 1,
		}))));
		files.set('worker-notices.tar.gz', Buffer.from('notice fixture'));
		files.set('SHA256SUMS', Buffer.from([...files].map(([name, value]) => `${digestOf(value)}  ${name}\n`).join('')));
		const source = join(directory, 'source');
		mkdirSync(source);
		for (const [name, content] of files) writeFileSync(join(source, name), content);
		const zipPath = join(directory, 'bundle.zip');
		const pack = () => {
			const zipResult = spawnSync('zip', ['-q', zipPath, ...files.keys()], { cwd: source });
			if (zipResult.status !== 0) throw new Error(zipResult.stderr?.toString());
			return readFileSync(zipPath);
		};
		let zip = pack();
		const workflow = {
			id: run, run_attempt: attempt, status: 'completed', conclusion: 'success', head_sha: prior.commit, head_branch: 'main',
			path: '.github/workflows/preview-sdk-proof.yml', event: 'workflow_dispatch',
			repository: { full_name: repository }, head_repository: { full_name: repository },
		};
		const jobs = ['prepare-workers / certify-source', 'prepare-workers / assemble-artifacts',
			...targets.map(({ id }) => `prepare-workers / build-worker (${id}, matrix)`),
		].map(name => ({ name, status: 'completed', conclusion: 'success' }));
		const sourceStep = { name: 'Verify the certified promotion and project tag', status: 'completed', conclusion: 'success' };
		const assemblyStep = { ...sourceStep, name: 'Assemble and verify all certified target artifacts' };
		const uploadStep = { ...sourceStep, name: 'Run actions/upload-artifact@v7' };
		const npmWorkflow = {
			...workflow, path: '.github/workflows/publish-npm.yml' as const, conclusion: 'failure',
			referenced_workflows: [{ path: `${repository}/.github/workflows/worker-artifacts.yml@${prior.commit}`,
				ref: 'refs/heads/main', sha: prior.commit }],
		};
		const npmJobs = jobs.map((job, index) => ({
			...job, name: job.name.replace('prepare-workers', 'build-worker-artifacts'), run_id: run,
			run_attempt: attempt, head_sha: prior.commit,
			steps: index === 0 ? [sourceStep] : index === 1 ? [assemblyStep, uploadStep] : [],
		}));
		const downstream = { ...npmJobs[0]!, name: 'packaged-preview-proof / package-execution', conclusion: 'failure', steps: [] };
		npmJobs.push(downstream);
		let useNpmAttempt = false;
		const artifact = {
			id: artifactId, name: artifactName, expired: false, digest: `sha256:${digestOf(zip)}`,
			workflow_run: { id: run, head_sha: prior.commit },
		};
		const verifyProjectRelease = ({ tag }: PreviewProjectRelease) => tag === prior.tag ? prior : current;
		const promotion = { state: 'closed', merged_at: '2026-12-01T00:00:00Z', number: prior.pullRequest,
			base: { ref: 'main' }, head: { ref: 'develop' }, merge_commit_sha: prior.commit };
		let promotions = [promotion];
		const read = (path: string) => {
			if (path.startsWith('actions/workflows/preview-sdk-proof.yml/runs?')) {
				return fromJson({ workflow_runs: useNpmAttempt ? [] : [{ ...workflow, head_sha: current.commit }, workflow] });
			}
			if (path === 'actions/workflows/publish-npm.yml/runs?branch=main&event=workflow_dispatch&status=completed&per_page=8') {
				return fromJson({ workflow_runs: useNpmAttempt ? [npmWorkflow] : [] });
			}
			if (path === `commits/${prior.commit}/pulls?per_page=100`) return fromJson(promotions);
			if (path === `actions/runs/${run}/attempts/${attempt}`) return fromJson(useNpmAttempt ? npmWorkflow : workflow);
			if (path === `actions/runs/${run}/attempts/${attempt}/jobs?per_page=100`) {
				const selected = useNpmAttempt ? npmJobs : jobs;
				return fromJson({ total_count: selected.length, jobs: selected });
			}
			if (path === `actions/runs/${run}/artifacts?per_page=100`) return fromJson({ total_count: 1, artifacts: [artifact] });
			if (path === `actions/artifacts/${artifactId}/zip`) return zip;
			throw new Error(`Unexpected fixture endpoint: ${path}`);
		};
		const result = await admitPreviewWorkerReuse(input, { read, verifyProjectRelease });
		expect(result).toMatchObject({ current, previous: prior, manifest, artifact: { id: artifactId, sha256: digestOf(zip) } });
		for (const [name, content] of files) expect(readFileSync(join(output, name)).equals(content)).toBe(true);
		const receiptPath = join(directory, 'reuse-receipt.json');
		writeFileSync(receiptPath, fromJson(result));
		const projected = join(directory, 'sdk-distribution');
		await projectRetainedPreviewWorkers(output, receiptPath, current, projected, root);
		expect(JSON.parse(readFileSync(join(projected, 'worker-assets.json'), 'utf8'))).toEqual({
			...manifest, releaseTag: current.tag, revision: current.commit,
		});
		for (const asset of assets) expect(readFileSync(join(projected, asset.filename)).equals(files.get(asset.filename)!)).toBe(true);
		expect(existsSync(join(projected, 'worker-builds.json'))).toBeFalse();
		expect(readFileSync(join(output, 'worker-builds.json')).equals(files.get('worker-builds.json')!)).toBe(true);
		writeFileSync(receiptPath, fromJson({ ...result, current: { ...current, pullRequest: prior.pullRequest } }));
		const rejectedProjection = join(directory, 'rejected-distribution');
		await expect(projectRetainedPreviewWorkers(output, receiptPath, current, rejectedProjection, root)).rejects.toThrow('certified Preview rehearsal');
		expect(existsSync(rejectedProjection)).toBeFalse();

		const retry = { ...input, output: join(directory, 'rejected') };
		const admit = () => admitPreviewWorkerReuse(retry, { read, verifyProjectRelease });
		const discover = (destination: string) => findPreviewWorkerReuse(current, destination, root, { read, verifyProjectRelease });
		await expect(discover(join(directory, 'discovered'))).resolves.toEqual(result);
		promotions = [promotion, { ...promotion, number: 2 }];
		await expect(discover(retry.output)).resolves.toBeUndefined();
		promotions = [promotion];

		workflow.conclusion = 'failure';
		await expect(admit()).rejects.toThrow('trusted workflow attempt');
		workflow.conclusion = 'success';
		workflow.head_sha = current.commit;
		await expect(admit()).rejects.toThrow('trusted workflow attempt');
		workflow.head_sha = prior.commit;
		jobs.at(-1)!.conclusion = 'skipped';
		await expect(admit()).rejects.toThrow('successful target and assembly evidence');
		jobs.at(-1)!.conclusion = 'success';

		useNpmAttempt = true;
		const npmOutput = join(directory, 'restored-npm');
		await expect(discover(npmOutput)).resolves.toEqual({ ...result, workflowPath: npmWorkflow.path });
		for (const [name, content] of files) expect(readFileSync(join(npmOutput, name)).equals(content)).toBe(true);
		const npmTarget = npmJobs[2]!;
		for (const conclusion of ['failure', 'cancelled', 'skipped']) {
			npmTarget.conclusion = conclusion;
			await expect(admit()).rejects.toThrow('successful target and assembly evidence');
		}
		npmTarget.conclusion = 'success';
		npmJobs.push(npmTarget);
		await expect(admit()).rejects.toThrow('successful target and assembly evidence');
		npmJobs.pop();
		npmJobs.splice(2, 1);
		await expect(discover(retry.output)).resolves.toBeUndefined();
		npmJobs.splice(2, 0, npmTarget);
		npmTarget.status = 'in_progress';
		await expect(admit()).rejects.toThrow('successful target and assembly evidence');
		npmTarget.status = 'completed';
		for (const identity of [{ run_attempt: attempt - 1 }, { head_sha: current.commit }]) {
			const original = { ...npmTarget };
			Object.assign(npmTarget, identity);
			await expect(admit()).rejects.toThrow('exact successful worker recipe');
			Object.assign(npmTarget, original);
		}
		uploadStep.conclusion = 'failure';
		await expect(admit()).rejects.toThrow('exact successful worker recipe');
		uploadStep.conclusion = 'success';
		npmWorkflow.referenced_workflows[0]!.sha = current.commit;
		await expect(admit()).rejects.toThrow('exact successful worker recipe');
		npmWorkflow.referenced_workflows[0]!.sha = prior.commit;
		downstream.name = 'publish-npm';
		await expect(admit()).rejects.toThrow('outside the downstream packaged Preview job');
		downstream.name = 'packaged-preview-proof / package-execution';
		npmWorkflow.conclusion = 'cancelled';
		await expect(admit()).rejects.toThrow('trusted workflow attempt');
		npmWorkflow.conclusion = 'failure';
		for (const identity of [{ path: '.github/workflows/untrusted.yml' }, { head_branch: 'develop' },
			{ head_repository: { full_name: 'Elsewhere/yampdf' } }, { run_attempt: attempt + 1 }]) {
			const original = { ...npmWorkflow };
			Object.assign(npmWorkflow, identity);
			await expect(admit()).rejects.toThrow('trusted workflow attempt');
			Object.assign(npmWorkflow, original);
		}
		artifact.expired = true;
		await expect(admit()).rejects.toThrow('Artifact source differs');
		await expect(discover(retry.output)).resolves.toBeUndefined();
		artifact.expired = false;
		artifact.digest = `sha256:${'0'.repeat(64)}`;
		await expect(admit()).rejects.toThrow('Artifact digest differs');
		writeFileSync(join(source, assets[0]!.filename), 'asset bytes differ from the approved original manifest');
		zip = pack();
		artifact.digest = `sha256:${digestOf(zip)}`;
		await expect(admit()).rejects.toThrow('Worker release checksum mismatch');
		expect(existsSync(retry.output)).toBeFalse();

		const older = { ...prior, tag: 'v0.48.0', pullRequest: 91, commit: git(['rev-parse', 'v0.48.0^{commit}'], root).trim() };
		await expect(admitPreviewWorkerReuse({ ...retry, previous: older }, {
			read, verifyProjectRelease: ({ tag }) => tag === older.tag ? older : current,
		})).rejects.toThrow('Native worker build inputs differ');
		expect(existsSync(retry.output)).toBeFalse();
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
}, 20_000);
