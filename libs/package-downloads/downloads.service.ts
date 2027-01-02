import { matchesRegistryActivity, packageCounters, packageDailyCounts, registryEndpoints } from './registry-statistics.service.ts';
import {
	isRegistryCounterSource, matchesRegistryCounterPackage, registryCounterUrl, snapshotObservations, statisticsIdentity,
	type DownloadObservation, type DownloadSnapshot, type DownloadWindow, type PackageIdentity,
} from './downloads.model.ts';
import { CANONICAL_RELEASE_REPOSITORY, githubReleaseAssetsUrl, githubReleaseUrl, npmRangeUrl, npmVersionsUrl, type ProjectReleaseIdentity } from './downloads.model.ts';
import { nativePlatformTargets } from '../native/platform-package.service.ts';
import { workerAssetFilename } from '../native/worker-assets.service.ts';

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const DAY = /^\d{4}-\d{2}-\d{2}$/u;
const MAX_DAYS = 90;
const COMPLETE_AFTER_MS = 48 * 60 * 60 * 1000;

type Fetcher = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

class SourceHttpError extends Error {
	constructor(readonly status: number) {
		super(`Source returned HTTP ${status}`);
	}
}

function retryDelay(response: Response, attempt: number): number {
	const retryAfter = response.headers.get('retry-after');
	if (retryAfter !== null) {
		const seconds = Number(retryAfter);
		const requested = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retryAfter) - Date.now();
		if (Number.isFinite(requested) && requested >= 0) return Math.min(3_000, requested);
	}
	return 200 * (2 ** attempt);
}

async function fetchBounded(fetcher: Fetcher, url: string, headers: HeadersInit, etag: string | null = null): Promise<Response> {
	const requestHeaders = new Headers(headers);
	if (etag) requestHeaders.set('if-none-match', etag);
	for (let attempt = 0; attempt <= 2; attempt++) {
		const response = await fetcher(url, { headers: requestHeaders, credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(15_000) });
		if ((response.status < 500 && response.status !== 429) || attempt === 2) return response;
		await response.body?.cancel();
		await new Promise((resolve) => setTimeout(resolve, retryDelay(response, attempt)));
	}
	throw new Error('Provider request exhausted bounded retries');
}

function validDay(day: string): boolean {
	if (!DAY.test(day)) return false;
	const date = new Date(`${day}T00:00:00.000Z`);
	return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

function dateRange(window: DownloadWindow): string[] {
	if (!validDay(window.start) || !validDay(window.end) || window.start > window.end) throw new Error('Invalid UTC download window');
	const first = Date.parse(`${window.start}T00:00:00Z`);
	const last = Date.parse(`${window.end}T00:00:00Z`);
	const count = Math.floor((last - first) / 86_400_000) + 1;
	if (count > MAX_DAYS) throw new Error(`Download window exceeds ${MAX_DAYS} days`);
	return Array.from({ length: count }, (_, index) => new Date(first + index * 86_400_000).toISOString().slice(0, 10));
}

interface JsonResponse {
	readonly value: unknown;
	readonly digest: string | null;
	readonly etag: string | null;
	readonly notModified: boolean;
}

async function readJson(response: Response): Promise<JsonResponse> {
	if (response.status === 304) {
		await response.body?.cancel();
		return { value: null, digest: null, etag: response.headers.get('etag'), notModified: true };
	}
	if (!response.ok) {
		await response.body?.cancel();
		throw new SourceHttpError(response.status);
	}
	if (!response.body) throw new Error('Source response has no body');
	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			size += value.byteLength;
			if (size > MAX_RESPONSE_BYTES) throw new Error(`Source response exceeds ${MAX_RESPONSE_BYTES} bytes`);
			chunks.push(value);
		}
	} catch (error) {
		await reader.cancel();
		throw error;
	} finally {
		reader.releaseLock();
	}
	const bytes = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
	const digest = Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
	return { value: JSON.parse(new TextDecoder().decode(bytes)) as unknown, digest, etag: response.headers.get('etag'), notModified: false };
}

