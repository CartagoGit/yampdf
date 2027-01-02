import { expect, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BenchmarkEvidence } from '../../../libs/benchmark-contract/benchmark.model.ts';
import { workloadIdentity } from '../../../libs/benchmark-contract/corpus.service.ts';
import { selectFileMergeStressWorkload } from '../../../libs/benchmark-contract/pdf-corpus.service.ts';
import type { BenchmarkManifest, BenchmarkPlan, Sha256, VerifiedBenchmarkRecord } from '../../../libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts';
import { studioCurrentKeys, orderStudioRecords, projectBenchmarkComparison, readStudioLaneAttempts, readStudioNativeCapacity, readStudioSnapshot } from '../src/data/studio-evidence.service.ts';
import { benchmarkComparisonSlotKey, benchmarkPlanKey, manifestDigest, sha256 } from '../../../libs/benchmark-contract/artifacts/refresh.service.ts';

const digest: Sha256 = `sha256:${'a'.repeat(64)}`;
const other: Sha256 = `sha256:${'b'.repeat(64)}`;
const profile = { id: 'memory-cold', input: 'memory', boundary: 'cold-process', concurrency: 1 } as const;
const identity = {
  workloadDigest: digest, inputDigest: digest, semanticsDigest: digest, profile,
  environment: { platform: 'linux', architecture: 'x64', cpu: 'fixture', logicalCpus: 1, memoryBytes: 1024,
    toolboxDigest: digest, resourcePolicyDigest: digest },
};
const plan: BenchmarkPlan = {
  schemaVersion: 1, environment: 'local', profile: 'smoke',
  workload: { id: 'merge-10-ordered-memory', version: 1, digest, semanticsDigest: digest },
  participants: [
    { id: 'yampdf', version: '0.1.0', source: 'public-release', artifact: 'fixture-a', sha256: digest },
    { id: 'pdf-lib', version: '0.2.0', source: 'public-registry', artifact: 'fixture-b', sha256: other },
  ],
  packageClosure: [], toolbox: { imageId: digest, dockerfileSha256: digest, platform: 'linux-x64' }, runnerDigest: digest,
};
const summary = { path: 'runs/fixture/summary.json', sha256: digest, bytes: 42 };
const record: VerifiedBenchmarkRecord = {
  key: digest, profile: 'smoke', workloadId: plan.workload.id, createdAt: '2026-12-01T00:00:00.000Z',
  runId: 'fixture', plan, summary, files: [summary],
};
const manifest: BenchmarkManifest = { schemaVersion: 1, generatedAt: record.createdAt, current: { [record.workloadId]: digest }, records: [record] };

function fixture(participant: BenchmarkPlan['participants'][number], pair: number, inputs = identity, language = 'javascript'): BenchmarkEvidence {
  return {
    schemaVersion: 1, identity: inputs,
    participant: { language, library: participant.id, version: participant.version,
      packageDigest: participant.sha256, runtime: 'synthetic', engine: null, source: 'public-release' },
    result: { status: 'measured', failedAttempts: 0, observations: [{
      sample: { pair, wallMs: 1, peakProcessTreeBytes: null, cpuMs: null, scratchBytes: null,
        outputBytes: 12, outputDigest: digest }, oracleReceiptDigest: digest,
    }] },
  };
}

test('projects measured observations only for the same verified input, environment and pair', () => {
  const left = fixture(plan.participants[0]!, 1);
  const right = fixture(plan.participants[1]!, 1);
  const project = (comparator: BenchmarkEvidence) => projectBenchmarkComparison(manifest, record, {
    identity, participants: { yampdf: { evidence: left }, 'pdf-lib': { evidence: comparator } },
  });
  const comparable = project(right);
  expect(comparable.status).toBe('comparable');
  expect(comparable.left.observations).toHaveLength(1);
  expect(comparable.right.version).toBe('0.2.0');
  expect(comparable.visuals).toEqual([]);
  expect(project(fixture(plan.participants[1]!, 2))).toMatchObject({
    status: 'incompatible', left: { observations: [] }, right: { observations: [] },
  });
  expect(project(fixture(plan.participants[1]!, 1, { ...identity, inputDigest: other })).status).toBe('incompatible');
});

