import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { cpus, totalmem, arch, platform, release } from 'node:os';
import { chmod, copyFile, mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve } from 'node:path';
import type { BenchmarkEvidence, BenchmarkSample } from '../../../libs/benchmark-contract/benchmark.model.ts';
import { orderedMemoryMerge, type BenchmarkWorkload } from '../../../libs/benchmark-contract/workload.registry.ts';
import { evidenceDigest, workloadIdentity } from '../../../libs/benchmark-contract/corpus.service.ts';
import { resolveRenderInputs } from '../benchmark-artifacts/render-plan.service.ts';
import { stagePhpComparator, stagePublicPhpInputs, verifyCurrentPublicNpmReceipt } from '../benchmark-artifacts/provenance.service.ts';
import { rasterMetric, rasterSize } from '../../../libs/benchmark-contract/render-geometry.service.ts';
import { runFileMergeStress } from './file-merge-stress.service.ts';
import { tryParseVersion } from '../release/engine/version.helper.ts';
import { MEDIA_BOX_TOLERANCE_PT, classifyQpdfOutcome, classifyRasterOutcome, cleanupWasVerified, createRenderSemanticOracleReceipt, npmPackageIntegrityMatches, parseToolboxImageInspection, parseToolboxPins, participantElapsedMs, pdfEvidenceCommand, renderEvidenceCommand, textSeparator, sampleWallRange, qpdfExecutionFailureReceipt, rasterOracleIdentityMatches, renderOracleHasExpectedPageCount, selectWorkload, sha256, smokeWorkload, verifyOutputEvidence, verifyRenderOutputEvidence, wheelLockPackageDigest, writeInputs } from './benchmark.service.ts';

const ROOT = resolve(import.meta.dir, '../../..');
const TOOLBOX = process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox';
const DEFAULT_TIMEOUT_MS = 90_000;
const SAMPLE_COUNT = 3;
const WARM_SESSION_PLAN = { sessionCount: 3, warmupOperations: 1, measuredOperations: 3 } as const;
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
type Participant = 'yampdf' | 'pypdf' | 'weasyprint' | 'pdf-lib' | 'fpdi';
type RenderParticipant = 'yampdf' | 'weasyprint';
type RenderRasterReceipt = Record<string, unknown> & { status: 'validated' | 'invalid-output' | 'failed' | 'timed-out'; receiptPath?: string; receiptDigest?: string };
interface RenderInvocation extends Invocation { participant: RenderParticipant; pairOracle: RenderRasterReceipt | null; }

function resourcePolicy(workload: BenchmarkWorkload) {
	return workload.operation === 'render' ? RENDER_RESOURCE_POLICY : PDF_OPERATION_RESOURCE_POLICY;
}

