import type { CoreOperationCapability } from '../capabilities/capability.model.ts';

export const BENCHMARK_SCHEMA_VERSION = 1;

export interface PageShape {
	readonly widthPt: number;
	readonly heightPt: number;
	readonly rotation: 0 | 90 | 180 | 270;
	readonly cropInsetPt: number;
}

export type FixtureRecipe =
	| { readonly kind: 'html'; readonly assets: readonly string[] }
	| { readonly kind: 'pdf'; readonly seed: number; readonly documents: number; readonly pagesPerDocument: number; readonly distribution: 'distinct' | 'repeated'; readonly variant: 'plain' | 'mixed' }
	| { readonly kind: 'signature'; readonly assets: readonly string[] }
	| { readonly kind: 'derived'; readonly fromWorkload: string };

export type WorkloadExpectation =
	| { readonly kind: 'rendered'; readonly pageCount: number; readonly paperPt: readonly [number, number]; readonly features: readonly string[] }
	| { readonly kind: 'merged'; readonly pageCount: number; readonly preserveAnnotations: boolean; readonly preserveFormFields: boolean }
	| { readonly kind: 'split'; readonly ranges: readonly (readonly [number, number])[] }
	| { readonly kind: 'arranged'; readonly pages: readonly { readonly source: number; readonly rotateBy: number }[] }
	| { readonly kind: 'repeated'; readonly copies: number; readonly sourcePages: number; readonly order: 'sequential' }
	| { readonly kind: 'inspected'; readonly pageCount: number; readonly pageBox: 'effective' }
	| { readonly kind: 'composed'; readonly sheets: number; readonly paperPt: readonly [number, number]; readonly slots: readonly [number, number]; readonly gutterPt: number }
	| { readonly kind: 'signature'; readonly action: 'sign' | 'verify'; readonly signatureCount: number; readonly identity: 'synthetic' }
	| { readonly kind: 'viewed'; readonly pageCount: number; readonly visiblePage: number; readonly source: 'range' };

export interface BenchmarkWorkload {
	readonly id: string;
	readonly revision: number;
	readonly target: { readonly kind: 'sdk'; readonly operation: CoreOperationCapability['id'] } | { readonly kind: 'viewer' };
	readonly io: 'files' | 'memory' | 'range';
	readonly scale: 'smoke' | 'standard' | 'extended';
	readonly fixture: FixtureRecipe;
	readonly expectation: WorkloadExpectation;
	readonly oracle: 'semantic' | 'visual-and-semantic' | 'signature';
}

export interface CorpusReceipt {
	readonly schemaVersion: typeof BENCHMARK_SCHEMA_VERSION;
	readonly workloadId: string;
	readonly workloadRevision: number;
	readonly fixture: FixtureRecipe;
	readonly members: number;
	readonly bytes: number;
	readonly sha256: string;
}
