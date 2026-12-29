import { expect, test } from 'bun:test';
import compatibility from '../../../releases/compatibility.json';
import distribution from '../../../releases/distribution.json';
import components from '../../../releases/components.json';
import state from '../../../releases/state.json';
import { projectChannel } from '../distribution-channels.service.ts';
import { resolvePackageDistributions } from '../downloads.registry.ts';
import { collectDownloadSnapshot } from '../downloads.service.ts';
import { parseDownloadSnapshot } from '../downloads-query.service.ts';

const now = new Date('2026-03-05T00:00:00Z');
const release = { releasedVersion: '0.14.1', releasedCommit: 'a'.repeat(40) };
const descriptor = { ...distribution.secondaryChannels.jsr, setup: 'complete', authorized: true };
const identity = {
	channel: 'jsr', packageName: descriptor.packageName, component: 'ts',
	version: release.releasedVersion, commit: release.releasedCommit,
	archiveSha256: 'b'.repeat(64), inventorySha256: 'c'.repeat(64),
};
const observation = { ...identity, retrievedAt: now.toISOString(), status: 'published', metadataSha256: 'd'.repeat(64) };
const consumer = { ...identity, status: 'passed', pdfSha256: 'e'.repeat(64) };
const receipt = { candidate: identity, observation, consumer };
const project = (evidence: unknown) => projectChannel('jsr', descriptor, release, evidence, now);

test('adding channel plans preserves every primary identity, install command and package count', () => {
	const { secondaryChannels, ...legacy } = distribution;
	const before = resolvePackageDistributions(undefined, { components, distribution: legacy, state, compatibility });
	const after = resolvePackageDistributions();
	expect(before).toEqual(after.map(({ secondaryChannels: _, ...rest }) => rest));
	const planned = after.flatMap(row => row.secondaryChannels ?? []);
	expect(planned).toHaveLength(Object.keys(secondaryChannels).length);
	expect(planned.every(row => ['planned', 'deferred'].includes(row.status) && row.version === null && !row.url && !row.docsUrl)).toBe(true);
	expect(planned.find(row => row.id === 'github-packages')?.status).toBe('deferred');
	expect(planned.find(row => row.id === 'jsr')?.targetVersion).toBe(state.components.ts.releasedVersion);
	expect(planned.find(row => row.id === 'conda-forge')?.targetVersion).toBe(state.components.python.releasedVersion);
});

test('public metadata alone is distinct from authorization, candidate and installed evidence', () => {
	expect(project(undefined).status).toBe('unknown');
	expect(project({ observation }).status).toBe('unknown');
	expect(project({ observation: { ...observation, status: 'absent' } }).status).toBe('absent');
	expect(projectChannel('jsr', { ...descriptor, authorized: false }, release, receipt, now).status).toBe('unknown');
	expect(projectChannel('jsr', { ...descriptor, setup: 'pending' }, release, receipt, now).status).toBe('unknown');
	expect(project(receipt)).toMatchObject({
		status: 'verified', version: release.releasedVersion, metric: { status: 'unsupported', downloads: null },
		url: 'https://jsr.io/@cartagogit/yampdf', docsUrl: 'https://jsr.io/@cartagogit/yampdf/doc',
	});
	expect(project({ ...receipt, observation: { ...observation, retrievedAt: '2026-03-01T00:00:00.000Z' } }))
		.toMatchObject({ status: 'stale', retrievedAt: '2026-03-01T00:00:00.000Z', version: release.releasedVersion, url: null, docsUrl: null });
});

test('each immutable identity must match verbatim at all three stages', () => {
	for (const part of ['candidate', 'observation', 'consumer'] as const) {
		for (const change of [{ component: 'php' }, { channel: 'github-packages' }, { packageName: '@CartagoGit/yampdf' },
			{ packageName: '@cartagogit%2fyampdf' }, { version: '0.14.0' }, { commit: 'e'.repeat(40) },
			{ archiveSha256: 'f'.repeat(64) }, { inventorySha256: '0'.repeat(64) }]) {
			expect(project({ ...receipt, [part]: { ...receipt[part], ...change } })).toMatchObject({ status: 'unknown', version: null, url: null });
		}
	}
	for (const change of [{ retrievedAt: 'infinite' }, { retrievedAt: '2026-03-06T00:00:00.000Z' }, { metadataSha256: null }]) {
		expect(project({ ...receipt, observation: { ...observation, ...change } }).status).toBe('unknown');
	}
	expect(project({ ...receipt, consumer: { ...consumer, pdfSha256: 'missing' } }).status).toBe('unknown');
});

test('conda build numbers distinguish artifacts without creating a new Python component version', () => {
	const conda = { ...distribution.secondaryChannels['conda-forge'], setup: 'complete', authorized: true };
	const fields = { channel: 'conda-forge', component: 'python', packageName: conda.packageName, build: conda.build };
	const proof = { candidate: { ...identity, ...fields }, observation: { ...observation, ...fields }, consumer: { ...consumer, ...fields } };
	expect(projectChannel('conda-forge', conda, release, proof, now).status).toBe('verified');
	expect(projectChannel('conda-forge', { ...conda, build: conda.build + 1 }, release, proof, now).status).toBe('unknown');
});

test('statistics snapshots cannot inject a verified channel or turn unsupported counts into zero', async () => {
	const item = resolvePackageDistributions().find(row => row.identity.componentId === 'python')!.identity;
	const packages = [{ ...item, secondaryChannels: [project(receipt)] }];
	const snapshot = await collectDownloadSnapshot(packages, { start: '2026-03-02', end: '2026-03-03' },
		{ now: () => now, fetch: async () => { throw new Error('unexpected network request'); }, projectReleaseIdentity: null });
	expect(snapshot.packages[0]?.secondaryChannels).toBeUndefined();
	expect(snapshot.observations.every(row => row.downloads === null)).toBe(true);
	expect(parseDownloadSnapshot(snapshot)).toEqual(snapshot);
	expect(parseDownloadSnapshot({ ...snapshot, packages })).toEqual(snapshot);
});
