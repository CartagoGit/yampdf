import { resolveBuiltinTemplateEntry } from '../../../apps/preview/src/client/template-gallery.registry.ts';
import { parseMediaArchive, resolveMediaSourceReferences } from '../../../apps/preview/src/client/media.ui.ts';
import { expect, test } from 'bun:test';
import type { BenchmarkEvidence } from '../benchmark.model.ts';
import { comparisonStatus } from '../comparison.service.ts';
import { createDocument, createDocumentExpectedText, evidenceDigest, workloadIdentity } from '../corpus.service.ts';
import { BENCHMARK_PROFILES, BENCHMARK_WORKLOADS } from '../workload.registry.ts';

function workload(id: string) {
	const selected = BENCHMARK_WORKLOADS.find((entry) => entry.id === id);
	if (!selected) throw new Error(`Missing benchmark fixture ${id}`);
	return selected;
}

test('workload identities are deterministic and disclose scale, transport and repeated inputs', () => {
	expect(new Set(BENCHMARK_WORKLOADS.map(({ id }) => id)).size).toBe(BENCHMARK_WORKLOADS.length);
	const distinct = workload('merge-150000-distinct-file');
	const repeated = workload('merge-150000-repeated-file');
	const distinct200000 = workload('merge-200000-distinct-file');
	expect(distinct.corpus.sourceCount).toBe(150000);
	expect(distinct.profile.input).toBe('file');
	expect(createDocument(distinct, 0)).not.toEqual(createDocument(distinct, 149999));
	expect(createDocument(repeated, 0)).toEqual(createDocument(repeated, 149999));
	expect(() => createDocument(distinct, 150000)).toThrow(RangeError);
	expect(workloadIdentity(distinct)).toEqual(workloadIdentity(structuredClone(distinct)));
	expect(workloadIdentity(distinct).workloadDigest).toBe('sha256:628f156e4ec21b4b45e9c14299519cdd265d2c0dc5d7db2934404196f67b2d50');
	expect(workloadIdentity(repeated).workloadDigest).toBe('sha256:7cc2f91519d75499b48a892cb93865d7ee336f11137170f28010763999f4bdf3');
	expect(workloadIdentity(distinct).workloadDigest).not.toBe(workloadIdentity(repeated).workloadDigest);
	expect(distinct200000).toMatchObject({
		id: 'merge-200000-distinct-file', operation: 'mergeFiles',
		profile: { input: 'file', boundary: 'batch', concurrency: 1 },
		corpus: { document: 'label', sourceCount: 200000, uniqueSources: true, pdfTraits: ['mixed-boxes', 'rotation', 'links', 'forms'] },
		semantics: { oracles: ['page-geometry', 'page-order', 'text', 'links', 'forms'], outputPageCount: 200000 },
	});
	expect(workloadIdentity(distinct200000)).toEqual(workloadIdentity(structuredClone(distinct200000)));
	expect(workloadIdentity(distinct200000).workloadDigest).toBe('sha256:9cb988789458e4778c5b483f9fac7d16ad532ce98c32d57ea128e7a6703c77ab');
	expect(workload('merge-1000-distinct-memory').profile.input).toBe('memory');
	expect(workload('merge-10-ordered-file')).toMatchObject({
		operation: 'mergeFiles', profile: { input: 'file', boundary: 'cold-process', concurrency: 1 },
		corpus: { sourceCount: 10, uniqueSources: true, pdfTraits: ['mixed-boxes'] },
		semantics: { oracles: ['page-geometry', 'page-order', 'text'], outputPageCount: 10 },
	});
	expect(workload('merge-10-ordered-memory')).toMatchObject({
		operation: 'merge', profile: { input: 'memory', boundary: 'cold-process', concurrency: 1 },
		corpus: { sourceCount: 10, uniqueSources: true, pdfTraits: ['mixed-boxes'] },
		semantics: { oracles: ['page-geometry', 'page-order', 'text'], outputPageCount: 10 },
	});
	const coldMemory = workload('merge-10-ordered-memory');
	const warmMemory = workload('merge-10-ordered-memory-warm');
	expect(warmMemory).toMatchObject({
		operation: 'merge', profile: { input: 'memory', boundary: 'warm-session', concurrency: 1 },
		corpus: coldMemory.corpus, semantics: coldMemory.semantics,
	});
	expect(workloadIdentity(warmMemory).workloadDigest).not.toBe(workloadIdentity(coldMemory).workloadDigest);
	expect(workload('repeat-label-400000').semantics.outputPageCount).toBe(400000);
	expect(workload('view-page-400000')).toMatchObject({
		profile: { boundary: 'visible-page' }, semantics: { pages: [400000] },
	});
});

