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

const LEGACY_LANGUAGES: Readonly<Record<string, 'javascript' | 'python' | 'php'>> = {
	yampdf: 'javascript', 'pdf-lib': 'javascript', pypdf: 'python', weasyprint: 'python', fpdi: 'php',
};

function participantLanguage(plan: BenchmarkPlan, participant: BenchmarkPlan['participants'][number]): 'javascript' | 'python' | 'php' | 'java' {
	const language = participant.language ?? (plan.schemaVersion === 1 ? LEGACY_LANGUAGES[participant.id] : undefined);
	if (language !== 'javascript' && language !== 'python' && language !== 'php' && language !== 'java') {
		throw new Error(`Benchmark participant ${participant.id} has no supported language identity.`);
	}
	return language;
}

/** Hashes only comparison-defining identities; exact package versions and build inputs remain in the plan digest. */
export function benchmarkComparisonSlotKey(plan: BenchmarkPlan): Sha256 {
	if (plan.schemaVersion === 2 && !/^sha256:[a-f0-9]{64}$/u.test(plan.inputDigest ?? '')) {
		throw new Error('Current benchmark plans require an exact input digest.');
	}
	const participants = plan.participants.map((participant) => ({
		id: participant.id,
		language: participantLanguage(plan, participant),
		source: participant.source,
	})).sort((left, right) => `${left.id}:${left.language}:${left.source}`.localeCompare(`${right.id}:${right.language}:${right.source}`));
	return sha256(canonical({
		schemaVersion: 1,
		environment: plan.environment,
		profile: plan.profile,
		workload: { id: plan.workload.id, version: plan.workload.version, digest: plan.workload.digest, semanticsDigest: plan.workload.semanticsDigest },
		participants,
		platform: plan.toolbox.platform,
	}));
}

export function currentPlanKey(manifest: BenchmarkManifest, plan: BenchmarkPlan): Sha256 | undefined {
	return manifest.schemaVersion === 1 ? manifest.current[plan.workload.id] : manifest.current[benchmarkComparisonSlotKey(plan)];
}

export function currentRecordForWorkload(manifest: BenchmarkManifest, workloadId: string): VerifiedBenchmarkRecord | undefined {
	if (manifest.schemaVersion === 1) return manifest.records.find((record) => record.workloadId === workloadId && manifest.current[workloadId] === record.key);
	return manifest.records.find((record) => record.workloadId === workloadId && manifest.current[record.slotKey ?? ''] === record.key);
}

function migratedRecords(manifest: BenchmarkManifest): VerifiedBenchmarkRecord[] {
	return manifest.records.map((record) => ({ ...record, slotKey: record.slotKey ?? benchmarkComparisonSlotKey(record.plan) }));
}

function migratedCurrent(manifest: BenchmarkManifest): Record<string, Sha256> {
	if (manifest.schemaVersion === 2) return { ...manifest.current };
	const result: Record<string, Sha256> = {};
	for (const [workloadId, planKey] of Object.entries(manifest.current)) {
		const record = manifest.records.find((candidate) => candidate.workloadId === workloadId && candidate.key === planKey);
		if (record) result[benchmarkComparisonSlotKey(record.plan)] = planKey;
	}
	return result;
}

