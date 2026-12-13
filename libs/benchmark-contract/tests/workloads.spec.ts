import { expect, test } from 'bun:test';
import sampleFixture from '../../../fixtures/benchmarks/synthetic-records-v1.json';
import { compareOutcome, measurementEligible, pairCompatibility } from '../comparison.service.ts';
import { syntheticFixtureRecord, syntheticRecipeSha256, SYNTHETIC_RECORDS_FIXTURE_SPEC } from '../synthetic-fixtures.service.ts';
import { BENCHMARK_PROFILES, BENCHMARK_WORKLOADS } from '../workloads.registry.ts';
import type { BenchmarkRunIdentity, MeasuredObservation, SyntheticReportFixture, WorkloadOutcome } from '../workload.model.ts';

const sample = BENCHMARK_WORKLOADS.find(({ id }) => id === 'render-invoice-v1')!;
const environment = {
	os: 'linux', architecture: 'x64', kernel: '6.12.0', hostCpu: 'synthetic-host', hostProfileId: 'host-linux-x64-v1',
	resourceLimits: { cpuCount: 4, memoryBytes: 8_000_000_000, timeoutMs: 120_000 },
} as const;
const identity = (changes: Partial<BenchmarkRunIdentity> = {}): BenchmarkRunIdentity => ({
	workloadId: sample.id, workloadRevision: sample.revision, recipeSha256: sample.recipeSha256, inputManifestSha256: '2'.repeat(64),
	semanticsKey: sample.semantics.key, profileId: 'warm-end-to-end', environment, ...changes,
});
const validOutputHash = '1'.repeat(64);
const adapter = {
	library: 'synthetic', packageRef: 'synthetic/package', packageVersion: '1.0.0',
	source: { kind: 'exact-candidate' as const, reference: '0123456789abcdef' }, runtime: 'node', runtimeVersion: '22.0.0',
	prerequisites: ['isolated fixture install'], publicApiExample: 'render(syntheticHtml)', reproductionCommand: 'bun run benchmark --profile=smoke', installFootprintBytes: null,
	license: { spdxId: 'BSD-3-Clause', evidenceReference: 'fixture-license.json' }, eligiblePlatforms: ['linux-x64'],
	renderer: 'chromium', rendererVersion: '158.0.0',
};
const observation = (options: { run?: BenchmarkRunIdentity; adapter?: MeasuredObservation['adapter']; outcome?: WorkloadOutcome; rawSamples?: MeasuredObservation['rawSamples'] } = {}): MeasuredObservation => ({
	evidenceKind: 'measured-observation',
	rawSamples: options.rawSamples ?? [{ sequence: 0, elapsedNanoseconds: 10, cpuNanoseconds: null, processTreePeakBytes: null }],
	outcome: options.outcome ?? { state: 'full', verifiedSemanticsKey: sample.semantics.key, outputManifestSha256: validOutputHash },
	run: options.run ?? identity(),
	adapter: options.adapter ?? adapter,
});

test('checked-in synthetic records and recipe digest reproduce exactly', () => {
	const spec = SYNTHETIC_RECORDS_FIXTURE_SPEC;
	expect(JSON.stringify(sampleFixture.spec)).toBe(JSON.stringify(spec));
	expect(JSON.stringify(Array.from({ length: spec.recordCount }, (_, index) => syntheticFixtureRecord(spec, index))))
		.toBe(JSON.stringify(sampleFixture.records));
	expect(syntheticRecipeSha256(spec)).toBe(sampleFixture.sha256);
	expect(syntheticFixtureRecord(spec, 3)).toEqual(syntheticFixtureRecord(spec, 3));
	expect(syntheticRecipeSha256({ ...spec, seed: spec.seed + 1 })).not.toBe(sampleFixture.sha256);
});

test('synthetic descriptors realize locale, RTL, asset, PDF and repeat distributions', () => {
	const rtl = BENCHMARK_WORKLOADS.find(({ id }) => id === 'render-rtl-v1')!;
	const rtlRecord = syntheticFixtureRecord(rtl.corpus, 0);
	expect(rtlRecord).toMatchObject({ language: 'ar', textDirection: 'rtl' });
	const assets = BENCHMARK_WORKLOADS.find(({ id }) => id === 'render-assets-v1')!;
	const assetRecord = syntheticFixtureRecord(assets.corpus, 0);
	expect(assetRecord.svgAssetCount).toBeGreaterThanOrEqual(1);
	expect(assetRecord.rasterAssetCount).toBeGreaterThanOrEqual(1);
	const repeat = BENCHMARK_WORKLOADS.find(({ id }) => id === 'merge-repeat-10-controls-v1')!;
	expect(syntheticFixtureRecord(repeat.corpus, 0).sourceDocumentIndex).toBe(0);
	expect(syntheticFixtureRecord(repeat.corpus, 9)).toMatchObject({ sourceDocumentIndex: 0, occurrenceIndex: 9 });
	const arranged = BENCHMARK_WORKLOADS.find(({ id }) => id === 'select-arrange-v1')!;
	expect(syntheticFixtureRecord(arranged.corpus, 3)).toMatchObject({ selectedOutputIndices: [0, 2], outputRotations: [90, 270] });
});

