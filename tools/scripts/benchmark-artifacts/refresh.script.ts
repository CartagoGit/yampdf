import { preparePublicPhpBenchmark } from '../benchmark/run.script.ts';
import { renderComparison, resolveRenderInputs } from './render-plan.service.ts';
import { createHash } from 'node:crypto';
import { cp, lstat, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { orderedMemoryMergeWorkloads, orderedMergeWorkloads } from '../../../libs/benchmark-contract/workload.registry.ts';
import { evidenceDigest, workloadIdentity } from '../../../libs/benchmark-contract/corpus.service.ts';
import { pairedRenderWorkloads, parseToolboxPins, selectWorkload, writeInputs } from '../benchmark/benchmark.service.ts';
import { benchmarkComparisonSlotKey, benchmarkPlanKey, currentPlanKey, manifestDigest, parseBenchmarkManifest, refreshPlan, sha256, verifyAttemptEnvelope } from '../../../libs/benchmark-contract/artifacts/refresh.service.ts';
import { AwaitingPublicationVerification, resolveCertifiedPythonInputs, resolveCurrentPublicNpmInputs, stagePublicJavaInputs, stageResolvedPublicNpmInputs, type NpmPackageLock, type ResolvedNpmInputs, type ResolvedPythonInputs } from './provenance.service.ts';
import { measureJavaWorkload } from '../benchmark/java-pdfbox-lane.script.ts';
import { EMPTY_BENCHMARK_MANIFEST, type BenchmarkAttempt, type BenchmarkFileReceipt, type BenchmarkManifest, type BenchmarkPlan, type Sha256 } from '../../../libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts';
import { listRunEvidenceFiles, verifyBenchmarkArtifact, verifyRunSummary } from '../../../libs/benchmark-contract/artifacts/verify.service.ts';

const ROOT = resolve(import.meta.dir, '../../..');
const MAX_PREVIOUS_BYTES = 96 * 1024 * 1024;
const MAX_LANE_RECEIPT_BYTES = 96 * 1024 * 1024;
const MAX_RUNNER_OUTPUT = 12_000;

interface Args {
	readonly profile: string;
	readonly output: string;
	readonly previous?: string;
	readonly language: LaneLanguage;
	readonly wheel?: string;
	readonly wheelReceipt?: string;
	readonly worker?: string;
	readonly workerManifest?: string;
	readonly workerTag?: string;
	readonly renderWorkload?: string;
	readonly engine?: string;
	readonly weasyprintWheelhouse?: string;
}

export function parseArgs(argv: readonly string[]): Args {
	const values = new Map<string, string>();
	for (const token of argv) {
		if (!token.startsWith('--') || !token.includes('=')) throw new Error(`Invalid argument: ${token}`);
		const [key, ...parts] = token.slice(2).split('=');
		if (!key || values.has(key)) throw new Error(`Invalid or duplicated option: --${key}`);
		values.set(key, parts.join('='));
	}
	if ([...values.keys()].some((key) => !['profile', 'output', 'previous', 'language', 'wheel', 'wheel-receipt', 'worker', 'worker-manifest', 'worker-tag', 'engine', 'weasyprint-wheelhouse', 'render-workload'].includes(key))) throw new Error('Unknown benchmark refresh option.');
	const profile = values.get('profile') ?? '';
	const output = values.get('output') ?? '';
	const languageValue = values.get('language') ?? 'javascript';
	if (profile !== 'smoke' || !output || (languageValue !== 'javascript' && languageValue !== 'python' && languageValue !== 'php' && languageValue !== 'java')) throw new Error('Usage: bun tools/scripts/benchmark-artifacts/refresh.script.ts --profile=smoke --output=<artifact-dir> [--language=javascript|python|php|java] [--previous=<verified-artifact-dir>] [Python: --wheel= --wheel-receipt= --worker= --worker-manifest= --worker-tag=]');
	const language: Args['language'] = languageValue;
	const pathOption = (key: string) => values.has(key) ? resolve(ROOT, values.get(key)!) : undefined;
	const result = {
		profile, output: resolve(ROOT, output), language,
		...(values.has('previous') ? { previous: resolve(ROOT, values.get('previous')!) } : {}),
		...(pathOption('wheel') ? { wheel: pathOption('wheel') } : {}),
		...(pathOption('wheel-receipt') ? { wheelReceipt: pathOption('wheel-receipt') } : {}),
		...(pathOption('worker') ? { worker: pathOption('worker') } : {}),
		...(pathOption('worker-manifest') ? { workerManifest: pathOption('worker-manifest') } : {}),
		...(values.has('render-workload') ? { renderWorkload: values.get('render-workload')! } : {}),
		...(pathOption('engine') ? { engine: pathOption('engine') } : {}),
		...(pathOption('weasyprint-wheelhouse') ? { weasyprintWheelhouse: pathOption('weasyprint-wheelhouse') } : {}),
		...(values.has('worker-tag') ? { workerTag: values.get('worker-tag')! } : {}),
	};
	if (values.has('render-workload') && !pairedRenderWorkloads.some(({ id }) => id === result.renderWorkload)) {
		throw new Error('Unsupported render workload.');
	}
	if (values.has('render-workload') || values.has('engine') || values.has('weasyprint-wheelhouse')) {
		if (!values.get('engine')?.trim() || !values.get('weasyprint-wheelhouse')?.trim()) throw new Error('Render refresh requires both --engine and --weasyprint-wheelhouse.');
	}
	if (language === 'python' && (!result.wheel || !result.wheelReceipt || !result.worker || !result.workerManifest || !result.workerTag)) throw new Error('Python refresh requires exact --wheel, --wheel-receipt, --worker, --worker-manifest, and --worker-tag inputs.');
	if (language !== 'python' && ['wheel', 'wheel-receipt', 'worker', 'worker-manifest', 'worker-tag', 'engine', 'weasyprint-wheelhouse', 'render-workload'].some((key) => values.has(key))) throw new Error('Local artifact inputs require --language=python.');
	return result;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseJson<T>(text: string, label: string): T {
	try { return JSON.parse(text) as T; }
	catch { throw new Error(`${label} is invalid JSON.`); }
}

async function hashFile(path: string): Promise<Sha256> {
	return sha256(await readFile(path));
}

async function hashFiles(paths: readonly string[], root = ROOT): Promise<Sha256> {
	const values: Array<[string, string]> = [];
	for (const path of [...paths].sort()) values.push([path, await hashFile(join(root, path))]);
	return sha256(JSON.stringify(values));
}

export const BENCHMARK_RUNNER_INPUT_FILES = [
	'releases/state.json',
	'libs/benchmark-contract/benchmark.model.ts',
	'libs/benchmark-contract/workload.registry.ts',
	'libs/benchmark-contract/merge-geometry.service.ts',
	'libs/benchmark-contract/render-geometry.service.ts',
	'libs/benchmark-contract/corpus.service.ts',
	'libs/benchmark-contract/preview-corpus.service.ts',
	'apps/preview/src/client/template-gallery.registry.ts',
	'apps/preview/src/client/media.ui.ts',
	'apps/preview/src/client/page-size.ui.ts',
	'apps/preview/src/browser/browser-preview.model.ts',
	'fixtures/benchmarks/render-documents.json',
	'fixtures/styles/fonts.css',
	'libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts',
	'libs/benchmark-contract/artifacts/refresh.service.ts',
	'libs/benchmark-contract/artifacts/verify.service.ts',
	'libs/benchmark-contract/artifacts/render-verification.service.ts',
	'libs/benchmark-contract/artifacts/sampler-verification.helper.ts',
	'tools/scripts/benchmark-artifacts/render-plan.service.ts',
	'libs/native/native.helper.ts',
	'tools/scripts/benchmark/run.script.ts',
	'tools/scripts/benchmark/benchmark.service.ts',
	'tools/scripts/benchmark/participant_helper.py',
	'tools/scripts/benchmark/js-participant-helper.script.mjs',
	'tools/scripts/benchmark/php-participant-helper.script.php',
	'tools/scripts/benchmark/java-pdfbox-lane.script.ts',
	'tools/scripts/benchmark/java-participant-helper.script.java',
	'tools/scripts/benchmark/java-pdfbox-dependencies.lock.json',
	'tools/scripts/benchmark/raster_oracle_helper.py',
	'tools/scripts/benchmark/npm-packages.registry.json',
	'tools/scripts/benchmark/php-packages.registry.json',
	'tools/scripts/benchmark/weasyprint-wheels.registry.json',
	'tools/scripts/benchmark-artifacts/provenance.service.ts',
	'tools/scripts/benchmark-artifacts/refresh.script.ts',
	'docker/toolbox/Dockerfile',
	'product/yampdf/core/toolchain/chrome-headless-shell.json',
] as const;

export function benchmarkRunnerInputDigest(root = ROOT): Promise<Sha256> {
	return hashFiles(BENCHMARK_RUNNER_INPUT_FILES, root);
}

type LaneLanguage = 'javascript' | 'python' | 'php' | 'java';
type LaneIndexEntry =
	{ language: LaneLanguage; receipt?: { attemptSha256: Sha256; manifestSha256: Sha256 | null };
		unavailable?: { status: 'failed' | 'awaiting-verification'; attemptedAt: string; candidateVersion: string | null; currentVersion: string | null; reason: string } };

export async function updateLaneIndex(output: string, entry: LaneIndexEntry): Promise<void> {
	const path = join(output, 'lane-status.json');
	const existing = await readFile(path, 'utf8').then((text) => parseJson<{ schemaVersion: number; lanes: LaneIndexEntry[] }>(text, 'Benchmark lane status index'))
		.catch((error: NodeJS.ErrnoException) => error.code === 'ENOENT' ? { schemaVersion: 1, lanes: [] } : Promise.reject(error));
	if (existing.schemaVersion !== 1 || !Array.isArray(existing.lanes)) throw new Error('Benchmark lane status index has an unsupported schema.');
	if (existing.lanes.length > 4 || existing.lanes.some((lane, index) => !['javascript', 'python', 'php', 'java'].includes(lane.language)
		|| existing.lanes.findIndex(({ language }) => language === lane.language) !== index)) throw new Error('Benchmark lane status index contains an unsupported or duplicate language.');
	const prior = existing.lanes.find((lane) => lane.language === entry.language);
	const merged = entry.unavailable && prior?.receipt ? { ...entry, receipt: prior.receipt } : entry;
	const lanes = existing.lanes.filter((lane) => lane.language !== entry.language);
	lanes.push(merged);
	await atomicJson(path, { schemaVersion: 1, lanes });
}

export async function recordLaneRefresh(outputInput: string, language: LaneLanguage, sourceInput: string): Promise<void> {
	const output = resolve(outputInput);
	const source = resolve(sourceInput);
	const laneDirectory = join(output, 'lane-attempts', language);
	const attemptPath = join(source, 'attempt.json');
	const attemptStat = await lstat(attemptPath);
	if (!attemptStat.isFile() || attemptStat.isSymbolicLink() || attemptStat.size > MAX_RUNNER_OUTPUT * 4) throw new Error('Lane attempt wrapper is not a bounded regular file.');
	const attemptBytes = await readFile(attemptPath);
	const attemptWrapper = parseJson<unknown>(attemptBytes.toString('utf8'), `${language} lane attempt wrapper`);
	const sourceManifestPath = join(source, 'manifest.json');
	const hasManifest = await lstat(sourceManifestPath).then((metadata) => metadata.isFile() && !metadata.isSymbolicLink(), (error: NodeJS.ErrnoException) => {
		if (error.code === 'ENOENT') return false;
		throw error;
	});
	let manifestBytes: Buffer | null = null;
	let snapshot: BenchmarkManifest | undefined;
	if (hasManifest) {
		await verifyBenchmarkArtifact(source, 'smoke');
		manifestBytes = await readFile(sourceManifestPath);
		snapshot = parseBenchmarkManifest(manifestBytes.toString('utf8'));
	} else if (isObject(attemptWrapper) && isObject(attemptWrapper.attempt)
		&& ['measured', 'unchanged'].includes(String(attemptWrapper.attempt.status))) {
		throw new Error('Successful lane attempt has no verified manifest snapshot.');
	}
	const verifiedAttempt = verifyAttemptEnvelope(attemptWrapper, snapshot);
	if (!snapshot && (attemptWrapper as Record<string, unknown>).lastGoodManifestSha256 !== null) throw new Error('Lane attempt without a snapshot claims an unretained last-good manifest.');
	if (verifiedAttempt.status === 'measured' || verifiedAttempt.status === 'unchanged') {
		const record = snapshot?.records.find((candidate) => candidate.key === verifiedAttempt.planKey
			|| (verifiedAttempt.slotKey !== undefined && candidate.slotKey === verifiedAttempt.slotKey));
		const participant = record?.plan.participants.find(({ id }) => id === 'yampdf');
		if (!record || (participant?.language ?? 'javascript') !== language) throw new Error('Successful lane attempt does not match the requested SDK language.');
	}
	if (verifiedAttempt.status !== 'measured' && verifiedAttempt.status !== 'unchanged') {
		if (!verifiedAttempt.reason) throw new Error('Failed lane attempt status lacks its recorded reason.');
		await updateLaneIndex(output, { language, unavailable: { status: verifiedAttempt.status, attemptedAt: verifiedAttempt.attemptedAt,
			candidateVersion: verifiedAttempt.candidateVersion, currentVersion: verifiedAttempt.currentVersion, reason: verifiedAttempt.reason.slice(0, 4_000) } });
		return;
	}
	await mkdir(laneDirectory, { recursive: true });
	await writeFile(join(laneDirectory, 'attempt.json'), attemptBytes);
	if (manifestBytes) await writeFile(join(laneDirectory, 'manifest.json'), manifestBytes);
	else await rm(join(laneDirectory, 'manifest.json'), { force: true });
	await updateLaneIndex(output, { language, receipt: { attemptSha256: sha256(attemptBytes), manifestSha256: manifestBytes ? sha256(manifestBytes) : null } });
}

export async function recordUnavailableLane(outputInput: string, language: LaneLanguage, reason: string, candidateVersion: string | null = null): Promise<void> {
	const output = resolve(outputInput);
	if (!reason.trim()) throw new Error('Unavailable benchmark lane requires a reason.');
	let currentVersion: string | null = null;
	const manifestPath = join(output, 'manifest.json');
	const hasManifest = await lstat(manifestPath).then((metadata) => metadata.isFile() && !metadata.isSymbolicLink(), (error: NodeJS.ErrnoException) => {
		if (error.code === 'ENOENT') return false;
		throw error;
	});
	if (hasManifest) {
		const manifest = await verifyBenchmarkArtifact(output, 'smoke');
		const current = manifest.records.find((record) => record.plan.participants.some((participant) => participant.id === 'yampdf'
			&& (participant.language ?? 'javascript') === language) && currentPlanKey(manifest, record.plan) === record.key);
		currentVersion = current?.plan.participants.find(({ id }) => id === 'yampdf')?.version ?? null;
	}
	await updateLaneIndex(output, { language, unavailable: { status: 'awaiting-verification', attemptedAt: new Date().toISOString(), candidateVersion,
		currentVersion, reason: reason.trim().slice(0, 4_000) } });
}

async function atomicJson(path: string, value: unknown): Promise<void> {
	await mkdir(dirname(path), { recursive: true });
	const temporary = `${path}.${process.pid}.tmp`;
	await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx' });
	await rename(temporary, path);
}

async function copyPreviousArtifact(previous: string | undefined, output: string): Promise<BenchmarkManifest | null> {
	if (!previous) return null;
	let metadata;
	try { metadata = await stat(join(previous, 'manifest.json')); }
	catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error; }
	if (!metadata.isFile() || metadata.size > MAX_PREVIOUS_BYTES) throw new Error('Previous benchmark artifact is not a bounded manifest file.');
	const manifest = await verifyBenchmarkArtifact(previous, 'smoke');
	await mkdir(output, { recursive: true });
	for (const record of manifest.records) {
		for (const file of record.files) {
			const source = join(previous, file.path);
			const target = join(output, file.path);
			await mkdir(dirname(target), { recursive: true });
			await cp(source, target, { force: false, errorOnExist: true, dereference: false });
		}
	}
	const laneIndexPath = join(previous, 'lane-status.json');
	const laneIndexExists = await lstat(laneIndexPath).then((metadata) => metadata.isFile() && !metadata.isSymbolicLink() && metadata.size <= 8 * 1024 * 1024,
		(error: NodeJS.ErrnoException) => error.code === 'ENOENT' ? false : Promise.reject(error));
	if (laneIndexExists) {
		const laneIndex = parseJson<{ schemaVersion: number; lanes: LaneIndexEntry[] }>(await readFile(laneIndexPath, 'utf8'), 'Benchmark lane status index');
		if (laneIndex.schemaVersion !== 1 || !Array.isArray(laneIndex.lanes) || laneIndex.lanes.length > 4) throw new Error('Previous benchmark lane status index has an unsupported schema.');
		const seenLanguages = new Set<string>();
		for (const lane of laneIndex.lanes) {
			if (!['javascript', 'python', 'php', 'java'].includes(lane.language) || seenLanguages.has(lane.language)) throw new Error('Previous benchmark lane status has an unsupported or duplicate language.');
			seenLanguages.add(lane.language);
			if (!lane.receipt) continue;
			if (!/^sha256:[a-f0-9]{64}$/u.test(lane.receipt.attemptSha256)
				|| !(lane.receipt.manifestSha256 === null || /^sha256:[a-f0-9]{64}$/u.test(lane.receipt.manifestSha256))) throw new Error('Previous benchmark lane receipt digest is invalid.');
			const laneSource = join(previous, 'lane-attempts', lane.language);
			const laneTarget = join(output, 'lane-attempts', lane.language);
			await mkdir(laneTarget, { recursive: true });
			for (const [name, expected] of [['attempt.json', lane.receipt.attemptSha256], ['manifest.json', lane.receipt.manifestSha256]] as const) {
				if (expected === null) continue;
				const source = join(laneSource, name);
				const metadata = await lstat(source);
				if (!metadata.isFile() || metadata.isSymbolicLink() || metadata.size > MAX_LANE_RECEIPT_BYTES || sha256(await readFile(source)) !== expected) throw new Error('Previous benchmark lane receipt is not an exact bounded regular file.');
				await cp(source, join(laneTarget, name), { force: false, errorOnExist: true, dereference: false });
			}
		}
		await cp(laneIndexPath, join(output, 'lane-status.json'), { force: false, errorOnExist: true, dereference: false });
	}
	await atomicJson(join(output, 'manifest.json'), manifest);
	return manifest;
}

async function dockerImageId(): Promise<Sha256> {
	const result = spawnSync('/usr/bin/docker', ['image', 'inspect', '--format={{.Id}}', 'yampdf-toolbox'], { cwd: ROOT, encoding: 'utf8', timeout: 15_000 });
	const imageId = result.status === 0 ? result.stdout.trim() : '';
	if (!/^sha256:[a-f0-9]{64}$/u.test(imageId)) throw new Error(`Pinned toolbox image is unavailable: ${result.stderr.trim()}`);
	return imageId as Sha256;
}

type PhpInputs = Awaited<ReturnType<typeof preparePublicPhpBenchmark>>;

function phpComparison(inputs: PhpInputs): Pick<BenchmarkPlan, 'participants' | 'packageClosure'> {
	return {
		participants: [
			{ id: 'yampdf', language: 'php', version: inputs.version, artifact: `yampdf/yampdf@${inputs.commit}`, sha256: `sha256:${inputs.sha256}`, source: 'public-registry' },
			{ id: 'fpdi', language: 'php', version: inputs.comparatorVersion, artifact: 'setasign/fpdi + setasign/fpdf', sha256: inputs.comparatorDigest as Sha256, source: 'public-registry' },
		],
		packageClosure: [
			...inputs.packages.map(({ name, version, filename, sha256, sourceCommit }) => ({
				name, version, filename, sha256: `sha256:${sha256}` as Sha256, integrity: sourceCommit,
			})),
			{ name: 'yampdf-worker', version: inputs.worker.version, filename: 'yampdf-worker-linux-x64-glibc',
				sha256: `sha256:${inputs.worker.sha256}`, integrity: inputs.worker.revision },
		],
	};
}

async function makePlan(resolved: ResolvedNpmInputs | PhpInputs, inputDigest: string, workload: ReturnType<typeof selectWorkload>, root: string): Promise<BenchmarkPlan> {
	const identity = workloadIdentity(workload);
	const dockerfile = await readFile(join(root, 'docker/toolbox/Dockerfile'), 'utf8');
	return {
		schemaVersion: 2,
		environment: process.env.GITHUB_ACTIONS === 'true' ? 'hosted' : 'local',
		profile: 'smoke',
		workload: { id: workload.id, version: workload.version, digest: identity.workloadDigest as Sha256, semanticsDigest: identity.semanticsDigest as Sha256 },
		inputDigest: inputDigest as Sha256,
		...('comparatorDigest' in resolved ? phpComparison(resolved) : {
			participants: [resolved.packageIdentity, resolved.comparatorIdentity],
			packageClosure: resolved.lock.packages.map((pkg) => ({ name: pkg.name, version: pkg.version, filename: pkg.filename, sha256: `sha256:${pkg.sha256}` as Sha256, integrity: pkg.integrity })),
		}),
		toolbox: { imageId: await dockerImageId(), dockerfileSha256: sha256(dockerfile), platform: `${process.platform}-${process.arch}` },
		runnerDigest: await benchmarkRunnerInputDigest(root),
	};
}

async function makePythonPlan(resolved: ResolvedPythonInputs, inputDigest: string, workloadId: string, root: string, render?: Awaited<ReturnType<typeof resolveRenderInputs>>): Promise<BenchmarkPlan> {
	const workload = selectWorkload(workloadId);
	const identity = workloadIdentity(workload);
	const dockerfile = await readFile(join(root, 'docker/toolbox/Dockerfile'), 'utf8');
	const pins = parseToolboxPins(dockerfile);
	return {
		schemaVersion: 2,
		environment: process.env.GITHUB_ACTIONS === 'true' ? 'hosted' : 'local',
		profile: 'smoke', workload: { id: workload.id, version: workload.version, digest: identity.workloadDigest as Sha256, semanticsDigest: identity.semanticsDigest as Sha256 },
		inputDigest: inputDigest as Sha256,
		...(render ? renderComparison(render, resolved.packageIdentity) : {
			participants: [resolved.packageIdentity, resolved.comparatorIdentity],
			packageClosure: [{ name: 'pypdf', version: pins.pypdfVersion, filename: pins.pypdfWheelFilename, sha256: resolved.comparatorIdentity.sha256, integrity: `sha256:${pins.pypdfWheelSha256}` }],
		}),
		toolbox: { imageId: await dockerImageId(), dockerfileSha256: sha256(dockerfile), platform: `${process.platform}-${process.arch}` },
		runnerDigest: await benchmarkRunnerInputDigest(root),
	};
}

async function makeJavaPlan(
	resolved: Awaited<ReturnType<typeof stagePublicJavaInputs>>,
	inputDigest: string,
	workload: ReturnType<typeof selectWorkload>,
	root: string,
): Promise<BenchmarkPlan> {
	const identity = workloadIdentity(workload);
	const dockerfile = await readFile(join(root, 'docker/toolbox/Dockerfile'), 'utf8');
	const pdfboxDigest = evidenceDigest(resolved.lock.packages.map(({ groupId, artifactId, version, sha256 }) => ({
		name: `${groupId}:${artifactId}`, version, sha256: `sha256:${sha256}`,
	})));
	return {
		schemaVersion: 2,
		environment: process.env.GITHUB_ACTIONS === 'true' ? 'hosted' : 'local',
		profile: 'smoke',
		workload: { id: workload.id, version: workload.version, digest: identity.workloadDigest as Sha256, semanticsDigest: identity.semanticsDigest as Sha256 },
		inputDigest: inputDigest as Sha256,
		participants: [
			{ id: 'yampdf', language: 'java', version: resolved.version, artifact: resolved.sdkFilename,
				sha256: `sha256:${resolved.sdkSha256}` as Sha256, source: 'public-registry' },
			{ id: 'pdfbox', language: 'java', version: resolved.lock.version,
				artifact: `${resolved.lock.comparator}@${resolved.lock.version}`,
				sha256: pdfboxDigest as Sha256, source: 'public-registry' },
		],
		packageClosure: [
			{ name: 'tools.jackson.core:jackson-core', version: resolved.jacksonVersion, filename: basename(resolved.jacksonPath),
				sha256: `sha256:${resolved.jacksonSha256}` as Sha256, integrity: `sha256:${resolved.jacksonSha256}` },
			...resolved.lock.packages.map((pin) => ({ name: `${pin.groupId}:${pin.artifactId}`, version: pin.version,
				filename: pin.filename, sha256: `sha256:${pin.sha256}` as Sha256, integrity: `sha1:${pin.sha1}` })),
			{ name: 'yampdf-worker', version: resolved.coreVersion, filename: basename(resolved.workerPath),
				sha256: `sha256:${resolved.workerSha256}` as Sha256, integrity: `sha256:${resolved.workerManifestSha256}` },
		],
		toolbox: { imageId: await dockerImageId(), dockerfileSha256: sha256(dockerfile), platform: `${process.platform}-${process.arch}` },
		runnerDigest: await benchmarkRunnerInputDigest(root),
	};
}

type PlanRefreshResult = Awaited<ReturnType<typeof refreshPlan>>;

export interface WorkloadPlanRefreshResult {
	readonly outcome: 'measured' | 'unchanged' | 'failed';
	readonly manifest: BenchmarkManifest | null;
	readonly results: readonly PlanRefreshResult[];
}

/** Refresh several comparison slots as one artifact transaction. A partial batch never advances the manifest. */
export async function refreshPlanSet(
	previous: BenchmarkManifest | null,
	plans: readonly BenchmarkPlan[],
	execute: (plan: BenchmarkPlan) => Promise<Omit<import('../../../libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts').VerifiedBenchmarkRecord, 'key' | 'plan' | 'profile' | 'workloadId'>>,
): Promise<WorkloadPlanRefreshResult> {
	if (plans.length === 0) throw new Error('A benchmark refresh batch requires at least one plan.');
	const slots = plans.map((plan) => benchmarkComparisonSlotKey(plan));
	if (new Set(slots).size !== slots.length) throw new Error('A benchmark refresh batch cannot contain duplicate comparison slots.');
	const results: PlanRefreshResult[] = [];
	let manifest = previous;
	for (const plan of plans) {
		const result = await refreshPlan(manifest, plan, () => execute(plan));
		results.push(result);
		manifest = result.manifest;
	}
	if (results.some(({ outcome }) => outcome === 'failed')) return { outcome: 'failed', manifest: previous, results };
	return {
		outcome: results.some(({ outcome }) => outcome === 'measured') ? 'measured' : 'unchanged',
		manifest,
		results,
	};
}

function previousVersion(manifest: BenchmarkManifest | null, workloadId: string, language: Args['language'] = 'javascript'): string | null {
	if (!manifest) return null;
	const current = manifest.records.filter((record) => record.workloadId === workloadId && currentPlanKey(manifest, record.plan) === record.key);
	const record = current.find((candidate) => candidate.plan.participants.some((participant) => participant.id === 'yampdf' && (participant.language ?? 'javascript') === language));
	return record?.plan.participants.find(({ id }) => id === 'yampdf')?.version ?? null;
}

interface VisualAttempt {
	participant: string;
	pair: number;
	outputPath: string;
	outputBytes: number;
	outputDigest: string;
	oracle?: { evidence?: { boxes?: number[][]; actual?: { boxes?: number[][] } } };
}

async function visualizeMeasuredPair(sourceRunDirectory: string, runId: string, summary: Record<string, unknown>, plan: BenchmarkPlan) {
	const pair = (summary.attempts as VisualAttempt[]).filter(({ pair }) => pair === 1);
	const left = pair.find(({ participant }) => participant === 'yampdf');
	const right = pair.find(({ participant }) => participant === plan.participants[1]?.id);
	if (!left || !right) return [];
	const directories = { outputs: join(sourceRunDirectory, 'outputs'), visuals: join(sourceRunDirectory, 'visuals') };
	await mkdir(directories.visuals);
	const localUser = typeof process.getuid === 'function' && typeof process.getgid === 'function'
		? ['--user', `${process.getuid()}:${process.getgid()}`] : [];
	for (const [label, attempt] of [['yampdf', left], ['comparator', right]] as const) {
		const filename = basename(attempt.outputPath);
		if (resolve(attempt.outputPath) !== join(directories.outputs, filename) || !filename.endsWith('.pdf')) {
			throw new Error('Benchmark image source must be a measured PDF in the run output directory.');
		}
		const source = join(directories.outputs, filename);
		const metadata = await stat(source);
		if (!metadata.isFile() || metadata.size !== attempt.outputBytes || metadata.size > 8 * 1024 * 1024
			|| sha256(await readFile(source)) !== `sha256:${attempt.outputDigest}`) {
			throw new Error('Benchmark image source differs from the measured PDF receipt.');
		}
		const raster = spawnSync('/usr/bin/docker', [
			'run', '--rm', '--network', 'none', '--read-only', ...localUser,
			'-v', `${directories.outputs}:/input:ro`, '-v', `${directories.visuals}:/visuals:rw`,
			plan.toolbox.imageId, 'pdftoppm', '-f', '1', '-l', '10', '-scale-to', '1024', '-png',
			`/input/${filename}`, `/visuals/${label}`,
		], { cwd: sourceRunDirectory, encoding: 'utf8', timeout: 45_000, maxBuffer: 128 * 1024 });
		if (raster.status !== 0) throw new Error(`Benchmark page rasterization failed: ${raster.error?.message ?? raster.stderr}`);
	}
	const files = await readdir(directories.visuals);
	const leftBoxes = left.oracle?.evidence?.actual?.boxes ?? left.oracle?.evidence?.boxes;
	const rightBoxes = right.oracle?.evidence?.actual?.boxes ?? right.oracle?.evidence?.boxes;
	return files.flatMap((file) => {
		const match = /^yampdf-(\d+)\.png$/u.exec(file);
		const rightName = file.replace(/^yampdf-/u, 'comparator-');
		if (!match || !files.includes(rightName)) return [];
		const page = Number(match[1]);
		const a = leftBoxes?.[page - 1];
		const b = rightBoxes?.[page - 1];
		return [{ page, left: `runs/${runId}/visuals/${file}`, right: `runs/${runId}/visuals/${rightName}`,
			overlay: a !== undefined && b !== undefined && JSON.stringify(a) === JSON.stringify(b) }];
	});
}

async function stageRunRecord(sourceRunDirectory: string, artifactRoot: string, plan: BenchmarkPlan): Promise<Omit<import('../../../libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts').VerifiedBenchmarkRecord, 'key' | 'plan' | 'profile' | 'workloadId'>> {
	const summaryPath = join(sourceRunDirectory, 'summary.json');
	const summary = parseJson<Record<string, unknown>>(await readFile(summaryPath, 'utf8'), 'Benchmark summary');
	verifyRunSummary(summary, plan);
	const runId = String(summary.runId);
	if (!/^[0-9a-f]{8}-[0-9a-f-]{27}$/iu.test(runId)) throw new Error('Benchmark runner emitted an invalid run id.');
	const visuals = await visualizeMeasuredPair(sourceRunDirectory, runId, summary, plan);
	if (visuals.length > 0) await atomicJson(summaryPath, { ...summary, visuals });
	const sourceFiles = await listRunEvidenceFiles(sourceRunDirectory);
	const files: BenchmarkFileReceipt[] = [];
	for (const item of sourceFiles) {
		const relativeSource = item.path;
		const destinationPath = `runs/${runId}/${relativeSource}`;
		const source = join(sourceRunDirectory, relativeSource);
		const destination = join(artifactRoot, destinationPath);
		await mkdir(dirname(destination), { recursive: true });
		await cp(source, destination, { force: false, errorOnExist: true, dereference: false });
		files.push({ ...item, path: destinationPath });
	}
	const summaryReceipt = files.find(({ path }) => path === `runs/${runId}/summary.json`);
	if (!summaryReceipt) throw new Error('Benchmark summary is absent from the retained raw evidence.');
	return { createdAt: String(summary.createdAt), runId, summary: summaryReceipt, files };
}

async function writeGitHubOutput(name: string, value: string): Promise<void> {
	const path = process.env.GITHUB_OUTPUT;
	if (path) await writeFile(path, `${name}=${value}\n`, { flag: 'a' });
}

function createAttempt(plan: BenchmarkPlan | null, status: BenchmarkAttempt['status'], reason: string, candidateVersion: string | null, currentVersion: string | null, fallbackWorkload = 'merge-10-ordered-memory'): BenchmarkAttempt {
	return {
		schemaVersion: plan ? 2 : 1, attemptedAt: new Date().toISOString(), profile: 'smoke',
		workloadId: plan?.workload.id ?? fallbackWorkload,
		planKey: plan ? benchmarkPlanKey(plan) : sha256(reason), ...(plan ? { slotKey: benchmarkComparisonSlotKey(plan) } : {}), status, reason,
		candidateVersion, currentVersion,
	};
}

async function appendEvidenceAttempt(
	output: string,
	attempt: BenchmarkAttempt,
	previous: BenchmarkManifest | null,
	stdout = '',
	stderr = '',
	workloadAttempts: readonly { attempt: BenchmarkAttempt; retained: boolean }[] = [{ attempt, retained: true }],
) {
	const manifest = previous ? JSON.parse(await readFile(join(output, 'manifest.json'), 'utf8')) as unknown : null;
	await atomicJson(join(output, 'attempt.json'), {
		attempt, lastGoodManifestSha256: manifest ? manifestDigest(manifest as BenchmarkManifest) : null,
		workloadAttempts: workloadAttempts.map(({ attempt: item, retained }) => ({ attempt: item, retained })),
		runnerStdout: stdout.slice(0, MAX_RUNNER_OUTPUT), runnerStderr: stderr.slice(0, MAX_RUNNER_OUTPUT),
	});
}

export function mergeRefreshWorkloads(language: Args['language']) {
	return language === 'python' ? orderedMergeWorkloads : orderedMemoryMergeWorkloads;
}

export async function refreshBenchmarks(args: Args, root = ROOT): Promise<{ outcome: 'measured' | 'unchanged' | 'failed' | 'awaiting-verification'; output: string; attempt: BenchmarkAttempt }> {
	const output = resolve(args.output);
	await mkdir(output, { recursive: true });
	let previous: BenchmarkManifest | null = null;
	let plan: BenchmarkPlan | null = null;
	const plans: BenchmarkPlan[] = [];
	let staged: Awaited<ReturnType<typeof stageResolvedPublicNpmInputs>> | null = null;
	let npmInputs: ResolvedNpmInputs | null = null;
	let runnerStdout = '';
	let runnerStderr = '';
	let candidateVersion: string | null = null;
	let workloadAttempts: { attempt: BenchmarkAttempt; retained: boolean }[] = [];
	try {
		const previousPath = args.previous ?? (await stat(join(output, 'manifest.json')).then(() => output).catch((error: NodeJS.ErrnoException) => error.code === 'ENOENT' ? undefined : Promise.reject(error)));
		previous = previousPath === output ? await verifyBenchmarkArtifact(output, 'smoke') : await copyPreviousArtifact(previousPath, output);
		const stageDir = join(output, 'staging');
		let pythonInputs: ResolvedPythonInputs | null = null;
		let phpInputs: PhpInputs | null = null;
		let javaInputs: Awaited<ReturnType<typeof stagePublicJavaInputs>> | null = null;
		if (args.language === 'php') {
			phpInputs = await preparePublicPhpBenchmark(root, stageDir);
			candidateVersion = phpInputs.version;
			for (const workload of mergeRefreshWorkloads(args.language)) {
				const inputProof = await writeInputs(join(output, '.plan-inputs', workload.id), workload);
				plans.push(await makePlan(phpInputs, inputProof.digest, workload, root));
			}
		} else if (args.language === 'python') {
			pythonInputs = await resolveCertifiedPythonInputs(args.wheel!, args.wheelReceipt!, args.worker!, args.workerManifest!, args.workerTag!);
			candidateVersion = pythonInputs.packageIdentity.version;
			const render = args.engine && args.weasyprintWheelhouse
				? await resolveRenderInputs(root, args.engine, args.weasyprintWheelhouse) : undefined;
			for (const workloadId of render ? [args.renderWorkload ?? 'render-invoice'] : mergeRefreshWorkloads(args.language).map(({ id }) => id)) {
				const inputDirectory = join(output, '.plan-inputs', workloadId);
				await mkdir(inputDirectory, { recursive: true });
				const inputProof = await writeInputs(inputDirectory, selectWorkload(workloadId));
				plans.push(await makePythonPlan(pythonInputs, inputProof.digest, workloadId, root, render));
			}
		} else if (args.language === 'java') {
			const lock = parseJson<unknown>(await readFile(join(root, 'tools/scripts/benchmark/java-pdfbox-dependencies.lock.json'), 'utf8'), 'Java/PDFBox dependency lock');
			javaInputs = await stagePublicJavaInputs(root, stageDir, lock);
			candidateVersion = javaInputs.version;
			for (const workload of mergeRefreshWorkloads(args.language)) {
				const inputProof = await writeInputs(join(output, '.plan-inputs', workload.id), workload);
				plans.push(await makeJavaPlan(javaInputs, inputProof.digest, workload, root));
			}
		} else {
			const state = parseJson<unknown>(await readFile(join(root, 'releases/state.json'), 'utf8'), 'Certified release ledger');
			const lock = parseJson<NpmPackageLock>(await readFile(join(root, 'tools/scripts/benchmark/npm-packages.registry.json'), 'utf8'), 'Comparator package lock');
			npmInputs = await resolveCurrentPublicNpmInputs(root, state, lock);
			candidateVersion = npmInputs.packageIdentity.version;
			for (const workload of mergeRefreshWorkloads(args.language)) {
				const inputProof = await writeInputs(join(output, '.plan-inputs', workload.id), workload);
				plans.push(await makePlan(npmInputs, inputProof.digest, workload, root));
			}
		}
		plan = plans[0] ?? null;
		if (!plan) throw new Error('Benchmark refresh produced no workload plans.');
		const runOutputs: string[] = [];
		const refreshed = await refreshPlanSet(previous, plans, async (runPlan) => {
			const runnerDirectory = join(output, '.runner-work', runPlan.workload.id);
			if (phpInputs) {
				try {
					await phpInputs.measure(runnerDirectory, runPlan.workload.id);
					return await stageRunRecord(runnerDirectory, output, runPlan);
				} finally {
					await rm(runnerDirectory, { recursive: true, force: true });
				}
			}
			if (javaInputs) {
				try {
					await measureJavaWorkload(javaInputs, runPlan, runnerDirectory);
					return await stageRunRecord(runnerDirectory, output, runPlan);
				} finally {
					await rm(runnerDirectory, { recursive: true, force: true });
				}
			}
			if (!pythonInputs) {
				if (!npmInputs) throw new Error('Verified npm benchmark inputs disappeared before staging.');
				staged ??= await stageResolvedPublicNpmInputs(npmInputs, stageDir);
			}
			const runnerArgs = pythonInputs
				? [
					join(root, 'tools/scripts/benchmark/run.script.ts'), '--profile=smoke', '--language=python',
					`--workload=${runPlan.workload.id}`, `--wheel=${pythonInputs.wheel}`,
					...(runPlan.renderEngine ? [`--engine=${args.engine}`, `--weasyprint-wheelhouse=${args.weasyprintWheelhouse}`] : []),
					`--wheel-receipt=${pythonInputs.receiptPath}`,
					`--worker=${pythonInputs.worker}`, `--worker-manifest=${pythonInputs.workerManifestPath}`, `--output=${runnerDirectory}`,
				]
				: [
					join(root, 'tools/scripts/benchmark/run.script.ts'), '--profile=smoke', '--language=javascript',
					`--workload=${runPlan.workload.id}`, `--npm-tarball=${staged!.tarball}`,
					`--npm-package-archives=${staged!.archivesDirectory}`, `--worker=${staged!.worker}`,
					`--worker-manifest=${staged!.workerManifest}`, `--output=${runnerDirectory}`,
				];
			try {
				const runner = spawnSync(process.execPath, runnerArgs, { cwd: root, encoding: 'utf8', timeout: 10 * 60_000, maxBuffer: 16 * 1024 * 1024 });
				const stdout = runner.stdout ?? '';
				const stderr = runner.stderr ?? '';
				runOutputs.push(`[${runPlan.workload.id}] stdout\n${stdout}`, `[${runPlan.workload.id}] stderr\n${stderr}`);
				if (runner.status !== 0 || runner.signal || runner.error) {
					throw new Error(`Benchmark runner for ${runPlan.workload.id} failed (${runner.status ?? runner.signal ?? 'spawn'}): ${(stderr || runner.error?.message || stdout).slice(0, 4_000)}`);
				}
				return await stageRunRecord(runnerDirectory, output, runPlan);
			} finally {
				await rm(runnerDirectory, { recursive: true, force: true });
			}
		});
		runnerStdout = runOutputs.filter((_, index) => index % 2 === 0).join('\n').slice(0, MAX_RUNNER_OUTPUT);
		runnerStderr = runOutputs.filter((_, index) => index % 2 === 1).join('\n').slice(0, MAX_RUNNER_OUTPUT);
		const failed = refreshed.results.find(({ outcome }) => outcome === 'failed');
		workloadAttempts = refreshed.results.map(({ attempt }) => ({ attempt, retained: failed === undefined || attempt.status === 'unchanged' }));
		if (failed) {
			const retainedManifest = previous ?? EMPTY_BENCHMARK_MANIFEST;
			await pruneOrphanRunDirectories(output, retainedManifest);
			const attempt = failed.attempt;
			await rm(join(output, 'staging'), { recursive: true, force: true });
			await rm(join(output, '.plan-inputs'), { recursive: true, force: true });
			await rm(join(output, '.runner-work'), { recursive: true, force: true });
			await appendEvidenceAttempt(output, attempt, previous, runnerStdout, runnerStderr, workloadAttempts);
			await writeGitHubOutput('changed', 'false');
			return { outcome: 'failed', output, attempt };
		}
		const manifest = refreshed.manifest;
		if (!manifest) throw new Error('Successful benchmark refresh batch produced no manifest.');
		workloadAttempts = refreshed.results.map(({ attempt }) => ({ attempt, retained: true }));
		await atomicJson(join(output, 'manifest.json'), manifest);
		await verifyBenchmarkArtifact(output, 'smoke');
		await pruneOrphanRunDirectories(output, manifest);
		await rm(join(output, 'staging'), { recursive: true, force: true });
		await rm(join(output, '.plan-inputs'), { recursive: true, force: true });
		await rm(join(output, '.runner-work'), { recursive: true, force: true });
		const attempt = refreshed.results.find(({ outcome }) => outcome === 'measured')?.attempt
			?? refreshed.results.at(-1)!.attempt;
		await appendEvidenceAttempt(output, attempt, manifest, runnerStdout, runnerStderr, workloadAttempts);
		await writeGitHubOutput('changed', refreshed.outcome === 'measured' ? 'true' : 'false');
		return { outcome: refreshed.outcome, output, attempt };
	} catch (error) {
		const status = error instanceof AwaitingPublicationVerification ? 'awaiting-verification' : 'failed';
		if (error instanceof AwaitingPublicationVerification) candidateVersion = error.candidateVersion;
		const workloadId = plan?.workload.id ?? (args.engine ? args.renderWorkload ?? 'render-invoice' : 'merge-10-ordered-memory');
		const attempt = createAttempt(plan, status, error instanceof Error ? error.message : String(error),
			candidateVersion, previousVersion(previous, workloadId, args.language), workloadId);
		workloadAttempts = workloadAttempts.map(({ attempt: item }) => ({ attempt: item, retained: item.status === 'unchanged' }));
		await Promise.all([
			rm(join(output, 'staging'), { recursive: true, force: true }),
			rm(join(output, '.plan-inputs'), { recursive: true, force: true }),
			rm(join(output, '.runner-work'), { recursive: true, force: true }),
		]);
		if (previous) {
			await atomicJson(join(output, 'manifest.json'), previous);
			await pruneOrphanRunDirectories(output, previous);
		} else {
			await rm(join(output, 'manifest.json'), { force: true });
			await pruneOrphanRunDirectories(output, EMPTY_BENCHMARK_MANIFEST);
		}
		await appendEvidenceAttempt(output, attempt, previous, runnerStdout, runnerStderr, workloadAttempts);
		await writeGitHubOutput('changed', 'false');
		return { outcome: status, output, attempt };
	}
}

async function pruneOrphanRunDirectories(root: string, manifest: BenchmarkManifest) {
	const keep = new Set(manifest.records.map(({ runId }) => runId));
	const runs = join(root, 'runs');
	for (const entry of await readdir(runs, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => error.code === 'ENOENT' ? [] : Promise.reject(error))) {
		if (entry.isDirectory() && !keep.has(entry.name)) await rm(join(runs, entry.name), { recursive: true, force: true });
	}
}

async function main() {
	const args = parseArgs(Bun.argv.slice(2));
	const result = await refreshBenchmarks(args);
	console.log(JSON.stringify({ outcome: result.outcome, output: result.output, planKey: result.attempt.planKey, status: result.attempt.status, currentVersion: result.attempt.currentVersion, candidateVersion: result.attempt.candidateVersion }, null, 2));
	if (result.outcome === 'failed' || result.outcome === 'awaiting-verification') process.exitCode = 1;
}

if (import.meta.main) main().catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
