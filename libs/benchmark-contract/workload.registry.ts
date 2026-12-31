import capabilities from '../../product/yampdf/core/contract/capability.registry.json';
import jobSchema from '../../product/yampdf/core/contract/job.schema.json';
import documents from '../../fixtures/benchmarks/render-documents.json';
import type { BenchmarkOperation, BenchmarkProfile, OutputOracle } from './benchmark.model.ts';

const previewDocuments = ['preview-invoice', 'preview-certificate', 'preview-event-ticket', 'preview-resume'] as const;
export type PreviewDocumentId = typeof previewDocuments[number];
export type RenderDocumentId = keyof typeof documents.documents | PreviewDocumentId;

export function isPreviewDocument(id: RenderDocumentId): id is PreviewDocumentId {
	return previewDocuments.some(document => document === id);
}

export interface BenchmarkWorkload {
	id: string;
	operation: BenchmarkOperation;
	version: number;
	profile: BenchmarkProfile;
	corpus: {
		document: RenderDocumentId;
		renderLayoutVersion?: number;
		seed: number;
		sourceCount: number;
		uniqueSources: boolean;
		pdfTraits?: readonly ('mixed-boxes' | 'rotation' | 'links' | 'forms' | 'signed')[];
	};
	semantics: {
		oracles: readonly OutputOracle[];
		pages?: readonly number[];
		outputPageCount?: number;
		layout?: 'two-up';
		repeatCount?: number;
		signatureTrust?: 'fixture-only';
		rasterTolerance?: { dpi: number; maxMeanLumaDifference: number; maxPixelsOver16Ratio: number };
	};
}

export const BENCHMARK_PROFILES = {
	coldMemory: { id: 'memory-cold', input: 'memory', boundary: 'cold-process', concurrency: 1 },
	coldFiles: { id: 'file-cold', input: 'file', boundary: 'cold-process', concurrency: 1 },
	warmMemory: { id: 'memory-warm', input: 'memory', boundary: 'warm-session', concurrency: 1 },
	batchFiles: { id: 'file-batch', input: 'file', boundary: 'batch', concurrency: 1 },
	concurrentFiles: { id: 'file-batch-4', input: 'file', boundary: 'batch', concurrency: 4 },
	visiblePage: { id: 'view-last-page', input: 'file', boundary: 'visible-page', concurrency: 1 },
} as const satisfies Record<string, BenchmarkProfile>;

const operationIds = new Set(capabilities.operations.map(({ id }) => id));
const corpus = (document: RenderDocumentId, sourceCount = 1, uniqueSources = true) => ({
	document, seed: 163901, sourceCount, uniqueSources,
});
const renderingOracles = ['page-geometry', 'raster', 'text'] as const;
const pageOracles = ['page-geometry', 'page-order', 'text'] as const;
const mergeTraits = ['mixed-boxes', 'rotation', 'links', 'forms'] as const;

function register(workload: Omit<BenchmarkWorkload, 'version'>): BenchmarkWorkload {
	if (!operationIds.has(workload.operation)) throw new Error(`Unknown benchmark operation: ${workload.operation}`);
	return { ...workload, version: 1 };
}

const singlePageDocuments = new Set<RenderDocumentId>(['invoice', 'label', 'media', 'resume', 'ticket', 'receipt', 'statement']);
const renderWorkloads = (Object.keys(documents.documents) as RenderDocumentId[]).map((document) => register({
	id: `render-${document}`, operation: 'render', profile: BENCHMARK_PROFILES.coldMemory,
	corpus: { ...corpus(document), renderLayoutVersion: 2 },
	semantics: {
		oracles: renderingOracles,
		...(singlePageDocuments.has(document) ? {
			outputPageCount: 1,
			rasterTolerance: { dpi: 96, maxMeanLumaDifference: 5, maxPixelsOver16Ratio: 0.05 },
		} : {}),
	},
}));

const previewWorkloads = previewDocuments.map(document => register({
	id: `render-${document}`, operation: 'render', profile: BENCHMARK_PROFILES.coldMemory,
	corpus: corpus(document),
	semantics: {
		oracles: renderingOracles, outputPageCount: 1,
		rasterTolerance: { dpi: 96, maxMeanLumaDifference: 5, maxPixelsOver16Ratio: 0.05 },
	},
}));

