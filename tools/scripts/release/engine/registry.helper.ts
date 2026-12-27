#!/usr/bin/env bun
// Release Engine — component registry access. The registry
// (releases/components.json) is the ONLY place where components, their
// manifests, their dependencies and their tag prefixes are declared.
// Adding a language = adding one entry + one analyzer adapter; the engine
// logic does not change.
// Tools convention §3.1 (TS+Bun).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { git, readFile as readRevisionFile } from './git.helper.ts';
import { tryParseVersion } from './version.helper.ts';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../../..');
const REGISTRY_PATH = 'releases/components.json';

export interface ComponentDef {
	title: string;
	path: string;
	kind: string;
	registry: string | null;
	manifest: string | null;
	versionField: string | null;
	/** Staged packages derive their exact version from the release ledger, never a development manifest. */
	versionSource?: 'ledger' | 'manifest';
	/** Embedded, admitted worker manifest for independently pinned native SDKs. */
	workerManifest?: string;
	tagPrefix: string | null;
	/** Repository import prefix for a Go module that also ships a nested Git tag. */
	goModuleRepository?: string;
	/** Plain numeric Composer tag for the versioned root PHP adapter. */
	composerVersionAlias?: boolean;
	/** Explicit admission protocol; absent on historical alias-capable releases. */
	composerAliasQualification?: 'installed-default-render-v1';
	dependsOn: string[];
	publishable: boolean;
	publicApi: string[];
	/** Additional repository files or directories read by the shipped production code. */
	productionInputs?: string[];
	/** README shipped in the public package. Contributes only to its artifact fingerprint. */
	packageReadme?: string;
	/** One path or a list, files or directories; may lie outside `path`. */
	contract?: string | string[];
	validations: string[];
}

/** The component tree and any production inputs it consumes from elsewhere. */
export function productionInputPaths(component: ComponentDef): string[] {
	return [component.path, ...(component.productionInputs ?? [])];
}

/** A component can ship Git releases independently of registry publication. */
export function releasesFromGit(component: ComponentDef): boolean {
	return component.tagPrefix !== null;
}

export function parseReleaseTag(tag: string): { prefix: string; version: string } | null {
	if (tryParseVersion(tag)) return { prefix: '', version: tag };
	const match = /^((?:[a-z0-9][a-z0-9_-]*\/)*v)([^/]+)$/u.exec(tag);
	const prefix = match?.[1];
	const version = match?.[2];
	return prefix && version && tryParseVersion(version) ? { prefix, version } : null;
}

/** Project the canonical PHP package into the monorepo's Composer install root. */
export function projectRootComposerManifest(raw: string, componentPath: string, version: string): string {
	const manifest = JSON.parse(raw) as Record<string, unknown>;
	if (manifest.name !== 'yampdf/yampdf' || manifest.version !== version || !tryParseVersion(version)) {
		throw new Error('PHP package manifest and release version must agree exactly');
	}
	const autoload = manifest.autoload as { 'psr-4'?: Record<string, string>; files?: string[] } | undefined;
	if (!autoload || !autoload['psr-4'] || !Array.isArray(autoload.files)
		|| Object.keys(autoload).some(key => key !== 'psr-4' && key !== 'files') || manifest['autoload-dev'] !== undefined) {
		throw new Error('Unsupported PHP package autoload layout for root Composer projection');
	}
	const rootPath = (path: string) => {
		if (typeof path !== 'string' || path.startsWith('/') || path.includes('\\') || path.includes(':')
			|| path.split('/').includes('..')) throw new Error('Composer autoload paths must be relative to the PHP package');
		return `${componentPath}/${path}`;
	};
	return `${JSON.stringify({ ...manifest, version,
		autoload: { 'psr-4': Object.fromEntries(Object.entries(autoload['psr-4']).map(([namespace, path]) => [namespace, rootPath(path)])), files: autoload.files.map(rootPath) },
	}, null, '\t')}\n`;
}

