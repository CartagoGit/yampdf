import { createHash } from 'node:crypto';
import { expect, test } from 'bun:test';
import type { DownloadSnapshot, PackageIdentity } from '../../../libs/package-downloads/downloads.model.ts';
import { collectDownloadSnapshot, detectCumulativeCounterResets, markSnapshotStale, mergeDownloadSnapshots } from '../../../libs/package-downloads/downloads.service.ts';
import { CANONICAL_RELEASE_REPOSITORY, githubReleaseAssetsUrl, githubReleaseUrl, npmRangeUrl, npmVersionsUrl, resolvePackageIdentities } from '../../../libs/package-downloads/downloads.registry.ts';
import { parseDownloadSnapshot } from '../../../libs/package-downloads/downloads-query.service.ts';
import { requestedWindow } from './downloads-collect.script.ts';
import state from '../../../releases/state.json';

const npmIdentity: PackageIdentity = {
	componentId: 'ts', title: 'YamPdf TypeScript/JavaScript binding', registry: 'npm', packageName: 'yampdf',
	currentVersion: '0.11.4', releasedVersion: '0.11.4', knownVersions: ['0.11.3', '0.11.4'], published: true,
	registryUrl: 'https://www.npmjs.com/package/yampdf', projectReleaseTag: 'v0.21.1',
	projectReleaseCommit: '5c6526ad932e0bb0ad0beba79cd000773b83c244',
	projectReleaseIdentitySource: 'verified-npm-publication',
	releaseUrl: 'https://github.com/CartagoGit/yampdf/releases/tag/v0.21.1',
};
const notPublished: PackageIdentity = {
	...npmIdentity, componentId: 'python', title: 'YamPdf Python binding', registry: 'pypi', packageName: 'yampdf',
	currentVersion: null, releasedVersion: '0.11.2', knownVersions: [], published: false,
};
const window = { start: '2026-12-10', end: '2026-12-12' };
const generatedAt = '2026-12-14T12:00:00.000Z';
const verifiedRelease = { tag: 'v0.21.1', commit: npmIdentity.projectReleaseCommit as string, source: 'verified-npm-publication' as const };
const sha = (value: string) => createHash('sha256').update(value).digest('hex');

