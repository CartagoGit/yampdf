import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { cpus, totalmem, arch, platform, release } from 'node:os';
import { chmod, copyFile, mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import type { BenchmarkEvidence, BenchmarkSample } from '../../../libs/benchmark-contract/benchmark.model.ts';
import type { BenchmarkWorkload } from '../../../libs/benchmark-contract/workload.registry.ts';
import { evidenceDigest, workloadIdentity } from '../../../libs/benchmark-contract/corpus.service.ts';
import { verifyPinnedPreviewTestBrowser } from '../../../libs/native/native.helper.ts';
import { classifyQpdfOutcome, classifyRasterOutcome, cleanupWasVerified, createRenderSemanticOracleReceipt, parseToolboxImageInspection, parseToolboxPins, qpdfExecutionFailureReceipt, rasterOracleIdentityMatches, renderOracleHasExpectedPageCount, renderSmokeWorkload, selectWorkload, sha256, smokeWorkload, verifyOutputEvidence, verifyRenderOutputEvidence, writeInputs } from './benchmark.service.ts';

const ROOT = resolve(import.meta.dir, '../../..');
const TOOLBOX = process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox';
const DEFAULT_TIMEOUT_MS = 90_000;
const SAMPLE_COUNT = 3;
const PDF_OPERATION_RESOURCE_POLICY = {
	network: 'none', readOnlyRootFilesystem: true, memoryBytes: 256 * 1024 * 1024,
	memorySwapBytes: 256 * 1024 * 1024, cpuCount: 1, pidsLimit: 64,
	tmpfsBytes: 32 * 1024 * 1024, nofile: 256, concurrency: 1,
};
const RENDER_RESOURCE_POLICY = {
	...PDF_OPERATION_RESOURCE_POLICY,
	memoryBytes: 768 * 1024 * 1024, memorySwapBytes: 768 * 1024 * 1024,
	pidsLimit: 256, tmpfsBytes: 128 * 1024 * 1024,
};
const RESOURCE_POLICY = PDF_OPERATION_RESOURCE_POLICY;
type Participant = 'yampdf' | 'pypdf' | 'weasyprint';
type RenderParticipant = 'yampdf' | 'weasyprint';
type RenderRasterReceipt = Record<string, unknown> & { status: 'validated' | 'invalid-output' | 'failed' | 'timed-out'; receiptPath?: string; receiptDigest?: string };
interface RenderInvocation extends Invocation { participant: RenderParticipant; pairOracle: RenderRasterReceipt | null; }

function resourcePolicy(workload: BenchmarkWorkload) {
	return workload.operation === 'render' ? RENDER_RESOURCE_POLICY : PDF_OPERATION_RESOURCE_POLICY;
}

interface Args {
	profile: string;
	workload: string;
	wheel: string;
	wheelReceipt: string;
	worker: string;
	workerManifest: string;
	engine?: string;
	weasyprintWheelhouse?: string;
	output?: string;
}
interface CandidateReceipt { schemaVersion: number; component: string; commit: string; version: string; artifacts: Array<{ file: string; bytes?: number; sha256: string }> }
interface WorkerManifest { schemaVersion: number; releaseTag: string; revision: string; coreVersion: string; assets: Array<{ target: string; filename: string; bytes?: number; sha256: string }> }
interface EngineManifest { version: string; targets: Record<string, { url: string; sha256: string; archiveRoot: string; executable: string }> }
interface WeasyWheel { name: string; version: string; filename: string; url: string; sha256: string; license: string }
interface WeasyWheelLock { schemaVersion: number; comparator: string; version: string; target: string; source: string; wheels: WeasyWheel[] }
interface Invocation {
	participant: Participant;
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
	pairOracle: Record<string, unknown> | null;
	pairOracleStatus: 'validated' | 'invalid-output' | 'failed' | 'timed-out' | null;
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
		engine: values.get('engine') ?? process.env.YAMPDF_BENCHMARK_ENGINE,
		weasyprintWheelhouse: values.get('weasyprint-wheelhouse') ?? process.env.YAMPDF_BENCHMARK_WEASYPRINT_WHEELHOUSE,
		output: values.get('output') ?? process.env.YAMPDF_BENCHMARK_OUTPUT,
	};
	if (result.profile !== 'smoke') throw new Error('Only --profile=smoke is implemented in this slice.');
	if (result.workload === 'render-invoice' && (!result.engine || !result.weasyprintWheelhouse)) throw new Error('render-invoice requires --engine and --weasyprint-wheelhouse.');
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

async function verifyInputs(args: Args, workload: BenchmarkWorkload) {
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
	let render: { enginePath: string; engineVersion: string; engineSha256: string; archiveSha256: string; wheelLock: WeasyWheelLock; wheelPaths: string[] } | null = null;
	if (workload.operation === 'render') {
		if (!args.engine || !args.weasyprintWheelhouse) throw new Error('render-invoice requires the admitted Chrome executable and offline WeasyPrint wheelhouse.');
		const enginePath = await realpath(args.engine);
		const engineHash = await hashFile(enginePath);
		const [engineManifestText, wheelLockText] = await Promise.all([
			readFile(join(ROOT, 'product/yampdf/core/toolchain/chrome-headless-shell.json'), 'utf8'),
			readFile(join(ROOT, 'tools/scripts/benchmark/weasyprint-wheels.registry.json'), 'utf8'),
		]);
		const officialEngine = parseJson<EngineManifest>(engineManifestText, 'Chrome official toolchain manifest');
		const target = officialEngine.targets['linux-x64-glibc'];
		const engineProof = verifyPinnedPreviewTestBrowser(enginePath);
		if (!target || engineProof.version !== officialEngine.version || engineProof.sha256 !== target.sha256 || basename(enginePath) !== target.executable || dirname(enginePath).split('/').at(-1) !== target.archiveRoot) throw new Error('Chrome executable is not the currently verified managed pin used by Preview.');
		const wheelLock = parseJson<WeasyWheelLock>(wheelLockText, 'WeasyPrint wheel registry');
		const comparatorWheel = wheelLock.wheels?.find(({ name }) => name.toLowerCase() === 'weasyprint');
		if (wheelLock.schemaVersion !== 1 || wheelLock.comparator !== 'weasyprint' || !/^\d+(?:\.\d+){1,2}$/u.test(wheelLock.version) || wheelLock.target !== 'cpython-3.11-linux-x86_64-glibc' || !Array.isArray(wheelLock.wheels) || wheelLock.wheels.length === 0 || !comparatorWheel || comparatorWheel.version !== wheelLock.version || new Set(wheelLock.wheels.map(({filename}) => filename)).size !== wheelLock.wheels.length || wheelLock.wheels.some((entry) => !/^[a-f0-9]{64}$/u.test(entry.sha256) || new URL(entry.url).origin !== 'https://files.pythonhosted.org' || basename(new URL(entry.url).pathname) !== entry.filename)) throw new Error('WeasyPrint wheel lock is invalid or incomplete.');
		const wheelhouse = await realpath(args.weasyprintWheelhouse);
		const wheelPaths = await Promise.all(wheelLock.wheels.map(async (entry) => {
			const path = await realpath(join(wheelhouse, entry.filename));
			if (basename(path) !== entry.filename || (await hashFile(path)).sha256 !== entry.sha256) throw new Error(`Offline comparator wheel failed its locked SHA-256: ${entry.filename}`);
			return path;
		}));
		render = { enginePath, engineVersion: engineProof.version, engineSha256: engineHash.sha256, archiveSha256: engineProof.sha256, wheelLock, wheelPaths };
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
	const popplerProbe = `yampdf-bench-probe-poppler-${probeId}`;
	const qpdfVersionResult = runNamedContainer(qpdfProbe, ['run', '--name', qpdfProbe, '--rm', '--network', 'none', image.id, 'qpdf', '--version'], { timeout: 20_000 });
	const pypdfRuntime = runNamedContainer(pypdfProbe, ['run', '--name', pypdfProbe, '--rm', '--network', 'none', image.id, 'python3', '-c', 'import importlib.metadata; print(importlib.metadata.version("pypdf"))'], { timeout: 20_000 });
	const pythonRuntime = runNamedContainer(pythonProbe, ['run', '--name', pythonProbe, '--rm', '--network', 'none', image.id, 'python3', '--version'], { timeout: 20_000 });
	const popplerRuntime = runNamedContainer(popplerProbe, ['run', '--name', popplerProbe, '--rm', '--network', 'none', image.id, 'pdftoppm', '-v'], { timeout: 20_000 });
	if (pypdfRuntime.status !== 0 || !pypdfRuntime.cleanup.ok || pypdfRuntime.stdout.trim() !== pins.pypdfVersion) {
		throw new Error('Installed pypdf does not match the canonical toolbox Dockerfile version pin.');
	}
	const qpdfVersion = qpdfVersionResult.stdout.trim().split('\n')[0];
	if (qpdfVersionResult.status !== 0 || !qpdfVersion || !qpdfVersionResult.cleanup.ok || pythonRuntime.status !== 0 || !pythonRuntime.cleanup.ok || popplerRuntime.status !== 0 || !popplerRuntime.cleanup.ok) {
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
				observed: { pythonVersion: pythonRuntime.stdout.trim(), pypdfVersion: pypdfRuntime.stdout.trim(), qpdfVersion, popplerVersion: popplerRuntime.stderr.trim().split('\n')[0] ?? 'unreported' },
			},
			qpdfVersion,
		},
		pypdf: { version: pins.pypdfVersion, wheelSha256: pins.pypdfWheelSha256, runtimeVersionOutput: pypdfRuntime.stdout.trim() },
		render,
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

function cgroupPolicyDigest(toolboxId: string, workload: BenchmarkWorkload = smokeWorkload) {
	return evidenceDigest({ isolation: 'one fresh Docker container per invocation', toolboxId, ...resourcePolicy(workload) });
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

async function installWeasyComparator(render: NonNullable<Awaited<ReturnType<typeof verifyInputs>>['render']>, imageId: string, installDir: string, uid: number, gid: number, runId: string) {
	const target = join(installDir, 'weasyprint');
	await mkdir(join(target, 'tmp'), { recursive: true });
	const wheelhouse = dirname(render.wheelPaths[0]!);
	const name = `yampdf-bench-weasy-install-${runId}`;
	const args = ['run', '--name', name, '--rm', '--network', 'none', '--read-only', '--user', `${uid}:${gid}`,
		'--tmpfs', '/tmp:rw,noexec,nosuid,size=32m', '-e', 'HOME=/tmp', '-e', 'TMPDIR=/install/tmp', '-e', 'PIP_NO_CACHE_DIR=1',
		'-v', `${wheelhouse}:/wheels:ro`, '-v', `${target}:/install:rw`, imageId, 'python3', '-m', 'pip', 'install',
		'--disable-pip-version-check', '--no-index', '--no-deps', '--no-cache-dir', '--no-compile', '--target', '/install',
		...render.wheelLock.wheels.map(({ filename }) => `/wheels/${filename}`)];
	const installed = runNamedContainer(name, args, { timeout: 45_000 });
	if (installed.status !== 0 || !installed.cleanup.ok) throw new Error(`Offline WeasyPrint wheel staging failed: ${installed.stderr || installed.stdout || installed.cleanup.stderr}`);
	const probeName = `yampdf-bench-weasy-probe-${runId}`;
	const probe = runNamedContainer(probeName, ['run', '--name', probeName, '--rm', '--network', 'none', '--read-only', '-e', 'PYTHONPATH=/install', '-v', `${target}:/install:ro`, imageId, 'python3', '-c', 'import importlib.metadata; import weasyprint; print(importlib.metadata.version("weasyprint")); print(weasyprint.__file__)'], { timeout: 20_000 });
	if (probe.status !== 0 || !probe.cleanup.ok || probe.stdout.split('\n')[0]?.trim() !== render.wheelLock.version) throw new Error(`Installed offline WeasyPrint runtime does not match the wheel lock: ${probe.stderr || probe.stdout}`);
	return { target, versionOutput: probe.stdout.trim(), install: { exitCode: installed.status, stdout: installed.stdout, stderr: installed.stderr, cleanup: installed.cleanup } };
}

function renderOrder() {
	let state = 0x72656e64;
	const next = () => { state = (state * 1664525 + 1013904223) >>> 0; return state; };
	return Array.from({ length: SAMPLE_COUNT }, (_, index) => ({ pair: index + 1, participants: next() & 1 ? ['yampdf', 'weasyprint'] as const : ['weasyprint', 'yampdf'] as const }));
}

async function invokeRenderParticipant(participant: RenderParticipant, pair: number, order: number, workload: BenchmarkWorkload, manifestPath: string, state: Awaited<ReturnType<typeof verifyInputs>>, install: Awaited<ReturnType<typeof installWheel>>, comparatorInstall: Awaited<ReturnType<typeof installWeasyComparator>>, runDir: string, uid: number, gid: number, runId: string): Promise<RenderInvocation> {
	const sampleName = `${workload.id}-${participant}-${String(pair).padStart(2, '0')}`;
	const outputDir = join(runDir, 'outputs');
	const scratchDir = join(runDir, 'scratch', sampleName);
	await mkdir(join(scratchDir, 'tmp'), { recursive: true });
	const outputPath = join(outputDir, `${sampleName}.pdf`);
	const container = `yampdf-bench-${runId}-${sampleName}`;
	const installPath = participant === 'yampdf' ? install : comparatorInstall.target;
	const pythonPath = participant === 'yampdf' ? '/install/product/yampdf/bindings/python/src' : '/install';
	const helper = join(ROOT, 'tools/scripts/benchmark/participant_helper.py');
	const engine = state.render!;
	const policy = RENDER_RESOURCE_POLICY;
	const runResult = runNamedContainer(container, ['run', '--name', container, '--rm', '--network', policy.network, '--read-only',
		`--memory=${Math.floor(policy.memoryBytes / 1024 / 1024)}m`, `--memory-swap=${Math.floor(policy.memorySwapBytes / 1024 / 1024)}m`, `--cpus=${policy.cpuCount}`, `--pids-limit=${policy.pidsLimit}`, '--ulimit', `nofile=${policy.nofile}:${policy.nofile}`,
		'--user', `${uid}:${gid}`, '--tmpfs', `/tmp:rw,noexec,nosuid,size=${Math.floor(policy.tmpfsBytes / 1024 / 1024)}m`,
		'-v', `${dirname(manifestPath)}:/input:ro`, '-v', `${outputDir}:/output:rw`, '-v', `${scratchDir}:/scratch:rw`, '-v', `${installPath}:/install:ro`,
		'-v', `${state.workerPath}:/worker/yampdf-worker:ro`, '-v', `${dirname(engine.enginePath)}:/engine:ro`, '-v', `${helper}:/participant.py:ro`,
		'-e', `PYTHONPATH=${pythonPath}`, '-e', 'PYTHONDONTWRITEBYTECODE=1', '-e', 'PYTHONUNBUFFERED=1', '-e', 'TMPDIR=/scratch/tmp',
		'-e', 'YAMPDF_WORKER=/worker/yampdf-worker', '-e', 'YAMPDF_CHROME=/engine/chrome-headless-shell', state.toolbox.imageId, 'python3', '/participant.py', participant,
		'/input/manifest.json', `/output/${basename(outputPath)}`], { timeout: DEFAULT_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024 });
	let sampler: Record<string, unknown> | null = null;
	try {
		const parsed = parseJson<Record<string, unknown>>(runResult.stdout.trim(), `${participant} render sampler receipt`);
		const expectedVersion = participant === 'yampdf' ? state.receipt.version : engine.wheelLock.version;
		if (parsed.participant !== participant || parsed.version !== expectedVersion) throw new Error('Render participant identity differs from its verified artifact receipt.');
		sampler = parsed;
	} catch { /* raw child streams below retain failed sampler output */ }
	let output: { bytes: number; sha256: string } | null = null;
	try { output = await hashFile(outputPath); } catch { /* missing output remains an accountable failed attempt */ }
	let oracle: Record<string, unknown> | null = null;
	let oracleStatus: Invocation['oracleStatus'] = null;
	if (runResult.status === 0 && output) {
		const pdf = `/output/${basename(outputPath)}`;
		const oracleName = `yampdf-bench-render-oracle-${runId}-${sampleName}`;
		const oracleResult = runNamedContainer(oracleName, ['run', '--name', oracleName, '--rm', '--network', 'none', '--read-only', '--memory=256m', '--memory-swap=256m', '--cpus=1', '--pids-limit=64',
			'-v', `${outputDir}:/output:ro`, state.toolbox.imageId, 'sh', '-c', `qpdf --check '${pdf}' >&2 && qpdf --json --json-stream-data=inline '${pdf}' && printf '\n__YAMPDF_BENCH_TEXT__\n' && pdftotext -enc UTF-8 -layout '${pdf}' -`], { timeout: 30_000, maxBuffer: 8 * 1024 * 1024 });
		const marker = '\n__YAMPDF_BENCH_TEXT__\n';
		const at = oracleResult.stdout.indexOf(marker);
		let qpdfJson = '';
		let extractedText = '';
		let semantic: ReturnType<typeof verifyRenderOutputEvidence> | null = null;
		let errorMessage: string | undefined;
		if (oracleResult.status === 0 && oracleResult.cleanup.ok && at >= 0) {
			try {
				qpdfJson = oracleResult.stdout.slice(0, at);
				extractedText = oracleResult.stdout.slice(at + marker.length);
				const renderInput = JSON.parse(await readFile(manifestPath, 'utf8')).renderInput;
				semantic = verifyRenderOutputEvidence(qpdfJson, extractedText, renderInput, workload);
			} catch (error) { errorMessage = error instanceof Error ? error.message : String(error); }
		} else errorMessage = oracleResult.stderr || 'qpdf/text oracle did not return both payloads';
		oracleStatus = oracleResult.timedOut ? 'timed-out'
			: oracleResult.status !== 0 ? 'invalid-output'
			: !oracleResult.cleanup.ok || errorMessage ? 'failed'
			: semantic?.passed ? 'validated' : 'invalid-output';
		const rawReceipt = createRenderSemanticOracleReceipt({
			participant, pair, status: oracleStatus, output: { path: outputPath, bytes: output.bytes, sha256: output.sha256 },
			qpdfVersion: state.toolbox.qpdfVersion, exitCode: oracleResult.status, cleanupOk: oracleResult.cleanup.ok,
			evidence: semantic, rawEvidence: { qpdfJson, extractedText, stdout: oracleResult.stdout, stderr: oracleResult.stderr },
			...(errorMessage && { error: errorMessage }),
		});
		const oraclePath = join(runDir, 'oracles', `${sampleName}.semantic.json`);
		let receiptWriteError: string | null = null;
		try { await writeFile(oraclePath, `${JSON.stringify(rawReceipt.receipt, null, 2)}\n`); }
		catch (error) { receiptWriteError = error instanceof Error ? error.message : String(error); oracleStatus = 'failed'; }
		oracle = { ...rawReceipt.receipt, receiptPath: receiptWriteError ? null : oraclePath, receiptDigest: receiptWriteError ? null : rawReceipt.receiptDigest, receiptWriteError };

	}
	const invocation = { participant, workloadId: workload.id, pair, order, wallMs: runResult.wallMs, exitCode: runResult.status, signal: runResult.signal ?? null,
		timedOut: runResult.timedOut, stdout: runResult.stdout, stderr: runResult.stderr, containerCleanup: runResult.cleanup,
		sampler, outputPath: output ? outputPath : null, outputBytes: output?.bytes ?? null, outputDigest: output?.sha256 ?? null,
		oracle, oracleStatus, pairOracle: null, pairOracleStatus: null, valid: oracleStatus === 'validated' && runResult.cleanup.ok };
	await writeFile(join(runDir, 'attempts', `${String(order).padStart(2, '0')}-${sampleName}.json`), `${JSON.stringify(invocation, null, 2)}\n`);
	return invocation;
}

async function rasterPairOracle(yampdf: RenderInvocation & { outputPath: string }, weasyprint: RenderInvocation & { outputPath: string }, pair: number, state: Awaited<ReturnType<typeof verifyInputs>>, install: Awaited<ReturnType<typeof installWeasyComparator>>, runDir: string, runId: string, expectedPageCount: number, qpdfPageCounts: { yampdf: number; comparator: number }) {
	const outputDir = join(runDir, 'outputs');
	const name = `yampdf-bench-raster-${runId}-${String(pair).padStart(2, '0')}`;
	const helper = join(ROOT, 'tools/scripts/benchmark/raster_oracle_helper.py');
	const tolerance = renderSmokeWorkload.semantics.rasterTolerance!;
	const pillow = state.render!.wheelLock.wheels.find(({ name }) => name.toLowerCase() === 'pillow');
	if (!pillow) throw new Error('Locked comparator closure lacks Pillow for the raster oracle.');
	const args = ['run', '--name', name, '--rm', '--network', 'none', '--read-only', '--memory=768m', '--memory-swap=768m', '--cpus=1', '--pids-limit=256', '--tmpfs', '/tmp:rw,noexec,nosuid,size=128m',
		'-v', `${outputDir}:/output:rw`, '-v', `${install.target}:/install:ro`, '-v', `${helper}:/raster_oracle.py:ro`, '-e', 'PYTHONPATH=/install', state.toolbox.imageId,
		'python3', '/raster_oracle.py', '--yampdf-pdf', `/output/${basename(yampdf.outputPath)}`, '--comparator-pdf', `/output/${basename(weasyprint.outputPath)}`, '--output-dir', '/output', '--pair', String(pair), '--expected-page-count', String(expectedPageCount), '--yampdf-qpdf-page-count', String(qpdfPageCounts.yampdf), '--comparator-qpdf-page-count', String(qpdfPageCounts.comparator), '--pillow-version', pillow.version, '--pillow-sha256', pillow.sha256, '--poppler-version', state.toolbox.buildEvidence.observed.popplerVersion, '--toolbox-id', state.toolbox.imageId, '--dpi', String(tolerance.dpi), '--max-mean-luma-difference', String(tolerance.maxMeanLumaDifference), '--max-pixels-over-16-ratio', String(tolerance.maxPixelsOver16Ratio)];
	const result = runNamedContainer(name, args, { timeout: 30_000, maxBuffer: 2 * 1024 * 1024 });
	let parsed: Record<string, unknown> = { status: result.timedOut ? 'timed-out' : 'failed', error: result.stderr || result.stdout };
	try { parsed = parseJson<Record<string, unknown>>(result.stdout.trim(), 'Raster oracle receipt'); } catch { /* raw output retained */ }
	const identityValidated = rasterOracleIdentityMatches({ expectedToolboxId: state.toolbox.imageId, expectedPillowVersion: pillow.version, expectedPillowWheelSha256: pillow.sha256,
		expectedPopplerVersion: state.toolbox.buildEvidence.observed.popplerVersion, observed: parsed });
	const status: RenderRasterReceipt['status'] = result.status === 0 && result.cleanup.ok && parsed.status === 'validated' && identityValidated ? 'validated' : parsed.status === 'invalid-output' ? 'invalid-output' : result.timedOut ? 'timed-out' : 'failed';
	const receipt = { oracle: 'Poppler raster + Pillow', status, version: state.toolbox.buildEvidence.observed.popplerVersion ?? 'not observed', toolboxId: state.toolbox.imageId, pillow: { expectedVersion: pillow.version, expectedWheelSha256: pillow.sha256, observedVersion: (parsed.pillow as { observedVersion?: unknown } | undefined)?.observedVersion ?? null }, identityValidated, exitCode: result.status, stdout: result.stdout, stderr: result.stderr, cleanup: result.cleanup, result: parsed };
	const path = join(runDir, 'oracles', `render-pair-${pair}.raster.json`);
	await writeFile(path, `${JSON.stringify(receipt, null, 2)}\n`);
	return { ...receipt, receiptPath: path, receiptDigest: evidenceDigest(receipt), status };
}

function hasRenderOutput(attempt: RenderInvocation): attempt is RenderInvocation & { outputPath: string; outputBytes: number; outputDigest: string } {
	return attempt.outputPath !== null && attempt.outputBytes !== null && attempt.outputDigest !== null;
}

function qpdfRenderPageCount(attempt: RenderInvocation): number | null {
	const semantic = attempt.oracle?.semantic;
	if (!semantic || typeof semantic !== 'object' || Array.isArray(semantic)) return null;
	const count = (semantic as Record<string, unknown>).pageCount;
	return typeof count === 'number' && Number.isSafeInteger(count) ? count : null;
}

async function runRenderWorkload(workload: BenchmarkWorkload, state: Awaited<ReturnType<typeof verifyInputs>>, runDir: string, runId: string) {
	const uid = process.getuid?.() ?? 1000;
	const gid = process.getgid?.() ?? 1000;
	const workerStage = join(runDir, 'worker/yampdf-worker');
	await mkdir(dirname(workerStage), { recursive: true });
	await copyFile(state.workerPath, workerStage); await chmod(workerStage, 0o755); state.workerPath = workerStage;
	const { manifest, digest: inputDigest } = await writeInputs(join(runDir, 'inputs'), workload);
	const manifestPath = join(runDir, 'inputs/manifest.json'); await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
	const install = await installWheel(state.wheelPath, state.wheelFilename, state.toolbox.imageId, runDir, uid, gid, runId);
	const comparatorInstall = await installWeasyComparator(state.render!, state.toolbox.imageId, install, uid, gid, runId);
	const attempts: RenderInvocation[] = [];
	let order = 0;
	const pairs = renderOrder();
	for (const pair of pairs) {
		const pairAttempts: RenderInvocation[] = [];
		for (const participant of pair.participants) {
			order += 1;
			pairAttempts.push(await invokeRenderParticipant(participant, pair.pair, order, workload, manifestPath, state, install, comparatorInstall, runDir, uid, gid, runId));
		}
		const yampdf = pairAttempts.find((entry) => entry.participant === 'yampdf');
		const weasy = pairAttempts.find((entry) => entry.participant === 'weasyprint');
		let pairOracle: RenderRasterReceipt = { status: 'failed', error: 'One or both participant outputs were unavailable.' };
		if (yampdf && weasy && hasRenderOutput(yampdf) && hasRenderOutput(weasy)) {
			const expectedPages = workload.semantics.outputPageCount;
			const yamPageCountPassed = yampdf.oracle !== null && renderOracleHasExpectedPageCount(yampdf.oracle, expectedPages ?? -1);
			const weasyPageCountPassed = weasy.oracle !== null && renderOracleHasExpectedPageCount(weasy.oracle, expectedPages ?? -1);
			const yamQpdfPageCount = qpdfRenderPageCount(yampdf);
			const weasyQpdfPageCount = qpdfRenderPageCount(weasy);
			if (!yamPageCountPassed || !weasyPageCountPassed) {
				const yamEvidence = yampdf.oracle?.evidence as { passed?: unknown } | null | undefined;
				const weasyEvidence = weasy.oracle?.evidence as { passed?: unknown } | null | undefined;
				const knownInvalid = yamEvidence?.passed === false || weasyEvidence?.passed === false
					|| (expectedPages !== undefined && yamQpdfPageCount !== null && yamQpdfPageCount !== expectedPages)
					|| (expectedPages !== undefined && weasyQpdfPageCount !== null && weasyQpdfPageCount !== expectedPages);
				const receipt: Record<string, unknown> & { status: RenderRasterReceipt['status'] } = { oracle: 'render-pair handoff', status: knownInvalid ? 'invalid-output' : 'failed', expectedPageCount: expectedPages ?? null,
					participants: { yampdf: { pageCount: yamQpdfPageCount, oracleReceiptDigest: typeof yampdf.oracle?.receiptDigest === 'string' ? yampdf.oracle.receiptDigest : null, oracleReceipt: yampdf.oracle },
						weasyprint: { pageCount: weasyQpdfPageCount, oracleReceiptDigest: typeof weasy.oracle?.receiptDigest === 'string' ? weasy.oracle.receiptDigest : null, oracleReceipt: weasy.oracle } },
					error: 'Both independent qpdf/text oracles must confirm the declared page count before rasterization.' };
				const receiptPath = join(runDir, 'oracles', `render-pair-${pair.pair}.handoff.json`);
				await writeFile(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`);
				pairOracle = { ...receipt, receiptPath, receiptDigest: evidenceDigest(receipt) };
			} else if (yampdf.oracleStatus === 'validated' && weasy.oracleStatus === 'validated') {
				pairOracle = await rasterPairOracle(yampdf, weasy, pair.pair, state, comparatorInstall, runDir, runId, expectedPages!, { yampdf: yamQpdfPageCount!, comparator: weasyQpdfPageCount! });
			}
		}
		for (const attempt of pairAttempts) {
			attempt.pairOracle = pairOracle; attempt.pairOracleStatus = pairOracle.status;
			attempt.valid = attempt.valid === true && pairOracle.status === 'validated';
			await writeFile(join(runDir, 'attempts', `${String(attempt.order).padStart(2, '0')}-${workload.id}-${attempt.participant}-${String(pair.pair).padStart(2, '0')}.json`), `${JSON.stringify(attempt, null, 2)}\n`);
			attempts.push(attempt);
		}
	}
	const identity = workloadIdentity(workload);
	const env = environment(state.toolbox.imageId, workload);
	const packageDigest = evidenceDigest(state.render!.wheelLock.wheels.map(({ filename, sha256 }) => ({ filename, sha256 })));
	const evidence = (participant: 'yampdf' | 'weasyprint') => {
		const selected = attempts.filter((attempt) => attempt.participant === participant);
		const good = selected.filter((attempt): attempt is RenderInvocation & { outputBytes: number; outputDigest: string; outputPath: string } => hasRenderOutput(attempt) && attempt.exitCode === 0 && attempt.containerCleanup.ok && attempt.valid === true && attempt.oracleStatus === 'validated' && attempt.pairOracleStatus === 'validated');
		const invalid = selected.find((attempt) => attempt.oracleStatus === 'invalid-output' || attempt.pairOracleStatus === 'invalid-output');
		const failed = selected.length - good.length;
		const version = participant === 'yampdf' ? state.receipt.version : state.render!.wheelLock.version;
		const digest = participant === 'yampdf' ? state.wheel.sha256 : packageDigest;
		const participantRecord = { language: 'python', library: participant === 'yampdf' ? 'yampdf' : 'weasyprint', version, packageDigest: `sha256:${digest}`,
			runtime: String(good[0]?.sampler?.runtime ?? 'Python runtime unavailable'), engine: participant === 'yampdf' ? `${state.render!.engineVersion} sha256:${state.render!.engineSha256}` : null,
			source: participant === 'yampdf' ? 'unreleased-candidate' as const : 'public-release' as const };
		const invalidReceiptDigest = invalid?.pairOracle?.receiptDigest ?? invalid?.oracle?.receiptDigest;
		const result: BenchmarkEvidence['result'] = invalid && typeof invalidReceiptDigest === 'string' ? { status: 'invalid-output', reason: `Geometry, text, or raster oracle failed for pair ${invalid.pair}.`, oracleReceiptDigest: invalidReceiptDigest }
			: selected.some((attempt) => attempt.timedOut || attempt.pairOracleStatus === 'timed-out') ? { status: 'timed-out', reason: 'A participant or bounded oracle child timed out.' }
			: failed > 0 ? { status: 'failed', reason: `${failed} of ${selected.length} render invocations did not pass all independent oracles and cleanup.` }
			: { status: 'measured', failedAttempts: 0, observations: good.map((attempt) => ({ sample: { wallMs: attempt.wallMs,
				cpuMs: typeof attempt.sampler?.processTreeCpuMs === 'number' ? attempt.sampler.processTreeCpuMs : null,
				peakProcessTreeBytes: typeof attempt.sampler?.peakProcessTreeBytes === 'number' ? attempt.sampler.peakProcessTreeBytes : null,
				scratchBytes: null, outputBytes: attempt.outputBytes, outputDigest: `sha256:${attempt.outputDigest}` }, oracleReceiptDigest: String(attempt.pairOracle?.receiptDigest) })) };
		return { evidence: { schemaVersion: 1 as const, identity: { ...identity, inputDigest, profile: workload.profile, environment: env }, participant: participantRecord, result }, stats: { measuredSamples: good.length, failedAttempts: failed, medianWallMs: good.length ? median(good.map((entry) => entry.wallMs)) : null } };
	};
	const yampdf = evidence('yampdf'); const weasyprint = evidence('weasyprint');
	const summary = { schemaVersion: 1, runId, createdAt: new Date().toISOString(), workload: { id: workload.id, version: workload.version, operation: workload.operation, profile: workload.profile, corpus: workload.corpus, semantics: workload.semantics }, identity: { ...identity, inputDigest, environment: env },
		participants: { yampdf: { ...yampdf, package: state.wheel, worker: state.worker }, weasyprint: { ...weasyprint, comparator: state.render!.wheelLock, installation: comparatorInstall, packageDigest: `sha256:${packageDigest}` } },
		pairing: { seed: '0x72656e64', order: pairs, sampleCount: SAMPLE_COUNT, warmups: 0, boundary: 'fresh constrained offline container per participant' }, attempts, toolbox: state.toolbox, resourcePolicy: RENDER_RESOURCE_POLICY,
		engine: { version: state.render!.engineVersion, archiveSha256: state.render!.archiveSha256, executableSha256: state.render!.engineSha256 }, limitations: ['One deterministic invoice workload and three cold pairs; this does not represent whole-tree SDK performance.', 'Raster tolerance is the declared 96dpi invoice threshold; links, forms, complex CSS and multipage pagination remain uncovered.', 'Comparator package source is official PyPI; the comparison is offline after verified wheel staging.'] };
	await writeFile(join(runDir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
	const statuses = [yampdf.evidence.result.status, weasyprint.evidence.result.status];
	console.log(JSON.stringify({ runId, runDir, summaryPath: join(runDir, 'summary.json'), status: statuses.every((status) => status === 'measured') ? 'measured' : 'failed-or-invalid', sampleCountPerParticipant: SAMPLE_COUNT, comparator: `WeasyPrint ${state.render!.wheelLock.version}`, engine: state.render!.engineVersion }, null, 2));
	if (!statuses.every((status) => status === 'measured')) process.exitCode = 1;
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
		containerCleanup: result.cleanup, sampler, outputPath: outputBytes === null ? null : outputPath, outputBytes, outputDigest, oracle, oracleStatus, pairOracle: null, pairOracleStatus: null, valid,
	};
	await writeFile(join(runDir, 'attempts', `${String(order).padStart(2, '0')}-${sampleName}.json`), `${JSON.stringify(invocation, null, 2)}\n`);
	return invocation;
}

function median(values: number[]) {
	const ordered = [...values].sort((a, b) => a - b);
	return ordered[Math.floor(ordered.length / 2)];
}

function environment(toolboxId: string, workload: BenchmarkWorkload = smokeWorkload) {
	const model = readFileSync('/proc/cpuinfo', 'utf8').match(/^model name\s+: (.+)$/mu)?.[1]?.trim() ?? 'unreported';
	const total = readFileSync('/proc/meminfo', 'utf8').match(/^MemTotal:\s+(\d+) kB$/mu)?.[1];
	return {
		platform: `${platform()} ${release()}`, architecture: arch(), cpu: model,
		logicalCpus: cpus().length, memoryBytes: total ? Number(total) * 1024 : totalmem(),
		toolboxDigest: toolboxId, resourcePolicyDigest: cgroupPolicyDigest(toolboxId, workload),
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
	const state = await verifyInputs(args, workload);
	const runId = randomUUID();
	const runDir = resolve(args.output ?? join(ROOT, '.cache/yampdf/benchmarks', `smoke-${runId}`));
	await mkdir(runDir, { recursive: true });
	await Promise.all(['inputs', 'outputs', 'scratch', 'attempts', 'oracles'].map((name) => mkdir(join(runDir, name), { recursive: true })));
	if (workload.operation === 'render') { await runRenderWorkload(workload, state, runDir, runId); return; }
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
