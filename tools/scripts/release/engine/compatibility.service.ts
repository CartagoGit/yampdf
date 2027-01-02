#!/usr/bin/env bun
// Release Engine — compatibility manifest. It answers, for every component:
// "which core version do I need, and which contract / worker-protocol / ABI
// versions do I understand?" The manifest is GENERATED from the registry
// (releases/components.json), the ledger (releases/state.json) and each
// binding's own manifest (where it declares the core range it requires).
// It is never hand-edited: the validate gate fails when it drifts.
//
// Tools convention §3.1 (TS+Bun).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ComponentDef, Registry } from './registry.helper.ts';
import { compareParsedVersions, parsePep440Version, type SemVer } from './version.helper.ts';
import { managedWorkerAdoptionFromWorkingTree, phpCoreAdoptionFromWorkingTree } from './php-worker-adoption.service.ts';

/** The neutral contract version every component speaks. */
export const CONTRACT_VERSION = 0;
/** The framed worker transport version (protocol v0). */
export const WORKER_PROTOCOL_VERSION = 0;
/** The C ABI version the native core exposes. */
export const ABI_VERSION = 0;

export interface CompatibilityEntry {
	/** Component id (as in the registry). */
	component: string;
	title: string;
	/** The version this component carries right now. */
	version: string;
	/** Where it is published (null = never published). */
	registry: string | null;
	/** Repository path of the component. */
	path: string;
	/** The core version this component was certified against (null for the core). */
	coreVersion: string | null;
	/** The core range this component declares it requires (null for the core). */
	coreVersionRange: string | null;
	/** Contract versions understood. */
	contractVersions: number[];
	/** Worker protocol versions understood. */
	workerProtocolVersions: number[];
	/** C ABI versions understood. */
	abiVersions: number[];
}

export interface CompatibilityManifest {
	schemaVersion: number;
	contractVersion: number;
	workerProtocolVersion: number;
	abiVersion: number;
	components: Record<string, CompatibilityEntry>;
}

/** Where a component declares the core range it requires. */
export interface CoreRequirement {
	/** The declared range (e.g. ">=0.1.0 <0.2.0"). */
	range: string | null;
	/** Which file it was read from (for the error message). */
	source: string;
}

/**
 * Read the core range a component declares. Each ecosystem keeps it in its
 * own manifest, in the same key name, so the requirement travels with the
 * package the user installs:
 *   npm     → package.json  "yampdfCore"
 *   python  → pyproject.toml [tool.yampdf] core
 *   packagist → composer.json extra["yampdf-core"]
 */
export function readCoreRequirement(root: string, componentId: string, kind: string, manifestPath: string | null, definition?: ComponentDef): CoreRequirement {
	if (definition?.workerManifest) {
		const pin = managedWorkerAdoptionFromWorkingTree(componentId, definition, root);
		return { range: pin ? `=${pin.coreVersion}` : null, source: definition.workerManifest };
	}
	const source = manifestPath ?? '(no manifest)';
	if (!manifestPath) return { range: null, source };
	const abs = join(root, manifestPath);
	if (!existsSync(abs)) return { range: null, source };
	return { range: parseCoreRange(readFileSync(abs, 'utf8'), kind), source };
}

/** Read the declared range from a working or historical manifest. */
export function parseCoreRange(raw: string, kind: string): string | null {
	if (kind === 'typescript') {
		const m = /"yampdfCore"\s*:\s*"([^"]+)"/.exec(raw);
		return m?.[1] ?? null;
	}
	if (kind === 'python') {
		// [tool.yampdf] section, `core = "..."` (PEP 440 or npm style).
		const section = /\[tool\.yampdf\]([\s\S]*?)(?=\n\[|$)/.exec(raw);
		const m = section ? /core\s*=\s*"([^"]+)"/.exec(section[1]!) : null;
		return m?.[1] ?? null;
	}
	if (kind === 'php') {
		const m = /"yampdf-core"\s*:\s*"([^"]+)"/.exec(raw);
		return m?.[1] ?? null;
	}
	return null;
}

/**
 * Does `version` satisfy `range`? The supported grammar is the one YamPdf
 * uses: comma or space separated terms, each an operator (`>=`, `>`, `<=`,
 * `<`, `=`) followed by a semver triple. An unknown term is NOT satisfied
 * (the conservative answer: the gate blocks rather than guesses).
 */
export function satisfiesRange(version: string, range: string): boolean {
	let v: SemVer;
	try { v = parsePep440Version(version); } catch { return false; }
	const terms = range.split(/[,\s]+/).filter(Boolean);
	if (!terms.length) return false;
	for (const term of terms) {
		const m = /^(>=|<=|>|<|=)?\s*(\d+\.\d+\.\d+(?:(?:-(?:alpha|beta)\.(?:0|[1-9]\d*))|(?:[ab](?:0|[1-9]\d*)))?)$/u.exec(term);
		if (!m) return false;
		let bound: SemVer;
		try { bound = parsePep440Version(m[2]!); } catch { return false; }
		const op = m[1] ?? '=';
		const c = compareParsedVersions(v, bound);
		if (op === '>=' && c < 0) return false;
		if (op === '>' && c <= 0) return false;
		if (op === '<=' && c > 0) return false;
		if (op === '<' && c >= 0) return false;
		if (op === '=' && c !== 0) return false;
	}
	return true;
}

