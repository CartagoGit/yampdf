#!/usr/bin/env bun
// Release Engine — `prepare`: apply the computed plan to the manifests and
// the ledger. MECHANICAL: the engine writes the versions it computed; a
// human never types a version. The command is idempotent and refuses to
// run when the plan has blockers.
//
// Usage:
//   bun tools/scripts/release/engine/prepare.script.ts [--prerelease=alpha|beta] [--dry-run] [--json]
//
// After `prepare`, the manifests carry the new versions and the ledger
// agrees with them (the validate gate enforces that agreement).
// Tools convention §3.1 (TS+Bun).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { loadRegistry, loadRegistryAt, projectRootComposerManifest, ROOT } from './registry.helper.ts';
import { git, readFile, tagRevision } from './git.helper.ts';
import { planRelease, loadPublishedState, resolveBaseline, loadReleasePolicy } from './planner.service.ts';
import type { ComponentDef } from './registry.helper.ts';
import { readCoreRequirement, satisfiesRange } from './compatibility.service.ts';
import { applyBump, compareVersions, formatManifestVersion, formatPep440Version, formatVersion, parseVersion, tryParseVersion } from './version.helper.ts';
import { readReleaseSectionBody, removeReleaseSection } from './changelog-section.service.ts';
import { writeComponentChangelogs } from './changelog_files.service.ts';
import { componentReleasePaths, insertProjectRelease, projectChangeNotes } from './project-changelog.service.ts';
import { managedWorkerAdoptionFromWorkingTree, phpCoreAdoptionFromWorkingTree } from './php-worker-adoption.service.ts';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const asJson = args.includes('--json');
const prereleaseFlags = args.filter((arg) => arg === '--prerelease' || arg.startsWith('--prerelease='));
const prereleaseValue = prereleaseFlags.length === 1 ? prereleaseFlags[0]!.slice('--prerelease='.length) : undefined;
const supersedeFlags = args.filter((arg) => arg === '--supersede-untagged' || arg.startsWith('--supersede-untagged='));
const supersede = supersedeFlags[0]?.slice('--supersede-untagged='.length);
if (supersedeFlags.length > 1 || (supersedeFlags.length === 1 && (!supersede || !tryParseVersion(supersede)))) {
	throw new Error('Use exactly one --supersede-untagged=VERSION');
}
const unknownOptions = args.filter((arg) => arg.startsWith('--') && !['--dry-run', '--json'].includes(arg)
	&& !prereleaseFlags.includes(arg) && !supersedeFlags.includes(arg));
if (unknownOptions.length > 0 || prereleaseFlags.length > 1 || (prereleaseFlags.length === 1 && prereleaseValue !== 'alpha' && prereleaseValue !== 'beta')) {
	throw new Error('Use exactly one --prerelease=alpha or --prerelease=beta to prepare a candidate');
}
const options = prereleaseValue === 'alpha' || prereleaseValue === 'beta' ? { prerelease: prereleaseValue } as const : {};

const registry = loadRegistry(ROOT);
const policy = loadReleasePolicy(ROOT);

const ledgerPath = join(ROOT, 'releases/state.json');
const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8')) as {
	versions: Record<string, string>;
	published: Record<string, string>;
	lastRelease: { tag: string; revision: string; versions: Record<string, string> };
};

const published = loadPublishedState(ROOT);
const target = 'HEAD';
const { revision: baseline } = resolveBaseline(published, target, ROOT, options);
const plan = planRelease(registry, published, baseline, target, policy, ROOT, options);

if (plan.blockers.length) {
	console.error('PREPARE BLOCKED:');
	for (const b of plan.blockers) console.error(`  - ${b}`);
	process.exit(1);
}
const phpPlan = plan.components.find((component) => component.component === 'php');
if (phpPlan) {
	const admittedPhpCore = phpCoreAdoptionFromWorkingTree(ROOT, true);
	if (phpPlan.adoptedCoreVersion !== admittedPhpCore) {
		throw new Error(`PHP plan adopts ${phpPlan.adoptedCoreVersion ?? '(none)'} but the admitted worker manifest pins ${admittedPhpCore}`);
	}
}

