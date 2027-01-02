import { optimizationReport } from '../data/measurement.service.ts';
import { expect, test } from 'bun:test';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import { initialSelection, StudioView } from './studio-view.component.tsx';
import { CoverageOverview } from './coverage.component.tsx';
import type { StudioComparison, StudioData, StudioNativeCapacity } from '../data/studio.model.ts';

function comparison(status: StudioComparison['status'] = 'comparable', visuals: StudioComparison['visuals'] = [], overrides: Partial<StudioComparison> = {}): StudioComparison {
  return {
    key: 'sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    comparisonSetKey: 'same-verified-input-and-baseline',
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
    ...overrides,
  };
}

function data(record?: StudioComparison | StudioComparison[]): StudioData {
  const comparisons = record ? Array.isArray(record) ? record : [record] : [];
  return { status: comparisons.length ? 'verified' : 'missing', generatedAt: comparisons[0]?.createdAt ?? null, latestAttempt: null, comparisons };
}

test('server view shows language-first paired evidence and translated headings', () => {
  const english = render(h(StudioView, { locale: 'en', assetBase: '/assets/benchmarks/evidence/', data: data(comparison()) }));
  const spanish = render(h(StudioView, { locale: 'es', assetBase: '/assets/benchmarks/evidence/', data: data(comparison()) }));
  const french = render(h(StudioView, { locale: 'fr', assetBase: '/assets/benchmarks/evidence/', data: data(comparison()) }));
  const portuguese = render(h(StudioView, { locale: 'pt', assetBase: '/assets/benchmarks/evidence/', data: data(comparison()) }));
  expect(english).toContain('SDK language');
  expect(english).toContain('javascript');
  expect(english).toContain('src="/assets/languages/javascript.svg"');
  const nested = render(h(StudioView, { locale: 'es', assetBase: '/yampdf/assets/benchmarks/evidence/', data: data(comparison()) }));
  expect(nested).toContain('src="/yampdf/assets/languages/javascript.svg"');
  expect(english).toContain('Paired sample measurements');
  expect(english).toContain('Invoice rendering');
  expect(english).toContain('120 ms');
  expect(english).toContain('90 ms');
  expect(english).toContain('8 KiB');
  expect(english).toContain('4 KiB');
  expect(english).not.toContain('>0 MiB<');
  expect(english).toContain('bench-studio__scale');
  expect(english).toContain('class="app-panel bench-studio__metrics"');
  expect(english).toContain('class="app-panel bench-studio__metric-card"');
  expect(english).toContain('class="app-action bench-studio__button"');
  expect(spanish).toContain('Lenguaje del SDK');
  expect(spanish).toContain('Mediciones por pareja');
  expect(french).toContain('Rendu de facture');
  expect(portuguese).toContain('Renderização de fatura');
});

test('keeps JavaScript as the initial comparison when Python is the only current record', () => {
  const javascript = { ...comparison(), current: false };
  const python = { ...comparison(), key: `${comparison().key.slice(0, -1)}0`, language: 'python', current: true };
  const html = render(h(StudioView, { locale: 'en', assetBase: '/evidence/', data: {
    status: 'verified', generatedAt: javascript.createdAt, latestAttempt: null, comparisons: [python, javascript],
  } }));
  expect(html).toContain('<option selected value="javascript">JavaScript</option>');
});

test('keeps a requested Java lane selected when its only attempt failed and JavaScript has a comparison', () => {
  const studio = data(comparison());
  studio.laneAttempts = [{ language: 'java', status: 'failed', attemptedAt: '2026-12-30T12:00:00.000Z',
    candidateVersion: null, currentVersion: null, reason: 'Temporary local failure.' }];
  expect(initialSelection(studio, { language: 'java' })).toEqual({
    language: 'java', alternatives: [], workload: '', comparison: '',
  });
});

