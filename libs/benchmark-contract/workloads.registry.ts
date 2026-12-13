import capabilityCatalog from '../../product/yampdf/core/contract/capability.registry.json';
import { syntheticRecipeSha256 } from './synthetic-fixtures.service.ts';
import type { BenchmarkProfileId, BenchmarkWorkload, SyntheticCorpusSpec, WorkloadSemanticContract } from './workload.model.ts';

const operationIds = new Set(capabilityCatalog.operations.map(({ id }) => id));
const renderProfiles: readonly BenchmarkProfileId[] = ['generation', 'cold-first-output', 'batch', 'warm-end-to-end', 'concurrency', 'lazy-view'];
const pdfProfiles: readonly BenchmarkProfileId[] = ['cold-first-output', 'batch', 'warm-end-to-end', 'concurrency'];
const htmlBase = {
	generator: 'yampdf-synthetic-v1',
	dimensions: { pageWidthPt: 595.28, pageHeightPt: 841.89, recordsPerPage: 10 },
	distributions: {
		localeWeights: { en: 7, es: 2, ar: 1 }, paragraphWords: [24, 96], lineItems: [3, 12],
		pageBreakEvery: 10, fontFamilies: ['YamPdfSyntheticSans', 'YamPdfSyntheticSerif'],
	},
} as const;

const pdfBase = {
	generator: 'yampdf-synthetic-v1',
	dimensions: { pageWidthPt: 360, pageHeightPt: 420, recordsPerPage: 1 },
	distributions: { pageWidthJitterPt: [0, 400], pageHeightJitterPt: [0, 300], pageRotations: { '0': 8, '90': 1, '180': 0, '270': 1 }, links: [0, 2], formFields: [0, 1] },
} as const;

const repeatedMergeControl: SyntheticCorpusSpec = {
	...pdfBase, profile: 'repeated-pdf', seed: 20261218, recordCount: 10, sourceDocumentCount: 1, repeatCount: 10,
	distributions: { pageRotations: { '0': 1, '90': 0, '180': 0, '270': 0 }, links: [0, 0], formFields: [0, 0] },
	layoutRequirements: ['one source document repeated 10 times'],
};

const signatureCorpus: SyntheticCorpusSpec = {
	...pdfBase, profile: 'authorized-signature-fixture', seed: 20261229, recordCount: 2,
	operationSettings: { signature: { signerAlias: 'synthetic-benchmark-signer', trustedRootLabel: 'synthetic-benchmark-root' } },
	layoutRequirements: ['synthetic test-only signing identity', 'separate verifySignatures operation record', 'no production keys or external trust claim'],
};

function semantics(key: string, requirements: readonly string[], intentionalDifferences: readonly string[] = []): WorkloadSemanticContract {
	return {
		key, requirements, intentionalDifferences,
		visualTolerance: { method: 'geometry-and-text', description: 'S1 contract only; future runner will compare page geometry and extracted text before applying any declared visual tolerance.' },
	};
}

function workload(input: Omit<BenchmarkWorkload, 'recipeSha256'> & { readonly corpus: SyntheticCorpusSpec }): BenchmarkWorkload {
	if (!operationIds.has(input.operationId)) throw new Error(`Unknown YamPdf capability operation: ${input.operationId}`);
	return { ...input, recipeSha256: syntheticRecipeSha256(input.corpus) };
}

const orderedPages = semantics('ordered-page-geometry-v1', ['page count is exact', 'source order is retained', 'page boxes and rotations are retained']);

const distinctMergeScaleTable = [
	{ count: 10, scale: 'small' as const, seed: 20261224 },
	{ count: 1_000, scale: 'medium' as const, seed: 20261216 },
	{ count: 150_000, scale: 'stress' as const, seed: 20261217 },
] as const;
const distinctMergeModes = [
	{ storage: 'memory' as const, operationId: 'merge' as const, suffix: 'memory' },
	{ storage: 'file-backed' as const, operationId: 'mergeFiles' as const, suffix: 'files' },
] as const;
const distinctMergeWorkloads = distinctMergeScaleTable.flatMap(({ count, scale, seed }) => {
	const corpus: SyntheticCorpusSpec = {
		...pdfBase, profile: 'distinct-pdfs', seed, recordCount: count,
		layoutRequirements: [`${count} distinct one-page input documents`, 'mixed boxes, rotations, links and form fields'],
	};
	return distinctMergeModes.map(({ storage, operationId, suffix }) => workload({
		id: `merge-distinct-${count}-${suffix}-v1`, revision: 1,
		title: `Merge ${count} distinct PDFs ${storage === 'memory' ? 'in memory' : 'from regular files'}`,
		family: 'pdf-operation', operationId, scale, storage, profiles: pdfProfiles, corpus,
		semantics: storage === 'memory' ? orderedPages : semantics('file-merge-order-geometry-v1', [
			`${count} regular inputs are all consumed`, 'source order and page boxes are retained', 'destination is atomic',
		]),
		expectedOutputPages: count,
	}));
});