test('HTML fixtures include page-specific geometry, language and self-contained media', () => {
	const multilingual = createDocument(workload('render-multilingual'), 0);
	expect(multilingual.html).toContain('lang="ar" dir="rtl"');
	expect(multilingual.html).toContain('日本語');
	expect(createDocument(workload('render-invoice'), 0).html).toContain('<thead>');
	expect(createDocument(workload('render-label'), 0)).toMatchObject({ widthMm: 100, heightMm: 60 });
	expect(createDocument(workload('render-report'), 0).css).toContain('break-before:page');
	expect(createDocument(workload('render-media'), 0).html).toContain('data:image/gif;base64,');
	expect(createDocument(workload('render-media'), 0).html).toContain('<svg');
	expect(evidenceDigest({ page: 1, format: { width: 100, height: 60 } })).toBe(
		evidenceDigest({ format: { height: 60, width: 100 }, page: 1 }),
	);
	expect(evidenceDigest([1, 2])).not.toBe(evidenceDigest([2, 1]));
});

test('render workloads provide local regular and bold faces as part of the measured input', () => {
	const statement = workload('render-statement');
	const { css } = createDocument(statement, 0);
	const faces = [...css.matchAll(/@font-face\s*\{([^}]+)\}/g)].map((match) => match[1]!);
	for (const [weight, face] of [[400, 'Liberation Sans'], [700, 'Liberation Sans Bold']] as const) {
		const rule = faces.find((body) => body.includes(`font-weight: ${weight}`));
		expect(rule).toContain('font-family: "Fixture Sans"');
		expect(rule).toContain(`local("${face}")`);
		expect(rule).not.toContain('url(');
	}
});

function originalLayout(fixture: ReturnType<typeof workload>) {
	const archived = structuredClone(fixture);
	delete archived.corpus.renderLayoutVersion;
	return archived;
}

test('render typography has its own identity without changing archived inputs or merge fixtures', () => {
	const current = workload('render-label');
	const archived = originalLayout(current);
	expect(current.corpus.renderLayoutVersion).toBe(2);
	expect(workloadIdentity(archived).workloadDigest).toBe('sha256:0755cc205d1cf109d01eb115156c2e8704e0b350540afe89d289ca9aecddd98a');
	expect(workloadIdentity(current).workloadDigest).not.toBe(workloadIdentity(archived).workloadDigest);
	expect(workloadIdentity(current).semanticsDigest).toBe(workloadIdentity(archived).semanticsDigest);
	expect(workload('merge-10-ordered-memory').corpus.renderLayoutVersion).toBeUndefined();
	for (const fixture of BENCHMARK_WORKLOADS.filter(({ corpus }) => corpus.renderLayoutVersion === 2)) {
		const { css, ...document } = createDocument(fixture, 0);
		const previous = createDocument(originalLayout(fixture), 0);
		expect(previous).toMatchObject(document);
		expect(css).toContain('text-rendering:geometricPrecision');
		expect(css).toContain('font:10pt/16px "Fixture Sans"');
		expect(css).toContain('font-size:13pt;line-height:20px');
		expect(css).toContain('gap:4px');
		expect(previous.css).not.toContain('geometricPrecision');
	}
});

test('invoice render workload declares its single-page semantics and reproducible text oracle', () => {
	const invoice = workload('render-invoice');
	const document = createDocument(invoice, 0);
	const expectedText = createDocumentExpectedText(invoice, 0);
	expect(invoice).toMatchObject({
		operation: 'render', profile: { input: 'memory', boundary: 'cold-process', concurrency: 1 },
		semantics: {
			oracles: ['page-geometry', 'raster', 'text'], outputPageCount: 1,
			rasterTolerance: { dpi: 96, maxMeanLumaDifference: 5, maxPixelsOver16Ratio: 0.05 },
		},
	});
	expect(expectedText).toContain('Invoice');
	expect(expectedText).toContain('Item');
	expect(expectedText).toContain('163901-1-12');
	expect(document.css).toContain('@page {size:210mm 297mm');
	expect(expectedText.length).toBe(40);
});

const hash = (value: string) => evidenceDigest(value);
const target = workload('render-invoice');
const evidence: BenchmarkEvidence = {
	schemaVersion: 1,
	identity: {
		...workloadIdentity(target), inputDigest: hash('exact input'), profile: target.profile,
		environment: {
			platform: 'linux', architecture: 'x64', cpu: 'Synthetic processor', logicalCpus: 4, memoryBytes: 2 ** 32,
			toolboxDigest: hash('toolbox'), resourcePolicyDigest: hash('cgroup'),
		},
	},
	participant: {
		language: 'ts', library: 'example', version: '1.2.3', packageDigest: hash('package'),
		runtime: 'test runtime', engine: null, source: 'public-release',
	},
	result: {
		status: 'measured', failedAttempts: 1, observations: [{
			sample: { wallMs: 43.2, cpuMs: null, peakProcessTreeBytes: null, scratchBytes: 100, outputBytes: 893, outputDigest: hash('one output') },
			oracleReceiptDigest: hash('independent verified output'),
		}],
	},
};

