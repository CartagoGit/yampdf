import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { workloadIdentity } from '../../../libs/benchmark-contract/corpus.service.ts';
import { selectWorkload } from '../benchmark/benchmark.service.ts';
import { benchmarkPlanKey, createVerifiedManifest, manifestDigest, parseBenchmarkManifest, refreshPlan, sha256 } from '../../../libs/benchmark-contract/artifacts/refresh.service.ts';
import { AwaitingPublicationVerification, resolveCurrentPublicNpmInputs, stageResolvedPublicNpmInputs, type NpmPackageLock, type PublicationReceipt } from './provenance.service.ts';
import type { BenchmarkAttempt, BenchmarkFileReceipt, BenchmarkManifest, BenchmarkPlan, Sha256 } from '../../../libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts';
import { listRunEvidenceFiles, verifyBenchmarkArtifact, verifyRunSummary } from '../../../libs/benchmark-contract/artifacts/verify.service.ts';

const ROOT = resolve(import.meta.dir, '../../..');
const MAX_PREVIOUS_BYTES = 96 * 1024 * 1024;
const MAX_RUNNER_OUTPUT = 12_000;

interface ReleaseState {
	published: { ts?: string };
	lastRelease: { tag: string; revision: string };
	components: { ts: Record<string, unknown>; core: Record<string, unknown> };
	publicationReceipts: { ts: PublicationReceipt };
}

interface Args { readonly profile: string; readonly output: string; readonly previous?: string; }

function parseArgs(argv: readonly string[]): Args {
	const values = new Map<string, string>();
	for (const token of argv) {
		if (!token.startsWith('--') || !token.includes('=')) throw new Error(`Invalid argument: ${token}`);
		const [key, ...parts] = token.slice(2).split('=');
		if (!key) throw new Error(`Invalid argument: ${token}`);
		values.set(key, parts.join('='));
	}
	if ([...values.keys()].some((key) => !['profile', 'output', 'previous'].includes(key))) throw new Error('Unknown benchmark refresh option.');
	const profile = values.get('profile') ?? '';
	const output = values.get('output') ?? '';
	if (profile !== 'smoke' || !output) throw new Error('Usage: bun tools/scripts/benchmark-artifacts/refresh.script.ts --profile=smoke --output=<artifact-dir> [--previous=<verified-artifact-dir>]');
	return { profile, output: resolve(ROOT, output), ...(values.has('previous') ? { previous: resolve(ROOT, values.get('previous')!) } : {}) };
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
	'libs/benchmark-contract/benchmark.model.ts',
	'libs/benchmark-contract/workload.registry.ts',
	'libs/benchmark-contract/corpus.service.ts',
	'libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts',
	'libs/benchmark-contract/artifacts/refresh.service.ts',
	'libs/benchmark-contract/artifacts/verify.service.ts',
	'libs/native/native.helper.ts',
	'tools/scripts/benchmark/run.script.ts',
	'tools/scripts/benchmark/benchmark.service.ts',
	'tools/scripts/benchmark/participant_helper.py',
	'tools/scripts/benchmark/js-participant-helper.script.mjs',
	'tools/scripts/benchmark/php-participant-helper.script.php',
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
	await atomicJson(join(output, 'manifest.json'), manifest);
	return manifest;
}

async function dockerImageId(): Promise<Sha256> {
	const result = spawnSync('/usr/bin/docker', ['image', 'inspect', '--format={{.Id}}', 'yampdf-toolbox'], { cwd: ROOT, encoding: 'utf8', timeout: 15_000 });
	const imageId = result.status === 0 ? result.stdout.trim() : '';
	if (!/^sha256:[a-f0-9]{64}$/u.test(imageId)) throw new Error(`Pinned toolbox image is unavailable: ${result.stderr.trim()}`);
	return imageId as Sha256;
}

async function makePlan(resolved: Awaited<ReturnType<typeof resolveCurrentPublicNpmInputs>>, root = ROOT): Promise<BenchmarkPlan> {
	const workload = selectWorkload('merge-10-ordered-memory');
	const identity = workloadIdentity(workload);
	const dockerfile = await readFile(join(root, 'docker/toolbox/Dockerfile'), 'utf8');
	return {
		schemaVersion: 1,
		environment: process.env.GITHUB_ACTIONS === 'true' ? 'hosted' : 'local',
		profile: 'smoke',
		workload: { id: workload.id, version: workload.version, digest: identity.workloadDigest as Sha256, semanticsDigest: identity.semanticsDigest as Sha256 },
		participants: [resolved.packageIdentity, resolved.comparatorIdentity],
		packageClosure: resolved.lock.packages.map((pkg) => ({ name: pkg.name, version: pkg.version, filename: pkg.filename, sha256: `sha256:${pkg.sha256}` as Sha256, integrity: pkg.integrity })),
		toolbox: { imageId: await dockerImageId(), dockerfileSha256: sha256(dockerfile), platform: `${process.platform}-${process.arch}` },
		runnerDigest: await benchmarkRunnerInputDigest(root),
	};
}

function previousVersion(manifest: BenchmarkManifest | null, workloadId: string): string | null {
	if (!manifest) return null;
	const record = manifest.records.find((item) => item.key === manifest.current[workloadId]);
	return record?.plan.participants.find(({ id }) => id === 'yampdf')?.version ?? null;
}

