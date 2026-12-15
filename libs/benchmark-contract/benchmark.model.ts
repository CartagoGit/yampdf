import type capabilities from '../../product/yampdf/core/contract/capability.registry.json';

export type BenchmarkOperation = (typeof capabilities.operations)[number]['id'];
export type MeasurementBoundary = 'cold-process' | 'warm-session' | 'batch' | 'visible-page';
export type InputTransfer = 'memory' | 'file';
export type OutputOracle = 'page-geometry' | 'page-order' | 'raster' | 'text' | 'links' | 'forms' | 'signatures' | 'metadata';

export interface BenchmarkProfile {
	id: string;
	input: InputTransfer;
	boundary: MeasurementBoundary;
	concurrency: number;
}

export interface EvidenceIdentity {
	workloadDigest: string;
	inputDigest: string;
	semanticsDigest: string;
	profile: BenchmarkProfile;
	environment: {
		platform: string;
		architecture: string;
		cpu: string;
		logicalCpus: number;
		memoryBytes: number;
		toolboxDigest: string;
		resourcePolicyDigest: string;
	};
}

export interface BenchmarkParticipant {
	language: string;
	library: string;
	version: string;
	packageDigest: string;
	runtime: string;
	engine: string | null;
	source: 'public-release' | 'unreleased-candidate';
}

export interface BenchmarkSample {
	wallMs: number;
	cpuMs: number | null;
	peakProcessTreeBytes: number | null;
	scratchBytes: number | null;
	outputBytes: number;
	outputDigest: string;
	pair?: number;
	repetition?: number;
}

interface BenchmarkObservation {
	sample: BenchmarkSample;
	oracleReceiptDigest: string;
}

export type BenchmarkResult =
	| { status: 'measured'; observations: readonly BenchmarkObservation[]; failedAttempts: number }
	| { status: 'unsupported' | 'not-run' | 'timed-out' | 'failed'; reason: string }
	| { status: 'invalid-output'; reason: string; oracleReceiptDigest: string };

export interface BenchmarkEvidence {
	schemaVersion: 1;
	identity: EvidenceIdentity;
	participant: BenchmarkParticipant;
	result: BenchmarkResult;
}
