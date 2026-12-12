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
// one. And the dependency set is read from the component's OWN directory:
// the core's lockfile is core/Cargo.lock, not the repository root, so a
// lockfile outside a component never touches its fingerprint.
//
// Fingerprints are computed at a fixed git revision, so the same revision
// always yields the same value on any machine.
// Tools convention §3.1 (TS+Bun).
import { listFiles, readFile, type Root } from './git.helper.ts';
import { hashFiles, hashJson } from './hash.helper.ts';
import { canonicalRepositoryPath, productionInputPaths, type ComponentDef } from './registry.helper.ts';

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
	return (path === '' || file === path || file.startsWith(`${path}/`)) && !NEVER_SHIPS.test(file);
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
	const out: string[] = [];
	for (const name of LOCKFILES) {
		const path = def.path ? `${def.path}/${name}` : name;
		if (readFile(revision, path, root) !== null) out.push(path);
	}
	return out;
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
	for (const path of contractPaths(def)) {
		for (const f of listFiles(revision, path, root)) {
			const c = readFile(revision, f, root);
			if (c !== null) files.push({ path: canonicalRepositoryPath(f), content: c });
		}
	}
	return hashFiles(files);
}

/**
 * The production dependency fingerprint: the component's manifest (with
 * its version literal stripped — a bump is not a dependency change) plus
 * the lockfile that belongs to the component's OWN directory.
 */
export function dependenciesHash(revision: string, def: ComponentDef, root?: Root): string {
	const files: Array<{ path: string; content: string }> = [];
	const manifest = def.manifest ? readFile(revision, def.manifest, root) : null;
	if (def.manifest && manifest !== null) {
		files.push({ path: canonicalRepositoryPath(def.manifest), content: stripVersion(manifest, def) });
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
	return productionFiles(revision, def, root);
}

/**
 * The source fingerprint: the production code the component ships. The
 * manifest, the lockfiles and the build configuration are NOT here (they
 * have their own fingerprints); the version literal is stripped.
 */
export function implementationHash(revision: string, def: ComponentDef, root?: Root): string {
	const files: Array<{ path: string; content: string }> = [];
	for (const f of sourceFiles(revision, def, root)) {
		const c = readFile(revision, f, root);
		if (c === null) continue;
		files.push({ path: canonicalRepositoryPath(f), content: stripVersion(c, def) });
	}
	return hashFiles(files);
}

/**
 * The build-input fingerprint: everything the build reads — the code, the
 * dependency set and the build configuration.
 */
export function buildInputHash(revision: string, def: ComponentDef, root?: Root): string {
	const files: Array<{ path: string; content: string }> = [];
	for (const f of productionFiles(revision, def, root)) {
		if (!BUILD_CONFIG.test(f) && !/\.(rs|ts|tsx|js|mjs|cjs|py|php|json|css|scss|sass|html)$/i.test(f)
			&& !def.productionInputs?.some((path) => matchesProductionInput(path, f))) continue;
		const c = readFile(revision, f, root);
		if (c === null) continue;
		files.push({ path: canonicalRepositoryPath(f), content: stripVersion(c, def) });
	}
	return hashFiles(files);
}

/**
 * The artifact fingerprint: what the published artifact CONTAINS. Unlike
 * the source fingerprint it includes the manifest, the lockfile and every
 * asset (images, schemas) that ships — those are part of the artifact even
 * though they are not source code.
 */
export function packageHash(revision: string, def: ComponentDef, root?: Root): string {
	const files: Array<{ path: string; content: string }> = [];
	for (const f of artifactFiles(revision, def, root)) {
		const c = readFile(revision, f, root);
		if (c === null) continue;
		files.push({ path: canonicalRepositoryPath(f), content: stripVersion(c, def) });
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
