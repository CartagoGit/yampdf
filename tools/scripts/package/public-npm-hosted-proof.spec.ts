import { expect, test } from 'bun:test';
import { readPublicNpmJobs, verifyPublicNpmReceipt } from './public-npm-hosted-proof.script.ts';

const head = 'a'.repeat(40);
const releaseCommit = 'b'.repeat(40);
const digest = 'c'.repeat(64);
const tag = 'v0.51.0';
const target = 'linux-x64-glibc';
const run = 52308988371;
const repository = { full_name: 'CartagoGit/yampdf' };
const workflow = { id: run, run_attempt: 1, head_sha: head, status: 'completed', conclusion: 'success',
	path: '.github/workflows/public-npm-consumer.yml', event: 'workflow_dispatch', head_branch: 'develop',
	repository, head_repository: repository };
const job = { id: 700, name: `${target} ordinary npm consumer`, head_sha: head, status: 'completed', conclusion: 'success' };
const endpoint = `actions/runs/${run}/attempts/1`;

function fixtureRead(changes: Partial<typeof workflow> = {}, jobs = [job], totalCount = jobs.length) {
	return (path: string) => {
		if (path === endpoint) return Buffer.from(JSON.stringify({ ...workflow, ...changes }));
		expect(path).toBe(`${endpoint}/jobs?per_page=20`);
		return Buffer.from(JSON.stringify({ jobs, total_count: totalCount }));
	};
}

test('requires a successful canonical attempt and exactly one successful job per pinned target', () => {
	const attempt = { run, attempt: 1, head };
	expect(readPublicNpmJobs(attempt, [target], fixtureRead())).toEqual([
		{ target, url: `https://github.com/CartagoGit/yampdf/actions/runs/${run}/job/700` },
	]);
	for (const change of [{ run_attempt: 2 }, { head_sha: releaseCommit }, { conclusion: 'failure' },
		{ head_repository: { full_name: 'other/yampdf' } }, { status: 'in_progress' }, { head_branch: 'main' }]) {
		expect(() => readPublicNpmJobs(attempt, [target], fixtureRead(change))).toThrow('canonical public npm workflow attempt');
	}
	expect(() => readPublicNpmJobs(attempt, [target], fixtureRead({}, [job], 2))).toThrow('job inventory');
	expect(() => readPublicNpmJobs(attempt, [target, 'windows-x64'], fixtureRead({}, [job, job]))).toThrow('exact successful public npm job');
	expect(() => readPublicNpmJobs(attempt, [target], fixtureRead({}, [{ ...job, head_sha: releaseCommit }]))).toThrow('exact successful public npm job');
});

test('accepts automatic and manual receipt workflows only with the exact successful admission job', () => {
	const attempt = { run, attempt: 1, head };
	const admission = { ...job, id: 701, name: 'admit-public-receipt' };
	expect(readPublicNpmJobs(attempt, [target], fixtureRead({ event: 'push' }, [admission, job]), 'receipt-admission')).toHaveLength(1);
	expect(readPublicNpmJobs(attempt, [target], fixtureRead({}, [admission, job]), 'receipt-admission')).toHaveLength(1);
	expect(() => readPublicNpmJobs(attempt, [target], fixtureRead({ event: 'push' }))).toThrow('canonical public npm workflow attempt');
	expect(() => readPublicNpmJobs(attempt, [target], fixtureRead({}, [job]), 'receipt-admission')).toThrow('job inventory');
	for (const change of [{ conclusion: 'skipped' }, { head_sha: releaseCommit }, { name: 'unrelated' }]) {
		expect(() => readPublicNpmJobs(attempt, [target], fixtureRead({}, [{ ...admission, ...change }, job]), 'receipt-admission'))
			.toThrow('exact successful public npm job for receipt admission');
	}
});

test('does not admit private-candidate jobs as public sandbox evidence', () => {
	const attempt = { run, attempt: 1, head };
	const hostWorkflow = { path: '.github/workflows/ubuntu-system-sandbox-proof.yml' };
	const publicJob = { ...job, name: `${target} Ubuntu 24.04 public npm sandbox` };
	const privateJob = { ...job, name: `${target} Ubuntu 24.04 system sandbox` };
	expect(readPublicNpmJobs(attempt, [target], fixtureRead(hostWorkflow, [publicJob]), 'ubuntu-system-sandbox')).toHaveLength(1);
	expect(() => readPublicNpmJobs(attempt, [target], fixtureRead(hostWorkflow, [privateJob]), 'ubuntu-system-sandbox')).toThrow('exact successful public npm job');
	expect(() => readPublicNpmJobs(attempt, [target], fixtureRead(hostWorkflow, [publicJob])))
		.toThrow('canonical public npm workflow attempt');
	expect(() => readPublicNpmJobs(attempt, [target, target], fixtureRead(hostWorkflow, [publicJob, privateJob]), 'ubuntu-system-sandbox'))
		.toThrow('job inventory');
});

