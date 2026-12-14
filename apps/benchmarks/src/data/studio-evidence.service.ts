import { lstat, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { BenchmarkEvidence } from '../../../../libs/benchmark-contract/benchmark.model.ts';
import { comparisonStatus } from '../../../../libs/benchmark-contract/comparison.service.ts';
import { evidenceDigest } from '../../../../libs/benchmark-contract/corpus.service.ts';
import type { BenchmarkManifest, VerifiedBenchmarkRecord } from '../../../../libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts';
import { currentPlanKey, verifyAttemptEnvelope } from '../../../../libs/benchmark-contract/artifacts/refresh.service.ts';
import { readBenchmarkFile, verifyBenchmarkArtifact } from '../../../../libs/benchmark-contract/artifacts/verify.service.ts';
import { BENCHMARK_WORKLOADS } from '../../../../libs/benchmark-contract/workload.registry.ts';
import type { StudioComparison, StudioData, StudioParticipant, StudioSample, StudioVisual } from './studio.model.ts';

const PROJECTION_FILES = { manifest: 'manifest.json', attempt: 'attempt.json' } as const;

export interface StudioSnapshot {
  root: string;
  evidence: BenchmarkManifest | null;
  data: StudioData;
}

export function studioArtifactPath(repositoryRoot: string): string {
  return resolve(repositoryRoot, process.env.YAMPDF_BENCHMARK_ARTIFACT ?? '.cache/yampdf/benchmark-refresh-local');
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

export function projectBenchmarkComparison(manifest: BenchmarkManifest, record: VerifiedBenchmarkRecord, value: unknown): StudioComparison {
  const summary = object(value);
  const recordedLeft = record.plan.participants.find(({ id }) => id === 'yampdf');
  const recordedRight = record.plan.participants.find(({ id }) => id !== 'yampdf');
  if (!recordedLeft || !recordedRight || record.plan.participants.length !== 2) throw new Error('Studio requires one YamPdf and one comparator receipt.');
  const left = readPair(summary, recordedLeft.id);
  const right = readPair(summary, recordedRight.id);
  const paired = compareEvidence(left, right, record, object(summary.identity).inputDigest);
  const workload = BENCHMARK_WORKLOADS.find(({ id, version }) => id === record.workloadId && version === record.plan.workload.version);
  return {
    key: record.key, workloadId: record.workloadId, createdAt: record.createdAt,
    language: text(object(left?.participant).language),
    environment: record.plan.environment,
    platform: record.plan.toolbox.platform,
    cpu: text(object(object(summary.identity).environment).cpu),
    profileTitle: workload?.profile.id ?? record.profile,
    sourceCount: workload?.corpus.sourceCount ?? null,
    oracles: [...(workload?.semantics.oracles ?? [])],
    limitations: strings(summary.limitations),
    current: currentPlanKey(manifest, record.plan) === record.key,
    status: paired ? 'comparable' : 'incompatible',
    left: participant(left, recordedLeft, paired?.left ?? []),
    right: participant(right, recordedRight, paired?.right ?? []),
    manifestPath: PROJECTION_FILES.manifest,
    summaryPath: record.summary.path,
    visuals: paired ? visualsFor(summary.visuals, record) : [],
  };
}

export function orderStudioRecords(manifest: BenchmarkManifest): VerifiedBenchmarkRecord[] {
	const priority = (record: VerifiedBenchmarkRecord) => {
		if (currentPlanKey(manifest, record.plan) !== record.key) return 2;
		const packageLanguage = record.plan.participants.find(({ id }) => id === 'yampdf')?.language ?? 'javascript';
		return packageLanguage === 'javascript' ? 0 : 1;
	};
	return [...manifest.records].sort((left, right) => priority(left) - priority(right));
}

export async function readStudioSnapshot(root: string): Promise<StudioSnapshot> {
  const manifestPath = join(root, PROJECTION_FILES.manifest);
  const hasManifest = await lstat(manifestPath).then(() => true, (error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return false;
  });
  if (!hasManifest) return { root, evidence: null, data: { status: 'missing', generatedAt: null, latestAttempt: null, comparisons: [] } };
  const manifest = await verifyBenchmarkArtifact(root);
  const attempt = await readFile(join(root, PROJECTION_FILES.attempt), 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  const checkedAttempt = attempt ? verifyAttemptEnvelope(JSON.parse(attempt), manifest) : null;
  const latestAttempt = checkedAttempt ? { ...checkedAttempt, reason: null } : null;
  const comparisons: StudioComparison[] = [];
  for (const record of orderStudioRecords(manifest)) {
    const summary = await readBenchmarkFile(root, record.summary);
    comparisons.push(projectBenchmarkComparison(manifest, record, JSON.parse(summary.toString('utf8'))));
  }
  return { root, evidence: manifest, data: { status: 'verified', generatedAt: manifest.generatedAt, latestAttempt, comparisons } };
}
