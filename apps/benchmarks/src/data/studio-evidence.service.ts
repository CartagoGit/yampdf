import { constants } from 'node:fs';
import { lstat, open, readFile, realpath } from 'node:fs/promises';
import type { FileHandle } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { BenchmarkEvidence } from '../../../../libs/benchmark-contract/benchmark.model.ts';
import { comparisonStatus } from '../../../../libs/benchmark-contract/comparison.service.ts';
import { evidenceDigest } from '../../../../libs/benchmark-contract/corpus.service.ts';
import type { BenchmarkManifest, VerifiedBenchmarkRecord } from '../../../../libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts';
import { currentPlanKey, parseBenchmarkManifest, sha256, verifyAttemptEnvelope } from '../../../../libs/benchmark-contract/artifacts/refresh.service.ts';
import { readBenchmarkFile, verifyBenchmarkArtifact } from '../../../../libs/benchmark-contract/artifacts/verify.service.ts';
import { readNativeCapacityArtifact, type NativeCapacityHostedRun, type NativeCapacityProject, type NativeCapacityWorker } from '../../../../libs/benchmark-contract/artifacts/native-capacity.service.ts';
import { BENCHMARK_WORKLOADS } from '../../../../libs/benchmark-contract/workload.registry.ts';
import type { StudioComparison, StudioData, StudioLaneAttempt, StudioNativeCapacity, StudioParticipant, StudioSample, StudioVisual } from './studio.model.ts';

const PROJECTION_FILES = { manifest: 'manifest.json', attempt: 'attempt.json' } as const;
const LANE_STATUS_FILE = 'lane-status.json';
const MAX_LANE_RECEIPT_BYTES = 96 * 1024 * 1024;
const MAX_STUDIO_ATTEMPT_BYTES = 64 * 1024;
type StudioLanguage = StudioLaneAttempt['language'];
interface LaneReceiptIndex {
  schemaVersion: 1;
  lanes: Array<{ language: StudioLanguage; receipt?: { attemptSha256: string; manifestSha256: string | null };
    unavailable?: Pick<StudioLaneAttempt, 'status' | 'attemptedAt' | 'candidateVersion' | 'currentVersion' | 'reason'> }>;
}

export interface StudioSnapshot {
  root: string;
  evidence: BenchmarkManifest | null;
  data: StudioData;
}

export function studioArtifactPath(repositoryRoot: string): string {
  return resolve(repositoryRoot, process.env.YAMPDF_BENCHMARK_ARTIFACT ?? '.cache/yampdf/benchmark-refresh-local');
}

export async function readStudioNativeCapacity(
  repositoryRoot: string,
  releasedProject?: NativeCapacityProject,
): Promise<{ root: string; data: StudioNativeCapacity } | null> {
  const artifact = process.env.YAMPDF_NATIVE_CAPACITY_ARTIFACT;
  const verification = process.env.YAMPDF_NATIVE_CAPACITY_VERIFICATION;
  if (!artifact || !verification) return null;
  try {
    const root = resolve(repositoryRoot, artifact);
    const pin = resolve(repositoryRoot, verification);
    const info = await lstat(pin);
    if (!info.isFile() || await realpath(pin) !== pin || info.size > MAX_STUDIO_ATTEMPT_BYTES) return null;
    const identity = JSON.parse(await readFile(pin, 'utf8')) as { project: NativeCapacityProject; worker: NativeCapacityWorker };
    const hosted = process.env.YAMPDF_NATIVE_CAPACITY_HOSTED_RUN
      ? JSON.parse(process.env.YAMPDF_NATIVE_CAPACITY_HOSTED_RUN) as NativeCapacityHostedRun
      : undefined;
    const verified = await readNativeCapacityArtifact(root, { ...identity, hosted });
    const release = releasedProject ?? (JSON.parse(await readFile(join(repositoryRoot, 'releases/state.json'), 'utf8')) as {
      lastRelease: NativeCapacityProject;
    }).lastRelease;
    const current = release.tag === identity.project.tag && release.revision === identity.project.revision;
    return { root, data: { ...verified, project: identity.project, worker: identity.worker, current } };
  } catch {
    return null;
  }
}

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function readPair(summary: Record<string, unknown>, id: string): BenchmarkEvidence {
  return object(object(summary.participants)[id]).evidence as BenchmarkEvidence;
}

