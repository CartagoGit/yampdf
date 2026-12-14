import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import components from '../../releases/components.json';
import distribution from '../../releases/distribution.json';
import state from '../../releases/state.json';
import type { PackageIdentity, PackageRegistry } from './downloads.model.ts';

type ComponentId = keyof typeof components.components;
type Manifest = Record<string, unknown>;
export const CANONICAL_RELEASE_REPOSITORY = 'CartagoGit/yampdf';
const PROJECT_TAG = /^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:alpha|beta)\.(?:0|[1-9]\d*))?$/u;
const COMMIT = /^[a-f0-9]{40}$/u;

function manifestName(value: unknown): string | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const record = value as Manifest;
	const candidate = typeof record.name === 'string'
		? record.name
		: typeof record.project === 'object' && record.project && typeof (record.project as Manifest).name === 'string'
			? (record.project as Manifest).name as string
			: null;
	return candidate?.trim() || null;
}

function packageRegistry(value: string | null | undefined): PackageRegistry | null {
	if (value && ['npm', 'pypi', 'packagist', 'crates.io', 'nuget.org', 'maven-central', 'go-modules'].includes(value)) return value as PackageRegistry;
	return null;
}

function repositoryFromManifest(value: unknown): string | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const repository = (value as Manifest).repository;
	const url = typeof repository === 'string'
		? repository
		: repository && typeof repository === 'object' && typeof (repository as Manifest).url === 'string'
			? (repository as Manifest).url as string
			: '';
	const match = url.match(/github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/iu);
	return match?.[1] ?? null;
}

export interface DistributionInputs {
	readonly components: typeof components;
	readonly state: ReleaseState;
	readonly distribution: typeof distribution;
	readonly manifests: Readonly<Record<string, unknown>>;
}

export interface PackagistVersionReceipt {
	readonly registry: 'packagist';
	readonly package: 'yampdf/yampdf';
	/** The version Composer resolves from the root project tag. */
	readonly version: string;
	readonly projectTag: string;
	readonly commit: string;
	/** The independently tagged PHP component carried by that project release. */
	readonly componentTag: string;
	readonly componentVersion: string;
	readonly componentCommit: string;
	readonly coreVersion: string;
	readonly sourceReference: string;
	readonly distReference: string;
	readonly metadataSha256: string;
	readonly endpoint: 'https://packagist.org/packages/yampdf/yampdf.json';
	readonly observedAt: string;
	readonly lastModified: string | null;
}

export interface PackagistPublicationReceipt extends PackagistVersionReceipt {
	readonly versions: Readonly<Record<string, PackagistVersionReceipt>>;
}

interface ReleaseState {
	readonly versions: Record<string, string>;
	readonly published: Record<string, string>;
	readonly lastRelease: { readonly tag: string; readonly revision: string };
	readonly components: Record<string, { readonly releasedVersion?: string; readonly releasedCommit?: string; readonly publishedVersion?: string | null }>;
	readonly publicationReceipts?: Readonly<Record<string, unknown>>;
}

const VERSION = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:alpha|beta)\.(?:0|[1-9]\d*))?$/u;
const SHA = /^[a-f0-9]{40}$/u;
const SHA256 = /^[a-f0-9]{64}$/u;

function compareRegistryVersions(left: string, right: string): number {
	const parse = (version: string) => {
		const match = version.match(/^(\d+)\.(\d+)\.(\d+)(?:-(alpha|beta)\.(\d+))?$/u);
		if (!match) throw new Error(`Invalid Packagist registry version ${version}`);
		const channel: 'alpha' | 'beta' | null = match[4] === 'alpha' ? 'alpha' : match[4] === 'beta' ? 'beta' : null;
		return { major: BigInt(match[1]!), minor: BigInt(match[2]!), patch: BigInt(match[3]!), channel, sequence: BigInt(match[5] ?? '0') };
	};
	const a = parse(left);
	const b = parse(right);
	for (const part of ['major', 'minor', 'patch'] as const) if (a[part] !== b[part]) return a[part] > b[part] ? 1 : -1;
	if (a.channel === null || b.channel === null) return a.channel === b.channel ? 0 : a.channel === null ? 1 : -1;
	const rank = { alpha: 0, beta: 1 } as const;
	if (rank[a.channel] !== rank[b.channel]) return rank[a.channel]! > rank[b.channel]! ? 1 : -1;
	return a.sequence === b.sequence ? 0 : a.sequence > b.sequence ? 1 : -1;
}