test('rejects repeated pair IDs even when both participants repeat the same ID', () => {
  const duplicate = (participant: BenchmarkPlan['participants'][number]): BenchmarkEvidence => {
    const evidence = fixture(participant, 1);
    if (evidence.result.status !== 'measured') throw new Error('Expected measured fixture.');
    const observation = evidence.result.observations[0]!;
    return { ...evidence, result: { ...evidence.result, observations: [observation, observation] } };
  };
  const comparison = projectBenchmarkComparison(manifest, record, {
    identity, participants: { yampdf: { evidence: duplicate(plan.participants[0]!) },
      'pdf-lib': { evidence: duplicate(plan.participants[1]!) } },
  });
  expect(comparison).toMatchObject({ status: 'incompatible', left: { observations: [] }, right: { observations: [] } });
});

test('keeps the existing JavaScript comparison as the default when current language slots coexist', () => {
  const javascriptPlan: BenchmarkPlan = { ...plan, schemaVersion: 2, inputDigest: digest,
    participants: plan.participants.map((participant) => ({ ...participant, language: 'javascript' as const })) };
  const pythonPlan: BenchmarkPlan = { ...javascriptPlan, participants: [
    { id: 'yampdf', language: 'python', version: '0.11.2', source: 'certified-candidate', artifact: 'wheel.whl', sha256: digest },
    { id: 'pypdf', language: 'python', version: '7.3.1', source: 'public-release', artifact: 'pypdf.whl', sha256: other },
  ] };
  const javascriptRecord = { ...record, key: benchmarkPlanKey(javascriptPlan), plan: javascriptPlan };
  const pythonRecord = { ...record, key: benchmarkPlanKey(pythonPlan), plan: pythonPlan };
  const combined: BenchmarkManifest = { schemaVersion: 2, generatedAt: record.createdAt,
    current: { [benchmarkComparisonSlotKey(javascriptPlan)]: javascriptRecord.key, [benchmarkComparisonSlotKey(pythonPlan)]: pythonRecord.key },
    records: [pythonRecord, javascriptRecord] };
  expect(orderStudioRecords(combined).map(({ key }) => key)).toEqual([javascriptRecord.key, pythonRecord.key]);
});

test('retains older inputs as history without pooling different comparators', () => {
  function revision(input: Sha256, createdAt: string, platform = 'linux-x64', otherLibrary = false) {
    const value: BenchmarkPlan = { ...plan, schemaVersion: 2, inputDigest: input,
      workload: { ...plan.workload, digest: input }, toolbox: { ...plan.toolbox, platform },
      participants: plan.participants.map((entry) => ({ ...entry, language: 'python',
        id: entry.id === 'yampdf' ? entry.id : otherLibrary ? 'weasyprint' : 'pypdf' })) };
    return { ...record, key: benchmarkPlanKey(value), plan: value, createdAt, slotKey: benchmarkComparisonSlotKey(value) };
  }
  const old = revision(digest, '2026-12-29T01:00:00Z');
  const latest = revision(other, '2026-12-29T02:00:00Z');
  const competitor = revision(other, latest.createdAt, 'linux-x64', true);
  const records = [latest, old, competitor];
  const snapshot: BenchmarkManifest = { ...manifest, schemaVersion: 2, records,
    current: Object.fromEntries(records.map((entry) => [entry.slotKey, entry.key])) };
  expect(studioCurrentKeys(snapshot)).toEqual(new Set([latest.key, competitor.key]));
  expect(orderStudioRecords(snapshot).at(-1)?.key).toBe(old.key);
  expect(studioCurrentKeys({ ...snapshot, records: [...records].reverse() })).toEqual(studioCurrentKeys(snapshot));
  expect(Object.keys(snapshot.current)).toHaveLength(3);
});