function cachedProviderObservations(previous: DownloadSnapshot | null | undefined, url: string): DownloadObservation[] {
	return (previous?.observations ?? []).filter((item) => item.provenance?.url === url);
}

function etagForUrl(previous: DownloadSnapshot | null | undefined, url: string): string | null {
	return previous?.observations.find((item) => item.provenance?.url === url && item.provenance.etag)?.provenance?.etag ?? null;
}

function record(value: unknown): Record<string, unknown> | null {
	return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function parsePublicTimestamp(value: unknown): number {
	if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u.test(value)) return Number.NaN;
	const date = value.slice(0, 10);
	const parts = date.split('-').map(Number);
	if (parts.length !== 3 || parts.some((part) => !Number.isSafeInteger(part))) return Number.NaN;
	const [year, month, day] = parts as [number, number, number];
	if (new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10) !== date) return Number.NaN;
	return Date.parse(value);
}

function observation(base: Omit<DownloadObservation, 'unit' | 'confirmedCompleteDays' | 'provenance'>, provenance: DownloadObservation['provenance'] = null, confirmedCompleteDays: readonly string[] = []): DownloadObservation {
	return { ...base, unit: 'downloads', confirmedCompleteDays, provenance };
}

function unavailable(identity: PackageIdentity, observedAt: string, registry: 'npm' | 'github', note: string, level: DownloadObservation['level'] = 'package'): DownloadObservation {
	return observation({
		componentId: identity.componentId, packageName: identity.packageName, version: null, level,
		assetName: null, registry, status: 'unavailable', downloads: null, interval: level === 'native-asset' ? 'cumulative' : null, start: null, end: null,
		observedAt, completeThrough: null, coverage: 'none', note,
	});
}

async function collectNpmVersionObservations(identity: PackageIdentity, fetcher: Fetcher, observedAt: string, previous?: DownloadSnapshot | null): Promise<DownloadObservation[]> {
	if (!identity.packageName || !identity.currentVersion || !identity.published) return [];
	const observations: DownloadObservation[] = [];
	const url = npmVersionsUrl(identity.packageName);
	try {
		const response = await readJson(await fetchBounded(fetcher, url, { accept: 'application/json' }, etagForUrl(previous, url)));
		if (response.notModified) {
			const cached = cachedProviderObservations(previous, url);
			if (cached.length === 0) throw new Error('npm returned 304 without cached observations');
			return cached;
		}
		const { value, digest, etag } = response;
		const payload = record(value);
		const reported = record(payload?.downloads);
		if (!payload || payload.package !== identity.packageName || !reported) throw new Error('npm version response identity is invalid');
		const counts = new Map<string, number>();
		for (const [version, count] of Object.entries(reported)) {
			if (!version || !Number.isSafeInteger(count) || (count as number) < 0) throw new Error('npm version response contains invalid data');
			counts.set(version, count as number);
		}
		const provenance = { source: 'npm' as const, url, responseSha256: digest!, retrievedAt: observedAt, etag };
		const expected = identity.knownVersions.length ? identity.knownVersions : [identity.currentVersion];
		const missing = expected.filter((version) => !counts.has(version));
		const coverage = missing.length ? `partial; ${counts.size} returned, ${missing.length} expected published versions absent from seven-day window` : 'reported versions within npm seven-day window; older history unavailable';
		for (const [version, count] of counts) observations.push(observation({
			componentId: identity.componentId, packageName: identity.packageName, version,
			level: 'version', assetName: null, registry: 'npm',
			status: count === 0 ? 'reportable-zero' : missing.length ? 'partial' : 'measured',
			downloads: count, interval: 'seven-day-version', start: null, end: null,
			observedAt, completeThrough: null, coverage,
			note: 'npm provides per-version counts for a rolling seven-day window only; these version counts are a breakdown and are not additive to package daily totals.',
		}, provenance));
		for (const version of missing) observations.push(observation({
			componentId: identity.componentId, packageName: identity.packageName, version,
			level: 'version', assetName: null, registry: 'npm', status: 'unreported', downloads: null,
			interval: 'seven-day-version', start: null, end: null, observedAt,
			completeThrough: null, coverage,
			note: 'Version is known as published but npm did not report it in its seven-day version window.',
		}, provenance));
	} catch (error) {
		observations.push(observation({
			componentId: identity.componentId, packageName: identity.packageName, version: identity.currentVersion,
			level: 'version', assetName: null, registry: 'npm', status: 'unreported', downloads: null,
			interval: 'seven-day-version', start: null, end: null, observedAt,
			completeThrough: null, coverage: 'unavailable', note: error instanceof Error ? error.message : String(error),
		}));
	}
	return observations;
}

