import { requestedWindow, type DownloadObservation, type DownloadSnapshot, type PackageIdentity } from './downloads.model.ts';
import { parseDownloadSnapshot } from './downloads-query.service.ts';
import { collectDownloadSnapshot, detectCumulativeCounterResets, mergeDownloadSnapshots } from './downloads.service.ts';

// These public APIs allow a cross-origin GET from Pages. The collector constructs
// every URL from a registry identity, never from a link supplied by a snapshot.
const browserRegistries = new Set(['npm', 'packagist', 'crates.io', 'nuget.org', 'rubygems']);
type Fetcher = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

function sourceKey(item: DownloadObservation): string {
	return [item.componentId, item.registry, item.interval, item.level].join('/');
}

function refreshRows(previous: readonly DownloadObservation[], rows: readonly DownloadObservation[], start: string, end: string) {
	const fresh = rows.filter(row => row.downloads !== null && row.provenance && row.status !== 'stale');
	const sources = new Set(fresh.map(sourceKey));
	const days = new Set(fresh.filter(row => row.interval === 'daily').map(row => sourceKey(row) + row.start));
	const retained = previous.filter(row => {
		const key = sourceKey(row);
		if (row.interval !== 'daily') return !sources.has(key);
		if (!row.start) return !sources.has(key);
		return row.start >= start && row.start <= end && !days.has(key + row.start);
	});
	return [...retained, ...fresh];
}

function refreshActivity(previous: DownloadSnapshot, rows: DownloadObservation[], window: DownloadSnapshot['requestedWindow'], now: Date) {
	// Only reconcile providers that returned measurements. A scoped request or
	// a CORS failure says nothing about the other providers' provisional days.
	const updated = new Set(rows.filter(row => row.downloads !== null && row.provenance && row.status !== 'stale')
		.map(row => row.componentId));
	const prior = previous.registryActivity ?? [];
	const scope = { ...previous, observations: [], registryCounters: [] };
	const merged = mergeDownloadSnapshots(
		{ ...scope, registryActivity: prior.filter(row => updated.has(row.componentId)) },
		{ ...scope, generatedAt: now.toISOString(), requestedWindow: window, registryActivity: rows.filter(row => updated.has(row.componentId)) },
		now,
	);
	const untouched = prior.filter(row => !updated.has(row.componentId)
		&& (row.interval !== 'daily' || !row.start || (row.start >= window.start && row.start <= window.end)));
	return [...untouched, ...(merged.registryActivity ?? [])];
}

/** Refresh only compatible observations. A failed provider cannot change the
 * observation date of another provider or erase a previously measured day. */
export async function refreshPublicDownloads(
	previous: DownloadSnapshot, packageId?: string, fetcher: Fetcher = fetch, now = new Date(),
): Promise<DownloadSnapshot> {
	const eligible = previous.packages.filter((item): item is PackageIdentity =>
		(!packageId || item.componentId === packageId) && item.published && !!item.registry && browserRegistries.has(item.registry));
	if (!eligible.length || now.getTime() < Date.parse(previous.generatedAt)) return previous;
	const window = requestedWindow(90, now);
	const signal = AbortSignal.timeout(6000);
	const request: Fetcher = async input => {
		const result = await fetcher(input, {
			credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'cors', redirect: 'error', signal,
			headers: { accept: 'application/json' },
		});
		// Avoid retries and preflights on a page visit. The CLI has its own retry budget.
		if (!result.ok) {
			await result.body?.cancel();
			throw new Error('Public counters unavailable');
		}
		return result;
	};
	const samples = await Promise.all(eligible.map(item =>
		collectDownloadSnapshot([item], window, { now: () => now, fetch: request, gemOverview: true })));
	const rows = samples.flatMap(sample => sample.observations.filter(item => item.registry === 'npm'));
	const activity = samples.flatMap(sample => sample.registryActivity ?? []);
	const counters = samples.flatMap(sample => sample.registryCounters ?? []);
	if (![...rows, ...activity, ...counters].some(row => row.downloads !== null && row.provenance)) return previous;
	const current = detectCumulativeCounterResets(previous, {
		...previous, generatedAt: now.toISOString(), requestedWindow: window,
		observations: refreshRows(previous.observations, rows, window.start, window.end),
		registryActivity: refreshActivity(previous, activity, window, now),
		registryCounters: refreshRows(previous.registryCounters ?? [], counters, window.start, window.end),
	});
	return parseDownloadSnapshot(current);
}
