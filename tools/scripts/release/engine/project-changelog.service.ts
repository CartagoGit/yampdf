import { git, readFile, type Root } from './git.helper.ts';
import { hashJson } from './hash.helper.ts';
import { legacyComponentLayout, loadRegistryAt, productionInputPaths, type ComponentDef, type Registry } from './registry.helper.ts';
import { dependenciesHash, matchesProductionInput } from './fingerprint.service.ts';
import { insertReleaseAfterSection, replaceReleaseSection } from './changelog-section.service.ts';
import type { CompatibilityEntry, CompatibilityManifest } from './compatibility.service.ts';
import { versionFilePath, versionFileSource } from './version_files.service.ts';
import { formatManifestVersion, parseVersion, tryParseVersion } from './version.helper.ts';
import { nativeWorkerOptionalDependencies } from '../../../../libs/native/platform-package.service.ts';
import type { ReleasePlan } from './planner.service.ts';

const SECTIONS = ['Added', 'Changed', 'Fixed', 'Security'] as const;
type Section = typeof SECTIONS[number];
const RELEASE_TYPES = new Set(['feat', 'fix', 'perf', 'refactor', 'security']);
const MAINTENANCE = new Set(['ci', 'test', 'tests', 'delendai', 'ledger']);
const PREPARATION_SUBJECT = /^Prepare YamPdf (\S+)(?: (?:pre-alpha|alpha|beta|production))?(?: Git)? release$/u;
type JsonRecord = Record<string, unknown>;

/** Match only the single declared version field of a generated manifest. */
function removeProjectedVersion(manifest: JsonRecord, field: string, version: string): boolean {
	const parts = field.split('.');
	let owner = manifest;
	for (const segment of parts.slice(0, -1)) {
		const child = owner[segment];
		if (!child || typeof child !== 'object' || Array.isArray(child)) return false;
		owner = child as JsonRecord;
	}
	const key = parts.at(-1)!;
	if (owner[key] !== version) return false;
	delete owner[key];
	return true;
}

function isProjectedManifest(
	beforeRaw: string, afterRaw: string, def: ComponentDef, before: CompatibilityEntry, after: CompatibilityEntry,
): boolean {
	const oldRange = before.coreVersionRange;
	const newRange = after.coreVersionRange;
	if (oldRange !== newRange) {
		// Prepare adopts the new core by changing its one existing range token.
		if (!oldRange || !newRange || before.coreVersion === after.coreVersion) return false;
		const quoted = JSON.stringify(oldRange);
		if (beforeRaw.split(quoted).length !== 2) return false;
		beforeRaw = beforeRaw.replace(quoted, JSON.stringify(newRange));
	}
	const parseManifest = def.manifest?.endsWith('.toml') ? Bun.TOML.parse : JSON.parse;
	const from = parseManifest(beforeRaw) as JsonRecord;
	const to = parseManifest(afterRaw) as JsonRecord;
	if (!removeProjectedVersion(from, def.versionField!, formatManifestVersion(parseVersion(before.version), def.kind))
		|| !removeProjectedVersion(to, def.versionField!, formatManifestVersion(parseVersion(after.version), def.kind))) return false;
	if (after.component === 'ts' && hashJson(from.optionalDependencies) !== hashJson(to.optionalDependencies)) {
		if (!before.coreVersion || !after.coreVersion
			|| hashJson(from.optionalDependencies) !== hashJson(nativeWorkerOptionalDependencies(before.coreVersion))
			|| hashJson(to.optionalDependencies) !== hashJson(nativeWorkerOptionalDependencies(after.coreVersion))) return false;
		delete from.optionalDependencies;
		delete to.optionalDependencies;
	}
	return hashJson(from) === hashJson(to);
}

