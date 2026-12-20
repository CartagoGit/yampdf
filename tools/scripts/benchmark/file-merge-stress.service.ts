import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { chmod, mkdir, readFile, statfs, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { BenchmarkWorkload } from '../../../libs/benchmark-contract/workload.registry.ts';
import { FILE_STRESS_BUCKET_SIZE, fileMergeStressWorkloads, fileStressOracleArguments, fileStressSourceCount, materializeFileStressCorpus, selectFileMergeStressWorkload } from '../../../libs/benchmark-contract/pdf-corpus.service.ts';
import { FILE_STRESS_RESOURCE_POLICY as RESOURCE_POLICY, fileStressContainerArgs, parseToolboxPins } from '../../../libs/benchmark-contract/toolbox-evidence.service.ts';
import { stageFileStressWorkerRelease } from '../benchmark-artifacts/provenance.service.ts';
import { createStressProofDirectory, finalizeStressProof, retryDefaultStressProofs } from '../cache/checkpoint-artifact.service.ts';

export { fileMergeStressWorkloads, fileStressOracleArguments, fileStressPageExpectation, fileStressPdfFixture, fileStressSourceCount, materializeFileStressCorpus, selectFileMergeStressWorkload } from '../../../libs/benchmark-contract/pdf-corpus.service.ts';

const SHA256_PATTERN = /^[a-f0-9]{64}$/u;
const RELEASE_PATTERN = /^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:alpha|beta)\.(?:0|[1-9]\d*))?$/u;
const HELP = [
	'Usage: bun tools/scripts/benchmark/run.script.ts --profile=stress --release=vX.Y.Z --workload=<id>',
	'       [--output=<new directory>] [--expected-corpus-sha256=<hex>] [--retain-artifacts]',
	'Provide the exact annotated project release tag. The runner resolves its origin/main revision and core ledger version.',
	'It downloads and verifies the published Linux x64 glibc worker, worker-assets.json, and SHA256SUMS.',
	'Uses the existing YamPdf Docker toolbox and emits native-only evidence.',
	'Workloads: ' + fileMergeStressWorkloads.map(({ id }) => id).join(', '),
].join('\n');

export function parseFileMergeStressArgs(argv: readonly string[]) {
	const values = new Map<string, string>();
	let retainArtifacts = false;
	const keys = new Set(['profile', 'release', 'workload', 'output', 'expected-corpus-sha256']);
	for (const token of argv) {
		if (token === '--help') continue;
		if (token === '--retain-artifacts' && !retainArtifacts) {
			retainArtifacts = true;
			continue;
		}
		const match = /^--([^=]+)=(.+)$/u.exec(token);
		const key = match?.[1];
		if (!key || !keys.has(key) || values.has(key)) throw new Error(`Invalid native file stress argument: ${token}`);
		values.set(key, match[2]!);
	}
	if (values.get('profile') !== 'stress') throw new Error('Expected --profile=stress.');
	if (argv.includes('--help')) return { help: HELP } as const;
	const release = values.get('release');
	if (!release || !RELEASE_PATTERN.test(release)) throw new Error('Provide --release=<exact annotated project tag>.');
	const workload = selectFileMergeStressWorkload(values.get('workload') ?? '');
	const corpusSha256 = values.get('expected-corpus-sha256');
	if (corpusSha256 !== undefined && !SHA256_PATTERN.test(corpusSha256)) throw new Error('Expected a lowercase SHA-256 corpus digest.');
	return { release, workload, output: values.get('output'), corpusSha256, retainArtifacts };
}

interface ContainerResult {
	status: number | null;
	stdout: string;
	stderr: string;
	wallMs: number;
	timedOut: boolean;
	cleanup: { ok: boolean };
}
type StageWorker = typeof stageFileStressWorkerRelease;
interface FileStressRuntime {
	root: string;
	toolbox: string;
	readToolboxImage: (toolbox: string) => string;
	container: (name: string, args: string[], options: { timeout: number }) => ContainerResult;
	stageWorker?: StageWorker;
}

