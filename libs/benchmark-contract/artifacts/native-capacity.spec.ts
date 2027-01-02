import { expect, test } from 'bun:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { workloadIdentity } from '../corpus.service.ts';
import { selectFileMergeStressWorkload } from '../pdf-corpus.service.ts';
import { NATIVE_CAPACITY_WORKFLOW, projectNativeCapacityReceipt, readNativeCapacityArtifact } from './native-capacity.service.ts';
import { sha256 } from './refresh.service.ts';

const worker = {
	projectTag: 'v0.52.0',
	revision: 'a'.repeat(40),
	coreVersion: '0.17.4',
	sha256: `sha256:${'b'.repeat(64)}`,
	manifestDigest: 'c'.repeat(64),
};

function receipt(id = 'merge-150000-distinct-file') {
	const workload = selectFileMergeStressWorkload(id);
	const logical = workload.corpus.sourceCount;
	const target = 'linux-x64-glibc';
	return {
		schemaVersion: 1, kind: 'native-file-stress', status: 'validated', workerSource: 'certified-project-release',
		platform: target, runId: '00000000-0000-0000-0000-000000000001', createdAt: '2026-12-28T17:56:03.735Z',
		requestedRelease: worker.projectTag, toolboxImage: `sha256:${'d'.repeat(64)}`, workload,
		worker: { ...worker, target, filename: `yampdf-worker-${target}` },
		corpus: { ...workloadIdentity(workload), sourceCount: logical, physicalFileCount: workload.corpus.uniqueSources ? logical : 1, corpusSha256: 'e'.repeat(64) },
		oracle: { pagesVerified: logical, qpdfMode: '--show-npages', qpdfOutput: `${logical}\n`, textMode: 'pypdf-content-stream',
			verificationMs: 129626, verificationPeakCgroupBytes: 618442752 },
		artifactRetention: { status: 'complete', teardownVerified: true },
		output: { sha256: 'f'.repeat(64), bytes: 208227532 },
		setupMs: 47479,
		workerTiming: { workerMs: 44805, workerPeakRssKiB: 70748 },
		resourcePolicy: { workerMemory: 1 << 30, oracleMemory: 2 ** 31, workerDeadlineMs: 600000, oracleTimeoutMs: 600000, cpuCount: 1 },
	};
}

test.each([
	['merge-150000-distinct-file', 150000, 150000],
	['merge-150000-repeated-file', 150000, 1],
	['merge-200000-distinct-file', 200000, 200000],
] as const)('projects exact native workload %s', (id, pages, sources) => {
	const projected = projectNativeCapacityReceipt(receipt(id), worker);
	expect(projected).toMatchObject({
		workload: id, pagesVerified: pages, logicalInputs: pages, physicalInputs: sources, worker,
		setupMilliseconds: 47479, workerMilliseconds: 44805, oracleMilliseconds: 129626,
	});
});

test('rejects a stale expected worker and an unverified runtime', () => {
	expect(() => projectNativeCapacityReceipt(receipt(), { ...worker, coreVersion: '0.17.5' })).toThrow('worker coreVersion');
	expect(() => projectNativeCapacityReceipt({ ...receipt(), workerSource: 'local-test-worker' }, worker)).toThrow('worker source');
	expect(() => projectNativeCapacityReceipt(null, worker)).toThrow('receipt section');
});

test('rejects incomplete cleanup, invalid counts and corrupt measurements', () => {
	const value = receipt();
	expect(() => projectNativeCapacityReceipt({ ...value, artifactRetention: { ...value.artifactRetention, status: 'pending' } }, worker)).toThrow('artifact lifecycle');
	expect(() => projectNativeCapacityReceipt({ ...value, oracle: { ...value.oracle, qpdfOutput: '149999\n' } }, worker)).toThrow('qpdf page count');
	expect(() => projectNativeCapacityReceipt({ ...value, corpus: { ...value.corpus, physicalFileCount: 1 } }, worker)).toThrow('physical source count');
	expect(() => projectNativeCapacityReceipt({ ...value, workerTiming: { ...value.workerTiming, workerMs: Infinity } }, worker)).toThrow('measurement');
});

test('reads only the exact complete pair and independently projects its raw receipts', async () => {
	const root = await mkdtemp(join(tmpdir(), 'yampdf-native-capacity-reader-'));
	const project = { tag: 'v0.53.1', revision: '4'.repeat(40) };
	try {
		const ids = ['merge-150000-distinct-file', 'merge-150000-repeated-file'];
		const records = await Promise.all(ids.map(async workload => {
			const path = `${workload}.json`;
			const bytes = Buffer.from(JSON.stringify(receipt(workload)));
			await writeFile(join(root, path), bytes);
			return { receipt: { path, bytes: bytes.byteLength, sha256: sha256(bytes) },
				evidence: { workload, pagesVerified: 10, workerMilliseconds: 1 } };
		}));
		const producer = { kind: 'local' as const, revision: '6'.repeat(40) };
		const manifest = { kind: 'verified-native-capacity', schemaVersion: 1, project, producer, worker, records };
		const path = join(root, 'manifest.json');
		await writeFile(path, JSON.stringify({ ...manifest, records: [records[0]] }));
		await expect(readNativeCapacityArtifact(root, { project, worker })).rejects.toThrow('both 150000');

		await writeFile(path, JSON.stringify(manifest));
		const loaded = await readNativeCapacityArtifact(root, { project, worker });
		expect(loaded.producer).toEqual(producer);
		expect(loaded.records.map(({ evidence }) => [evidence.pagesVerified, evidence.workerMilliseconds])).toEqual([[150000, 44805], [150000, 44805]]);
		await expect(readNativeCapacityArtifact(root, { project: { ...project, revision: '5'.repeat(40) }, worker })).rejects.toThrow('project revision');

		const hosted = { repository: 'CartagoGit/yampdf', revision: producer.revision, run: 42, attempt: 2 };
		await expect(readNativeCapacityArtifact(root, { project, worker, hosted })).rejects.toThrow('hosted producer');
		const claimed = { kind: 'github-actions' as const, workflow: NATIVE_CAPACITY_WORKFLOW, ...hosted };
		await writeFile(path, JSON.stringify({ ...manifest, producer: claimed }));
		await expect(readNativeCapacityArtifact(root, { project, worker })).rejects.toThrow('independently verified hosted run');
		await expect(readNativeCapacityArtifact(root, { project, worker, hosted: { ...hosted, attempt: 1 } })).rejects.toThrow('hosted attempt');
		expect((await readNativeCapacityArtifact(root, { project, worker, hosted })).producer).toEqual(claimed);

		const raw = Buffer.from(JSON.stringify({ ...receipt(ids[0]), setupMs: 11111 }));
		await writeFile(join(root, records[0]!.receipt.path), raw);
		await expect(readNativeCapacityArtifact(root, { project, worker, hosted })).rejects.toThrow('digest');
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});