function samples(evidence: BenchmarkEvidence): StudioSample[] {
  if (evidence.result.status !== 'measured') return [];
  return evidence.result.observations.flatMap(({ sample }) => {
    if (sample.pair === undefined || !Number.isSafeInteger(sample.pair) || sample.pair < 1) return [];
    const { pair, wallMs, cpuMs, peakProcessTreeBytes, scratchBytes, outputBytes } = sample;
    return [{ pair, wallMs, cpuMs, peakProcessTreeBytes, scratchBytes, outputBytes }];
  });
}

function compareEvidence(
  left: BenchmarkEvidence,
  right: BenchmarkEvidence,
  record: VerifiedBenchmarkRecord,
  inputDigest: unknown,
): { left: StudioSample[]; right: StudioSample[] } | null {
  try {
    if (comparisonStatus(left, right) !== 'comparable' || left.participant.language !== right.participant.language) return null;
    const matchesPlan = ({ identity, participant }: BenchmarkEvidence) => {
      const expected = record.plan.participants.find(({ id }) => id === participant.library);
      const digest = expected?.id === 'pdf-lib' && record.plan.packageClosure.length
        ? evidenceDigest(record.plan.packageClosure.map(({ filename, sha256 }) => ({ filename, sha256: sha256.slice('sha256:'.length) })))
        : expected?.sha256;
      return identity.workloadDigest === record.plan.workload.digest && identity.semanticsDigest === record.plan.workload.semanticsDigest
        && identity.inputDigest === inputDigest && identity.environment.toolboxDigest === record.plan.toolbox.imageId
        && expected?.version === participant.version && digest === participant.packageDigest;
    };
    if (!matchesPlan(left) || !matchesPlan(right)) return null;
    if (left.result.status !== 'measured' || right.result.status !== 'measured') return null;
    const a = samples(left);
    const b = samples(right);
    if (a.length !== left.result.observations.length || b.length !== right.result.observations.length
      || a.length !== b.length || a.length === 0) return null;
    const leftPairs = new Set(a.map(({ pair }) => pair));
    const rightPairs = new Set(b.map(({ pair }) => pair));
    const matched = leftPairs.size === a.length && rightPairs.size === b.length
      && [...leftPairs].every((pair) => rightPairs.has(pair));
    return matched ? { left: a, right: b } : null;
  } catch {
    // Older evidence can lack a pair identity. Preserve its provenance without a comparison.
    return null;
  }
}

function participant(input: BenchmarkEvidence | undefined, recorded: VerifiedBenchmarkRecord['plan']['participants'][number], observations: StudioSample[]): StudioParticipant {
  const values = object(input?.participant);
  return { library: recorded.id, version: recorded.version, source: recorded.source, runtime: text(values.runtime),
    engine: typeof values.engine === 'string' ? values.engine : null, observations };
}

function visualsFor(raw: unknown, record: VerifiedBenchmarkRecord): StudioVisual[] {
  if (!Array.isArray(raw)) return [];
  const paths = new Set(record.files.filter(({ path }) => path.endsWith('.png')).map(({ path }) => path));
  const pages = new Set<number>();
  const result: StudioVisual[] = [];
  for (const value of raw) {
    const { page, left, right, overlay } = object(value);
    if (typeof page !== 'number' || !Number.isSafeInteger(page) || page <= 0 || pages.has(page)
      || typeof left !== 'string' || typeof right !== 'string' || left === right
      || !paths.has(left) || !paths.has(right) || typeof overlay !== 'boolean') continue;
    pages.add(page);
    result.push({ page, left, right, overlay });
  }
  return result.sort((left, right) => left.page - right.page);
}