/** Older preparation commits lacked the conventional release scope. Require generated tree evidence. */
function isHistoricalPreparation(sha: string, subject: string, root: Root): boolean {
	const version = PREPARATION_SUBJECT.exec(subject)?.[1];
	if (!version || !tryParseVersion(version)) return false;
	const parent = `${sha}^`;
	try {
		const readJson = <T>(revision: string, path: string): T => JSON.parse(readFile(revision, path, root) ?? 'null') as T;
		const beforePackage = readJson<JsonRecord>(parent, 'package.json');
		const afterPackage = readJson<JsonRecord>(sha, 'package.json');
		const previousVersion = beforePackage.version;
		if (typeof previousVersion !== 'string' || previousVersion === version || !tryParseVersion(previousVersion)
			|| !removeProjectedVersion(beforePackage, 'version', previousVersion)
			|| !removeProjectedVersion(afterPackage, 'version', version)
			|| hashJson(beforePackage) !== hashJson(afterPackage)) return false;
		const ledger = (revision: string) => readJson<JsonRecord & { versions: Record<string, string> }>(revision, 'releases/state.json');
		const { versions: beforeVersions, ...beforeState } = ledger(parent);
		const { versions: afterVersions, ...afterState } = ledger(sha);
		if (hashJson(beforeVersions) === hashJson(afterVersions) || hashJson(beforeState) !== hashJson(afterState)) return false;
		const registry = loadRegistryAt(sha, root);
		const beforeCompatibility = readJson<CompatibilityManifest>(parent, 'releases/compatibility.json');
		const afterCompatibility = readJson<CompatibilityManifest>(sha, 'releases/compatibility.json');
		const changelog = readFile(sha, 'CHANGELOG.md', root);
		if (!registry || !changelog?.split('\n').some((line) => line.startsWith(`## [${version}] - `))) return false;

		const changed = new Set(git(['diff', '--no-ext-diff', '--no-renames', '--name-only', '-z', parent, sha], root).split('\0').filter(Boolean));
		const generated = new Set(['package.json', 'CHANGELOG.md', 'releases/state.json', 'releases/compatibility.json']);
		for (const path of generated) if (!changed.has(path)) return false;
		for (const [id, def] of Object.entries(registry.components)) {
			const before = beforeCompatibility.components[id];
			const after = afterCompatibility.components[id];
			if (after?.component !== id || after.path !== def.path || after.version !== (afterVersions[id] ?? '0.0.0')) return false;
			if (def.tagPrefix) generated.add(`${def.path}/CHANGELOG.md`);
			const constant = versionFilePath(after);
			if (constant && changed.has(constant) && readFile(sha, constant, root) === versionFileSource(after)) generated.add(constant);
			if (def.manifest && def.versionField && changed.has(def.manifest)) {
				const oldManifest = readFile(parent, def.manifest, root);
				const newManifest = readFile(sha, def.manifest, root);
				if (!before || before.version !== beforeVersions[id] || !oldManifest || !newManifest
					|| !isProjectedManifest(oldManifest, newManifest, def, before, after)) return false;
				generated.add(def.manifest);
			}
			const lock = `${def.path}/Cargo.lock`;
			if (def.kind === 'rust' && changed.has(lock)
				&& dependenciesHash(parent, def, root) === dependenciesHash(sha, def, root)) generated.add(lock);
		}
		return [...changed].every((path) => generated.has(path));
	} catch {
		// Older or incomplete metadata cannot establish preparation provenance.
		return false;
	}
}

export interface ReleaseHistoryScope {
	readonly productionPaths: readonly string[];
	/** Explicit project tooling inputs or the whole repository for historical fallback. */
	readonly additionalPaths?: readonly string[];
}

/** Retain both names during a layout migration and honor recorded shared inputs. */
export function componentReleasePaths(target: ComponentDef, historical?: ComponentDef): string[] {
	const legacy = legacyComponentLayout(target);
	const baseline = historical ?? legacy;
	return [...new Set([
		...productionInputPaths(target),
		...productionInputPaths({
			...baseline,
			productionInputs: baseline.productionInputs ?? legacy.productionInputs,
		}),
	])];
}

export function releaseHistoryPaths(scope: ReleaseHistoryScope): string[] {
	return [...new Set([...scope.productionPaths, ...(scope.additionalPaths ?? [])])];
}

function matchesScope(scope: ReleaseHistoryScope, path: string): boolean {
	return scope.productionPaths.some((input) => matchesProductionInput(input, path))
		|| (scope.additionalPaths?.some((input) => input === '.' || path === input || path.startsWith(`${input}/`)) ?? false);
}

export function scopedReleaseDiffPaths(baseline: string, target: string, scope: ReleaseHistoryScope, root: Root): string[] {
	const paths = releaseHistoryPaths(scope);
	if (paths.length === 0 || baseline === target) return [];
	return git(['--literal-pathspecs', 'diff', '--no-ext-diff', '--no-renames', '--name-only', '-z', baseline, target, '--', ...paths], root)
		.split('\0').filter((path) => path !== '' && matchesScope(scope, path));
}