interface Args {
	profile: string;
	workload: string;
	language: 'python' | 'javascript' | 'php';
	wheel: string;
	wheelReceipt: string;
	worker: string;
	workerManifest: string;
	npmTarball?: string;
	npmPackageArchives?: string;
	phpCandidateDir?: string;
	phpCandidateArtifactZip?: string;
	phpCandidateRun?: string;	phpPackageArchives?: string;
	engine?: string;
	weasyprintWheelhouse?: string;
	output?: string;
}
interface CandidateReceipt { schemaVersion: number; component: string; commit: string; version: string; artifacts: Array<{ file: string; bytes?: number; sha256: string }> }
interface WorkerManifest { schemaVersion: number; releaseTag: string; revision: string; coreVersion: string; assets: Array<{ target: string; filename: string; bytes?: number; sha256: string }> }
interface NpmPackagePin { name: string; version: string; filename: string; tarball: string; integrity: string; sha256: string; license: string }
interface NpmPackageLock { schemaVersion: number; comparator: string; version: string; source: string; registry: string; resolvedAt: string; packages: NpmPackagePin[] }
interface JavaScriptBenchmarkState {
	npmTarballPath: string;
	npmPackage: { version: string; commit: string; projectTag: string; componentTag: string; bytes: number; sha256: string; integrity: string; tarball: string; workflow: unknown };
	workerPath: string;
	workerManifest: WorkerManifest;
	worker: { bytes: number; sha256: string; version: string; revision: string; target: string; releaseTag: string };
	npmPackageLock: NpmPackageLock;
	npmPackageArchivePaths: string[];
	toolbox: { image: string; imageId: string; imageIdentity: ReturnType<typeof parseToolboxImageInspection>; qpdfVersion: string; nodeVersion: string; npmVersion: string; buildEvidence: Record<string, unknown> };
}
interface PhpPackagePin { name: string; version: string; filename: string; metadata: string; archive: string; sourceCommit: string; sha256: string; license: string; requiredExtensions: string[]; measuredCorpusExtensionException?: { extension: string; reason: string } }
interface PhpPackageLock { schemaVersion: number; comparator: string; source: string; registry: string; resolvedAt: string; packages: PhpPackagePin[] }
interface PhpCandidateReceipt { schemaVersion: number; component: string; commit: string; version: string; artifacts: Array<{ file: string; bytes: number; sha256: string }> }
interface PhpCandidateProvenance { schemaVersion: number; component: string; tag: string; pullRequest: number; commit: string; version: string; certifiedCandidate: string }
interface GitHubRunEvidence { databaseId: number; headSha: string; headBranch: string; workflowName: string; event: string; status: string; conclusion: string; url: string }
interface GitHubRunAttemptEvidence { id: number; run_attempt: number; head_sha: string; status: string; conclusion: string }
interface GitHubArtifactEvidence { id: number; name: string; size_in_bytes: number; expired: boolean; digest: string; workflow_run: { id: number; head_branch: string; head_sha: string; repository_id: number } }
type PhpAdmission = {
	publication?: false;
	candidateDir: string; candidateArtifactZipPath: string; candidateReceipt: PhpCandidateReceipt; candidateProvenance: PhpCandidateProvenance; candidate: { version: string; commit: string; projectTag: string; promotionPullRequest: number; bytes: number; sha256: string; workflow: GitHubRunEvidence; artifact: GitHubArtifactEvidence; workflowArtifactSha256: string };
} | {
	publication: true;
	candidate: { version: string; commit: string; bytes: number; sha256: string };
};
type PhpBenchmarkState = PhpAdmission & {
 candidateArchivePath: string;
 workerPath: string; workerManifest: WorkerManifest; worker: { bytes: number; sha256: string; version: string; revision: string; target: string; releaseTag: string };
 packageLock: PhpPackageLock; packageArchivePaths: string[];
 toolbox: { image: string; imageId: string; imageIdentity: ReturnType<typeof parseToolboxImageInspection>; qpdfVersion: string; phpVersion: string; composerVersion: string; buildEvidence: Record<string, unknown> };
}
interface PhpInstallState { candidateAutoload: string; comparatorAutoload: string; candidateProbe: Record<string, unknown>; comparatorProbe: Record<string, unknown>; candidateInstall: Record<string, unknown>; comparatorInstall: Record<string, unknown> }
interface Invocation {
	participant: Participant;
	workloadId: string;
	pair: number;
	order: number;
	wallMs: number;
	containerWallMs: number;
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
interface WarmOutputAttempt {
	kind: 'warmup' | 'measured';
	repetition: number;
	outputPath: string;
	outputBytes: number | null;
	outputDigest: string | null;
	apiWallMs: number | null;
	processTreeCpuMs: number | null;
	oracle: Record<string, unknown> | null;
	status: 'validated' | 'invalid-output' | 'failed';
}
interface WarmSessionAttempt {
	participant: 'yampdf' | 'pypdf';
	pair: number;
	order: number;
	exitCode: number | null;
	signal: string | null;
	timedOut: boolean;
	stdout: string;
	stderr: string;
	containerCleanup: { exitCode: number | null; stdout: string; stderr: string; ok: boolean };
	sampler: Record<string, unknown> | null;
	sessionPeakProcessTreeBytes: number | null;
	workerBoundary: string | null;
	startupMs: number | null;
	outputs: WarmOutputAttempt[];
	status: 'validated' | 'invalid-output' | 'failed' | 'timed-out';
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
		language: (values.get('language') ?? 'python') as Args['language'],
		wheel: values.get('wheel') ?? process.env.YAMPDF_BENCHMARK_WHEEL ?? '',
		wheelReceipt: values.get('wheel-receipt') ?? process.env.YAMPDF_BENCHMARK_WHEEL_RECEIPT ?? '',
		worker: values.get('worker') ?? process.env.YAMPDF_BENCHMARK_WORKER ?? '',
		workerManifest: values.get('worker-manifest') ?? process.env.YAMPDF_BENCHMARK_WORKER_MANIFEST ?? '',
		npmTarball: values.get('npm-tarball') ?? process.env.YAMPDF_BENCHMARK_NPM_TARBALL,
		npmPackageArchives: values.get('npm-package-archives') ?? process.env.YAMPDF_BENCHMARK_NPM_PACKAGE_ARCHIVES,
		phpCandidateDir: values.get('php-candidate-dir') ?? process.env.YAMPDF_BENCHMARK_PHP_CANDIDATE_DIR,
		phpCandidateArtifactZip: values.get('php-candidate-artifact-zip') ?? process.env.YAMPDF_BENCHMARK_PHP_CANDIDATE_ARTIFACT_ZIP,
		phpCandidateRun: values.get('php-candidate-run') ?? process.env.YAMPDF_BENCHMARK_PHP_CANDIDATE_RUN,
		phpPackageArchives: values.get('php-package-archives') ?? process.env.YAMPDF_BENCHMARK_PHP_PACKAGE_ARCHIVES,
		engine: values.get('engine') ?? process.env.YAMPDF_BENCHMARK_ENGINE,
		weasyprintWheelhouse: values.get('weasyprint-wheelhouse') ?? process.env.YAMPDF_BENCHMARK_WEASYPRINT_WHEELHOUSE,
		output: values.get('output') ?? process.env.YAMPDF_BENCHMARK_OUTPUT,
	};
	if (result.profile !== 'smoke') throw new Error('Only --profile=smoke is implemented in this slice.');
	if (result.language !== 'python' && result.language !== 'javascript' && result.language !== 'php') throw new Error('Only the Python, JavaScript, and PHP package profiles are implemented in this slice.');
	if (selectWorkload(result.workload).operation === 'render' && (!result.engine || !result.weasyprintWheelhouse)) throw new Error('Rendering requires --engine and --weasyprint-wheelhouse.');
	for (const key of (result.language === 'python' ? ['wheel', 'wheelReceipt', 'worker', 'workerManifest'] as const : ['worker', 'workerManifest'] as const)) {
		if (!result[key]) throw new Error(`Missing --${key.replace(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`)} input (or its YAMPDF_BENCHMARK_* environment variable).`);
	}
	if (result.language === 'javascript' && (!result.npmTarball || !result.npmPackageArchives)) throw new Error('The JavaScript profile requires --npm-tarball and --npm-package-archives.');
	if (result.language === 'php' && (!result.phpCandidateDir || !result.phpCandidateArtifactZip || !result.phpCandidateRun || !result.phpPackageArchives)) throw new Error('The PHP profile requires --php-candidate-dir, --php-candidate-artifact-zip, --php-candidate-run, and --php-package-archives.');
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
	let render: Awaited<ReturnType<typeof resolveRenderInputs>> | null = null;
	if (workload.operation === 'render') {
		if (!args.engine || !args.weasyprintWheelhouse) throw new Error('Rendering requires the admitted Chrome executable and offline WeasyPrint wheelhouse.');
		render = await resolveRenderInputs(ROOT, args.engine, args.weasyprintWheelhouse);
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

async function verifyJavaScriptInputs(args: Args, workload: BenchmarkWorkload): Promise<JavaScriptBenchmarkState> {
	if (workload.operation !== 'merge' || workload.profile.input !== 'memory' || workload.profile.boundary !== 'cold-process') {
		throw new Error('JavaScript participants require a cold memory merge.');
	}
	if (!args.npmTarball || !args.npmPackageArchives || !args.worker || !args.workerManifest) throw new Error('JavaScript npm, worker, and package-lock inputs are required.');
	const releaseState = parseJson<unknown>(await readFile(join(ROOT, 'releases/state.json'), 'utf8'), 'Release ledger');
	const { receipt: publication, coreVersion } = verifyCurrentPublicNpmReceipt(ROOT, releaseState);
	const packagePath = await realpath(args.npmTarball);
	const packageHash = await hashFile(packagePath);
	const packageBytes = await readFile(packagePath);
	if (basename(packagePath) !== publication.file
		|| packageHash.bytes !== publication.bytes || packageHash.sha256 !== publication.sha256
		|| !npmPackageIntegrityMatches(packageBytes, publication.integrity)) {
		throw new Error('The passed YamPdf npm tarball does not match the current certified public publication receipt.');
	}
	const npmLock = parseJson<NpmPackageLock>(await readFile(join(ROOT, 'tools/scripts/benchmark/npm-packages.registry.json'), 'utf8'), 'npm comparator package lock');
	if (npmLock.schemaVersion !== 1 || npmLock.comparator !== 'pdf-lib' || npmLock.version !== '1.17.1'
		|| npmLock.registry !== 'https://registry.npmjs.org' || npmLock.packages.length !== 5
		|| new Set(npmLock.packages.map(({ name }) => name)).size !== npmLock.packages.length
		|| npmLock.packages.find(({ name }) => name === 'pdf-lib')?.version !== npmLock.version) {
		throw new Error('The offline npm comparator lock is invalid or incomplete.');
	}
	const archivesDirectory = await realpath(args.npmPackageArchives);
	const npmPackageArchivePaths = await Promise.all(npmLock.packages.map(async (entry) => {
		const url = new URL(entry.tarball);
		if (url.origin !== npmLock.registry || !url.pathname.endsWith(`-${entry.version}.tgz`) || !/^[a-f0-9]{64}$/u.test(entry.sha256)
			|| !/^sha512-[A-Za-z0-9+/]+={0,2}$/u.test(entry.integrity)) throw new Error(`Invalid npm package pin for ${entry.name}@${entry.version}.`);
		const archivePath = await realpath(join(archivesDirectory, entry.filename));
		const archiveBytes = await readFile(archivePath);
		if (dirname(archivePath) !== archivesDirectory || (await hashFile(archivePath)).sha256 !== entry.sha256
			|| !npmPackageIntegrityMatches(archiveBytes, entry.integrity)) throw new Error(`Npm comparator archive failed integrity verification: ${entry.filename}`);
		return archivePath;
	}));
	const workerPath = await realpath(args.worker);
	const workerManifestText = await readFile(await realpath(args.workerManifest), 'utf8');
	const workerManifest = parseJson<WorkerManifest>(workerManifestText, 'YamPdf worker manifest');
	const workerHash = await hashFile(workerPath);
	const workerAsset = workerManifest.assets.filter(({ target, filename }) => target === 'linux-x64-glibc' && filename === basename(workerPath));
	if (workerManifest.schemaVersion !== 1 || workerManifest.releaseTag !== publication.projectTag
		|| workerManifest.revision !== publication.commit || workerManifest.coreVersion !== coreVersion
		|| workerAsset.length !== 1 || workerAsset[0]?.sha256 !== workerHash.sha256 || workerAsset[0]?.bytes !== workerHash.bytes) {
		throw new Error('The staged Linux worker does not match the public npm release and its adopted core identity.');
	}
	const packagedWorkerManifest = run('tar', ['-xOf', packagePath, 'package/dist/worker-assets.json'], { timeout: 10_000, maxBuffer: 128 * 1024 });
	if (packagedWorkerManifest.status !== 0 || evidenceDigest(parseJson<WorkerManifest>(packagedWorkerManifest.stdout, 'Packaged npm worker manifest')) !== evidenceDigest(workerManifest)) {
		throw new Error('The public npm tarball worker manifest differs from the staged worker release manifest.');
	}
	const dockerfile = await readFile(join(ROOT, 'docker/toolbox/Dockerfile'), 'utf8');
	const pins = parseToolboxPins(dockerfile);
	const nodeVersion = dockerfile.match(/^ARG NODE_VERSION=([^\r\n]+)$/mu)?.[1];
	const npmVersion = dockerfile.match(/^ARG NPM_VERSION=([^\r\n]+)$/mu)?.[1];
	if (!nodeVersion || !npmVersion) throw new Error('The toolbox Dockerfile does not pin Node and npm versions.');
	const dockerfileSha256 = sha256(Buffer.from(dockerfile, 'utf8'));
	const dockerfileWorkingBlob = run('git', ['hash-object', '--', 'docker/toolbox/Dockerfile']);
	const dockerfileCommittedBlob = run('git', ['rev-parse', 'HEAD:docker/toolbox/Dockerfile']);
	const inspect = run('/usr/bin/docker', ['image', 'inspect', TOOLBOX], { maxBuffer: 8 * 1024 * 1024 });
	if (inspect.status !== 0) throw new Error(`Toolbox image is unavailable: ${inspect.stderr || inspect.stdout}`);
	const image = parseToolboxImageInspection(inspect.stdout);
	const probe = async (label: string, command: string, commandArgs: string[]) => {
		const name = `yampdf-bench-js-probe-${label}-${randomUUID()}`;
		return runNamedContainer(name, ['run', '--name', name, '--rm', '--network', 'none', '--read-only', '--pids-limit=64',
			'--tmpfs', '/tmp:rw,noexec,nosuid,size=32m', '-e', 'HOME=/tmp', image.id, command, ...commandArgs], { timeout: 20_000 });
	};
	const [nodeProbe, npmProbe, qpdfProbe] = await Promise.all([
		probe('node', 'node', ['--version']), probe('npm', 'npm', ['--version']), probe('qpdf', 'qpdf', ['--version']),
	]);
	const qpdfVersion = qpdfProbe.stdout.trim().split('\n')[0];
	if (nodeProbe.status !== 0 || nodeProbe.stdout.trim() !== `v${nodeVersion}` || !nodeProbe.cleanup.ok
		|| npmProbe.status !== 0 || npmProbe.stdout.trim() !== npmVersion || !npmProbe.cleanup.ok
		|| qpdfProbe.status !== 0 || !qpdfVersion || !qpdfProbe.cleanup.ok) {
		throw new Error('The toolbox Node/npm/qpdf runtime does not match the pinned image identity or could not be observed.');
	}
	return {
		npmTarballPath: packagePath,
		npmPackage: { version: publication.version, commit: publication.commit, projectTag: publication.projectTag, componentTag: publication.componentTag,
			bytes: publication.bytes, sha256: publication.sha256, integrity: publication.integrity, tarball: publication.tarball, workflow: publication.workflow },
		workerPath, workerManifest,
		worker: { bytes: workerHash.bytes, sha256: workerHash.sha256, version: workerManifest.coreVersion, revision: workerManifest.revision, target: workerAsset[0]!.target, releaseTag: workerManifest.releaseTag },
		npmPackageLock: npmLock, npmPackageArchivePaths,
		toolbox: { image: TOOLBOX, imageId: image.id, imageIdentity: image, qpdfVersion, nodeVersion, npmVersion,
			buildEvidence: { dockerfileSha256, dockerfileWorkingGitBlob: dockerfileWorkingBlob.status === 0 ? dockerfileWorkingBlob.stdout.trim() : null,
				dockerfileCommittedGitBlob: dockerfileCommittedBlob.status === 0 ? dockerfileCommittedBlob.stdout.trim() : null,
				dockerfileMatchesCommitted: dockerfileWorkingBlob.status === 0 && dockerfileCommittedBlob.status === 0 && dockerfileWorkingBlob.stdout.trim() === dockerfileCommittedBlob.stdout.trim(),
				baseImage: pins.baseImage, observed: { nodeVersion: nodeProbe.stdout.trim(), npmVersion: npmProbe.stdout.trim(), qpdfVersion } } },
	};
}

async function verifyPhpInputs(args: Args, workload: BenchmarkWorkload): Promise<PhpBenchmarkState> {
	if (!orderedMemoryMerge(workload.id)) {
		throw new Error('PHP participants currently support registered cold in-memory merges only.');
	}
	if (!args.phpCandidateDir || !args.phpCandidateArtifactZip || !args.phpCandidateRun || !args.phpPackageArchives || !args.worker || !args.workerManifest) {
		throw new Error('PHP candidate, comparator, worker, and candidate-run inputs are required.');
	}
	if (!/^[1-9][0-9]*$/u.test(args.phpCandidateRun)) throw new Error('PHP candidate run id must be a positive integer.');
	const candidateDir = await realpath(args.phpCandidateDir);
	const candidateArtifactZipPath = await realpath(args.phpCandidateArtifactZip);
	const candidatePath = await realpath(join(candidateDir, 'yampdf-composer.zip'));
	const receiptPath = await realpath(join(candidateDir, 'receipt.json'));
	const provenancePath = await realpath(join(candidateDir, 'provenance.json'));
	const sumsPath = await realpath(join(candidateDir, 'SHA256SUMS'));
	const [candidateHash, candidateBytes, receiptText, provenanceText, sumsText, artifactZipHash] = await Promise.all([
		hashFile(candidatePath), readFile(candidatePath), readFile(receiptPath, 'utf8'), readFile(provenancePath, 'utf8'), readFile(sumsPath, 'utf8'), hashFile(candidateArtifactZipPath),
	]);
	const receipt = parseJson<PhpCandidateReceipt>(receiptText, 'PHP candidate receipt');
	const provenance = parseJson<PhpCandidateProvenance>(provenanceText, 'PHP candidate provenance');
	const requiredFiles = ['SHA256SUMS', 'provenance.json', 'receipt.json', 'yampdf-composer.zip'];
	const candidateFiles = (await readdir(candidateDir)).sort();
	if (candidateFiles.length !== requiredFiles.length || candidateFiles.some((file, index) => file !== requiredFiles[index])) {
		throw new Error('PHP candidate artifact directory must contain exactly the run receipt, provenance, checksum list, and Composer archive.');
	}
	const checksumEntries = new Map<string, string>();
	for (const line of sumsText.trim().split(/\r?\n/u)) {
		const match = /^([a-f0-9]{64})  ([A-Za-z0-9._-]+)$/u.exec(line);
		if (!match || checksumEntries.has(match[2]!)) throw new Error('PHP candidate SHA256SUMS is malformed.');
		checksumEntries.set(match[2]!, match[1]!);
	}
	if (checksumEntries.size !== 3 || checksumEntries.get('yampdf-composer.zip') !== candidateHash.sha256
		|| checksumEntries.get('receipt.json') !== sha256(Buffer.from(receiptText))
		|| checksumEntries.get('provenance.json') !== sha256(Buffer.from(provenanceText))) {
		throw new Error('PHP candidate files do not match the workflow-provided SHA256SUMS.');
	}
	if (receipt.schemaVersion !== 1 || receipt.component !== 'php' || !/^[a-f0-9]{40}$/u.test(receipt.commit)
		|| typeof receipt.version !== 'string' || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(receipt.version)
		|| receipt.artifacts.length !== 1 || receipt.artifacts[0]?.file !== 'yampdf-composer.zip'
		|| receipt.artifacts[0]?.bytes !== candidateHash.bytes || receipt.artifacts[0]?.sha256 !== candidateHash.sha256
		|| provenance.schemaVersion !== 1 || provenance.component !== 'php' || provenance.commit !== receipt.commit
		|| provenance.version !== receipt.version || provenance.tag !== `php/v${receipt.version}`
		|| !Number.isSafeInteger(provenance.pullRequest) || provenance.pullRequest < 1
		|| !/^[a-f0-9]{40}$/u.test(provenance.certifiedCandidate)) {
		throw new Error('PHP candidate receipt and promotion provenance do not identify the same certified PHP package.');
	}
	const candidateManifestResult = run('unzip', ['-p', candidatePath, 'composer.json'], { timeout: 10_000, maxBuffer: 128 * 1024 });
	const candidateManifest = parseJson<Record<string, unknown>>(candidateManifestResult.stdout, 'Candidate Composer manifest');
	if (candidateManifestResult.status !== 0 || candidateManifest.name !== 'yampdf/yampdf' || candidateManifest.version !== receipt.version) {
		throw new Error('PHP Composer candidate archive name or version disagrees with its verified workflow receipt.');
	}
	const workflowResult = run('gh', ['run', 'view', args.phpCandidateRun, '--repo', 'CartagoGit/yampdf', '--json', 'databaseId,headSha,headBranch,workflowName,event,status,conclusion,url'], { timeout: 20_000, maxBuffer: 1024 * 1024 });
	if (workflowResult.status !== 0) throw new Error(`Could not verify the public PHP candidate workflow run: ${workflowResult.stderr || workflowResult.stdout}`);
	const workflow = parseJson<GitHubRunEvidence>(workflowResult.stdout, 'PHP candidate workflow run');
	const workflowRunId = Number(args.phpCandidateRun);
	if (workflow.databaseId !== workflowRunId || workflow.headBranch !== 'develop' || workflow.workflowName !== 'Registry candidate'
		|| workflow.event !== 'workflow_dispatch' || workflow.status !== 'completed' || workflow.conclusion !== 'success'
		|| !/^[a-f0-9]{40}$/u.test(workflow.headSha)) {
		throw new Error('The PHP registry candidate did not come from the exact successful read-only Registry candidate workflow run.');
	}
	const runAttemptResult = run('gh', ['api', `repos/CartagoGit/yampdf/actions/runs/${args.phpCandidateRun}`], { timeout: 20_000, maxBuffer: 1024 * 1024 });
	if (runAttemptResult.status !== 0) throw new Error(`Could not verify the exact PHP workflow attempt: ${runAttemptResult.stderr || runAttemptResult.stdout}`);
	const runAttempt = parseJson<GitHubRunAttemptEvidence>(runAttemptResult.stdout, 'PHP candidate workflow attempt');
	if (runAttempt.id !== workflowRunId || !Number.isSafeInteger(runAttempt.run_attempt) || runAttempt.run_attempt < 1
		|| runAttempt.status !== 'completed' || runAttempt.conclusion !== 'success' || runAttempt.head_sha !== workflow.headSha) {
		throw new Error('The PHP candidate workflow attempt does not match the successful selected run.');
	}
	const artifactsResult = run('gh', ['api', `repos/CartagoGit/yampdf/actions/runs/${args.phpCandidateRun}/artifacts`], { timeout: 20_000, maxBuffer: 2 * 1024 * 1024 });
	if (artifactsResult.status !== 0) throw new Error(`Could not verify the PHP candidate workflow artifact: ${artifactsResult.stderr || artifactsResult.stdout}`);
	const artifactsPayload = parseJson<{ artifacts: GitHubArtifactEvidence[] }>(artifactsResult.stdout, 'PHP candidate workflow artifacts');
	const expectedArtifactName = `registry-candidate-${workflowRunId}-${runAttempt.run_attempt}`;
	const artifacts = artifactsPayload.artifacts.filter((artifact) => artifact.name === expectedArtifactName);
	if (artifacts.length !== 1) throw new Error('The selected workflow attempt does not have exactly one canonical registry-candidate artifact.');
	const workflowArtifact = artifacts[0]!;
	if (workflowArtifact.expired
		|| workflowArtifact.digest !== `sha256:${artifactZipHash.sha256}` || workflowArtifact.workflow_run.id !== workflowRunId
		|| workflowArtifact.workflow_run.head_sha !== workflow.headSha || workflowArtifact.workflow_run.head_branch !== workflow.headBranch) {
		throw new Error('The downloaded PHP candidate artifact is not the exact non-expired artifact from the successful workflow run.');
	}
	const artifactMembersResult = run('python3', ['-c', 'import hashlib,json,sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); print(json.dumps({n:hashlib.sha256(z.read(n)).hexdigest() for n in z.namelist()}))', candidateArtifactZipPath], { timeout: 10_000, maxBuffer: 1024 * 1024 });
	if (artifactMembersResult.status !== 0) throw new Error('Could not inspect the downloaded PHP workflow artifact archive.');
	const artifactMembers = parseJson<Record<string, string>>(artifactMembersResult.stdout.trim(), 'PHP workflow artifact members');
	if (Object.keys(artifactMembers).sort().join(',') !== requiredFiles.join(',')
		|| Object.entries(artifactMembers).some(([file, digest]) => (file === 'SHA256SUMS' ? sha256(Buffer.from(sumsText)) : checksumEntries.get(file)) !== digest)) {
		throw new Error('The extracted PHP candidate directory does not match the exact downloaded GitHub workflow artifact archive.');
	}
	const workerPath = await realpath(args.worker);
	const workerManifestText = await readFile(await realpath(args.workerManifest), 'utf8');
	const workerManifest = parseJson<WorkerManifest>(workerManifestText, 'YamPdf worker manifest');
	if (typeof workerManifest.releaseTag !== 'string' || !/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(workerManifest.releaseTag)) {
		throw new Error('The PHP candidate worker manifest does not declare a valid project release tag.');
	}
	const releaseResult = run('gh', ['release', 'view', workerManifest.releaseTag, '--repo', 'CartagoGit/yampdf', '--json', 'tagName,isDraft,publishedAt'], { timeout: 20_000, maxBuffer: 256 * 1024 });
	if (releaseResult.status !== 0) throw new Error(`Could not verify the public project release for the PHP candidate: ${releaseResult.stderr || releaseResult.stdout}`);
	const publicRelease = parseJson<{ tagName: string; isDraft: boolean; publishedAt: string }>(releaseResult.stdout, 'Public PHP project release');
	if (publicRelease.tagName !== workerManifest.releaseTag || publicRelease.isDraft !== false || !Number.isFinite(Date.parse(publicRelease.publishedAt))) {
		throw new Error('The PHP candidate does not match its public project release.');
	}
	const workerHash = await hashFile(workerPath);
	const workerAssets = workerManifest.assets.filter(({ target, filename }) => target === 'linux-x64-glibc' && filename === basename(workerPath));
	if (workerManifest.schemaVersion !== 1 || workerManifest.releaseTag !== publicRelease.tagName || workerManifest.revision !== receipt.commit
		|| !tryParseVersion(workerManifest.coreVersion) || workerAssets.length !== 1
		|| workerAssets[0]?.sha256 !== workerHash.sha256 || workerAssets[0]?.bytes !== workerHash.bytes) {
		throw new Error('The PHP registry candidate and exact public release worker do not share the same source revision.');
	}
	return {
		candidateArchivePath: candidatePath, candidateDir, candidateArtifactZipPath, candidateReceipt: receipt, candidateProvenance: provenance,
		candidate: { version: receipt.version, commit: receipt.commit, projectTag: publicRelease.tagName, promotionPullRequest: provenance.pullRequest,
			bytes: candidateHash.bytes, sha256: candidateHash.sha256, workflow, artifact: workflowArtifact, workflowArtifactSha256: artifactZipHash.sha256 },
		workerPath, workerManifest,
		worker: { bytes: workerHash.bytes, sha256: workerHash.sha256, version: workerManifest.coreVersion, revision: workerManifest.revision,
			target: workerAssets[0]!.target, releaseTag: workerManifest.releaseTag },
		...await verifyPhpEnvironment(args.phpPackageArchives, false),
	};
}

export async function preparePublicPhpBenchmark(root: string, directory: string) {
	const { archive, version, commit, worker } = await stagePublicPhpInputs(root, directory);
	const manifest = parseJson<WorkerManifest>(await readFile(worker.manifestPath, 'utf8'), 'Published PHP worker');
	const workerHash = await hashFile(worker.workerPath);
	const state: PhpBenchmarkState = {
		publication: true, candidateArchivePath: archive,
		candidate: { version, commit, ...await hashFile(archive) },
		workerPath: worker.workerPath, workerManifest: manifest,
		worker: { ...workerHash, version: manifest.coreVersion, revision: manifest.revision, target: 'linux-x64-glibc', releaseTag: manifest.releaseTag },
		...await verifyPhpEnvironment(directory, true),
	};
	const packages = state.packageLock.packages;
	return {
		version, commit, sha256: state.candidate.sha256, worker: state.worker,
		comparatorVersion: `${packages[0]!.version} + FPDF ${packages[1]!.version}`,
		comparatorDigest: phpComparatorDigest(state.packageLock), packages,
		measure: (output: string, workloadId: string) => {
			const workload = orderedMemoryMerge(workloadId);
			if (!workload) throw new Error('Unregistered PHP memory merge.');
			return measurePhpWorkload(state, workload, output);
		},
	};
}

function phpComparatorDigest(lock: PhpPackageLock) {
	return evidenceDigest(lock.packages.map(({ name, version, sha256 }) => ({ name, version, sha256 })));
}

async function verifyPhpEnvironment(archives: string, download: boolean) {
	const packageLock = parseJson<PhpPackageLock>(await readFile(join(ROOT, 'tools/scripts/benchmark/php-packages.registry.json'), 'utf8'), 'PHP comparator package lock');
	if (packageLock.schemaVersion !== 1 || packageLock.comparator !== 'setasign/fpdi + setasign/fpdf'
		|| packageLock.registry !== 'https://repo.packagist.org/p2' || packageLock.packages.length !== 2
		|| packageLock.packages.map(({ name }) => name).join(',') !== 'setasign/fpdi,setasign/fpdf') {
		throw new Error('The offline PHP comparator package lock is invalid or incomplete.');
	}
	const packageArchiveDirectory = await realpath(archives);
	const packageArchivePaths = await Promise.all(packageLock.packages.map(async (entry) => {
		if (!/^[a-f0-9]{40}$/u.test(entry.sourceCommit) || !/^[a-f0-9]{64}$/u.test(entry.sha256)
			|| entry.archive !== `https://api.github.com/repos/Setasign/${entry.name === 'setasign/fpdi' ? 'FPDI' : 'FPDF'}/zipball/${entry.sourceCommit}`
			|| entry.metadata !== `${packageLock.registry}/${entry.name}.json` || !entry.license) throw new Error(`Invalid official Composer pin for ${entry.name}@${entry.version}.`);
		if (download) await stagePhpComparator(packageArchiveDirectory, entry);
		const archivePath = await realpath(join(packageArchiveDirectory, entry.filename));
		if (dirname(archivePath) !== packageArchiveDirectory || (await hashFile(archivePath)).sha256 !== entry.sha256) {
			throw new Error(`PHP comparator archive failed exact source-revision SHA-256 verification: ${entry.filename}`);
		}
		const listing = run('unzip', ['-Z', '-1', archivePath], { timeout: 10_000, maxBuffer: 1024 * 1024 });
		const members = listing.stdout.trim().split(/\r?\n/u);
		const sourceRoot = members[0]?.split('/')[0];
		if (listing.status !== 0 || !sourceRoot?.endsWith(entry.sourceCommit.slice(0, 7)) || !members.includes(`${sourceRoot}/composer.json`)) {
			throw new Error(`PHP comparator archive is not the exact pinned Git source revision: ${entry.filename}`);
		}
		const manifestResult = run('unzip', ['-p', archivePath, `${sourceRoot}/composer.json`], { timeout: 10_000, maxBuffer: 128 * 1024 });
		const manifest = parseJson<Record<string, unknown>>(manifestResult.stdout, `${entry.name} Composer manifest`);
		const packageRequired = manifest.require && typeof manifest.require === 'object' ? manifest.require as Record<string, unknown> : {};
		if (manifestResult.status !== 0 || manifest.name !== entry.name || !Array.isArray(manifest.license) && manifest.license !== entry.license
			|| Array.isArray(manifest.license) && !manifest.license.includes(entry.license)) throw new Error(`Packagist package metadata disagrees with its exact source manifest: ${entry.name}.`);
		for (const extension of entry.requiredExtensions) if (packageRequired[`ext-${extension}`] === undefined) throw new Error(`The Composer lock omits required PHP extension ext-${extension} for ${entry.name}.`);
		return archivePath;
	}));
	const dockerfile = await readFile(join(ROOT, 'docker/toolbox/Dockerfile'), 'utf8');
	const composerVersion = dockerfile.match(/^ARG COMPOSER_VERSION=([^\r\n]+)$/mu)?.[1];
	const composerSha256 = dockerfile.match(/^ARG COMPOSER_SHA256=([^\r\n]+)$/mu)?.[1];
	if (!composerVersion || !composerSha256) throw new Error('The toolbox Dockerfile does not pin Composer.');
	const dockerfileSha256 = sha256(Buffer.from(dockerfile, 'utf8'));
	const dockerfileWorkingBlob = run('git', ['hash-object', '--', 'docker/toolbox/Dockerfile']);
	const dockerfileCommittedBlob = run('git', ['rev-parse', 'HEAD:docker/toolbox/Dockerfile']);
	const inspect = run('/usr/bin/docker', ['image', 'inspect', TOOLBOX], { maxBuffer: 8 * 1024 * 1024 });
	if (inspect.status !== 0) throw new Error(`Toolbox image is unavailable: ${inspect.stderr || inspect.stdout}`);
	const image = parseToolboxImageInspection(inspect.stdout);
	const probe = async (label: string, command: string, commandArgs: string[]) => {
		const name = `yampdf-bench-php-probe-${label}-${randomUUID()}`;
		return runNamedContainer(name, ['run', '--name', name, '--rm', '--network', 'none', '--read-only', '--pids-limit=64',
			'--tmpfs', '/tmp:rw,noexec,nosuid,size=32m', '-e', 'HOME=/tmp', image.id, command, ...commandArgs], { timeout: 20_000 });
	};
	const [phpProbe, composerProbe, qpdfProbe] = await Promise.all([
		probe('php', 'php', ['-r', 'echo PHP_VERSION, "\\n";']), probe('composer', 'composer', ['--version', '--no-ansi']), probe('qpdf', 'qpdf', ['--version']),
	]);
	const phpVersion = phpProbe.stdout.trim();
	const composerVersionObserved = /^Composer version ([^ ]+)/u.exec(composerProbe.stdout.trim())?.[1];
	const qpdfVersion = qpdfProbe.stdout.trim().split('\n')[0];
	if (phpProbe.status !== 0 || !/^\d+\.\d+\.\d+$/u.test(phpVersion) || !phpProbe.cleanup.ok
		|| composerProbe.status !== 0 || composerVersionObserved !== composerVersion || !composerProbe.cleanup.ok
		|| qpdfProbe.status !== 0 || !qpdfVersion || !qpdfProbe.cleanup.ok) {
		throw new Error('The toolbox PHP/Composer/qpdf runtime does not match the pinned image identity or could not be observed.');
	}
	return {
		packageLock, packageArchivePaths,
		toolbox: { image: TOOLBOX, imageId: image.id, imageIdentity: image, qpdfVersion, phpVersion, composerVersion,
			buildEvidence: { dockerfileSha256, dockerfileWorkingGitBlob: dockerfileWorkingBlob.status === 0 ? dockerfileWorkingBlob.stdout.trim() : null,
				dockerfileCommittedGitBlob: dockerfileCommittedBlob.status === 0 ? dockerfileCommittedBlob.stdout.trim() : null,
				dockerfileMatchesCommitted: dockerfileWorkingBlob.status === 0 && dockerfileCommittedBlob.status === 0 && dockerfileWorkingBlob.stdout.trim() === dockerfileCommittedBlob.stdout.trim(),
				baseImage: parseToolboxPins(dockerfile).baseImage, composerSha256,
				observed: { phpVersion, composerVersion: composerVersionObserved, qpdfVersion } } },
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

async function installJavaScriptPackages(state: JavaScriptBenchmarkState, runDir: string, uid: number, gid: number, runId: string) {
	const installDir = join(runDir, 'npm-install');
	const helperDir = join(installDir, 'benchmark');
	await mkdir(helperDir, { recursive: true });
	await writeFile(join(installDir, 'package.json'), `${JSON.stringify({ private: true, name: 'yampdf-benchmark-install' })}\n`);
	await copyFile(join(ROOT, 'tools/scripts/benchmark/js-participant-helper.script.mjs'), join(helperDir, 'participant.mjs'));
	const archiveDirectory = dirname(state.npmPackageArchivePaths[0]!);
	const installName = `yampdf-bench-npm-install-${runId}`;
	const npmArgs = ['run', '--name', installName, '--rm', '--network', 'none', '--read-only', '--memory=512m', '--memory-swap=512m', '--cpus=1', '--pids-limit=64',
		'--tmpfs', '/tmp:rw,noexec,nosuid,size=64m', '--user', `${uid}:${gid}`, '-e', 'HOME=/tmp', '-e', 'npm_config_cache=/tmp/npm-cache',
		'-v', `${state.npmTarballPath}:/artifact/${basename(state.npmTarballPath)}:ro`, '-v', `${archiveDirectory}:/npm-archives:ro`, '-v', `${installDir}:/install:rw`,
		state.toolbox.imageId, 'npm', 'install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', '--package-lock=false', '--no-save', '--prefix', '/install',
		`/artifact/${basename(state.npmTarballPath)}`,
		...state.npmPackageLock.packages.map(({ filename }) => `/npm-archives/${filename}`)];
	const installed = runNamedContainer(installName, npmArgs, { timeout: 60_000, maxBuffer: 8 * 1024 * 1024 });
	if (installed.status !== 0 || !installed.cleanup.ok) throw new Error(`Offline npm package staging failed: ${installed.stderr || installed.stdout || installed.cleanup.stderr}`);
	const probeName = `yampdf-bench-npm-probe-${runId}`;
	const probe = runNamedContainer(probeName, ['run', '--name', probeName, '--rm', '--network', 'none', '--read-only', '--pids-limit=64',
		'-v', `${installDir}:/install:ro`, state.toolbox.imageId, 'node', '/install/benchmark/participant.mjs', '--probe'], { timeout: 20_000 });
	const versions = parseJson<Record<string, unknown>>(probe.stdout.trim(), 'Installed npm package probe');
	if (probe.status !== 0 || !probe.cleanup.ok || versions.nodeVersion !== `v${state.toolbox.nodeVersion}`
		|| versions.yampdfVersion !== state.npmPackage.version || versions.pdfLibVersion !== state.npmPackageLock.version
		|| versions.yampdfMergeBytes !== 'function' || versions.pdfLibDocument !== 'function') {
		throw new Error(`Installed offline npm packages do not match their receipts or expose the expected APIs: ${probe.stderr || probe.stdout}`);
	}
	return { target: installDir, probe: versions, install: { exitCode: installed.status, stdout: installed.stdout, stderr: installed.stderr, cleanup: installed.cleanup } };
}

async function installPhpPackages(state: PhpBenchmarkState, runDir: string, uid: number, gid: number, runId: string): Promise<PhpInstallState> {
	const installDir = join(runDir, 'php-install');
	const sourcesDir = join(installDir, 'sources');
	const projectsDir = join(installDir, 'projects');
	const helperDir = join(installDir, 'benchmark');
	await Promise.all([
		mkdir(join(sourcesDir, 'yampdf'), { recursive: true }), mkdir(join(sourcesDir, 'fpdi'), { recursive: true }),
		mkdir(join(sourcesDir, 'fpdf'), { recursive: true }), mkdir(join(projectsDir, 'candidate'), { recursive: true }),
		mkdir(join(projectsDir, 'comparator'), { recursive: true }), mkdir(helperDir, { recursive: true }),
	]);
	const candidateUnzip = run('unzip', ['-q', state.candidateArchivePath, '-d', join(sourcesDir, 'yampdf')], { timeout: 20_000 });
	if (candidateUnzip.status !== 0) throw new Error(`Could not extract the certified PHP candidate package: ${candidateUnzip.stderr || candidateUnzip.stdout}`);
	const sourceRoots: Record<string, string> = {};
	for (const [index, packagePin] of state.packageLock.packages.entries()) {
		const archivePath = state.packageArchivePaths[index]!;
		const target = join(sourcesDir, packagePin.name === 'setasign/fpdi' ? 'fpdi' : 'fpdf');
		const extracted = run('unzip', ['-q', archivePath, '-d', target], { timeout: 20_000 });
		if (extracted.status !== 0) throw new Error(`Could not extract verified PHP comparator archive ${packagePin.filename}: ${extracted.stderr || extracted.stdout}`);
		const entries = await readdir(target, { withFileTypes: true });
		const packageRoot = entries.length === 1 && entries[0]!.isDirectory() ? join(target, entries[0]!.name) : target;
		if (!(await Bun.file(join(packageRoot, 'composer.json')).exists())) throw new Error(`Verified Composer source package has no root composer.json: ${packagePin.name}`);
		sourceRoots[packagePin.name] = packageRoot;
	}
	await copyFile(join(ROOT, 'tools/scripts/benchmark/php-participant-helper.script.php'), join(helperDir, 'participant.php'));
	const writeProject = async (directory: string, name: string, repositories: Array<Record<string, unknown>>, requires: Record<string, string>) => {
		const composerJson = { name, version: '0.0.0', repositories: [...repositories, { 'packagist.org': false }], require: requires, config: { 'allow-plugins': false, 'preferred-install': 'dist', 'sort-packages': true } };
		await writeFile(join(directory, 'composer.json'), `${JSON.stringify(composerJson, null, 2)}\n`);
	};
	const candidateSource = '/install/sources/yampdf';
	await writeProject(join(projectsDir, 'candidate'), 'yampdf/benchmark-candidate', [
		{ type: 'path', url: candidateSource, options: { symlink: false, versions: { 'yampdf/yampdf': state.candidate.version } } },
	], { 'yampdf/yampdf': state.candidate.version });
	const comparatorRepositories = state.packageLock.packages.map((packagePin) => ({
		type: 'path', url: `/install/${relative(installDir, sourceRoots[packagePin.name]!)}`,
		options: { symlink: false, versions: { [packagePin.name]: packagePin.version } },
	}));
	await writeProject(join(projectsDir, 'comparator'), 'yampdf/benchmark-fpdi-comparator', comparatorRepositories, Object.fromEntries(state.packageLock.packages.map(({ name, version }) => [name, version])));
	const projectInstall = async (label: string, project: string, ignoreGd: boolean) => {
		const containerName = `yampdf-bench-php-install-${label}-${runId}`;
		const installArgs = ['run', '--name', containerName, '--rm', '--network', 'none', '--read-only', '--memory=512m', '--memory-swap=512m', '--cpus=1', '--pids-limit=64',
			'--tmpfs', '/tmp:rw,noexec,nosuid,size=64m', '--user', `${uid}:${gid}`, '-e', 'HOME=/tmp', '-e', 'COMPOSER_HOME=/install/composer-home',
			'-e', 'COMPOSER_CACHE_DIR=/install/composer-cache', '-e', 'COMPOSER_DISABLE_NETWORK=1', '-v', `${installDir}:/install:rw`, '-w', `/install/projects/${project}`,
			state.toolbox.imageId, 'composer', 'install', '--no-interaction', '--no-scripts', '--no-plugins', '--no-dev', '--prefer-dist', '--no-progress',
			...(ignoreGd ? ['--ignore-platform-req=ext-gd'] : [])];
		const installed = runNamedContainer(containerName, installArgs, { timeout: 60_000, maxBuffer: 8 * 1024 * 1024 });
		if (installed.status !== 0 || !installed.cleanup.ok) throw new Error(`Offline Composer staging failed for ${label}: ${installed.stderr || installed.stdout || installed.cleanup.stderr}`);
		return { exitCode: installed.status, stdout: installed.stdout, stderr: installed.stderr, cleanup: installed.cleanup,
			lock: await hashFile(join(projectsDir, project, 'composer.lock')) };
	};
	const candidateInstall = await projectInstall('candidate', 'candidate', false);
	const comparatorInstall = await projectInstall('comparator', 'comparator', true);
	const probe = async (participant: 'yampdf' | 'fpdi', project: string) => {
		const name = `yampdf-bench-php-probe-${participant}-${runId}`;
		const result = runNamedContainer(name, ['run', '--name', name, '--rm', '--network', 'none', '--read-only', '--pids-limit=64',
			'-v', `${installDir}:/install:ro`, '-v', `${helperDir}/participant.php:/participant.php:ro`, state.toolbox.imageId, 'php', '/participant.php', '--probe', participant,
			`/install/projects/${project}/vendor/autoload.php`], { timeout: 20_000, maxBuffer: 1024 * 1024 });
		if (result.status !== 0 || !result.cleanup.ok) throw new Error(`Installed PHP package probe failed for ${participant}: ${result.stderr || result.stdout || result.cleanup.stderr}`);
		return parseJson<Record<string, unknown>>(result.stdout.trim(), `${participant} Composer install probe`);
	};
	const [candidateProbe, comparatorProbe] = await Promise.all([probe('yampdf', 'candidate'), probe('fpdi', 'comparator')]);
	if (candidateProbe.schemaVersion !== 1 || candidateProbe.version !== state.candidate.version || candidateProbe.phpVersion !== state.toolbox.phpVersion
		|| candidateProbe.api !== 'YamPdf\\mergeBytes' || comparatorProbe.schemaVersion !== 1
		|| comparatorProbe.version !== `${state.packageLock.packages[0]!.version} + FPDF ${state.packageLock.packages[1]!.version}`
		|| comparatorProbe.phpVersion !== state.toolbox.phpVersion) {
		throw new Error('Offline PHP installations do not match the candidate/comparator receipts or expected APIs.');
	}
	return {
		candidateAutoload: join(projectsDir, 'candidate/vendor/autoload.php'), comparatorAutoload: join(projectsDir, 'comparator/vendor/autoload.php'),
		candidateProbe, comparatorProbe, candidateInstall, comparatorInstall,
	};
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
			'-v', `${outputDir}:/output:ro`, state.toolbox.imageId, 'sh', '-c', `qpdf --check "$1" >&2 && ${renderEvidenceCommand}`, 'oracle', pdf], { timeout: 30_000, maxBuffer: 8 * 1024 * 1024 });
		const marker = textSeparator;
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
	const invocation = { participant, workloadId: workload.id, pair, order, wallMs: participantElapsedMs(sampler) ?? runResult.wallMs, containerWallMs: runResult.wallMs, exitCode: runResult.status, signal: runResult.signal ?? null,
		timedOut: runResult.timedOut, stdout: runResult.stdout, stderr: runResult.stderr, containerCleanup: runResult.cleanup,
		sampler, outputPath: output ? outputPath : null, outputBytes: output?.bytes ?? null, outputDigest: output?.sha256 ?? null,
		oracle, oracleStatus, pairOracle: null, pairOracleStatus: null, valid: oracleStatus === 'validated' && runResult.cleanup.ok && participantElapsedMs(sampler) !== null };
	await writeFile(join(runDir, 'attempts', `${String(order).padStart(2, '0')}-${sampleName}.json`), `${JSON.stringify(invocation, null, 2)}\n`);
	return invocation;
}