for (const component of plan.components) {
	const definition = registry.components[component.component]!;
	if (!definition.workerManifest) continue;
	const path = join(ROOT, definition.workerManifest);
	const workingManifest = existsSync(path) ? readFileSync(path, 'utf8') : null;
	if (workingManifest !== readFile(plan.target, definition.workerManifest, ROOT)) {
		throw new Error(`${component.component}: embedded worker manifest differs from the planned source revision`);
	}
	const pin = managedWorkerAdoptionFromWorkingTree(component.component, definition, ROOT, true);
	if (component.adoptedCoreVersion !== (pin?.coreVersion ?? null)) {
		throw new Error(`${component.component}: plan does not match the admitted worker manifest`);
	}
}

/** Write a version into a manifest, in the format that manifest uses. */
function writeManifestVersion(def: { manifest: string | null; versionField: string | null; kind: string }, version: string): string {
	const path = join(ROOT, def.manifest!);
	const before = readFileSync(path, 'utf8');
	const manifestVersion = formatManifestVersion(parseVersion(version), def.kind);
	const field = def.versionField!.includes('.')
		? /^(version\s*=\s*")[^"]+(")/m
		: /("version"\s*:\s*")[^"]+(")/;
	if (!field.test(before)) throw new Error(`${def.manifest}: no version field`);
	return before.replace(field, (_, start: string, end: string) => `${start}${manifestVersion}${end}`);
}

/**
 * Regenerate a Rust crate's lockfile after its version changed: the lock
 * pins the crate's own version, so it must follow the manifest.
 */
function syncRustLockfile(def: { manifest: string | null; path: string }): void {
	const crateDir = join(ROOT, def.path);
	if (!existsSync(join(crateDir, 'Cargo.lock'))) return;
	const manifest = readFileSync(join(ROOT, def.manifest!), 'utf8');
	const name = /^name\s*=\s*"([^"]+)"/m.exec(manifest)?.[1];
	if (!name) return;
	const r = spawnSync('cargo', ['update', '-p', name, '--offline'], {
		cwd: crateDir, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
	});
	if (r.status !== 0) throw new Error(`Could not update ${def.path}/Cargo.lock: ${r.stderr || r.error}`);
}

function adoptCore(def: ComponentDef, id: string, manifest: string, version: string): string {
	const { range, source } = readCoreRequirement(ROOT, id, def.kind, def.manifest);
	if (!range) throw new Error(`${source} has no declared core range`);
	if (satisfiesRange(version, range)) return manifest;
	const current = parseVersion(version);
	const upper = formatVersion(applyBump(current, current.major === 0 ? 'minor' : 'breaking', false));
	const lower = def.kind === 'python' ? formatPep440Version(current) : formatVersion(current);
	const next = `>=${lower}${def.kind === 'python' ? ',' : ' '}<${upper}`;
	const quoted = `"${range}"`;
	if (manifest.split(quoted).length !== 2) throw new Error(`${source} has an ambiguous core range`);
	return manifest.replace(quoted, `"${next}"`);
}

const projectManifestPath = join(ROOT, 'package.json');
const projectManifestBefore = readFileSync(projectManifestPath, 'utf8');
const projectManifest = JSON.parse(projectManifestBefore) as { version: string };
const { currentVersion, nextVersion, stage } = plan.project;
function isPublishedPrereleaseRecovery(version: string): boolean {
	if (plan.project.prerelease || stage !== 'pre-alpha' || tryParseVersion(version)?.prerelease?.channel !== 'alpha') return false;
	if (compareVersions(version, nextVersion) >= 0 || ledger.lastRelease?.tag !== `v${version}`) return false;
	const ref = `refs/tags/v${version}`;
	const revision = tagRevision(ref, ROOT);
	if (!revision || revision !== ledger.lastRelease.revision) return false;
	if (git(['cat-file', '-t', ref], ROOT).trim() !== 'tag') return false;
	try { git(['merge-base', '--is-ancestor', revision, target], ROOT); }
	catch { return false; }
	const manifest = readFile(revision, 'package.json', ROOT);
	return manifest !== null && JSON.parse(manifest).version === version;
}

