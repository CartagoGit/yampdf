import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { cpus, totalmem, arch, platform, release } from 'node:os';
import { chmod, copyFile, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import type { BenchmarkEvidence, BenchmarkSample } from '../../../libs/benchmark-contract/benchmark.model.ts';
import { evidenceDigest, workloadIdentity } from '../../../libs/benchmark-contract/corpus.service.ts';
import { selectWorkload, sha256, smokeWorkload, verifyOutputEvidence, writeInputs } from './benchmark.service.ts';

const ROOT = resolve(import.meta.dir, '../../..');
const TOOLBOX = process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox';
const TOOLBOX_ID = 'sha256:a200d4c55b701983f0c46377e0241297e00326f2ff77a00de3ffba9922b20b2f';
const PYPDF_VERSION = '7.3.1';
const PYPDF_WHEEL_SHA256 = '2068a8b29c28e498eb1c1fe531c53ef8f9be323252cb42fb9b3d1d3190ea91c3';
const DEFAULT_TIMEOUT_MS = 90_000;
const SAMPLE_COUNT = 3;
const RESOURCE_POLICY = {
	network: 'none', readOnlyRootFilesystem: true, memoryBytes: 256 * 1024 * 1024,
	memorySwapBytes: 256 * 1024 * 1024, cpuCount: 1, pidsLimit: 64,
	tmpfsBytes: 32 * 1024 * 1024, nofile: 256, concurrency: 1,
};

interface Args {
	profile: string;
	workload: string;
	wheel: string;
	wheelReceipt: string;
	worker: string;
	workerManifest: string;
	output?: string;
}
interface CandidateReceipt { schemaVersion: number; component: string; commit: string; version: string; artifacts: Array<{ file: string; sha256: string }> }
interface WorkerManifest { releaseTag: string; revision: string; coreVersion: string; assets: Array<{ target: string; filename: string; sha256: string }> }
interface Invocation {
	participant: 'yampdf' | 'pypdf';
	workloadId: string;
	pair: number;
	order: number;
	wallMs: number;
	exitCode: number | null;
	signal: string | null;
	timedOut: boolean;
	stdout: string;
	stderr: string;
	sampler: Record<string, unknown> | null;
	outputPath: string | null;
	outputBytes: number | null;
	outputDigest: string | null;
	oracle: Record<string, unknown> | null;
	valid: boolean | null;
}

function parseArgs(argv: string[]): Args {
	const values = new Map<string, string>();
	for (const token of argv) {
		if (!token.startsWith('--') || !token.includes('=')) throw new Error(`Invalid argument: ${token}`);
		const [key, ...rest] = token.slice(2).split('=');
		if (!key) throw new Error(`Invalid argument: ${token}`);
		values.set(key, rest.join('='));
	}
	const result: Args = {
		profile: values.get('profile') ?? '',
		workload: values.get('workload') ?? 'merge-10-ordered-file',
		wheel: values.get('wheel') ?? process.env.YAMPDF_BENCHMARK_WHEEL ?? '',
		wheelReceipt: values.get('wheel-receipt') ?? process.env.YAMPDF_BENCHMARK_WHEEL_RECEIPT ?? '',
		worker: values.get('worker') ?? process.env.YAMPDF_BENCHMARK_WORKER ?? '',
		workerManifest: values.get('worker-manifest') ?? process.env.YAMPDF_BENCHMARK_WORKER_MANIFEST ?? '',
		output: values.get('output') ?? process.env.YAMPDF_BENCHMARK_OUTPUT,
	};
	if (result.profile !== 'smoke') throw new Error('Only --profile=smoke is implemented in this slice.');
	for (const key of ['wheel', 'wheelReceipt', 'worker', 'workerManifest'] as const) {
		if (!result[key]) throw new Error(`Missing --${key.replace(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`)} input (or its YAMPDF_BENCHMARK_* environment variable).`);
	}
	return result;
}

function run(command: string, args: string[], options: { cwd?: string; timeout?: number; maxBuffer?: number } = {}) {
	const started = Bun.nanoseconds();
	const result = spawnSync(command, args, {
		cwd: options.cwd ?? ROOT, encoding: 'utf8', timeout: options.timeout ?? DEFAULT_TIMEOUT_MS,
		maxBuffer: options.maxBuffer ?? 8 * 1024 * 1024,
	});
	return {
		...result,
		wallMs: Number(Bun.nanoseconds() - started) / 1_000_000,
		stdout: typeof result.stdout === 'string' ? result.stdout : '',
		stderr: typeof result.stderr === 'string' ? result.stderr : '',
	};
}

function parseJson<T>(value: string, label: string): T {
	try { return JSON.parse(value) as T; } catch { throw new Error(`${label} is not valid JSON`); }
}

async function hashFile(path: string): Promise<{ bytes: number; sha256: string }> {
	const bytes = await readFile(path);
	return { bytes: bytes.byteLength, sha256: sha256(bytes) };
}

async function verifyInputs(args: Args) {
	const [wheelPath, receiptPath, workerPath, workerManifestPath] = await Promise.all([
		realpath(args.wheel), realpath(args.wheelReceipt), realpath(args.worker), realpath(args.workerManifest),
	]);
	const [wheel, receiptText, worker, workerManifestText] = await Promise.all([
		hashFile(wheelPath), readFile(receiptPath, 'utf8'), hashFile(workerPath), readFile(workerManifestPath, 'utf8'),
	]);
	const receipt = parseJson<CandidateReceipt>(receiptText, 'YamPdf wheel receipt');
	const manifest = parseJson<WorkerManifest>(workerManifestText, 'YamPdf worker manifest');
	const wheelAsset = receipt.artifacts.find((artifact) => artifact.file === basename(wheelPath));
	const workerAsset = manifest.assets.find((asset) => asset.target === 'linux-x64-glibc' && asset.filename === basename(workerPath));
	if (receipt.schemaVersion !== 1 || receipt.component !== 'python' || !wheelAsset || receipt.commit !== manifest.revision) {
		throw new Error('YamPdf wheel receipt and worker manifest do not identify the same Python release revision.');
	}
	if (wheel.sha256 !== wheelAsset.sha256 || workerAsset?.sha256 !== worker.sha256) {
		throw new Error('YamPdf wheel or Linux worker digest does not match its adjacent verified receipt.');
	}
	if (manifest.releaseTag !== 'v0.22.0' || receipt.version !== '0.11.2' || manifest.coreVersion !== '0.10.2') {
		throw new Error('Smoke profile expects the exact locally rehearsed v0.22.0 Python package and worker identity.');
	}
	if (workerAsset.target !== 'linux-x64-glibc') throw new Error('The worker target does not match the Linux toolbox smoke environment.');
	const dockerInspect = run('/usr/bin/docker', ['image', 'inspect', TOOLBOX, '--format', '{{.Id}}']);
	if (dockerInspect.status !== 0 || dockerInspect.stdout.trim() !== TOOLBOX_ID) throw new Error(`Toolbox image identity mismatch: ${dockerInspect.stderr || dockerInspect.stdout}`);
	const dockerVersion = run('/usr/bin/docker', ['run', '--rm', '--network', 'none', TOOLBOX, 'qpdf', '--version']);
	const pypdfRuntime = run('/usr/bin/docker', ['run', '--rm', '--network', 'none', TOOLBOX, 'python3', '-c', 'import importlib.metadata; print(importlib.metadata.version("pypdf"))']);
	const dockerfile = await readFile(join(ROOT, 'docker/toolbox/Dockerfile'), 'utf8');
	const pinnedVersion = dockerfile.match(/^ARG PYPDF_VERSION=(.+)$/mu)?.[1];
	const pinnedDigest = dockerfile.match(/^ARG PYPDF_WHEEL_SHA256=([a-f0-9]{64})$/mu)?.[1];
	if (pypdfRuntime.status !== 0 || pypdfRuntime.stdout.trim() !== PYPDF_VERSION || pinnedVersion !== PYPDF_VERSION || pinnedDigest !== PYPDF_WHEEL_SHA256) {
		throw new Error('Installed pypdf does not match the source-pinned official wheel version and SHA-256.');
	}
	const qpdfVersion = dockerVersion.stdout.trim().split('\n')[0];
	if (dockerVersion.status !== 0 || !qpdfVersion) throw new Error(`qpdf version could not be observed: ${dockerVersion.stderr}`);
	return {
		wheelPath, receiptPath, workerPath, workerManifestPath, receipt, manifest,
		wheel: { ...wheel, version: receipt.version, revision: receipt.commit },
		worker: { ...worker, version: manifest.coreVersion, revision: manifest.revision, target: workerAsset.target, releaseTag: manifest.releaseTag },
		toolbox: { image: TOOLBOX, imageId: TOOLBOX_ID, qpdfVersion },
		pypdf: { version: PYPDF_VERSION, wheelSha256: PYPDF_WHEEL_SHA256, runtimeVersionOutput: pypdfRuntime.stdout.trim() },
	};
}

function seededOrder(): Array<{ pair: number; participants: Array<'yampdf' | 'pypdf'> }> {
	let state = 0x5eed2026;
	const next = () => { state = (state * 1664525 + 1013904223) >>> 0; return state; };
	return Array.from({ length: SAMPLE_COUNT }, (_, pair) => ({
		pair: pair + 1,
		participants: next() & 1 ? ['yampdf', 'pypdf'] : ['pypdf', 'yampdf'],
	}));
}

function cgroupPolicyDigest() {
	return evidenceDigest({ isolation: 'one fresh Docker container per invocation', ...RESOURCE_POLICY });
}

async function installWheel(wheel: string, runDir: string, uid: number, gid: number, runId: string) {
	const installDir = join(runDir, 'python-install');
	await mkdir(join(installDir, 'product/yampdf/bindings/python/src'), { recursive: true });
	const name = `yampdf-bench-install-${runId}`;
	try {
		const result = run('/usr/bin/docker', [
			'run', '--name', name, '--rm', '--network', 'none', '--read-only', '--user', `${uid}:${gid}`,
			'--tmpfs', '/tmp:rw,noexec,nosuid,size=32m', '-e', 'HOME=/tmp', '-e', 'PIP_NO_CACHE_DIR=1', '-v', `${wheel}:/artifact/yampdf-0.11.2-py3-none-any.whl:ro`,
			'-v', `${installDir}:/install:rw`, TOOLBOX, 'python3', '-m', 'pip', 'install', '--disable-pip-version-check', '--no-index', '--no-deps', '--target', '/install/product/yampdf/bindings/python/src', '/artifact/yampdf-0.11.2-py3-none-any.whl',
		], { timeout: 30_000 });
		if (result.status !== 0) throw new Error(`Offline wheel staging failed: ${result.stderr || result.stdout}`);
		return installDir;
	} finally {
		run('/usr/bin/docker', ['rm', '-f', name], { timeout: 10_000 });
	}
}

async function qpdfOracle(outputPath: string, runDir: string, uid: number, gid: number, runId: string, outputName: string, qpdfVersion: string, workload: typeof smokeWorkload) {
	const outputDir = dirname(outputPath);
	const mountPath = `/output/${basename(outputPath)}`;
	const checkName = `yampdf-bench-qcheck-${runId}`;
	const check = run('/usr/bin/docker', [
		'run', '--name', checkName, '--rm', '--network', 'none', '--read-only', '--memory=256m', '--memory-swap=256m', '--cpus=1', '--pids-limit=64', '--user', `${uid}:${gid}`,
		'-v', `${outputDir}:/output:ro`, TOOLBOX, 'qpdf', '--check', mountPath,
	], { timeout: 20_000 });
	const jsonName = `yampdf-bench-qjson-${runId}`;
	const json = run('/usr/bin/docker', [
		'run', '--name', jsonName, '--rm', '--network', 'none', '--read-only', '--memory=256m', '--memory-swap=256m', '--cpus=1', '--pids-limit=64', '--user', `${uid}:${gid}`,
		'-v', `${outputDir}:/output:ro`, TOOLBOX, 'qpdf', '--json', '--json-stream-data=inline', mountPath,
	], { timeout: 20_000, maxBuffer: 8 * 1024 * 1024 });
	const evidence = check.status === 0 && json.status === 0 ? verifyOutputEvidence(json.stdout, workload) : { passed: false, reason: 'qpdf --check or --json invocation failed.' };
	const receipt = {
		oracle: 'qpdf', version: qpdfVersion, independentOf: ['YamPdf Python binding', 'pypdf'],
		check: { exitCode: check.status, signal: check.signal ?? null, stdout: check.stdout, stderr: check.stderr },
		json: { exitCode: json.status, signal: json.signal ?? null, stdout: json.stdout, stderr: json.stderr },
		evidence,
	};
	const qpdfReceiptPath = join(runDir, 'oracles', `${outputName}.qpdf.json`);
	await mkdir(dirname(qpdfReceiptPath), { recursive: true });
	await writeFile(qpdfReceiptPath, `${JSON.stringify(receipt, null, 2)}\n`);
	return { ...receipt, receiptPath: qpdfReceiptPath, receiptDigest: evidenceDigest(receipt), passed: evidence.passed };
}

async function invokeParticipant(participant: 'yampdf' | 'pypdf', pair: number, order: number, state: Awaited<ReturnType<typeof verifyInputs>>, runDir: string, installDir: string, uid: number, gid: number, runId: string, workload: typeof smokeWorkload): Promise<Invocation> {
	const sampleName = `${workload.id}-${participant}-${String(pair).padStart(2, '0')}`;
	const outputDir = join(runDir, 'outputs');
	const scratchDir = join(runDir, 'scratch', sampleName);
	await Promise.all([mkdir(outputDir, { recursive: true }), mkdir(join(scratchDir, 'tmp'), { recursive: true })]);
	const outputPath = join(outputDir, `${sampleName}.pdf`);
	const containerName = `yampdf-bench-${runId}-${sampleName}`;
	const scriptPath = join(ROOT, 'tools/scripts/benchmark/participant_helper.py');
	const dockerArgs = [
		'run', '--name', containerName, '--rm', '--network', 'none', '--read-only',
		'--memory=256m', '--memory-swap=256m', '--cpus=1', '--pids-limit=64', '--ulimit', 'nofile=256:256',
		'--user', `${uid}:${gid}`, '--tmpfs', '/tmp:rw,noexec,nosuid,size=32m',
		'-v', `${join(runDir, 'inputs')}:/input:ro`, '-v', `${outputDir}:/output:rw`, '-v', `${scratchDir}:/scratch:rw`,
		'-v', `${installDir}:/install:ro`, '-v', `${state.workerPath}:/worker/yampdf-worker:ro`, '-v', `${scriptPath}:/participant.py:ro`,
		'-e', 'PYTHONPATH=/install/product/yampdf/bindings/python/src', '-e', 'PYTHONDONTWRITEBYTECODE=1', '-e', 'PYTHONUNBUFFERED=1', '-e', 'TMPDIR=/scratch/tmp',
		'-e', 'YAMPDF_WORKER=/worker/yampdf-worker', TOOLBOX, 'python3', '/participant.py', participant,
		'/input/manifest.json', `/output/${basename(outputPath)}`,
	];
	const result = run('/usr/bin/docker', dockerArgs, { timeout: DEFAULT_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024 });
	if (result.error || result.status === null) run('/usr/bin/docker', ['rm', '-f', containerName], { timeout: 10_000 });
	let sampler: Record<string, unknown> | null = null;
	try {
		const parsed = parseJson<Record<string, unknown>>(result.stdout.trim(), `${participant} sampler receipt`);
		const expectedVersion = participant === 'yampdf' ? state.receipt.version : state.pypdf.version;
		if (parsed.participant !== participant || parsed.version !== expectedVersion) throw new Error('Sampler participant or version does not match the verified package identity.');
		sampler = parsed;
	} catch { /* The raw stderr/stdout and non-zero status are retained in the attempt receipt. */ }
	let outputBytes: number | null = null;
	let outputDigest: string | null = null;
	try {
		const output = await hashFile(outputPath);
		outputBytes = output.bytes;
		outputDigest = output.sha256;
	} catch { /* A missing output is an attributable failed attempt. */ }
	let oracle: Record<string, unknown> | null = null;
	let valid: boolean | null = null;
	if (result.status === 0 && outputBytes !== null) {
		const oracleResult = await qpdfOracle(outputPath, runDir, uid, gid, runId, sampleName, state.toolbox.qpdfVersion, workload);
		oracle = oracleResult;
		valid = oracleResult.passed;
	}
	const invocation: Invocation = {
		participant, workloadId: workload.id, pair, order, wallMs: result.wallMs, exitCode: result.status, signal: result.signal ?? null,
		timedOut: Boolean(result.error?.message.toLowerCase().includes('timed out')), stdout: result.stdout, stderr: result.stderr,
		sampler, outputPath: outputBytes === null ? null : outputPath, outputBytes, outputDigest, oracle, valid,
	};
	await writeFile(join(runDir, 'attempts', `${String(order).padStart(2, '0')}-${sampleName}.json`), `${JSON.stringify(invocation, null, 2)}\n`);
	return invocation;
}

function median(values: number[]) {
	const ordered = [...values].sort((a, b) => a - b);
	return ordered[Math.floor(ordered.length / 2)];
}

function environment(toolboxId: string) {
	const model = readFileSync('/proc/cpuinfo', 'utf8').match(/^model name\s+: (.+)$/mu)?.[1]?.trim() ?? 'unreported';
	const total = readFileSync('/proc/meminfo', 'utf8').match(/^MemTotal:\s+(\d+) kB$/mu)?.[1];
	return {
		platform: `${platform()} ${release()}`, architecture: arch(), cpu: model,
		logicalCpus: cpus().length, memoryBytes: total ? Number(total) * 1024 : totalmem(),
		toolboxDigest: toolboxId, resourcePolicyDigest: cgroupPolicyDigest(),
	};
}

function evidenceFor(participant: 'yampdf' | 'pypdf', attempts: Invocation[], state: Awaited<ReturnType<typeof verifyInputs>>, identity: ReturnType<typeof workloadIdentity>, inputDigest: string, environmentRecord: ReturnType<typeof environment>, workload: typeof smokeWorkload): { evidence: BenchmarkEvidence; stats: Record<string, unknown> } {
	const good = attempts.filter((attempt) => attempt.exitCode === 0 && attempt.sampler !== null && attempt.valid === true && attempt.outputBytes !== null && attempt.outputDigest !== null);
	const invalid = attempts.find((attempt) => attempt.exitCode === 0 && attempt.valid === false);
	const failedAttempts = attempts.length - good.length;
	const version = participant === 'yampdf' ? state.receipt.version : state.pypdf.version;
	const packageDigest = participant === 'yampdf' ? state.wheel.sha256 : state.pypdf.wheelSha256;
	const evidence: BenchmarkEvidence = {
		schemaVersion: 1,
		identity: { ...identity, inputDigest, profile: workload.profile, environment: environmentRecord },
		participant: {
			language: 'python', library: participant === 'yampdf' ? 'yampdf' : 'pypdf', version,
			packageDigest: `sha256:${packageDigest}`,
			runtime: good.map(({ sampler }) => sampler?.runtime).find((value) => typeof value === 'string') as string ?? 'Python runtime unavailable',
			engine: null, source: participant === 'yampdf' ? 'unreleased-candidate' : 'public-release',
		},
		result: invalid ? {
			status: 'invalid-output', reason: `qpdf rejected or mismatched output in pair ${invalid.pair}.`,
			oracleReceiptDigest: String((invalid.oracle as { receiptDigest?: unknown } | null)?.receiptDigest ?? 'unavailable'),
		} : failedAttempts > 0 ? {
			status: 'failed', reason: `${failedAttempts} of ${attempts.length} child invocations or oracle checks failed.`,
		} : {
			status: 'measured', failedAttempts: 0,
			observations: good.map((attempt) => ({
				sample: {
					wallMs: attempt.wallMs,
					cpuMs: typeof attempt.sampler?.processTreeCpuMs === 'number' ? attempt.sampler.processTreeCpuMs : null,
					peakProcessTreeBytes: typeof attempt.sampler?.peakProcessTreeBytes === 'number' ? attempt.sampler.peakProcessTreeBytes : null,
					scratchBytes: null,
					outputBytes: attempt.outputBytes!, outputDigest: `sha256:${attempt.outputDigest}`,
				} satisfies BenchmarkSample,
				oracleReceiptDigest: String((attempt.oracle as { receiptDigest?: unknown } | null)?.receiptDigest ?? 'unavailable'),
			})),
		},
	};
	const wallValues = good.map(({ wallMs }) => wallMs);
	return {
		evidence,
		stats: {
			measuredSamples: good.length, failedAttempts, medianWallMs: wallValues.length ? median(wallValues) : null,
			minWallMs: wallValues.length ? Math.min(...wallValues) : null, maxWallMs: wallValues.length ? Math.max(...wallValues) : null,
			spread: 'sample min/max only; three smoke pairs are not a confidence interval', candidateSpeedup: null,
		},
	};
}

async function main() {
	const args = parseArgs(Bun.argv.slice(2));
	const workload = selectWorkload(args.workload);
	const state = await verifyInputs(args);
	const runId = randomUUID();
	const runDir = resolve(args.output ?? join(ROOT, '.cache/yampdf/benchmarks', `smoke-${runId}`));
	await mkdir(runDir, { recursive: true });
	await Promise.all(['inputs', 'outputs', 'scratch', 'attempts', 'oracles'].map((name) => mkdir(join(runDir, name), { recursive: true })));
	const workerStage = join(runDir, 'worker/yampdf-worker');
	await mkdir(dirname(workerStage), { recursive: true });
	await copyFile(state.workerPath, workerStage);
	await chmod(workerStage, 0o755);
	state.workerPath = workerStage;
	const { manifest, digest: inputDigest } = await writeInputs(join(runDir, 'inputs'), workload);
	await writeFile(join(runDir, 'inputs/manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
	const uid = process.getuid?.() ?? 1000;
	const gid = process.getgid?.() ?? 1000;
	const installDir = await installWheel(state.wheelPath, runDir, uid, gid, runId);
	const order = seededOrder();
	const attemptRecords: Invocation[] = [];
	let sequence = 0;
	for (const pair of order) {
		for (const participant of pair.participants) {
			sequence += 1;
			attemptRecords.push(await invokeParticipant(participant, pair.pair, sequence, state, runDir, installDir, uid, gid, runId, workload));
		}
	}
	const workloadIdentityRecord = workloadIdentity(workload);
	const env = environment(TOOLBOX_ID);
	const yampdf = evidenceFor('yampdf', attemptRecords.filter(({ participant }) => participant === 'yampdf'), state, workloadIdentityRecord, inputDigest, env, workload);
	const pypdf = evidenceFor('pypdf', attemptRecords.filter(({ participant }) => participant === 'pypdf'), state, workloadIdentityRecord, inputDigest, env, workload);
	const receipt = {
		schemaVersion: 1,
		runId,
		createdAt: new Date().toISOString(),
		workload: { id: workload.id, version: workload.version, operation: workload.operation, profile: workload.profile, corpus: workload.corpus, semantics: workload.semantics },
		identity: { ...workloadIdentityRecord, inputDigest, environment: env },
		participants: {
			yampdf: { evidence: yampdf.evidence, stats: yampdf.stats, package: state.wheel, worker: state.worker },
			pypdf: { evidence: pypdf.evidence, stats: pypdf.stats, package: state.pypdf },
		},
		pairing: { seed: '0x5eed2026', order, sampleCount: SAMPLE_COUNT, warmups: 0, coldBoundary: 'fresh Python process and fresh constrained container per invocation' },
		attempts: attemptRecords,
		toolbox: state.toolbox,
		resourcePolicy: RESOURCE_POLICY,
		oracles: { qpdfVersion: state.toolbox.qpdfVersion, independent: true, expectedPageCount: workload.semantics.outputPageCount, checked: attemptRecords.length },
		limitations: [
			'PDF file-backed merge only; the render pair and other SDK/library comparators are not implemented in this slice.',
			'Ten deterministic single-page PDFs exercise page geometry, source order, and unique text markers; links, forms, raster fidelity, and large-scale workloads remain uncovered.',
			'YamPdf uses the exact locally staged v0.22.0 rehearsal wheel and its matching public project worker; the Python package source is recorded as an unreleased candidate because its PyPI publication is pending.',
			'Host filesystem cache state is not controlled; cold means a fresh child process and container, not cold storage caches.',
			'Whole-process CPU and memory are read from the fresh container cgroup when available; missing cgroup values remain null. Scratch high-water is unavailable and remains null.',
		],
	};
	const summaryPath = join(runDir, 'summary.json');
	await writeFile(summaryPath, `${JSON.stringify(receipt, null, 2)}\n`);
	const statuses = [yampdf.evidence.result.status, pypdf.evidence.result.status];
	console.log(JSON.stringify({ runId, runDir, summaryPath, status: statuses.every((status) => status === 'measured') ? 'measured' : 'failed-or-invalid', sampleCountPerParticipant: SAMPLE_COUNT, qpdfVersion: state.toolbox.qpdfVersion }, null, 2));
	if (!statuses.every((status) => status === 'measured')) process.exitCode = 1;
}

if (import.meta.main) {
	main().catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	});
}