function stubFetch(responses: Readonly<Record<string, unknown | Error>>) {
	const calls: string[] = [];
	const fetch = async (input: string | URL | Request) => {
		const url = String(input);
		calls.push(url);
		const value = responses[url];
		if (value instanceof Error) return new Response(value.message, { status: 503 });
		if (value === undefined) return new Response('missing stub', { status: 404 });
		if (value instanceof Response) return value;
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

test('resolves verified npm publication separately from Git releases and binds canonical project provenance', () => {
	const commit = npmIdentity.projectReleaseCommit as string;
	const packages = resolvePackageIdentities('/unused', {
		components: { schemaVersion: 1, components: { ts: {
			title: 'TypeScript', path: 'sdk', kind: 'typescript', registry: 'npm', manifest: 'package.json', versionField: 'version', tagPrefix: 'ts/v', dependsOn: [], publishable: true, publicApi: [], contract: [], validations: [],
		} } } as never,
		state: {
			schemaVersion: 1, versions: { ts: '0.11.4' }, published: { ts: '0.11.4' },
			components: { ts: { releasedVersion: '0.11.4', releasedCommit: commit, publishedVersion: '0.11.4' } },
			lastRelease: { tag: 'v0.21.1', revision: commit },
			publicationReceipts: { ts: { registry: 'npm', package: 'yampdf', version: '0.11.4', componentTag: 'ts/v0.11.4', projectTag: 'v0.21.1', commit, sha256: 'b'.repeat(64) } },
		} as never,
		distribution: { schemaVersion: 1, candidateFormats: { ts: { format: 'npm-archive' } } } as never,
		manifests: { 'package.json': { name: 'yampdf', repository: { url: 'git+https://github.com/CartagoGit/yampdf.git' } } },
	});
	expect(packages).toEqual([expect.objectContaining({
		componentId: 'ts', packageName: 'yampdf', registry: 'npm', currentVersion: '0.11.4', releasedVersion: '0.11.4',
		knownVersions: ['0.11.4'], published: true,
		registryUrl: 'https://www.npmjs.com/package/yampdf', projectReleaseTag: 'v0.21.1', projectReleaseCommit: commit,
		projectReleaseIdentitySource: 'verified-npm-publication', releaseUrl: 'https://github.com/CartagoGit/yampdf/releases/tag/v0.21.1',
	})]);
	const npmReceipt = state.publicationReceipts.ts;
	const liveTypescript = resolvePackageIdentities().find(({ componentId }) => componentId === 'ts');
	expect(liveTypescript).toMatchObject({
		packageName: 'yampdf', registry: 'npm', currentVersion: npmReceipt?.version ?? null, published: Boolean(npmReceipt?.version),
	});
	const gitOnly = resolvePackageIdentities('/unused', {
		components: { schemaVersion: 1, components: { ts: {
			title: 'TypeScript', path: 'sdk', kind: 'typescript', registry: 'npm', manifest: 'package.json', versionField: 'version', tagPrefix: 'ts/v', dependsOn: [], publishable: true, publicApi: [], contract: [], validations: [],
		} } } as never,
		state: {
			schemaVersion: 1, versions: { ts: '0.11.4' }, published: {},
			components: { ts: { releasedVersion: '0.11.4', releasedCommit: commit, publishedVersion: null } },
			lastRelease: { tag: 'v0.21.1', revision: commit }, publicationReceipts: {},
		} as never,
		distribution: { schemaVersion: 1, candidateFormats: { ts: { format: 'npm-archive' } } } as never,
		manifests: { 'package.json': { name: 'yampdf', repository: { url: 'https://github.com/CartagoGit/yampdf.git' } } },
	});
	expect(gitOnly[0]).toMatchObject({ currentVersion: null, releasedVersion: '0.11.4', published: false, knownVersions: [] });
	expect(() => resolvePackageIdentities('/unused', {
		components: { schemaVersion: 1, components: { ts: {
			title: 'TypeScript', path: 'sdk', kind: 'typescript', registry: 'npm', manifest: 'package.json', versionField: 'version', tagPrefix: 'ts/v', dependsOn: [], publishable: true, publicApi: [], contract: [], validations: [],
		} } } as never,
		state: {
			schemaVersion: 1, versions: { ts: '0.11.4' }, published: {},
			components: { ts: { releasedVersion: '0.11.4', releasedCommit: commit, publishedVersion: null } },
			lastRelease: { tag: 'v0.21.1', revision: commit }, publicationReceipts: {},
		} as never,
		distribution: { schemaVersion: 1, candidateFormats: { ts: { format: 'npm-archive' } } } as never,
		manifests: { 'package.json': { name: 'yampdf', repository: { url: 'https://github.com/attacker/other.git' } } },
	})).toThrow(`repository must be ${CANONICAL_RELEASE_REPOSITORY}`);
});

test('uses the project tag recorded by the published npm receipt when it predates the latest Git release', async () => {
	const receiptCommit = 'a'.repeat(40);
	const packages = resolvePackageIdentities('/unused', {
		components: { schemaVersion: 1, components: { ts: {
			title: 'TypeScript', path: 'sdk', kind: 'typescript', registry: 'npm', manifest: 'package.json', versionField: 'version', tagPrefix: 'ts/v', dependsOn: [], publishable: true, publicApi: [], contract: [], validations: [],
		} } } as never,
		state: {
			schemaVersion: 1, versions: { ts: '0.11.4' }, published: { ts: '0.11.4' },
			components: { ts: { releasedVersion: '0.11.4', releasedCommit: receiptCommit, publishedVersion: '0.11.4' } },
			lastRelease: { tag: 'v0.22.0', revision: 'c'.repeat(40) },
			publicationReceipts: { ts: { registry: 'npm', package: 'yampdf', version: '0.11.4', componentTag: 'ts/v0.11.4', projectTag: 'v0.20.1', commit: receiptCommit, sha256: 'b'.repeat(64) } },
		} as never,
		distribution: { schemaVersion: 1, candidateFormats: { ts: { format: 'npm-archive' } } } as never,
		manifests: { 'package.json': { name: 'yampdf', repository: { url: 'https://github.com/CartagoGit/yampdf.git' } } },
	});
	expect(packages[0]).toMatchObject({
		projectReleaseTag: 'v0.20.1', projectReleaseCommit: receiptCommit,
		projectReleaseIdentitySource: 'verified-npm-publication',
		releaseUrl: 'https://github.com/CartagoGit/yampdf/releases/tag/v0.20.1',
	});
	const releaseUrl = githubReleaseUrl('v0.20.1');
	const stubs = stubFetch({
		[releaseUrl]: { id: 21, tag_name: 'v0.20.1', html_url: 'https://github.com/CartagoGit/yampdf/releases/tag/v0.20.1', draft: false, prerelease: false, published_at: '2026-12-13T23:59:59Z' },
		[githubReleaseAssetsUrl(21, 1)]: [],
	});
	await collectDownloadSnapshot(packages, window, {
		fetch: stubs.fetch, now: () => new Date(generatedAt),
		projectReleaseIdentity: {
			tag: packages[0]!.projectReleaseTag!, commit: packages[0]!.projectReleaseCommit!, source: packages[0]!.projectReleaseIdentitySource!,
		},
	});
	expect(stubs.calls).toContain(releaseUrl);
	expect(stubs.calls.some((url) => url.includes('/v0.22.0'))).toBe(false);
});

test('collects daily npm data with explicit zero, absent days, provenance and separate seven-day version coverage', async () => {
	const stubs = stubFetch(npmResponses({ versions: [{ version: '0.11.4', downloads: 0 }] }));
	const snapshot = await collectDownloadSnapshot([npmIdentity], window, { fetch: stubs.fetch, now: () => new Date(generatedAt), projectReleaseIdentity: verifiedRelease });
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
		githubReleaseUrl('v0.21.1'),
	]);
});