async function rasterPairOracle(workload: BenchmarkWorkload, yampdf: RenderInvocation & { outputPath: string }, weasyprint: RenderInvocation & { outputPath: string }, pair: number, state: Awaited<ReturnType<typeof verifyInputs>>, install: Awaited<ReturnType<typeof installWeasyComparator>>, runDir: string, runId: string, expectedPageCount: number, qpdfPageCounts: { yampdf: number; comparator: number }) {
	const outputDir = join(runDir, 'outputs');
	const name = `yampdf-bench-raster-${runId}-${String(pair).padStart(2, '0')}`;
	const helper = join(ROOT, 'tools/scripts/benchmark/raster_oracle_helper.py');
	const tolerance = workload.semantics.rasterTolerance;
	if (!tolerance) throw new Error('Render workload does not declare pixel comparison thresholds.');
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
	const status: RenderRasterReceipt['status'] = result.status === 0 && result.cleanup.ok && parsed.status === 'validated' && identityValidated
		? classifyRasterOutcome(parsed, tolerance)
		: parsed.status === 'invalid-output' ? 'invalid-output' : result.timedOut ? 'timed-out' : 'failed';
	const receipt = { oracle: 'Poppler raster + Pillow', status, version: state.toolbox.buildEvidence.observed.popplerVersion ?? 'not observed', toolboxId: state.toolbox.imageId, pillow: { expectedVersion: pillow.version, expectedWheelSha256: pillow.sha256, observedVersion: (parsed.pillow as { observedVersion?: unknown } | undefined)?.observedVersion ?? null }, identityValidated, exitCode: result.status, stdout: result.stdout, stderr: result.stderr, cleanup: result.cleanup, result: parsed };
	const path = join(runDir, 'oracles', `render-pair-${pair}.raster.json`);
	await writeFile(path, `${JSON.stringify(receipt, null, 2)}\n`);
	return { ...receipt, receiptPath: path, receiptDigest: evidenceDigest(receipt), status };
}