/** Verify the root adapter and derive its ordinary Composer version tag. */
export function composerTagAt(component: ComponentDef, version: string, revision: string, root = ROOT): string | null {
	if (!component.composerVersionAlias) return null;
	if (component.kind !== 'php' || component.registry !== 'packagist' || !component.manifest || !tryParseVersion(version)) {
		throw new Error('Composer aliases require a versioned PHP Packagist component');
	}
	const read = (path: string) => {
		const raw = readRevisionFile(revision, path, root);
		if (!raw) throw new Error(`Missing ${path} at Composer release ${revision}`);
		return JSON.parse(raw) as { name?: string; version?: string; autoload?: { 'psr-4'?: Record<string, string>; files?: string[] } };
	};
	const adapter = read('composer.json');
	const nested = read(component.manifest);
	if (adapter.name !== 'yampdf/yampdf' || nested.name !== adapter.name || adapter.version !== version || nested.version !== version) {
		throw new Error('Root Composer and PHP component versions must agree exactly');
	}
	const expected = {
		'psr-4': Object.fromEntries(Object.entries(nested.autoload?.['psr-4'] ?? {}).map(([namespace, path]) => [namespace, `${component.path}/${path}`])),
		files: (nested.autoload?.files ?? []).map(path => `${component.path}/${path}`),
	};
	if (JSON.stringify(adapter.autoload) !== JSON.stringify(expected)) throw new Error('Root Composer autoload must match the PHP component');
	// Keep immutable project history: a tag without a root Composer manifest
	// never indexed this package, while a manifest-bearing normalized collision
	// must not be reused even if its Packagist listing was later soft-deleted.
	for (const tag of git(['tag', '--list'], root).trim().split('\n').filter(Boolean)) {
		if (tag === version) continue;
		const candidate = tag.replace(/^v/i, '');
		if (tryParseVersion(candidate) && candidate !== version) continue;
		const base = version.split('-')[0]!;
		if (candidate !== version && (!candidate.startsWith(base) || !/^[.\-_a-zA-Z]/.test(candidate.slice(base.length)))) continue;
		const commit = git(['rev-parse', '--verify', `refs/tags/${tag}^{commit}`], root).trim();
		if (commit === revision) continue;
		const raw = readRevisionFile(commit, 'composer.json', root);
		if (!raw) continue;
		const previous = JSON.parse(raw) as { name?: string; version?: string };
		if (previous.name === adapter.name && (previous.version === undefined || previous.version === version || !tryParseVersion(previous.version))) {
			throw new Error(`Composer version ${version} collides with immutable historical tag ${tag}`);
		}
	}
	return version;
}


/** Compute the Go resolver ref from the module declaration at the release commit. */
export function goModuleTagAt(component: ComponentDef, version: string, revision: string, root = ROOT): string | null {
	if (!component.goModuleRepository) return null;
	const path = `${component.path}/go.mod`;
	const module = readRevisionFile(revision, path, root);
	const declarations = [...(module ?? '').matchAll(/^\s*module[ \t]+(?:"([^"\s]+)"|([^"\s]+))[ \t]*(?:\/\/[^\r\n]*)?\r?$/gmu)];
	const declared = declarations[0]?.[1] ?? declarations[0]?.[2];
	const expected = `${component.goModuleRepository}/${component.path}`;
	if (declarations.length !== 1 || declared !== expected) {
		throw new Error(`${path} at ${revision} must declare module ${expected}`);
	}
	const parsed = tryParseVersion(version);
	if (!parsed) throw new Error(`Invalid Go module release version ${version}`);
	if (parsed.major > 1) throw new Error(`Go module ${expected} does not carry a major version suffix for ${version}`);
	return `${component.path}/v${version}`;
}

export interface Registry {
	schemaVersion: number;
	components: Record<string, ComponentDef>;
}

/**
 * Stable source identity for repository-only path migrations.
 * Keep this deliberately narrow: unrelated directory renames remain visible
 * to the release engine.
 */
export function canonicalRepositoryPath(path: string): string {
	return path
		.replace(/^product\/yampdf\/(?=(?:core|bindings)(?:\/|$))/, '')
		.replace(/^apps\/runner(?=\/|$)/, 'apps/yampdf');
}

export function legacyComponentLayout(component: ComponentDef): ComponentDef {
	return {
		...component,
		path: canonicalRepositoryPath(component.path),
		goModuleRepository: undefined,
		composerVersionAlias: undefined,
		composerAliasQualification: undefined,
		versionSource: undefined,
		workerManifest: undefined,
		manifest: component.manifest === null ? null : canonicalRepositoryPath(component.manifest),
		publicApi: component.publicApi.map(canonicalRepositoryPath),
		productionInputs: component.productionInputs?.map(canonicalRepositoryPath),
		packageReadme: component.packageReadme && canonicalRepositoryPath(component.packageReadme),
		contract: typeof component.contract === 'string'
			? canonicalRepositoryPath(component.contract)
			: component.contract?.map(canonicalRepositoryPath),
	};
}

