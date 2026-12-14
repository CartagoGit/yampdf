import { createHash } from 'node:crypto';
import type { BenchmarkAttempt, BenchmarkManifest, BenchmarkPlan, Sha256, VerifiedBenchmarkRecord } from './benchmark-artifacts.model.ts';
import { EMPTY_BENCHMARK_MANIFEST } from './benchmark-artifacts.model.ts';

function canonical(value: unknown): string {
	if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
	if (value && typeof value === 'object') {
		const entries = Object.entries(value as Record<string, unknown>).sort(([left], [right]) => left.localeCompare(right));
		return `{${entries.map(([key, child]) => `${JSON.stringify(key)}:${canonical(child)}`).join(',')}}`;
	}
	return JSON.stringify(value);
}

export function sha256(value: string | Uint8Array): Sha256 {
	return `sha256:${createHash('sha256').update(value).digest('hex')}`;
}

export function benchmarkPlanKey(plan: BenchmarkPlan): Sha256 {
	return sha256(canonical(plan));
}

export function parseBenchmarkManifest(text: string): BenchmarkManifest {
	const value: unknown = JSON.parse(text);
	if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Benchmark manifest must be an object.');
	const manifest = value as Partial<BenchmarkManifest>;
	if (manifest.schemaVersion !== 1 || typeof manifest.generatedAt !== 'string'
		|| !manifest.current || typeof manifest.current !== 'object' || Array.isArray(manifest.current)
		|| !Array.isArray(manifest.records)) throw new Error('Benchmark manifest schema is invalid.');
	const records = manifest.records as VerifiedBenchmarkRecord[];
	const keys = new Set<string>();
	for (const record of records) {
		if (!record || typeof record !== 'object' || !/^sha256:[a-f0-9]{64}$/u.test(record.key)
			|| typeof record.runId !== 'string' || typeof record.profile !== 'string' || typeof record.workloadId !== 'string'
			|| !record.plan || benchmarkPlanKey(record.plan) !== record.key
			|| !record.summary || typeof record.summary.path !== 'string' || !Number.isSafeInteger(record.summary.bytes)
			|| !/^sha256:[a-f0-9]{64}$/u.test(record.summary.sha256) || !Array.isArray(record.files)
			|| record.files.some((file) => !file || typeof file.path !== 'string' || !Number.isSafeInteger(file.bytes) || !/^sha256:[a-f0-9]{64}$/u.test(file.sha256))
			|| keys.has(record.key)) throw new Error('Benchmark manifest contains an invalid or duplicate run record.');
		keys.add(record.key);
	}
	for (const [workloadId, key] of Object.entries(manifest.current)) {
		if (typeof key !== 'string' || !keys.has(key) || !records.some((record) => record.workloadId === workloadId && record.key === key)) {
			throw new Error(`Benchmark current pointer for ${workloadId} does not name a retained verified record.`);
		}
	}
	return manifest as BenchmarkManifest;
}

export function recordExists(manifest: BenchmarkManifest, plan: BenchmarkPlan): boolean {
	const key = benchmarkPlanKey(plan);
	return manifest.current[plan.workload.id] === key && manifest.records.some((record) => record.key === key);
}

export function createVerifiedManifest(
	previous: BenchmarkManifest | null,
	plan: BenchmarkPlan,
	record: Omit<VerifiedBenchmarkRecord, 'key' | 'plan' | 'profile' | 'workloadId'>,
	now = new Date(),
	retainedRecords = 12,
): BenchmarkManifest {
	if (!Number.isSafeInteger(retainedRecords) || retainedRecords < 1 || retainedRecords > 100) throw new RangeError('retainedRecords must be from 1 to 100.');
	const prior = previous ?? EMPTY_BENCHMARK_MANIFEST;
	const key = benchmarkPlanKey(plan);
	const nextRecord: VerifiedBenchmarkRecord = {
		...record, key, plan, profile: plan.profile, workloadId: plan.workload.id,
	};
	const records = [nextRecord, ...prior.records.filter((item) => item.key !== key)]
		.sort((left, right) => right.createdAt.localeCompare(left.createdAt)).slice(0, retainedRecords);
	const current = { ...prior.current, [plan.workload.id]: key };
	for (const [workloadId, currentKey] of Object.entries(current)) {
		if (!records.some((item) => item.workloadId === workloadId && item.key === currentKey)) delete current[workloadId];
	}
	return { schemaVersion: 1, generatedAt: now.toISOString(), current, records };
}