interface VisualAttempt {
	participant: string;
	pair: number;
	outputPath: string;
	outputBytes: number;
	outputDigest: string;
	oracle?: { evidence?: { actual?: { boxes?: number[][] } } };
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
	const leftBoxes = left.oracle?.evidence?.actual?.boxes;
	const rightBoxes = right.oracle?.evidence?.actual?.boxes;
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

function createAttempt(plan: BenchmarkPlan | null, status: BenchmarkAttempt['status'], reason: string, candidateVersion: string | null, currentVersion: string | null): BenchmarkAttempt {
	return {
		schemaVersion: 1, attemptedAt: new Date().toISOString(), profile: 'smoke',
		workloadId: plan?.workload.id ?? 'merge-10-ordered-memory',
		planKey: plan ? benchmarkPlanKey(plan) : sha256(reason), status, reason,
		candidateVersion, currentVersion,
	};
}

async function appendEvidenceAttempt(output: string, attempt: BenchmarkAttempt, previous: BenchmarkManifest | null, stdout = '', stderr = '') {
	const manifest = previous ? JSON.parse(await readFile(join(output, 'manifest.json'), 'utf8')) as unknown : null;
	await atomicJson(join(output, 'attempt.json'), {
		attempt, lastGoodManifestSha256: manifest ? manifestDigest(manifest as BenchmarkManifest) : null,
		runnerStdout: stdout.slice(0, MAX_RUNNER_OUTPUT), runnerStderr: stderr.slice(0, MAX_RUNNER_OUTPUT),
	});
}

export async function refreshBenchmarks(args: Args, root = ROOT): Promise<{ outcome: 'measured' | 'unchanged' | 'failed' | 'awaiting-verification'; output: string; attempt: BenchmarkAttempt }> {
	const output = resolve(args.output);
	await mkdir(output, { recursive: true });
	let previous: BenchmarkManifest | null = null;
	let plan: BenchmarkPlan | null = null;
	let staged: Awaited<ReturnType<typeof stageResolvedPublicNpmInputs>> | null = null;
	let runnerStdout = '';
	let runnerStderr = '';
	let candidateVersion: string | null = null;
	try {
		const previousPath = args.previous ?? (await stat(join(output, 'manifest.json')).then(() => output).catch((error: NodeJS.ErrnoException) => error.code === 'ENOENT' ? undefined : Promise.reject(error)));
		previous = previousPath === output ? await verifyBenchmarkArtifact(output, 'smoke') : await copyPreviousArtifact(previousPath, output);
		const state = parseJson<ReleaseState>(await readFile(join(root, 'releases/state.json'), 'utf8'), 'Certified release ledger');
		const lock = parseJson<NpmPackageLock>(await readFile(join(root, 'tools/scripts/benchmark/npm-packages.registry.json'), 'utf8'), 'Comparator package lock');
		const stageDir = join(output, 'staging');
		const resolved = await resolveCurrentPublicNpmInputs(root, state.publicationReceipts.ts, lock);
		candidateVersion = resolved.packageIdentity.version;
		plan = await makePlan(resolved, root);
		if (previous?.current[plan.workload.id] === benchmarkPlanKey(plan)) {
			const outcome = await refreshPlan(previous, plan, async () => { throw new Error('Idempotency guard executed the runner unexpectedly.'); });
			await rm(join(output, 'staging'), { recursive: true, force: true });
			await appendEvidenceAttempt(output, outcome.attempt, previous);
			await writeGitHubOutput('changed', 'false');
			return { outcome: 'unchanged', output, attempt: outcome.attempt };
		}
		staged = await stageResolvedPublicNpmInputs(resolved, stageDir);
		const runnerDirectory = join(output, '.runner-work');
		const runner = spawnSync(process.execPath, [
			join(root, 'tools/scripts/benchmark/run.script.ts'), '--profile=smoke', '--language=javascript',
			'--workload=merge-10-ordered-memory', `--npm-tarball=${staged.tarball}`,
			`--npm-package-archives=${staged.archivesDirectory}`, `--worker=${staged.worker}`,
			`--worker-manifest=${staged.workerManifest}`, `--output=${runnerDirectory}`,
		], { cwd: root, encoding: 'utf8', timeout: 10 * 60_000, maxBuffer: 16 * 1024 * 1024 });
		runnerStdout = runner.stdout ?? '';
		runnerStderr = runner.stderr ?? '';
		const measured = await refreshPlan(previous, plan, async () => {
			if (runner.status !== 0 || runner.signal || runner.error) throw new Error(`Benchmark runner failed (${runner.status ?? runner.signal ?? 'spawn'}): ${(runnerStderr || runner.error?.message || runnerStdout).slice(0, 4_000)}`);
			return await stageRunRecord(runnerDirectory, output, plan!);
		});
		await rm(runnerDirectory, { recursive: true, force: true });
		await rm(join(output, 'staging'), { recursive: true, force: true });
		if (measured.outcome !== 'measured') {
			await appendEvidenceAttempt(output, measured.attempt, previous, runnerStdout, runnerStderr);
			await writeGitHubOutput('changed', 'false');
			return { ...measured, outcome: 'failed', output };
		}
		await pruneOrphanRunDirectories(output, measured.manifest);
		await atomicJson(join(output, 'manifest.json'), measured.manifest);
		await verifyBenchmarkArtifact(output, 'smoke');
		await appendEvidenceAttempt(output, measured.attempt, measured.manifest, runnerStdout, runnerStderr);
		await writeGitHubOutput('changed', 'true');
		return { outcome: 'measured', output, attempt: measured.attempt };
	} catch (error) {
		const status = error instanceof AwaitingPublicationVerification ? 'awaiting-verification' : 'failed';
		if (error instanceof AwaitingPublicationVerification) candidateVersion = error.candidateVersion;
		const attempt = createAttempt(plan, status, error instanceof Error ? error.message : String(error), candidateVersion, previousVersion(previous, plan?.workload.id ?? 'merge-10-ordered-memory'));
		await rm(join(output, 'staging'), { recursive: true, force: true });
		await appendEvidenceAttempt(output, attempt, previous, runnerStdout, runnerStderr);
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