const mergeWorkloads = [10, 1000, 150000].flatMap((sourceCount) =>
	[true, false].flatMap((uniqueSources) =>
		[BENCHMARK_PROFILES.warmMemory, BENCHMARK_PROFILES.batchFiles].map((profile) => register({
			id: `merge-${sourceCount}-${uniqueSources ? 'distinct' : 'repeated'}-${profile.input}`,
			operation: profile.input === 'file' ? 'mergeFiles' : 'merge', profile,
			corpus: { ...corpus('label', sourceCount, uniqueSources), pdfTraits: mergeTraits },
			semantics: { oracles: [...pageOracles, 'links', 'forms'], outputPageCount: sourceCount },
		})),
	),
);

const merge200000DistinctFile = register({
	id: 'merge-200000-distinct-file', operation: 'mergeFiles', profile: BENCHMARK_PROFILES.batchFiles,
	corpus: { ...corpus('label', 200000), pdfTraits: mergeTraits },
	semantics: { oracles: [...pageOracles, 'links', 'forms'], outputPageCount: 200000 },
});

const repeatedLabel = {
	corpus: corpus('label', 1, false),
	semantics: { oracles: pageOracles, outputPageCount: 400000, repeatCount: 400000 },
};

export const orderedMergeWorkloads = [10, 2, 64, 100].flatMap((sourceCount) =>
	[BENCHMARK_PROFILES.coldMemory, BENCHMARK_PROFILES.coldFiles]
		.filter(({ input }) => sourceCount <= (input === 'file' ? jobSchema.properties.filePaths : jobSchema.properties.inputsBase64).maxItems)
		.map((profile) => register({
			id: `merge-${sourceCount}-ordered-${profile.input}`,
			operation: profile.input === 'file' ? 'mergeFiles' : 'merge', profile,
			corpus: { ...corpus('label', sourceCount), pdfTraits: ['mixed-boxes'] },
			semantics: { oracles: pageOracles, outputPageCount: sourceCount },
		})),
);

export const orderedMemoryMergeWorkloads = orderedMergeWorkloads.filter(({ profile }) => profile.input === 'memory');

export function orderedMemoryMerge(id: string): BenchmarkWorkload | undefined {
	return orderedMemoryMergeWorkloads.find(workload => workload.id === id);
}

export const BENCHMARK_WORKLOADS: readonly BenchmarkWorkload[] = [
	...renderWorkloads, ...previewWorkloads,
	...mergeWorkloads, merge200000DistinctFile,
	...orderedMergeWorkloads,
	register({ id: 'merge-10-ordered-memory-warm', operation: 'merge', profile: BENCHMARK_PROFILES.warmMemory,
		corpus: { ...corpus('label', 10), pdfTraits: ['mixed-boxes'] },
		semantics: { oracles: ['page-geometry', 'page-order', 'text'], outputPageCount: 10 } }),
	register({ id: 'render-batch-invoices', operation: 'renderBatch', profile: BENCHMARK_PROFILES.concurrentFiles,
		corpus: corpus('invoice', 100), semantics: { oracles: renderingOracles, outputPageCount: 100 } }),
	register({ id: 'split-report', operation: 'split', profile: BENCHMARK_PROFILES.batchFiles,
		corpus: corpus('report'), semantics: { oracles: pageOracles } }),
	register({ id: 'select-report-pages', operation: 'arrangePages', profile: BENCHMARK_PROFILES.warmMemory,
		corpus: corpus('report'), semantics: { oracles: pageOracles, pages: [3, 1, 3], outputPageCount: 3 } }),
	register({ id: 'compose-labels-two-up', operation: 'compose', profile: BENCHMARK_PROFILES.batchFiles,
		corpus: corpus('label', 10), semantics: { oracles: [...pageOracles, 'raster'], layout: 'two-up', outputPageCount: 5 } }),
	register({ id: 'inspect-report', operation: 'inspect', profile: BENCHMARK_PROFILES.warmMemory,
		corpus: corpus('report'), semantics: { oracles: ['metadata', 'page-geometry'] } }),
	register({ id: 'sign-fixture', operation: 'signPdf', profile: BENCHMARK_PROFILES.coldMemory,
		corpus: corpus('invoice'), semantics: { oracles: ['signatures'], signatureTrust: 'fixture-only' } }),
	register({ id: 'verify-fixture', operation: 'verifySignatures', profile: BENCHMARK_PROFILES.coldMemory,
		corpus: { ...corpus('invoice'), pdfTraits: ['signed'] }, semantics: { oracles: ['signatures'], signatureTrust: 'fixture-only' } }),
	register({ id: 'repeat-label-400000', operation: 'repeat', profile: BENCHMARK_PROFILES.batchFiles, ...repeatedLabel }),
	register({ id: 'view-page-400000', operation: 'repeat', profile: BENCHMARK_PROFILES.visiblePage,
		...repeatedLabel, semantics: { ...repeatedLabel.semantics, pages: [400000] } }),
];
