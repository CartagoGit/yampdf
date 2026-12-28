import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { NATIVE_CAPACITY_WORKFLOW, projectNativeCapacityReceipt, readNativeCapacityArtifact, selectNativeCapacityWorkloads } from '../../../libs/benchmark-contract/artifacts/native-capacity.service.ts';
import { sha256 } from '../../../libs/benchmark-contract/artifacts/refresh.service.ts';
import { CANONICAL_RELEASE_REPOSITORY } from '../../../libs/package-downloads/downloads.registry.ts';
import { openRepositoryFixture } from '../cache/repository-cache.service.ts';
import { npmReleaseVersionsAt } from '../package/npm-worker-input.service.ts';
import { git, ROOT } from '../release/engine/git.helper.ts';
import { stageFileStressWorkerRelease } from './provenance.service.ts';

const releasePattern = /^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:alpha|beta)\.(?:0|[1-9]\d*))?$/u;
const MAX_SUMMARY_BYTES = 64 * 1024;

function evidenceProducer(root: string) {
	const revision = git(['rev-parse', '--verify', 'HEAD^{commit}'], root).trim();
	if (process.env.GITHUB_ACTIONS !== 'true') return { kind: 'local' as const, revision };
	const repository = CANONICAL_RELEASE_REPOSITORY;
	const run = Number(process.env.GITHUB_RUN_ID);
	const attempt = Number(process.env.GITHUB_RUN_ATTEMPT);
	if (process.env.GITHUB_REPOSITORY !== repository || process.env.GITHUB_SHA !== revision
		|| process.env.GITHUB_WORKFLOW_REF !== `${repository}/${NATIVE_CAPACITY_WORKFLOW}@refs/heads/main`
		|| !Number.isSafeInteger(run) || run <= 0 || !Number.isSafeInteger(attempt) || attempt <= 0) {
		throw new Error('Hosted native capacity evidence requires the exact canonical main workflow and run identity');
	}
	return { kind: 'github-actions' as const, repository, workflow: NATIVE_CAPACITY_WORKFLOW, revision, run, attempt };
}

function releaseRevision(tag: string, root: string): string {
	if (!releasePattern.test(tag)) throw new Error('Expected an exact project release tag');
	const ref = `refs/tags/${tag}`;
	if (git(['cat-file', '-t', ref], root).trim() !== 'tag') throw new Error('Expected an annotated project tag');
	const revision = git(['rev-parse', '--verify', `${ref}^{commit}`], root).trim();
	git(['merge-base', '--is-ancestor', revision, 'refs/remotes/origin/main'], root);
	return revision;
}

export async function resolveNativeCapacityRelease(projectTag: string, workerTag: string, root = ROOT) {
	const revision = releaseRevision(projectTag, root);
	const workerRevision = releaseRevision(workerTag, root);
	git(['merge-base', '--is-ancestor', workerRevision, revision], root);
	const coreVersion = npmReleaseVersionsAt(revision, root).core;
	if (!coreVersion || npmReleaseVersionsAt(workerRevision, root).core !== coreVersion) {
		throw new Error('The selected project release must carry the exact core version of its certified worker');
	}
	const workspace = openRepositoryFixture(root);
	try {
		const staged = await stageFileStressWorkerRelease(root, workerTag, workspace.path);
		return { project: { tag: projectTag, revision }, worker: { ...staged.identity, manifestDigest: staged.manifestDigest } };
	} finally {
		workspace.dispose();
	}
}

async function readSummary(input: string, workload: string): Promise<Buffer> {
	const path = join(input, workload, 'summary.json');
	const stat = await lstat(path);
	if (!stat.isFile() || await realpath(path) !== path || stat.size > MAX_SUMMARY_BYTES) {
		throw new Error(`Invalid native capacity summary: ${workload}`);
	}
	const bytes = await readFile(path);
	if (bytes.byteLength !== stat.size) throw new Error(`Native capacity summary changed during verification: ${workload}`);
	return bytes;
}

export async function packNativeCapacityEvidence(projectTag: string, workerTag: string, input: string, output: string, ids: readonly string[], root = ROOT) {
	const selected = selectNativeCapacityWorkloads(ids);
	const producer = evidenceProducer(root);
	const source = await resolveNativeCapacityRelease(projectTag, workerTag, root);
	const files = await Promise.all(selected.map(async id => {
		const bytes = await readSummary(resolve(input), id);
		const evidence = projectNativeCapacityReceipt(JSON.parse(bytes.toString('utf8')), source.worker);
		if (evidence.workload !== id) throw new Error('Native capacity receipt is in the wrong workload slot');
		return { bytes, evidence, receipt: { path: `${id}.json`, bytes: bytes.byteLength, sha256: sha256(bytes) } };
	}));
	await mkdir(output);
	for (const { bytes, receipt } of files) {
		await writeFile(join(output, receipt.path), bytes, { flag: 'wx' });
	}
	await writeFile(join(output, 'manifest.json'), `${JSON.stringify({
		schemaVersion: 1, kind: 'verified-native-capacity', producer, ...source,
		records: files.map(({ evidence, receipt }) => ({ evidence, receipt })),
	}, null, 2)}\n`, { flag: 'wx' });
}

async function main(args: readonly string[]) {
	const [action, project, worker, input, output, ...ids] = args;
	if (action === 'check' && project && worker && args.length === 3) {
		console.log(JSON.stringify(await resolveNativeCapacityRelease(project, worker)));
		return;
	}
	if (action === 'pack' && project && worker && input && output) {
		await packNativeCapacityEvidence(project, worker, input, output, ids);
		return;
	}
	if (action === 'verify' && project && worker && input && (args.length === 4 || args.length === 7)) {
		const [, , , , run, attempt, revision] = args;
		if (args.length === 7 && !revision) throw new Error('Expected the independently verified hosted source SHA');
		const hosted = revision ? { repository: CANONICAL_RELEASE_REPOSITORY, revision, run: Number(run), attempt: Number(attempt) } : undefined;
		const identity = await resolveNativeCapacityRelease(project, worker);
		const artifact = await readNativeCapacityArtifact(input, { ...identity, hosted });
		console.log(JSON.stringify({ ...identity, ...artifact }));
		return;
	}
	throw new Error('Usage: native-capacity.script.ts check PROJECT_TAG WORKER_TAG | pack PROJECT_TAG WORKER_TAG INPUT OUTPUT WORKLOAD... | verify PROJECT_TAG WORKER_TAG ARTIFACT [RUN ATTEMPT SOURCE_SHA]');
}

if (import.meta.main) {
	try { await main(process.argv.slice(2)); }
	catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
}