test('shows selected packages from the same verified cohort and flags slower YamPdf medians', () => {
  const baseline = comparison();
  const fasterAlternative = comparison('comparable', [], {
    key: `${baseline.key.slice(0, -1)}1`,
    right: { ...baseline.right, library: 'weasyprint', version: '67.0', observations: [{ ...baseline.right.observations[0]!, wallMs: 60 }] },
  });
  const differentInput = comparison('comparable', [], {
    key: `${baseline.key.slice(0, -1)}2`, comparisonSetKey: 'different-input',
    right: { ...baseline.right, library: 'fpdi', version: '2.6.1' },
  });
  const differentLanguage = comparison('comparable', [], {
    key: `${baseline.key.slice(0, -1)}3`, comparisonSetKey: 'php-cohort', language: 'php',
    right: { ...baseline.right, library: 'fpdi', version: '2.6.1' },
  });
  const html = render(h(StudioView, { locale: 'en', assetBase: '/evidence/', data: data([baseline, fasterAlternative, differentInput, differentLanguage]) }));
  const selector = html.match(/data-testid="bench-studio-package-selector"[\s\S]*?<\/fieldset>/)?.[0] ?? '';
  expect(selector).toContain('pdf-lib 1.17.1');
  expect(selector).toContain('weasyprint 67.0');
  expect(selector).not.toContain('different-input');
  expect(selector).not.toContain('fpdi 2.6.1');
  expect(html).toContain('data-comparator-id="pdf-lib"');
  expect(html).toContain('data-comparator-id="weasyprint"');
  expect(html).not.toContain('data-comparator-id="fpdi"');
  expect(html).toContain('1.33× slower than pdf-lib 1.17.1');
  expect(html).toContain('Higher YamPdf medians to investigate: Wall time +30 ms, CPU time +15 ms, Peak process memory +1 MiB, Scratch space +1 KiB, PDF size +4 KiB.');
  expect(html).toContain('type="checkbox"');
  expect(html).toContain('aria-describedby="bench-package-hint"');
});

test('keeps every available SDK language in its own package comparison set', () => {
  for (const language of ['javascript', 'python', 'php', 'java']) {
    const first = comparison('comparable', [], { language, comparisonSetKey: `${language}-cohort` });
    const second = comparison('comparable', [], {
      language, comparisonSetKey: `${language}-cohort`, key: `${first.key.slice(0, -1)}8`,
      right: { ...first.right, library: language === 'python' ? 'weasyprint' : 'pdf-lib-alt', version: '2.0.0' },
    });
    const html = render(h(StudioView, { locale: 'es', assetBase: '/evidence/', data: data([first, second]) }));
    expect(html).toContain('Paquetes medidos');
    expect(html).toContain('bench-studio-multi-comparator-chart');
    expect(html).toContain(`${first.right.library} ${first.right.version}`);
    expect(html).toContain(`${second.right.library} ${second.right.version}`);
  }
});

