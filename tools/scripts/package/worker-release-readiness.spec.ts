import { expect, test } from 'bun:test';
import { nativePlatformTargets } from '../../../libs/native/platform-package.service.ts';
import { workerAssetFilename } from '../../../libs/native/worker-assets.service.ts';
import { awaitPythonWorkerRelease, remainingWorkerWait, pythonWorkerReleaseAssets } from './worker-release-readiness.service.ts';

const source = { tag: 'v0.46.0', commit: 'a'.repeat(40) };
const released = pythonWorkerReleaseAssets.map(name => ({ name, state: 'uploaded' }));
const manifest = {
	schemaVersion: 1, releaseTag: source.tag, revision: source.commit, coreVersion: '0.17.1',
	assets: nativePlatformTargets().map(({ id }) => ({
		target: id, filename: workerAssetFilename(id), bytes: 42, sha256: 'b'.repeat(64),
	})),
};

function scenario(assetObservations = [released], producerObservations = [[{ headSha: source.commit, status: 'in_progress' }]]) {
	let elapsed = 0;
	let reads = 0;
	let producerReads = 0;
	let manifestReads = 0;
	const sleeps: number[] = [];
	return {
		observation: {
			readRelease: () => ({ tagName: source.tag, isDraft: false, assets: assetObservations[Math.min(reads++, assetObservations.length - 1)]! }),
			readManifest: async () => { manifestReads++; return manifest; },
			readProducers: () => producerObservations[Math.min(producerReads++, producerObservations.length - 1)]!,
			now: () => elapsed,
			sleep: async (delay: number) => { sleeps.push(delay); elapsed += delay; },
		},
		calls: () => ({ reads, producerReads, manifestReads, sleeps }),
	};
}

test('reuses the attached manifest on the first attempt and legacy retries', async () => {
	const fixture = scenario();
	for (let attempt = 0; attempt < 2; attempt++) await awaitPythonWorkerRelease(source, fixture.observation);
	expect(fixture.calls()).toEqual({ reads: 2, producerReads: 0, manifestReads: 2, sleeps: [] });
});

test('awaits the exact active producer until the required assets are uploaded', async () => {
	const temporary = [released[0]!, { ...released[1]!, state: 'starter' }];
	const fixture = scenario([[], temporary, released]);
	await awaitPythonWorkerRelease(source, fixture.observation);
	expect(fixture.calls()).toEqual({ reads: 3, producerReads: 2, manifestReads: 2, sleeps: [30_000, 30_000] });
});

test('waits during a transient manifest download gap after GitHub lists the asset', async () => {
	const fixture = scenario();
	let attempts = 0;
	await awaitPythonWorkerRelease(source, {
		...fixture.observation,
		readManifest: async () => attempts++ === 0 ? null : manifest,
	});
	expect(attempts).toBe(2);
	expect(fixture.calls().sleeps).toEqual([30_000]);
});

test('stops waiting when the exact producer ends without the bundle', async () => {
	const fixture = scenario([[]], [[{ headSha: source.commit, status: 'completed' }]]);
	await expect(awaitPythonWorkerRelease(source, fixture.observation)).rejects.toThrow('no longer active');
	expect(fixture.calls().sleeps).toEqual([]);
});

test('rejects a producer for another commit and bounds time spent waiting', async () => {
	const unrelated = scenario([[]], [[{ headSha: 'b'.repeat(40), status: 'in_progress' }]]);
	await expect(awaitPythonWorkerRelease(source, unrelated.observation)).rejects.toThrow('certified commit');
	const timeout = scenario([[]]);
	await expect(awaitPythonWorkerRelease(source, timeout.observation, 45_000)).rejects.toThrow('Timed out');
	expect(timeout.calls().sleeps).toEqual([30_000, 15_000]);
});

test('rejects a wrong-source, duplicate, or draft worker bundle immediately', async () => {
	const fixture = scenario();
	const wrongManifest = { ...fixture.observation, readManifest: async () => ({ ...manifest, revision: 'c'.repeat(40) }) };
	await expect(awaitPythonWorkerRelease(source, wrongManifest)).rejects.toThrow('differs from the certified');
	const duplicate = scenario([[...released, released[1]!]]);
	await expect(awaitPythonWorkerRelease(source, duplicate.observation)).rejects.toThrow('Duplicate worker release asset');
	const draft = { ...fixture.observation, readRelease: () => ({ ...fixture.observation.readRelease(), isDraft: true }) };
	await expect(awaitPythonWorkerRelease(source, draft)).rejects.toThrow('exact published project release');
	expect(fixture.calls().sleeps).toEqual([]);
});

test('toolbox time consumes the original worker budget and cannot extend it', async () => {
	const start = 1_800_000_000_000;
	const budget = remainingWorkerWait(undefined, start);
	expect(budget).toBe(1_200_000);
	expect(remainingWorkerWait(String(start), start + 188_000)).toBe(budget - 188_000);
	for (const invalid of ['', 'NaN', '1e3', '-1', String(start + 1), '9999999999999999999']) {
		expect(() => remainingWorkerWait(invalid, start)).toThrow('Invalid worker wait start');
	}
	const waiting = scenario([[]]);
	const short = remainingWorkerWait(String(start), start + budget - 1_234);
	await expect(awaitPythonWorkerRelease(source, waiting.observation, short)).rejects.toThrow('Timed out');
	expect(waiting.calls().sleeps).toEqual([1_234]);
	const expired = remainingWorkerWait(String(start), start + budget + 1);
	expect(expired).toBe(0);
	const missing = scenario([[]]);
	await expect(awaitPythonWorkerRelease(source, missing.observation, expired)).rejects.toThrow('Timed out');
	expect(missing.calls().sleeps).toEqual([]);
	const ready = scenario();
	await awaitPythonWorkerRelease(source, ready.observation, expired);
	expect(ready.calls().manifestReads).toBe(1);
});
