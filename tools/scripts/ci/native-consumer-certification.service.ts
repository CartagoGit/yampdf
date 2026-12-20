import { createHash } from 'node:crypto';
import { readFileSync, lstatSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { git } from '../release/engine/git.helper.ts';

const WORKFLOW = '.github/workflows/native-consumer.yml';
const SHA = /^[a-f0-9]{40}$/u;
const DIGEST = /^[a-f0-9]{64}$/u;
const MAX_EVIDENCE_BYTES = 16 * 1024 * 1024;
const COMMON_FILES = ['npm.json', 'render.json', 'startup.log', 'preview.log'] as const;
const COMMON_STEPS = [
	'Install one SDK and provision the matching worker',
	'Verify native startup failure cleanup',
	'Render and publish through native Preview',
	'Record exact native consumer proof',
];

export const NATIVE_CONSUMER_PLATFORMS = [
	{ target: 'linux-x64-glibc', label: 'linux-x64', job: 'linux-x64 npm and managed renderer', linux: true },
	{ target: 'linux-arm64-glibc', label: 'linux-arm64', job: 'linux-arm64 npm and managed renderer', linux: true },
	{ target: 'macos-arm64', label: 'macos-arm64', job: 'macos-arm64 npm and managed renderer', linux: false },
	{ target: 'macos-x64', label: 'macos-x64', job: 'macos-x64 npm and managed renderer', linux: false },
	{ target: 'windows-x64', label: 'windows-x64', job: 'Windows x64 sandboxed managed browser', linux: false },
] as const;
type Platform = (typeof NATIVE_CONSUMER_PLATFORMS)[number];

export function nativeConsumerPaths(workflow: string): string[] {
	const definition = Bun.YAML.parse(workflow) as { on?: { push?: { paths?: unknown } } };
	const paths = definition?.on?.push?.paths;
	if (!Array.isArray(paths) || !paths.length || paths.some((path) => typeof path !== 'string'
		|| !/^[\w.\-/]+(?:\/\*\*)?$/u.test(path) || path.split('/').includes('..') || path.startsWith('/'))
		|| new Set(paths).size !== paths.length || !paths.includes(WORKFLOW)) {
		throw new Error('Invalid native consumer workflow input paths');
	}
	return paths as string[];
}

export function matchesNativeConsumerPath(path: string, patterns: readonly string[]): boolean {
	return patterns.some((pattern) => pattern.endsWith('/**') ? path.startsWith(pattern.slice(0, -2)) : path === pattern);
}

/** Fingerprint exact committed path, mode and blob identities according to the workflow trigger contract. */
export function nativeConsumerFingerprint(revision: string, root: string): string {
	if (!SHA.test(revision)) throw new Error('Invalid native consumer revision');
	const patterns = nativeConsumerPaths(git(['show', `${revision}:${WORKFLOW}`], root));
	const tree = git(['ls-tree', '-r', '-z', revision], root).split('\0').filter(Boolean);
	const inputs = tree.filter((entry) => matchesNativeConsumerPath(entry.slice(entry.indexOf('\t') + 1), patterns));
	if (!inputs.length) throw new Error('Native consumer input tree is empty');
	return createHash('sha256').update(inputs.join('\0')).digest('hex');
}

function platformDefinition(target: string): Platform {
	const platform = NATIVE_CONSUMER_PLATFORMS.find((entry) => entry.target === target);
	if (!platform) throw new Error(`Unknown native consumer platform ${target}`);
	return platform;
}

function requiredFiles(platform: Platform): readonly string[] {
	if (platform.target === 'windows-x64') return [...COMMON_FILES, 'java-installed.log', 'java-environment.log'];
	return platform.linux ? [...COMMON_FILES, 'cancel.log'] : COMMON_FILES;
}

export function nativeConsumerRequiredSteps(target: string): readonly string[] {
	const platform = platformDefinition(target);
	if (target === 'windows-x64') return [...COMMON_STEPS, 'Render offline through the certified npm worker',
		'Provision and verify the pinned browser', 'Prove cancellation of an owned process tree',
		'Print a real document with the verified browser offline', 'Verify the Go worker environment on Windows',
		'Verify the .NET worker environment on Windows', 'Exercise automatic Java worker resolution'];
	return [...COMMON_STEPS, 'Render with the verified engine offline', ...(platform.linux ? ['Verify Linux cancellation on worker death'] : [])];
}

interface EvidenceFile { readonly name: string; readonly bytes: number; readonly sha256: string }
interface NativeConsumerReceipt {
	readonly version: 1;
	readonly revision: string;
	readonly fingerprint: string;
	readonly runId: number;
	readonly attempt: number;
	readonly target: string;
	readonly files: readonly EvidenceFile[];
}

function readEvidence(directory: string, name: string): Buffer {
	const path = join(directory, name);
	const info = lstatSync(path);
	if (!info.isFile() || info.size === 0 || info.size > MAX_EVIDENCE_BYTES) throw new Error(`Invalid native consumer evidence file ${name}`);
	const bytes = readFileSync(path);
	if (bytes.length !== info.size) throw new Error(`Native consumer evidence changed during reading: ${name}`);
	return bytes;
}

function fileEvidence(directory: string, name: string): EvidenceFile {
	const contents = readEvidence(directory, name);
	return { name, bytes: contents.length, sha256: createHash('sha256').update(contents).digest('hex') };
}

function assertSmokeIdentity(directory: string, target: string, revision: string): void {
	const npm = JSON.parse(readEvidence(directory, 'npm.json').toString('utf8'));
	const render = JSON.parse(readEvidence(directory, 'render.json').toString('utf8'));
	if (npm?.result !== 'passed' || npm.platform !== target || !DIGEST.test(npm.workerBinarySha256)
		|| npm.noWorkerProcessRemained !== true || render?.target !== target || render.revision !== revision
		|| render.workerSha256 !== npm.workerBinarySha256 || render.ownedOrphans !== 0) {
		throw new Error('Native npm and renderer evidence identity does not match');
	}
}

export function buildNativeConsumerReceipt(root: string, directory: string, revision: string, runId: number, attempt: number, target: string): NativeConsumerReceipt {
	if (!Number.isSafeInteger(runId) || runId < 1 || !Number.isSafeInteger(attempt) || attempt < 1) throw new Error('Invalid native consumer run identity');
	const fingerprint = nativeConsumerFingerprint(revision, root);
	const files = requiredFiles(platformDefinition(target)).map((name) => fileEvidence(directory, name));
	assertSmokeIdentity(directory, target, revision);
	return { version: 1, revision, fingerprint, runId, attempt, target, files };
}

export interface NativeConsumerRun {
	readonly id: number;
	readonly run_attempt: number;
	readonly head_sha: string;
	readonly head_branch: string;
	readonly event: string;
	readonly status: string;
	readonly conclusion: string | null;
	readonly path: string;
}
export interface NativeConsumerJob {
	readonly name: string;
	readonly head_sha: string;
	readonly run_id: number;
	readonly run_attempt: number;
	readonly conclusion: string | null;
	readonly steps: readonly { readonly name: string; readonly conclusion: string | null }[];
}

/** Require one immutable successful receipt and its exact successful hosted job per declared platform. */
export function verifyNativeConsumerEvidence(root: string, candidate: string, integrationBranch: string,
	run: NativeConsumerRun, jobs: readonly NativeConsumerJob[], artifacts: ReadonlyMap<string, string>): void {
	if (!SHA.test(candidate) || !SHA.test(run.head_sha) || run.path !== WORKFLOW || run.head_branch !== integrationBranch
		|| !['push', 'workflow_dispatch'].includes(run.event) || run.status !== 'completed' || run.conclusion !== 'success') {
		throw new Error('Native consumer workflow did not complete successfully on the integration branch');
	}
	git(['merge-base', '--is-ancestor', run.head_sha, candidate], root);
	const fingerprint = nativeConsumerFingerprint(candidate, root);
	if (nativeConsumerFingerprint(run.head_sha, root) !== fingerprint || jobs.length !== NATIVE_CONSUMER_PLATFORMS.length
		|| artifacts.size !== NATIVE_CONSUMER_PLATFORMS.length) throw new Error('Native consumer proof does not cover the candidate inputs and platform matrix');
	for (const platform of NATIVE_CONSUMER_PLATFORMS) {
		const matching = jobs.filter((job) => job.name === platform.job && job.head_sha === run.head_sha
			&& job.run_id === run.id && job.run_attempt === run.run_attempt && job.conclusion === 'success');
		if (matching.length !== 1 || !nativeConsumerRequiredSteps(platform.target).every((step) =>
			matching[0]!.steps.filter((record) => record.name === step).length === 1
			&& matching[0]!.steps.some((record) => record.name === step && record.conclusion === 'success'))) {
			throw new Error(`Missing exact successful native consumer job or step: ${platform.target}`);
		}
		const directory = artifacts.get(platform.target);
		if (!directory) throw new Error(`Missing native consumer artifact: ${platform.target}`);
		const recorded = JSON.parse(readEvidence(directory, 'certification.json').toString('utf8'));
		const expected = buildNativeConsumerReceipt(root, directory, run.head_sha, run.id, run.run_attempt, platform.target);
		if (JSON.stringify(recorded) !== JSON.stringify(expected) || expected.fingerprint !== fingerprint) {
			throw new Error(`Native consumer artifact identity mismatch: ${platform.target}`);
		}
	}
}

if (import.meta.main) {
	const [command, target, directory, ...extra] = process.argv.slice(2);
	if (command !== 'emit' || !target || !directory || extra.length) throw new Error('Usage: native-consumer-certification.service.ts emit <target> <evidence-directory>');
	const revision = process.env.GITHUB_SHA ?? '';
	const receipt = buildNativeConsumerReceipt(resolve(import.meta.dir, '../../..'), directory, revision,
		Number(process.env.GITHUB_RUN_ID), Number(process.env.GITHUB_RUN_ATTEMPT), target);
	writeFileSync(join(directory, 'certification.json'), `${JSON.stringify(receipt, null, 2)}\n`, { flag: 'wx' });
}