function hasRenderOutput(attempt: RenderInvocation): attempt is RenderInvocation & { outputPath: string; outputBytes: number; outputDigest: string } {
	return attempt.outputPath !== null && attempt.outputBytes !== null && attempt.outputDigest !== null;
}

function qpdfRenderPageCount(attempt: RenderInvocation): number | null {
	const semantic = attempt.oracle?.evidence;
	if (!semantic || typeof semantic !== 'object' || Array.isArray(semantic)) return null;
	const count = (semantic as Record<string, unknown>).pageCount;
	return typeof count === 'number' && Number.isSafeInteger(count) ? count : null;
}

function renderFailure(attempts: RenderInvocation[], workload: BenchmarkWorkload) {
	const failure = attempts.find(({ oracleStatus }) => oracleStatus !== 'validated')
		?? attempts.find(({ valid, pairOracleStatus }) => !valid || pairOracleStatus !== 'validated');
	if (!failure) return undefined;
	const semantic = failure.oracle?.evidence as ReturnType<typeof verifyRenderOutputEvidence> | undefined;
	const raster = failure.pairOracle?.result as Record<string, unknown> | undefined;
	return {
		workload: workload.id, pair: failure.pair, participant: failure.participant,
		semantic: failure.oracleStatus, raster: failure.pairOracleStatus,
		expectedPages: workload.semantics.outputPageCount, actualPages: semantic?.pageCount,
		expectedBox: semantic?.expectedBox, firstBox: semantic?.boxes[0], tolerancePt: MEDIA_BOX_TOLERANCE_PT,
		missingTextCount: semantic?.missingText.length,
		missingText: semantic?.missingText.slice(0, 12).map(marker => marker.slice(0, 100)),
		rasterTolerance: workload.semantics.rasterTolerance,
		yampdfSize: rasterSize(raster?.yampdfSize), comparatorSize: rasterSize(raster?.comparatorSize),
		meanLumaDifference: rasterMetric(raster?.meanLumaDifference), pixelsOver16Ratio: rasterMetric(raster?.pixelsOver16Ratio),
	};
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
				pairOracle = await rasterPairOracle(workload, yampdf, weasy, pair.pair, state, comparatorInstall, runDir, runId, expectedPages!, { yampdf: yamQpdfPageCount!, comparator: weasyQpdfPageCount! });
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
	const packageDigest = wheelLockPackageDigest(state.render!.wheelLock.wheels);
	const evidence = (participant: 'yampdf' | 'weasyprint') => {
		const selected = attempts.filter((attempt) => attempt.participant === participant);
		const good = selected.filter((attempt): attempt is RenderInvocation & { outputBytes: number; outputDigest: string; outputPath: string } => hasRenderOutput(attempt) && attempt.exitCode === 0 && attempt.containerCleanup.ok && attempt.valid === true && attempt.oracleStatus === 'validated' && attempt.pairOracleStatus === 'validated' && participantElapsedMs(attempt.sampler) !== null);
		const invalid = selected.find((attempt) => attempt.oracleStatus === 'invalid-output' || attempt.pairOracleStatus === 'invalid-output');
		const failed = selected.length - good.length;
		const version = participant === 'yampdf' ? state.receipt.version : state.render!.wheelLock.version;
		const digest = participant === 'yampdf' ? state.wheel.sha256 : packageDigest;
		const participantRecord = { language: 'python', library: participant === 'yampdf' ? 'yampdf' : 'weasyprint', version, packageDigest: participant === 'yampdf' ? `sha256:${digest}` : digest,
			runtime: String(good[0]?.sampler?.runtime ?? 'Python runtime unavailable'), engine: participant === 'yampdf' ? `${state.render!.engineVersion} sha256:${state.render!.engineSha256}` : null,
			source: participant === 'yampdf' ? 'unreleased-candidate' as const : 'public-release' as const };
		const invalidReceiptDigest = invalid?.pairOracle?.receiptDigest ?? invalid?.oracle?.receiptDigest;
		const result: BenchmarkEvidence['result'] = invalid && typeof invalidReceiptDigest === 'string' ? { status: 'invalid-output', reason: `Geometry, text, or raster oracle failed for pair ${invalid.pair}.`, oracleReceiptDigest: invalidReceiptDigest }
			: selected.some((attempt) => attempt.timedOut || attempt.pairOracleStatus === 'timed-out') ? { status: 'timed-out', reason: 'A participant or bounded oracle child timed out.' }
			: failed > 0 ? { status: 'failed', reason: `${failed} of ${selected.length} render invocations did not pass all independent oracles and cleanup.` }
			: { status: 'measured', failedAttempts: 0, observations: good.map((attempt) => ({ sample: { pair: attempt.pair, wallMs: participantElapsedMs(attempt.sampler)!,
				cpuMs: typeof attempt.sampler?.processTreeCpuMs === 'number' ? attempt.sampler.processTreeCpuMs : null,
				peakProcessTreeBytes: typeof attempt.sampler?.peakProcessTreeBytes === 'number' ? attempt.sampler.peakProcessTreeBytes : null,
				scratchBytes: null, outputBytes: attempt.outputBytes, outputDigest: `sha256:${attempt.outputDigest}` }, oracleReceiptDigest: String(attempt.pairOracle?.receiptDigest) })) };
		return { evidence: { schemaVersion: 1 as const, identity: { ...identity, inputDigest, profile: workload.profile, environment: env }, participant: participantRecord, result }, stats: { measuredSamples: good.length, failedAttempts: failed, medianWallMs: good.length ? median(good.map((entry) => participantElapsedMs(entry.sampler)!)) : null, ...sampleWallRange(good.map((entry) => participantElapsedMs(entry.sampler)!)) } };
	};
	const yampdf = evidence('yampdf'); const weasyprint = evidence('weasyprint');
	const summary = { schemaVersion: 1, runId, createdAt: new Date().toISOString(), workload: { id: workload.id, version: workload.version, operation: workload.operation, profile: workload.profile, corpus: workload.corpus, semantics: workload.semantics }, identity: { ...identity, inputDigest, environment: env },
		participants: { yampdf: { ...yampdf, package: state.wheel, worker: state.worker }, weasyprint: { ...weasyprint, comparator: state.render!.wheelLock, installation: comparatorInstall, packageDigest } },
		oracles: { independent: true, checked: attempts.length },
		pairing: { seed: '0x72656e64', order: pairs, sampleCount: SAMPLE_COUNT, warmups: 0, boundary: 'fresh constrained offline container per participant', sampleClock: 'participant helper monotonic elapsed time (package loading and operation); outer containerWallMs is retained in each attempt but excluded from samples' }, attempts, toolbox: state.toolbox, resourcePolicy: RENDER_RESOURCE_POLICY,
		engine: { version: state.render!.engineVersion, archiveSha256: state.render!.archiveSha256, executableSha256: state.render!.engineSha256 }, limitations: ['One deterministic single-page workload and three cold pairs; this does not represent whole-tree SDK performance.', 'Raster tolerance is the declared workload threshold; links, forms, complex CSS and multipage pagination remain uncovered.', 'Comparator package source is official PyPI; the comparison is offline after verified wheel staging.'] };
	await writeFile(join(runDir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
	const statuses = [yampdf.evidence.result.status, weasyprint.evidence.result.status];
	console.log(JSON.stringify({ runId, runDir, summaryPath: join(runDir, 'summary.json'), status: statuses.every((status) => status === 'measured') ? 'measured' : 'failed-or-invalid', sampleCountPerParticipant: SAMPLE_COUNT, failure: renderFailure(attempts, workload), comparator: `WeasyPrint ${state.render!.wheelLock.version}`, engine: state.render!.engineVersion }, null, 2));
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
		'-v', `${outputDir}:/output:ro`, imageId, 'sh', '-c', pdfEvidenceCommand, 'oracle', mountPath,
	], { timeout: 20_000, maxBuffer: 8 * 1024 * 1024 });
	let evidence: Record<string, unknown>;
	const boundary = json.stdout.indexOf(textSeparator);
	const graph = boundary < 0 ? json.stdout : json.stdout.slice(0, boundary);
	const extractedText = boundary < 0 ? '' : json.stdout.slice(boundary + textSeparator.length);
	let semanticsPassed: boolean | null = null;
	if (check.status === 0 && json.status === 0 && !check.timedOut && !json.timedOut) {
		try {
			evidence = verifyOutputEvidence(graph, extractedText, workload);
			semanticsPassed = evidence.passed === true;
		} catch (error) {
			evidence = { passed: false, reason: error instanceof Error ? error.message : String(error) };
			semanticsPassed = null;
		}
	} else {
		evidence = { passed: false, reason: 'qpdf or pdftotext could not produce a complete semantic receipt.' };
	}
	const status = classifyQpdfOutcome({
		checkExitCode: check.status, jsonExitCode: json.status,
		checkTimedOut: check.timedOut, jsonTimedOut: json.timedOut,
		cleanupOk: check.cleanup.ok && json.cleanup.ok, semanticsPassed,
	});
	const receipt = {
		oracle: 'qpdf', version: qpdfVersion, independentOf: 'all measured participant packages', status,
		check: { exitCode: check.status, signal: check.signal ?? null, stdout: check.stdout, stderr: check.stderr, cleanup: check.cleanup },
		json: { exitCode: json.status, signal: json.signal ?? null, stdout: graph, extractedText, stderr: json.stderr, cleanup: json.cleanup },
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
		participant, workloadId: workload.id, pair, order, wallMs: participantElapsedMs(sampler) ?? result.wallMs, containerWallMs: result.wallMs, exitCode: result.status, signal: result.signal ?? null,
		timedOut: result.timedOut, stdout: result.stdout, stderr: preparationError ? `${result.stderr}\n${preparationError}`.trim() : result.stderr,
		containerCleanup: result.cleanup, sampler, outputPath: outputBytes === null ? null : outputPath, outputBytes, outputDigest, oracle, oracleStatus, pairOracle: null, pairOracleStatus: null, valid,
	};
	await writeFile(join(runDir, 'attempts', `${String(order).padStart(2, '0')}-${sampleName}.json`), `${JSON.stringify(invocation, null, 2)}\n`);
	return invocation;
}