export function projectBenchmarkComparison(manifest: BenchmarkManifest, record: VerifiedBenchmarkRecord, value: unknown, current = studioCurrentKeys(manifest)): StudioComparison {
  const summary = object(value);
  const recordedLeft = record.plan.participants.find(({ id }) => id === 'yampdf');
  const recordedRight = record.plan.participants.find(({ id }) => id !== 'yampdf');
  if (!recordedLeft || !recordedRight || record.plan.participants.length !== 2) throw new Error('Studio requires one YamPdf and one comparator receipt.');
  const left = readPair(summary, recordedLeft.id);
  const right = readPair(summary, recordedRight.id);
  const paired = compareEvidence(left, right, record, object(summary.identity).inputDigest);
  const workload = BENCHMARK_WORKLOADS.find(({ id, version }) => id === record.workloadId && version === record.plan.workload.version);
  const baseline = object(left?.participant);
  const comparisonSetKey = record.plan.schemaVersion === 2 && record.plan.inputDigest && paired ? sha256(JSON.stringify({
    language: text(baseline.language),
    workload: record.plan.workload,
    inputDigest: record.plan.inputDigest,
    environment: record.plan.environment,
    profile: record.plan.profile,
    toolbox: record.plan.toolbox,
    runnerDigest: record.plan.runnerDigest,
    renderEngine: record.plan.renderEngine ?? null,
    baselineIdentity: recordedLeft,
    baselineRuntime: text(baseline.runtime),
    baselineEngine: typeof baseline.engine === 'string' ? baseline.engine : null,
    measuredEnvironment: object(object(left?.identity).environment),
  })) : null;
  return {
    key: record.key, comparisonSetKey, workloadId: record.workloadId, createdAt: record.createdAt,
    language: text(object(left?.participant).language),
    environment: record.plan.environment,
    platform: record.plan.toolbox.platform,
    cpu: text(object(object(summary.identity).environment).cpu),
    profileTitle: workload?.profile.id ?? record.profile,
    sourceCount: workload?.corpus.sourceCount ?? null,
    oracles: [...(workload?.semantics.oracles ?? [])],
    limitations: strings(summary.limitations),
    current: current.has(record.key),
    status: paired ? 'comparable' : 'incompatible',
    left: participant(left, recordedLeft, paired?.left ?? []),
    right: participant(right, recordedRight, paired?.right ?? []),
    manifestPath: PROJECTION_FILES.manifest,
    summaryPath: record.summary.path,
    visuals: paired ? visualsFor(summary.visuals, record) : [],
  };
}

// The manifest tracks each input digest independently. Studio keeps the newest
// revision of each comparison visible and links earlier inputs through history.
export function studioCurrentKeys(manifest: BenchmarkManifest) {
  const latest = new Map<string, VerifiedBenchmarkRecord>();
  for (const record of manifest.records) {
    const { plan } = record;
    if (currentPlanKey(manifest, plan) !== record.key) continue;
    const participants = plan.participants.map(({ id, language, source }) =>
      ({ id, language: language ?? 'javascript', source })).sort((a, b) => a.id.localeCompare(b.id));
    const series = JSON.stringify([record.workloadId, plan.workload.version, plan.workload.semanticsDigest,
      plan.environment, plan.profile, plan.toolbox.platform, participants]);
    const previous = latest.get(series);
    if (!previous || record.createdAt > previous.createdAt ||
      (record.createdAt === previous.createdAt && record.key > previous.key)) latest.set(series, record);
  }
  return new Set([...latest.values()].map(({ key }) => key));
}

export function orderStudioRecords(manifest: BenchmarkManifest, current = studioCurrentKeys(manifest)): VerifiedBenchmarkRecord[] {
	const priority = (record: VerifiedBenchmarkRecord) => {
		if (!current.has(record.key)) return 2;
		const packageLanguage = record.plan.participants.find(({ id }) => id === 'yampdf')?.language ?? 'javascript';
		return packageLanguage === 'javascript' ? 0 : 1;
	};
	return [...manifest.records].sort((left, right) => priority(left) - priority(right));
}

function languageForAttempt(attempt: NonNullable<StudioData['latestAttempt']>, manifest: BenchmarkManifest): StudioLanguage {
	if (attempt.schemaVersion === 1) return 'javascript';
	const record = manifest.records.find((candidate) => candidate.key === attempt.planKey || candidate.slotKey === attempt.slotKey);
	return (record?.plan.participants.find(({ id }) => id === 'yampdf')?.language ?? 'javascript') as StudioLanguage;
}

async function readLaneReceiptFile(path: string): Promise<Buffer> {
	const metadata = await lstat(path);
	if (!metadata.isFile() || metadata.isSymbolicLink() || metadata.size > MAX_LANE_RECEIPT_BYTES || await realpath(path) !== path) {
		throw new Error('Benchmark lane receipt is not a bounded regular file.');
	}
	return readFile(path);
}

