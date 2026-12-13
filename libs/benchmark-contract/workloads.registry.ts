import type { CoreCapabilityCatalog } from '../capabilities/capability.model.ts';
import type { BenchmarkWorkload, FixtureRecipe, WorkloadExpectation } from './workload.model.ts';

const revision = 1;
const seed = 0x59414d;
const a4 = [595, 842] as const;
const label = [288, 144] as const;
const scales = [
	{ scale: 'smoke', documents: 10 },
	{ scale: 'standard', documents: 1_000 },
	{ scale: 'extended', documents: 150_000 },
] as const;

const renderWorkloads = [
	{ id: 'invoice', paperPt: a4, pageCount: 1, features: ['table', 'repeated-totals', 'selectable-text'] },
	{ id: 'label', paperPt: label, pageCount: 1, features: ['svg', 'raster', 'fixed-paper'] },
	{ id: 'report', paperPt: a4, pageCount: 3, features: ['forced-page-breaks', 'grid', 'multi-column', 'selectable-text'] },
	{ id: 'multilingual', paperPt: a4, pageCount: 1, features: ['arabic-rtl', 'latin', 'cjk', 'structured-text', 'font-fallback'] },
] as const;

function pdfFixture(documents: number, pagesPerDocument: number, distribution: 'distinct' | 'repeated' = 'distinct'): FixtureRecipe {
	return { kind: 'pdf', seed, documents, pagesPerDocument, distribution, variant: distribution === 'distinct' ? 'mixed' : 'plain' };
}

function sdk(
	id: string, operation: string, io: BenchmarkWorkload['io'], scale: BenchmarkWorkload['scale'],
	fixture: FixtureRecipe, expectation: WorkloadExpectation, oracle: BenchmarkWorkload['oracle'] = 'semantic',
): BenchmarkWorkload {
	return { id, revision, target: { kind: 'sdk', operation }, io, scale, fixture, expectation, oracle };
}

const workloads: readonly BenchmarkWorkload[] = [
	...renderWorkloads.map(({ id, paperPt, pageCount, features }) => sdk(`html-${id}`, 'render', 'memory', 'smoke',
		{ kind: 'html', assets: id === 'label' ? ['label.html', 'label-raster.png'] : [`${id}.html`] }, { kind: 'rendered', paperPt, pageCount, features }, 'visual-and-semantic')),
	...(['files', 'memory'] as const).flatMap((io) => scales.flatMap(({ scale, documents }) =>
		(['distinct', 'repeated'] as const).map((distribution) => sdk(`merge-${io}-${distribution}-${documents}`,
			io === 'files' ? 'mergeFiles' : 'merge', io, scale, pdfFixture(documents, 1, distribution),
			{ kind: 'merged', pageCount: documents, preserveAnnotations: distribution === 'distinct', preserveFormFields: distribution === 'distinct' })))),
	sdk('split-ranges', 'split', 'memory', 'smoke', pdfFixture(1, 4), { kind: 'split', ranges: [[1, 2], [4, 4]] }),
	sdk('select-and-arrange', 'arrangePages', 'memory', 'smoke', pdfFixture(1, 4), {
		kind: 'arranged', pages: [{ source: 4, rotateBy: 90 }, { source: 2, rotateBy: 0 }, { source: 1, rotateBy: 270 }],
	}),
	sdk('repeat-small', 'repeat', 'memory', 'smoke', pdfFixture(1, 2), { kind: 'repeated', copies: 20, sourcePages: 2, order: 'sequential' }),
	sdk('repeat-400000-pages', 'repeat', 'files', 'extended', pdfFixture(1, 2), { kind: 'repeated', copies: 200_000, sourcePages: 2, order: 'sequential' }),
	sdk('inspect-page-boxes', 'inspect', 'files', 'smoke', pdfFixture(1, 4), { kind: 'inspected', pageCount: 4, pageBox: 'effective' }),
	sdk('compose-label-sheets', 'compose', 'files', 'standard', pdfFixture(12, 1), { kind: 'composed', sheets: 3, paperPt: a4, slots: [2, 2], gutterPt: 12 }, 'visual-and-semantic'),
	sdk('sign-with-synthetic-identity', 'signPdf', 'files', 'standard', { kind: 'pdf', seed, documents: 1, pagesPerDocument: 1, distribution: 'distinct', variant: 'plain' },
		{ kind: 'signature', action: 'sign', signatureCount: 1, identity: 'synthetic' }, 'signature'),
	sdk('verify-synthetic-signatures', 'verifySignatures', 'files', 'standard', { kind: 'signature', assets: ['dual-signed.pdf', 'operator-root.pem', 'product-root.pem'] },
		{ kind: 'signature', action: 'verify', signatureCount: 2, identity: 'synthetic' }, 'signature'),
	{
		id: 'view-first-page-of-large-pdf', revision, target: { kind: 'viewer' }, io: 'range', scale: 'extended',
		fixture: { kind: 'derived', fromWorkload: 'repeat-400000-pages' }, expectation: { kind: 'viewed', pageCount: 400_000, visiblePage: 1, source: 'range' }, oracle: 'visual-and-semantic',
	},
];

/** Resolve workload operations against the same registry used by all product surfaces. */
export function benchmarkWorkloads(catalog: Pick<CoreCapabilityCatalog, 'operations'>): readonly BenchmarkWorkload[] {
	const availableIds = new Set(catalog.operations.map(({ id }) => id));
	for (const { id, target } of workloads) {
		if (target.kind === 'sdk' && !availableIds.has(target.operation)) {
			throw new Error(`Unknown capability ${target.operation} for benchmark ${id}`);
		}
	}
	return workloads;
}