function validPlan(plan: unknown): plan is BenchmarkPlan {
	if (!plan || typeof plan !== 'object' || Array.isArray(plan)) return false;
	const candidate = plan as Partial<BenchmarkPlan>;
	const workload = candidate.workload;
	const toolbox = candidate.toolbox;
	if ((candidate.schemaVersion !== 1 && candidate.schemaVersion !== 2)
		|| (candidate.environment !== 'hosted' && candidate.environment !== 'local')
		|| typeof candidate.profile !== 'string' || !candidate.profile
		|| !workload || typeof workload.id !== 'string' || !workload.id || !Number.isSafeInteger(workload.version) || workload.version < 1
		|| !/^sha256:[a-f0-9]{64}$/u.test(workload.digest) || !/^sha256:[a-f0-9]{64}$/u.test(workload.semanticsDigest)
		|| !Array.isArray(candidate.participants) || candidate.participants.length !== 2
		|| !Array.isArray(candidate.packageClosure) || !toolbox
		|| !/^sha256:[a-f0-9]{64}$/u.test(toolbox.imageId) || !/^sha256:[a-f0-9]{64}$/u.test(toolbox.dockerfileSha256)
		|| typeof toolbox.platform !== 'string' || !toolbox.platform
		|| !/^sha256:[a-f0-9]{64}$/u.test(candidate.runnerDigest ?? '')
		|| (candidate.schemaVersion === 2 && !/^sha256:[a-f0-9]{64}$/u.test(candidate.inputDigest ?? ''))) return false;
	const participantIds = new Set<string>();
	for (const participant of candidate.participants) {
		if (!participant || typeof participant !== 'object' || !['yampdf', 'pdf-lib', 'pypdf', 'weasyprint', 'fpdi', 'pdfbox'].includes(participant.id)
			|| participantIds.has(participant.id) || typeof participant.version !== 'string' || !participant.version
			|| typeof participant.artifact !== 'string' || !participant.artifact
			|| !/^sha256:[a-f0-9]{64}$/u.test(participant.sha256)
			|| !['public-registry', 'public-release', 'certified-candidate'].includes(participant.source)
			|| (participant.integrity !== undefined && typeof participant.integrity !== 'string')
			|| (participant.id === 'pdfbox' && (participant.language !== 'java' || candidate.schemaVersion !== 2))
			|| (candidate.schemaVersion === 2 && participant.language !== 'javascript' && participant.language !== 'python' && participant.language !== 'php' && participant.language !== 'java')
			|| (candidate.schemaVersion === 1 && participant.language !== undefined && participant.language !== 'javascript' && participant.language !== 'python' && participant.language !== 'php')) return false;
		participantIds.add(participant.id);
	}
	for (const pin of candidate.packageClosure) {
		if (!pin || typeof pin !== 'object' || typeof pin.name !== 'string' || !pin.name || typeof pin.version !== 'string'
			|| !pin.version || typeof pin.filename !== 'string' || !pin.filename || !/^sha256:[a-f0-9]{64}$/u.test(pin.sha256)
			|| typeof pin.integrity !== 'string' || !pin.integrity) return false;
	}
	return true;
}

export function parseBenchmarkManifest(text: string): BenchmarkManifest {
	const value: unknown = JSON.parse(text);
	if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Benchmark manifest must be an object.');
	const manifest = value as Partial<BenchmarkManifest>;
	if ((manifest.schemaVersion !== 1 && manifest.schemaVersion !== 2) || typeof manifest.generatedAt !== 'string'
		|| !manifest.current || typeof manifest.current !== 'object' || Array.isArray(manifest.current)
		|| !Array.isArray(manifest.records)) throw new Error('Benchmark manifest schema is invalid.');
	const records = manifest.records as VerifiedBenchmarkRecord[];
	const keys = new Set<string>();
	for (const record of records) {
		if (!record || typeof record !== 'object' || !/^sha256:[a-f0-9]{64}$/u.test(record.key)
			|| typeof record.runId !== 'string' || typeof record.profile !== 'string' || typeof record.workloadId !== 'string'
			|| !validPlan(record.plan) || benchmarkPlanKey(record.plan) !== record.key
			|| (manifest.schemaVersion === 2 && (!/^sha256:[a-f0-9]{64}$/u.test(record.slotKey ?? '') || record.slotKey !== benchmarkComparisonSlotKey(record.plan)))
			|| !record.summary || typeof record.summary.path !== 'string' || !Number.isSafeInteger(record.summary.bytes)
			|| !/^sha256:[a-f0-9]{64}$/u.test(record.summary.sha256) || !Array.isArray(record.files)
			|| record.files.some((file) => !file || typeof file.path !== 'string' || !Number.isSafeInteger(file.bytes) || !/^sha256:[a-f0-9]{64}$/u.test(file.sha256))
			|| keys.has(record.key)) throw new Error('Benchmark manifest contains an invalid or duplicate run record.');
		keys.add(record.key);
	}
	for (const [identity, key] of Object.entries(manifest.current)) {
		const selected = records.find((record) => record.key === key);
		const validIdentity = manifest.schemaVersion === 1 ? selected?.workloadId === identity
			: /^sha256:[a-f0-9]{64}$/u.test(identity) && selected?.slotKey === identity;
		if (typeof key !== 'string' || !keys.has(key) || !validIdentity) {
			throw new Error(`Benchmark current pointer for ${identity} does not name a retained verified record.`);
		}
	}
	return manifest as BenchmarkManifest;
}