function parseRegistry(raw: string): Registry {
	const parsed = JSON.parse(raw) as Registry;
	for (const [id, c] of Object.entries(parsed.components)) {
		if (!c.path || !c.kind) throw new Error(`component ${id}: missing path/kind`);
		if (c.versionSource !== undefined && c.versionSource !== 'ledger' && c.versionSource !== 'manifest') {
			throw new Error(`component ${id}: unsupported versionSource`);
		}
		if (c.versionSource === 'ledger' && (c.manifest !== null || c.versionField !== null || !c.tagPrefix)) {
			throw new Error(`component ${id}: ledger version source requires a Git tag and no mutable manifest version`);
		}
		if (c.versionSource === 'manifest' && (!c.manifest || !c.versionField)) {
			throw new Error(`component ${id}: manifest version source requires manifest and versionField`);
		}
		if (c.workerManifest !== undefined && (c.versionSource !== 'ledger' || !c.dependsOn.includes('core')
			|| typeof c.workerManifest !== 'string' || !c.workerManifest.startsWith(`${c.path}/`)
			|| !c.workerManifest.endsWith('/worker-assets.json') || c.workerManifest.includes('\\') || c.workerManifest.includes(':') || c.workerManifest.includes('\0')
			|| c.workerManifest.split('/').some(part => !part || part === '.' || part === '..' || part !== part.trim()))) {
			throw new Error(`component ${id}: workerManifest must be a repository-relative embedded manifest within a ledger-versioned native SDK`);
		}
		if (c.composerAliasQualification !== undefined && (c.composerAliasQualification !== 'installed-default-render-v1' || !c.composerVersionAlias)) {
			throw new Error(`component ${id}: unsupported Composer alias qualification protocol`);
		}
		if (c.composerVersionAlias !== undefined && (c.composerVersionAlias !== true || c.kind !== 'php' || c.registry !== 'packagist')) {
			throw new Error(`component ${id}: composerVersionAlias requires the PHP Packagist adapter`);
		}
		if (c.goModuleRepository !== undefined && (c.kind !== 'go' || !c.tagPrefix
			|| !/^github\.com\/[A-Za-z0-9][A-Za-z0-9_.-]*\/[A-Za-z0-9][A-Za-z0-9_.-]*$/u.test(c.goModuleRepository)
			|| !/^[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)*$/u.test(c.path))) {
			throw new Error(`component ${id}: goModuleRepository requires a tagged Go component with a repository-relative module path`);
		}
		if (c.productionInputs !== undefined && (!Array.isArray(c.productionInputs) || c.productionInputs.some((path) =>
			typeof path !== 'string' || path !== path.trim() || path.includes(':') || path.includes('\\')
			|| path.includes('\0') || path.split('/').some((part) => !part || part === '.' || part === '..')))) {
			throw new Error(`component ${id}: productionInputs must contain repository-relative files or directories`);
		}
		if (c.packageReadme !== undefined && (!c.publishable || typeof c.packageReadme !== 'string'
			|| !c.packageReadme.startsWith(`${c.path}/`) || !/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\/README\.md$/u.test(c.packageReadme))) {
			throw new Error(`component ${id}: packageReadme must be a shipped README.md below the publishable component path`);
		}
		for (const dep of c.dependsOn) {
			if (!parsed.components[dep]) throw new Error(`component ${id}: unknown dependency ${dep}`);
		}
	}
	return parsed;
}

export function loadRegistry(root = ROOT): Registry {
	const raw = readFileSync(join(root, REGISTRY_PATH), 'utf8');
	return parseRegistry(raw);
}

/** Load the component paths that were declared at a historical revision. */
export function loadRegistryAt(revision: string, root = ROOT): Registry | null {
	const raw = readRevisionFile(revision, REGISTRY_PATH, root);
	return raw === null ? null : parseRegistry(raw);
}

export function loadTargetRegistry(revision: string, root = ROOT): Registry {
	const historical = loadRegistryAt(revision, root);
	if (historical) return historical;
	const current = loadRegistry(root);
	return {
		...current,
		components: Object.fromEntries(Object.entries(current.components)
			.map(([id, definition]) => [id, legacyComponentLayout(definition)])),
	};
}

/** Components in dependency order (dependencies first). */
export function topoOrder(registry: Registry): string[] {
	const out: string[] = [];
	const seen = new Set<string>();
	const visit = (id: string): void => {
		if (seen.has(id)) return;
		seen.add(id);
		for (const dep of registry.components[id]?.dependsOn ?? []) visit(dep);
		out.push(id);
	};
	for (const id of Object.keys(registry.components)) visit(id);
	return out;
}

/** Components that depend on `id` (transitively). */
export function dependentsOf(registry: Registry, id: string): string[] {
	const out = new Set<string>();
	const walk = (cur: string): void => {
		for (const [other, def] of Object.entries(registry.components)) {
			if (def.dependsOn.includes(cur) && !out.has(other)) { out.add(other); walk(other); }
		}
	};
	walk(id);
	return [...out].sort();
}
