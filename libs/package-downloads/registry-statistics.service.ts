import type { DownloadObservation, PackageIdentity } from './downloads.model.ts';

type Activity = { url: string; interval: 'daily' | 'cumulative'; registry: 'pypi' | 'packagist' | 'crates.io' | 'nuget.org' };

export function registryEndpoints(identity: PackageIdentity): Activity[] {
	const { registry, packageName: name } = identity;
	if (!identity.published || !identity.currentVersion || !name) return [];
	if (registry === 'packagist' && /^[a-z0-9][a-z0-9_.-]{0,62}\/[a-z0-9][a-z0-9_.-]{0,62}$/u.test(name)) {
		return [{ registry, interval: 'daily', url: `https://packagist.org/packages/${name}/stats/all.json` }];
	}
	if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u.test(name)) return [];
	if (registry === 'pypi') return [{ registry, interval: 'daily', url: `https://pypistats.org/api/packages/${name}/overall?mirrors=false` }];
	if (registry === 'nuget.org') return [{ registry, interval: 'cumulative', url: `https://azuresearch-usnc.nuget.org/query?q=packageid%3A${name}&prerelease=true&semVerLevel=2.0.0` }];
	if (registry === 'crates.io') {
		const url = `https://crates.io/api/v1/crates/${name}`;
		return [{ registry, interval: 'daily', url: url + '/downloads' }, { registry, interval: 'cumulative', url }];
	}
	return [];
}

export function matchesRegistryActivity(item: DownloadObservation, identity: PackageIdentity): boolean {
	if (item.componentId !== identity.componentId || item.registry !== identity.registry || item.packageName !== identity.packageName
		|| item.assetName !== null || item.sourceReleaseTag != null || !item.interval) return false;
	if (item.level !== 'package' || item.version !== null) {
		if (item.interval !== 'cumulative' || item.level !== 'version' || item.version !== identity.currentVersion) return false;
	}
	return registryEndpoints(identity).some(endpoint => endpoint.interval === item.interval && (item.provenance
		? item.provenance.source === endpoint.registry && item.provenance.url === endpoint.url
		: item.downloads === null));
}

function object(value: unknown): Record<string, unknown> {
	if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error('Invalid registry record');
	return value as Record<string, unknown>;
}

function count(value: unknown): number {
	if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('Invalid registry count');
	return value;
}

function list(value: unknown): unknown[] {
	if (!Array.isArray(value)) throw new Error('Missing registry rows');
	return value;
}

export function packageDailyCounts(payload: unknown, endpoint: Activity, name: string) {
	const data = object(payload);
	const totals = new Map<string, number>();
	const seen = new Set<string>();
	const add = (day: unknown, value: unknown, group = 'all') => {
		if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(day)
			|| new Date(day).toISOString().slice(0, 10) !== day || seen.has(day + ':' + group)) throw new Error('Invalid or duplicate registry day');
		seen.add(day + ':' + group);
		totals.set(day, count((totals.get(day) ?? 0) + count(value)));
	};
	switch (endpoint.registry) {
		case 'packagist': {
			const dates = list(data.labels);
			const values = list(object(data.values)[name]);
			if (data.average !== 'daily' || dates.length !== values.length) throw new Error('Expected aligned daily Packagist counts');
			dates.forEach((day, i) => add(day, values[i]));
			break;
		}
		case 'pypi':
			if (data.package !== name || data.type !== 'overall_downloads') throw new Error('Unexpected PyPI Stats response');
			for (const row of list(data.data).map(object)) {
				if (row.category === 'without_mirrors') add(row.date, row.downloads);
			}
			break;
		case 'crates.io':
			// The separate extra bucket covers versions not in the chart's top series.
			for (const row of list(data.version_downloads).map(object)) add(row.date, row.downloads, String(count(row.version)));
			for (const row of list(object(data.meta).extra_downloads).map(object)) add(row.date, row.downloads, 'other');
			break;
	}
	return totals;
}

export function packageCounters(payload: unknown, endpoint: Activity, name: string, version: string) {
	const data = object(payload);
	const rust = endpoint.registry === 'crates.io';
	const matches = rust ? [object(data.crate)].filter(item => item.name === name)
		: list(data.data).map(object).filter(item => typeof item.id === 'string' && item.id.toLowerCase() === name.toLowerCase());
	if (matches.length !== 1) throw new Error('Missing or ambiguous package identity');
	const entry = matches[0]!;
	const versions = list(rust ? data.versions : entry.versions).map(object)
		.filter(item => (rust ? item.num : item.version) === version);
	if (versions.length > 1) throw new Error('Duplicate package version');
	return { total: count(rust ? entry.downloads : entry.totalDownloads), version: versions[0] ? count(versions[0].downloads) : null };
}