/** Read subjects with their changed paths so a docs-only fix cannot enter a production changelog. */
export function scopedReleaseCommits(baseline: string | null, target: string, scope: ReleaseHistoryScope, root: Root): { sha: string; subject: string }[] {
	const paths = releaseHistoryPaths(scope);
	if (paths.length === 0 || baseline === target) return [];
	// A commit header starts with a NUL. The previous path list ends in a
	// NUL and Git adds one more separator between commits. A path or
	// subject cannot contain a NUL, so this also handles hexadecimal names.
	const raw = git(['--literal-pathspecs', 'log', '--no-merges', '--no-renames', '--reverse', '--topo-order', '--name-only', '-z',
		'--format=format:%x00%h%x00%s%x00', ...(baseline === null ? ['--root', target] : [`${baseline}..${target}`]),
		'--', ...paths], root);
	if (!raw) return [];
	if (!raw.startsWith('\0')) throw new Error('Malformed release history from Git');
	const commits: { sha: string; subject: string }[] = [];
	for (const entry of raw.slice(1).split('\0\0\0')) {
		const [sha, subject, firstPath = '', ...remainingPaths] = entry.split('\0');
		if (!sha || subject === undefined) throw new Error('Malformed release history from Git');
		const changedPaths = [firstPath.replace(/^\n/u, ''), ...remainingPaths];
		if (changedPaths.some((path) => path !== '' && matchesScope(scope, path))) commits.push({ sha, subject });
	}
	return commits;
}

export function projectChangeNotes(baseline: string, target: string, scope: ReleaseHistoryScope, root: Root): string {
	const commits = scopedReleaseCommits(baseline, target, scope, root);
	const sections = new Map<Section, string[]>(SECTIONS.map((section) => [section, []]));
	const seen = new Set<string>();
	for (const { sha, subject } of commits) {
		const plain = subject.trim();
		if (!plain || /^(?:fixup|squash|amend)! /u.test(plain)) continue;
		const conventional = /^([a-z][a-z-]*)(?:\(([^)]+)\))?!?: (.+)$/u.exec(plain);
		const [, type = '', commitScope = '', description = plain] = conventional ?? [];
		if ((type && !RELEASE_TYPES.has(type)) || MAINTENANCE.has(commitScope) || seen.has(description)) continue;
		if (!type && isHistoricalPreparation(sha, plain, root)) continue;
		seen.add(description);
		const section = type === 'security' || commitScope === 'security' ? 'Security'
			: type === 'feat' ? 'Added' : type === 'fix' ? 'Fixed' : 'Changed';
		const title = description.charAt(0).toUpperCase() + description.slice(1);
		sections.get(section)!.push(title.replace(/[\\`*_\[\]<>]/gu, '\\$&'));
	}
	return SECTIONS.flatMap((section) => {
		const entries = sections.get(section)!;
		return entries.length ? [`### ${section}\n\n${entries.map((entry) => `- ${entry}`).join('\n')}`] : [];
	}).join('\n\n');
}

export function insertProjectRelease(changelog: string, version: string, date: string, summary: readonly string[]): string {
	const releaseHeading = `## [${version}] - `;
	const existing = replaceReleaseSection(changelog, (heading) => heading.startsWith(releaseHeading), summary.filter(Boolean).join('\n\n'));
	if (existing !== null) return existing;
	const inserted = insertReleaseAfterSection(changelog, (heading) => heading === '## [Unreleased]',
		`${releaseHeading}${date}\n\n${summary.filter(Boolean).join('\n\n')}`);
	if (inserted === null) throw new Error('CHANGELOG.md has no Unreleased heading');
	return inserted;
}


export function preparedProjectManifest(manifest: string, version: string): string {
	return manifest.replace(/("version"\s*:\s*")[^"]+("\s*)/u, `$1${version}$2`);
}

export function preparedProjectChangelog(changelog: string, plan: ReleasePlan, registry: Registry, date: string, root: Root): string {
	const historical = loadRegistryAt(plan.baseline, root)?.components ?? {};
	const productionPaths = [
		'tools/scripts/package', 'docker/toolbox',
		...Object.entries(registry.components).flatMap(([id, definition]) => componentReleasePaths(definition, historical[id])),
		...Object.entries(historical).filter(([id]) => !registry.components[id]).flatMap(([, definition]) => componentReleasePaths(definition, definition)),
	];
	const scope = { productionPaths, additionalPaths: ['.github/dependabot.yml'] };
	const components = plan.components.filter((component) => component.publish)
		.map((component) => `- ${component.title} ${component.nextVersion}. See [component changelog](${registry.components[component.component]!.path}/CHANGELOG.md).`);
	return insertProjectRelease(changelog, plan.project.nextVersion, date, [
		`Lifecycle stage: ${plan.project.stage}.`, components.join('\n'), projectChangeNotes(plan.baseline, plan.target, scope, root),
	]);
}
