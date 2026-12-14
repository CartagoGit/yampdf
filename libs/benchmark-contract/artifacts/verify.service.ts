import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import type { BenchmarkFileReceipt, BenchmarkManifest, BenchmarkPlan, Sha256, VerifiedBenchmarkRecord } from './benchmark-artifacts.model.ts';
import { benchmarkPlanKey, parseBenchmarkManifest, sha256 } from './refresh.service.ts';

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_RUN_BYTES = 64 * 1024 * 1024;
const MAX_RUN_FILES = 2_000;

function object(value: unknown): Record<string, unknown> | null {
	return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function string(value: unknown): string | null {
	return typeof value === 'string' ? value : null;
}

function normalizedDigest(value: unknown): Sha256 | null {
	if (typeof value !== 'string') return null;
	if (/^sha256:[a-f0-9]{64}$/u.test(value)) return value as Sha256;
	if (/^[a-f0-9]{64}$/u.test(value)) return `sha256:${value}`;
	return null;
}

function participantEvidence(summary: Record<string, unknown>, id: string): { version: string; digest: Sha256; integrity: string | null; status: string; failedAttempts: number; packages: Array<Record<string, unknown>> } {
	const participants = object(summary.participants);
	const participant = object(participants?.[id]);
	if (!participant) throw new Error(`Run summary is missing participant ${id}.`);
	let version: unknown;
	let digest: Sha256 | null = null;
	let packageIntegrity: unknown;
	let packageRows: Array<Record<string, unknown>> = [];
	if (id === 'yampdf') {
		const pkg = object(participant.package);
		version = pkg?.version;
		digest = normalizedDigest(pkg?.sha256);
		packageIntegrity = pkg?.integrity;
	} else if (id === 'pdf-lib') {
		const comparator = object(participant.comparator);
		packageRows = Array.isArray(comparator?.packages) ? comparator.packages.map(object).filter((entry): entry is Record<string, unknown> => entry !== null) : [];
		const pkg = packageRows.find((entry) => entry.name === 'pdf-lib');
		version = pkg?.version;
		digest = normalizedDigest(pkg?.sha256);
		packageIntegrity = pkg?.integrity;
	} else {
		throw new Error(`The hosted smoke verifier does not yet admit ${id}.`);
	}
	const evidence = object(participant.evidence);
	const result = object(evidence?.result);
	const status = string(result?.status);
	const failedAttempts = result?.failedAttempts;
	if (typeof version !== 'string' || !digest || !status || !Number.isSafeInteger(failedAttempts)) {
		throw new Error(`Run summary has incomplete identity or result evidence for ${id}.`);
	}
	return { version, digest, integrity: typeof packageIntegrity === 'string' ? packageIntegrity : null, status, failedAttempts: failedAttempts as number, packages: packageRows };
}

export function verifyRunSummary(summaryValue: unknown, plan: BenchmarkPlan): void {
	const summary = object(summaryValue);
	if (!summary || summary.schemaVersion !== 1 || typeof summary.runId !== 'string' || !summary.runId
		|| !Array.isArray(summary.attempts)) throw new Error('Benchmark run summary has an unsupported schema.');
	const workload = object(summary.workload);
	const identity = object(summary.identity);
	const toolbox = object(summary.toolbox);
	const build = object(object(toolbox?.buildEvidence));
	if (workload?.id !== plan.workload.id || workload.version !== plan.workload.version
		|| !identity || identity.workloadDigest !== plan.workload.digest || identity.semanticsDigest !== plan.workload.semanticsDigest
		|| !normalizedDigest(identity.inputDigest) || normalizedDigest(toolbox?.imageId) !== plan.toolbox.imageId
		|| normalizedDigest(build?.dockerfileSha256) !== plan.toolbox.dockerfileSha256) {
		throw new Error('Run summary workload, corpus, toolbox, or input identity differs from the admitted plan.');
	}
	const participants = object(summary.participants);
	if (!participants) throw new Error('Run summary participant list is missing.');
	for (const expected of plan.participants) {
		const actual = participantEvidence(summary, expected.id);
		if (actual.version !== expected.version || actual.digest !== expected.sha256
			|| (expected.integrity !== undefined && actual.integrity !== expected.integrity)
			|| actual.status !== 'measured' || actual.failedAttempts !== 0) {
			throw new Error(`Run summary does not contain a complete measured result for ${expected.id}@${expected.version}.`);
		}
		if (expected.id === 'pdf-lib') {
			const actualPins = actual.packages.map((pkg) => ({ name: pkg.name, version: pkg.version, filename: pkg.filename, sha256: normalizedDigest(pkg.sha256), integrity: pkg.integrity }))
				.sort((left, right) => String(left.name).localeCompare(String(right.name)));
			const expectedPins = plan.packageClosure.map((pkg) => ({ ...pkg })).sort((left, right) => left.name.localeCompare(right.name));
			if (JSON.stringify(actualPins) !== JSON.stringify(expectedPins)) throw new Error('Run summary comparator closure differs from the exact digest-pinned plan.');
		}
	}
	const attempts = summary.attempts.map(object);
	if (attempts.length !== 6 || attempts.some((attempt) => !attempt
		|| attempt.exitCode !== 0 || attempt.timedOut !== false
		|| object(attempt.containerCleanup)?.ok !== true
		|| string(object(attempt.oracle)?.status) !== 'validated'
		|| (attempt.pairOracle !== undefined && attempt.pairOracle !== null && string(object(attempt.pairOracle)?.status) !== 'validated'))) {
		throw new Error('Every paired invocation must succeed, clean up, and pass its independent qpdf oracle.');
	}
	const oracles = object(summary.oracles);
	if (!oracles || oracles.independent !== true || oracles.checked !== attempts.length) throw new Error('Run summary does not account for every independent qpdf output check.');
}

async function filesUnder(directory: string, root: string, result: BenchmarkFileReceipt[], total: { bytes: number }): Promise<void> {
	for (const entry of await readdir(directory, { withFileTypes: true })) {
		const fullPath = join(directory, entry.name);
		if (entry.isSymbolicLink()) throw new Error('Benchmark evidence cannot contain symbolic links.');
		if (entry.isDirectory()) { await filesUnder(fullPath, root, result, total); continue; }
		if (!entry.isFile() || !(entry.name.endsWith('.json')
			|| (entry.name.endsWith('.png') && relative(root, directory) === 'visuals'))) continue;
		const metadata = await lstat(fullPath);
		if (metadata.size > MAX_FILE_BYTES) throw new Error(`Benchmark evidence file exceeds 8 MiB: ${relative(root, fullPath)}`);
		const bytes = await readFile(fullPath);
		total.bytes += bytes.byteLength;
		if (total.bytes > MAX_RUN_BYTES || result.length >= MAX_RUN_FILES) throw new Error('Benchmark evidence run exceeds its bounded retention budget.');
		result.push({ path: relative(root, fullPath).split(sep).join('/'), bytes: bytes.byteLength, sha256: sha256(bytes) });
	}
}

export async function listRunEvidenceFiles(runDirectory: string): Promise<BenchmarkFileReceipt[]> {
	const root = resolve(runDirectory);
	const result: BenchmarkFileReceipt[] = [];
	const total = { bytes: 0 };
	for (const name of ['summary.json', 'attempts', 'oracles', 'inputs', 'visuals']) {
		const path = join(root, name);
		try {
			const info = await lstat(path);
			if (info.isFile() && name === 'summary.json') {
				if (info.size > MAX_FILE_BYTES) throw new Error('Benchmark summary exceeds 8 MiB.');
				const bytes = await readFile(path);
				total.bytes += bytes.byteLength;
				result.push({ path: 'summary.json', bytes: bytes.byteLength, sha256: sha256(bytes) });
			} else if (info.isDirectory()) await filesUnder(path, root, result, total);
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
		}
	}
	if (!result.some(({ path }) => path === 'summary.json')) throw new Error('Benchmark run is missing summary.json.');
	return result.sort((left, right) => left.path.localeCompare(right.path));
}

export async function readBenchmarkFile(root: string, receipt: BenchmarkFileReceipt): Promise<Buffer> {
	const rootPath = await realpath(root);
	const { path: relativePath, bytes: expectedBytes, sha256: expectedDigest } = receipt;
	if (relativePath.includes('\\') || relativePath.includes(':')
		|| relativePath.split('/').some((part) => part === '..' || part === '' || part === '.')) {
		throw new Error('Benchmark evidence path is not a safe relative path.');
	}
	const path = resolve(rootPath, relativePath);
	const metadata = await lstat(path);
	if (!metadata.isFile() || await realpath(path) !== path) throw new Error(`Benchmark evidence path is not a regular file: ${relativePath}`);
	if (expectedBytes < 0 || expectedBytes > MAX_FILE_BYTES || metadata.size !== expectedBytes) {
		throw new Error(`Benchmark raw receipt failed its size: ${relativePath}`);
	}
	const bytes = await readFile(path);
	if (bytes.byteLength !== expectedBytes || sha256(bytes) !== expectedDigest) {
		throw new Error(`Benchmark raw receipt failed its digest: ${relativePath}`);
	}
	return bytes;
}

export async function verifyBenchmarkArtifact(root: string, profile?: string): Promise<BenchmarkManifest> {
	const manifestPath = join(resolve(root), 'manifest.json');
	const metadata = await lstat(manifestPath);
	if (!metadata.isFile() || metadata.size > MAX_FILE_BYTES) throw new Error('Benchmark manifest is not a bounded regular file.');
	const manifest = parseBenchmarkManifest(await readFile(manifestPath, 'utf8'));
	if (profile && manifest.records.some((record) => record.profile !== profile)) throw new Error(`Benchmark artifact contains records outside profile ${profile}.`);
	const environmentPartitions = new Set(manifest.records.map((record) => record.plan.environment));
	if (environmentPartitions.size > 1) throw new Error('Benchmark artifact mixes local and hosted evidence partitions.');
	for (const record of manifest.records) {
		if (record.key !== benchmarkPlanKey(record.plan)) throw new Error('Benchmark run record does not match its plan identity.');
		const fileReceipts = new Map(record.files.map((file) => [file.path, file]));
		if (fileReceipts.size !== record.files.length || record.files.length > MAX_RUN_FILES
			|| record.files.reduce((sum, file) => sum + file.bytes, 0) > MAX_RUN_BYTES) {
			throw new Error('Benchmark evidence run exceeds its bounded retention budget or contains duplicate receipts.');
		}
		const runPrefix = `runs/${record.runId}/`;
		const summary = fileReceipts.get(record.summary.path);
		if (!summary || record.summary.path !== `${runPrefix}summary.json`
			|| summary.sha256 !== record.summary.sha256 || summary.bytes !== record.summary.bytes
			|| record.files.some((file) => !file.path.startsWith(runPrefix))) {
			throw new Error('Benchmark run summary is not linked by the raw evidence manifest.');
		}
		for (const receipt of record.files) {
			const bytes = await readBenchmarkFile(root, receipt);
			if (receipt.path === summary.path) verifyRunSummary(JSON.parse(bytes.toString('utf8')), record.plan);
		}
	}
	return manifest;
}
