export const BENCHMARK_EVIDENCE_STATES = [
	'full', 'partial', 'unsupported', 'not-run', 'missing', 'failed', 'timed-out', 'invalid',
] as const;

export type BenchmarkEvidenceState = (typeof BENCHMARK_EVIDENCE_STATES)[number];
export type BenchmarkFamily = 'render' | 'pdf-operation';
export type BenchmarkScale = 'smoke' | 'small' | 'medium' | 'large' | 'stress';
export type BenchmarkStorage = 'memory' | 'file-backed';

export interface SyntheticDistributions {
	readonly localeWeights?: Readonly<Record<'en' | 'es' | 'ar', number>>;
	readonly paragraphWords?: readonly [number, number];
	readonly lineItems?: readonly [number, number];
	readonly pageWidthJitterPt?: readonly [number, number];
	readonly pageHeightJitterPt?: readonly [number, number];
	readonly svgAssets?: readonly [number, number];
	readonly rasterAssets?: readonly [number, number];
	readonly pageRotations?: Readonly<Record<'0' | '90' | '180' | '270', number>>;
	readonly links?: readonly [number, number];
	readonly formFields?: readonly [number, number];
	readonly pageBreakEvery?: number;
	readonly fontFamilies?: readonly string[];
}

export interface SyntheticOperationSettings {
	readonly ranges?: readonly { readonly startPage: number; readonly endPage: number }[];
	readonly selections?: readonly { readonly sourcePage: number; readonly outputRotation: 0 | 90 | 180 | 270 }[];
	readonly sheet?: { readonly widthPt: number; readonly heightPt: number; readonly columns: number; readonly rows: number; readonly marginPt: number; readonly gapPt: number };
	readonly signature?: { readonly signerAlias: 'synthetic-benchmark-signer'; readonly trustedRootLabel: 'synthetic-benchmark-root' };
}

export interface SyntheticCorpusSpec {
	readonly generator: 'yampdf-synthetic-v1';
	readonly profile: 'invoice' | 'labels' | 'report' | 'rtl-document' | 'asset-document' | 'page-break-document'
		| 'distinct-pdfs' | 'repeated-pdf' | 'pdf-page-set' | 'authorized-signature-fixture';
	readonly seed: number;
	readonly recordCount: number;
	readonly sourceDocumentCount?: number;
	readonly repeatCount?: number;
	readonly operationSettings?: SyntheticOperationSettings;
	readonly dimensions: {
		readonly pageWidthPt: number;
		readonly pageHeightPt: number;
		readonly recordsPerPage: number;
	};
	readonly distributions: SyntheticDistributions;
	readonly layoutRequirements: readonly string[];
}

export interface WorkloadSemanticContract {
	/** Stable key shared only when both adapters are expected to preserve the same observable semantics. */
	readonly key: string;
	readonly requirements: readonly string[];
	readonly intentionalDifferences: readonly string[];
	readonly visualTolerance: {
		readonly method: 'none' | 'pixel-threshold' | 'geometry-and-text';
		readonly description: string;
	};
}

export interface BenchmarkWorkload {
	readonly id: string;
	readonly revision: number;
	readonly title: string;
	readonly family: BenchmarkFamily;
	readonly operationId: string;
	readonly scale: BenchmarkScale;
	readonly storage: BenchmarkStorage;
	readonly profiles: readonly BenchmarkProfileId[];
	readonly corpus: SyntheticCorpusSpec;
	/** SHA-256 of the canonical synthetic generation recipe, not generated PDF bytes. */
	readonly recipeSha256: string;
	readonly semantics: WorkloadSemanticContract;
	/** Exact aggregate page count, or null until real rendering materializes the layout. */
	readonly expectedOutputPages: number | null;
}

export const BENCHMARK_PROFILE_IDS = ['generation', 'cold-first-output', 'batch', 'warm-end-to-end', 'concurrency', 'lazy-view'] as const;
export type BenchmarkProfileId = (typeof BENCHMARK_PROFILE_IDS)[number];

export interface BenchmarkEnvironment {
	readonly os: string;
	readonly architecture: string;
	readonly kernel: string;
	readonly hostCpu: string;
	readonly hostProfileId: string;
	readonly resourceLimits: {
		readonly cpuCount: number;
		readonly memoryBytes: number;
		readonly timeoutMs: number;
	};
}

export interface BenchmarkRunIdentity {
	readonly workloadId: string;
	readonly workloadRevision: number;
	readonly recipeSha256: string;
	/** Digest of the exact materialized input files plus shared semantic configuration. */
	readonly inputManifestSha256: string;
	readonly semanticsKey: string;
	readonly profileId: BenchmarkProfileId;
	readonly environment: BenchmarkEnvironment;
}

export interface BenchmarkAdapterStack {
	readonly library: string;
	readonly packageRef: string;
	readonly packageVersion: string;
	readonly source: { readonly kind: 'published-release' | 'exact-candidate'; readonly reference: string };
	readonly runtime: string;
	readonly runtimeVersion: string;
	readonly renderer?: string;
	readonly rendererVersion?: string;
	readonly prerequisites: readonly string[];
	readonly publicApiExample: string;
	readonly reproductionCommand: string;
	readonly installFootprintBytes: number | null;
	readonly license: { readonly spdxId: string | null; readonly evidenceReference: string };
	readonly eligiblePlatforms: readonly string[];
}

export type WorkloadOutcome =
	| { readonly state: 'full'; readonly verifiedSemanticsKey: string; readonly outputManifestSha256: string }
	| { readonly state: 'partial'; readonly verifiedSemanticsKey: string; readonly outputManifestSha256: string; readonly omittedCapabilities: readonly string[] }
	| { readonly state: 'unsupported'; readonly reason: string }
	| { readonly state: 'not-run'; readonly reason: string }
	| { readonly state: 'missing'; readonly reason: string }
	| { readonly state: 'failed'; readonly reason: string }
	| { readonly state: 'timed-out'; readonly timeoutMs: number }
	| { readonly state: 'invalid'; readonly reason: string; readonly outputSha256?: string }

export interface SyntheticReportFixture {
	readonly evidenceKind: 'synthetic-fixture';
	readonly notice: 'This fixture is contract test data, not a measured benchmark result.';
	readonly outcome: WorkloadOutcome;
	readonly recordedWorkload: Pick<BenchmarkRunIdentity, 'workloadId' | 'workloadRevision' | 'recipeSha256' | 'semanticsKey'>;
}

export interface MeasuredObservation {
	readonly evidenceKind: 'measured-observation';
	readonly rawSamples: readonly {
		readonly sequence: number;
		readonly elapsedNanoseconds: number;
		readonly cpuNanoseconds: number | null;
		readonly processTreePeakBytes: number | null;
	}[];
	readonly outcome: WorkloadOutcome;
	readonly run: BenchmarkRunIdentity;
	readonly adapter: BenchmarkAdapterStack;
}