function verifiedPackagistVersion(value: unknown, key?: string): value is PackagistVersionReceipt {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
	const receipt = value as Partial<PackagistVersionReceipt>;
	return receipt.registry === 'packagist' && receipt.package === 'yampdf/yampdf'
		&& typeof receipt.version === 'string' && VERSION.test(receipt.version) && (!key || key === receipt.version)
		&& receipt.projectTag === `v${receipt.version}` && typeof receipt.commit === 'string' && SHA.test(receipt.commit)
		&& typeof receipt.componentVersion === 'string' && VERSION.test(receipt.componentVersion)
		&& receipt.componentTag === `php/v${receipt.componentVersion}`
		&& typeof receipt.componentCommit === 'string' && SHA.test(receipt.componentCommit)
		&& typeof receipt.coreVersion === 'string' && VERSION.test(receipt.coreVersion)
		&& receipt.sourceReference === receipt.commit && receipt.distReference === receipt.commit
		&& typeof receipt.metadataSha256 === 'string' && SHA256.test(receipt.metadataSha256)
		&& receipt.endpoint === 'https://packagist.org/packages/yampdf/yampdf.json'
		&& typeof receipt.observedAt === 'string' && Number.isFinite(Date.parse(receipt.observedAt))
		&& (receipt.lastModified === null || (typeof receipt.lastModified === 'string' && Number.isFinite(Date.parse(receipt.lastModified))));
}

function samePackagistVersion(left: PackagistVersionReceipt, right: PackagistVersionReceipt): boolean {
	return left.registry === right.registry && left.package === right.package && left.version === right.version
		&& left.projectTag === right.projectTag && left.commit === right.commit && left.componentTag === right.componentTag
		&& left.componentVersion === right.componentVersion && left.componentCommit === right.componentCommit
		&& left.coreVersion === right.coreVersion && left.sourceReference === right.sourceReference
		&& left.distReference === right.distReference && left.metadataSha256 === right.metadataSha256
		&& left.endpoint === right.endpoint && left.observedAt === right.observedAt && left.lastModified === right.lastModified;
}

/** Accept a Packagist version only when the complete registry receipt matches the released PHP component identity. */
export function verifiedPackagistPublicationReceipt(
	value: unknown,
	componentPublishedVersion: string | null | undefined,
	topLevelPublishedVersion: string | undefined,
): PackagistPublicationReceipt | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	if (!verifiedPackagistVersion(value)) return null;
	const receipt = value as PackagistPublicationReceipt;
	if (!componentPublishedVersion
		|| componentPublishedVersion !== receipt.componentVersion || topLevelPublishedVersion !== receipt.componentVersion
		|| !receipt.versions || typeof receipt.versions !== 'object' || Array.isArray(receipt.versions)) return null;
	const history = Object.entries(receipt.versions);
	if (!history.length || history.some(([version, item]) => !verifiedPackagistVersion(item, version))) return null;
	const latest = history.map(([, item]) => item).sort((left, right) => compareRegistryVersions(left.version, right.version)).at(-1);
	if (!latest || latest.version !== receipt.version) return null;
	const current = receipt.versions[receipt.version];
	if (!current || !verifiedPackagistVersion(current, receipt.version)
		|| !samePackagistVersion(current, receipt as PackagistVersionReceipt)) return null;
	return value as PackagistPublicationReceipt;
}

function parseManifestText(path: string, text: string): unknown {
	if (path.endsWith('.json')) return JSON.parse(text) as unknown;
	if (path.endsWith('Cargo.toml')) return { name: text.match(/^\s*name\s*=\s*["']([^"']+)["']/mu)?.[1] };
	if (path.endsWith('pyproject.toml')) return { project: { name: text.match(/^\s*name\s*=\s*["']([^"']+)["']/mu)?.[1] } };
	if (path.endsWith('go.mod')) return { name: text.match(/^\s*module\s+([^\s]+)/mu)?.[1] };
	if (path.endsWith('.csproj')) return { name: text.match(/<PackageId>([^<]+)<\/PackageId>/u)?.[1] ?? text.match(/<AssemblyName>([^<]+)<\/AssemblyName>/u)?.[1] };
	if (path.endsWith('pom.xml')) {
		const groupId = text.match(/<groupId>([^<]+)<\/groupId>/u)?.[1];
		const artifactId = text.match(/<artifactId>([^<]+)<\/artifactId>/u)?.[1];
		return { name: groupId && artifactId ? `${groupId}:${artifactId}` : artifactId };
	}
	return null;
}

export function loadPackageManifests(root: string): Readonly<Record<string, unknown>> {
	const manifests: Record<string, unknown> = {};
	for (const definition of Object.values(components.components)) {
		if (!definition.manifest) continue;
		const path = definition.manifest;
		manifests[path] = parseManifestText(path, readFileSync(join(root, path), 'utf8'));
	}
	return manifests;
}

function registryUrl(registry: PackageRegistry | null, packageName: string | null): string | null {
	if (!registry || !packageName) return null;
	const name = encodeURIComponent(packageName);
	if (registry === 'npm') return `https://www.npmjs.com/package/${packageName}`;
	if (registry === 'pypi') return `https://pypi.org/project/${packageName}/`;
	if (registry === 'packagist') return `https://packagist.org/packages/${packageName}`;
	if (registry === 'crates.io') return `https://crates.io/crates/${name}`;
	if (registry === 'nuget.org') return `https://www.nuget.org/packages/${name}`;
	if (registry === 'maven-central') {
		const [group, artifact] = packageName.split(':');
		return group && artifact ? `https://central.sonatype.com/artifact/${encodeURIComponent(group)}/${encodeURIComponent(artifact)}` : null;
	}
	return `https://pkg.go.dev/${packageName}`;
}

