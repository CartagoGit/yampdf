import { expect, test } from 'bun:test';
import { collectDownloadSnapshot, mergeDownloadSnapshots } from '../downloads.service.ts';
import { parseDownloadSnapshot, selectPackageDownloads } from '../downloads-query.service.ts';
import { registryEndpoints } from '../registry-statistics.service.ts';
import type { PackageIdentity, PackageRegistry } from '../downloads.model.ts';

const window = { start: '2026-12-19', end: '2026-12-22' };
const now = () => new Date('2026-12-24T12:00:00Z');
function identity(registry: PackageRegistry, componentId: string, packageName = 'yampdf'): PackageIdentity {
	return {
		componentId, title: componentId, registry, packageName, published: true, knownVersions: ['1.2.3'],
		currentVersion: '1.2.3', releasedVersion: '1.2.3', registryUrl: null, projectReleaseTag: null,
		projectReleaseCommit: null, projectReleaseIdentitySource: null, releaseUrl: null,
	};
}

const rust = identity('crates.io', 'core');
const python = identity('pypi', 'python');
const dotnet = identity('nuget.org', 'dotnet', 'YamPdf');
const php = identity('packagist', 'php', 'yampdf/yampdf');
const day = '2026-12-20';
const requests = {
	'https://crates.io/api/v1/crates/yampdf/downloads': {
		version_downloads: [{ version: 1, date: day, downloads: 2 }, { version: 2, date: day, downloads: 3 }],
		meta: { extra_downloads: [{ date: day, downloads: 4 }, { date: '2026-12-18', downloads: 9 }] },
	},
	'https://crates.io/api/v1/crates/yampdf': { crate: { name: 'yampdf', downloads: 18 }, versions: [{ num: '1.2.3', downloads: 5 }] },
	'https://pypistats.org/api/packages/yampdf/overall?mirrors=false': {
		package: 'yampdf', type: 'overall_downloads',
		data: [{ category: 'without_mirrors', date: day, downloads: 3 }, { category: 'with_mirrors', date: day, downloads: 8 }],
	},
	'https://azuresearch-usnc.nuget.org/query?q=packageid%3AYamPdf&prerelease=true&semVerLevel=2.0.0': {
		data: [{ id: 'Other', totalDownloads: 100 }, { id: 'yampdf', totalDownloads: 12, versions: [{ version: '1.2.3', downloads: 2 }] }],
	},
	'https://packagist.org/packages/yampdf/yampdf/stats.json': { downloads: { total: 25, daily: 99 } },
	'https://packagist.org/packages/yampdf/yampdf/stats/all.json': {
		labels: [day, '2026-12-21'], values: { 'yampdf/yampdf': [4, 0] }, average: 'daily',
	},
};
const fetch = async (url: string | URL | Request) => Response.json(requests[String(url) as keyof typeof requests]);
const filters = { packages: [], version: null, registry: null, days: null };

test('daily series exclude mirrors, count each version once and preserve explicit zero separately from missing days', async () => {
	const snapshot = parseDownloadSnapshot(await collectDownloadSnapshot([rust, php, python, dotnet], window, { now, fetch }));
	const report = selectPackageDownloads(snapshot, filters, now());
	expect(report.observations.filter(row => row.interval === 'daily').map(row => [row.registry, row.downloads, row.status])).toEqual([
		['crates.io', 9, 'measured'], ['packagist', 4, 'measured'], ['packagist', 0, 'reportable-zero'], ['pypi', 3, 'measured'],
	]);
	expect(report.coverage.measuredDailyDays).toBe(2);
	expect(selectPackageDownloads(snapshot, { ...filters, registry: 'nuget.org' }, now()).observations.map(row => row.downloads)).toEqual([12, 2]);
	expect(selectPackageDownloads(snapshot, { ...filters, version: '1.2.3' }, now()).observations.map(row => row.downloads)).toEqual([5, 2]);
	const row = snapshot.registryActivity![0]!;
	for (const registryActivity of [[row, row], [{ ...row, end: '2026-12-21' }], [{ ...row, componentId: 'other' }],
		[{ ...row, provenance: { ...row.provenance, url: 'https://other.invalid' } }], [{ ...row, provenance: null }]]) {
		expect(() => parseDownloadSnapshot({ ...snapshot, registryActivity })).toThrow('registryActivity');
	}
});

