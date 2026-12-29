#!/usr/bin/env bun
// Release Engine — record a release in the ledger. After `release.script.ts
// finish` cuts a release, this writes releases/state.json with what was
// ACTUALLY released: the tag, the revision it points at and the version
// every component carried AT THAT REVISION (read from the tagged commit,
// never from the working checkout — a checkout can be ahead of the tag).
//
// The ledger is the human-readable trace; the engine's baseline comes from
// each component's own release tag, so a stale ledger can never make the
// engine mis-version. This file records the per-component history: which
// version each component shipped, at which commit, and which core version
// each binding was certified against.
//
// Usage:
//   bun tools/scripts/release/engine/record.script.ts --revision=<sha> --tag=v0.6.1
// Tools convention §3.1 (TS+Bun).
import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { composerAliasQualificationAt, qualifiedComposerTagAt } from './composer-alias-qualification.service.ts';
import { goModuleTagAt, loadRegistry, loadRegistryAt, parseReleaseTag, ROOT } from './registry.helper.ts';
import { originProjectTagDefersRegistryAliases, projectTagDefersRegistryAliases } from './release-registry-scope.service.ts';
import { assertPreAlphaQualificationReplacement, componentVersionAt, readManifestVersion, type AlphaQualificationLedger } from './planner.service.ts';
import { git, readFile as readRevisionFile } from './git.helper.ts';
import { canonicalManifestVersion } from './version.helper.ts';
import { lifecycleStageFromPolicy, versionStage } from './lifecycle.helper.ts';
import { compactReleaseCandidates } from '../../cache/release-candidate-cache.service.ts';
import { adoptedCoreVersionAtRelease } from './php-worker-adoption.service.ts';

const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
	const hit = args.find((a) => a.startsWith(`--${name}=`));
	return hit?.slice(name.length + 3);
};
const revision = flag('revision');
const tag = flag('tag');
if (!revision || !tag || parseReleaseTag(tag)?.prefix !== 'v') {
	console.error('usage: record.script.ts --revision=<sha> --tag=v0.6.1');
	process.exit(1);
}

const releaseRevision = git(['rev-parse', '--verify', `refs/tags/${tag}^{commit}`]).trim();
const requestedRevision = git(['rev-parse', '--verify', '--end-of-options', `${revision}^{commit}`]).trim();
if (releaseRevision !== requestedRevision) {
	console.error(`${tag} points at ${releaseRevision}; refusing to record ${requestedRevision}`);
	process.exit(1);
}
git(['merge-base', '--is-ancestor', releaseRevision, 'origin/main']);
const hasOrigin = git(['remote']).split(/\r?\n/u).includes('origin');
const deferRegistryAliases = hasOrigin && originProjectTagDefersRegistryAliases(tag, releaseRevision, ROOT);
if (!hasOrigin && projectTagDefersRegistryAliases(tag, releaseRevision, ROOT)) {
	throw new Error('Cannot record a deferred registry scope without the origin project tag');
}

const registry = loadRegistryAt(releaseRevision, ROOT);
if (!registry) throw new Error(`No component registry at ${releaseRevision}`);
const releaseLedger = JSON.parse(readRevisionFile(releaseRevision, 'releases/state.json') ?? '{}') as AlphaQualificationLedger;
const taggedPolicy = readRevisionFile(releaseRevision, 'releases/policy.json');
const taggedStage = taggedPolicy === null ? versionStage(tag.slice(1)) : lifecycleStageFromPolicy(taggedPolicy);
const workingRegistry = loadRegistry(ROOT);
const ledgerPath = join(ROOT, 'releases/state.json');
const ledgerBefore = readFileSync(ledgerPath, 'utf8');
const ledger = JSON.parse(ledgerBefore) as {
	versions: Record<string, string>;
	published: Record<string, string>;
	components?: Record<string, unknown>;
	lastRelease?: { tag: string; revision: string; versions: Record<string, string>; registryAliasesDeferred?: true };
	publishedAt?: string;
	publishedBy?: string;
} & AlphaQualificationLedger;
if (ledger.lastRelease?.revision) {
	git(['merge-base', '--is-ancestor', ledger.lastRelease.revision, releaseRevision]);
}

// The version each component carried at the tagged revision.
const versions: Record<string, string> = {};
const carriedVersions: Record<string, string> = {};
for (const [id, def] of Object.entries(registry.components)) {
	if (!def.tagPrefix) continue;
	const version = componentVersionAt(releaseRevision, id, def, ROOT);
	if (version === '0.0.0' && !def.publishable) continue;
	versions[id] = version;
	const working = workingRegistry.components[id];
	if (working?.versionSource !== 'ledger' && working?.manifest && working.versionField) {
		carriedVersions[id] = canonicalManifestVersion(
			readManifestVersion(readFileSync(join(ROOT, working.manifest), 'utf8'), working), working.kind,
		);
	}
}

