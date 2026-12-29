#!/usr/bin/env bun
// Release Engine — fingerprinting. A component is described by FOUR
// fingerprints, each answering a different question:
//
//   sourceHash     the production code it ships
//   dependencyHash the effective production dependency set
//   buildInputHash everything the build reads (code + deps + build config)
//   artifactHash   the content the published artifact contains
//
// They are separate on purpose. A change that only touches tests, docs or
// CI moves none of them. A version bump moves none of them (the version
// literal is stripped), because a bump FOLLOWS a change, it never causes
// one. Dependencies come from component-local inputs or the part of its
// workspace lock that the component actually resolves.
//
// Fingerprints are computed at a fixed git revision, so the same revision
// always yields the same value on any machine.
// Tools convention §3.1 (TS+Bun).
import { listFiles, readFile, readFiles, type Root } from './git.helper.ts';
import { hashFiles, hashJson } from './hash.helper.ts';
import { canonicalRepositoryPath, productionInputPaths, type ComponentDef } from './registry.helper.ts';
import { versionFilePathFor } from './version_files.service.ts';

/**
 * Files that never ship: tests, documentation (including the CHANGELOG the
 * engine itself writes on every release — including it would make every
 * release look like a change), CI, caches and examples. Everything else
 * (source of any type, assets, schemas) is part of what the component
 * ships — the old filter excluded whole extensions (.json, .yml, images),
 * which silently dropped real content.
 */
const NEVER_SHIPS =
	/(^|\/)(tests?|specs?|fixtures?|docs?|\.github|\.cache|node_modules|target|dist|examples?)(\/|$)|(\.spec\.|\.test\.|_spec\.)|\.md$/i;

/** Lockfile names, looked up in the component's OWN directory. */
const LOCKFILES = ['Cargo.lock', 'package-lock.json', 'bun.lock', 'bun.lockb', 'poetry.lock', 'composer.lock'];

/** Build configuration: it is read by the build, so it is a build input. */
const BUILD_CONFIG = /(Cargo\.toml|tsconfig[^/]*\.json|composer\.json|pyproject\.toml|setup\.py|setup\.cfg|Makefile|\.cargo\/config[^/]*)$/i;

const CARGO_DEPENDENCY_TABLES = new Set([
	'dependencies', 'build-dependencies', 'dev-dependencies', 'build_dependencies', 'dev_dependencies',
]);

function cargoDependencyTables(manifest: Record<string, unknown>) {
	return Object.fromEntries(Object.entries(manifest).filter(([key]) => CARGO_DEPENDENCY_TABLES.has(key)));
}

/** Cargo target and package metadata are build inputs, independent of dependency requirements. */
function rustDependencyManifest(manifest: string, def: ComponentDef): string {
	try {
		const cargo = Bun.TOML.parse(manifest) as {
			target?: Record<string, Record<string, unknown>>;
			workspace?: {
				dependencies?: unknown;
				resolver?: unknown;
				members?: unknown;
				exclude?: unknown;
				'default-members'?: unknown;
				package?: { edition?: unknown; 'rust-version'?: unknown };
			};
			package?: { resolver?: unknown; edition?: unknown; 'rust-version'?: unknown; workspace?: unknown; links?: unknown };
			features?: unknown;
			patch?: unknown;
			replace?: unknown;
		};
		const target = Object.entries(cargo.target ?? {})
			.map(([name, tables]) => [name, cargoDependencyTables(tables)] as const)
			.filter(([, tables]) => Object.keys(tables).length > 0);
		return hashJson({
			...cargoDependencyTables(cargo),
			target: Object.fromEntries(target),
			features: cargo.features,
			patch: cargo.patch,
			replace: cargo.replace,
			package: {
				resolver: cargo.package?.resolver,
				edition: cargo.package?.edition,
				rustVersion: cargo.package?.['rust-version'],
				workspace: cargo.package?.workspace,
				links: cargo.package?.links,
			},
			workspace: {
				dependencies: cargo.workspace?.dependencies,
				resolver: cargo.workspace?.resolver,
				members: cargo.workspace?.members,
				exclude: cargo.workspace?.exclude,
				defaultMembers: cargo.workspace?.['default-members'],
				edition: cargo.workspace?.package?.edition,
				rustVersion: cargo.workspace?.package?.['rust-version'],
			},
		});
	} catch {
		return stripVersion(manifest, def);
	}
}

