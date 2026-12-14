import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { cpus, totalmem, arch, platform, release } from 'node:os';
import { chmod, copyFile, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import type { BenchmarkEvidence, BenchmarkSample } from '../../../libs/benchmark-contract/benchmark.model.ts';
import { evidenceDigest, workloadIdentity } from '../../../libs/benchmark-contract/corpus.service.ts';
import { classifyQpdfOutcome, cleanupWasVerified, parseToolboxImageInspection, parseToolboxPins, qpdfExecutionFailureReceipt, selectWorkload, sha256, smokeWorkload, verifyOutputEvidence, writeInputs } from './benchmark.service.ts';

const ROOT = resolve(import.meta.dir, '../../..');
const TOOLBOX = process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox';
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
interface CandidateReceipt { schemaVersion: number; component: string; commit: string; version: string; artifacts: Array<{ file: string; bytes?: number; sha256: string }> }
interface WorkerManifest { schemaVersion: number; releaseTag: string; revision: string; coreVersion: string; assets: Array<{ target: string; filename: string; bytes?: number; sha256: string }> }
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
	oracleStatus: 'validated' | 'invalid-output' | 'failed' | 'timed-out' | null;
	containerCleanup: { exitCode: number | null; stdout: string; stderr: string; ok: boolean };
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


function runNamedContainer(name: string, args: string[], options: { cwd?: string; timeout?: number; maxBuffer?: number } = {}) {
	let result: ReturnType<typeof run> | undefined;
	let cleanup: ReturnType<typeof run> | undefined;
	try {
		result = run('/usr/bin/docker', args, options);
	} finally {
		cleanup = run('/usr/bin/docker', ['rm', '--force', name], { timeout: 10_000 });
	}
	if (!result || !cleanup) throw new Error(`Docker container ${name} did not produce an invocation or cleanup result.`);
	const cleanupOk = cleanupWasVerified(cleanup.status, cleanup.stdout, cleanup.stderr);
	return {
		...result,
		cleanup: { exitCode: cleanup.status, stdout: cleanup.stdout, stderr: cleanup.stderr, ok: cleanupOk },
		timedOut: (result.error as (Error & { code?: string }) | undefined)?.code === 'ETIMEDOUT' || Boolean(result.error?.message.toLowerCase().includes('timed out')),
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
	const [wheel, receiptText, worker, workerManifestText, dockerfile] = await Promise.all([
		hashFile(wheelPath), readFile(receiptPath, 'utf8'), hashFile(workerPath), readFile(workerManifestPath, 'utf8'),
		readFile(join(ROOT, 'docker/toolbox/Dockerfile'), 'utf8'),
	]);
	const receipt = parseJson<CandidateReceipt>(receiptText, 'YamPdf wheel receipt');
	const manifest = parseJson<WorkerManifest>(workerManifestText, 'YamPdf worker manifest');
	if (!Array.isArray(receipt.artifacts) || !Array.isArray(manifest.assets)) throw new Error('Artifact receipt or worker manifest is missing its artifact list.');
	const wheelAssets = receipt.artifacts.filter((artifact) => typeof artifact.file === 'string' && artifact.file.endsWith('.whl'));
	if (wheelAssets.length !== 1 || wheelAssets[0]?.file !== basename(wheelPath) || basename(wheelAssets[0].file) !== wheelAssets[0].file) {
		throw new Error('Pass the single Python wheel listed by its exact candidate receipt.');
	}
	const wheelAsset = wheelAssets[0]!;
	const workerAssets = manifest.assets.filter((asset) => asset.target === 'linux-x64-glibc' && asset.filename === basename(workerPath));
	const workerAsset = workerAssets.length === 1 ? workerAssets[0] : undefined;
	const semanticVersion = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u;
	if (receipt.schemaVersion !== 1 || receipt.component !== 'python' || !/^[a-f0-9]{40}$/u.test(receipt.commit)
		|| typeof receipt.version !== 'string' || !semanticVersion.test(receipt.version) || receipt.commit !== manifest.revision
		|| manifest.schemaVersion !== 1 || typeof manifest.releaseTag !== 'string' || !/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(manifest.releaseTag)
		|| !/^[a-f0-9]{40}$/u.test(manifest.revision) || typeof manifest.coreVersion !== 'string' || !semanticVersion.test(manifest.coreVersion)
		|| !workerAsset) {
		throw new Error('The Python receipt and worker manifest do not provide a matching release identity.');
	}
	if (wheel.sha256 !== wheelAsset.sha256 || workerAsset.sha256 !== worker.sha256) {
		throw new Error('YamPdf wheel or Linux worker digest does not match its adjacent verified receipt.');
	}
	const pins = parseToolboxPins(dockerfile);
	const dockerfileSha256 = sha256(Buffer.from(dockerfile, 'utf8'));
	const dockerfileWorkingBlob = run('git', ['hash-object', '--', 'docker/toolbox/Dockerfile']);
	const dockerfileCommittedBlob = run('git', ['rev-parse', 'HEAD:docker/toolbox/Dockerfile']);
	const inspect = run('/usr/bin/docker', ['image', 'inspect', TOOLBOX], { maxBuffer: 8 * 1024 * 1024 });
	if (inspect.status !== 0) throw new Error(`Toolbox image is unavailable: ${inspect.stderr || inspect.stdout}`);
	const image = parseToolboxImageInspection(inspect.stdout);
	const probeId = randomUUID();
	const qpdfProbe = `yampdf-bench-probe-qpdf-${probeId}`;
	const pypdfProbe = `yampdf-bench-probe-pypdf-${probeId}`;
	const pythonProbe = `yampdf-bench-probe-python-${probeId}`;
	const qpdfVersionResult = runNamedContainer(qpdfProbe, ['run', '--name', qpdfProbe, '--rm', '--network', 'none', image.id, 'qpdf', '--version'], { timeout: 20_000 });
	const pypdfRuntime = runNamedContainer(pypdfProbe, ['run', '--name', pypdfProbe, '--rm', '--network', 'none', image.id, 'python3', '-c', 'import importlib.metadata; print(importlib.metadata.version("pypdf"))'], { timeout: 20_000 });
	const pythonRuntime = runNamedContainer(pythonProbe, ['run', '--name', pythonProbe, '--rm', '--network', 'none', image.id, 'python3', '--version'], { timeout: 20_000 });
	if (pypdfRuntime.status !== 0 || !pypdfRuntime.cleanup.ok || pypdfRuntime.stdout.trim() !== pins.pypdfVersion) {
		throw new Error('Installed pypdf does not match the canonical toolbox Dockerfile version pin.');
	}
	const qpdfVersion = qpdfVersionResult.stdout.trim().split('\n')[0];
	if (qpdfVersionResult.status !== 0 || !qpdfVersion || !qpdfVersionResult.cleanup.ok || pythonRuntime.status !== 0 || !pythonRuntime.cleanup.ok) {
		throw new Error(`Toolbox runtime versions could not be observed: ${qpdfVersionResult.stderr || pythonRuntime.stderr}`);
	}
	return {
		wheelPath, wheelFilename: wheelAsset.file, receiptPath, workerPath, workerManifestPath, receipt, manifest,
		wheel: { ...wheel, filename: wheelAsset.file, version: receipt.version, revision: receipt.commit },
		worker: { ...worker, version: manifest.coreVersion, revision: manifest.revision, target: workerAsset.target, releaseTag: manifest.releaseTag },
		toolbox: {
			image: TOOLBOX, imageId: image.id, imageIdentity: image,
			buildEvidence: {
				dockerfileSha256,
				dockerfileWorkingGitBlob: dockerfileWorkingBlob.status === 0 ? dockerfileWorkingBlob.stdout.trim() : null,
				dockerfileCommittedGitBlob: dockerfileCommittedBlob.status === 0 ? dockerfileCommittedBlob.stdout.trim() : null,
				dockerfileMatchesCommitted: dockerfileWorkingBlob.status === 0 && dockerfileCommittedBlob.status === 0
					&& dockerfileWorkingBlob.stdout.trim() === dockerfileCommittedBlob.stdout.trim(),
				baseImage: pins.baseImage,
				pypdf: { version: pins.pypdfVersion, wheelFilename: pins.pypdfWheelFilename, wheelUrl: pins.pypdfWheelUrl, wheelSha256: pins.pypdfWheelSha256 },
				observed: { pythonVersion: pythonRuntime.stdout.trim(), pypdfVersion: pypdfRuntime.stdout.trim(), qpdfVersion },
			},
			qpdfVersion,
		},
		pypdf: { version: pins.pypdfVersion, wheelSha256: pins.pypdfWheelSha256, runtimeVersionOutput: pypdfRuntime.stdout.trim() },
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

function cgroupPolicyDigest(toolboxId: string) {
	return evidenceDigest({ isolation: 'one fresh Docker container per invocation', toolboxId, ...RESOURCE_POLICY });
}

async function installWheel(wheel: string, wheelFilename: string, imageId: string, runDir: string, uid: number, gid: number, runId: string) {
	const installDir = join(runDir, 'python-install');
	await mkdir(join(installDir, 'product/yampdf/bindings/python/src'), { recursive: true });
	const name = `yampdf-bench-install-${runId}`;
	const result = runNamedContainer(name, [
		'run', '--name', name, '--rm', '--network', 'none', '--read-only', '--user', `${uid}:${gid}`,
		'--tmpfs', '/tmp:rw,noexec,nosuid,size=32m', '-e', 'HOME=/tmp', '-e', 'PIP_NO_CACHE_DIR=1', '-v', `${wheel}:/artifact/${wheelFilename}:ro`,
		'-v', `${installDir}:/install:rw`, imageId, 'python3', '-m', 'pip', 'install', '--disable-pip-version-check', '--no-index', '--no-deps', '--target', '/install/product/yampdf/bindings/python/src', `/artifact/${wheelFilename}`,
	], { timeout: 30_000 });
	if (result.status !== 0 || !result.cleanup.ok) throw new Error(`Offline wheel staging failed: ${result.stderr || result.stdout || result.cleanup.stderr}`);
	return installDir;
}

async function qpdfOracle(outputPath: string, runDir: string, uid: number, gid: number, runId: string, outputName: string, imageId: string, qpdfVersion: string, workload: typeof smokeWorkload) {
	const outputDir = dirname(outputPath);
	const mountPath = `/output/${basename(outputPath)}`;
	const checkName = `yampdf-bench-qcheck-${runId}-${outputName}`;
	const check = runNamedContainer(checkName, [
		'run', '--name', checkName, '--rm', '--network', 'none', '--read-only', '--memory=256m', '--memory-swap=256m', '--cpus=1', '--pids-limit=64', '--user', `${uid}:${gid}`,
		'-v', `${outputDir}:/output:ro`, imageId, 'qpdf', '--check', mountPath,
	], { timeout: 20_000 });
	const jsonName = `yampdf-bench-qjson-${runId}-${outputName}`;
	const json = runNamedContainer(jsonName, [
		'run', '--name', jsonName, '--rm', '--network', 'none', '--read-only', '--memory=256m', '--memory-swap=256m', '--cpus=1', '--pids-limit=64', '--user', `${uid}:${gid}`,
		'-v', `${outputDir}:/output:ro`, imageId, 'qpdf', '--json', '--json-stream-data=inline', mountPath,
	], { timeout: 20_000, maxBuffer: 8 * 1024 * 1024 });
	let evidence: Record<string, unknown>;
	let semanticsPassed: boolean | null = null;
	if (check.status === 0 && json.status === 0 && !check.timedOut && !json.timedOut) {
		try {
			evidence = verifyOutputEvidence(json.stdout, workload);
			semanticsPassed = evidence.passed === true;
		} catch (error) {
			evidence = { passed: false, reason: error instanceof Error ? error.message : String(error) };
			semanticsPassed = null;
		}
	} else {
		evidence = { passed: false, reason: 'qpdf could not produce a complete semantic receipt.' };
	}
	const status = classifyQpdfOutcome({
		checkExitCode: check.status, jsonExitCode: json.status,
		checkTimedOut: check.timedOut, jsonTimedOut: json.timedOut,
		cleanupOk: check.cleanup.ok && json.cleanup.ok, semanticsPassed,
	});
	const receipt = {
		oracle: 'qpdf', version: qpdfVersion, independentOf: ['YamPdf Python binding', 'pypdf'], status,
		check: { exitCode: check.status, signal: check.signal ?? null, stdout: check.stdout, stderr: check.stderr, cleanup: check.cleanup },
		json: { exitCode: json.status, signal: json.signal ?? null, stdout: json.stdout, stderr: json.stderr, cleanup: json.cleanup },
		evidence,
	};
	const qpdfReceiptPath = join(runDir, 'oracles', `${outputName}.qpdf.json`);
	let receiptWriteError: string | null = null;
	try {
		await mkdir(dirname(qpdfReceiptPath), { recursive: true });
		await writeFile(qpdfReceiptPath, `${JSON.stringify(receipt, null, 2)}\n`);
	}
	catch (error) { receiptWriteError = error instanceof Error ? error.message : String(error); }
	const receiptWithWrite = { ...receipt, receiptWriteError };
	return {
		...receiptWithWrite, receiptPath: receiptWriteError ? null : qpdfReceiptPath,
		receiptDigest: evidenceDigest(receiptWithWrite), passed: status === 'validated',
	};
}

async function invokeParticipant(participant: 'yampdf' | 'pypdf', pair: number, order: number, state: Awaited<ReturnType<typeof verifyInputs>>, runDir: string, installDir: string, uid: number, gid: number, runId: string, workload: typeof smokeWorkload): Promise<Invocation> {
	const sampleName = `${workload.id}-${participant}-${String(pair).padStart(2, '0')}`;
	const outputDir = join(runDir, 'outputs');
	const scratchDir = join(runDir, 'scratch', sampleName);
	let preparationError: string | null = null;
	try { await Promise.all([mkdir(outputDir, { recursive: true }), mkdir(join(scratchDir, 'tmp'), { recursive: true })]); }
	catch (error) { preparationError = error instanceof Error ? error.message : String(error); }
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
		'-e', 'YAMPDF_WORKER=/worker/yampdf-worker', state.toolbox.imageId, 'python3', '/participant.py', participant,
		'/input/manifest.json', `/output/${basename(outputPath)}`,
	];
	let execution: ReturnType<typeof runNamedContainer> | undefined;
	if (!preparationError) {
		try { execution = runNamedContainer(containerName, dockerArgs, { timeout: DEFAULT_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024 }); }
		catch (error) { preparationError = error instanceof Error ? error.message : String(error); }
	}
	const result = execution ?? {
		status: null, signal: null, stdout: '', stderr: preparationError ?? 'Participant container did not start.', wallMs: 0,
		cleanup: { exitCode: null, stdout: '', stderr: 'No container cleanup result was produced.', ok: false }, timedOut: false,
	} as ReturnType<typeof runNamedContainer>;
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
	let oracleStatus: Invocation['oracleStatus'] = null;
	let valid: boolean | null = null;
	if (result.status === 0 && outputBytes !== null) {
		try {
			const oracleResult = await qpdfOracle(outputPath, runDir, uid, gid, runId, sampleName, state.toolbox.imageId, state.toolbox.qpdfVersion, workload);
			oracle = oracleResult;
			oracleStatus = oracleResult.status;
			valid = oracleResult.passed;
		} catch (error) {
			oracleStatus = 'failed';
			valid = false;
			const failure = qpdfExecutionFailureReceipt({
				version: state.toolbox.qpdfVersion, workloadId: workload.id, pair, participant, outputPath,
				outputBytes, outputDigest: outputDigest!, error: error instanceof Error ? error.message : String(error),
			});
			const receiptPath = join(runDir, 'oracles', `${sampleName}.qpdf.json`);
			let receiptWriteError: string | null = null;
			try { await writeFile(receiptPath, `${JSON.stringify(failure, null, 2)}\n`); }
			catch (writeError) { receiptWriteError = writeError instanceof Error ? writeError.message : String(writeError); }
			oracle = { ...failure, receiptPath: receiptWriteError ? null : receiptPath, receiptWriteError };
		}
	}
	const invocation: Invocation = {
		participant, workloadId: workload.id, pair, order, wallMs: result.wallMs, exitCode: result.status, signal: result.signal ?? null,
		timedOut: result.timedOut, stdout: result.stdout, stderr: preparationError ? `${result.stderr}\n${preparationError}`.trim() : result.stderr,
		containerCleanup: result.cleanup, sampler, outputPath: outputBytes === null ? null : outputPath, outputBytes, outputDigest, oracle, oracleStatus, valid,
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
		toolboxDigest: toolboxId, resourcePolicyDigest: cgroupPolicyDigest(toolboxId),
	};
}

function evidenceFor(participant: 'yampdf' | 'pypdf', attempts: Invocation[], state: Awaited<ReturnType<typeof verifyInputs>>, identity: ReturnType<typeof workloadIdentity>, inputDigest: string, environmentRecord: ReturnType<typeof environment>, workload: typeof smokeWorkload): { evidence: BenchmarkEvidence; stats: Record<string, unknown> } {
	const good = attempts.filter((attempt) => attempt.exitCode === 0 && attempt.containerCleanup.ok && attempt.sampler !== null && attempt.valid === true && attempt.oracleStatus === 'validated' && attempt.outputBytes !== null && attempt.outputDigest !== null);
	const invalid = attempts.find((attempt) => attempt.oracleStatus === 'invalid-output');
	const timedOut = attempts.some((attempt) => attempt.timedOut || attempt.oracleStatus === 'timed-out');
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
		} : timedOut ? {
			status: 'timed-out', reason: 'At least one participant or qpdf child exceeded its bounded timeout.',
		} : failedAttempts > 0 ? {
			status: 'failed', reason: `${failedAttempts} of ${attempts.length} child invocations, cleanup steps, or oracle checks failed.`,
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
	const installDir = await installWheel(state.wheelPath, state.wheelFilename, state.toolbox.imageId, runDir, uid, gid, runId);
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
	const env = environment(state.toolbox.imageId);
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
			'PDF operation smoke only; HTML rendering and other SDK/library comparators are not implemented in this slice.',
			'Ten deterministic single-page PDFs exercise page geometry, source order, and unique text markers; links, forms, raster fidelity, and large-scale workloads remain uncovered.',
			'YamPdf package version, source revision, and worker release identity are read from the validated wheel receipt and worker manifest; this locally supplied candidate receipt is recorded as unreleased.',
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
