import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import components from '../../releases/components.json';
import distribution from '../../releases/distribution.json';
import state from '../../releases/state.json';
import type { PackageIdentity, PackageRegistry } from './downloads.model.ts';

type ComponentId = keyof typeof components.components;
type Manifest = Record<string, unknown>;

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

function repositoryFromManifest(value: unknown): string {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return 'CartagoGit/yampdf';
	const repository = (value as Manifest).repository;
	const url = typeof repository === 'string'
		? repository
		: repository && typeof repository === 'object' && typeof (repository as Manifest).url === 'string'
			? (repository as Manifest).url as string
			: '';
	const match = url.match(/github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/iu);
	return match?.[1] ?? 'CartagoGit/yampdf';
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
		const version = publishedVersion ?? componentState?.releasedVersion ?? null;
		const published = Boolean(candidate && registry && packageName && version);
		const releaseTag = inputs.state.lastRelease.tag || null;
		const releaseRepository = repositoryFromManifest(manifest);
		return {
			componentId,
			title: definition.title,
			registry,
			packageName,
			currentVersion: version,
			knownVersions: publishedVersion ? [publishedVersion] : [],
			published,
			registryUrl: registryUrl(registry, packageName),
			releaseRepository,
			releaseTag,
			releaseUrl: releaseTag ? `https://github.com/${releaseRepository}/releases/tag/${releaseTag}` : null,
		};
	});
}

export function npmRangeUrl(packageName: string, start: string, end: string): string {
	return `https://api.npmjs.org/downloads/range/${start}:${end}/${packageName.replace('/', '%2F')}`;
}

export function npmVersionsUrl(packageName: string): string {
	return `https://api.npmjs.org/versions/${packageName.replace('/', '%2F')}/last-week`;
}

export function githubReleaseUrl(repository: string, tag: string): string {
	return `https://api.github.com/repos/${repository}/releases/tags/${encodeURIComponent(tag)}`;
}

export function githubReleaseAssetsUrl(repository: string, releaseId: number, page: number): string {
	if (!Number.isSafeInteger(releaseId) || releaseId < 1 || !Number.isSafeInteger(page) || page < 1 || page > 10) {
		throw new RangeError('Invalid GitHub release asset page');
	}
	return `https://api.github.com/repos/${repository}/releases/${releaseId}/assets?per_page=100&page=${page}`;
}