/** Ignore a Rust component's own version while keeping every locked dependency. */
function rustDependencyLock(lock: string, manifest: string): string {
	try {
		const declared = Bun.TOML.parse(manifest) as { package?: { name?: unknown; version?: unknown } };
		const identity = declared.package;
		if (typeof identity?.name !== 'string' || typeof identity.version !== 'string') return lock;
		const resolved = Bun.TOML.parse(lock) as { package?: unknown };
		if (!Array.isArray(resolved.package)) return lock;
		const candidates = (resolved.package as Array<Record<string, unknown> | null>).filter((entry) =>
			entry && entry.name === identity.name && entry.version === identity.version && !Object.hasOwn(entry, 'source'));
		const self = candidates[0];
		if (candidates.length !== 1 || !self) return lock;
		self.version = '<self-version>';
		return hashJson(resolved);
	} catch {
		return lock;
	}
}

/** Match a declared production path without counting files that do not ship. */
export function matchesProductionInput(path: string, file: string): boolean {
	if (path !== '' && file !== path && !file.startsWith(`${path}/`)) return false;
	// The Docs workspace is an application. Keep ignoring nested documentation
	// and tests within it, just as we do for every other production tree.
	const relative = file.startsWith('apps/docs/') ? file.slice('apps/docs/'.length) : file;
	return !NEVER_SHIPS.test(relative);
}

function productionFiles(revision: string, def: ComponentDef, root?: Root): string[] {
	const files = new Set<string>();
	for (const path of productionInputPaths(def)) {
		for (const file of listFiles(revision, path, root)) {
			if (matchesProductionInput(path, file)) files.add(file);
		}
	}
	return [...files].sort();
}

/** The lockfiles that belong to THIS component (never the repository root's). */
export function ownLockfiles(revision: string, def: ComponentDef, root?: Root): string[] {
	const paths = LOCKFILES.map((name) => def.path ? `${def.path}/${name}` : name);
	const contents = readFiles(revision, paths, root);
	return paths.filter((path) => contents.get(path) !== null);
}

/** The paths a component's contract names: one or a list, files or directories. */
export function contractPaths(def: ComponentDef): string[] {
	const declared = def.contract ?? [];
	return (typeof declared === 'string' ? [declared] : declared).filter(Boolean);
}

/**
 * The contract fingerprint of a component: every file its `contract`
 * names or holds. A binding names the core's transport domain too, so a
 * worker protocol change is a contract change for it as well.
 */
export function contractHash(revision: string, def: ComponentDef, root?: Root): string {
	const files: Array<{ path: string; content: string }> = [];
	const paths = contractPaths(def).flatMap((path) => listFiles(revision, path, root));
	const contents = readFiles(revision, paths, root);
	for (const path of paths) {
		const content = contents.get(path);
		if (content !== null && content !== undefined) files.push({ path: canonicalRepositoryPath(path), content });
	}
	return hashFiles(files);
}

type LockDependencies = {
	dependencies?: Record<string, string>;
	optionalDependencies?: Record<string, string>;
	peerDependencies?: Record<string, string>;
};
type LockWorkspace = LockDependencies & {
	name?: string;
	devDependencies?: Record<string, string>;
};
type Catalogs = {
	catalog?: Record<string, string>;
	catalogs?: Record<string, Record<string, string>>;
};
type BunLockedPackage = [resolution: string, registry: string, metadata: LockDependencies, ...unknown[]]
	| [resolution: string, metadata?: LockDependencies, ...unknown[]];
type BunLock = Catalogs & {
	workspaces?: Record<string, LockWorkspace>;
	packages?: Record<string, BunLockedPackage>;
};

function lockDependencies(entry: LockDependencies | undefined): Record<string, string> {
	return { ...entry?.peerDependencies, ...entry?.optionalDependencies, ...entry?.dependencies };
}