// Per-component history: what shipped, where, and what it was built on.
const components: Record<string, unknown> = { ...(ledger.components ?? {}) };
for (const [id, def] of Object.entries(registry.components)) {
	if (!versions[id]) continue;
	const previous = (ledger.components?.[id] ?? {}) as Record<string, unknown>;
	const version = versions[id]!;
	const componentTag = `${def.tagPrefix}${version}`;
	const existing = git(['tag', '--list', componentTag]).trim();
	if (!existing && (!def.publishable || def.versionSource === 'ledger')) throw new Error(`Missing component tag ${componentTag}`);
	if (def.versionSource === 'ledger' && git(['cat-file', '-t', `refs/tags/${componentTag}`], ROOT).trim() !== 'tag') {
		throw new Error(`${componentTag} must be an annotated component tag`);
	}
	const releasedCommit = existing ? git(['rev-parse', '--verify', `refs/tags/${componentTag}^{commit}`]).trim() : releaseRevision;
	git(['merge-base', '--is-ancestor', releasedCommit, releaseRevision]);
	if (version !== releaseLedger.lastRelease?.versions?.[id]) {
		if (def.versionSource === 'ledger' && releasedCommit !== releaseRevision) {
			throw new Error(`${componentTag} must point at ${releaseRevision}`);
		}
		const moduleTag = goModuleTagAt(def, version, releaseRevision) ?? qualifiedComposerTagAt(def, version, releaseRevision);
		if (moduleTag && (!deferRegistryAliases || git(['tag', '--list', moduleTag]).trim())) {
			const moduleCommit = git(['rev-parse', '--verify', `refs/tags/${moduleTag}^{commit}`]).trim();
			if (moduleCommit !== releaseRevision || releasedCommit !== releaseRevision) {
				throw new Error(`${moduleTag} and ${componentTag} must both point at ${releaseRevision}`);
			}
		}
	}
	const core = registry.components.core;
	const adoptedCoreVersion = core && def.dependsOn.includes('core')
		? adoptedCoreVersionAtRelease(id, def, releasedCommit, ROOT)
		: null;
	const qualification = def.composerVersionAlias ? composerAliasQualificationAt(def, version, releaseRevision) : null;
	const composerAlias = def.composerVersionAlias && qualification?.status !== 'deferred' ? git(['tag', '--list', version]).trim() : '';
	if (composerAlias && git(['rev-parse', '--verify', `refs/tags/${composerAlias}^{commit}`]).trim() !== releasedCommit) {
		throw new Error(`Composer alias ${composerAlias} must match ${componentTag}`);
	}
	components[id] = {
		...(composerAlias ? { composerTag: composerAlias } : {}),
		...(qualification && def.composerAliasQualification ? { composerAlias: qualification } : {}),
		releasedVersion: versions[id],
		releasedCommit,
		publishedVersion: (ledger.published?.[id] as string | undefined) ?? null,
		...(adoptedCoreVersion ? { adoptedCoreVersion } : {}),
		...(previous.publishedVersion ? { lastPublishedVersion: previous.publishedVersion } : {}),
	};
}

if (taggedStage === 'pre-alpha' && ledger.alphaQualificationTarget !== undefined) {
	const php = components.php as { composerTag?: string; composerAlias?: { status?: string } } | undefined;
	const composerAlias = php?.composerAlias?.status === 'qualified' ? php.composerTag ?? null : null;
	if (assertPreAlphaQualificationReplacement(ledger, { tag, revision: releaseRevision }, versions.php, composerAlias, deferRegistryAliases)) {
		if (releaseLedger.lastRelease?.tag !== ledger.lastRelease?.tag || releaseLedger.lastRelease?.revision !== ledger.lastRelease?.revision
			|| !assertPreAlphaQualificationReplacement(releaseLedger, { tag, revision: releaseRevision }, versions.php, composerAlias, deferRegistryAliases)) {
			throw new Error('The tagged release does not carry the matching Composer repair intent');
		}
		if (git(['cat-file', '-t', `refs/tags/${composerAlias}`], ROOT).trim() !== 'tag') {
			throw new Error('The PHP qualification repair requires an annotated Composer alias');
		}
		ledger.alphaQualificationTarget = { tag, commit: releaseRevision };
		delete ledger.alphaQualificationRepair;
	}
}

ledger.versions = { ...ledger.versions, ...carriedVersions };
ledger.published = ledger.published ?? {};
ledger.components = components;
ledger.lastRelease = { tag, revision: releaseRevision, versions, ...(deferRegistryAliases ? { registryAliasesDeferred: true } : {}) };
ledger.publishedAt = ledger.publishedAt ?? '';
ledger.publishedBy = ledger.publishedBy ?? '';

const ledgerAfter = `${JSON.stringify(ledger, null, 2)}\n`;
if (ledgerAfter !== ledgerBefore) {
	const pending = mkdtempSync(join(dirname(ledgerPath), '.record-release-'));
	try {
		const nextPath = join(pending, 'state.json');
		writeFileSync(nextPath, ledgerAfter, { flag: 'wx', mode: 0o644 });
		if (readFileSync(ledgerPath, 'utf8') !== ledgerBefore) throw new Error('Release ledger changed during recording');
		renameSync(nextPath, ledgerPath);
	} finally { rmSync(pending, { recursive: true, force: true }); }
}
compactReleaseCandidates(ROOT, releaseRevision);
console.log(`recorded ${tag} (${releaseRevision.slice(0, 7)}) in releases/state.json:`);
for (const [id, v] of Object.entries(versions)) console.log(`  ${id}: ${v}`);