test('npm statistics 404 remains unreported for a verified publication', async () => {
	const rangeUrl = npmRangeUrl('yampdf', window.start, window.end);
	const versionsUrl = npmVersionsUrl('yampdf');
	const releaseUrl = githubReleaseUrl('v0.21.1');
	const stubs = stubFetch({
		[rangeUrl]: new Response('', { status: 404 }),
		[versionsUrl]: new Response('', { status: 404 }),
		[releaseUrl]: { id: 42, tag_name: 'v0.21.1', html_url: 'https://github.com/CartagoGit/yampdf/releases/tag/v0.21.1', draft: false, prerelease: true, published_at: '2026-12-13T23:59:59Z' },
		[githubReleaseAssetsUrl(42, 1)]: [],
	});
	const snapshot = await collectDownloadSnapshot([npmIdentity], window, { fetch: stubs.fetch, now: () => new Date(generatedAt) });
	const daily = snapshot.observations.filter(({ registry, level }) => registry === 'npm' && level === 'package');
	expect(npmIdentity.published).toBe(true);
	expect(daily).toHaveLength(3);
	expect(daily.every(({ status, downloads, note }) => status === 'unreported' && downloads === null && note?.includes('not zero'))).toBe(true);
	expect(snapshot.observations.filter(({ registry, level }) => registry === 'npm' && level === 'version'))
		.toMatchObject([{ status: 'unreported', downloads: null, coverage: 'unavailable' }]);
});

