import { createHash } from 'node:crypto';
import { expect, test } from 'bun:test';
import type { DownloadSnapshot, PackageIdentity } from '../../../libs/package-downloads/downloads.model.ts';
import { collectDownloadSnapshot, detectCumulativeCounterResets, markSnapshotStale } from '../../../libs/package-downloads/downloads.service.ts';
import { githubReleaseAssetsUrl, githubReleaseUrl, npmRangeUrl, npmVersionsUrl, resolvePackageIdentities } from '../../../libs/package-downloads/downloads.registry.ts';
import { requestedWindow } from './downloads-collect.script.ts';

const npmIdentity: PackageIdentity = {
	componentId: 'ts', title: 'YamPdf TypeScript/JavaScript binding', registry: 'npm', packageName: 'yampdf',
	currentVersion: '0.11.4', knownVersions: ['0.11.3', '0.11.4'], published: true,
	registryUrl: 'https://www.npmjs.com/package/yampdf', releaseRepository: 'CartagoGit/yampdf',
	releaseTag: 'v0.21.1', releaseUrl: 'https://github.com/CartagoGit/yampdf/releases/tag/v0.21.1',
};
const notPublished: PackageIdentity = {
	...npmIdentity, componentId: 'python', title: 'YamPdf Python binding', registry: 'pypi', packageName: 'yampdf',
	currentVersion: '0.11.2', knownVersions: [], published: false,
};
const window = { start: '2026-12-10', end: '2026-12-12' };
const generatedAt = '2026-12-14T12:00:00.000Z';
const sha = (value: string) => createHash('sha256').update(value).digest('hex');

function stubFetch(responses: Readonly<Record<string, unknown | Error>>) {
	const calls: string[] = [];
	const fetch = async (input: string | URL | Request) => {
		const url = String(input);
		calls.push(url);
		const value = responses[url];
		if (value instanceof Error) return new Response(value.message, { status: 503 });
		if (value === undefined) return new Response('missing stub', { status: 404 });
		return Response.json(value);
	};
	return { fetch, calls };
}

function npmResponses(options: { days?: unknown[]; versions?: unknown[]; rangePackage?: string } = {}) {
	const packageName = options.rangePackage ?? 'yampdf';
	return {
		[npmRangeUrl(packageName, window.start, window.end)]: {
			package: packageName, start: window.start, end: window.end,
			downloads: options.days ?? [
				{ day: '2026-12-10', downloads: 4 },
				{ day: '2026-12-11', downloads: 0 },
			],
		},
		[npmVersionsUrl(packageName)]: {
			package: packageName,
			downloads: Object.fromEntries((options.versions ?? [{ version: '0.11.4', downloads: 2 }]).map((entry) => {
				const version = entry as { version: string; downloads: number };
				return [version.version, version.downloads];
			})),
		},
	};
}

test('resolves exact registry identity, release version, package links and canonical source keys', () => {
	const packages = resolvePackageIdentities('/unused', {
		components: { schemaVersion: 1, components: { ts: {
			title: 'TypeScript', path: 'sdk', kind: 'typescript', registry: 'npm', manifest: 'package.json', versionField: 'version', tagPrefix: 'ts/v', dependsOn: [], publishable: true, publicApi: [], contract: [], validations: [],
		} } } as never,
		state: { schemaVersion: 1, published: { ts: '0.11.4' }, components: { ts: { releasedVersion: '0.11.4', publishedVersion: '0.11.4' } }, lastRelease: { tag: 'v0.21.1' } } as never,
		distribution: { schemaVersion: 1, candidateFormats: { ts: { format: 'npm-archive' } } } as never,
		manifests: { 'package.json': { name: 'yampdf', repository: { url: 'git+https://github.com/CartagoGit/yampdf.git' } } },
	});
	expect(packages).toEqual([expect.objectContaining({
		componentId: 'ts', packageName: 'yampdf', registry: 'npm', currentVersion: '0.11.4',
		knownVersions: ['0.11.4'], published: true,
		registryUrl: 'https://www.npmjs.com/package/yampdf', releaseRepository: 'CartagoGit/yampdf',
		releaseTag: 'v0.21.1', releaseUrl: 'https://github.com/CartagoGit/yampdf/releases/tag/v0.21.1',
	})]);
	expect(resolvePackageIdentities().find(({ componentId }) => componentId === 'ts')).toMatchObject({
		packageName: 'yampdf', registry: 'npm', currentVersion: '0.11.4', published: true,
	});
});