const changelogPath = join(ROOT, 'CHANGELOG.md');
const previousDraftVersions = Object.fromEntries(Object.entries(ledger.versions)
	.filter(([id, version]) => ledger.lastRelease?.versions?.[id] !== version));

function isSupersededUnpublishedDraft(version: string): boolean {
	if (version !== projectManifest.version || compareVersions(version, currentVersion) <= 0
		|| compareVersions(version, nextVersion) >= 0) return false;
	if (ledger.lastRelease?.tag !== `v${currentVersion}`) return false;
	const committedManifest = readFile(target, 'package.json', ROOT);
	const committedNotes = readFile(target, 'CHANGELOG.md', ROOT);
	if (!committedManifest || JSON.parse(committedManifest).version !== version || !committedNotes) return false;
	const matchesDraft = (heading: string) => heading.startsWith(`## [${version}] - `);
	const draft = readReleaseSectionBody(committedNotes, matchesDraft);
	if (!draft?.startsWith('Lifecycle stage: ')
		|| readReleaseSectionBody(readFileSync(changelogPath, 'utf8'), matchesDraft) !== draft) return false;

	const tags = new Set([`v${version}`, `v${nextVersion}`]);
	for (const [id, draftVersion] of Object.entries(previousDraftVersions)) {
		const definition = registry.components[id];
		if (!tryParseVersion(draftVersion) || draftVersion === ledger.published[id]) return false;
		if (!definition?.tagPrefix) continue;
		tags.add(`${definition.tagPrefix}${draftVersion}`);
		if (definition.composerVersionAlias) tags.add(draftVersion);
		if (definition.goModuleRepository) tags.add(`${definition.path}/v${draftVersion}`);
	}
	const refs = [...tags].map((tag) => `refs/tags/${tag}`);
	return refs.every((ref) => !tagRevision(ref, ROOT))
		&& git(['ls-remote', '--tags', 'origin', ...refs], ROOT).trim() === '';
}