test('rejects invalid counts, mismatched identities and unsafe package names', async () => {
	for (const pkg of [rust, dotnet, php, python]) {
		expect(registryEndpoints({ ...pkg, packageName: '../other' })).toEqual([]);
		expect(registryEndpoints({ ...pkg, published: false })).toEqual([]);
	}
	for (const invalid of [{ category: 'without_mirrors', date: day, downloads: -1 }, { category: 'without_mirrors', date: '2026-02-31', downloads: 1 }]) {
		const bad = await collectDownloadSnapshot([python], window, { now, fetch: async () => Response.json({
			package: 'yampdf', type: 'overall_downloads', data: [invalid],
		}) });
		expect(bad.registryActivity?.[0]).toMatchObject({ status: 'unavailable', downloads: null });
	}
	const wrong = await collectDownloadSnapshot([dotnet], window, { now, fetch: async () => Response.json({ data: [{ id: 'other', totalDownloads: 100 }] }) });
	expect(wrong.registryActivity?.[0]?.downloads).toBeNull();
});

test('does not re-fetch PyPI Stats within a day and preserves only matching stale evidence on a provider failure', async () => {
	const previous = await collectDownloadSnapshot([python, rust], window, { now, fetch });
	let calls = 0;
	const failed = async () => { calls++; return new Response(null, { status: 404 }); };
	const sameDay = await collectDownloadSnapshot([python], window, { now, previous, fetch: failed });
	expect(calls).toBe(0);
	expect(sameDay.registryActivity?.[0]?.downloads).toBe(3);
	const tomorrow = () => new Date('2026-12-25T12:00:00Z');
	const next = await collectDownloadSnapshot([python], window, { now: tomorrow, previous, fetch: failed });
	const merged = parseDownloadSnapshot(mergeDownloadSnapshots(previous, next, tomorrow()));
	expect(merged.registryActivity).toHaveLength(1);
	expect(merged.registryActivity?.[0]).toMatchObject({ registry: 'pypi', status: 'stale', downloads: 3 });
});

test('activity statuses and resets must agree with the reported value and scope', async () => {
	const snapshot = await collectDownloadSnapshot([python, dotnet], window, { now, fetch });
	const daily = snapshot.registryActivity!.find(row => row.interval === 'daily')!;
	for (const status of ['unavailable', 'unreported', 'reportable-zero', 'counter-reset']) {
		expect(() => parseDownloadSnapshot({ ...snapshot, registryActivity: [{ ...daily, status }] })).toThrow('registryActivity');
	}
	const total = snapshot.registryActivity!.find(row => row.interval === 'cumulative')!;
	const reset = (row: typeof total, previous: number, current: number) => parseDownloadSnapshot({
		...snapshot, registryActivity: [{ ...row, status: 'counter-reset', counterReset: { previous, current } }],
	});
	expect(() => reset(daily, 4, 3)).toThrow('registryActivity');
	expect(() => reset(total, 12, 12)).toThrow('registryActivity');
	expect(() => reset(total, 14, 11)).toThrow('registryActivity');
	expect(reset(total, 14, 12).registryActivity?.[0]?.downloads).toBe(12);
});

test('missing version metrics cannot keep earlier counts marked as fresh', async () => {
	const previous = await collectDownloadSnapshot([dotnet], window, { now, fetch });
	for (const available of [true, false]) {
		const next = await collectDownloadSnapshot([dotnet], window, { now, fetch: async () => available
			? Response.json({ data: [{ id: 'YamPdf', totalDownloads: 13, versions: [] }] })
			: new Response(null, { status: 503 }) });
		const version = next.registryActivity?.find(row => row.level === 'version');
		expect(version).toMatchObject({ downloads: null, status: available ? 'unreported' : 'unavailable' });
		expect(!!version?.provenance).toBe(available);
		const merged = parseDownloadSnapshot(mergeDownloadSnapshots(previous, next, now()));
		expect(merged.registryActivity?.find(row => row.level === 'version')).toMatchObject({ downloads: 2, status: 'stale' });
	}
});

test('a provider dropping a provisional day only retains its count as stale', async () => {
	const series = (dates: string[]) => collectDownloadSnapshot([python], window, {
		now, fetch: async () => Response.json({
			package: 'yampdf', type: 'overall_downloads',
			data: dates.map(date => ({ date, category: 'without_mirrors', downloads: 5 })),
		}),
	});
	const previous = await series([day, '2026-12-22']);
	const merged = mergeDownloadSnapshots(previous, await series(['2026-12-21']), now());
	expect(merged.registryActivity?.find(row => row.start === day)?.status).toBe('measured');
	expect(merged.registryActivity?.find(row => row.start === '2026-12-22')?.status).toBe('stale');
});