test('groups multi-package charts only when verified inputs, environment and YamPdf identity match', () => {
  const project = (comparator: 'pypdf' | 'weasyprint', input = digest, baselineVersion = '0.11.6') => {
    const planValue: BenchmarkPlan = {
      ...plan, schemaVersion: 2, inputDigest: input,
      participants: [
        { id: 'yampdf', language: 'python', version: baselineVersion, source: 'public-release', artifact: 'worker.whl', sha256: digest },
        { id: comparator, language: 'python', version: '7.3.1', source: 'public-release', artifact: `${comparator}.whl`, sha256: other },
      ],
    };
    const key = benchmarkPlanKey(planValue);
    const currentRecord: VerifiedBenchmarkRecord = {
      key, slotKey: benchmarkComparisonSlotKey(planValue), profile: planValue.profile,
      workloadId: planValue.workload.id, createdAt: record.createdAt, runId: comparator,
      plan: planValue, summary, files: [summary],
    };
    const currentManifest: BenchmarkManifest = {
      schemaVersion: 2, generatedAt: record.createdAt, current: { [currentRecord.slotKey!]: key }, records: [currentRecord],
    };
    const inputs = { ...identity, inputDigest: input };
    return projectBenchmarkComparison(currentManifest, currentRecord, {
      identity: { inputDigest: input },
      participants: {
        yampdf: { evidence: fixture(planValue.participants[0]!, 1, inputs, 'python') },
        [comparator]: { evidence: fixture(planValue.participants[1]!, 1, inputs, 'python') },
      },
    });
  };

  const pypdf = project('pypdf');
  const weasyprint = project('weasyprint');
  expect(pypdf.status).toBe('comparable');
  expect(weasyprint.status).toBe('comparable');
  expect(pypdf.comparisonSetKey).toBeTruthy();
  expect(pypdf.comparisonSetKey).toBe(weasyprint.comparisonSetKey);
  expect(project('weasyprint', other).comparisonSetKey).not.toBe(pypdf.comparisonSetKey);
  expect(project('weasyprint', digest, '0.11.7').comparisonSetKey).not.toBe(pypdf.comparisonSetKey);
});