test('workload baselines label scale and storage independently and reference canonical operations', () => {
	const byId = new Map(BENCHMARK_WORKLOADS.map((workload) => [workload.id, workload]));
	for (const [count, scale] of [[10, 'small'], [1_000, 'medium'], [150_000, 'stress']] as const) {
		const memory = byId.get(`merge-distinct-${count}-memory-v1`)!;
		const files = byId.get(`merge-distinct-${count}-files-v1`)!;
		expect(memory).toMatchObject({ scale, storage: 'memory', operationId: 'merge', expectedOutputPages: count });
		expect(files).toMatchObject({ scale, storage: 'file-backed', operationId: 'mergeFiles', expectedOutputPages: count });
		expect(memory.recipeSha256).toBe(files.recipeSha256);
		expect(memory.corpus).toEqual(files.corpus);
	}
	expect(byId.get('merge-repeat-10-controls-v1')?.recipeSha256).toBe(byId.get('merge-repeat-10-files-controls-v1')?.recipeSha256);
	expect(byId.get('render-label-controls-v1')).toMatchObject({ operationId: 'renderBatch', expectedOutputPages: 10 });
	for (const id of ['render-invoice-v1', 'render-report-v1', 'render-rtl-v1', 'render-assets-v1', 'render-page-breaks-css-v1']) {
		expect(byId.get(id)?.expectedOutputPages).toBeNull();
	}
	expect(byId.get('split-ranges-v1')).toMatchObject({ expectedOutputPages: 20 });
	expect(byId.get('select-arrange-v1')).toMatchObject({ expectedOutputPages: 4 });
	expect(byId.get('compose-impose-v1')).toMatchObject({ expectedOutputPages: 8 });
	const compose = byId.get('compose-impose-v1')!;
	const sheet = compose.corpus.operationSettings!.sheet!;
	const usableWidth = sheet.widthPt - 2 * sheet.marginPt;
	const usableHeight = sheet.heightPt - 2 * sheet.marginPt;
	expect(compose.corpus.dimensions.pageWidthPt * sheet.columns + sheet.gapPt).toBeLessThanOrEqual(usableWidth);
	expect(compose.corpus.dimensions.pageHeightPt * sheet.rows + sheet.gapPt * (sheet.rows - 1)).toBeLessThanOrEqual(usableHeight);
	expect(byId.get('repeat-400000-pages-files-v1')).toMatchObject({ scale: 'stress', storage: 'file-backed', expectedOutputPages: 400_000 });
	expect(byId.get('split-ranges-v1')?.operationId).toBe('split');
	expect(byId.get('compose-impose-v1')?.operationId).toBe('compose');
	expect(byId.get('verify-signature-synthetic-v1')?.operationId).toBe('verifySignatures');
	expect(Object.keys(BENCHMARK_PROFILES)).toEqual(['generation', 'cold-first-output', 'batch', 'warm-end-to-end', 'concurrency', 'lazy-view']);
	expect(new Set(BENCHMARK_WORKLOADS.map(({ id }) => id)).size).toBe(BENCHMARK_WORKLOADS.length);
});

