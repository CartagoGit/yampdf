export const LEGACY_STATISTICS_SOURCES = ['npm', 'github'] as const;
export const REGISTRY_COUNTER_SOURCES = ['packagist', 'rubygems'] as const;
export const STATISTICS_SOURCES = [...LEGACY_STATISTICS_SOURCES, ...REGISTRY_COUNTER_SOURCES, 'crates.io', 'pypi', 'nuget.org'] as const;
export type DownloadRegistry = typeof STATISTICS_SOURCES[number];
export type RegistryCounterSource = typeof REGISTRY_COUNTER_SOURCES[number];

export function isStatisticsSource(value: string): value is DownloadRegistry {
	return STATISTICS_SOURCES.some(source => source === value);
}

export function isRegistryCounterSource(value: unknown): value is RegistryCounterSource {
	return REGISTRY_COUNTER_SOURCES.some(source => source === value);
}

export function registryCounterUrl(source: RegistryCounterSource, packageName: string, version: string, gemOverview = false): string | null {
	if (source === 'packagist') {
		return /^[a-z0-9][a-z0-9_.-]{0,62}\/[a-z0-9][a-z0-9_.-]{0,62}$/u.test(packageName)
			? `https://packagist.org/packages/${packageName}/stats.json` : null;
	}
	if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u.test(packageName) || !/^\d[A-Za-z0-9._-]{0,62}$/u.test(version)) return null;
	return gemOverview ? `https://rubygems.org/api/v1/gems/${packageName}.json`
		: `https://rubygems.org/api/v1/downloads/${packageName}-${version}.json`;
}

export const PACKAGE_REGISTRY_ORIGINS = {
	npm: 'https://www.npmjs.com',
	pypi: 'https://pypi.org',
	packagist: 'https://packagist.org',
	'crates.io': 'https://crates.io',
	'nuget.org': 'https://www.nuget.org',
	'maven-central': 'https://central.sonatype.com',
	'go-modules': 'https://pkg.go.dev',
	rubygems: 'https://rubygems.org',
} as const;
export type PackageRegistry = keyof typeof PACKAGE_REGISTRY_ORIGINS;
export const CANONICAL_RELEASE_REPOSITORY = 'CartagoGit/yampdf';
export type DownloadStatus =
	| 'measured'
	| 'reportable-zero'
	| 'not-yet-published'
	| 'unreported'
	| 'stale'
	| 'unavailable'
	| 'partial'
	| 'limited-history'
	| 'counter-reset';
export type DownloadLevel = 'package' | 'version' | 'native-asset';
export type DownloadInterval = 'daily' | 'weekly' | 'seven-day-version' | 'cumulative';

export interface PublicPackageEvidence {
	readonly version: string;
	readonly installUrl: string;
	readonly componentReleaseUrl: string;
	readonly consumer: { readonly sha256: string; readonly workflowUrl: string | null } | null;
}

export type SecondaryChannelId = keyof typeof import('../../releases/distribution.json').secondaryChannels;

export interface SecondaryChannel {
	readonly id: SecondaryChannelId;
	readonly retrievedAt?: string;
	readonly title: string;
	readonly targetVersion: string | null;
	readonly status: 'planned' | 'deferred' | 'absent' | 'unknown' | 'verified' | 'stale';
	readonly version: string | null;
	readonly url: string | null;
	readonly docsUrl: string | null;
	readonly metric: { readonly status: 'unsupported'; readonly downloads: null };
}

export interface PackageIdentity {
	readonly secondaryChannels?: readonly SecondaryChannel[];
	readonly componentId: string;
	readonly title: string;
	readonly registry: PackageRegistry | null;
	readonly packageName: string | null;
	readonly currentVersion: string | null;
	readonly releasedVersion: string | null;
	readonly knownVersions: readonly string[];
	readonly published: boolean;
	readonly registryUrl: string | null;
	readonly projectReleaseTag: string | null;
	readonly projectReleaseCommit: string | null;
	readonly projectReleaseIdentitySource: 'verified-npm-publication' | 'latest-git-release' | null;
	readonly releaseUrl: string | null;
	readonly publicEvidence?: PublicPackageEvidence;
}

/** Availability and external links are projections of the release ledger, never statistics inputs. */
export function statisticsIdentity({ secondaryChannels: _, ...identity }: PackageIdentity): PackageIdentity {
	return identity;
}

export type PackageInstallation =
	| { readonly kind: 'published'; readonly version: string; readonly url: string; readonly command: string }
	| { readonly kind: 'archive'; readonly version: string; readonly url: string; readonly sha256: string }
	| { readonly kind: 'source'; readonly version: string; readonly url: string }
	| { readonly kind: 'local'; readonly version: string | null };

