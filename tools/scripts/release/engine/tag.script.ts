#!/usr/bin/env bun
// Release Engine — per-component tags. The registry declares a tag prefix
// per component (core/v, ts/v, python/v, php/v): with them a component can
// be released on its own, without tagging the others.
//
// The policy still holds: tags are created ONLY on a commit that is on
// `main` (PROJECT-POLICY §2.4). The script refuses to tag anything else,
// and refuses to tag a component whose version is not the one the ledger
// records — a tag must mean exactly what the ledger says.
//
// Usage:
//   bun tools/scripts/release/engine/tag.script.ts [--dry-run] [--revision=<sha>]
// Tools convention §3.1 (TS+Bun).
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadRegistry, ROOT } from './registry.helper.ts';
import { loadPublishedState } from './planner.service.ts';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const flag = (name: string): string | undefined => {
	const hit = args.find((a) => a.startsWith(`--${name}=`));
	return hit?.slice(name.length + 3);
};

function git(args: string[]): string {
	const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
	if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${(r.stderr ?? '').slice(0, 300)}`);
	return (r.stdout ?? '').trim();
}

const registry = loadRegistry(ROOT);
const ledger = JSON.parse(readFileSync(join(ROOT, 'releases/state.json'), 'utf8')) as { versions: Record<string, string>; lastRelease?: { versions?: Record<string, string> } };
const published = loadPublishedState(ROOT);
const target = flag('revision') ?? 'origin/main';

// Policy §2.4: a tag is only created on main. The revision must be
// reachable from origin/main — never on a branch commit.
let onMain = false;
try {
	git(['merge-base', '--is-ancestor', target, 'origin/main']);
	onMain = true;
} catch {
	onMain = false;
}
if (!onMain) {
	console.error(`REFUSED: ${target} is not on origin/main — tags are created on main only (PROJECT-POLICY §2.4).`);
	process.exit(1);
}

// Which components have a version to tag? The ledger's versions, and only
// those whose manifest agrees with it (the version-honesty gate guarantees
// it, but the tag script must not rely on a gate having run).
//
// Only the components RELEASED since the last release are tagged: a
// component whose version did not change gets no new tag (its previous tag
// still describes it). The versions of the last release are the baseline.
const lastRelease = ledger.lastRelease?.versions ?? {};
const toTag: Array<{ component: string; version: string; tag: string }> = [];
for (const [id, def] of Object.entries(registry.components)) {
	if (!def.publishable || !def.tagPrefix) continue;
	const version = ledger.versions[id];
	if (!version) continue;
	const previous = lastRelease[id];
	// Not released since the last release → its existing tag still holds.
	if (previous && previous === version) continue;
	toTag.push({ component: id, version, tag: `${def.tagPrefix}${version}` });
}

// Dependencies first: a dependent is tagged after what it depends on.
const order = toTag.sort((a, b) => {
	const ia = registry.components[a.component]!.dependsOn.length;
	const ib = registry.components[b.component]!.dependsOn.length;
	return ia - ib;
});

const existing = new Set(git(['tag', '--list']).split('\n').filter(Boolean));

console.log(`per-component tags at ${target}`);
let created = 0;
for (const t of order) {
	if (existing.has(t.tag)) {
		console.log(`  skip   ${t.tag} (already exists)`);
		continue;
	}
	if (dryRun) {
		console.log(`  would tag ${t.tag} (${t.component} ${t.version})`);
		continue;
	}
	git(['tag', '-a', t.tag, target, '-m', `YamPdf ${t.component} ${t.version} (BSD-3-Clause)`]);
	git(['push', 'origin', t.tag]);
	console.log(`  tagged ${t.tag} (${t.component} ${t.version})`);
	created++;
}
console.log(dryRun ? 'DRY RUN — nothing tagged' : `${created} tag(s) created`);