test('keeps registry totals and cumulative native release assets as separate observations', async () => {
	const releaseUrl = githubReleaseUrl('v0.21.1');
	const assetsUrl = githubReleaseAssetsUrl(42, 1);
	const assets = [
		{ id: 1, name: 'yampdf-worker-linux-x64-glibc', download_count: 7 },
		{ id: 4, name: 'yampdf-worker-linux-x64-glibc.exe', download_count: 500 },
		{ id: 2, name: 'yampdf-worker-windows-arm64.exe', download_count: 0 },
		{ id: 3, name: 'SHA256SUMS', download_count: 99 },
	];
	const stubs = stubFetch({
		...npmResponses(),
		[releaseUrl]: {
			id: 42, tag_name: 'v0.21.1', html_url: 'https://github.com/CartagoGit/yampdf/releases/tag/v0.21.1',
			draft: false, prerelease: true, published_at: '2026-12-13T23:59:59Z',
		},
		[assetsUrl]: assets,
	});
	const snapshot = await collectDownloadSnapshot([npmIdentity], window, { fetch: stubs.fetch, now: () => new Date(generatedAt), projectReleaseIdentity: verifiedRelease });
	const native = snapshot.observations.filter(({ level }) => level === 'native-asset');
	expect(native.every(({ componentId, packageName, version }) => componentId === 'project' && packageName === null && version === null)).toBe(true);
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

test('rejects drafts, invalid public timestamps and nonmatching release identity before asset listing', async () => {
	const releaseUrl = githubReleaseUrl('v0.21.1');
	const expected = {
		id: 42, tag_name: 'v0.21.1', html_url: 'https://github.com/CartagoGit/yampdf/releases/tag/v0.21.1',
		draft: false, prerelease: false, published_at: '2026-12-13T23:59:59Z',
	};
	for (const invalid of [
		{ ...expected, draft: true },
		{ ...expected, published_at: 'not-a-date' },
		{ ...expected, published_at: 'yesterday' },
		{ ...expected, published_at: '2026-02-31T23:59:59Z' },
		{ ...expected, published_at: '2026-12-15T00:00:00Z' },
		{ ...expected, tag_name: 'v0.21.0' },
		{ ...expected, html_url: 'https://github.com/attacker/yampdf/releases/tag/v0.21.1' },
	]) {
		const stubs = stubFetch({ ...npmResponses(), [releaseUrl]: invalid });
		const snapshot = await collectDownloadSnapshot([npmIdentity], window, { fetch: stubs.fetch, now: () => new Date(generatedAt), projectReleaseIdentity: verifiedRelease });
		const releaseObservation = snapshot.observations.find(({ componentId, registry, level }) => componentId === 'project' && registry === 'github' && level === 'native-asset');
		expect(releaseObservation).toMatchObject({ status: 'unavailable', downloads: null });
		expect(stubs.calls).toContain(releaseUrl);
		expect(stubs.calls.some((url) => url.includes('/releases/42/assets'))).toBe(false);
	}
});

test('does not fetch an arbitrary release tag supplied by an untrusted package identity', async () => {
	const forged: PackageIdentity = { ...npmIdentity, projectReleaseTag: 'v99.99.99' };
	const stubs = stubFetch(npmResponses());
	const snapshot = await collectDownloadSnapshot([forged], window, { fetch: stubs.fetch, now: () => new Date(generatedAt) });
	expect(stubs.calls.some((url) => url.startsWith('https://api.github.com/'))).toBe(false);
	expect(snapshot.observations.find(({ componentId, registry }) => componentId === 'project' && registry === 'github'))
		.toMatchObject({ status: 'not-yet-published', downloads: null });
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
	expect(githubReleaseUrl('v1.2.3')).toBe('https://api.github.com/repos/CartagoGit/yampdf/releases/tags/v1.2.3');
	expect(() => githubReleaseUrl('../attacker')).toThrow('not an approved');
	expect(githubReleaseAssetsUrl(42, 1)).toContain('api.github.com/repos/CartagoGit/yampdf/');
	expect(() => githubReleaseAssetsUrl(42, 11)).toThrow(RangeError);
	await expect(collectDownloadSnapshot([], { start: '2026-02-31', end: '2026-03-01' })).rejects.toThrow('Invalid UTC');
});

const phpIdentity: PackageIdentity = {
	...npmIdentity, componentId: 'php', registry: 'packagist', packageName: 'yampdf/yampdf',
	currentVersion: '0.16.3', knownVersions: ['0.16.3'],
};
const rubyIdentity: PackageIdentity = {
	...npmIdentity, componentId: 'ruby', registry: 'rubygems',
	currentVersion: '0.1.3', knownVersions: ['0.1.3'],
};
const packagistStats = 'https://packagist.org/packages/yampdf/yampdf/stats.json';
const rubyStats = 'https://rubygems.org/api/v1/downloads/yampdf-0.1.3.json';

test('collects independent official cumulative counters without creating daily rows', async () => {
	const source = stubFetch({
		[packagistStats]: { downloads: { total: 25, monthly: 23, daily: 2 }, date: '2026-12-10' },
		[rubyStats]: { total_downloads: 190, version_downloads: 0 },
	});
	const snapshot = await collectDownloadSnapshot([phpIdentity, rubyIdentity], window, {
		fetch: source.fetch, now: () => new Date(generatedAt),
	});
	expect(source.calls).toEqual([packagistStats, 'https://packagist.org/packages/yampdf/yampdf/stats/all.json', rubyStats]);
	expect(snapshot.observations.every(item => item.registry === null)).toBe(true);
	const counters = snapshot.registryCounters!;
	expect(counters.map(({ registry, level, version, downloads, status }) => [registry, level, version, downloads, status])).toEqual([
		['packagist', 'package', null, 25, 'measured'],
		['rubygems', 'package', null, 190, 'measured'],
		['rubygems', 'version', '0.1.3', 0, 'reportable-zero'],
	]);
	expect(counters.every(item => item.interval === 'cumulative' && item.start === null && item.confirmedCompleteDays.length === 0)).toBe(true);
	expect(counters[0]?.note).toContain('2026-12-10');
});

test('scopes registry cache to the exact endpoint and expires old evidence', async () => {
	const now = () => new Date(generatedAt);
	const nextDay = new Date('2026-12-15T12:00:00Z');
	const previous = await collectDownloadSnapshot([rubyIdentity], window, {
		now, fetch: stubFetch({
			[rubyStats]: Response.json({ total_downloads: 190, version_downloads: 7 }, { headers: { etag: '"verified"' } }),
		}).fetch,
	});
	const cached = await collectDownloadSnapshot([rubyIdentity], window, {
		previous, now: () => nextDay,
		fetch: async (url, init) => {
			expect(url).toBe(rubyStats);
			expect(new Headers(init?.headers).get('if-none-match')).toBe('"verified"');
			expect(init?.credentials).toBe('omit');
			return new Response(null, { status: 304 });
		},
	});
	expect(cached.registryCounters).toEqual(previous.registryCounters);
	const missing = await collectDownloadSnapshot([rubyIdentity], window, { now: () => nextDay, fetch: stubFetch({}).fetch });
	expect(missing.registryCounters?.map(item => [item.status, item.downloads])).toEqual([['unreported', null], ['unreported', null]]);
	expect(mergeDownloadSnapshots(previous, missing, nextDay).registryCounters?.map(item => item.status)).toEqual(['stale', 'stale']);
	expect(mergeDownloadSnapshots(previous, missing, new Date('2027-04-01')).registryCounters).toEqual(missing.registryCounters);
	const decreased = await collectDownloadSnapshot([rubyIdentity], window, {
		now: () => nextDay, fetch: stubFetch({ [rubyStats]: { total_downloads: 4, version_downloads: -1 } }).fetch,
	});
	expect(mergeDownloadSnapshots(previous, decreased, nextDay).registryCounters?.map(item => item.status)).toEqual(['counter-reset', 'stale']);
	const newerRuby = { ...rubyIdentity, currentVersion: '0.1.4', knownVersions: ['0.1.3', '0.1.4'] };
	const newer = await collectDownloadSnapshot([newerRuby], window, {
		previous, now: () => nextDay, fetch: async (url, init) => {
			expect(String(url)).toEndWith('yampdf-0.1.4.json');
			expect(new Headers(init?.headers).has('if-none-match')).toBe(false);
			return new Response(null, { status: 404 });
		},
	});
	const merged = mergeDownloadSnapshots(previous, newer, nextDay);
	expect(parseDownloadSnapshot(merged).registryCounters?.map(item => [item.version, item.downloads]))
		.toEqual([[null, null], ['0.1.4', null]]);
	const unopened = stubFetch({});
	await collectDownloadSnapshot([{ ...rubyIdentity, published: false }, { ...phpIdentity, packageName: '../wrong' }], window, {
		fetch: unopened.fetch, now,
	});
	expect(unopened.calls).toEqual([]);
});