async function collectRegistryCounters(
	identity: PackageIdentity, fetcher: Fetcher, observedAt: string, previous?: DownloadSnapshot | null, gemOverview = false,
): Promise<DownloadObservation[]> {
	const source = identity.registry;
	if (!isRegistryCounterSource(source) || !identity.published || !identity.packageName || !identity.currentVersion) return [];
	const url = registryCounterUrl(source, identity.packageName, identity.currentVersion, gemOverview);
	if (!url) return [];

	const scopes = [{ level: 'package' as const, version: null },
		...(source === 'rubygems' ? [{ level: 'version' as const, version: identity.currentVersion }] : [])];
	const cached = (previous?.registryCounters ?? []).filter(item =>
		matchesRegistryCounterPackage(item, identity) && item.provenance?.url === url);
	const counter = (
		scope: typeof scopes[number], downloads: number | null, status: DownloadObservation['status'],
		note: string | null, provenance?: DownloadObservation['provenance'],
	) => observation({
		componentId: identity.componentId, packageName: identity.packageName, ...scope,
		assetName: null, registry: source, status, downloads, interval: 'cumulative',
		start: null, end: null, completeThrough: null, observedAt,
		coverage: scope.level === 'version' ? 'provider total for the verified published version' : 'provider total for the package',
		note,
	}, provenance);

	try {
		const etag = cached.find(item => item.provenance?.etag)?.provenance?.etag ?? null;
		const response = await readJson(await fetchBounded(fetcher, url, {
			accept: 'application/json',
			'user-agent': `YamPdf-distribution (https://github.com/${CANONICAL_RELEASE_REPOSITORY})`,
		}, etag));
		if (response.notModified) {
			if (cached.length !== scopes.length || !etag) throw new Error('Registry returned 304 without exact cached counters');
			return cached;
		}
		const payload = record(response.value);
		// The CORS-enabled gem overview always describes the registry's latest
		// version. It may have advanced since Pages was built.
		const overview = source === 'rubygems' && gemOverview;
		if (overview && payload?.name !== identity.packageName) throw new Error('Unexpected gem identity');
		const counts = source === 'packagist' ? [record(payload?.downloads)?.total]
			: [overview ? payload?.downloads : payload?.total_downloads,
				!overview || payload?.version === identity.currentVersion ? payload?.version_downloads : null];
		const since = payload?.date;
		const note = source === 'packagist' && typeof since === 'string' && validDay(since)
			? `Packagist reports statistics collection since ${since}.` : null;
		const provenance = { source, url, responseSha256: response.digest!, retrievedAt: observedAt, etag: response.etag };
		return scopes.map((scope, index) => {
			const downloads = counts[index];
			if (typeof downloads !== 'number' || !Number.isSafeInteger(downloads) || downloads < 0) {
				return counter(scope, null, 'unreported', 'Provider did not return a valid count for this scope.', provenance);
			}
			return counter(scope, downloads, downloads === 0 ? 'reportable-zero' : 'measured', note, provenance);
		});
	} catch (error) {
		const status = error instanceof SourceHttpError && error.status === 404 ? 'unreported' : 'unavailable';
		const note = error instanceof Error ? error.message : String(error);
		return scopes.map(scope => counter(scope, null, status, note));
	}
}