test('only comparable input, semantics, profiles and environments pair measured evidence', () => {
	const pairing = (identity: Partial<BenchmarkEvidence['identity']>) => comparisonStatus(evidence, {
		...evidence, identity: { ...evidence.identity, ...identity },
		participant: { ...evidence.participant, version: '2.0.0' },
	});
	expect(pairing({})).toBe('comparable');
	expect(pairing(workloadIdentity(originalLayout(target)))).toBe('workload-mismatch');
	expect(pairing({ workloadDigest: hash('revision') })).toBe('workload-mismatch');
	expect(pairing({ inputDigest: hash('new fixture') })).toBe('input-mismatch');
	expect(pairing({ semanticsDigest: hash('different page order') })).toBe('semantics-mismatch');
	expect(pairing({ profile: BENCHMARK_PROFILES.batchFiles })).toBe('profile-mismatch');
	expect(pairing({ environment: { ...evidence.identity.environment, cpu: 'Different processor' } })).toBe('environment-mismatch');
	expect(pairing({ inputDigest: '' })).toBe('invalid-evidence');
});

test('identical malformed machine or concurrency records do not become comparable', () => {
	for (const environment of [
		{ platform: '' }, { architecture: ' ' }, { cpu: '' },
		{ logicalCpus: -2 }, { logicalCpus: 1.5 }, { memoryBytes: 0 },
	]) {
		const malformed = {
			...evidence,
			identity: { ...evidence.identity, environment: { ...evidence.identity.environment, ...environment } },
		};
		expect(comparisonStatus(malformed, malformed)).toBe('invalid-evidence');
	}
	const malformed = {
		...evidence, identity: { ...evidence.identity, profile: { ...evidence.identity.profile, concurrency: 0 } },
	};
	expect(comparisonStatus(malformed, malformed)).toBe('invalid-evidence');
});

test('unsupported, missing, timed-out, failed and incorrect outputs do not become measurements', () => {
	for (const status of ['unsupported', 'not-run', 'timed-out', 'failed'] as const) {
		const result = { status, reason: 'Scenario test' };
		expect(comparisonStatus(evidence, { ...evidence, result })).toBe('unmeasured');
	}
	expect(comparisonStatus(evidence, {
		...evidence, result: { status: 'invalid-output', reason: 'Wrong page order', oracleReceiptDigest: hash('incorrect') },
	})).toBe('unmeasured');
	expect(comparisonStatus(evidence, {
		...evidence, result: { status: 'measured', observations: [], failedAttempts: 1 },
	})).toBe('invalid-evidence');
});

test('paired document fixtures bind their own expected text and geometry', () => {
	for (const [id, widthMm, heightMm, title] of [
		['render-resume', 210, 297, 'Andrea Martín'], ['render-ticket', 210, 148.5, 'Forum des métiers'],
		['render-receipt', 80, 150, 'Mercado Central'], ['render-statement', 210, 297, 'Account statement'],
		['render-label', 100, 60, 'Etiqueta de envío'], ['render-media', 210, 297, 'Media inventory'],
	] as const) {
		const fixture = workload(id);
		expect(createDocument(fixture, 0)).toMatchObject({ widthMm, heightMm });
		expect(createDocumentExpectedText(fixture, 0)).toContain(title);
		expect(fixture.semantics).toEqual(workload('render-invoice').semantics);
	}
});

test('paired gallery workloads keep Preview artwork, authored copy, styles and page size', async () => {
	for (const [id, widthMm, heightMm, marker] of [
		['invoice', 210, 297, 'FF-2026-184'], ['certificate', 297, 210, 'Alex Rivera'],
		['event-ticket', 180, 70, 'A—014'], ['resume', 210, 297, 'Mara Soler'],
	] as const) {
		const fixture = workload(`render-preview-${id}`);
		const record = resolveBuiltinTemplateEntry(id)!.record;
		const assets = await parseMediaArchive(record.mediaArchive!);
		const input = createDocument(fixture, 0);
		expect(input).toMatchObject({ widthMm, heightMm, html: resolveMediaSourceReferences(record.html, assets) });
		expect(input.css).toEndWith(resolveMediaSourceReferences(record.css, assets));
		if (assets.length) expect(input.html).toContain('data:image/');
		expect(input.html).not.toContain('asset:');
		expect(createDocumentExpectedText(fixture, 0)).toContain(marker);
		expect(fixture.semantics).toEqual(workload('render-invoice').semantics);
	}
});