/** Project the workspace's lock records and the catalog entries those records consume. */
function bunWorkspaceDependencyInput(
	revision: string, def: ComponentDef, includeDevDependencies: boolean, root?: Root,
): { path: string; content: string } | null {
	if (def.kind !== 'typescript' || !def.path) return null;
	const workspaceFiles = readFiles(revision, ['bun.lock', 'package.json'], root);
	const rawLock = workspaceFiles.get('bun.lock') ?? null;
	if (rawLock === null) return null;
	let lock: BunLock | null;
	try {
		lock = Bun.JSON5.parse(rawLock) as BunLock | null;
	} catch {
		// Historical text lockfiles may use an older format.
		return null;
	}
	if (!lock) return null;
	const scope = lock.workspaces?.[def.path];
	if (!scope?.name || !lock.packages) return null;
	const rootPackage = Bun.JSON5.parse(workspaceFiles.get('package.json') ?? '{}') as (Catalogs & { workspaces?: Catalogs }) | null;
	const catalogSources = [rootPackage, rootPackage?.workspaces, lock];

	function catalogRangeFor(name: string, spec: string): string | undefined {
		const prefix = 'catalog:';
		if (!spec.startsWith(prefix)) return undefined;
		const group = spec.slice(prefix.length);
		for (const source of catalogSources) {
			const catalog = group ? source?.catalogs?.[group] : source?.catalog;
			if (catalog && Object.hasOwn(catalog, name)) return catalog[name];
		}
		return undefined;
	}

	type Edge = { name: string; spec: string; ancestry: string[] };
	const edges: Edge[] = [];
	const requested = new Map<string, { spec: string; catalogRange?: string }>();
	const resolved = new Map<string, BunLockedPackage>();
	const enqueue = (dependencies: Record<string, string>, ancestry: string[]) => {
		for (const [name, spec] of Object.entries(dependencies)) edges.push({ name, spec, ancestry });
	};
	enqueue({ ...(includeDevDependencies ? scope.devDependencies : undefined), ...lockDependencies(scope) }, [scope.name]);
	if (!edges.length) return null;
	for (const { name, spec, ancestry } of edges) {
		requested.set([...ancestry, name].join('/'), { spec, catalogRange: catalogRangeFor(name, spec) });
		// Nested entries are more specific than hoisted entries. Keep scoped
		// package names as single segments when moving to the next parent.
		for (let depth = ancestry.length; depth >= 0; depth--) {
			const position = [...ancestry.slice(0, depth), name];
			const key = position.join('/');
			if (!Object.hasOwn(lock.packages, key)) continue;
			const pkg = lock.packages[key]!;
			if (!resolved.has(key)) {
				resolved.set(key, pkg);
				const localPath = pkg[0].split('@workspace:')[1];
				const localWorkspace = localPath ? lock.workspaces?.[localPath] : undefined;
				const metadata = typeof pkg[1] === 'string' ? pkg[2] as LockDependencies : pkg[1];
				enqueue(lockDependencies(localWorkspace ?? metadata), localWorkspace?.name ? [localWorkspace.name] : position);
			}
			break;
		}
	}
	return {
		path: 'bun.lock',
		content: hashJson({ requested: Object.fromEntries(requested), resolved: Object.fromEntries(resolved) }),
	};
}

/** Hash the component manifest, local locks, and consumed Bun workspace graph. */
export function dependenciesHash(revision: string, def: ComponentDef, root?: Root): string {
	const files: Array<{ path: string; content: string }> = [];
	const workspaceInput = bunWorkspaceDependencyInput(revision, def, false, root);
	if (workspaceInput) files.push(workspaceInput);
	const manifest = def.manifest ? readFile(revision, def.manifest, root) : null;
	if (def.manifest && manifest !== null) {
		const content = def.kind === 'rust' ? rustDependencyManifest(manifest, def) : stripVersion(manifest, def);
		files.push({ path: canonicalRepositoryPath(def.manifest), content });
	}
	for (const lock of ownLockfiles(revision, def, root)) {
		const raw = readFile(revision, lock, root);
		if (raw === null) continue;
		const isCargoLock = lock === 'Cargo.lock' || lock.endsWith('/Cargo.lock');
		const content = def.kind === 'rust' && isCargoLock && manifest !== null ? rustDependencyLock(raw, manifest) : raw;
		files.push({ path: canonicalRepositoryPath(lock), content });
	}
	return hashFiles(files);
}

/**
 * The files that make up the component's SOURCE: the production code it
 * ships, without the manifest, the lockfiles and the build configuration
 * (those have their own fingerprints).
 */