test('distinguishes an absent artifact from a malformed artifact', async () => {
  const root = await mkdtemp(join(tmpdir(), 'yampdf-empty-benchmark-'));
  try {
    const { data } = await readStudioSnapshot(root);
    expect(data).toEqual({ status: 'missing', generatedAt: null, latestAttempt: null, comparisons: [], laneAttempts: [] });
    await Bun.write(join(root, 'manifest.json'), '{}');
    await expect(readStudioSnapshot(root)).rejects.toThrow('schema');
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test('keeps the previous exact lane receipt readable when a newer lane is awaiting verification', async () => {
  const root = await mkdtemp(join(tmpdir(), 'yampdf-benchmark-lane-'));
  try {
    const fixtures = join(import.meta.dir, '../../../tools/scripts/benchmark-artifacts/tests/fixtures');
    const manifestBytes = await readFile(join(fixtures, 'legacy-hosted-manifest.json'));
    const attemptBytes = await readFile(join(fixtures, 'legacy-hosted-attempt.json'));
    const laneRoot = join(root, 'lane-attempts', 'javascript');
    await mkdir(laneRoot, { recursive: true });
    await writeFile(join(laneRoot, 'manifest.json'), manifestBytes);
    await writeFile(join(laneRoot, 'attempt.json'), attemptBytes);
    await writeFile(join(root, 'lane-status.json'), JSON.stringify({ schemaVersion: 1, lanes: [{ language: 'javascript',
      receipt: { attemptSha256: sha256(attemptBytes), manifestSha256: sha256(manifestBytes) },
      unavailable: { status: 'awaiting-verification', attemptedAt: '2026-12-14T00:00:00.000Z', candidateVersion: '0.11.7',
        currentVersion: '0.11.6', reason: 'Exact candidate staging is not available.' } }] }));
    const parsedManifest = JSON.parse(manifestBytes.toString('utf8')) as BenchmarkManifest;
    expect(await readStudioLaneAttempts(root, parsedManifest)).toEqual([{ language: 'javascript', status: 'awaiting-verification',
      attemptedAt: '2026-12-14T00:00:00.000Z', candidateVersion: '0.11.7', currentVersion: '0.11.6', reason: 'Exact candidate staging is not available.' }]);
    await writeFile(join(root, 'lane-status.json'), JSON.stringify({ schemaVersion: 1, lanes: [{ language: 'javascript',
      receipt: { attemptSha256: sha256(Buffer.from('tampered')), manifestSha256: sha256(manifestBytes) },
      unavailable: { status: 'awaiting-verification', attemptedAt: '2026-12-14T00:00:00.000Z', candidateVersion: null,
        currentVersion: '0.11.6', reason: 'Awaiting candidate.' } }] }));
    await expect(readStudioLaneAttempts(root, parsedManifest)).rejects.toThrow('digest');
  } finally { await rm(root, { force: true, recursive: true }); }
});

test('bounds the optional top-level attempt marker before parsing', async () => {
  const root = await mkdtemp(join(tmpdir(), 'yampdf-bounded-studio-attempt-'));
  const emptyManifest: BenchmarkManifest = { schemaVersion: 2, generatedAt: '2026-12-14T00:00:00.000Z', current: {}, records: [] };
  const manifestPath = join(root, 'manifest.json');
  const attemptPath = join(root, 'attempt.json');
  try {
    await writeFile(manifestPath, JSON.stringify(emptyManifest));
    const absent = await readStudioSnapshot(root);
    expect(absent.data.status).toBe('verified');
    expect(absent.data.latestAttempt).toBeNull();

    const wrapper = {
      attempt: { schemaVersion: 2, attemptedAt: '2026-12-14T00:00:00.000Z', profile: 'smoke', workloadId: 'merge-10-ordered-memory',
        planKey: sha256('synthetic attempt'), slotKey: sha256('synthetic slot'), status: 'failed', reason: 'synthetic failure',
        candidateVersion: null, currentVersion: null },
      lastGoodManifestSha256: manifestDigest(emptyManifest),
    };
    await writeFile(attemptPath, JSON.stringify(wrapper));
    const valid = await readStudioSnapshot(root);
    expect(valid.data.latestAttempt).toMatchObject({ status: 'failed', reason: null });

    await writeFile(attemptPath, Buffer.alloc(64 * 1024 + 1, 0x20));
    await expect(readStudioSnapshot(root)).rejects.toThrow('exceeds 64 KiB');

    await rm(attemptPath, { force: true });
    const targetPath = join(root, 'attempt-target.json');
    await writeFile(targetPath, JSON.stringify(wrapper));
    await symlink(targetPath, attemptPath);
    await expect(readStudioSnapshot(root)).rejects.toThrow('regular file');

    await rm(attemptPath, { force: true });
    await mkdir(attemptPath);
    await expect(readStudioSnapshot(root)).rejects.toThrow('regular file');
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test('admits only intact native receipts and identifies the exact current release', async () => {
  const root = await mkdtemp(join(tmpdir(), 'yampdf-native-studio-'));
  const variables = ['YAMPDF_NATIVE_CAPACITY_ARTIFACT', 'YAMPDF_NATIVE_CAPACITY_VERIFICATION', 'YAMPDF_NATIVE_CAPACITY_HOSTED_RUN'] as const;
  const previous = variables.map(key => process.env[key]);
  try {
    process.env.YAMPDF_NATIVE_CAPACITY_ARTIFACT = 'native';
    process.env.YAMPDF_NATIVE_CAPACITY_VERIFICATION = 'pin.json';
    delete process.env.YAMPDF_NATIVE_CAPACITY_HOSTED_RUN;
    expect(await readStudioNativeCapacity(root)).toBeNull();

    const project = { tag: 'v0.53.1', revision: '4'.repeat(40) };
    const worker = { projectTag: 'v0.52.0', revision: '1'.repeat(40), coreVersion: '0.17.4', sha256: digest, manifestDigest: '2'.repeat(64) };
    const artifact = join(root, 'native');
    const ledger = join(root, 'releases', 'state.json');
    await mkdir(artifact);
    await mkdir(join(root, 'releases'));
    await writeFile(join(root, 'pin.json'), JSON.stringify({ project, worker }));
    await writeFile(ledger, JSON.stringify({ lastRelease: project }));
    const records = [];
    for (const id of ['merge-150000-distinct-file', 'merge-150000-repeated-file']) {
      const workload = selectFileMergeStressWorkload(id);
      const sourceCount = workload.corpus.sourceCount;
      const platform = 'linux-x64-glibc';
      const path = `${id}.json`;
      const receipt = JSON.stringify({
        schemaVersion: 1, kind: 'native-file-stress', status: 'validated', workerSource: 'certified-project-release',
        platform, requestedRelease: worker.projectTag, runId: '00000000-0000-0000-0000-000000000001',
        createdAt: '2026-12-28T00:00:00.000Z', toolboxImage: other, workload,
        worker: { ...worker, target: platform, filename: `yampdf-worker-${platform}` },
        corpus: { ...workloadIdentity(workload), sourceCount, corpusSha256: '3'.repeat(64),
          physicalFileCount: workload.corpus.uniqueSources ? sourceCount : 1 },
        oracle: { pagesVerified: sourceCount, qpdfMode: '--show-npages', qpdfOutput: `${sourceCount}\n`,
          textMode: 'pypdf-content-stream', verificationMs: 200, verificationPeakCgroupBytes: 4096 },
        artifactRetention: { status: 'complete', teardownVerified: true },
        resourcePolicy: { workerMemory: 1 << 20, oracleMemory: 1 << 20, workerDeadlineMs: 1000, oracleTimeoutMs: 1000, cpuCount: 1 },
        output: { sha256: '5'.repeat(64), bytes: 1000 }, setupMs: 100,
        workerTiming: { workerMs: 50, workerPeakRssKiB: 1 },
      });
      await writeFile(join(artifact, path), receipt);
      records.push({ evidence: { workload: id }, receipt: { path, sha256: sha256(receipt), bytes: Buffer.byteLength(receipt) } });
    }
    await writeFile(join(artifact, 'manifest.json'), JSON.stringify({
      schemaVersion: 1, kind: 'verified-native-capacity', project, worker,
      producer: { kind: 'local', revision: '6'.repeat(40) }, records,
    }));

    const current = await readStudioNativeCapacity(root);
    expect(current).toMatchObject({ root: artifact, data: { current: true, project, worker, producer: { kind: 'local' } } });
    expect(current?.data.records.map(({ evidence }) => [evidence.physicalInputs, evidence.pagesVerified])).toEqual([[150000, 150000], [1, 150000]]);
    await writeFile(ledger, JSON.stringify({ lastRelease: { ...project, revision: '7'.repeat(40) } }));
    expect(await readStudioNativeCapacity(root)).toMatchObject({ data: { current: false, project } });
    expect(await readStudioNativeCapacity(root, project)).toMatchObject({ data: { current: true, project } });
    expect(await readStudioNativeCapacity(root, { ...project, tag: 'v0.53.0' }))
      .toMatchObject({ data: { current: false, project } });

    const receiptPath = join(artifact, records[0]!.receipt.path);
    const raw = await readFile(receiptPath, 'utf8');
    await writeFile(receiptPath, raw.replace('"setupMs":100', '"setupMs":900'));
    expect(await readStudioNativeCapacity(root)).toBeNull();
    await rm(receiptPath);
    expect(await readStudioNativeCapacity(root)).toBeNull();
  } finally {
    variables.forEach((key, index) => {
      const value = previous[index];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
    await rm(root, { force: true, recursive: true });
  }
});

const artifact = process.env.YAMPDF_BENCHMARK_ARTIFACT;
test.skipIf(!artifact)('admits a real benchmark artifact without changing the paired measurements', async () => {
  const snapshot = await readStudioSnapshot(artifact!);
  expect(snapshot.data.status).toBe('verified');
  expect(snapshot.evidence?.records.length).toBe(snapshot.data.comparisons.length);
  const current = snapshot.data.comparisons.find(({ current }) => current);
  expect(current?.status).toBe('comparable');
  expect(current?.left.library).toBe('yampdf');
  expect(current?.left.observations.length).toBe(current?.right.observations.length);
  expect(current?.left.observations.length).toBeGreaterThan(0);
  expect(current?.visuals.every(({ left, right }) => left !== right)).toBe(true);
});