test('multi-comparison chart keeps small measured values visible on its documented shared log scale', () => {
  const ordinary = comparison();
  const outlier = comparison('comparable', [], {
    key: `${ordinary.key.slice(0, -1)}9`,
    right: { ...ordinary.right, library: 'weasyprint', version: '67.0', observations: [
      { ...ordinary.right.observations[0]!, wallMs: 1_000_000 },
    ] },
  });
  const html = render(h(StudioView, { locale: 'en', assetBase: '/', data: data([ordinary, outlier]) }));
  const chart = html.match(/<figure class="bench-studio__speed-chart"[\s\S]*?<\/figure>/)?.[0] ?? '';
  const widths = [...chart.matchAll(/width:\s*([\d.]+)%/g)].map(([, width]) => Number(width));
  expect(chart).toContain('data-scale="logarithmic"');
  expect(chart).toContain('shared logarithmic scale');
  expect(chart).toContain('120 ms');
  expect(chart).toContain('1,000,000 ms');
  expect(chart).toContain('1 matched pairs');
  expect(widths.length).toBe(4);
  expect(widths[0]).toBeGreaterThan(30);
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

test('coverage overview keeps current runs separate from dated history and shows paired medians with units', () => {
  const current = {
    ...comparison(),
    workloadId: 'merge-10-ordered-memory',
    language: 'javascript',
    left: { ...comparison().left, library: 'yampdf', version: '0.19.0', observations: [
      { pair: 1, wallMs: 120, cpuMs: 95, peakProcessTreeBytes: 2_097_152, scratchBytes: null, outputBytes: 10 },
      { pair: 2, wallMs: 200, cpuMs: 85, peakProcessTreeBytes: 4_194_304, scratchBytes: null, outputBytes: 10 },
      { pair: 3, wallMs: 140, cpuMs: 90, peakProcessTreeBytes: 3_145_728, scratchBytes: null, outputBytes: 10 },
    ] },
    right: { ...comparison().right, library: 'pdf-lib', version: '1.17.1', observations: [
      { pair: 1, wallMs: 90, cpuMs: 70, peakProcessTreeBytes: 1_048_576, scratchBytes: null, outputBytes: 8 },
      { pair: 2, wallMs: 100, cpuMs: 80, peakProcessTreeBytes: 2_097_152, scratchBytes: null, outputBytes: 8 },
      { pair: 3, wallMs: 80, cpuMs: 75, peakProcessTreeBytes: 1_572_864, scratchBytes: null, outputBytes: 8 },
    ] },
  } satisfies StudioComparison;
  const historical = { ...current, key: `${current.key.slice(0, -1)}0`, current: false, createdAt: '2026-12-01T10:00:00.000Z' };
  const html = render(h(CoverageOverview, { comparisons: [historical, current], locale: 'en', selectedKey: current.key, onSelect: () => {}, workloadName: (id) => id, languageName: (id) => id }));
  expect(html).toContain('Current comparisons');
  expect(html).toContain('Dated history');
  expect(html).toContain('yampdf <b>0.19.0</b>');
  expect(html).toContain('pdf-lib <b>1.17.1</b>');
  expect(html).toContain('140 ms');
  expect(html).toContain('90 ms');
  expect(html).toContain('3 MiB');
  expect(html).toContain('1.5 MiB');
  expect(html).toContain('n = 3');
  expect(html).toContain('Dec 1, 2026');
  expect(html).toContain('aria-pressed="true">Selected</button>');
  expect(html).toContain('class="bench-coverage__row bench-coverage__row--selected"');
});

test('coverage overview localizes section labels and omits itself for empty evidence', () => {
  const html = render(h(CoverageOverview, { comparisons: [comparison()], locale: 'pt', selectedKey: '', onSelect: () => {}, workloadName: (id) => id, languageName: (id) => id }));
  expect(html).toContain('Visão geral dos benchmarks');
  expect(html).toContain('Comparações atuais');
  expect(html).toContain('Mediana do tempo de CPU');
  expect(render(h(CoverageOverview, { comparisons: [], locale: 'fr', selectedKey: '', onSelect: () => {}, workloadName: (id) => id, languageName: (id) => id }))).toBe('');
});

test('uses only shared pairs for each measured gap, including optional CPU data', () => {
  const item = comparison();
  const a = item.left.observations[0]!;
  const b = item.right.observations[0]!;
  item.left.observations = [a, { ...a, pair: 2, cpuMs: 900 }, { ...a, pair: 3, wallMs: 900 }];
  item.right.observations = [b, { ...b, pair: 2, cpuMs: null }, { ...b, pair: 4, wallMs: 1 }];
  for (const locale of ['en', 'es', 'fr', 'pt'] as const) {
    const html = render(h(StudioView, { locale, assetBase: '/evidence/', data: data(item) }));
    const gap = html.match(/data-testid="bench-studio-optimization-candidate">([^<]+)/)?.[1];
    expect(gap).toContain('+30 ms');
    expect(gap).toContain('+15 ms');
    expect(gap).toContain('+1 MiB');
    expect(gap).toContain('+4 KiB');
  }
  item.right.observations = [{ ...b, pair: 5 }];
  expect(render(h(StudioView, { locale: 'en', assetBase: '/evidence/', data: data(item) }))).not.toContain('bench-studio-optimization-candidate');
});

test('sample table distinguishes unavailable metrics from zero and partial observations', () => {
  const table = (item: StudioComparison) => render(h(StudioView, {
    locale: 'en', assetBase: '/', data: data(item),
  })).split('bench-studio__table-scroll')[1]!.split('</table>')[0]!;
  const item = comparison();
  const omitted = { ...item.left, observations: item.left.observations.map((sample) => ({ ...sample, scratchBytes: null })) };
  const partial = table({ ...item, left: omitted });
  expect(partial).toContain('scope="col">Scratch space');
  expect(partial).not.toContain('Not reported · Scratch space');
  const absent = table({ ...item, left: omitted, right: { ...item.right, observations: omitted.observations } });
  expect(absent).not.toContain('scope="col">Scratch space');
  expect(absent).toContain('Not reported · Scratch space');
});

test('overview and detail medians use the chart pairs per metric while preserving raw observations', () => {
  const item = comparison();
  const a = item.left.observations[0]!;
  const b = item.right.observations[0]!;
  item.left.observations.push({ ...a, pair: 2, cpuMs: 905, wallMs: 180 });
  item.right.observations.unshift({ ...b, pair: 2, cpuMs: null, wallMs: 110 });
  const view = () => render(h(StudioView, { locale: 'en', assetBase: '/', data: data(item) }));
  const detail = () => view().split('bench-studio__metric-grid')[1]!.split('</section>')[0]!;
  const overview = render(h(CoverageOverview, { comparisons: [item], locale: 'en', selectedKey: item.key,
    onSelect: () => {}, workloadName: id => id, languageName: id => id }));
  for (const section of [overview, detail()]) {
    expect(section).toContain('95 ms');
    expect(section).not.toContain('500 ms');
    expect(section).toContain('150 ms');
    expect(section).toContain('n = 1');
  }
  expect(detail()).toContain('0 B');
  expect(view().split('bench-studio__table-scroll')[1]).toContain('905 ms');
  item.right.observations = [{ ...b, pair: 3 }];
  expect(detail()).toContain('n = 0');
  expect(detail()).not.toContain('bench-studio__scale');
});

test('optimization report retains measured gaps only for current comparable pairs', () => {
  const item = comparison();
  const first = item.left.observations[0]!;
  item.left.observations.push({ ...first, pair: 2, cpuMs: null, wallMs: 20 });
  item.right.observations.push({ ...first, pair: 2, cpuMs: 500, wallMs: 100 });
  item.left.observations.push({ ...first, pair: 3, wallMs: 5000 });
  const result = optimizationReport(data([item, comparison('incompatible'), { ...item, current: false }]));
  expect(result).toMatchObject({ comparable: 1, excluded: 2 });
  expect(result.opportunities).toHaveLength(1);
  const [entry] = result.opportunities;
  expect(entry).toMatchObject({ key: item.key, right: { library: 'pdf-lib', version: '1.17.1' } });
  expect(entry!.metrics.map(metric => metric.key)).toEqual(['cpuMs', 'peakProcessTreeBytes', 'scratchBytes', 'outputBytes']);
  expect(entry!.metrics[0]).toMatchObject({ left: 95, right: 80, gap: 15, count: 1 });
  expect(entry!.metrics[2]).toMatchObject({ left: 1024, right: 512, gap: 512, count: 2 });
  expect(optimizationReport(data(comparison())).opportunities[0]!.metrics[3]).toMatchObject({ right: 0, gap: 1024 });
  expect(optimizationReport(data({ ...item, left: item.right })).opportunities).toHaveLength(0);
  expect(() => optimizationReport(data())).toThrow('Verified benchmark evidence');
});

test('chart offers only matched metrics and preserves measured zeros without a time ratio', () => {
  const item = comparison();
  for (const participant of [item.left, item.right]) {
    const sample = participant.observations[0]!;
    sample.cpuMs = null;
    sample.wallMs = 0;
    sample.scratchBytes = 0;
  }
  item.left.observations[0]!.cpuMs = 3;
  for (const locale of ['en', 'es', 'fr', 'pt'] as const) {
    const html = render(h(StudioView, { locale, assetBase: '/evidence/', data: data(item) }));
    const chart = html.match(/data-testid="bench-studio-multi-comparator-chart"[\s\S]*?<\/figure>/)?.[0] ?? '';
    expect(chart).toContain('bench-chart-metric');
    expect(chart).not.toContain('value="cpuMs"');
    expect(chart).toContain('value="scratchBytes"');
    expect(chart).toContain('value="outputBytes"');
    expect(chart).toContain('0 ms');
    expect(chart).not.toMatch(/NaN|Infinity|speed-ratio/);
  }
});

test('coverage groups two aligned library rows per workload in numeric order', () => {
  const comparisons = [10, 100, 2].map(n => comparison('comparable', [], { key: String(n), workloadId: 'merge-' + n }));
  const html = render(h(CoverageOverview, { comparisons, locale: 'en', selectedKey: '', onSelect: () => {},
    workloadName: id => id, languageName: id => id }));
  const table = html.split('<table')[1]!.split('</table>')[0]!;
  expect(table.match(/merge-\d+(?=<)/g)).toEqual(['merge-2', 'merge-10', 'merge-100']);
  expect(table.match(/scope="rowgroup"/g)).toHaveLength(3);
  expect(table.match(/scope="row"/g)).toHaveLength(6);
  expect(table.match(/<tbody/g)).toHaveLength(3);
  expect(table).toMatch(/YamPdf[^]*120 ms[^]*<\/tr><tr>[^]*pdf-lib[^]*90 ms/);
});

test('a gallery comparison links to the same template in localized Preview', () => {
  const view = render(h(StudioView, {
    locale: 'es', assetBase: '/yampdf/assets/benchmarks/evidence/',
    data: data(comparison('comparable', [], { workloadId: 'render-preview-certificate' })),
  }));
  expect(view).toContain('Certificado de arte botánico');
  expect(view).toContain('href="/yampdf/es/preview/?template=certificate"');
});
