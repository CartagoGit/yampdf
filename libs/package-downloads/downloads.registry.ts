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
	readonly state: typeof state;
	readonly distribution: typeof distribution;
	readonly manifests: Readonly<Record<string, unknown>>;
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

function projectReleaseIdentity(releaseState: typeof state): ProjectReleaseIdentity | null {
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
	return projectReleaseIdentity(state);
}

export function resolvePackageIdentities(root = process.cwd(), inputs: Omit<DistributionInputs, 'manifests'> & { readonly manifests?: Readonly<Record<string, unknown>> } = {
	components,
	state,
	distribution,
}): readonly PackageIdentity[] {
	const manifests = inputs.manifests ?? loadPackageManifests(root);
	const releasedComponents: Partial<Record<ComponentId, (typeof state.components)[keyof typeof state.components]>> = inputs.state.components;
	return Object.entries(inputs.components.components).map(([id, definition]) => {
		const componentId = id as ComponentId;
		const candidate = inputs.distribution.candidateFormats[componentId as keyof typeof inputs.distribution.candidateFormats];
		const registry = packageRegistry(definition.registry)
			?? packageRegistry((candidate as { plannedRegistry?: string } | undefined)?.plannedRegistry);
		const manifest = manifests[definition.manifest ?? ''];
		const packageName = manifestName(manifest);
		const componentState = releasedComponents[componentId];
		const publishedVersion = componentState?.publishedVersion ?? inputs.state.published[componentId as keyof typeof inputs.state.published] ?? null;
		const receipt = inputs.state.publicationReceipts?.[componentId as keyof typeof inputs.state.publicationReceipts] as Record<string, unknown> | undefined;
		const verifiedPublication = registry === 'npm'
			? componentId === 'ts' && receipt?.registry === 'npm' && receipt.package === packageName
				&& receipt.version === publishedVersion && typeof receipt.sha256 === 'string' && /^[a-f0-9]{64}$/u.test(receipt.sha256)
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
			currentVersion: published ? publishedVersion : null,
			releasedVersion: componentState?.releasedVersion ?? null,
			knownVersions: published && publishedVersion ? [publishedVersion] : [],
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