test('collects daily npm data with explicit zero, absent days, provenance and separate seven-day version coverage', async () => {
	const stubs = stubFetch(npmResponses({ versions: [{ version: '0.11.4', downloads: 0 }] }));
	const snapshot = await collectDownloadSnapshot([npmIdentity], window, { fetch: stubs.fetch, now: () => new Date(generatedAt) });
	const daily = snapshot.observations.filter(({ level, registry }) => level === 'package' && registry === 'npm');
	expect(daily.map(({ status, downloads, start }) => [start, status, downloads])).toEqual([
		['2026-12-10', 'measured', 4], ['2026-12-11', 'reportable-zero', 0], ['2026-12-12', 'unreported', null],
	]);
	expect(daily[0]).toMatchObject({ registry: 'npm', unit: 'downloads', confirmedCompleteDays: ['2026-12-10'], provenance: {
		source: 'npm', url: npmRangeUrl('yampdf', window.start, window.end), responseSha256: sha(JSON.stringify({
			package: 'yampdf', start: window.start, end: window.end,
			downloads: [{ day: '2026-12-10', downloads: 4 }, { day: '2026-12-11', downloads: 0 }],
		})), retrievedAt: generatedAt,
	} });
	const versions = snapshot.observations.filter(({ level, registry }) => level === 'version' && registry === 'npm');
	expect(versions.map(({ version, status, downloads }) => [version, status, downloads])).toEqual([
		['0.11.4', 'reportable-zero', 0], ['0.11.3', 'unreported', null],
	]);
	expect(versions[0]?.coverage).toContain('partial');
	expect(snapshot).not.toHaveProperty('total');
	expect(stubs.calls).toEqual([
		npmRangeUrl('yampdf', window.start, window.end), npmVersionsUrl('yampdf'),
		githubReleaseUrl('CartagoGit/yampdf', 'v0.21.1'),
	]);
});

test('keeps registry totals and cumulative native release assets as separate observations', async () => {
	const releaseUrl = githubReleaseUrl('CartagoGit/yampdf', 'v0.21.1');
	const assetsUrl = githubReleaseAssetsUrl('CartagoGit/yampdf', 42, 1);
	const assets = [
		{ id: 1, name: 'yampdf-worker-linux-x64-glibc', download_count: 7 },
		{ id: 2, name: 'yampdf-worker-windows-arm64.exe', download_count: 0 },
		{ id: 3, name: 'SHA256SUMS', download_count: 99 },
	];
	const stubs = stubFetch({
		...npmResponses(),
		[releaseUrl]: { id: 42, tag_name: 'v0.21.1' },
		[assetsUrl]: assets,
	});
	const snapshot = await collectDownloadSnapshot([npmIdentity], window, { fetch: stubs.fetch, now: () => new Date(generatedAt) });
	const native = snapshot.observations.filter(({ level }) => level === 'native-asset');
	expect(native.map(({ assetName, status, downloads, interval, sourceReleaseTag }) => [assetName, status, downloads, interval, sourceReleaseTag])).toEqual([
		['yampdf-worker-linux-x64-glibc', 'measured', 7, 'cumulative', 'v0.21.1'],
		['yampdf-worker-windows-arm64.exe', 'reportable-zero', 0, 'cumulative', 'v0.21.1'],
	]);
	expect(native[0]?.note).toContain('must not be added');
	expect(native[0]?.provenance?.responseSha256).toBe(sha(JSON.stringify(assets)));
	expect(snapshot.observations.find(({ interval }) => interval === 'daily')?.registry).toBe('npm');
	expect(native.every(({ registry }) => registry === 'github')).toBe(true);
	// Non-worker release assets are not mislabeled as platform worker downloads.
	expect(snapshot.observations.some(({ assetName }) => assetName === 'SHA256SUMS')).toBe(false);
});

