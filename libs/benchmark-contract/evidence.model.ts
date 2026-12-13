import type { BENCHMARK_SCHEMA_VERSION, BenchmarkWorkload, CorpusReceipt } from './workload.model.ts';

export type AdapterSource =
	| { readonly kind: 'registry'; readonly registry: string; readonly archiveSha256: string }
	| { readonly kind: 'git-release'; readonly tag: string; readonly commit: string; readonly archiveSha256: string }
	| { readonly kind: 'candidate'; readonly commit: string; readonly archiveSha256: string };

export interface BenchmarkAdapter {
	readonly id: string;
	readonly implementation: string;
	readonly version: string;
	readonly language: string;
	readonly runtime: string;
	readonly engine: string | null;
	readonly source: AdapterSource;
	readonly install: readonly string[];
	readonly invocation: readonly string[];
	readonly sourceExample: string;
	readonly license: string;
	readonly installedBytes: number | null;
}

export interface MeasurementEnvironment {
	readonly operatingSystem: string;
	readonly architecture: string;
	readonly cpu: string;
	readonly toolchainSha256: string;
	readonly fontInventorySha256: string;
	readonly isolation: string;
	readonly corpusStorage: string;
	readonly profile: {
		readonly mode: 'cold' | 'warm' | 'batch';
		readonly fileCache: 'cold' | 'warm' | 'uncontrolled';
		readonly measure: 'operation' | 'first-visible-page';
		readonly concurrency: number;
		readonly wallLimitMs: number;
		readonly memoryLimitBytes: number;
		readonly warmups: number;
		readonly trials: number;
	};
}

interface OracleReceipt {
	readonly oracle: string;
	readonly outcome: 'pass' | 'fail' | 'unavailable';
	readonly evidenceSha256: string | null;
}

export type OracleObservation = OracleReceipt & (
	| { readonly kind: 'semantic' | 'signature' }
	| { readonly kind: 'visual'; readonly tolerances: { readonly maxChangedPixelFraction: number; readonly maxChannelDelta: number } }
);

export interface SampleMetrics {
	readonly wallMs: number;
	readonly startupMs: number | null;
	readonly firstOutputMs: number | null;
	readonly cpuMs: number | null;
	readonly processTreeMemoryBytes: number | null;
	readonly scratchBytes: number | null;
	readonly outputBytes: number | null;
}

interface SampleIdentity {
	readonly trial: number;
	readonly orderInTrial: number;
}

export type BenchmarkSample = SampleIdentity & (
	| { readonly status: 'valid'; readonly metrics: SampleMetrics; readonly outputSha256: string; readonly oracles: readonly OracleObservation[] }
	| { readonly status: 'invalid' | 'timed-out' | 'failed'; readonly wallMs: number | null; readonly reason: string; readonly oracles: readonly OracleObservation[] }
);

interface BenchmarkRunIdentity {
	readonly schemaVersion: typeof BENCHMARK_SCHEMA_VERSION;
	readonly generatedAt: string;
	readonly pairingSha256: string;
	readonly adapter: BenchmarkAdapter;
	readonly workload: BenchmarkWorkload;
	readonly corpus: CorpusReceipt;
	readonly environment: MeasurementEnvironment;
	readonly settings: Readonly<Record<string, string | number | boolean>>;
}

export type BenchmarkRun = BenchmarkRunIdentity & (
	| { readonly status: 'full'; readonly samples: readonly BenchmarkSample[] }
	| { readonly status: 'partial' | 'timed-out' | 'invalid'; readonly reason: string; readonly samples: readonly BenchmarkSample[] }
	| { readonly status: 'unsupported' | 'not-run'; readonly reason: string; readonly samples?: never }
);
