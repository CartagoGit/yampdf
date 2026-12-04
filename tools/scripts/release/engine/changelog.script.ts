#!/usr/bin/env bun
// Release Engine — `changelog`: render the per-component changelog entries
// of a plan. MECHANICAL: the entries come from the plan's classification
// (rule + reason + API diff), never from a human summary. The root
// CHANGELOG.md stays the project-level index; each component keeps its own.
//
// Usage:
//   bun tools/scripts/release/engine/changelog.script.ts [--component=<id>] [--json]
// Tools convention §3.1 (TS+Bun).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadRegistry, ROOT } from './registry.helper.ts';
import { planRelease, loadPublishedState, resolveBaseline, type PolicyOptions } from './planner.service.ts';
import { writeComponentChangelogs } from './changelog_files.service.ts';

const args = process.argv.slice(2);
const write = args.includes('--write');
const flag = (name: string): string | undefined => {
	const hit = args.find((a) => a.startsWith(`--${name}=`));
	return hit?.slice(name.length + 3);
};
const asJson = args.includes('--json');
const only = flag('component');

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

const published = loadPublishedState(ROOT);
const target = 'HEAD';
const resolved = resolveBaseline(published, target);
const plan = planRelease(registry, published, resolved.revision, target, policy);

const entries = plan.components
	.filter((c) => c.publish && (!only || c.component === only))
	.map((c) => ({
		component: c.component,
		version: c.nextVersion,
		previous: c.currentVersion,
		rule: c.rule,
		summary: c.reason,
		added: c.apiChange.added,
		changed: c.apiChange.changed,
		removed: c.apiChange.removed,
		deprecated: c.apiChange.deprecated,
	}));

// --write: also write each component's own changelog entry, so the file a
// consumer reads describes the release they are getting.
if (write) {
	const written = writeComponentChangelogs(plan, registry, published.versions, published.versions.core ?? null, ROOT);
	for (const p of written) console.log(`wrote ${p}`);
	if (!written.length) console.log('every component changelog already documents the current version');
}

if (asJson) {
	console.log(JSON.stringify(entries, null, 2));
	process.exit(0);
}

if (entries.length === 0) {
	console.log('CHANGELOG: no component has a pending release.');
	process.exit(0);
}
console.log('# Pending changelog entries\n');
for (const e of entries) {
	console.log(`## ${e.component} ${e.version} (from ${e.previous})\n`);
	console.log(`- ${e.summary} (${e.rule})`);
	if (e.added.length) console.log(`- Added: ${e.added.join(', ')}`);
	if (e.changed.length) console.log(`- Changed: ${e.changed.join(', ')}`);
	if (e.deprecated.length) console.log(`- Deprecated: ${e.deprecated.join(', ')}`);
	if (e.removed.length) console.log(`- Removed: ${e.removed.join(', ')}`);
	console.log('');
}