if (supersede && !isSupersededUnpublishedDraft(supersede)) {
	throw new Error(`Cannot supersede ${supersede}: expected the committed, untagged project draft before ${nextVersion}`);
}
if (projectManifest.version !== currentVersion && projectManifest.version !== nextVersion
	&& !supersede && !isPublishedPrereleaseRecovery(projectManifest.version)) {
	throw new Error(`package.json carries ${projectManifest.version}; expected ${currentVersion} or ${nextVersion}`);
}
const projectManifestAfter = projectManifestBefore.replace(/("version"\s*:\s*")[^"]+("\s*)/u, `$1${nextVersion}$2`);

function prepareProject(): void {
	if (!tagRevision(`v${nextVersion}`, ROOT)) {
		const existingChangelog = readFileSync(changelogPath, 'utf8');
		const changelog = supersede
			? removeReleaseSection(existingChangelog, (heading) => heading.startsWith(`## [${supersede}] - `))
			: existingChangelog;
		const historical = loadRegistryAt(plan.baseline)?.components ?? {};
		const productionPaths = [
			'tools/scripts/package', 'docker/toolbox',
			...Object.entries(registry.components).flatMap(([id, definition]) => componentReleasePaths(definition, historical[id])),
			...Object.entries(historical).filter(([id]) => !registry.components[id]).flatMap(([, definition]) => componentReleasePaths(definition, definition)),
		];
		const scope = { productionPaths, additionalPaths: ['.github/dependabot.yml'] };
		const components = plan.components.filter((component) => component.publish)
			.map((component) => `- ${component.title} ${component.nextVersion}. See [component changelog](${registry.components[component.component]!.path}/CHANGELOG.md).`);
		const updated = insertProjectRelease(changelog, nextVersion, new Date().toISOString().slice(0, 10), [
			`Lifecycle stage: ${stage}.`, components.join('\n'), projectChangeNotes(plan.baseline, plan.target, scope, ROOT),
		]);
		if (updated !== existingChangelog) writeFileSync(changelogPath, updated);
	}
	if (projectManifestAfter !== projectManifestBefore) writeFileSync(projectManifestPath, projectManifestAfter);
}

const prepared = plan.components.filter((component) => component.publish).map((component) => {
	const def = registry.components[component.component]!;
	const path = def.versionSource !== 'ledger' && def.manifest && def.versionField ? join(ROOT, def.manifest) : null;
	const before = path ? readFileSync(path, 'utf8') : null;
	const versioned = path ? writeManifestVersion(def, component.nextVersion) : null;
	const after = versioned && component.adoptedCoreVersion
		? adoptCore(def, component.component, versioned, component.adoptedCoreVersion) : versioned;
	return { component, def, path, before, after };
});
const changes: Array<{ component: string; from: string; to: string; registry: string | null }> = [];
for (const { component: c, def, path, before, after } of prepared) {
	const rootComposerPath = join(ROOT, 'composer.json');
	const rootComposer = def.composerVersionAlias && after !== null ? projectRootComposerManifest(after, def.path, c.nextVersion) : null;
	if (before === after && ledger.versions[c.component] === c.nextVersion
		&& (rootComposer === null || readFileSync(rootComposerPath, 'utf8') === rootComposer)) continue;
	changes.push({ component: c.component, from: c.currentVersion, to: c.nextVersion, registry: c.registry });
	if (!dryRun) {
		if (path && after !== null && before !== after) writeFileSync(path, after);
		if (rootComposer !== null) writeFileSync(rootComposerPath, rootComposer);
		ledger.versions[c.component] = c.nextVersion;
		// A Rust crate's lockfile pins the crate's OWN version: a manifest
		// bump without regenerating it leaves `cargo check --locked`
		// failing and a plain build silently rewriting the lock. The
		// release must carry a self-consistent lockfile.
		if (def.kind === 'rust') syncRustLockfile(def);
	}
}

if (!dryRun) {
	prepareProject();
	const written = writeComponentChangelogs(plan, registry, ledger.versions, ledger.versions.core ?? null, ROOT, previousDraftVersions);
	// Keep the draft versions available to a retry until all component notes are updated.
	writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
	if (!asJson) for (const path of written) console.log(`wrote ${path}`);
	const compatibility = spawnSync(process.execPath, [join(import.meta.dir, 'compatibility.script.ts')], {
		cwd: ROOT, encoding: 'utf8',
	});
	if (compatibility.status !== 0) throw new Error(compatibility.stderr || 'Could not generate release compatibility');
	if (!asJson) process.stdout.write(compatibility.stdout);
}

if (asJson) {
	console.log(JSON.stringify({ project: plan.project, changes, dryRun }, null, 2));
} else if (changes.length === 0 && plan.project.currentVersion === plan.project.nextVersion) {
	console.log('PREPARE: nothing to apply — every component already carries its computed version.');
} else {
	console.log(`PREPARE${dryRun ? ' (dry run)' : ''}: YamPdf ${plan.project.currentVersion} → ${plan.project.nextVersion}; ${changes.length} component changes`);
	for (const ch of changes) console.log(`  ${ch.component}: ${ch.from} → ${ch.to} (${ch.registry ?? 'no registry'})`);
	if (!dryRun) console.log('  manifests + releases/state.json updated');
}
