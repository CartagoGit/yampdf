import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { chmod, mkdir, open, readFile, rm, statfs, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { workloadIdentity } from '../../../libs/benchmark-contract/corpus.service.ts';
import { BENCHMARK_WORKLOADS, type BenchmarkWorkload } from '../../../libs/benchmark-contract/workload.registry.ts';
import { stageFileStressWorkerRelease } from '../benchmark-artifacts/provenance.service.ts';
import { parseToolboxPins, syntheticPdf } from './benchmark.service.ts';

const BUCKET_SIZE = 1_000;
const ORACLES = ['page-geometry', 'page-order', 'text', 'links', 'forms'];
const BOXES = [
	{ media: [0, 0, 240, 120], crop: [6, 8, 226, 110], rotation: 90 },
	{ media: [0, 0, 180, 160], crop: [8, 12, 168, 145], rotation: 180 },
	{ media: [0, 0, 320, 100], crop: [10, 4, 292, 92], rotation: 270 },
	{ media: [0, 0, 210, 135], crop: [12, 6, 194, 122], rotation: 0 },
] as const;
const FORM = { name: 'label', defaultValue: 'original', font: 'F1', appearance: '/F1 0 Tf 0 g' } as const;

export const fileMergeStressWorkloads = BENCHMARK_WORKLOADS.filter(({ operation, profile }) =>
	operation === 'mergeFiles' && profile.id === 'file-batch');

export function fileStressSourceCount(workload: BenchmarkWorkload): number {
	const sourceCount = workload.corpus.sourceCount;
	if (!Number.isSafeInteger(sourceCount) || sourceCount < 1
		|| workload.semantics.outputPageCount !== sourceCount) {
		throw new Error(`Native file stress source and output counts disagree: ${workload.id}`);
	}
	return sourceCount;
}

export function fileStressOracleArguments(workload: BenchmarkWorkload, outputPath: string, expectationPath: string): string[] {
	return ['python3', '/stress.py', 'verify', outputPath, expectationPath, String(fileStressSourceCount(workload))];
}

export function selectFileMergeStressWorkload(id: string): BenchmarkWorkload {
	const workload = fileMergeStressWorkloads.find((entry) => entry.id === id);
	if (!workload) throw new Error(`Unknown native file stress workload: ${id}`);
	fileStressSourceCount(workload);
	if (ORACLES.length !== workload.semantics.oracles.length
		|| !workload.semantics.oracles.every((oracle) => ORACLES.includes(oracle))) {
		throw new Error(`Unsupported verification for native file stress workload: ${id}`);
	}
	return workload;
}

export function fileStressPageExpectation(workload: BenchmarkWorkload, index: number) {
	if (!Number.isSafeInteger(index) || index < 0 || index >= workload.corpus.sourceCount) {
		throw new RangeError('File stress source index is out of range.');
	}
	const sourceIndex = workload.corpus.uniqueSources ? index : 0;
	const label = `${workload.corpus.seed}-${String(sourceIndex + 1).padStart(6, '0')}`;
	return {
		pageNumber: index + 1,
		marker: `YAMPDF-${label}`,
		...BOXES[sourceIndex % BOXES.length]!,
		field: {
			...FORM,
			name: `source-${index + 1}-${FORM.name}`,
			value: `VALUE-${label}`,
		},
	};
}

function pdfStream(content: string, attributes = ''): string {
	return `<< ${attributes}/Length ${Buffer.byteLength(content)} >>\nstream\n${content}endstream`;
}

export function fileStressPdfFixture(workload: BenchmarkWorkload, index: number): Uint8Array {
	const { marker, media, crop, rotation, field } = fileStressPageExpectation(workload, index);
	const resources = `<< /Font << /${field.font} 4 0 R >> >>`;
	return syntheticPdf([
		`<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [7 0 R] /DA (${field.appearance}) /DR ${resources} >> >>`,
		'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
		`<< /Type /Page /Parent 2 0 R /MediaBox [${media.join(' ')}] /CropBox [${crop.join(' ')}] /Rotate ${rotation} /Resources ${resources} /Contents 5 0 R /Annots [6 0 R 8 0 R] >>`,
		'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
		pdfStream(`BT /${field.font} 9 Tf 16 24 Td (${marker}) Tj ET\n`),
		'<< /Type /Annot /Subtype /Link /Rect [16 20 154 36] /Dest [3 0 R /Fit] >>',
		`<< /FT /Tx /T (${FORM.name}) /V (${field.value}) /DV (${field.defaultValue}) /Ff 0 /Kids [8 0 R] >>`,
		'<< /Type /Annot /Subtype /Widget /Rect [16 40 158 63] /Parent 7 0 R /P 3 0 R /F 4 /AP << /N 9 0 R >> >>',
		pdfStream(`q BT /${field.font} 9 Tf 3 6 Td (${field.value}) Tj ET Q\n`, `/Type /XObject /Subtype /Form /BBox [0 0 142 23] /Resources ${resources} `),
	]);
}

export async function materializeFileStressCorpus(
	directory: string, workload: BenchmarkWorkload, expectedCorpusSha256?: string,
) {
	const sourceCount = fileStressSourceCount(workload);
	const input = join(directory, 'input');
	const expectationPath = join(directory, 'expectations.jsonl');
	await mkdir(input);
	const ordered = createHash('sha256');
	const length = Buffer.alloc(4);
	const pathRoot = '/input';
	const filePaths: string[] = [];
	const distinct = workload.corpus.uniqueSources;
	const repeated = distinct ? undefined : fileStressPdfFixture(workload, 0);
	let physicalBytes = 0;
	let logicalBytes = 0;
	const expectations = await open(expectationPath, 'ax');
	try {
		for (let index = 0; index < sourceCount; index += 1) {
			const bytes = repeated ?? fileStressPdfFixture(workload, index);
			length.writeUInt32BE(bytes.byteLength);
			ordered.update(length);
			ordered.update(bytes);
			logicalBytes += bytes.byteLength;
			const physicalIndex = distinct ? index : 0;
			const bucket = String(Math.floor(physicalIndex / BUCKET_SIZE)).padStart(3, '0');
			const name = `${String(physicalIndex + 1).padStart(6, '0')}.pdf`;
			if (distinct || index === 0) {
				if (index % BUCKET_SIZE === 0) await mkdir(join(input, bucket));
				await writeFile(join(input, bucket, name), bytes, { flag: 'wx' });
				physicalBytes += bytes.byteLength;
			}
			filePaths.push(`${pathRoot}/${bucket}/${name}`);
			await expectations.appendFile(`${JSON.stringify(fileStressPageExpectation(workload, index))}\n`);
		}
	} finally {
		await expectations.close();
	}
	const corpusSha256 = ordered.digest('hex');
	if (expectedCorpusSha256 !== undefined && expectedCorpusSha256 !== corpusSha256) {
		throw new Error(`Ordered file stress corpus SHA-256 disagrees with the requested digest: ${corpusSha256}`);
	}
	const manifest = {
		fixtureVersion: 1,
		...workloadIdentity(workload),
		sourceCount: filePaths.length,
		physicalFileCount: distinct ? filePaths.length : 1,
		corpusSha256,
		digestFormat: 'ordered big-endian uint32 byte length followed by each PDF',
		logicalBytes,
		physicalBytes,
	};
	return { input, filePaths, expectationPath, manifest };
}

const SHA256_PATTERN = /^[a-f0-9]{64}$/u;
const RELEASE_PATTERN = /^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:alpha|beta)\.(?:0|[1-9]\d*))?$/u;
const HELP = [
	'Usage: bun tools/scripts/benchmark/run.script.ts --profile=stress --release=vX.Y.Z --workload=<id>',
	'       [--output=<new directory>] [--expected-corpus-sha256=<hex>]',
	'Provide the exact annotated project release tag. The runner resolves its origin/main revision and core ledger version.',
	'It downloads and verifies the published Linux x64 glibc worker, worker-assets.json, and SHA256SUMS.',
	'Uses the existing YamPdf Docker toolbox and emits native-only evidence.',
	'Workloads: ' + fileMergeStressWorkloads.map(({ id }) => id).join(', '),
].join('\n');