export function recordExists(manifest: BenchmarkManifest, plan: BenchmarkPlan): boolean {
	const key = benchmarkPlanKey(plan);
	return currentPlanKey(manifest, plan) === key && manifest.records.some((record) => record.key === key);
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
	const slotKey = benchmarkComparisonSlotKey(plan);
	const nextRecord: VerifiedBenchmarkRecord = {
		...record, key, slotKey, plan, profile: plan.profile, workloadId: plan.workload.id,
	};
	const current = { ...migratedCurrent(prior), [slotKey]: key };
	const all = [nextRecord, ...migratedRecords(prior).filter((item) => item.key !== key)]
		.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
	const activeKeys = new Set(Object.values(current));
	const active = all.filter((item) => activeKeys.has(item.key));
	if (active.length !== activeKeys.size) throw new Error('Benchmark manifest current slots do not resolve to distinct retained records.');
	const records = [...active, ...all.filter((item) => !activeKeys.has(item.key)).slice(0, Math.max(0, retainedRecords - active.length))];
	if (records.length > 100) throw new RangeError('Benchmark active comparison slots exceed the 100-record manifest bound.');
	return { schemaVersion: 2, generatedAt: now.toISOString(), current, records };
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
	const slotKey = benchmarkComparisonSlotKey(plan);
	if (recordExists(manifest, plan)) return {
		outcome: 'unchanged', manifest,
		attempt: { schemaVersion: 2, attemptedAt: now.toISOString(), profile: plan.profile, workloadId: plan.workload.id,
			planKey: key, slotKey, status: 'unchanged', reason: null, candidateVersion: plan.participants[0]?.version ?? null,
			currentVersion: plan.participants[0]?.version ?? null },
	};
	try {
		const record = await executeAndVerify();
		const promoted = createVerifiedManifest(manifest, plan, record, now);
		return { outcome: 'measured', manifest: promoted, attempt: {
			schemaVersion: 2, attemptedAt: now.toISOString(), profile: plan.profile, workloadId: plan.workload.id,
			planKey: key, slotKey, status: 'measured', reason: null, candidateVersion: plan.participants[0]?.version ?? null,
			currentVersion: plan.participants[0]?.version ?? null,
		} };
	} catch (error) {
		return { outcome: 'failed', manifest, attempt: {
			schemaVersion: 2, attemptedAt: now.toISOString(), profile: plan.profile, workloadId: plan.workload.id,
			planKey: key, slotKey, status: 'failed', reason: error instanceof Error ? error.message : String(error),
			candidateVersion: plan.participants[0]?.version ?? null,
			currentVersion: manifest.records.find((record) => currentPlanKey(manifest, record.plan) === record.key
				&& benchmarkComparisonSlotKey(record.plan) === slotKey)?.plan.participants[0]?.version ?? null,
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
	if ((attempt.schemaVersion !== 1 && attempt.schemaVersion !== 2) || !Number.isFinite(Date.parse(attempt.attemptedAt)) || typeof attempt.profile !== 'string'
		|| typeof attempt.workloadId !== 'string' || !/^sha256:[a-f0-9]{64}$/u.test(attempt.planKey)
		|| (attempt.schemaVersion === 2 && !/^sha256:[a-f0-9]{64}$/u.test(attempt.slotKey ?? ''))
		|| !['measured', 'unchanged', 'failed', 'awaiting-verification'].includes(attempt.status)
		|| !(attempt.reason === null || typeof attempt.reason === 'string')
		|| !(attempt.candidateVersion === null || typeof attempt.candidateVersion === 'string')
		|| !(attempt.currentVersion === null || typeof attempt.currentVersion === 'string')) throw new Error('Refresh attempt status marker is invalid.');
	const lastGoodDigest = wrapper.lastGoodManifestSha256;
	if (!(lastGoodDigest === null || typeof lastGoodDigest === 'string' && /^sha256:[a-f0-9]{64}$/u.test(lastGoodDigest))) throw new Error('Refresh attempt last-good manifest digest is invalid.');
	if (manifest) {
		if ((lastGoodDigest ?? null) !== manifestDigest(manifest)) throw new Error('Refresh attempt is not linked to the supplied last-good manifest.');
		if ((attempt.status === 'measured' || attempt.status === 'unchanged')
			&& (attempt.schemaVersion === 1 ? manifest.current[attempt.workloadId] !== attempt.planKey : manifest.current[attempt.slotKey!] !== attempt.planKey)) {
			throw new Error('Successful refresh attempt does not point to the current verified record.');
		}
	}
	if (attempt.status === 'awaiting-verification' && (!attempt.candidateVersion || !attempt.reason)) throw new Error('Awaiting-verification marker lacks its candidate version or reason.');
	if (attempt.status === 'failed' && !attempt.reason) throw new Error('Failed refresh marker lacks its failure reason.');
	return attempt;
}
