export type DownloadRegistry = 'npm' | 'github';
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

export interface PackageIdentity {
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

export type PackageInstallation =
	| { readonly kind: 'published'; readonly version: string; readonly url: string; readonly command: string }
	| { readonly kind: 'archive'; readonly version: string; readonly url: string; readonly sha256: string }
	| { readonly kind: 'source'; readonly version: string; readonly url: string }
	| { readonly kind: 'local'; readonly version: string | null };

export interface PackageDistribution {
	readonly identity: PackageIdentity;
	readonly configuredRegistry: PackageRegistry | null;
	readonly plannedRegistry: PackageRegistry | null;
	readonly carriedVersion: string | null;
	readonly coreVersion: string | null;
	readonly verifiedPublishedVersion: string | null;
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
}

export interface DownloadWindow {
	readonly start: string;
	readonly end: string;
}