test('distinguishes unpublished packages, unavailable feeds, invalid identities and stale snapshots', async () => {
	const empty = await collectDownloadSnapshot([notPublished], window, { now: () => new Date(generatedAt) });
	expect(empty.observations[0]).toMatchObject({ status: 'not-yet-published', downloads: null });
	const unavailable = await collectDownloadSnapshot([npmIdentity], window, {
		fetch: stubFetch({ [npmRangeUrl('yampdf', window.start, window.end)]: new Error('offline') }).fetch,
		now: () => new Date(generatedAt),
	});
	expect(unavailable.observations[0]).toMatchObject({ status: 'unavailable', downloads: null });
	const malformed = await collectDownloadSnapshot([npmIdentity], window, {
		fetch: stubFetch({
			[npmRangeUrl('yampdf', window.start, window.end)]: { package: 'other', start: window.start, end: window.end, downloads: [] },
		}).fetch,
		now: () => new Date(generatedAt),
	});
	expect(malformed.observations[0]).toMatchObject({ status: 'unavailable', note: expect.stringContaining('identity') });
	const old: DownloadSnapshot = { schemaVersion: 1, generatedAt: '2026-12-01T00:00:00.000Z', requestedWindow: window, packages: [npmIdentity], observations: [
		{ componentId: 'ts', packageName: 'yampdf', version: null, level: 'package', assetName: null, registry: 'npm', status: 'measured', downloads: 9, unit: 'downloads', interval: 'daily', start: '2026-12-10', end: '2026-12-10', observedAt: '2026-12-01T00:00:00.000Z', completeThrough: '2026-12-10', confirmedCompleteDays: ['2026-12-10'], coverage: 'complete', provenance: null, note: null },
	] };
	expect(markSnapshotStale(old, new Date(generatedAt)).observations[0]).toMatchObject({ status: 'stale', downloads: 9 });
	expect(markSnapshotStale(old, new Date('2026-12-01T01:00:00Z')).observations[0]?.status).toBe('measured');
});

test('reports cumulative counter decreases without creating negative deltas or summing sources', () => {
	const base: DownloadSnapshot = { schemaVersion: 1, generatedAt, requestedWindow: window, packages: [npmIdentity], observations: [
		{ componentId: 'ts', packageName: 'yampdf', version: '0.11.4', level: 'native-asset', assetName: 'yampdf-worker-linux-x64-glibc', sourceReleaseTag: 'v0.21.1', registry: 'github', status: 'measured', downloads: 8, unit: 'downloads', interval: 'cumulative', start: null, end: null, observedAt: generatedAt, completeThrough: null, confirmedCompleteDays: [], coverage: 'lifetime', provenance: null, note: null },
		{ componentId: 'ts', packageName: 'yampdf', version: null, level: 'package', assetName: null, registry: 'npm', status: 'measured', downloads: 5, unit: 'downloads', interval: 'daily', start: window.start, end: window.start, observedAt: generatedAt, completeThrough: window.start, confirmedCompleteDays: [window.start], coverage: 'day', provenance: null, note: null },
	] };
	const latest: DownloadSnapshot = { ...base, generatedAt: '2026-12-15T12:00:00Z', observations: base.observations.map((item) => item.level === 'native-asset' ? { ...item, downloads: 2 } : item) };
	const result = detectCumulativeCounterResets(base, latest);
	expect(result.observations[0]).toMatchObject({ status: 'counter-reset', downloads: 2, counterReset: { previous: 8, current: 2 } });
	expect(result.observations[0]?.counterReset?.current).toBeGreaterThanOrEqual(0);
	expect(result.observations[1]?.status).toBe('measured');
	expect(result.observations).toHaveLength(2); // npm and GitHub remain separate source observations.
});

test('validates bounded UTC windows and provider URL identities', async () => {
	expect(requestedWindow(30, new Date('2026-12-14T12:00:00Z'))).toEqual({ start: '2026-11-14', end: '2026-12-13' });
	expect(() => requestedWindow(91)).toThrow('--days');
	expect(npmRangeUrl('a/b', '2026-01-01', '2026-01-02')).toContain('a%2Fb');
	expect(npmVersionsUrl('@scope/name')).toContain('@scope%2Fname');
	expect(githubReleaseUrl('owner/repo', 'v1.2.3')).toBe('https://api.github.com/repos/owner/repo/releases/tags/v1.2.3');
	expect(() => githubReleaseAssetsUrl('owner/repo', 42, 11)).toThrow(RangeError);
	await expect(collectDownloadSnapshot([], { start: '2026-02-31', end: '2026-03-01' })).rejects.toThrow('Invalid UTC');
});