async function collectActivity(identity: PackageIdentity, days: readonly string[], fetcher: Fetcher, observedAt: string, previous?: DownloadSnapshot | null) {
	const entries: DownloadObservation[] = [];
	for (const endpoint of registryEndpoints(identity)) {
		const { url, interval, registry } = endpoint;
		const cached = previous?.registryActivity?.filter(row => row.provenance?.url === url && matchesRegistryActivity(row, identity)) ?? [];
		// PyPI Stats publishes a daily series. Repeated release events can reuse today's observation.
		if (registry === 'pypi' && cached.some(row => row.observedAt.slice(0, 10) === observedAt.slice(0, 10))
			&& previous && previous.requestedWindow.start <= days[0]! && previous.requestedWindow.end >= days.at(-1)!) {
			entries.push(...cached.filter(row => row.start && days.includes(row.start)));
			continue;
		}
		const base = { componentId: identity.componentId, packageName: identity.packageName, assetName: null, registry, interval, observedAt };
		const scopes = interval === 'daily' ? days : [null];
		const pending: DownloadObservation[] = [];
		try {
			const response = await readJson(await fetchBounded(fetcher, url, {
				accept: 'application/json', 'user-agent': `YamPdf-distribution (https://github.com/${CANONICAL_RELEASE_REPOSITORY})`,
			}));
			if (!response.digest) throw new Error('Missing registry response digest');
			const provenance = { source: registry, url, responseSha256: response.digest, retrievedAt: observedAt, etag: response.etag };
			const daily = interval === 'daily' ? packageDailyCounts(response.value, endpoint, identity.packageName!) : null;
			const counters = daily ? null : packageCounters(response.value, endpoint, identity.packageName!, identity.currentVersion!);
			for (const day of scopes) {
				const downloads = day === null ? counters!.total : daily!.get(day);
				if (downloads === undefined) continue;
				const complete = day !== null && Date.parse(observedAt) - Date.parse(day + 'T23:59:59Z') >= COMPLETE_AFTER_MS;
				pending.push(observation({
					...base, level: 'package', version: null, downloads, start: day, end: day,
					completeThrough: complete ? day : null, status: downloads === 0 ? 'reportable-zero' : 'measured',
					coverage: registry === 'pypi' ? 'PyPI Stats excluding mirrors' : day ? 'provider daily package count' : 'provider total for the package',
					note: day && !complete ? 'Recent provider totals may change.' : null,
				}, provenance, complete ? [day!] : []));
			}
			if (counters) pending.push(observation({
				...base, level: 'version', version: identity.currentVersion, downloads: counters.version, start: null, end: null,
				completeThrough: null, status: counters.version === null ? 'unreported' : counters.version === 0 ? 'reportable-zero' : 'measured',
				coverage: 'provider total for the verified published version', note: null,
			}, provenance));
			if (!pending.length) throw new Error('No reported days in this window');
			entries.push(...pending);
		} catch (error) {
			const retained = cached.filter(row => row.downloads !== null && (!row.start || days.includes(row.start))
				&& Date.parse(observedAt) - Date.parse(row.observedAt) <= MAX_DAYS * 86_400_000);
			entries.push(...retained.map(row => ({ ...row, status: 'stale' as const })));
			const scopes = interval === 'daily' ? ['package'] as const : ['package', 'version'] as const;
			for (const level of scopes) {
				if (retained.some(row => row.level === level)) continue;
				entries.push(observation({
					...base, level, version: level === 'version' ? identity.currentVersion : null,
					downloads: null, start: null, end: null, completeThrough: null,
					status: 'unavailable', coverage: 'none', note: error instanceof Error ? error.message : 'Registry unavailable',
				}));
			}
		}
	}
	return entries;
}

function isActivity(item: DownloadObservation): boolean {
	return item.registry === 'crates.io' || item.registry === 'nuget.org' || item.registry === 'pypi'
		|| (item.registry === 'packagist' && item.interval === 'daily');
}