export interface RefreshOutcome {
	readonly outcome: 'measured' | 'unchanged' | 'failed';
	readonly manifest: BenchmarkManifest;
	readonly attempt: BenchmarkAttempt;
}

export async function refreshPlan(
	previous: BenchmarkManifest | null,
	plan: BenchmarkPlan,
	executeAndVerify: () => Promise<Omit<VerifiedBenchmarkRecord, 'key' | 'plan' | 'profile' | 'workloadId'>>,
	now = new Date(),
): Promise<RefreshOutcome> {
	const manifest = previous ?? EMPTY_BENCHMARK_MANIFEST;
	const key = benchmarkPlanKey(plan);
	if (recordExists(manifest, plan)) return {
		outcome: 'unchanged', manifest,
		attempt: { schemaVersion: 1, attemptedAt: now.toISOString(), profile: plan.profile, workloadId: plan.workload.id,
			planKey: key, status: 'unchanged', reason: null, candidateVersion: plan.participants[0]?.version ?? null,
			currentVersion: plan.participants[0]?.version ?? null },
	};
	try {
		const record = await executeAndVerify();
		const promoted = createVerifiedManifest(manifest, plan, record, now);
		return { outcome: 'measured', manifest: promoted, attempt: {
			schemaVersion: 1, attemptedAt: now.toISOString(), profile: plan.profile, workloadId: plan.workload.id,
			planKey: key, status: 'measured', reason: null, candidateVersion: plan.participants[0]?.version ?? null,
			currentVersion: plan.participants[0]?.version ?? null,
		} };
	} catch (error) {
		return { outcome: 'failed', manifest, attempt: {
			schemaVersion: 1, attemptedAt: now.toISOString(), profile: plan.profile, workloadId: plan.workload.id,
			planKey: key, status: 'failed', reason: error instanceof Error ? error.message : String(error),
			candidateVersion: plan.participants[0]?.version ?? null,
			currentVersion: manifest.records.find((record) => manifest.current[plan.workload.id] === record.key)?.plan.participants[0]?.version ?? null,
		} };
	}
}

export function manifestDigest(manifest: BenchmarkManifest): Sha256 {
	return sha256(JSON.stringify(manifest));
}

export function verifyAttemptEnvelope(value: unknown, manifest?: BenchmarkManifest): BenchmarkAttempt {
	if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Refresh attempt receipt must be an object.');
	const wrapper = value as Record<string, unknown>;
	const raw = wrapper.attempt;
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Refresh attempt is missing its status record.');
	const attempt = raw as BenchmarkAttempt;
	if (attempt.schemaVersion !== 1 || !Number.isFinite(Date.parse(attempt.attemptedAt)) || typeof attempt.profile !== 'string'
		|| typeof attempt.workloadId !== 'string' || !/^sha256:[a-f0-9]{64}$/u.test(attempt.planKey)
		|| !['measured', 'unchanged', 'failed', 'awaiting-verification'].includes(attempt.status)
		|| !(attempt.reason === null || typeof attempt.reason === 'string')
		|| !(attempt.candidateVersion === null || typeof attempt.candidateVersion === 'string')
		|| !(attempt.currentVersion === null || typeof attempt.currentVersion === 'string')) throw new Error('Refresh attempt status marker is invalid.');
	const lastGoodDigest = wrapper.lastGoodManifestSha256;
	if (!(lastGoodDigest === null || typeof lastGoodDigest === 'string' && /^sha256:[a-f0-9]{64}$/u.test(lastGoodDigest))) throw new Error('Refresh attempt last-good manifest digest is invalid.');
	if (manifest) {
		if ((lastGoodDigest ?? null) !== manifestDigest(manifest)) throw new Error('Refresh attempt is not linked to the supplied last-good manifest.');
		if ((attempt.status === 'measured' || attempt.status === 'unchanged') && manifest.current[attempt.workloadId] !== attempt.planKey) {
			throw new Error('Successful refresh attempt does not point to the current verified record.');
		}
	}
	if (attempt.status === 'awaiting-verification' && (!attempt.candidateVersion || !attempt.reason)) throw new Error('Awaiting-verification marker lacks its candidate version or reason.');
	if (attempt.status === 'failed' && !attempt.reason) throw new Error('Failed refresh marker lacks its failure reason.');
	return attempt;
}