export function sourceFiles(revision: string, def: ComponentDef, root?: Root): string[] {
	const locks = ownLockfiles(revision, def, root);
	return productionFiles(revision, def, root).filter((file) => file !== def.manifest && !locks.includes(file));
}

/**
 * The files that make up the published ARTIFACT: everything the component
 * ships, including the manifest, the lockfile and the assets.
 */
export function artifactFiles(revision: string, def: ComponentDef, root?: Root): string[] {
	const files = productionFiles(revision, def, root);
	if (def.packageReadme && readFile(revision, def.packageReadme, root) !== null) files.push(def.packageReadme);
	return files.sort();
}

/**
 * The source fingerprint: the production code the component ships. The
 * manifest, the lockfiles and the build configuration are NOT here (they
 * have their own fingerprints); the version literal is stripped.
 */
export function implementationHash(revision: string, def: ComponentDef, root?: Root, componentId?: string): string {
	const files: Array<{ path: string; content: string }> = [];
	const paths = sourceFiles(revision, def, root);
	const contents = readFiles(revision, paths, root);
	for (const path of paths) {
		const content = contents.get(path);
		if (content === null || content === undefined) continue;
		files.push({ path: canonicalRepositoryPath(path), content: stripClassificationVersion(content, def, path, componentId) });
	}
	return hashFiles(files);
}

/**
 * The build-input fingerprint: everything the build reads — the code, the
 * dependency set and the build configuration.
 */
export function buildInputHash(revision: string, def: ComponentDef, root?: Root): string {
	const files: Array<{ path: string; content: string }> = [];
	const workspaceInput = bunWorkspaceDependencyInput(revision, def, true, root);
	if (workspaceInput) files.push(workspaceInput);
	const paths = productionFiles(revision, def, root).filter((path) => BUILD_CONFIG.test(path)
		|| /\.(rs|ts|tsx|js|mjs|cjs|py|php|json|css|scss|sass|html)$/i.test(path)
		|| def.productionInputs?.some((input) => matchesProductionInput(input, path)));
	const contents = readFiles(revision, paths, root);
	for (const path of paths) {
		const content = contents.get(path);
		if (content === null || content === undefined) continue;
		files.push({ path: canonicalRepositoryPath(path), content: stripVersion(content, def) });
	}
	return hashFiles(files);
}

/**
 * The artifact fingerprint: what the published artifact CONTAINS. Unlike
 * the source fingerprint it includes the manifest, the lockfile and every
 * asset (images, schemas) that ships — those are part of the artifact even
 * though they are not source code.
 */
export function packageHash(revision: string, def: ComponentDef, root?: Root, componentId?: string): string {
	const files: Array<{ path: string; content: string }> = [];
	const paths = artifactFiles(revision, def, root);
	const contents = readFiles(revision, paths, root);
	for (const path of paths) {
		const content = contents.get(path);
		if (content === null || content === undefined) continue;
		files.push({ path: canonicalRepositoryPath(path), content: stripClassificationVersion(content, def, path, componentId) });
	}
	if (!files.length) return hashJson({ empty: true });
	return hashFiles(files);
}

/** Remove the version literal from a manifest so a bump is not a change. */
export function stripVersion(content: string, def: ComponentDef): string {
	if (!def.versionField) return content;
	const key = def.versionField.split('.').pop() ?? 'version';
	const re = new RegExp(`("${key}"\\s*:\\s*")[^"]+(")`, 'g');
	return content.replace(re, `$1<version>$2`).replace(new RegExp(`^(\\s*${key}\\s*=\\s*")[^"]+(")`, 'gm'), `$1<version>$2`);
}

/**
 * Classification ignores generated release-projected version literals, just
 * as it ignores the component manifest version. Build-input fingerprints
 * intentionally call stripVersion directly and therefore retain these exact
 * generated inputs as evidence of what was built.
 */
function stripClassificationVersion(content: string, def: ComponentDef, file: string, componentId?: string): string {
	const component = componentId ?? (def.kind === 'typescript' ? 'ts' : def.kind);
	if (versionFilePathFor(component, def.path) !== file) return stripVersion(content, def);
	return stripVersion(content, def)
		.replace(/(\b(?:BINDING_VERSION|CORE_VERSION|CORE_VERSION_RANGE|PREVIEW_VERSION)\b\s*(?:=|:)\s*)(["'])(?:[^"']*)(\2)/g, '$1$2<version>$3');
}