async function invokeJavaScriptParticipant(participant: 'yampdf' | 'pdf-lib', pair: number, order: number, state: JavaScriptBenchmarkState, install: Awaited<ReturnType<typeof installJavaScriptPackages>>, runDir: string, uid: number, gid: number, runId: string, workload: typeof smokeWorkload): Promise<Invocation> {
	const sampleName = `${workload.id}-${participant}-${String(pair).padStart(2, '0')}`;
	const outputDir = join(runDir, 'outputs');
	const scratchDir = join(runDir, 'scratch', sampleName);
	await Promise.all([mkdir(outputDir, { recursive: true }), mkdir(join(scratchDir, 'tmp'), { recursive: true })]);
	const outputPath = join(outputDir, `${sampleName}.pdf`);
	const containerName = `yampdf-bench-js-${runId}-${participant}-${String(pair).padStart(2, '0')}`;
	const helperPath = '/install/benchmark/participant.mjs';
	const policy = PDF_OPERATION_RESOURCE_POLICY;
	const runResult = runNamedContainer(containerName, [
		'run', '--name', containerName, '--rm', '--network', 'none', '--read-only',
		`--memory=${Math.floor(policy.memoryBytes / 1024 / 1024)}m`, `--memory-swap=${Math.floor(policy.memorySwapBytes / 1024 / 1024)}m`, `--cpus=${policy.cpuCount}`, `--pids-limit=${policy.pidsLimit}`, '--ulimit', `nofile=${policy.nofile}:${policy.nofile}`,
		'--user', `${uid}:${gid}`, '--tmpfs', `/tmp:rw,noexec,nosuid,size=${Math.floor(policy.tmpfsBytes / 1024 / 1024)}m`,
		'-v', `${join(runDir, 'inputs')}:/input:ro`, '-v', `${outputDir}:/output:rw`, '-v', `${scratchDir}:/scratch:rw`,
		'-v', `${install.target}:/install:ro`, '-v', `${state.workerPath}:/worker/yampdf-worker:ro`,
		'-e', 'YAMPDF_WORKER=/worker/yampdf-worker', '-e', 'YAMPDF_OFFLINE=1', '-e', 'YAMPDF_WORKER_CACHE=/tmp/yampdf-worker-cache',
		'-e', 'TMPDIR=/scratch/tmp', state.toolbox.imageId, 'node', helperPath, participant, String(workload.corpus.sourceCount),
		'/input/manifest.json', `/output/${basename(outputPath)}`,
	], { timeout: DEFAULT_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024 });
	let sampler: Record<string, unknown> | null = null;
	try {
		const parsed = parseJson<Record<string, unknown>>(runResult.stdout.trim(), `${participant} sampler receipt`);
		const expectedVersion = participant === 'yampdf' ? state.npmPackage.version : state.npmPackageLock.version;
		if (parsed.schemaVersion !== 1 || parsed.participant !== participant || parsed.version !== expectedVersion || parsed.runtime !== `v${state.toolbox.nodeVersion}`) {
			throw new Error('JavaScript participant or runtime identity does not match the admitted package and toolbox.');
		}
		sampler = parsed;
	} catch { /* raw child streams below preserve missing or invalid sampler evidence */ }
	let outputBytes: number | null = null;
	let outputDigest: string | null = null;
	try { const output = await hashFile(outputPath); outputBytes = output.bytes; outputDigest = output.sha256; }
	catch { /* missing output is an attributable failed attempt */ }
	let oracle: Record<string, unknown> | null = null;
	let oracleStatus: Invocation['oracleStatus'] = null;
	if (runResult.status === 0 && outputBytes !== null && outputDigest !== null) {
		try {
			oracle = await qpdfOracle(outputPath, runDir, uid, gid, runId, sampleName, state.toolbox.imageId, state.toolbox.qpdfVersion, workload);
			oracleStatus = oracle.status as Invocation['oracleStatus'];
		} catch (error) {
			oracleStatus = 'failed';
			const failure = qpdfExecutionFailureReceipt({ version: state.toolbox.qpdfVersion, workloadId: workload.id, pair, participant, outputPath, outputBytes, outputDigest,
				error: error instanceof Error ? error.message : String(error) });
			const receiptPath = join(runDir, 'oracles', `${sampleName}.qpdf.json`);
			let receiptWriteError: string | null = null;
			try { await writeFile(receiptPath, `${JSON.stringify(failure, null, 2)}\n`); }
			catch (writeError) { receiptWriteError = writeError instanceof Error ? writeError.message : String(writeError); }
			oracle = { ...failure, receiptPath: receiptWriteError ? null : receiptPath, receiptWriteError };
		}
	}
	const invocation: Invocation = {
		participant, workloadId: workload.id, pair, order, wallMs: participantElapsedMs(sampler) ?? runResult.wallMs, containerWallMs: runResult.wallMs, exitCode: runResult.status, signal: runResult.signal ?? null,
		timedOut: runResult.timedOut, stdout: runResult.stdout, stderr: runResult.stderr, containerCleanup: runResult.cleanup,
		sampler, outputPath: outputBytes === null ? null : outputPath, outputBytes, outputDigest, oracle, oracleStatus,
		pairOracle: null, pairOracleStatus: null, valid: oracleStatus === 'validated' && runResult.cleanup.ok,
	};
	await writeFile(join(runDir, 'attempts', `${String(order).padStart(2, '0')}-${sampleName}.json`), `${JSON.stringify(invocation, null, 2)}\n`);
	return invocation;
}

async function invokePhpParticipant(participant: 'yampdf' | 'fpdi', pair: number, order: number, state: PhpBenchmarkState, install: PhpInstallState, runDir: string, uid: number, gid: number, runId: string, workload: typeof smokeWorkload): Promise<Invocation> {
	const sampleName = `${workload.id}-${participant}-${String(pair).padStart(2, '0')}`;
	const outputDir = join(runDir, 'outputs');
	const scratchDir = join(runDir, 'scratch', sampleName);
	await Promise.all([mkdir(outputDir, { recursive: true }), mkdir(join(scratchDir, 'tmp'), { recursive: true })]);
	const outputPath = join(outputDir, `${sampleName}.pdf`);
	const containerName = `yampdf-bench-php-${runId}-${participant}-${String(pair).padStart(2, '0')}`;
	const autoload = participant === 'yampdf' ? '/install/projects/candidate/vendor/autoload.php' : '/install/projects/comparator/vendor/autoload.php';
	const dockerArgs = [
		'run', '--name', containerName, '--rm', '--network', 'none', '--read-only',
		`--memory=${Math.floor(PDF_OPERATION_RESOURCE_POLICY.memoryBytes / 1024 / 1024)}m`, `--memory-swap=${Math.floor(PDF_OPERATION_RESOURCE_POLICY.memorySwapBytes / 1024 / 1024)}m`,
		`--cpus=${PDF_OPERATION_RESOURCE_POLICY.cpuCount}`, `--pids-limit=${PDF_OPERATION_RESOURCE_POLICY.pidsLimit}`, '--ulimit', `nofile=${PDF_OPERATION_RESOURCE_POLICY.nofile}:${PDF_OPERATION_RESOURCE_POLICY.nofile}`,
		'--user', `${uid}:${gid}`, '--tmpfs', `/tmp:rw,noexec,nosuid,size=${Math.floor(PDF_OPERATION_RESOURCE_POLICY.tmpfsBytes / 1024 / 1024)}m`,
		'-v', `${join(runDir, 'inputs')}:/input:ro`, '-v', `${outputDir}:/output:rw`, '-v', `${scratchDir}:/scratch:rw`,
		'-v', `${join(runDir, 'php-install')}:/install:ro`, '-v', `${join(runDir, 'php-install/benchmark/participant.php')}:/participant.php:ro`,
		'-e', 'TMPDIR=/scratch/tmp',
	];
	if (participant === 'yampdf') {
		dockerArgs.push('-v', `${state.workerPath}:/worker/yampdf-worker:ro`, '-e', 'YAMPDF_WORKER=/worker/yampdf-worker', '-e', 'YAMPDF_OFFLINE=1', '-e', 'YAMPDF_WORKER_CACHE=/tmp/yampdf-worker-cache');
	}
	dockerArgs.push(state.toolbox.imageId, 'php', '/participant.php', participant, '/input/manifest.json', `/output/${basename(outputPath)}`, autoload, String(workload.corpus.sourceCount));
	let runResult: ReturnType<typeof runNamedContainer>;
	try {
		runResult = runNamedContainer(containerName, dockerArgs, { timeout: DEFAULT_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024 });
	} catch (error) {
		const failure = error instanceof Error ? error.message : String(error);
		runResult = { status: null, signal: null, stdout: '', stderr: failure, wallMs: 0,
			cleanup: { exitCode: null, stdout: '', stderr: 'No container cleanup result was produced.', ok: false }, timedOut: false } as ReturnType<typeof runNamedContainer>;
	}
	let sampler: Record<string, unknown> | null = null;
	try {
		const parsed = parseJson<Record<string, unknown>>(runResult.stdout.trim(), `${participant} PHP sampler receipt`);
		const expectedVersion = participant === 'yampdf' ? state.candidate.version : install.comparatorProbe.version;
		if (parsed.schemaVersion !== 1 || parsed.participant !== participant || parsed.version !== expectedVersion || parsed.runtime !== `PHP ${state.toolbox.phpVersion}`) {
			throw new Error('PHP participant or runtime identity does not match the admitted package and toolbox.');
		}
		sampler = parsed;
	} catch { /* raw child streams below preserve missing or invalid sampler evidence */ }
	let outputBytes: number | null = null;
	let outputDigest: string | null = null;
	try { const output = await hashFile(outputPath); outputBytes = output.bytes; outputDigest = output.sha256; }
	catch { /* missing output is an attributable failed attempt */ }
	let oracle: Record<string, unknown> | null = null;
	let oracleStatus: Invocation['oracleStatus'] = null;
	if (runResult.status === 0 && outputBytes !== null && outputDigest !== null) {
		try {
			oracle = await qpdfOracle(outputPath, runDir, uid, gid, runId, sampleName, state.toolbox.imageId, state.toolbox.qpdfVersion, workload);
			oracleStatus = oracle.status as Invocation['oracleStatus'];
		} catch (error) {
			oracleStatus = 'failed';
			const failure = qpdfExecutionFailureReceipt({ version: state.toolbox.qpdfVersion, workloadId: workload.id, pair, participant, outputPath, outputBytes, outputDigest,
				error: error instanceof Error ? error.message : String(error) });
			const receiptPath = join(runDir, 'oracles', `${sampleName}.qpdf.json`);
			let receiptWriteError: string | null = null;
			try { await writeFile(receiptPath, `${JSON.stringify(failure, null, 2)}\n`); }
			catch (writeError) { receiptWriteError = writeError instanceof Error ? writeError.message : String(writeError); }
			oracle = { ...failure, receiptPath: receiptWriteError ? null : receiptPath, receiptWriteError };
		}
	}
	const invocation: Invocation = {
		participant, workloadId: workload.id, pair, order, wallMs: participantElapsedMs(sampler) ?? runResult.wallMs, containerWallMs: runResult.wallMs, exitCode: runResult.status, signal: runResult.signal ?? null,
		timedOut: runResult.timedOut, stdout: runResult.stdout, stderr: runResult.stderr, containerCleanup: runResult.cleanup,
		sampler, outputPath: outputBytes === null ? null : outputPath, outputBytes, outputDigest, oracle, oracleStatus,
		pairOracle: null, pairOracleStatus: null, valid: oracleStatus === 'validated' && runResult.cleanup.ok && sampler !== null,
	};
	await writeFile(join(runDir, 'attempts', `${String(order).padStart(2, '0')}-${sampleName}.json`), `${JSON.stringify(invocation, null, 2)}\n`);
	return invocation;
}