function withSnapshotObservations(snapshot: DownloadSnapshot, observations: readonly DownloadObservation[]): DownloadSnapshot {
	const registryCounters = observations.filter(item => !isActivity(item) && isRegistryCounterSource(item.registry));
	const registryActivity = observations.filter(isActivity);
	return {
		...snapshot,
		observations: observations.filter(item => !isActivity(item) && !isRegistryCounterSource(item.registry)),
		...(registryCounters.length || snapshot.registryCounters !== undefined ? { registryCounters } : {}),
		...(registryActivity.length || snapshot.registryActivity !== undefined ? { registryActivity } : {}),
	};
}

export async function collectDownloadSnapshot(
	packages: readonly PackageIdentity[],
	window: DownloadWindow,
	options: { fetch?: Fetcher; now?: () => Date; gemOverview?: boolean; projectReleaseIdentity?: ProjectReleaseIdentity | null; previous?: DownloadSnapshot | null } = {},
): Promise<DownloadSnapshot> {
	const fetcher = options.fetch ?? fetch;
	const generatedAt = (options.now?.() ?? new Date()).toISOString();
	const days = dateRange(window);
	const observations: DownloadObservation[] = [];
	const registryCounters: DownloadObservation[] = [];
	const registryActivity: DownloadObservation[] = [];
	for (const identity of packages) {
		if (identity.registry === 'npm') {
			if (!identity.published || !identity.packageName || !identity.currentVersion) {
				observations.push(observation({
					componentId: identity.componentId, packageName: identity.packageName, version: identity.currentVersion,
					level: 'package', assetName: null, registry: 'npm', status: 'not-yet-published', downloads: null,
					interval: null, start: window.start, end: window.end, observedAt: generatedAt,
					completeThrough: null, coverage: 'none', note: 'No verified published package version is recorded.',
				}));
				continue;
			}
			const rangeUrl = npmRangeUrl(identity.packageName, window.start, window.end);
			try {
				const response = await readJson(await fetchBounded(fetcher, rangeUrl, { accept: 'application/json' }, etagForUrl(options.previous, rangeUrl)));
				if (response.notModified) {
					const cached = cachedProviderObservations(options.previous, rangeUrl);
					if (cached.length === 0) throw new Error('npm returned 304 without cached observations');
					observations.push(...cached);
				} else {
				const { value, digest, etag } = response;
				const payload = record(value);
				const returned = Array.isArray(payload?.downloads) ? payload.downloads : null;
				if (!payload || payload.package !== identity.packageName || payload.start !== window.start || payload.end !== window.end || !returned) {
					throw new Error('npm range response identity or window does not match the request');
				}
				const values = new Map<string, number>();
				for (const entry of returned) {
					const item = record(entry);
					if (!item || typeof item.day !== 'string' || !days.includes(item.day) || !Number.isSafeInteger(item.downloads) || (item.downloads as number) < 0 || values.has(item.day)) {
						throw new Error('npm range response contains invalid or duplicate daily data');
					}
					values.set(item.day, item.downloads as number);
				}
				const retrievedAt = generatedAt;
				const provenance = { source: 'npm' as const, url: rangeUrl, responseSha256: digest!, retrievedAt, etag };
				const coverage = values.size === days.length ? 'complete-requested-window' : `${values.size}/${days.length}-requested-days`;
				for (const day of days) {
					const count = values.get(day);
					const complete = count !== undefined && Date.parse(generatedAt) - Date.parse(`${day}T23:59:59Z`) >= COMPLETE_AFTER_MS;
					observations.push(observation({
						componentId: identity.componentId, packageName: identity.packageName, version: null,
						level: 'package', assetName: null, registry: 'npm',
						status: count === undefined ? 'unreported' : count === 0 ? 'reportable-zero' : 'measured',
						downloads: count ?? null, interval: 'daily', start: day, end: day, observedAt: generatedAt,
						completeThrough: complete ? day : null, coverage,
						note: count === undefined ? 'npm did not return this day; absence is not zero.' : complete ? null : 'Recent day is provisional until the aggregation window has elapsed.',
					}, provenance, complete ? [day] : []));
				}
				}
			} catch (error) {
				if (error instanceof SourceHttpError && error.status === 404) {
					for (const day of days) observations.push(observation({
						componentId: identity.componentId, packageName: identity.packageName, version: null,
						level: 'package', assetName: null, registry: 'npm', status: 'unreported', downloads: null,
						interval: 'daily', start: day, end: day, observedAt: generatedAt,
						completeThrough: null, coverage: 'npm statistics endpoint returned 404',
						note: 'The ledger verifies a published package, but npm has no report for this statistics window; this is not zero downloads.',
					}));
				} else observations.push(unavailable(identity, generatedAt, 'npm', error instanceof Error ? error.message : String(error)));
			}
			observations.push(...await collectNpmVersionObservations(identity, fetcher, generatedAt, options.previous));
		}
		if (identity.componentId === 'ts') {
			const approvedRelease = options.projectReleaseIdentity ?? null;
			const tag = identity.projectReleaseTag;
			if (!approvedRelease || !tag || tag !== approvedRelease.tag
				|| identity.projectReleaseCommit !== approvedRelease.commit
				|| identity.projectReleaseIdentitySource !== approvedRelease.source) {
				observations.push(observation({
					componentId: 'project', packageName: null, version: null,
					level: 'native-asset', assetName: null, registry: 'github', status: 'not-yet-published', downloads: null,
					interval: 'cumulative', start: null, end: null, observedAt: generatedAt,
					completeThrough: null, coverage: 'none', note: 'No approved project release identity is available.',
				}));
				continue;
			}
			const url = githubReleaseUrl(tag);
			try {
				const headers = { accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
				const { value, digest, etag } = await readJson(await fetchBounded(fetcher, url, headers));
				const release = record(value);
				const publishedAt = parsePublicTimestamp(release?.published_at);
				const canonicalHtmlUrl = `https://github.com/${CANONICAL_RELEASE_REPOSITORY}/releases/tag/${tag}`;
				if (!release || release.tag_name !== tag || release.html_url !== canonicalHtmlUrl || release.draft !== false
					|| typeof release.prerelease !== 'boolean' || !Number.isSafeInteger(release.id) || (release.id as number) < 1
					|| !Number.isFinite(publishedAt) || publishedAt > Date.parse(generatedAt)) {
					throw new Error('GitHub release is not a published release for the approved canonical tag');
				}
				const assets: { asset: Record<string, unknown>; url: string; digest: string; etag: string | null }[] = [];
				const assetIds = new Set<number>();
				const assetNames = new Set<string>();
				for (let page = 1; page <= 10; page++) {
					const assetsUrl = githubReleaseAssetsUrl(release.id as number, page);
					const response = await readJson(await fetchBounded(fetcher, assetsUrl, headers));
					if (response.notModified) throw new Error('GitHub returned 304 for an unconditional asset-page request');
					if (!Array.isArray(response.value)) throw new Error('GitHub release asset page is not an array');
					for (const entry of response.value) {
						const asset = record(entry);
						if (!asset || !Number.isSafeInteger(asset.id) || (asset.id as number) < 1
							|| typeof asset.name !== 'string' || assetIds.has(asset.id as number) || assetNames.has(asset.name)) {
							throw new Error('GitHub release contains malformed or duplicate assets');
						}
						assetIds.add(asset.id as number);
						assetNames.add(asset.name);
						assets.push({ asset, url: assetsUrl, digest: response.digest!, etag: response.etag });
					}
					if (response.value.length < 100) break;
					if (page === 10) throw new Error('GitHub release exceeds the bounded 1,000-asset scan');
				}
				for (const { asset, url: assetsUrl, digest: assetsDigest, etag: assetsEtag } of assets) {
					if (typeof asset.name !== 'string' || !Number.isSafeInteger(asset.download_count) || (asset.download_count as number) < 0) throw new Error('GitHub release response contains invalid asset counters');
					const name = asset.name;
					const isNativeWorker = nativePlatformTargets().some(({ id }) => name === workerAssetFilename(id));
					if (!isNativeWorker) continue;
					const count = asset.download_count as number;
					observations.push(observation({
						componentId: 'project', packageName: null, version: null,
						level: 'native-asset', assetName: name, sourceReleaseTag: tag, registry: 'github',
						status: count === 0 ? 'reportable-zero' : 'measured', downloads: count,
						interval: 'cumulative', start: null, end: null, observedAt: generatedAt,
						completeThrough: null, coverage: 'release-asset-lifetime-counter; history unavailable',
						note: 'GitHub reports a cumulative asset counter; it is not a daily interval and must not be added to registry package downloads.',
					}, { source: 'github', url: assetsUrl, responseSha256: assetsDigest, retrievedAt: generatedAt, etag: assetsEtag }));
				}
				if (!observations.some((item) => item.componentId === 'project' && item.registry === 'github' && item.level === 'native-asset')) {
					observations.push(observation({
						componentId: 'project', packageName: null, version: null,
						level: 'native-asset', assetName: null, registry: 'github', status: 'unreported', downloads: null,
						interval: 'cumulative', start: null, end: null, observedAt: generatedAt,
						completeThrough: null, coverage: 'no matching native release assets', note: 'No eligible assets were returned; this is not zero downloads.',
					}, { source: 'github', url, responseSha256: digest!, retrievedAt: generatedAt, etag }));
				}
			} catch (error) {
				observations.push(observation({
					componentId: 'project', packageName: null, version: null, level: 'native-asset', assetName: null,
					registry: 'github', status: 'unavailable', downloads: null, interval: 'cumulative', start: null, end: null,
					observedAt: generatedAt, completeThrough: null, coverage: 'none',
					note: error instanceof Error ? error.message : String(error),
				}));
			}
		} else if (identity.registry !== 'npm') {
			registryCounters.push(...await collectRegistryCounters(identity, fetcher, generatedAt, options.previous, options.gemOverview));
			registryActivity.push(...await collectActivity(identity, days, fetcher, generatedAt, options.previous));
			observations.push(observation({
				componentId: identity.componentId, packageName: identity.packageName, version: identity.currentVersion,
				level: 'package', assetName: null, registry: null,
				status: identity.published ? 'unreported' : 'not-yet-published', downloads: null,
				interval: null, start: window.start, end: window.end, observedAt: generatedAt,
				completeThrough: null, coverage: identity.published ? 'no configured public statistics adapter' : 'none',
				note: identity.published ? 'Statistics source is not implemented in this collector.' : 'No verified published package version is recorded.',
			}));
		}
	}
	return {
		schemaVersion: 1, generatedAt, requestedWindow: window, observations,
		// Channel availability is evaluated from current release evidence, never cached in a statistics snapshot.
		packages: packages.map(statisticsIdentity),
		...(registryCounters.length ? { registryCounters } : {}),
		...(registryActivity.length ? { registryActivity } : {}),
	};
}

export function markSnapshotStale(snapshot: DownloadSnapshot, now: Date, maxAgeMs = 48 * 60 * 60 * 1000): DownloadSnapshot {
	if (!Number.isSafeInteger(maxAgeMs) || maxAgeMs < 0) throw new RangeError('maxAgeMs must be a non-negative integer');
	const stale = now.getTime() - Date.parse(snapshot.generatedAt) > maxAgeMs;
	if (!stale) return snapshot;
	return withSnapshotObservations(snapshot,
		snapshotObservations(snapshot).map(item => item.downloads === null ? item : { ...item, status: 'stale' }));
}

export function detectCumulativeCounterResets(previous: DownloadSnapshot, current: DownloadSnapshot): DownloadSnapshot {
	const prior = new Map(snapshotObservations(previous).filter(item => item.interval === 'cumulative' && item.downloads !== null)
		.map(item => [observationKey(item), item]));
	return withSnapshotObservations(current, snapshotObservations(current).map(item => {
		const before = prior.get(observationKey(item));
		if (item.interval !== 'cumulative' || item.downloads === null || before?.downloads == null || item.downloads >= before.downloads) return item;
		return {
			...item,
			status: 'counter-reset',
			counterReset: { previous: before.downloads, current: item.downloads },
			note: 'The cumulative source counter decreased. Preserve the observed value and do not report a negative delta.',
		};
	}));
}

function observationKey(item: DownloadObservation): string {
	return [item.componentId, item.packageName, item.level, item.version, item.sourceReleaseTag ?? '', item.assetName ?? '', item.registry ?? '', item.interval ?? '', item.start ?? '', item.end ?? ''].join('\0');
}

/** Merge one fresh collection into a bounded last-good snapshot without adding counts across sources. */
export function mergeDownloadSnapshots(
	previous: DownloadSnapshot | null,
	current: DownloadSnapshot,
	now: Date,
	retentionDays = 90,
): DownloadSnapshot {
	if (!Number.isSafeInteger(retentionDays) || retentionDays < 1 || retentionDays > 365) throw new RangeError('retentionDays must be an integer from 1 to 365');
	if (!previous) return current;
	const { registryCounters, registryActivity } = detectCumulativeCounterResets(previous, { ...current, observations: [] });
	const currentObservations = snapshotObservations({ ...current, registryCounters, registryActivity });
	const cutoff = now.getTime() - retentionDays * 86_400_000;
	const currentByKey = new Map(currentObservations.map((item) => [observationKey(item), item]));
	const githubObservations = current.observations.filter(({ registry }) => registry === 'github');
	const githubHasNoCurrentCounts = githubObservations.length > 0 && githubObservations.every(({ downloads }) => downloads === null);
	const merged = new Map<string, DownloadObservation>();
	for (const item of snapshotObservations(previous)) {
		const source = item.registry;
		if (isActivity(item)) {
			if (!current.packages.some(identity => matchesRegistryActivity(item, identity))) continue;
			if (item.start === null && item.interval === 'daily') continue;
		} else if (isRegistryCounterSource(source) && !current.packages.some(identity =>
			matchesRegistryCounterPackage(item, identity) && identity.packageName && identity.currentVersion
			&& (!item.provenance || item.provenance.url === registryCounterUrl(source, identity.packageName, identity.currentVersion)))) continue;
		if (Date.parse(item.observedAt) < cutoff) continue;
		const key = observationKey(item);
		const fresh = currentByKey.get(key);
		if (fresh) {
			if ((fresh.status === 'unreported' || fresh.status === 'unavailable') && item.downloads !== null) {
				merged.set(key, {
					...item,
					status: 'stale',
					note: `Latest refresh was ${fresh.status}; retaining the last verified count observed at ${item.observedAt}.`,
				});
			} else merged.set(key, fresh);
			continue;
		}
		if (item.registry === 'github' && item.level === 'native-asset') {
			merged.set(key, githubHasNoCurrentCounts ? {
				...item, status: 'stale', note: `The latest GitHub refresh had no verified counters; retaining the last verified count observed at ${item.observedAt}.`,
			} : item);
			continue;
		}
		if (item.interval === 'daily' && item.start !== null && item.start >= current.requestedWindow.start && item.start <= current.requestedWindow.end) {
			const provisional = isActivity(item) && item.downloads !== null && !item.confirmedCompleteDays.includes(item.start);
			merged.set(key, provisional ? { ...item, status: 'stale', note: 'The latest daily series omitted this provisional count.' } : item);
		}
		else if (item.interval !== 'daily' && Date.parse(item.observedAt) >= cutoff) merged.set(key, item);
	}
	for (const item of currentObservations) {
		const key = observationKey(item);
		if (!merged.has(key)) merged.set(key, item);
	}
	return withSnapshotObservations(current, [...merged.values()].sort((left, right) => {
		const keyOrder = observationKey(left).localeCompare(observationKey(right));
		return keyOrder || left.observedAt.localeCompare(right.observedAt);
	}));
}
