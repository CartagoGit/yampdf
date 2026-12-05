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
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadRegistry, ROOT } from './registry.helper.ts';
import { manifestVersion } from './planner.service.ts';
import { git } from './git.helper.ts';

const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
	const hit = args.find((a) => a.startsWith(`--${name}=`));
	return hit?.slice(name.length + 3);
};
const revision = flag('revision');
const tag = flag('tag');
if (!revision || !tag) {
	console.error('usage: record.script.ts --revision=<sha> --tag=v0.6.1');
	process.exit(1);
}

const registry = loadRegistry(ROOT);
const ledgerPath = join(ROOT, 'releases/state.json');
const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8')) as {
	versions: Record<string, string>;
	published: Record<string, string>;
	components?: Record<string, unknown>;
	lastRelease?: { tag: string; revision: string; versions: Record<string, string> };
	publishedAt?: string;
	publishedBy?: string;
};

// The version each component carried at the tagged revision.
const versions: Record<string, string> = {};
for (const [id, def] of Object.entries(registry.components)) {
	if (!def.publishable || !def.manifest || !def.versionField) continue;
	versions[id] = manifestVersion(revision, def);
}

// The core version the bindings were certified against at that revision.
let coreVersion = '';
try {
	coreVersion = manifestVersion(revision, registry.components.core!);
} catch {
	coreVersion = '';
}

// Per-component history: what shipped, where, and what it was built on.
const components: Record<string, unknown> = { ...(ledger.components ?? {}) };
for (const [id, def] of Object.entries(registry.components)) {
	if (!def.publishable) continue;
	const previous = (ledger.components?.[id] ?? {}) as Record<string, unknown>;
	const releasedCommit = (() => {
		try {
			return git(['rev-list', '-n', '1', `${def.tagPrefix}${versions[id]}`]);
		} catch {
			return revision;
		}
	})();
	components[id] = {
		releasedVersion: versions[id],
		releasedCommit,
		publishedVersion: (ledger.published?.[id] as string | undefined) ?? null,
		...(def.dependsOn.includes('core') ? { adoptedCoreVersion: coreVersion } : {}),
		...(previous.publishedVersion ? { lastPublishedVersion: previous.publishedVersion } : {}),
	};
}

ledger.versions = { ...ledger.versions, ...versions };
ledger.published = ledger.published ?? {};
ledger.components = components;
ledger.lastRelease = { tag, revision, versions };
ledger.publishedAt = ledger.publishedAt ?? '';
ledger.publishedBy = ledger.publishedBy ?? '';

writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
console.log(`recorded ${tag} (${revision.slice(0, 7)}) in releases/state.json:`);
for (const [id, v] of Object.entries(versions)) console.log(`  ${id}: ${v}`);