function warmSessionOrder(): Array<{ pair: number; participants: Array<'yampdf' | 'pypdf'> }> {
	let state = 0x5741524d;
	const next = () => { state = (state * 1664525 + 1013904223) >>> 0; return state; };
	return Array.from({ length: WARM_SESSION_PLAN.sessionCount }, (_, index) => ({
		pair: index + 1,
		participants: next() & 1 ? ['yampdf', 'pypdf'] : ['pypdf', 'yampdf'],
	}));
}

function finiteNumber(value: unknown): number | null {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

async function invokeWarmSession(participant: 'yampdf' | 'pypdf', pair: number, order: number, state: Awaited<ReturnType<typeof verifyInputs>>, runDir: string, installDir: string, uid: number, gid: number, runId: string, workload: typeof smokeWorkload): Promise<WarmSessionAttempt> {
	const outputDir = join(runDir, 'outputs');
	const sessionLabel = `${workload.id}-${participant}-session-${String(pair).padStart(2, '0')}`;
	const prefix = sessionLabel;
	const containerName = `yampdf-bench-warm-${runId}-${participant}-${String(pair).padStart(2, '0')}`;
	const helper = join(ROOT, 'tools/scripts/benchmark/participant_helper.py');
	const policy = PDF_OPERATION_RESOURCE_POLICY;
	const installPath = installDir;
	const pythonPath = '/install/product/yampdf/bindings/python/src';
	let execution: ReturnType<typeof runNamedContainer> | undefined;
	let preparationError: string | null = null;
	try {
		await mkdir(outputDir, { recursive: true });
		execution = runNamedContainer(containerName, [
			'run', '--name', containerName, '--rm', '--network', 'none', '--read-only',
			`--memory=${Math.floor(policy.memoryBytes / 1024 / 1024)}m`, `--memory-swap=${Math.floor(policy.memorySwapBytes / 1024 / 1024)}m`, `--cpus=${policy.cpuCount}`, `--pids-limit=${policy.pidsLimit}`, '--ulimit', `nofile=${policy.nofile}:${policy.nofile}`,
			'--user', `${uid}:${gid}`, '--tmpfs', `/tmp:rw,noexec,nosuid,size=${Math.floor(policy.tmpfsBytes / 1024 / 1024)}m`,
			'-v', `${join(runDir, 'inputs')}:/input:ro`, '-v', `${outputDir}:/output:rw`, '-v', `${join(runDir, 'scratch')}:/scratch:rw`,
			'-v', `${installPath}:/install:ro`, '-v', `${state.workerPath}:/worker/yampdf-worker:ro`, '-v', `${helper}:/participant.py:ro`,
			'-e', `PYTHONPATH=${pythonPath}`, '-e', 'PYTHONDONTWRITEBYTECODE=1', '-e', 'PYTHONUNBUFFERED=1', '-e', 'TMPDIR=/scratch',
			'-e', 'YAMPDF_WORKER=/worker/yampdf-worker', state.toolbox.imageId, 'python3', '/participant.py', participant,
			'/input/manifest.json', '/output', '--warm-session', String(WARM_SESSION_PLAN.measuredOperations), String(WARM_SESSION_PLAN.warmupOperations), prefix,
		], { timeout: DEFAULT_TIMEOUT_MS * (WARM_SESSION_PLAN.measuredOperations + WARM_SESSION_PLAN.warmupOperations), maxBuffer: 8 * 1024 * 1024 });
	} catch (error) { preparationError = error instanceof Error ? error.message : String(error); }
	const result = execution ?? {
		status: null, signal: null, stdout: '', stderr: preparationError ?? 'Warm participant container did not start.', wallMs: 0,
		cleanup: { exitCode: null, stdout: '', stderr: 'No container cleanup result was produced.', ok: false }, timedOut: false,
	} as ReturnType<typeof runNamedContainer>;
	let sampler: Record<string, unknown> | null = null;
	let samplerError: string | null = null;
	try {
		const parsed = parseJson<Record<string, unknown>>(result.stdout.trim(), `${participant} warm-session sampler receipt`);
		const expectedVersion = participant === 'yampdf' ? state.receipt.version : state.pypdf.version;
		const expectedWorkerBoundary = participant === 'yampdf' ? 'YamPdf starts a fresh native worker for each merge_bytes call' : 'pypdf operates in the reused Python process';
		const observedWarmups = Array.isArray(parsed.warmups) ? parsed.warmups.length : -1;
		const observedSamples = Array.isArray(parsed.observations) ? parsed.observations.length : -1;
		if (parsed.schemaVersion !== 1 || parsed.participant !== participant || parsed.version !== expectedVersion
			|| parsed.boundary !== 'one Python process with imported SDK reused across operations'
			|| parsed.workerBoundary !== expectedWorkerBoundary
			|| observedWarmups !== WARM_SESSION_PLAN.warmupOperations || observedSamples !== WARM_SESSION_PLAN.measuredOperations) {
			throw new Error('Warm-session participant identity, boundary, or repetition count differs from the declared plan.');
		}
		sampler = parsed;
	} catch (error) { samplerError = error instanceof Error ? error.message : String(error); }
	const rawWarmups = Array.isArray(sampler?.warmups) ? sampler.warmups as Array<Record<string, unknown>> : [];
	const rawObservations = Array.isArray(sampler?.observations) ? sampler.observations as Array<Record<string, unknown>> : [];
	const planned: Array<{ kind: 'warmup' | 'measured'; repetition: number; path: string; receipt: Record<string, unknown> | undefined }> = [
		...Array.from({ length: WARM_SESSION_PLAN.warmupOperations }, (_, index) => ({ kind: 'warmup' as const, repetition: index + 1, path: `${prefix}-warmup-${String(index + 1).padStart(2, '0')}.pdf`, receipt: rawWarmups[index] })),
		...Array.from({ length: WARM_SESSION_PLAN.measuredOperations }, (_, index) => ({ kind: 'measured' as const, repetition: index + 1, path: `${prefix}-sample-${String(index + 1).padStart(2, '0')}.pdf`, receipt: rawObservations[index] })),
	];
	const outputs: WarmOutputAttempt[] = [];
	for (const item of planned) {
		const outputPath = join(outputDir, item.path);
		const reportedPath = item.receipt?.outputPath;
		const safeReportedPath = typeof reportedPath === 'string' && basename(reportedPath) === reportedPath && reportedPath === item.path;
		let outputBytes: number | null = null;
		let outputDigest: string | null = null;
		try { const file = await hashFile(outputPath); outputBytes = file.bytes; outputDigest = file.sha256; }
		catch { /* Missing outputs remain explicit failures in this session. */ }
		let oracle: Record<string, unknown> | null = null;
		let status: WarmOutputAttempt['status'] = 'failed';
		if (outputBytes !== null && outputDigest !== null) {
			const oracleName = `${sessionLabel}-${item.kind}-${String(item.repetition).padStart(2, '0')}`;
			try {
				oracle = await qpdfOracle(outputPath, runDir, uid, gid, runId, oracleName, state.toolbox.imageId, state.toolbox.qpdfVersion, workload);
				status = oracle.status === 'validated' && oracle.passed === true ? 'validated' : oracle.status === 'invalid-output' ? 'invalid-output' : 'failed';
			} catch (error) {
				const failure = qpdfExecutionFailureReceipt({ version: state.toolbox.qpdfVersion, workloadId: workload.id, pair, participant, outputPath, outputBytes, outputDigest,
					error: error instanceof Error ? error.message : String(error) });
				const receiptPath = join(runDir, 'oracles', `${oracleName}.qpdf.json`);
				let receiptWriteError: string | null = null;
				try { await writeFile(receiptPath, `${JSON.stringify(failure, null, 2)}\n`); }
				catch (writeError) { receiptWriteError = writeError instanceof Error ? writeError.message : String(writeError); }
				oracle = { ...failure, receiptPath: receiptWriteError ? null : receiptPath, receiptWriteError, receiptDigest: evidenceDigest(failure) };
			}
		}
		const reportedWallMs = finiteNumber(item.receipt?.apiWallMs);
		const reportedCpuMs = finiteNumber(item.receipt?.processTreeCpuMs);
		const receiptMatches = safeReportedPath && finiteNumber(item.receipt?.outputBytes) === outputBytes && reportedWallMs !== null;
		if (!receiptMatches && status === 'validated') status = 'failed';
		outputs.push({ kind: item.kind, repetition: item.repetition, outputPath, outputBytes, outputDigest,
			apiWallMs: reportedWallMs, processTreeCpuMs: reportedCpuMs, oracle, status });
	}
	const invalidOutput = outputs.some(({ status }) => status === 'invalid-output');
	const allOutputsValid = outputs.length === planned.length && outputs.every(({ status }) => status === 'validated');
	const sessionStatus: WarmSessionAttempt['status'] = result.timedOut ? 'timed-out'
		: invalidOutput ? 'invalid-output'
		: result.status === 0 && result.cleanup.ok && sampler !== null && allOutputsValid ? 'validated' : 'failed';
	return {
		participant, pair, order, exitCode: result.status, signal: result.signal ?? null, timedOut: result.timedOut,
		stdout: result.stdout, stderr: [result.stderr, preparationError, samplerError].filter(Boolean).join('\n'), containerCleanup: result.cleanup,
		sampler, sessionPeakProcessTreeBytes: finiteNumber(sampler?.sessionPeakProcessTreeBytes),
		workerBoundary: typeof sampler?.workerBoundary === 'string' ? sampler.workerBoundary : null,
		startupMs: finiteNumber(sampler?.startupMs), outputs, status: sessionStatus,
	};
}

function warmEvidenceFor(participant: 'yampdf' | 'pypdf', attempts: WarmSessionAttempt[], state: Awaited<ReturnType<typeof verifyInputs>>, identity: ReturnType<typeof workloadIdentity>, inputDigest: string, environmentRecord: ReturnType<typeof environment>, workload: typeof smokeWorkload) {
	const selected = attempts.filter((attempt) => attempt.participant === participant);
	const samples = selected.flatMap((session) => session.outputs.filter((output) => output.kind === 'measured').map((output) => ({ session, output })));
	const good = samples.filter(({ session, output }) => session.status === 'validated' && output.status === 'validated' && output.outputBytes !== null && output.outputDigest !== null && output.apiWallMs !== null);
	const invalid = selected.flatMap((session) => session.outputs.map((output) => ({ session, output }))).find(({ output }) => output.status === 'invalid-output');
	const expectedOperationAttempts = WARM_SESSION_PLAN.sessionCount * (WARM_SESSION_PLAN.warmupOperations + WARM_SESSION_PLAN.measuredOperations);
	const failedAttempts = selected.reduce((count, session) => count + session.outputs.filter(({ status }) => status !== 'validated').length, 0)
		+ selected.filter((session) => session.status !== 'validated' && !session.outputs.some(({ status: outputStatus }) => outputStatus !== 'validated')).length;
	const version = participant === 'yampdf' ? state.receipt.version : state.pypdf.version;
	const packageDigest = participant === 'yampdf' ? state.wheel.sha256 : state.pypdf.wheelSha256;
	const identityRecord = { ...identity, inputDigest, profile: workload.profile, environment: environmentRecord };
	const oracleDigest = (value: Record<string, unknown> | null) => typeof value?.receiptDigest === 'string' ? value.receiptDigest : 'unavailable';
	const result: BenchmarkEvidence['result'] = invalid ? { status: 'invalid-output', reason: `qpdf rejected a warm output in paired session ${invalid.session.pair}.`, oracleReceiptDigest: oracleDigest(invalid.output.oracle) }
		: selected.length !== WARM_SESSION_PLAN.sessionCount || selected.some(({ status }) => status === 'timed-out') ? { status: 'timed-out', reason: 'A warm session exceeded its bounded timeout.' }
		: selected.some(({ status }) => status !== 'validated') || good.length !== WARM_SESSION_PLAN.sessionCount * WARM_SESSION_PLAN.measuredOperations
			? { status: 'failed', reason: `${failedAttempts || expectedOperationAttempts - good.length} of ${expectedOperationAttempts} warm-up or measured merge outputs did not pass execution, cleanup, and qpdf validation.` }
		: {
			status: 'measured', failedAttempts: 0,
			observations: good.map(({ session, output }) => ({ sample: {
				wallMs: output.apiWallMs!, cpuMs: output.processTreeCpuMs, peakProcessTreeBytes: null, scratchBytes: null,
				outputBytes: output.outputBytes!, outputDigest: `sha256:${output.outputDigest}`, pair: session.pair, repetition: output.repetition,
			} satisfies BenchmarkSample, oracleReceiptDigest: oracleDigest(output.oracle) })),
		};
	const walls = good.map(({ output }) => output.apiWallMs!);
	const totalWallMs = walls.reduce((sum, value) => sum + value, 0);
	const peaks = selected.map(({ sessionPeakProcessTreeBytes }) => sessionPeakProcessTreeBytes).filter((value): value is number => value !== null);
	return {
		evidence: { schemaVersion: 1 as const, identity: identityRecord, participant: {
			language: 'python', library: participant === 'yampdf' ? 'yampdf' : 'pypdf', version, packageDigest: `sha256:${packageDigest}`,
			runtime: String(selected.find(({ sampler }) => typeof sampler?.runtime === 'string')?.sampler?.runtime ?? 'Python runtime unavailable'), engine: null,
			source: participant === 'yampdf' ? 'unreleased-candidate' as const : 'public-release' as const,
		}, result },
		stats: {
			sessionCount: selected.length, warmupOperationsPerSession: WARM_SESSION_PLAN.warmupOperations, measuredOperationsPerSession: WARM_SESSION_PLAN.measuredOperations,
			measuredSamples: good.length, failedAttempts, medianWallMs: walls.length ? median(walls) : null,
			minWallMs: walls.length ? Math.min(...walls) : null, maxWallMs: walls.length ? Math.max(...walls) : null,
			spread: 'sample min/max across paired warm operations; no confidence interval is inferred',
			throughputOperationsPerSecond: totalWallMs > 0 ? good.length * 1000 / totalWallMs : null,
			sessionPeakProcessTreeBytes: peaks.length ? Math.max(...peaks) : null,
			processTreeMemoryScope: 'one high-water mark per whole warm session; not attributed to individual operations',
		},
	};
}

async function runWarmMemoryWorkload(workload: typeof smokeWorkload, state: Awaited<ReturnType<typeof verifyInputs>>, runDir: string, runId: string, installDir: string, inputDigest: string, uid: number, gid: number) {
	const order = warmSessionOrder();
	const attempts: WarmSessionAttempt[] = [];
	let sequence = 0;
	for (const pair of order) {
		for (const participant of pair.participants) {
			sequence += 1;
			const attempt = await invokeWarmSession(participant, pair.pair, sequence, state, runDir, installDir, uid, gid, runId, workload);
			attempts.push(attempt);
			await writeFile(join(runDir, 'attempts', `${String(sequence).padStart(2, '0')}-${workload.id}-${participant}-session-${String(pair.pair).padStart(2, '0')}.json`), `${JSON.stringify(attempt, null, 2)}\n`);
		}
	}
	const identity = workloadIdentity(workload);
	const env = environment(state.toolbox.imageId, workload);
	const yampdf = warmEvidenceFor('yampdf', attempts, state, identity, inputDigest, env, workload);
	const pypdf = warmEvidenceFor('pypdf', attempts, state, identity, inputDigest, env, workload);
	const receipt = {
		schemaVersion: 1, runId, createdAt: new Date().toISOString(),
		workload: { id: workload.id, version: workload.version, operation: workload.operation, profile: workload.profile, corpus: workload.corpus, semantics: workload.semantics },
		identity: { ...identity, inputDigest, environment: env },
		participants: { yampdf: { ...yampdf, package: state.wheel, worker: state.worker }, pypdf: { ...pypdf, package: state.pypdf } },
		pairing: { seed: '0x5741524d', order, sampleCount: WARM_SESSION_PLAN.sessionCount * WARM_SESSION_PLAN.measuredOperations,
			pairedSessions: WARM_SESSION_PLAN.sessionCount, warmupOperationsPerSession: WARM_SESSION_PLAN.warmupOperations,
			measuredOperationsPerSession: WARM_SESSION_PLAN.measuredOperations,
			boundary: 'one fresh constrained container and Python process per participant session; each session performs warm-up then repeated operations',
			operationTiming: 'monotonic perf_counter_ns around public API call plus output write; input decoding and qpdf verification are outside timed intervals',
			workerBoundary: 'YamPdf reuses its imported Python SDK, but merge_bytes starts a fresh native worker on every operation; worker startup remains inside each timed API call.' },
		attempts, toolbox: state.toolbox, resourcePolicy: PDF_OPERATION_RESOURCE_POLICY,
		oracles: { qpdfVersion: state.toolbox.qpdfVersion, independent: true, expectedPageCount: workload.semantics.outputPageCount, checked: attempts.reduce((count, attempt) => count + attempt.outputs.filter(({ status }) => status === 'validated' || status === 'invalid-output').length, 0) },
		limitations: [
			'This is a warm Python SDK/session measurement after one untimed warm-up operation; it does not claim a warm or reused YamPdf worker, because each merge_bytes call launches a fresh worker.',
			'Each operation uses the same ten deterministic single-page PDFs; qpdf validates every warm-up and measured output independently before samples count.',
			'Input decoding, package installation/import startup, and independent qpdf validation are outside timed API intervals; output creation is inside the measured API call.',
			'CPU deltas are cgroup usage deltas around each call when available. Memory high-water is reported once per whole session and is not attributed to individual operations.',
			'Host filesystem cache state is uncontrolled; the warm label refers only to the same Python process and imported SDK package within each session.',
		],
	};
	const summaryPath = join(runDir, 'summary.json');
	await writeFile(summaryPath, `${JSON.stringify(receipt, null, 2)}\n`);
	const statuses = [yampdf.evidence.result.status, pypdf.evidence.result.status];
	console.log(JSON.stringify({ runId, runDir, summaryPath, status: statuses.every((status) => status === 'measured') ? 'measured' : 'failed-or-invalid', sampleCountPerParticipant: WARM_SESSION_PLAN.sessionCount * WARM_SESSION_PLAN.measuredOperations, qpdfVersion: state.toolbox.qpdfVersion }, null, 2));
	if (!statuses.every((status) => status === 'measured')) process.exitCode = 1;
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
	const good = attempts.filter((attempt) => attempt.exitCode === 0 && attempt.containerCleanup.ok && attempt.sampler !== null && attempt.valid === true && attempt.oracleStatus === 'validated' && attempt.outputBytes !== null && attempt.outputDigest !== null && participantElapsedMs(attempt.sampler) !== null);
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
					wallMs: participantElapsedMs(attempt.sampler)!,
					cpuMs: typeof attempt.sampler?.processTreeCpuMs === 'number' ? attempt.sampler.processTreeCpuMs : null,
					peakProcessTreeBytes: typeof attempt.sampler?.peakProcessTreeBytes === 'number' ? attempt.sampler.peakProcessTreeBytes : null,
					scratchBytes: null,
					outputBytes: attempt.outputBytes!, outputDigest: `sha256:${attempt.outputDigest}`, pair: attempt.pair,
				} satisfies BenchmarkSample,
				oracleReceiptDigest: String((attempt.oracle as { receiptDigest?: unknown } | null)?.receiptDigest ?? 'unavailable'),
			})),
		},
	};
	const wallValues = good.map(({ sampler }) => participantElapsedMs(sampler)!);
	return {
		evidence,
		stats: {
			measuredSamples: good.length, failedAttempts, medianWallMs: wallValues.length ? median(wallValues) : null,
			minWallMs: wallValues.length ? Math.min(...wallValues) : null, maxWallMs: wallValues.length ? Math.max(...wallValues) : null,
			spread: 'sample min/max only; three smoke pairs are not a confidence interval', candidateSpeedup: null,
		},
	};
}