async function readOptionalStudioAttempt(path: string): Promise<string | null> {
	const beforeOpen = await lstat(path).catch((error: NodeJS.ErrnoException) => {
		if (error.code === 'ENOENT') return null;
		throw error;
	});
	if (!beforeOpen) return null;
	if (!beforeOpen.isFile() || beforeOpen.isSymbolicLink()) throw new Error('Benchmark attempt marker is not a regular file.');
	let handle: FileHandle;
	try {
		handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
		throw error;
	}
	try {
		const metadata = await handle.stat();
		const currentPath = await lstat(path).catch((error: NodeJS.ErrnoException) => {
			if (error.code === 'ENOENT') return null;
			throw error;
		});
		if (!currentPath) return null;
		if (!metadata.isFile() || currentPath.isSymbolicLink() || !currentPath.isFile()
			|| metadata.dev !== beforeOpen.dev || metadata.ino !== beforeOpen.ino
			|| metadata.dev !== currentPath.dev || metadata.ino !== currentPath.ino) {
			throw new Error('Benchmark attempt marker is not a stable regular file.');
		}
		if (metadata.size > MAX_STUDIO_ATTEMPT_BYTES) throw new Error('Benchmark attempt marker exceeds 64 KiB.');

		const buffer = Buffer.alloc(MAX_STUDIO_ATTEMPT_BYTES + 1);
		let bytesRead = 0;
		while (bytesRead < buffer.length) {
			const result = await handle.read(buffer, bytesRead, buffer.length - bytesRead, bytesRead);
			if (result.bytesRead === 0) break;
			bytesRead += result.bytesRead;
		}
		if (bytesRead > MAX_STUDIO_ATTEMPT_BYTES) throw new Error('Benchmark attempt marker exceeds 64 KiB.');
		const afterRead = await handle.stat();
		if (bytesRead !== metadata.size || afterRead.size !== metadata.size
			|| afterRead.mtimeMs !== metadata.mtimeMs || afterRead.ctimeMs !== metadata.ctimeMs) {
			throw new Error('Benchmark attempt marker changed while being read.');
		}
		const finalPath = await lstat(path).catch((error: NodeJS.ErrnoException) => {
			if (error.code === 'ENOENT') return null;
			throw error;
		});
		if (!finalPath) return null;
		if (finalPath.isSymbolicLink() || !finalPath.isFile() || finalPath.dev !== metadata.dev || finalPath.ino !== metadata.ino) {
			throw new Error('Benchmark attempt marker changed while being read.');
		}
		return buffer.subarray(0, bytesRead).toString('utf8');
	} finally {
		await handle.close();
	}
}

function recordMetadataEqual(left: VerifiedBenchmarkRecord, right: VerifiedBenchmarkRecord): boolean {
	return JSON.stringify(left) === JSON.stringify(right);
}

function snapshotRecordsDoNotConflict(snapshot: BenchmarkManifest, aggregate: BenchmarkManifest): boolean {
	for (const record of snapshot.records) {
		const retained = aggregate.records.find(({ key }) => key === record.key);
		if (retained && !recordMetadataEqual(record, retained)) return false;
	}
	return true;
}

