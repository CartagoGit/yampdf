import { matchesRegistryActivity } from './registry-statistics.service.ts';
import {
	CANONICAL_RELEASE_REPOSITORY, LEGACY_STATISTICS_SOURCES, PACKAGE_REGISTRY_ORIGINS, STATISTICS_SOURCES,
	isRegistryCounterSource, matchesRegistryCounterPackage, registryCounterUrl, snapshotObservations, statisticsIdentity,
	type DownloadObservation, type DownloadRegistry, type DownloadSnapshot, type PackageIdentity, type PackageRegistry,
} from './downloads.model.ts';

export { STATISTICS_SOURCES };

const DAY = /^\d{4}-\d{2}-\d{2}$/u;
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u;
const GITHUB_REPOSITORY_URL = `https://github.com/${CANONICAL_RELEASE_REPOSITORY}`;
const LEVELS = ['package', 'version', 'native-asset'] as const;
const STATUSES = ['measured', 'reportable-zero', 'not-yet-published', 'unreported', 'stale', 'unavailable', 'partial', 'limited-history', 'counter-reset'] as const;
const INTERVALS = ['daily', 'weekly', 'seven-day-version', 'cumulative'] as const;
const PROJECT_RELEASE_SOURCES = ['verified-npm-publication', 'latest-git-release'] as const;

export interface DownloadsFilters {
	readonly packages: readonly string[];
	readonly registry: DownloadRegistry | null;
	readonly days: number | null;
	readonly version: string | null;
}

export interface DownloadsReport {
	readonly schemaVersion: 1;
	readonly status: 'available' | 'no-matching-observations';
	readonly generatedAt: string;
	readonly dataAgeMs: number;
	readonly requestedWindow: DownloadSnapshot['requestedWindow'];
	readonly filters: DownloadsFilters;
	readonly packages: readonly PackageIdentity[];
	readonly observations: readonly DownloadObservation[];
	readonly coverage: {
		readonly selectedDays: number;
		readonly requestedDays: number;
		readonly observedDailyDays: number;
		readonly measuredDailyDays: number;
		readonly sources: Readonly<Record<string, {
			readonly observations: number;
			readonly measured: number;
			readonly stale: number;
			readonly partial: number;
			readonly latestMeasuredAt: string | null;
			readonly latestObservedAt: string | null;
		}>>;
	};
}

function hasFreshMeasuredValue(item: DownloadObservation): boolean {
	return item.downloads !== null
		&& (item.status === 'measured' || item.status === 'reportable-zero' || item.status === 'counter-reset');
}

function hasPartialValue(item: DownloadObservation): boolean {
	return item.status === 'partial' || item.status === 'limited-history';
}