/** Build the compatibility manifest from the registry and the ledger. */
export function buildCompatibility(
	registry: Registry,
	versions: Record<string, string>,
	root: string,
): CompatibilityManifest {
	const components: Record<string, CompatibilityEntry> = {};
	const phpAdoption = registry.components.php ? phpCoreAdoptionFromWorkingTree(root) : null;
	for (const [id, def] of Object.entries(registry.components)) {
		const version = versions[id] ?? '0.0.0';
		// The core itself needs no core; a component that is never published
		// (a developer tool) ships no package and declares nothing.
		const isCore = def.kind === 'rust' && def.dependsOn.length === 0;
		const ships = def.tagPrefix !== null;
		const req = (isCore || !ships) ? { range: null, source: isCore ? '(core)' : '(unversioned)' } : readCoreRequirement(root, id, def.kind, def.manifest, def);
		const stagedCore = def.workerManifest && req.range?.startsWith('=') ? req.range.slice(1) : null;
		components[id] = {
			component: id,
			title: def.title,
			version,
			registry: def.registry,
			path: def.path,
			coreVersion: (isCore || !ships) ? null : def.workerManifest ? stagedCore : id === 'php' ? phpAdoption! : (versions.core ?? null),
			coreVersionRange: req.range,
			contractVersions: [CONTRACT_VERSION],
			workerProtocolVersions: [WORKER_PROTOCOL_VERSION],
			abiVersions: [ABI_VERSION],
		};
	}
	return {
		schemaVersion: 1,
		contractVersion: CONTRACT_VERSION,
		workerProtocolVersion: WORKER_PROTOCOL_VERSION,
		abiVersion: ABI_VERSION,
		components,
	};
}

/** Canonical JSON: stable key order, so the file is diff-friendly. */
export function compatibilityJson(manifest: CompatibilityManifest): string {
	const ordered: Record<string, unknown> = {
		schemaVersion: manifest.schemaVersion,
		contractVersion: manifest.contractVersion,
		workerProtocolVersion: manifest.workerProtocolVersion,
		abiVersion: manifest.abiVersion,
		components: Object.fromEntries(
			Object.entries(manifest.components).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, c]) => [id, {
				component: c.component,
				title: c.title,
				version: c.version,
				registry: c.registry,
				path: c.path,
				coreVersion: c.coreVersion,
				coreVersionRange: c.coreVersionRange,
				contractVersions: c.contractVersions,
				workerProtocolVersions: c.workerProtocolVersions,
				abiVersions: c.abiVersions,
			}]),
		),
	};
	return `${JSON.stringify(ordered, null, 2)}\n`;
}

/** A problem found while checking the manifest against the repository. */
export interface CompatibilityProblem {
	component: string;
	problem: string;
}

/**
 * Compare the manifest on disk with what the engine would generate now,
 * and check the declarations themselves:
 *  - every binding that depends on the core declares a core range;
 *  - the adopted core version satisfies the declared range;
 *  - the contract/protocol/ABI versions are the ones the core speaks.
 */
export function checkCompatibility(
	registry: Registry,
	versions: Record<string, string>,
	root: string,
	file: string,
): CompatibilityProblem[] {
	const problems: CompatibilityProblem[] = [];
	const expectedManifest = buildCompatibility(registry, versions, root);
	const expected = compatibilityJson(expectedManifest);
	const abs = join(root, file);
	if (!existsSync(abs)) {
		problems.push({ component: '(manifest)', problem: `${file} is missing — run the compatibility generator` });
		return problems;
	}
	const actual = readFileSync(abs, 'utf8');
	if (actual.trim() !== expected.trim()) {
		// Name the component that drifted, not just the file.
		let named = false;
		try {
			const got = JSON.parse(actual) as CompatibilityManifest;
			const want = JSON.parse(expected) as CompatibilityManifest;
			for (const [id, c] of Object.entries(want.components)) {
				const g = got.components?.[id];
				if (!g) { problems.push({ component: id, problem: `${file} has no entry for ${id}` }); named = true; continue; }
				if (g.version !== c.version) { problems.push({ component: id, problem: `${file} says ${id} is ${g.version}; the ledger says ${c.version}` }); named = true; }
				if (g.coreVersion !== c.coreVersion) { problems.push({ component: id, problem: `${file} says ${id} targets core ${g.coreVersion}; it targets ${c.coreVersion}` }); named = true; }
				if (g.coreVersionRange !== c.coreVersionRange) { problems.push({ component: id, problem: `${file} says ${id} requires core "${g.coreVersionRange}"; the manifest declares "${c.coreVersionRange}"` }); named = true; }
			}
		} catch { /* unparseable: fall through to the generic problem */ }
		if (!named) problems.push({ component: '(manifest)', problem: `${file} has drifted from the generated compatibility manifest` });
	}
	// The declarations themselves must hold.
	for (const [id, def] of Object.entries(registry.components)) {
		if (def.kind === 'rust' && def.dependsOn.length === 0) continue;
		// A component that is never published ships no package: there is
		// nothing to declare a core requirement for.
		if (!def.publishable && !def.workerManifest) continue;
		const req = readCoreRequirement(root, id, def.kind, def.manifest, def);
		if (!req.range && !def.publishable) continue;
		if (!req.range) {
			problems.push({ component: id, problem: `${id} does not declare the core version range it requires (${req.source})` });
			continue;
		}
		const core = expectedManifest.components[id]?.coreVersion;
		if (!core || !versions.core) {
			problems.push({ component: id, problem: `the ledger has no core version to check ${id}'s requirement against` });
			continue;
		}
		if (!satisfiesRange(core, req.range)) {
			problems.push({ component: id, problem: `${id} requires core "${req.range}" but the ledger records core ${core}` });
		}
		if (compareParsedVersions(parsePep440Version(core), parsePep440Version(versions.core)) > 0) {
			problems.push({ component: id, problem: `${id} adopts core ${core}, newer than the ledger core ${versions.core}` });
		}
	}
	return problems;
}