export interface PackageDistribution {
	readonly secondaryChannels?: readonly SecondaryChannel[];
	readonly identity: PackageIdentity;
	readonly configuredRegistry: PackageRegistry | null;
	readonly plannedRegistry: PackageRegistry | null;
	readonly carriedVersion: string | null;
	readonly coreVersion: string | null;
	readonly verifiedPublishedVersion: string | null;
	/** Last verified registry command, even when the working tree carries a newer SDK. */
	readonly publicInstallation?: Extract<PackageInstallation, { kind: 'published' }>;
	/** Installation matching the exact carried source, for runnable examples. */
	readonly installation: PackageInstallation;
}

/** Evidence supplied by a caller that has verified an attached release archive. */
export interface InstallArchiveReceipt {
	readonly component: string;
	readonly version: string;
	readonly componentTag: string;
	readonly commit: string;
	readonly name: string;
	readonly sha256: string;
}

export interface DownloadProvenance {
	readonly source: DownloadRegistry;
	readonly url: string;
	readonly responseSha256: string;
	readonly retrievedAt: string;
	readonly etag?: string | null;
}

export interface DownloadObservation {
	readonly componentId: string;
	readonly packageName: string | null;
	readonly version: string | null;
	readonly level: DownloadLevel;
	readonly assetName: string | null;
	readonly sourceReleaseTag?: string | null;
	readonly registry: DownloadRegistry | null;
	readonly status: DownloadStatus;
	readonly downloads: number | null;
	readonly unit: 'downloads';
	/** The provider's native interval; package, version and asset observations are never additive across levels or sources. */
	readonly interval: DownloadInterval | null;
	readonly start: string | null;
	readonly end: string | null;
	readonly observedAt: string;
	readonly completeThrough: string | null;
	readonly confirmedCompleteDays: readonly string[];
	readonly coverage: string;
	readonly provenance: DownloadProvenance | null;
	readonly note: string | null;
	readonly counterReset?: { readonly previous: number; readonly current: number };
}

export interface DownloadSnapshot {
	readonly schemaVersion: 1;
	readonly generatedAt: string;
	readonly requestedWindow: { readonly start: string; readonly end: string };
	readonly packages: readonly PackageIdentity[];
	readonly observations: readonly DownloadObservation[];
	/** New registry time series and totals stay outside the legacy provider allowlists. */
	readonly registryActivity?: readonly DownloadObservation[];
	readonly registryCounters?: readonly DownloadObservation[];
}

export function snapshotObservations(snapshot: DownloadSnapshot): readonly DownloadObservation[] {
	return [...snapshot.observations, ...snapshot.registryCounters ?? [], ...snapshot.registryActivity ?? []];
}

export function matchesRegistryCounterPackage(item: DownloadObservation, identity: PackageIdentity): boolean {
	return identity.published && identity.currentVersion !== null
		&& item.registry === identity.registry && item.componentId === identity.componentId && item.packageName === identity.packageName
		&& (item.level === 'package' ? item.version === null
			: item.level === 'version' && item.registry === 'rubygems' && item.version === identity.currentVersion);
}


export interface DownloadWindow {
	readonly start: string;
	readonly end: string;
}

export const PROJECT_TAG = /^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:alpha|beta)\.(?:0|[1-9]\d*))?$/u;

export interface ProjectReleaseIdentity {
	readonly tag: string;
	readonly commit: string;
	readonly source: 'verified-npm-publication' | 'latest-git-release';
}

export function requestedWindow(days: number, now = new Date()): { start: string; end: string } {
	if (!Number.isSafeInteger(days) || days < 1 || days > 90) throw new RangeError('--days must be an integer from 1 to 90');
	const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 86_400_000);
	const start = new Date(end.getTime() - (days - 1) * 86_400_000);
	return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

export function npmRangeUrl(packageName: string, start: string, end: string): string {
	return `https://api.npmjs.org/downloads/range/${start}:${end}/${packageName.replace('/', '%2F')}`;
}

export function npmVersionsUrl(packageName: string): string {
	return `https://api.npmjs.org/versions/${packageName.replace('/', '%2F')}/last-week`;
}

export function githubReleaseUrl(tag: string): string {
	if (!PROJECT_TAG.test(tag)) throw new Error('GitHub release tag is not an approved project version tag');
	return `https://api.github.com/repos/${CANONICAL_RELEASE_REPOSITORY}/releases/tags/${encodeURIComponent(tag)}`;
}

export function githubReleaseAssetsUrl(releaseId: number, page: number): string {
	if (!Number.isSafeInteger(releaseId) || releaseId < 1 || !Number.isSafeInteger(page) || page < 1 || page > 10) {
		throw new RangeError('Invalid GitHub release asset page');
	}
	return `https://api.github.com/repos/${CANONICAL_RELEASE_REPOSITORY}/releases/${releaseId}/assets?per_page=100&page=${page}`;
}
