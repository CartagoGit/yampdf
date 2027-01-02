export type Sha256 = `sha256:${string}`;
export type ParticipantId = 'yampdf' | 'pdf-lib' | 'pypdf' | 'weasyprint' | 'fpdi' | 'pdfbox';

export interface BenchmarkIdentity {
	readonly id: ParticipantId;
	/** Present in current plan records; omitted only in immutable schema-1 history. */
	readonly language?: 'javascript' | 'python' | 'php' | 'java';
	readonly version: string;
	readonly artifact: string;
	readonly sha256: Sha256;
	readonly source: 'public-registry' | 'public-release' | 'certified-candidate';
	readonly integrity?: string;
}

export interface PackagePin {
	readonly name: string;
	readonly version: string;
	readonly filename: string;
	readonly sha256: Sha256;
	readonly integrity: string;
}

export interface BenchmarkPlan {
	readonly schemaVersion: 1 | 2;
	readonly environment: 'hosted' | 'local';
	readonly profile: string;
	readonly workload: { readonly id: string; readonly version: number; readonly digest: Sha256; readonly semanticsDigest: Sha256 };
	/** Present in current plans; exact input bytes distinguish individual runs but not comparison slots. */
	readonly inputDigest?: Sha256;
	readonly participants: readonly BenchmarkIdentity[];
	readonly packageClosure: readonly PackagePin[];
	readonly toolbox: { readonly imageId: Sha256; readonly dockerfileSha256: Sha256; readonly platform: string };
	readonly runnerDigest: Sha256;
	readonly renderEngine?: { readonly version: string; readonly archiveSha256: Sha256; readonly executableSha256: Sha256 };
}

export interface BenchmarkFileReceipt {
	readonly path: string;
	readonly bytes: number;
	readonly sha256: Sha256;
}

export interface VerifiedBenchmarkRecord {
	readonly key: Sha256;
	/** Current manifest comparison-slot identity; absent in immutable schema-1 records. */
	readonly slotKey?: Sha256;
	readonly profile: string;
	readonly workloadId: string;
	readonly createdAt: string;
	readonly runId: string;
	readonly summary: BenchmarkFileReceipt;
	readonly files: readonly BenchmarkFileReceipt[];
	readonly plan: BenchmarkPlan;
}

export interface BenchmarkManifest {
	readonly schemaVersion: 1 | 2;
	readonly generatedAt: string;
	readonly current: Readonly<Record<string, Sha256>>;
	readonly records: readonly VerifiedBenchmarkRecord[];
}

export interface BenchmarkAttempt {
	readonly schemaVersion: 1 | 2;
	readonly attemptedAt: string;
	readonly profile: string;
	readonly workloadId: string;
	readonly planKey: Sha256;
	/** Present in current refresh receipts; schema-1 attempts retain workload linkage. */
	readonly slotKey?: Sha256;
	readonly status: 'measured' | 'unchanged' | 'failed' | 'awaiting-verification';
	readonly reason: string | null;
	readonly candidateVersion: string | null;
	readonly currentVersion: string | null;
}

export const EMPTY_BENCHMARK_MANIFEST: BenchmarkManifest = {
	schemaVersion: 2,
	generatedAt: '1970-01-01T00:00:00.000Z',
	current: {},
	records: [],
};