export function parseFileMergeStressArgs(argv: readonly string[]) {
	const values = new Map<string, string>();
	const keys = new Set(['profile', 'release', 'workload', 'output', 'expected-corpus-sha256']);
	for (const token of argv) {
		if (token === '--help') continue;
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
	return { release, workload, output: values.get('output'), corpusSha256 };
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

const RESOURCE_POLICY = {
	workerMemory: 1_073_741_824,
	oracleMemory: 2_147_483_648,
	cpuCount: 1,
	pidsLimit: 64,
	tmpBytes: 32 * 1024 * 1024,
	workerDeadlineMs: 600_000,
	oracleTimeoutMs: 600_000,
};

function containerArgs(name: string, image: string, mounts: readonly string[], memory: number) {
	return [
		'run', '--name', name, '--rm', '--init', '--network', 'none', '--read-only',
		'--cpus', String(RESOURCE_POLICY.cpuCount), '--pids-limit', String(RESOURCE_POLICY.pidsLimit),
		'--memory', String(memory), '--memory-swap', String(memory),
		'--tmpfs', `/tmp:rw,noexec,nosuid,size=${RESOURCE_POLICY.tmpBytes}`,
		'--user', `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`,
		...mounts.flatMap((mount) => ['-v', mount]), image,
	];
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
	const requiredFileSlots = physicalFiles + Math.ceil(physicalFiles / BUCKET_SIZE) + 32;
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
	const runId = randomUUID();
	const runDir = resolve(args.output ?? join(runtime.root, '.cache/yampdf/benchmarks', `stress-${runId}`));
	if (!args.output) await mkdir(dirname(runDir), { recursive: true });
	await mkdir(runDir);
	const outputDir = join(runDir, 'output');
	const summaryPath = join(runDir, 'summary.json');
	const summary: Record<string, unknown> = {
		schemaVersion: 1, kind: 'native-file-stress', runId, workload: args.workload,
		requestedRelease: args.release, platform: 'linux-x64-glibc', resourcePolicy: RESOURCE_POLICY,
		createdAt: new Date().toISOString(),
		workerSource: runtime.stageWorker ? 'local-test-worker' : 'certified-project-release',
	};
	let phase = 'admission';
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
		await mkdir(outputDir);
		summary.setupMs = performance.now() - setupStarted;

		phase = 'worker';
		const helper = join(runtime.root, 'tools/scripts/benchmark/stress_pdf_oracle_helper.py');
		const workerName = `yampdf-file-worker-${runId}`;
		const measured = runtime.container(workerName, [
			...containerArgs(workerName, image, [
				`${helper}:/stress.py:ro`, `${corpus.input}:/input:ro`, `${outputDir}:/output:rw`,
				`${worker.path}:/worker:ro`, `${requestPath}:/request.json:ro`,
			], RESOURCE_POLICY.workerMemory),
			'python3', '/stress.py', 'merge', '/worker', '/request.json', output,
			String(RESOURCE_POLICY.workerDeadlineMs / 1000 + 5),
		], { timeout: RESOURCE_POLICY.workerDeadlineMs + 30_000 });
		summary.workerInvocation = measured;
		const timing = decodeContainerReceipt(measured, 'Native worker');
		if (typeof timing.workerMs !== 'number' || !Number.isFinite(timing.workerMs) || timing.workerMs < 0) {
			throw new Error('Native worker did not report a valid execution duration.');
		}
		summary.workerTiming = timing;
		summary.output = await hashOutput(join(outputDir, 'merged.pdf'));

		phase = 'oracle';
		const oracleName = `yampdf-file-oracle-${runId}`;
		const checked = runtime.container(oracleName, [
			...containerArgs(oracleName, image, [
				`${helper}:/stress.py:ro`, `${outputDir}:/output:ro`, `${corpus.expectationPath}:/expectations.jsonl:ro`,
			], RESOURCE_POLICY.oracleMemory),
			...fileStressOracleArguments(args.workload, output, '/expectations.jsonl'),
		], { timeout: RESOURCE_POLICY.oracleTimeoutMs });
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
		// Only the runner-created input directory is disposable. Keep the output
		// and exact request, expectations, and provenance for independent replay.
		try {
			await rm(join(runDir, 'input'), { recursive: true, force: true });
		} catch (error) {
			summary.cleanup = { reason: error instanceof Error ? error.message : String(error) };
			summary.status = 'failed';
			process.exitCode = 1;
		}
		await writeFile(summaryPath, `${JSON.stringify(summary, null, 2)}\n`, { flag: 'wx' });
		console.log(JSON.stringify({ runId, runDir, summaryPath, status: summary.status }, null, 2));
	}
}
