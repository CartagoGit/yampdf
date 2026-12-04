#!/usr/bin/env bun
// Release Engine — `prepare`: apply the computed plan to the manifests and
// the ledger. MECHANICAL: the engine writes the versions it computed; a
// human never types a version. The command is idempotent and refuses to
// run when the plan has blockers.
//
// Usage:
//   bun tools/scripts/release/engine/prepare.script.ts [--dry-run] [--json]
//
// After `prepare`, the manifests carry the new versions and the ledger
// agrees with them (the validate gate enforces that agreement).
// Tools convention §3.1 (TS+Bun).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadRegistry, ROOT } from './registry.helper.ts';
import { planRelease, loadPublishedState, manifestVersion, type PolicyOptions } from './planner.service.ts';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const asJson = args.includes('--json');

const registry = loadRegistry(ROOT);
const policyRaw = JSON.parse(readFileSync(join(ROOT, 'releases/policy.json'), 'utf8')) as {
	versioning: { preReleaseBumpAsMinor: boolean };
	propagation: { adoptDependencyAs: 'patch' | 'minor' | 'breaking'; propagateBreakingToDependents: boolean };
};
const policy: PolicyOptions = {
	preReleaseBumpAsMinor: policyRaw.versioning.preReleaseBumpAsMinor,
	adoptDependencyAs: policyRaw.propagation.adoptDependencyAs,
	propagateBreakingToDependents: policyRaw.propagation.propagateBreakingToDependents,
};

const ledgerPath = join(ROOT, 'releases/state.json');
const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8')) as {
	versions: Record<string, string>;
	published: Record<string, string>;
	lastRelease: { tag: string; revision: string; versions: Record<string, string> };
};

const published = loadPublishedState(ROOT);
const target = 'HEAD';
const baseline = published.revision && published.revision.length ? published.revision : `${target}~1`;
const plan = planRelease(registry, published, baseline, target, policy);

if (plan.blockers.length) {
	console.error('PREPARE BLOCKED:');
	for (const b of plan.blockers) console.error(`  - ${b}`);
	process.exit(1);
}

/** Write a version into a manifest, in the format that manifest uses. */
function writeManifestVersion(def: { manifest: string | null; versionField: string | null }, version: string): string {
	const path = join(ROOT, def.manifest!);
	const before = readFileSync(path, 'utf8');
	let after = before;
	if (def.versionField!.startsWith('package.') || def.versionField!.startsWith('project.')) {
		after = before.replace(/^version\s*=\s*"[^"]+"/m, `version = "${version}"`);
	} else {
		after = before.replace(/("version"\s*:\s*")[^"]+(")/, `$1${version}$2`);
	}
	if (after === before) throw new Error(`${def.manifest}: could not write the version`);
	return after;
}

const changes: Array<{ component: string; from: string; to: string; registry: string | null }> = [];
for (const c of plan.components) {
	if (!c.publish) continue;
	const def = registry.components[c.component]!;
	if (manifestVersion(target, def) === c.nextVersion && ledger.versions[c.component] === c.nextVersion) continue;
	changes.push({ component: c.component, from: c.currentVersion, to: c.nextVersion, registry: c.registry });
	if (!dryRun) {
		writeFileSync(join(ROOT, def.manifest!), writeManifestVersion(def, c.nextVersion));
		ledger.versions[c.component] = c.nextVersion;
	}
}

if (!dryRun) writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);

if (asJson) {
	console.log(JSON.stringify({ changes, dryRun }, null, 2));
} else if (changes.length === 0) {
	console.log('PREPARE: nothing to apply — every component already carries its computed version.');
} else {
	console.log(`PREPARE${dryRun ? ' (dry run)' : ''}: ${changes.length} component(s) updated`);
	for (const ch of changes) console.log(`  ${ch.component}: ${ch.from} → ${ch.to} (${ch.registry ?? 'no registry'})`);
	if (!dryRun) console.log('  manifests + releases/state.json updated');
}
