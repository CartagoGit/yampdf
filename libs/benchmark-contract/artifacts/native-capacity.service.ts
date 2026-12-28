import { workloadIdentity } from '../corpus.service.ts';
import { fileStressSourceCount, selectFileMergeStressWorkload } from '../pdf-corpus.service.ts';

const releaseTag = /^v\d+\.\d+\.\d+(?:-(?:alpha|beta)\.\d+)?$/u;
const commitHash = /^[a-f0-9]{40}$/u;
const sha256Hex = /^[a-f0-9]{64}$/u;
const namedSha256 = /^sha256:[a-f0-9]{64}$/u;
const platform = 'linux-x64-glibc';

/** Expected identity comes from the independently verified release worker manifest. */
export interface NativeCapacityWorker {
	projectTag: string;
	revision: string;
	coreVersion: string;
	sha256: string;
	manifestDigest: string;
}

function object(value: unknown): Readonly<Record<string, unknown>> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid native capacity receipt section');
	return value as Readonly<Record<string, unknown>>;
}

function text(value: unknown, pattern: RegExp): string {
	if (typeof value !== 'string' || !pattern.test(value)) throw new Error('Invalid native capacity receipt identity');
	return value;
}

function measurement(value: unknown, maximum: number): number {
	if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > maximum) {
		throw new Error('Invalid native capacity measurement');
	}
	return value;
}

function exact(value: unknown, expected: unknown, field: string): void {
	if (value !== expected) throw new Error(`Native capacity receipt does not match ${field}`);
}

export function projectNativeCapacityReceipt(value: unknown, expected: NativeCapacityWorker) {
	const summary = object(value);
	exact(summary.schemaVersion, 1, 'schema');
	exact(summary.kind, 'native-file-stress', 'receipt type');
	exact(summary.workerSource, 'certified-project-release', 'certified worker source');
	exact(summary.status, 'validated', 'verification outcome');
	exact(summary.platform, platform, 'platform');
	exact(summary.requestedRelease, text(expected.projectTag, releaseTag), 'worker project release');
	const worker = object(summary.worker);
	const identity = {
		projectTag: text(worker.projectTag, releaseTag),
		revision: text(worker.revision, commitHash),
		coreVersion: text(worker.coreVersion, /^\d+\.\d+\.\d+(?:-(?:alpha|beta)\.\d+)?$/u),
		sha256: text(worker.sha256, namedSha256),
		manifestDigest: text(worker.manifestDigest, sha256Hex),
	};
	exact(worker.target, platform, 'worker target');
	exact(worker.filename, `yampdf-worker-${platform}`, 'worker filename');
	for (const field of Object.keys(identity) as (keyof NativeCapacityWorker)[]) exact(identity[field], expected[field], `worker ${field}`);

	const declaredWorkload = object(summary.workload);
	const workload = selectFileMergeStressWorkload(text(declaredWorkload.id, /^merge-\d+-(?:distinct|repeated)-file$/u));
	exact(declaredWorkload.version, workload.version, 'workload version');
	const corpus = object(summary.corpus);
	const fingerprints = workloadIdentity(workload);
	exact(corpus.workloadDigest, fingerprints.workloadDigest, 'workload digest');
	exact(corpus.semanticsDigest, fingerprints.semanticsDigest, 'semantics digest');
	const logicalInputs = fileStressSourceCount(workload);
	const physicalInputs = workload.corpus.uniqueSources ? logicalInputs : 1;
	exact(corpus.sourceCount, logicalInputs, 'logical source count');
	exact(corpus.physicalFileCount, physicalInputs, 'physical source count');

	const oracle = object(summary.oracle);
	exact(oracle.pagesVerified, logicalInputs, 'verified pages');
	const large = logicalInputs >= 150_000;
	exact(oracle.qpdfMode, large ? '--show-npages' : '--check', 'qpdf mode');
	exact(oracle.textMode, large ? 'pypdf-content-stream' : 'pypdf-content-stream-and-poppler', 'text oracle');
	if (large) exact(oracle.qpdfOutput, `${logicalInputs}\n`, 'independent qpdf page count');
	const retention = object(summary.artifactRetention);
	exact(retention.teardownVerified, true, 'container teardown');
	exact(retention.status, 'complete', 'artifact lifecycle');

	const resourcePolicy = object(summary.resourcePolicy);
	const timing = object(summary.workerTiming);
	const output = object(summary.output);
	const workerMemory = measurement(resourcePolicy.workerMemory, Number.MAX_SAFE_INTEGER);
	const oracleMemory = measurement(resourcePolicy.oracleMemory, Number.MAX_SAFE_INTEGER);
	const workerDeadline = measurement(resourcePolicy.workerDeadlineMs, Number.MAX_SAFE_INTEGER);
	const oracleDeadline = measurement(resourcePolicy.oracleTimeoutMs, Number.MAX_SAFE_INTEGER);
	return {
		worker: identity, workload: workload.id, platform,
		runId: text(summary.runId, /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u),
		createdAt: text(summary.createdAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u),
		toolboxImage: text(summary.toolboxImage, namedSha256),
		corpusSha256: text(corpus.corpusSha256, sha256Hex),
		outputSha256: text(output.sha256, sha256Hex),
		outputBytes: measurement(output.bytes, Number.MAX_SAFE_INTEGER),
		logicalInputs, physicalInputs, pagesVerified: logicalInputs,
		setupMilliseconds: measurement(summary.setupMs, Number.MAX_SAFE_INTEGER),
		workerMilliseconds: measurement(timing.workerMs, workerDeadline),
		oracleMilliseconds: measurement(oracle.verificationMs, oracleDeadline),
		workerPeakRssKiB: measurement(timing.workerPeakRssKiB, workerMemory / 1024),
		oraclePeakCgroupBytes: measurement(oracle.verificationPeakCgroupBytes, oracleMemory),
		resourcePolicy: { workerMemory, oracleMemory, workerDeadline, oracleDeadline, cpuCount: measurement(resourcePolicy.cpuCount, 64) },
		oracles: workload.semantics.oracles,
	};
}