test('rejects mismatched PDF, package, platform, browser and cleanup evidence', () => {
	const identity = { version: '0.18.3', commit: releaseCommit, tag: 'ts/v0.18.3', workerTag: 'v0.49.0',
		integrity: 'fixture', sha256: digest, bytes: 42, tarball: 'https://registry.npmjs.org/yampdf/-/yampdf-0.18.3.tgz' };
	const worker = { target, filename: 'worker.tar.gz', sha256: digest, bytes: 82 };
	const manifest = { schemaVersion: 1 as const, releaseTag: identity.workerTag, coreVersion: '0.17.3', revision: releaseCommit, assets: [worker] };
	const browser = { version: '158.0.8127.107', sha256: digest };
	const expected = { tag, releaseCommit, identity, manifest, browser, target, node: 'v18.20.8', oracleNode: 'v24.24.0' };
	const render = { pages: 1, box: [0, 0, 419.53, 595.28], sha256: digest, milliseconds: 82,
		version: { bindingVersion: identity.version, coreVersion: manifest.coreVersion } };
	const receipt = {
		kind: 'public-npm-native-consumer', schemaVersion: 1, result: 'passed', target, projectTag: tag, projectCommit: releaseCommit,
		sdk: identity, registry: 'https://registry.npmjs.org', importInert: true, ownedProcessesStopped: true, scratchRemoved: true,
		node: expected.node, oracleNode: expected.oracleNode, npm: '10.8.2', worker,
		runtimeHost: { platform: 'linux', arch: 'x64', kernelVersion: '6.8.0', runnerImage: 'ubuntu22' },
		browser: { ...browser, binarySha256: digest, recordSha256: digest },
		network: { cold: 'host-connected', warm: 'host-connected-sdk-offline-policy' },
		installMilliseconds: 12, cold: render, warm: render,
	};
	expect(verifyPublicNpmReceipt(receipt, expected)).toMatchObject({ warmMilliseconds: 82, installMilliseconds: 12 });
	const sandbox = { revision: head, target, version: '159.0.8154.112-1', packageSha256: digest, helperSha256: digest,
		confinementBeforeRender: 'restricted', confinementAfterRender: 'restricted', hostRelease: '24.04',
		vendorPathBefore: ['/opt 0:0 777', '/opt/google absent', '/opt/google/chrome absent'],
		vendorPathAfter: ['/ 0:0 755', '/opt 0:0 755', '/opt/google 0:0 755', '/opt/google/chrome 0:0 755'] };
	const ubuntuProof = { ...receipt, kind: 'public-npm-ubuntu-system-sandbox-consumer', sandbox };
	const ubuntuExpected = { ...expected, sandbox: { revision: head, target, version: sandbox.version, packageSha256: digest } };
	expect(verifyPublicNpmReceipt(ubuntuProof, ubuntuExpected)).toMatchObject({ sandbox: { helperSha256: digest } });
	expect(() => verifyPublicNpmReceipt(ubuntuProof, expected)).toThrow('Public npm native receipt differs');
	expect(() => verifyPublicNpmReceipt(receipt, ubuntuExpected)).toThrow('Public npm native receipt differs');
	expect(() => verifyPublicNpmReceipt({ ...ubuntuProof, sandbox: { ...sandbox, confinementAfterRender: 'disabled' } }, ubuntuExpected))
		.toThrow('sandbox confinement changed');
	expect(() => verifyPublicNpmReceipt({ ...ubuntuProof, sandbox: { ...sandbox, packageSha256: 'd'.repeat(64) } }, ubuntuExpected))
		.toThrow('installation receipt differs');
	expect(() => verifyPublicNpmReceipt({ ...ubuntuProof, sandbox: { ...sandbox,
		vendorPathAfter: ['/ 0:0 755', '/opt 0:0 775', '/opt/google 0:0 755', '/opt/google/chrome 0:0 755'] } }, ubuntuExpected))
		.toThrow('installation receipt differs');

	for (const change of [
		{ sdk: { ...identity, commit: head } }, { projectCommit: head }, { scratchRemoved: 1 }, { ownedProcessesStopped: false },
		{ oracleNode: expected.node }, { runtimeHost: { ...receipt.runtimeHost, arch: 'arm64' } },
		{ network: { ...receipt.network, warm: 'disconnected' } }, { browser: { ...receipt.browser, recordSha256: 'unverified' } },
		{ warm: { ...render, pages: 2 } }, { cold: { ...render, box: [0, 0, 612, 792] } }, { installMilliseconds: -1 },
	]) {
		expect(() => verifyPublicNpmReceipt({ ...receipt, ...change }, expected)).toThrow('Public npm native receipt differs');
	}
});
