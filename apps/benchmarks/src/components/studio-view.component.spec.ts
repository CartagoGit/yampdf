import { expect, test } from 'bun:test';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import { StudioView } from './studio-view.component.tsx';
import type { StudioComparison, StudioData, StudioNativeCapacity } from '../data/studio.model.ts';

function comparison(status: StudioComparison['status'] = 'comparable', visuals: StudioComparison['visuals'] = []): StudioComparison {
  return {
    key: 'sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    workloadId: 'render-invoice', createdAt: '2026-12-14T12:00:00.000Z', language: 'javascript',
    environment: 'local', platform: 'linux-x64', cpu: 'Synthetic test CPU', profileTitle: 'smoke',
    sourceCount: 1, oracles: ['page-geometry', 'text', 'raster'], limitations: status === 'incompatible' ? ['Raster differs beyond the declared threshold.'] : [],
    current: true, status,
    left: { library: 'YamPdf', version: '0.11.5', source: 'public-release', runtime: 'Node 22', engine: 'Chrome 158', observations: [
      { pair: 1, wallMs: 120, cpuMs: 95, peakProcessTreeBytes: 2_097_152, scratchBytes: 1024, outputBytes: 8192 },
    ] },
    right: { library: 'pdf-lib', version: '1.17.1', source: 'public-registry', runtime: 'Node 22', engine: null, observations: [
      { pair: 1, wallMs: 90, cpuMs: 80, peakProcessTreeBytes: 1_048_576, scratchBytes: 0, outputBytes: 4096 },
    ] },
    summaryPath: 'runs/run-1/summary.json', manifestPath: 'manifest.json', visuals,
  };
}

function data(record?: StudioComparison): StudioData {
  return { status: record ? 'verified' : 'missing', generatedAt: record?.createdAt ?? null, latestAttempt: null, comparisons: record ? [record] : [] };
}

test('server view shows language-first paired evidence and translated headings', () => {
  const english = render(h(StudioView, { locale: 'en', assetBase: '/assets/benchmarks/evidence/', data: data(comparison()) }));
  const spanish = render(h(StudioView, { locale: 'es', assetBase: '/assets/benchmarks/evidence/', data: data(comparison()) }));
  expect(english).toContain('SDK language');
  expect(english).toContain('javascript');
  expect(english).toContain('Paired sample measurements');
  expect(english).toContain('120 ms');
  expect(english).toContain('90 ms');
  expect(english).toContain('class="app-panel bench-studio__metrics"');
  expect(english).toContain('class="app-panel bench-studio__metric-card"');
  expect(english).toContain('class="app-action bench-studio__button"');
  expect(spanish).toContain('Lenguaje del SDK');
  expect(spanish).toContain('Mediciones por pareja');
});

test('keeps JavaScript as the initial comparison when Python is the only current record', () => {
  const javascript = { ...comparison(), current: false };
  const python = { ...comparison(), key: `${comparison().key.slice(0, -1)}0`, language: 'python', current: true };
  const html = render(h(StudioView, { locale: 'en', assetBase: '/evidence/', data: {
    status: 'verified', generatedAt: javascript.createdAt, latestAttempt: null, comparisons: [python, javascript],
  } }));
  expect(html).toContain('<option selected value="javascript">JavaScript</option>');
});

test('shows JavaScript lane status first when its prior comparison is not retained', () => {
  const python = { ...comparison(), language: 'python', current: true };
  const html = render(h(StudioView, { locale: 'en', assetBase: '/evidence/', data: {
    status: 'verified', generatedAt: python.createdAt, latestAttempt: null, comparisons: [python],
    laneAttempts: [{ language: 'javascript', status: 'awaiting-verification', attemptedAt: python.createdAt,
      candidateVersion: '0.11.7', currentVersion: null, reason: 'Exact candidate inputs are unavailable.' }],
  } }));
  expect(html).toContain('<option selected value="javascript">JavaScript</option>');
  expect(html).toContain('JavaScript · Awaiting verification');
  expect(html).toContain('Candidate version: 0.11.7');
  expect(html).toContain('Exact candidate inputs are unavailable.');
});

test('incompatible and missing states explain limits without substituting measurements', () => {
  const incompatible = render(h(StudioView, { locale: 'en', assetBase: '/evidence/', data: data(comparison('incompatible')) }));
  expect(incompatible).toContain('Not directly comparable');
  expect(incompatible).toContain('Raster differs beyond the declared threshold.');
  const empty = render(h(StudioView, { locale: 'en', assetBase: '/evidence/', data: data() }));
  expect(empty).toContain('No verified comparisons are available yet.');
  expect(empty).not.toContain('120 ms');
  expect(empty).not.toContain('winner');
});

test('visual evidence stays lazy and uses the verified artifact-relative paths', () => {
  const record = comparison('comparable', [{ page: 1, left: 'runs/run-1/page-1-left.png', right: 'runs/run-1/page-1-right.png', overlay: true }]);
  const html = render(h(StudioView, { locale: 'en', assetBase: '/assets/benchmarks/evidence/', data: data(record) }));
  expect(html).toContain('loading="lazy"');
  expect(html).toContain('/assets/benchmarks/evidence/runs/run-1/page-1-left.png');
  expect(html).toContain('Show reversible overlay');
});

test('native capacity remains visible without paired comparisons and keeps its local historical label', () => {
  const revision = 'a'.repeat(40);
  const worker = { projectTag: 'v0.52.0', revision, coreVersion: '0.17.4', sha256: `sha256:${'b'.repeat(64)}`, manifestDigest: 'c'.repeat(64) };
  const workload = 'merge-150000-repeated-file';
  const capacity: StudioNativeCapacity = {
    producer: { kind: 'local', revision }, project: { tag: 'v0.53.1', revision }, worker, current: false,
    records: [{
      receipt: { path: `${workload}.json`, bytes: 42, sha256: `sha256:${'a'.repeat(64)}` },
      evidence: {
        worker, workload, platform: 'linux-x64-glibc', runId: '00000000-0000-0000-0000-000000000001',
        createdAt: '2026-12-28T12:00:00.000Z', toolboxImage: `sha256:${'d'.repeat(64)}`,
        corpusSha256: 'e'.repeat(64), outputSha256: 'f'.repeat(64), outputBytes: 123,
        logicalInputs: 150_000, physicalInputs: 1, pagesVerified: 150_000,
        setupMilliseconds: 10_000, workerMilliseconds: 12_500, oracleMilliseconds: 100_000,
        workerPeakRssKiB: 54_272, oraclePeakCgroupBytes: 419_430_400,
        resourcePolicy: { workerMemory: 2 ** 30, oracleMemory: 2 ** 31, workerDeadline: 600_000, oracleDeadline: 600_000, cpuCount: 1 },
        oracles: ['page-geometry', 'page-order', 'text', 'links', 'forms'],
      },
    }],
  };
  const english = render(h(StudioView, { locale: 'en', assetBase: '/evidence/', data: { ...data(), nativeCapacity: capacity } }));
  const spanish = render(h(StudioView, { locale: 'es', assetBase: '/evidence/', data: { ...data(), nativeCapacity: capacity } }));
  expect(english).toContain('Historical release');
  expect(english).toContain('Verified local run');
  expect(english).not.toContain('Verified GitHub Actions run');
  expect(english).toContain('12.5 s');
  expect(english).toContain(`/evidence/native/${workload}.json`);
  expect(english).toContain('No verified comparisons are available yet.');
  expect(spanish).toContain('Fusiones nativas de gran volumen');
  expect(spanish).toContain('Archivo PDF repetido');
  expect(spanish).toContain('12,5 s');
});
