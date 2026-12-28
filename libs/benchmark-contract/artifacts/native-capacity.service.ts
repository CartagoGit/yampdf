import { lstat, readFile, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { workloadIdentity } from '../corpus.service.ts';
import { fileStressSourceCount, selectFileMergeStressWorkload } from '../pdf-corpus.service.ts';
import type { Sha256 } from './benchmark-artifacts.model.ts';
import { readBenchmarkFile } from './verify.service.ts';

const releaseTag = /^v\d+\.\d+\.\d+(?:-(?:alpha|beta)\.\d+)?$/u;
const commitHash = /^[a-f0-9]{40}$/u;
const sha256Hex = /^[a-f0-9]{64}$/u;
const namedSha256 = /^sha256:[a-f0-9]{64}$/u;
const platform = 'linux-x64-glibc';
const MAX_MANIFEST_BYTES = 64 * 1024;
const MAX_RECEIPT_BYTES = 64 * 1024;
export const NATIVE_CAPACITY_WORKLOADS = ['merge-150000-distinct-file', 'merge-150000-repeated-file', 'merge-200000-distinct-file'] as const;
export const NATIVE_CAPACITY_WORKFLOW = '.github/workflows/native-capacity.yml';

/** Expected identity comes from the independently verified release worker manifest. */
export interface NativeCapacityWorker {
	projectTag: string;
	revision: string;
	coreVersion: string;
	sha256: string;
	manifestDigest: string;
}

export interface NativeCapacityProject {
	tag: string;
	revision: string;
}

export interface NativeCapacityHostedRun {
	repository: string;
	revision: string;
	run: number;
	attempt: number;
}

function verifyProducer(value: unknown, hosted: NativeCapacityHostedRun | undefined) {
	const producer = object(value);
	const revision = text(producer.revision, commitHash);
	if (!hosted) {
		exact(producer.kind, 'local', 'local producer without an independently verified hosted run');
		return { kind: 'local' as const, revision };
	}
	exact(producer.kind, 'github-actions', 'hosted producer');
	exact(producer.workflow, NATIVE_CAPACITY_WORKFLOW, 'hosted workflow');
	exact(revision, hosted.revision, 'hosted source revision');
	const repository = text(hosted.repository, /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/u);
	exact(producer.repository, repository, 'hosted repository');
	if (!Number.isSafeInteger(hosted.run) || hosted.run < 1 || !Number.isSafeInteger(hosted.attempt) || hosted.attempt < 1) {
		throw new Error('Invalid independently verified native capacity run identity');
	}
	exact(producer.run, hosted.run, 'hosted run');
	exact(producer.attempt, hosted.attempt, 'hosted attempt');
	return { kind: 'github-actions' as const, workflow: NATIVE_CAPACITY_WORKFLOW, ...hosted, revision, repository };
}

export function selectNativeCapacityWorkloads(ids: readonly string[]) {
	const selected = NATIVE_CAPACITY_WORKLOADS.filter(id => ids.includes(id));
	const required = NATIVE_CAPACITY_WORKLOADS.slice(0, 2);
	if (selected.length !== ids.length || required.some(id => !selected.includes(id))) {
		throw new Error('Expected both 150000 native capacity workloads and, optionally, the 200000 distinct file workload');
	}
	return selected;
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

/** Reproject raw receipts using an externally verified project and worker identity. */
export async function readNativeCapacityArtifact(root: string, expected: {
	project: NativeCapacityProject;
	worker: NativeCapacityWorker;
	hosted?: NativeCapacityHostedRun;
}) {
	const canonicalRoot = await realpath(root);
	const manifestPath = join(canonicalRoot, 'manifest.json');
	const metadata = await lstat(manifestPath);
	if (!metadata.isFile() || await realpath(manifestPath) !== manifestPath || metadata.size > MAX_MANIFEST_BYTES) {
		throw new Error('Invalid native capacity manifest file');
	}
	const bytes = await readFile(manifestPath);
	if (bytes.byteLength !== metadata.size) throw new Error('Native capacity manifest changed during verification');
	const manifest = object(JSON.parse(bytes.toString('utf8')));
	exact(manifest.schemaVersion, 1, 'manifest schema');
	exact(manifest.kind, 'verified-native-capacity', 'manifest type');
	const project = object(manifest.project);
	exact(project.tag, text(expected.project.tag, releaseTag), 'project tag');
	exact(project.revision, text(expected.project.revision, commitHash), 'project revision');
	const producer = verifyProducer(manifest.producer, expected.hosted);
	const worker = object(manifest.worker);
	for (const field of ['projectTag', 'revision', 'coreVersion', 'sha256', 'manifestDigest'] as const) {
		exact(worker[field], expected.worker[field], `manifest worker ${field}`);
	}
	if (!Array.isArray(manifest.records) || manifest.records.length > NATIVE_CAPACITY_WORKLOADS.length) {
		throw new Error('Invalid native capacity record inventory');
	}
	const rows = manifest.records.map(value => {
		const row = object(value);
		const receipt = object(row.receipt);
		const workload = text(object(row.evidence).workload, /^merge-\d+-(?:distinct|repeated)-file$/u);
		const path = `${workload}.json`;
		exact(receipt.path, path, 'receipt path');
		const size = measurement(receipt.bytes, MAX_RECEIPT_BYTES);
		if (!Number.isSafeInteger(size)) throw new Error('Invalid native capacity receipt size');
		return { workload, receipt: { path, bytes: size, sha256: text(receipt.sha256, namedSha256) as Sha256 } };
	});
	selectNativeCapacityWorkloads(rows.map(row => row.workload));
	const records = await Promise.all(rows.map(async ({ workload, receipt }) => {
		const raw = await readBenchmarkFile(canonicalRoot, receipt);
		const evidence = projectNativeCapacityReceipt(JSON.parse(raw.toString('utf8')), expected.worker);
		exact(evidence.workload, workload, 'receipt workload');
		return { evidence, receipt };
	}));
	return { producer, records };
}