function object(value: unknown): Record<string, unknown> | null {
	return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function isStringOrNull(value: unknown): value is string | null {
	return value === null || typeof value === 'string';
}

function validDay(value: unknown): value is string {
	if (typeof value !== 'string' || !DAY.test(value)) return false;
	const date = new Date(`${value}T00:00:00.000Z`);
	return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validTimestamp(value: unknown): value is string {
	return typeof value === 'string' && ISO_TIMESTAMP.test(value) && Number.isFinite(Date.parse(value));
}

function trustedLink(value: unknown, origin: string, pathPrefix = '/'): boolean {
	if (typeof value !== 'string' || value.length > 1024) return false;
	try {
		const url = new URL(value);
		return url.origin === origin && url.pathname.startsWith(pathPrefix) && !url.username && !url.password;
	} catch { return false; }
}

function validPublicEvidence(packageItem: Record<string, unknown>): boolean {
	if (packageItem.publicEvidence === undefined) return true;
	const evidence = object(packageItem.publicEvidence);
	const origin = PACKAGE_REGISTRY_ORIGINS[packageItem.registry as PackageRegistry];
	if (!evidence || !origin || packageItem.published !== true || typeof evidence.version !== 'string'
		|| evidence.version !== packageItem.currentVersion || !trustedLink(evidence.installUrl, origin)
		|| !trustedLink(evidence.componentReleaseUrl, 'https://github.com', `/${CANONICAL_RELEASE_REPOSITORY}/releases/tag/`)) return false;
	if (evidence.consumer === null) return true;
	const proof = object(evidence.consumer);
	return proof !== null && typeof proof.sha256 === 'string' && /^[a-f0-9]{64}$/u.test(proof.sha256)
		&& (proof.workflowUrl === null || (typeof proof.workflowUrl === 'string'
			&& proof.workflowUrl.startsWith(`${GITHUB_REPOSITORY_URL}/actions/runs/`)
			&& /^[1-9]\d{0,15}$/u.test(proof.workflowUrl.slice(`${GITHUB_REPOSITORY_URL}/actions/runs/`.length))));
}

function validPackage(value: unknown): value is PackageIdentity {
	const item = object(value);
	return item !== null
		&& typeof item.componentId === 'string' && typeof item.title === 'string'
		&& (item.registry === null || (typeof item.registry === 'string' && Object.hasOwn(PACKAGE_REGISTRY_ORIGINS, item.registry)))
		&& isStringOrNull(item.packageName) && isStringOrNull(item.currentVersion) && isStringOrNull(item.releasedVersion)
		&& Array.isArray(item.knownVersions) && item.knownVersions.every((version) => typeof version === 'string')
		&& typeof item.published === 'boolean' && isStringOrNull(item.registryUrl)
		&& isStringOrNull(item.projectReleaseTag) && isStringOrNull(item.projectReleaseCommit)
		&& (item.projectReleaseIdentitySource === null || (typeof item.projectReleaseIdentitySource === 'string'
			&& PROJECT_RELEASE_SOURCES.includes(item.projectReleaseIdentitySource as typeof PROJECT_RELEASE_SOURCES[number])))
		&& isStringOrNull(item.releaseUrl) && validPublicEvidence(item);
}

function validObservation(value: unknown, providers: readonly string[]): value is DownloadObservation {
	const item = object(value);
	if (!item || typeof item.componentId !== 'string' || !isStringOrNull(item.packageName)
		|| !isStringOrNull(item.version) || !LEVELS.includes(item.level as typeof LEVELS[number])
		|| !isStringOrNull(item.assetName) || (item.sourceReleaseTag !== undefined && !isStringOrNull(item.sourceReleaseTag))
		|| !(item.registry === null || (typeof item.registry === 'string' && providers.includes(item.registry)))
		|| !STATUSES.includes(item.status as typeof STATUSES[number])
		|| !(item.downloads === null || (typeof item.downloads === 'number' && Number.isSafeInteger(item.downloads) && item.downloads >= 0))
		|| item.unit !== 'downloads'
		|| !(item.interval === null || (typeof item.interval === 'string' && INTERVALS.includes(item.interval as typeof INTERVALS[number])))
		|| !(item.start === null || validDay(item.start)) || !(item.end === null || validDay(item.end))
		|| !validTimestamp(item.observedAt) || !(item.completeThrough === null || validDay(item.completeThrough))
		|| !Array.isArray(item.confirmedCompleteDays) || !item.confirmedCompleteDays.every(validDay)
		|| typeof item.coverage !== 'string' || !(item.note === null || typeof item.note === 'string')) return false;
	if (item.provenance !== null) {
		const provenance = object(item.provenance);
		if (!provenance || typeof provenance.source !== 'string'
			|| !providers.includes(provenance.source)
			|| typeof provenance.url !== 'string' || !/^https:\/\//u.test(provenance.url)
			|| typeof provenance.responseSha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(provenance.responseSha256)
			|| !validTimestamp(provenance.retrievedAt)) return false;
	}
	if (item.counterReset !== undefined) {
		const reset = object(item.counterReset);
		if (!reset || !Number.isSafeInteger(reset.previous) || (reset.previous as number) < 0
			|| !Number.isSafeInteger(reset.current) || (reset.current as number) < 0) return false;
	}
	return true;
}

function validRegistryCounter(value: unknown, packages: readonly PackageIdentity[]): value is DownloadObservation {
	if (!validObservation(value, STATISTICS_SOURCES) || !isRegistryCounterSource(value.registry)
		|| value.interval !== 'cumulative' || value.start !== null || value.end !== null || value.completeThrough !== null
		|| value.confirmedCompleteDays.length !== 0 || value.assetName !== null || value.sourceReleaseTag != null) return false;
	const identity = packages.find(item => matchesRegistryCounterPackage(value, item));
	if (!identity?.packageName || !identity.currentVersion) return false;
	const url = registryCounterUrl(value.registry, identity.packageName, identity.currentVersion);
	if (!url || (value.downloads !== null && value.provenance === null)) return false;
	if (!value.provenance) return true;
	return value.provenance.source === value.registry && (value.provenance.url === url
		|| (value.registry === 'rubygems' && value.provenance.url === registryCounterUrl(value.registry, identity.packageName, identity.currentVersion, true)));
}

function validActivityStatus({ downloads, status, interval, counterReset }: DownloadObservation): boolean {
	if (counterReset && (interval !== 'cumulative' || counterReset.current !== downloads
		|| counterReset.previous <= counterReset.current || (status !== 'counter-reset' && status !== 'stale'))) return false;
	switch (status) {
		case 'unavailable':
		case 'unreported': return downloads === null;
		case 'reportable-zero': return downloads === 0;
		case 'measured': return downloads !== null && downloads > 0;
		case 'stale': return downloads !== null;
		case 'counter-reset': return counterReset !== undefined;
		default: return false;
	}
}

export function parseDownloadSnapshot(value: unknown): DownloadSnapshot {
	const snapshot = object(value);
	const window = object(snapshot?.requestedWindow);
	if (!snapshot || snapshot.schemaVersion !== 1 || !validTimestamp(snapshot.generatedAt)
		|| !window || !validDay(window.start) || !validDay(window.end) || window.start > window.end
		|| !Array.isArray(snapshot.packages) || !snapshot.packages.every(validPackage)
		|| !Array.isArray(snapshot.observations) || !snapshot.observations.every(item => validObservation(item, LEGACY_STATISTICS_SOURCES))) {
		throw new Error('snapshot does not match package-downloads schemaVersion 1');
	}
	const parsed = snapshot as unknown as DownloadSnapshot;
	if (parsed.registryActivity !== undefined) {
		const activity = parsed.registryActivity;
		const seen = new Set<string>();
		if (!Array.isArray(activity) || !activity.every(item => {
			if (!validObservation(item, STATISTICS_SOURCES) || !parsed.packages.some(pkg => matchesRegistryActivity(item, pkg))) return false;
			const key = JSON.stringify([item.componentId, item.registry, item.level, item.version, item.interval, item.start]);
			if (seen.has(key)) return false;
			seen.add(key);
			if (!validActivityStatus(item)) return false;
			if (item.interval === 'daily' && item.downloads !== null) {
				return item.start !== null && item.start === item.end && item.start >= parsed.requestedWindow.start && item.start <= parsed.requestedWindow.end
					&& (item.completeThrough === null || item.completeThrough === item.start)
					&& item.confirmedCompleteDays.every(day => day === item.start);
			}
			return item.start === null && item.end === null && item.completeThrough === null && !item.confirmedCompleteDays.length;
		})) throw new Error('registryActivity does not match package-downloads schemaVersion 1');
	}
	if (parsed.registryCounters !== undefined) {
		const counters = parsed.registryCounters;
		if (!Array.isArray(counters) || !counters.every(item => validRegistryCounter(item, parsed.packages))
			|| new Set(counters.map(item => JSON.stringify([item.componentId, item.registry, item.level, item.version]))).size !== counters.length) {
			throw new Error('registryCounters do not match package-downloads schemaVersion 1');
		}
	}
	return { ...parsed, packages: parsed.packages.map(statisticsIdentity) };
}

export function selectPackageDownloads(snapshot: DownloadSnapshot, filters: DownloadsFilters, now: Date): DownloadsReport {
	const packages = snapshot.packages.filter((item) => filters.packages.length === 0
		|| filters.packages.includes(item.componentId)
		|| (item.packageName !== null && filters.packages.includes(item.packageName)));
	const selectedIds = new Set(packages.map(({ componentId }) => componentId));
	if (filters.packages.includes('project')) selectedIds.add('project');
	const windowStartMs = Date.parse(`${snapshot.requestedWindow.start}T00:00:00.000Z`);
	const windowEndMs = Date.parse(`${snapshot.requestedWindow.end}T00:00:00.000Z`);
	const snapshotDays = Math.floor((windowEndMs - windowStartMs) / 86_400_000) + 1;
	const selectedDays = filters.days ?? snapshotDays;
	const requestedDays = Math.min(selectedDays, snapshotDays);
	const cutoff = new Date(windowEndMs - (requestedDays - 1) * 86_400_000).toISOString().slice(0, 10);
	const counterComponents = new Set([...snapshot.registryCounters ?? [], ...snapshot.registryActivity ?? []].map(item => item.componentId));
	const observations = snapshotObservations(snapshot).filter((item) => {
		if (item.registry === null && item.level === 'package' && counterComponents.has(item.componentId)) return false;
		if (filters.packages.length > 0 && !selectedIds.has(item.componentId)) return false;
		if (filters.registry !== null && item.registry !== filters.registry) return false;
		if (filters.version !== null && item.version !== filters.version && item.sourceReleaseTag !== filters.version) return false;
		if (item.interval === 'daily' && item.start !== null
			&& (item.start < cutoff || item.start < snapshot.requestedWindow.start || item.start > snapshot.requestedWindow.end)) return false;
		return true;
	});
	const dataAgeMs = Math.max(0, now.getTime() - Date.parse(snapshot.generatedAt));
	const daily = observations.filter((item) => item.interval === 'daily' && item.start !== null);
	const measuredDaily = daily.filter(hasFreshMeasuredValue);
	const sources: Record<string, {
		observations: number; measured: number; stale: number; partial: number;
		latestMeasuredAt: string | null; latestObservedAt: string | null;
	}> = {};
	for (const item of observations) {
		const source = item.registry ?? 'none';
		const entry = sources[source] ??= {
			observations: 0, measured: 0, stale: 0, partial: 0,
			latestMeasuredAt: null, latestObservedAt: null,
		};
		entry.observations++;
		if (entry.latestObservedAt === null || Date.parse(item.observedAt) > Date.parse(entry.latestObservedAt)) entry.latestObservedAt = item.observedAt;
		if (item.status === 'stale') entry.stale++;
		else if (hasPartialValue(item)) entry.partial++;
		else if (hasFreshMeasuredValue(item)) {
			entry.measured++;
			if (entry.latestMeasuredAt === null || Date.parse(item.observedAt) > Date.parse(entry.latestMeasuredAt)) entry.latestMeasuredAt = item.observedAt;
		}
	}
	return {
		schemaVersion: 1,
		status: observations.length === 0 ? 'no-matching-observations' : 'available',
		generatedAt: snapshot.generatedAt,
		dataAgeMs,
		requestedWindow: snapshot.requestedWindow,
		filters,
		packages,
		observations,
		coverage: {
			selectedDays,
			requestedDays,
			observedDailyDays: new Set(daily.map(({ start }) => start)).size,
			measuredDailyDays: new Set(measuredDaily.map(({ start }) => start)).size,
			sources,
		},
	};
}