function decodeContainerReceipt(result: ContainerResult, label: string): Record<string, unknown> {
	if (!result.cleanup.ok) throw new Error(`${label}: toolbox cleanup was not verified.`);
	if (result.timedOut) throw new Error(`${label}: toolbox deadline exceeded.`);
	if (result.status !== 0) throw new Error(`${label}: ${result.stderr.trim() || result.stdout.trim() || 'toolbox invocation failed'}`);
	const data: unknown = JSON.parse(result.stdout);
	if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error(`${label}: invalid toolbox receipt.`);
	return data as Record<string, unknown>;
}

async function probeDisk(directory: string, workload: BenchmarkWorkload) {
	const { bavail, bsize, ffree, files } = await statfs(directory);
	const sourceCount = fileStressSourceCount(workload);
	const { uniqueSources } = workload.corpus;
	const physicalFiles = uniqueSources ? sourceCount : 1;
	const availableBytes = bavail * bsize;
	const requiredBytes = physicalFiles * Math.max(bsize, 4_096) + sourceCount * 8_192 + 128 * 1024 * 1024;
	const availableFileSlots = files > 0 ? ffree : null;
	const requiredFileSlots = physicalFiles + Math.ceil(physicalFiles / FILE_STRESS_BUCKET_SIZE) + 32;
	return { availableBytes, requiredBytes, availableFileSlots, requiredFileSlots };
}

async function hashOutput(path: string) {
	const digest = createHash('sha256');
	let bytes = 0;
	for await (const chunk of createReadStream(path)) {
		digest.update(chunk);
		bytes += chunk.length;
	}
	return { bytes, sha256: digest.digest('hex') };
}