function seededJavaScriptOrder(): Array<{ pair: number; participants: Array<'yampdf' | 'pdf-lib'> }> {
	let state = 0x4a535041;
	const next = () => { state = (state * 1664525 + 1013904223) >>> 0; return state; };
	return Array.from({ length: SAMPLE_COUNT }, (_, pair) => ({
		pair: pair + 1,
		participants: next() & 1 ? ['yampdf', 'pdf-lib'] : ['pdf-lib', 'yampdf'],
	}));
}

function evidenceForJavaScript(participant: 'yampdf' | 'pdf-lib', attempts: Invocation[], state: JavaScriptBenchmarkState, identity: ReturnType<typeof workloadIdentity>, inputDigest: string, environmentRecord: ReturnType<typeof environment>, workload: BenchmarkWorkload) {
	const good = attempts.filter((attempt) => attempt.exitCode === 0 && attempt.containerCleanup.ok && attempt.sampler !== null && attempt.valid === true
		&& attempt.oracleStatus === 'validated' && attempt.outputBytes !== null && attempt.outputDigest !== null && participantElapsedMs(attempt.sampler) !== null);
	const invalid = attempts.find((attempt) => attempt.oracleStatus === 'invalid-output');
	const timedOut = attempts.some((attempt) => attempt.timedOut || attempt.oracleStatus === 'timed-out');
	const failedAttempts = attempts.length - good.length;
	const isYampdf = participant === 'yampdf';
	const version = isYampdf ? state.npmPackage.version : state.npmPackageLock.version;
	const packageDigest = isYampdf ? state.npmPackage.sha256 : evidenceDigest(state.npmPackageLock.packages.map(({ filename, sha256 }) => ({ filename, sha256 })));
	const result: BenchmarkEvidence['result'] = invalid ? {
		status: 'invalid-output', reason: `qpdf rejected or mismatched output in pair ${invalid.pair}.`,
		oracleReceiptDigest: String((invalid.oracle as { receiptDigest?: unknown } | null)?.receiptDigest ?? 'unavailable'),
	} : timedOut ? { status: 'timed-out', reason: 'A JavaScript participant or qpdf child exceeded its bounded timeout.' }
		: failedAttempts > 0 ? { status: 'failed', reason: `${failedAttempts} of ${attempts.length} JavaScript child invocations, cleanups, or qpdf checks failed.` }
		: { status: 'measured', failedAttempts: 0, observations: good.map((attempt) => ({
			sample: {
				wallMs: participantElapsedMs(attempt.sampler)!,
				cpuMs: typeof attempt.sampler?.processTreeCpuMs === 'number' ? attempt.sampler.processTreeCpuMs : null,
				peakProcessTreeBytes: typeof attempt.sampler?.peakProcessTreeBytes === 'number' ? attempt.sampler.peakProcessTreeBytes : null,
				scratchBytes: null, outputBytes: attempt.outputBytes!, outputDigest: `sha256:${attempt.outputDigest}`, pair: attempt.pair,
			} satisfies BenchmarkSample,
			oracleReceiptDigest: String((attempt.oracle as { receiptDigest?: unknown } | null)?.receiptDigest ?? 'unavailable'),
		})) };
	const walls = good.map(({ sampler }) => participantElapsedMs(sampler)!);
	return {
		evidence: {
			schemaVersion: 1,
			identity: { ...identity, inputDigest, profile: workload.profile, environment: environmentRecord },
			participant: {
				language: 'javascript', library: isYampdf ? 'yampdf' : 'pdf-lib', version,
				packageDigest: isYampdf ? `sha256:${packageDigest}` : packageDigest, runtime: `Node ${state.toolbox.nodeVersion}`, engine: null, source: 'public-release',
			},
			result,
		},
		stats: {
			measuredSamples: good.length, failedAttempts, medianWallMs: walls.length ? median(walls) : null,
			minWallMs: walls.length ? Math.min(...walls) : null, maxWallMs: walls.length ? Math.max(...walls) : null,
			spread: 'sample min/max across three paired cold-process operations; not a confidence interval',
			throughputOperationsPerSecond: walls.length && walls.reduce((sum, value) => sum + value, 0) > 0
				? walls.length * 1000 / walls.reduce((sum, value) => sum + value, 0) : null,
		},
	};
}