export interface ProjectReleaseIdentity {
	readonly tag: string;
	readonly commit: string;
	readonly source: 'verified-npm-publication' | 'latest-git-release';
}

function projectReleaseIdentity(releaseState: ReleaseState): ProjectReleaseIdentity | null {
	const receipt = releaseState.publicationReceipts?.ts as Record<string, unknown> | undefined;
	const publishedVersion = releaseState.components.ts?.publishedVersion ?? releaseState.published.ts ?? null;
	if (receipt?.registry === 'npm' && receipt.package === 'yampdf' && typeof receipt.version === 'string'
		&& receipt.version === publishedVersion && receipt.componentTag === `ts/v${receipt.version}`
		&& typeof receipt.projectTag === 'string' && PROJECT_TAG.test(receipt.projectTag)
		&& typeof receipt.commit === 'string' && COMMIT.test(receipt.commit)
		&& typeof receipt.sha256 === 'string' && /^[a-f0-9]{64}$/u.test(receipt.sha256)) {
		return { tag: receipt.projectTag, commit: receipt.commit, source: 'verified-npm-publication' };
	}
	const tag = releaseState.lastRelease.tag;
	const commit = releaseState.lastRelease.revision;
	return typeof tag === 'string' && PROJECT_TAG.test(tag) && typeof commit === 'string' && COMMIT.test(commit)
		? { tag, commit, source: 'latest-git-release' }
		: null;
}

export function approvedProjectReleaseIdentity(): ProjectReleaseIdentity | null {
	return projectReleaseIdentity(state as unknown as ReleaseState);
}

export function resolvePackageIdentities(root = process.cwd(), inputs: Omit<DistributionInputs, 'manifests'> & { readonly manifests?: Readonly<Record<string, unknown>> } = {
	components,
	state,
	distribution,
}): readonly PackageIdentity[] {
	const manifests = inputs.manifests ?? loadPackageManifests(root);
	return Object.entries(inputs.components.components).map(([id, definition]) => {
		const componentId = id as ComponentId;
		const candidate = inputs.distribution.candidateFormats[componentId as keyof typeof inputs.distribution.candidateFormats];
		const registry = packageRegistry(definition.registry)
			?? packageRegistry((candidate as { plannedRegistry?: string } | undefined)?.plannedRegistry);
		const manifest = manifests[definition.manifest ?? ''];
		const packageName = manifestName(manifest);
		const componentState = inputs.state.components[componentId];
		const publishedVersion = componentState?.publishedVersion ?? inputs.state.published[componentId as keyof typeof inputs.state.published] ?? null;
		const receipt = inputs.state.publicationReceipts?.[componentId];
		const packagistReceipt = componentId === 'php'
			? verifiedPackagistPublicationReceipt(receipt, componentState?.publishedVersion, inputs.state.published.php)
			: null;
		const verifiedPublication = registry === 'npm'
			? componentId === 'ts' && Boolean(receipt && typeof receipt === 'object' && !Array.isArray(receipt)
				&& (receipt as Record<string, unknown>).registry === 'npm' && (receipt as Record<string, unknown>).package === packageName
				&& (receipt as Record<string, unknown>).version === publishedVersion && typeof (receipt as Record<string, unknown>).sha256 === 'string'
				&& SHA256.test((receipt as Record<string, unknown>).sha256 as string))
			: registry === 'packagist'
				? componentId === 'php' && Boolean(packagistReceipt)
			: Boolean(publishedVersion);
		const published = Boolean(candidate && registry && packageName && publishedVersion && verifiedPublication);
		const releaseTag = projectReleaseIdentity(inputs.state);
		if (componentId === 'ts' && repositoryFromManifest(manifest) !== CANONICAL_RELEASE_REPOSITORY) {
			throw new Error(`TypeScript package repository must be ${CANONICAL_RELEASE_REPOSITORY}`);
		}
		return {
			componentId,
			title: definition.title,
			registry,
			packageName,
			currentVersion: published ? packagistReceipt?.version ?? publishedVersion : null,
			releasedVersion: componentState?.releasedVersion ?? null,
			knownVersions: published && packagistReceipt ? Object.keys(packagistReceipt.versions).sort(compareRegistryVersions)
				: published && publishedVersion ? [publishedVersion] : [],
			published,
			registryUrl: registryUrl(registry, packageName),
			projectReleaseTag: releaseTag?.tag ?? null,
			projectReleaseCommit: releaseTag?.commit ?? null,
			projectReleaseIdentitySource: releaseTag?.source ?? null,
			releaseUrl: releaseTag ? `https://github.com/${CANONICAL_RELEASE_REPOSITORY}/releases/tag/${releaseTag.tag}` : null,
		};
	});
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