export const BENCHMARK_WORKLOADS: readonly BenchmarkWorkload[] = [
	workload({
		id: 'render-invoice-v1', revision: 1, title: 'Multilingual invoice with accessible text', family: 'render',
		operationId: 'render', scale: 'small', storage: 'memory', profiles: renderProfiles,
		corpus: { ...htmlBase, profile: 'invoice', seed: 20261213, recordCount: 40, dimensions: { ...htmlBase.dimensions, recordsPerPage: 10 }, layoutRequirements: ['invoice headings and line items', 'accessible labels for amounts', 'document language and reading order', 'repeat table header after page break'] },
		semantics: semantics('invoice-accessible-order-v1', ['all declared invoice rows appear exactly once', 'amounts and labels remain associated', 'page count and order follow layout requirements'], ['font fallback may differ by renderer']), expectedOutputPages: null,
	}),
	workload({
		id: 'render-label-controls-v1', revision: 1, title: 'Batch of distinct labels', family: 'render', operationId: 'renderBatch',
		scale: 'small', storage: 'memory', profiles: renderProfiles,
		corpus: { ...htmlBase, profile: 'labels', seed: 20261215, recordCount: 10, dimensions: { ...htmlBase.dimensions, recordsPerPage: 1 }, distributions: { localeWeights: { en: 1, es: 0, ar: 0 }, paragraphWords: [2, 6], lineItems: [1, 1], pageBreakEvery: 1, fontFamilies: ['YamPdfSyntheticSans'] }, layoutRequirements: ['one label per page', 'stable identifier order'] },
		semantics: semantics('label-order-v1', ['one page per generated label', 'labels appear in source order']), expectedOutputPages: 10,
	}),
	workload({
		id: 'render-report-v1', revision: 1, title: 'Long report with varied paragraph lengths', family: 'render', operationId: 'render',
		scale: 'medium', storage: 'memory', profiles: renderProfiles,
		corpus: { ...htmlBase, profile: 'report', seed: 20261220, recordCount: 240, dimensions: { ...htmlBase.dimensions, recordsPerPage: 12 }, layoutRequirements: ['stable section headings', 'paragraphs do not overlap', 'page breaks follow complete blocks'] },
		semantics: semantics('report-flow-v1', ['section sequence is retained', 'text is readable and not clipped', 'page breaks do not split protected blocks']), expectedOutputPages: null,
	}),
	workload({
		id: 'render-rtl-v1', revision: 1, title: 'Arabic right-to-left document', family: 'render', operationId: 'render',
		scale: 'small', storage: 'memory', profiles: renderProfiles,
		corpus: { ...htmlBase, profile: 'rtl-document', seed: 20261221, recordCount: 30, distributions: { localeWeights: { en: 0, es: 0, ar: 1 }, paragraphWords: [12, 48], lineItems: [2, 8], fontFamilies: ['YamPdfSyntheticArabic'] }, layoutRequirements: ['right-to-left paragraph and table direction', 'Arabic accessible text', 'reading order is preserved'] },
		semantics: semantics('rtl-reading-order-v1', ['Arabic text remains extractable in logical order', 'right-to-left visual order is retained', 'reading order is preserved'], ['font fallback may differ by renderer']), expectedOutputPages: null,
	}),
	workload({
		id: 'render-assets-v1', revision: 1, title: 'Fonts, SVG and raster assets', family: 'render', operationId: 'render',
		scale: 'small', storage: 'memory', profiles: renderProfiles,
		corpus: { ...htmlBase, profile: 'asset-document', seed: 20261222, recordCount: 12, distributions: { localeWeights: { en: 1, es: 0, ar: 0 }, paragraphWords: [8, 24], lineItems: [1, 4], svgAssets: [1, 2], rasterAssets: [1, 3], fontFamilies: ['YamPdfSyntheticSans', 'YamPdfSyntheticSerif'] }, layoutRequirements: ['embedded synthetic font samples', 'SVG path and shape samples', 'raster image dimensions and pixel digest retained'] },
		semantics: semantics('local-assets-v1', ['all declared assets are present', 'asset dimensions and placement are retained', 'text stays accessible']), expectedOutputPages: null,
	}),
	workload({
		id: 'render-page-breaks-css-v1', revision: 1, title: 'Page breaks and advanced CSS', family: 'render', operationId: 'render',
		scale: 'small', storage: 'memory', profiles: renderProfiles,
		corpus: { ...htmlBase, profile: 'page-break-document', seed: 20261223, recordCount: 80, dimensions: { ...htmlBase.dimensions, recordsPerPage: 8 }, layoutRequirements: ['widows and orphans constraints', 'break-before and break-after rules', 'fixed header and footer do not overlap body'] },
		semantics: semantics('css-pagination-v1', ['protected blocks stay intact', 'header and footer remain in page bounds', 'page count and sequence are retained']), expectedOutputPages: null,
	}),
	...distinctMergeWorkloads,
	workload({
		id: 'merge-repeat-10-controls-v1', revision: 1, title: 'Merge one repeated input 10 times', family: 'pdf-operation', operationId: 'merge',
		scale: 'small', storage: 'memory', profiles: pdfProfiles,
		corpus: repeatedMergeControl,
		semantics: semantics('repeated-source-order-v1', ['one source is repeated exactly 10 times', 'source order and page geometry are retained']), expectedOutputPages: 10,
	}),
	workload({
		id: 'merge-repeat-10-files-controls-v1', revision: 1, title: 'File-backed merge of one repeated input 10 times', family: 'pdf-operation', operationId: 'mergeFiles',
		scale: 'small', storage: 'file-backed', profiles: pdfProfiles, corpus: repeatedMergeControl,
		semantics: semantics('repeated-file-source-order-v1', ['one source is repeated exactly 10 times', 'source order and page geometry are retained', 'destination is atomic']), expectedOutputPages: 10,
	}),
	workload({
		id: 'split-ranges-v1', revision: 1, title: 'Split a mixed-geometry PDF by ranges', family: 'pdf-operation', operationId: 'split',
		scale: 'small', storage: 'memory', profiles: pdfProfiles,
		corpus: { ...pdfBase, profile: 'pdf-page-set', seed: 20261225, recordCount: 40, operationSettings: { ranges: [{ startPage: 1, endPage: 10 }, { startPage: 21, endPage: 30 }] }, layoutRequirements: ['mixed boxes and rotations', 'ranges are [1,10] and [21,30]', 'links and forms retained where range semantics require'] },
		semantics: semantics('split-range-membership-v1', ['selected source pages appear in the declared output ranges', 'page sequence and geometry are preserved']), expectedOutputPages: 20,
	}),
	workload({
		id: 'select-arrange-v1', revision: 1, title: 'Select, reorder and rotate pages', family: 'pdf-operation', operationId: 'arrangePages',
		scale: 'small', storage: 'memory', profiles: pdfProfiles,
		corpus: { ...pdfBase, profile: 'pdf-page-set', seed: 20261226, recordCount: 40, operationSettings: { selections: [{ sourcePage: 4, outputRotation: 90 }, { sourcePage: 1, outputRotation: 0 }, { sourcePage: 4, outputRotation: 270 }, { sourcePage: 9, outputRotation: 180 }] }, layoutRequirements: ['selection order is pages 4,1,4,9', 'explicit rotations are 90,0,270,180 degrees', 'mixed source boxes'] },
		semantics: semantics('arranged-page-selection-v1', ['each requested selection appears in order, including repeated source pages', 'explicit rotations are applied', 'no implicit scaling']), expectedOutputPages: 4,
	}),
	workload({
		id: 'inspect-structure-v1', revision: 1, title: 'Inspect mixed PDF structure', family: 'pdf-operation', operationId: 'inspect',
		scale: 'small', storage: 'memory', profiles: pdfProfiles,
		corpus: { ...pdfBase, profile: 'pdf-page-set', seed: 20261227, recordCount: 100, layoutRequirements: ['known page boxes', 'known rotation values', 'encrypted and unencrypted fixtures separated'] },
		semantics: semantics('inspection-fields-v1', ['page count and boxes match the corpus manifest', 'encryption state is reported exactly']), expectedOutputPages: 100,
	}),
	workload({
		id: 'compose-impose-v1', revision: 1, title: 'Compose pages onto fixed sheets', family: 'pdf-operation', operationId: 'compose',
		scale: 'small', storage: 'memory', profiles: pdfProfiles,
		corpus: { ...pdfBase, profile: 'pdf-page-set', seed: 20261228, recordCount: 64,
			dimensions: { pageWidthPt: 270, pageHeightPt: 190, recordsPerPage: 1 },
		distributions: { pageWidthJitterPt: [0, 0], pageHeightJitterPt: [0, 0], pageRotations: { '0': 1, '90': 0, '180': 0, '270': 0 }, links: [0, 0], formFields: [0, 0] },
		operationSettings: { sheet: { widthPt: 595.28, heightPt: 841.89, columns: 2, rows: 4, marginPt: 18, gapPt: 8 } },
		layoutRequirements: ['fixed A4 sheet size', '2 columns by 4 rows', '18pt margin and 8pt gap', 'unrotated 270x190pt inputs fit without scaling', '64 distinct one-page source documents', 'no implicit scaling'] },
		semantics: semantics('imposition-geometry-v1', ['exactly eight A4 sheets', '64 distinct inputs placed row-major in eight slots per sheet', 'source pages fit at native scale']), expectedOutputPages: 8,
	}),
	workload({
		id: 'sign-verify-synthetic-v1', revision: 1, title: 'Sign and verify with authorized synthetic identities', family: 'pdf-operation', operationId: 'signPdf',
		scale: 'small', storage: 'file-backed', profiles: pdfProfiles,
		corpus: signatureCorpus,
		semantics: semantics('synthetic-signature-validity-v1', ['signature covers the declared revision', 'verification uses only the declared synthetic trust anchors']), expectedOutputPages: 2,
	}),
	workload({
		id: 'verify-signature-synthetic-v1', revision: 1, title: 'Verify the synthetic signed revision', family: 'pdf-operation', operationId: 'verifySignatures',
		scale: 'small', storage: 'file-backed', profiles: pdfProfiles, corpus: signatureCorpus,
		semantics: semantics('synthetic-signature-validity-v1', ['signature covers the declared revision', 'verification uses only the declared synthetic trust anchors']), expectedOutputPages: 2,
	}),
	workload({
		id: 'repeat-400000-pages-files-v1', revision: 1, title: 'Repeat one source to 400,000 file-backed pages', family: 'pdf-operation', operationId: 'repeat',
		scale: 'stress', storage: 'file-backed', profiles: pdfProfiles,
		corpus: { ...pdfBase, profile: 'repeated-pdf', seed: 20261219, recordCount: 1, sourceDocumentCount: 1, repeatCount: 400_000, distributions: { pageRotations: { '0': 1, '90': 0, '180': 0, '270': 0 }, links: [0, 0], formFields: [0, 0] }, layoutRequirements: ['one source page repeated 400,000 times', 'bounded memory', 'file-backed output receipt'] },
		semantics: semantics('repeat-pages-v1', ['exactly 400,000 pages', 'output is file-backed', 'page geometry and order are preserved']), expectedOutputPages: 400_000,
	}),
];

export const BENCHMARK_PROFILES: Readonly<Record<BenchmarkProfileId, { readonly boundary: string; readonly cacheState: string }>> = {
	generation: { boundary: 'synthetic input generation only', cacheState: 'not applicable' },
	'cold-first-output': { boundary: 'process start through first validated output', cacheState: 'application initialization declared separately from filesystem cache state' },
	batch: { boundary: 'fixed batch of inputs through all validated outputs', cacheState: 'declared per run' },
	'warm-end-to-end': { boundary: 'repeated end-to-end operation after eligible warmup', cacheState: 'warm application; filesystem cache control declared or unavailable' },
	concurrency: { boundary: 'fixed concurrent jobs through all validated outputs', cacheState: 'declared per run' },
	'lazy-view': { boundary: 'first requested page through visible page output', cacheState: 'declared per run; separate from generation' },
};

export function workloadById(id: string): BenchmarkWorkload | undefined {
	return BENCHMARK_WORKLOADS.find((workload) => workload.id === id);
}