export async function runFileMergeStress(argv: readonly string[], runtime: FileStressRuntime) {
	const args = parseFileMergeStressArgs(argv);
	if ('help' in args) {
		console.log(args.help);
		return;
	}
	if (process.platform !== 'linux' || process.arch !== 'x64') throw new Error('The native file stress profile requires a Linux x64 host.');
	await retryDefaultStressProofs(runtime.root);
	const runId = randomUUID();
	const runDir = resolve(args.output ?? join(runtime.root, '.cache/yampdf/benchmarks', `stress-${runId}`));
	if (!args.output) await mkdir(dirname(runDir), { recursive: true });
	const proofDirectory = await createStressProofDirectory(runDir, runId, args.retainArtifacts);
	const outputDir = join(runDir, 'output');
	const summaryPath = join(runDir, 'summary.json');
	const summary: Record<string, unknown> = {
		schemaVersion: 1, kind: 'native-file-stress', runId, workload: args.workload,
		requestedRelease: args.release, platform: 'linux-x64-glibc', resourcePolicy: RESOURCE_POLICY,
		createdAt: new Date().toISOString(),
		workerSource: runtime.stageWorker ? 'local-test-worker' : 'certified-project-release',
	};
	let phase = 'admission';
	let teardownVerified = true;
	try {
		const disk = await probeDisk(runDir, args.workload);
		summary.disk = disk;
		if (disk.availableBytes < disk.requiredBytes
			|| (disk.availableFileSlots !== null && disk.availableFileSlots < disk.requiredFileSlots)) {
			throw new Error('Insufficient local disk space or file slots for this declared workload.');
		}
		const image = runtime.readToolboxImage(runtime.toolbox);
		if (!/^sha256:[a-f0-9]{64}$/u.test(image)) throw new Error('The local YamPdf toolbox did not report an immutable image ID.');
		summary.toolboxImage = image;
		const toolboxPins = parseToolboxPins(await readFile(join(runtime.root, 'docker/toolbox/Dockerfile'), 'utf8'));
		const stageWorker = runtime.stageWorker ?? stageFileStressWorkerRelease;
		const worker = await stageWorker(runtime.root, args.release, join(runDir, 'worker'));
		summary.worker = { ...worker.identity, manifestDigest: worker.manifestDigest };
		await chmod(worker.path, 0o755);

		phase = 'setup';
		const setupStarted = performance.now();
		const corpus = await materializeFileStressCorpus(runDir, args.workload, args.corpusSha256);
		summary.corpus = corpus.manifest;
		const output = '/output/merged.pdf';
		const requestPath = join(runDir, 'request.json');
		await writeFile(requestPath, `${JSON.stringify({
			contractVersion: 0, operation: 'mergeFiles', filePaths: corpus.filePaths,
			outputPath: output, deadlineMs: RESOURCE_POLICY.workerDeadlineMs,
		})}\n`, { flag: 'wx' });
		summary.replayArtifacts = { request: await hashOutput(requestPath), expectations: await hashOutput(corpus.expectationPath) };
		await mkdir(outputDir);
		summary.setupMs = performance.now() - setupStarted;

		phase = 'worker';
		const helper = join(runtime.root, 'tools/scripts/benchmark/stress_pdf_oracle_helper.py');
		const workerName = `yampdf-file-worker-${runId}`;
		teardownVerified = false;
		const measured = runtime.container(workerName, [
			...fileStressContainerArgs(workerName, image, [
				`${helper}:/stress.py:ro`, `${corpus.input}:/input:ro`, `${outputDir}:/output:rw`,
				`${worker.path}:/worker:ro`, `${requestPath}:/request.json:ro`,
			], RESOURCE_POLICY.workerMemory),
			'python3', '/stress.py', 'merge', '/worker', '/request.json', output,
			String(RESOURCE_POLICY.workerDeadlineMs / 1000 + 5),
		], { timeout: RESOURCE_POLICY.workerDeadlineMs + 30_000 });
		teardownVerified = measured.cleanup.ok;
		summary.workerInvocation = measured;
		const timing = decodeContainerReceipt(measured, 'Native worker');
		if (typeof timing.workerMs !== 'number' || !Number.isFinite(timing.workerMs) || timing.workerMs < 0) {
			throw new Error('Native worker did not report a valid execution duration.');
		}
		summary.workerTiming = timing;
		summary.output = await hashOutput(join(outputDir, 'merged.pdf'));

		phase = 'oracle';
		const oracleName = `yampdf-file-oracle-${runId}`;
		teardownVerified = false;
		const checked = runtime.container(oracleName, [
			...fileStressContainerArgs(oracleName, image, [
				`${helper}:/stress.py:ro`, `${outputDir}:/output:ro`, `${corpus.expectationPath}:/expectations.jsonl:ro`,
			], RESOURCE_POLICY.oracleMemory),
			...fileStressOracleArguments(args.workload, output, '/expectations.jsonl'),
		], { timeout: RESOURCE_POLICY.oracleTimeoutMs });
		teardownVerified = checked.cleanup.ok;
		summary.oracleInvocation = checked;
		const oracle = decodeContainerReceipt(checked, 'Independent PDF oracle');
		if (oracle.pagesVerified !== args.workload.semantics.outputPageCount
			|| oracle.pypdf !== toolboxPins.pypdfVersion) {
			throw new Error('Independent PDF oracle returned incomplete verification or an unexpected pypdf version.');
		}
		summary.oracle = oracle;
		summary.status = runtime.stageWorker ? 'local-validated' : 'validated';
	} catch (error) {
		summary.status = phase === 'admission' ? 'not-run' : 'failed';
		summary.failure = { phase, reason: error instanceof Error ? error.message : String(error) };
		process.exitCode = 1;
	} finally {
		try {
			await finalizeStressProof(proofDirectory, summary, teardownVerified);
		} catch (error) {
			summary.status = 'failed';
			process.exitCode = 1;
			console.error(error instanceof Error ? error.message : String(error));
		}
		console.log(JSON.stringify({ runId, runDir, summaryPath, status: summary.status }, null, 2));
	}
}