async function runJavaScriptWorkload(args: Args, workload: BenchmarkWorkload) {
	const state = await verifyJavaScriptInputs(args, workload);
	const runId = randomUUID();
	const runDir = resolve(args.output ?? join(ROOT, '.cache/yampdf/benchmarks', `smoke-${runId}`));
	await mkdir(runDir, { recursive: true });
	await Promise.all(['inputs', 'outputs', 'scratch', 'attempts', 'oracles'].map((name) => mkdir(join(runDir, name), { recursive: true })));
	const { manifest, digest: inputDigest } = await writeInputs(join(runDir, 'inputs'), workload);
	await writeFile(join(runDir, 'inputs/manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
	const stagedWorker = join(runDir, 'worker/yampdf-worker');
	await mkdir(dirname(stagedWorker), { recursive: true });
	await copyFile(state.workerPath, stagedWorker);
	await chmod(stagedWorker, 0o755);
	state.workerPath = stagedWorker;
	const uid = process.getuid?.() ?? 1000;
	const gid = process.getgid?.() ?? 1000;
	const install = await installJavaScriptPackages(state, runDir, uid, gid, runId);
	const order = seededJavaScriptOrder();
	const attempts: Invocation[] = [];
	let sequence = 0;
	for (const pair of order) {
		for (const participant of pair.participants) {
			sequence += 1;
			const attempt = await invokeJavaScriptParticipant(participant, pair.pair, sequence, state, install, runDir, uid, gid, runId, workload as typeof smokeWorkload);
			attempts.push(attempt);
		}
	}
	const identity = workloadIdentity(workload);
	const env = environment(state.toolbox.imageId, workload);
	const yampdf = evidenceForJavaScript('yampdf', attempts.filter(({ participant }) => participant === 'yampdf'), state, identity, inputDigest, env, workload);
	const pdfLib = evidenceForJavaScript('pdf-lib', attempts.filter(({ participant }) => participant === 'pdf-lib'), state, identity, inputDigest, env, workload);
	const receipt = {
		schemaVersion: 1, runId, createdAt: new Date().toISOString(),
		workload: { id: workload.id, version: workload.version, operation: workload.operation, profile: workload.profile, corpus: workload.corpus, semantics: workload.semantics },
		identity: { ...identity, inputDigest, environment: env },
		participants: {
			yampdf: { evidence: yampdf.evidence, stats: yampdf.stats, package: state.npmPackage, worker: state.worker },
			'pdf-lib': { evidence: pdfLib.evidence, stats: pdfLib.stats, comparator: state.npmPackageLock, packageArchives: state.npmPackageLock.packages, installation: install },
		},
		pairing: { seed: '0x4a535041', order, sampleCount: SAMPLE_COUNT, warmups: 0,
			boundary: 'fresh Node process and fresh constrained offline container per participant operation',
			sampleClock: 'participant helper monotonic time includes package loading and operation; containerWallMs is retained in attempts and excluded from samples',
			inputBoundary: `same ${workload.corpus.sourceCount} memory-backed synthetic PDFs in the same declared order for each paired operation` },
		attempts, toolbox: state.toolbox, resourcePolicy: PDF_OPERATION_RESOURCE_POLICY,
		oracles: { qpdfVersion: state.toolbox.qpdfVersion, independent: true, expectedPageCount: workload.semantics.outputPageCount, checked: attempts.length },
		limitations: [
			'This is a cold Node memory-merge pair between the public YamPdf npm package and pdf-lib; it does not measure JavaScript HTML/Playwright rendering.',
			`Each participant receives the same ${workload.corpus.sourceCount} deterministic single-page PDFs as memory buffers. qpdf independently checks every output page geometry, source order, and text marker.`,
			'YamPdf uses the worker asset tied to its exact public npm publication receipt; the worker starts once per operation inside the timed container invocation.',
			'Packages are staged from registry-SRI-verified archives and all measured containers have network disabled. No browser, HTML pipeline, or device aggregation is included.',
			'Host filesystem cache state is uncontrolled. Each operation uses a fresh Node process and constrained container; reported wall time includes package loading and the merge operation, while containerWallMs records outer orchestration separately.'
		],
	};
	const summaryPath = join(runDir, 'summary.json');
	await writeFile(summaryPath, `${JSON.stringify(receipt, null, 2)}\n`);
	const statuses = [yampdf.evidence.result.status, pdfLib.evidence.result.status];
	console.log(JSON.stringify({ runId, runDir, summaryPath, status: statuses.every((status) => status === 'measured') ? 'measured' : 'failed-or-invalid', sampleCountPerParticipant: SAMPLE_COUNT, qpdfVersion: state.toolbox.qpdfVersion }, null, 2));
	if (!statuses.every((status) => status === 'measured')) process.exitCode = 1;
}

function seededPhpOrder(): Array<{ pair: number; participants: Array<'yampdf' | 'fpdi'> }> {
	let state = 0x50485042;
	const next = () => { state = (state * 1664525 + 1013904223) >>> 0; return state; };
	return Array.from({ length: SAMPLE_COUNT }, (_, pair) => ({
		pair: pair + 1,
		participants: next() & 1 ? ['yampdf', 'fpdi'] : ['fpdi', 'yampdf'],
	}));
}

function evidenceForPhp(participant: 'yampdf' | 'fpdi', attempts: Invocation[], state: PhpBenchmarkState, install: PhpInstallState, identity: ReturnType<typeof workloadIdentity>, inputDigest: string, environmentRecord: ReturnType<typeof environment>, workload: BenchmarkWorkload) {
	const good = attempts.filter((attempt) => attempt.exitCode === 0 && attempt.containerCleanup.ok && attempt.sampler !== null && attempt.valid === true
		&& attempt.oracleStatus === 'validated' && attempt.outputBytes !== null && attempt.outputDigest !== null && participantElapsedMs(attempt.sampler) !== null);
	const invalid = attempts.find((attempt) => attempt.oracleStatus === 'invalid-output');
	const timedOut = attempts.some((attempt) => attempt.timedOut || attempt.oracleStatus === 'timed-out');
	const failedAttempts = attempts.length - good.length;
	const isYampdf = participant === 'yampdf';
	const version = isYampdf ? state.candidate.version : String(install.comparatorProbe.version);
	const packageDigest = isYampdf ? state.candidate.sha256 : phpComparatorDigest(state.packageLock);
	const result: BenchmarkEvidence['result'] = invalid ? {
		status: 'invalid-output', reason: `qpdf rejected or mismatched output in pair ${invalid.pair}.`,
		oracleReceiptDigest: String((invalid.oracle as { receiptDigest?: unknown } | null)?.receiptDigest ?? 'unavailable'),
	} : timedOut ? { status: 'timed-out', reason: 'A PHP participant or qpdf child exceeded its bounded timeout.' }
		: failedAttempts > 0 ? { status: 'failed', reason: `${failedAttempts} of ${attempts.length} PHP child invocations, cleanups, or qpdf checks failed.` }
		: { status: 'measured', failedAttempts: 0, observations: good.map((attempt) => ({
			sample: {
				wallMs: participantElapsedMs(attempt.sampler)!,
				cpuMs: typeof attempt.sampler?.processTreeCpuMs === 'number' ? attempt.sampler.processTreeCpuMs : null,
				peakProcessTreeBytes: typeof attempt.sampler?.peakProcessTreeBytes === 'number' ? attempt.sampler.peakProcessTreeBytes : null,
				scratchBytes: null, outputBytes: attempt.outputBytes!, outputDigest: `sha256:${attempt.outputDigest}`, pair: attempt.pair,
			} satisfies BenchmarkSample,
			oracleReceiptDigest: String((attempt.oracle as { receiptDigest?: unknown } | null)?.receiptDigest ?? 'unavailable'),
		})) };
	const walls = good.map(({ sampler }) => participantElapsedMs(sampler)!);
	return {
		evidence: {
			schemaVersion: 1,
			identity: { ...identity, inputDigest, profile: workload.profile, environment: environmentRecord },
			participant: {
				language: 'php', library: isYampdf ? 'yampdf' : state.publication ? 'fpdi' : state.packageLock.comparator, version,
				packageDigest: isYampdf ? `sha256:${packageDigest}` : packageDigest, runtime: `PHP ${state.toolbox.phpVersion}`, engine: null,
				source: isYampdf && !state.publication ? 'unreleased-candidate' : 'public-release',
			},
			result,
		},
		stats: {
			measuredSamples: good.length, failedAttempts, medianWallMs: walls.length ? median(walls) : null,
			minWallMs: walls.length ? Math.min(...walls) : null, maxWallMs: walls.length ? Math.max(...walls) : null,
			spread: 'sample min/max across three paired cold-process operations; not a confidence interval',
			throughputOperationsPerSecond: walls.length && walls.reduce((sum, value) => sum + value, 0) > 0
				? walls.length * 1000 / walls.reduce((sum, value) => sum + value, 0) : null,
		},
	};
}

async function runPhpWorkload(args: Args, workload: BenchmarkWorkload) {
	await measurePhpWorkload(await verifyPhpInputs(args, workload), workload, args.output);
}

async function measurePhpWorkload(inputs: Readonly<PhpBenchmarkState>, workload: BenchmarkWorkload, output?: string) {
	const runId = randomUUID();
	const runDir = resolve(output ?? join(ROOT, '.cache/yampdf/benchmarks', `smoke-php-${runId}`));
	await mkdir(runDir, { recursive: true });
	await Promise.all(['inputs', 'outputs', 'scratch', 'attempts', 'oracles', 'admission'].map((name) => mkdir(join(runDir, name), { recursive: true })));
	if (!inputs.publication) await Promise.all([
		copyFile(join(inputs.candidateDir, 'yampdf-composer.zip'), join(runDir, 'admission/yampdf-composer.zip')),
		copyFile(join(inputs.candidateDir, 'receipt.json'), join(runDir, 'admission/receipt.json')),
		copyFile(join(inputs.candidateDir, 'provenance.json'), join(runDir, 'admission/provenance.json')),
		copyFile(join(inputs.candidateDir, 'SHA256SUMS'), join(runDir, 'admission/SHA256SUMS')),
		copyFile(inputs.candidateArtifactZipPath, join(runDir, 'admission/workflow-artifact.zip')),
	]);
	const { manifest, digest: inputDigest } = await writeInputs(join(runDir, 'inputs'), workload);
	await writeFile(join(runDir, 'inputs/manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
	const workerPath = join(runDir, 'worker/yampdf-worker');
	await mkdir(dirname(workerPath), { recursive: true });
	await copyFile(inputs.workerPath, workerPath);
	await chmod(workerPath, 0o755);
	const state: PhpBenchmarkState = { ...inputs, workerPath };
	const uid = process.getuid?.() ?? 1000;
	const gid = process.getgid?.() ?? 1000;
	const install = await installPhpPackages(state, runDir, uid, gid, runId);
	const order = seededPhpOrder();
	const attempts: Invocation[] = [];
	let sequence = 0;
	for (const pair of order) {
		for (const participant of pair.participants) {
			sequence += 1;
			attempts.push(await invokePhpParticipant(participant, pair.pair, sequence, state, install, runDir, uid, gid, runId, workload as typeof smokeWorkload));
		}
	}
	const identity = workloadIdentity(workload);
	const env = environment(state.toolbox.imageId, workload);
	const yampdf = evidenceForPhp('yampdf', attempts.filter(({ participant }) => participant === 'yampdf'), state, install, identity, inputDigest, env, workload);
	const fpdi = evidenceForPhp('fpdi', attempts.filter(({ participant }) => participant === 'fpdi'), state, install, identity, inputDigest, env, workload);
	const receipt = {
		schemaVersion: 1, runId, createdAt: new Date().toISOString(),
		workload: { id: workload.id, version: workload.version, operation: workload.operation, profile: workload.profile, corpus: workload.corpus, semantics: workload.semantics },
		identity: { ...identity, inputDigest, environment: env },
		participants: {
			yampdf: { evidence: yampdf.evidence, stats: yampdf.stats,
				...(state.publication ? { package: state.candidate } : { candidate: state.candidate, candidateReceipt: state.candidateReceipt, provenance: state.candidateProvenance }),
				worker: state.worker, workerManifest: state.workerManifest, installation: install.candidateInstall },
			fpdi: { evidence: fpdi.evidence, stats: fpdi.stats, comparator: state.packageLock, packageArchives: state.packageLock.packages,
				platformException: state.packageLock.packages.find(({ name }) => name === 'setasign/fpdf')?.measuredCorpusExtensionException,
				installation: install.comparatorInstall, installedPackages: install.comparatorProbe },
		},
		admission: state.publication ? { registry: 'packagist', sourceCommit: state.candidate.commit } : { candidateRun: state.candidate.workflow, artifact: state.candidate.artifact, workflowArtifactSha256: state.candidate.workflowArtifactSha256,
			copiedEvidenceDirectory: join(runDir, 'admission') },
		pairing: { seed: '0x50485042', order, sampleCount: SAMPLE_COUNT, warmups: 0,
			boundary: 'fresh PHP process and fresh constrained offline container per participant operation',
			sampleClock: 'participant helper monotonic time includes autoload and operation; containerWallMs is retained in attempts and excluded from samples',
			inputBoundary: `same ${workload.corpus.sourceCount} memory-backed synthetic PDFs in the same declared order for each paired operation` },
		attempts, toolbox: state.toolbox, resourcePolicy: PDF_OPERATION_RESOURCE_POLICY,
		oracles: { qpdfVersion: state.toolbox.qpdfVersion, independent: true, expectedPageCount: workload.semantics.outputPageCount, checked: attempts.length },
		limitations: [
			state.publication
				? 'The Composer package is installed offline from the verified Packagist Git source and its recorded compatible release worker.'
				: 'The certified PHP candidate is not a public PHP registry result.',
			`YamPdf mergeBytes sends ${workload.corpus.sourceCount} in-memory PDF strings to its native worker. FPDI reads those same strings with StreamReader::createByString, imports each page into an FPDF template, and reserializes the output; worker startup is inside YamPdf timing.`,
			'The comparator rebuilds pages as templates and this text-only corpus does not exercise links, forms, annotations, signatures, encrypted inputs, images, or non-visual PDF structure.',
			'FPDF declares ext-gd but the toolbox lacks GD. Composer ignores only that platform requirement for this scoped text-only corpus; the FPDF image API is not called. Results do not claim image-input performance or support.',
			'All packages are staged from SHA-256-verified certified candidate or Packagist-linked Git source archives; installation is offline and measured containers have network disabled.',
			'HTML/PHP rendering and other PDF operations remain unmeasured. Host filesystem cache state is uncontrolled; cold means a fresh PHP process and constrained container per operation.',
		],
	};
	const summaryPath = join(runDir, 'summary.json');
	await writeFile(summaryPath, `${JSON.stringify(receipt, null, 2)}\n`);
	const statuses = [yampdf.evidence.result.status, fpdi.evidence.result.status];
	if (!state.publication) console.log(JSON.stringify({ runId, runDir, summaryPath, status: statuses.every((status) => status === 'measured') ? 'measured' : 'failed-or-invalid', sampleCountPerParticipant: SAMPLE_COUNT, qpdfVersion: state.toolbox.qpdfVersion }, null, 2));
	if (!statuses.every((status) => status === 'measured')) {
		if (state.publication) throw new Error('Public PHP benchmarks did not pass all six independent output checks.');
		process.exitCode = 1;
	}
}

async function main() {
	const argv = Bun.argv.slice(2);
	if (argv.includes('--profile=stress')) {
		await runFileMergeStress(argv, {
			root: ROOT, toolbox: TOOLBOX, container: runNamedContainer,
			readToolboxImage: (toolbox) => {
				const result = run('/usr/bin/docker', ['image', 'inspect', '--format', '{{.Id}}', toolbox]);
				if (result.status !== 0) throw new Error(`YamPdf toolbox inspection failed: ${result.stderr.trim()}`);
				return result.stdout.trim();
			},
		});
		return;
	}
	const args = parseArgs(argv);
	const workload = selectWorkload(args.workload);
	if (args.language === 'javascript') { await runJavaScriptWorkload(args, workload); return; }
	if (args.language === 'php') { await runPhpWorkload(args, workload); return; }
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
	if (workload.profile.boundary === 'warm-session') {
		await runWarmMemoryWorkload(workload, state, runDir, runId, installDir, inputDigest, uid, gid);
		return;
	}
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
			'Cold Python merge only. The visual preview shows up to ten pages. All pages undergo semantic verification.',
			`${workload.corpus.sourceCount} deterministic single-page PDFs exercise page geometry, order and text markers. Links, forms and raster fidelity are outside this workload.`,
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