test('pairing holds the shared host/profile constant while allowing distinct adapter stacks', () => {
	const alternateStack = { ...adapter, library: 'peer', packageRef: 'peer/package', packageVersion: '3.2.1', runtime: 'python', runtimeVersion: '3.14', renderer: 'weasyprint', rendererVersion: '69' };
	expect(pairCompatibility(observation(), observation({ adapter: alternateStack }), sample.semantics.key).compatible).toBe(true);
	expect(pairCompatibility(observation(), observation({ run: identity({ semanticsKey: 'different' }) }), sample.semantics.key)).toMatchObject({ compatible: false });
	expect(pairCompatibility(observation(), observation({ run: identity({ recipeSha256: '0'.repeat(64) }) }), sample.semantics.key)).toMatchObject({ compatible: false, reasons: ['synthetic corpus recipe differs'] });
	expect(pairCompatibility(observation(), observation({ run: identity({ inputManifestSha256: '3'.repeat(64) }) }), sample.semantics.key)).toMatchObject({ compatible: false, reasons: ['materialized input manifest differs'] });
	expect(pairCompatibility(observation(), observation({ run: identity({ profileId: 'cold-first-output' }) }), sample.semantics.key)).toMatchObject({ compatible: false, reasons: ['measurement profile differs'] });
	expect(pairCompatibility(observation(), observation({ run: identity({ environment: { ...environment, hostCpu: 'different-host' } }) }), sample.semantics.key)).toMatchObject({ compatible: false, reasons: ['host profile differs'] });
	expect(pairCompatibility(observation(), observation({ rawSamples: [] }), sample.semantics.key)).toMatchObject({ compatible: false, reasons: ['right observation is not timing eligible'] });
});

test('only verified common semantics with correct output can enter timings', () => {
	const validHash = validOutputHash;
	const states: WorkloadOutcome[] = [
		{ state: 'missing', reason: 'no evidence record' },
		{ state: 'not-run', reason: 'not selected' },
		{ state: 'unsupported', reason: 'operation unavailable in this library' },
		{ state: 'failed', reason: 'adapter threw' },
		{ state: 'timed-out', timeoutMs: 120_000 },
		{ state: 'invalid', reason: 'page geometry mismatch', outputSha256: validHash },
		{ state: 'full', verifiedSemanticsKey: 'other-semantics', outputManifestSha256: validHash },
		{ state: 'partial', verifiedSemanticsKey: 'other-semantics', outputManifestSha256: validHash, omittedCapabilities: ['forms'] },
	];
	for (const outcome of states) expect(compareOutcome(outcome, sample.semantics.key)).toBe('ineligible');
	expect(compareOutcome({ state: 'full', verifiedSemanticsKey: sample.semantics.key, outputManifestSha256: validHash }, sample.semantics.key)).toBe('eligible');
	expect(compareOutcome({ state: 'partial', verifiedSemanticsKey: sample.semantics.key, outputManifestSha256: validHash, omittedCapabilities: ['metadata'] }, sample.semantics.key)).toBe('eligible');
	expect(compareOutcome({ state: 'partial', verifiedSemanticsKey: sample.semantics.key, outputManifestSha256: validHash, omittedCapabilities: [] }, sample.semantics.key)).toBe('ineligible');
	const measured = observation({ rawSamples: [
		{ sequence: 0, elapsedNanoseconds: 20, cpuNanoseconds: null, processTreePeakBytes: null },
		{ sequence: 1, elapsedNanoseconds: 10, cpuNanoseconds: 8, processTreePeakBytes: 4_096 },
	] });
	const alternateStack = observation({ adapter: { ...adapter, library: 'peer', packageRef: 'peer/package', packageVersion: '3.2.1', runtime: 'python', runtimeVersion: '3.14', renderer: 'weasyprint', rendererVersion: '69' } });
	expect(measurementEligible(measured, sample.semantics.key)).toBe(true);
	expect(measurementEligible(alternateStack, sample.semantics.key)).toBe(true);
	expect(measurementEligible({ ...measured, rawSamples: [] }, sample.semantics.key)).toBe(false);
	expect(measurementEligible({ ...measured, run: identity({ inputManifestSha256: '' }) }, sample.semantics.key)).toBe(false);
	expect(measurementEligible({ ...measured, adapter: { ...measured.adapter, rendererVersion: undefined } }, sample.semantics.key)).toBe(false);
	expect(measurementEligible({ ...measured, run: identity({ environment: { ...environment, resourceLimits: { cpuCount: 0, memoryBytes: 8_000_000_000, timeoutMs: 120_000 } } }) }, sample.semantics.key)).toBe(false);
});

test('synthetic fixtures are not measurements and carry no timing samples', () => {
	const fixture: SyntheticReportFixture = {
		evidenceKind: 'synthetic-fixture',
		notice: 'This fixture is contract test data, not a measured benchmark result.',
		outcome: { state: 'not-run', reason: 'contract test only' },
		recordedWorkload: { workloadId: sample.id, workloadRevision: sample.revision, recipeSha256: sample.recipeSha256, semanticsKey: sample.semantics.key },
	};
	expect(fixture.evidenceKind).toBe('synthetic-fixture');
	expect(fixture).not.toHaveProperty('rawSamples');
});