export async function readStudioLaneAttempts(root: string, aggregate: BenchmarkManifest): Promise<StudioLaneAttempt[]> {
	const indexPath = join(root, LANE_STATUS_FILE);
	const hasIndex = await lstat(indexPath).then(() => true, (error: NodeJS.ErrnoException) => {
		if (error.code !== 'ENOENT') throw error;
		return false;
	});
	if (!hasIndex) return [];
	const indexBytes = await readLaneReceiptFile(indexPath);
	let index: LaneReceiptIndex;
	try { index = JSON.parse(indexBytes.toString('utf8')) as LaneReceiptIndex; }
	catch { throw new Error('Benchmark lane status index is invalid JSON.'); }
	if (index.schemaVersion !== 1 || !Array.isArray(index.lanes) || index.lanes.length > 4) throw new Error('Benchmark lane status index has an unsupported schema.');
	const languages = new Set<StudioLanguage>();
	const statuses: StudioLaneAttempt[] = [];
	for (const entry of index.lanes) {
		if (!entry || !['javascript', 'python', 'php', 'java'].includes(entry.language) || languages.has(entry.language)) throw new Error('Benchmark lane status index has a duplicate or unsupported language.');
		languages.add(entry.language);
		if (entry.unavailable) {
			const unavailable = entry.unavailable;
			if (!unavailable || !['failed', 'awaiting-verification'].includes(unavailable.status)
				|| !Number.isFinite(Date.parse(unavailable.attemptedAt)) || typeof unavailable.reason !== 'string' || !unavailable.reason
				|| !(unavailable.candidateVersion === null || typeof unavailable.candidateVersion === 'string')
				|| !(unavailable.currentVersion === null || typeof unavailable.currentVersion === 'string')) throw new Error('Unavailable benchmark lane status is invalid.');
			if (!entry.receipt) { statuses.push({ language: entry.language, ...unavailable }); continue; }
		}
		const receipt = entry.receipt;
		if (!receipt || !/^sha256:[a-f0-9]{64}$/u.test(receipt.attemptSha256) || !(receipt.manifestSha256 === null || /^sha256:[a-f0-9]{64}$/u.test(receipt.manifestSha256))) throw new Error('Benchmark lane receipt digest is invalid.');
		const laneRoot = join(root, 'lane-attempts', entry.language);
		const attemptBytes = await readLaneReceiptFile(join(laneRoot, 'attempt.json'));
		if (sha256(attemptBytes) !== receipt.attemptSha256) throw new Error('Benchmark lane attempt file digest differs from its index.');
		let wrapper: unknown;
		try { wrapper = JSON.parse(attemptBytes.toString('utf8')) as unknown; }
		catch { throw new Error('Benchmark lane attempt wrapper is invalid JSON.'); }
		let snapshot: BenchmarkManifest | undefined;
		if (receipt.manifestSha256) {
			const manifestBytes = await readLaneReceiptFile(join(laneRoot, 'manifest.json'));
			if (sha256(manifestBytes) !== receipt.manifestSha256) throw new Error('Benchmark lane manifest file digest differs from its index.');
			try { snapshot = parseBenchmarkManifest(manifestBytes.toString('utf8')); }
			catch { throw new Error('Benchmark lane snapshot is invalid.'); }
			if (!snapshotRecordsDoNotConflict(snapshot, aggregate)) throw new Error('Benchmark lane snapshot conflicts with retained aggregate records.');
		}
		const attempt = verifyAttemptEnvelope(wrapper, snapshot);
		if (!snapshot && (attempt.status === 'measured' || attempt.status === 'unchanged')) throw new Error('Successful benchmark lane attempt is missing its verified manifest snapshot.');
		const laneRecord = snapshot?.records.find((record) => record.key === attempt.planKey || (attempt.slotKey !== undefined && record.slotKey === attempt.slotKey));
		const laneLanguage = laneRecord?.plan.participants.find(({ id }) => id === 'yampdf')?.language ?? (laneRecord ? 'javascript' : undefined);
		if (laneLanguage && laneLanguage !== entry.language) throw new Error('Benchmark lane attempt is assigned to a different SDK language.');
		if (attempt.status === 'measured' || attempt.status === 'unchanged') {
			if (!snapshot || !laneRecord || laneLanguage !== entry.language) throw new Error('Successful benchmark lane attempt does not identify its retained SDK record.');
			const currentKey = attempt.schemaVersion === 2 && attempt.slotKey ? snapshot.current[attempt.slotKey] : currentPlanKey(snapshot, laneRecord.plan);
			if (currentKey !== attempt.planKey) throw new Error('Successful benchmark lane attempt does not identify its retained language slot.');
		}
		statuses.push(entry.unavailable ? { language: entry.language, ...entry.unavailable } : { language: entry.language, status: attempt.status, attemptedAt: attempt.attemptedAt,
			candidateVersion: attempt.candidateVersion, currentVersion: attempt.currentVersion, reason: attempt.reason });
	}
	return statuses;
}

export async function readStudioSnapshot(root: string): Promise<StudioSnapshot> {
  const manifestPath = join(root, PROJECTION_FILES.manifest);
  const hasManifest = await lstat(manifestPath).then(() => true, (error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return false;
  });
  if (!hasManifest) return { root, evidence: null, data: { status: 'missing', generatedAt: null, latestAttempt: null, comparisons: [], laneAttempts: [] } };
  const manifest = await verifyBenchmarkArtifact(root);
  const attempt = await readOptionalStudioAttempt(join(root, PROJECTION_FILES.attempt));
  const checkedAttempt = attempt ? verifyAttemptEnvelope(JSON.parse(attempt), manifest) : null;
  const latestAttempt = checkedAttempt ? { ...checkedAttempt, reason: null } : null;
  const laneAttempts = await readStudioLaneAttempts(root, manifest);
  if (laneAttempts.length === 0 && checkedAttempt) laneAttempts.push({ language: languageForAttempt(checkedAttempt, manifest), status: checkedAttempt.status,
		attemptedAt: checkedAttempt.attemptedAt, candidateVersion: checkedAttempt.candidateVersion, currentVersion: checkedAttempt.currentVersion, reason: checkedAttempt.reason });
  const comparisons: StudioComparison[] = [];
  const current = studioCurrentKeys(manifest);
  for (const record of orderStudioRecords(manifest, current)) {
    const summary = await readBenchmarkFile(root, record.summary);
    comparisons.push(projectBenchmarkComparison(manifest, record, JSON.parse(summary.toString('utf8')), current));
  }
  return { root, evidence: manifest, data: { status: 'verified', generatedAt: manifest.generatedAt, latestAttempt, comparisons, laneAttempts } };
}
