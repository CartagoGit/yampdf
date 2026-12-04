#!/usr/bin/env bun
// Release Engine — `plan`: compute the release plan deterministically and
// print it. No AI, no questions, no version guessing. The owner reviews the
// PLAN (and only approves it); the engine decides versions, components,
// validations and order.
//
// Usage:
//   bun tools/scripts/release/engine/plan.script.ts [--baseline=<rev>] [--target=<rev>] [--json]
//
// Defaults: baseline = releases/state.json `revision` (the last publication),
// target = HEAD. With no published state yet, the baseline is the commit
// before HEAD, so the first plan reports everything that shipped.
// Tools convention §3.1 (TS+Bun).
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadRegistry, ROOT } from './registry.helper.ts';
import { planRelease, loadPublishedState, resolveBaseline, type PolicyOptions } from './planner.service.ts';
import { resolveRevision } from './git.helper.ts';

interface PolicyFile {
	versioning: { preReleaseBumpAsMinor: boolean };
	propagation: { adoptDependencyAs: 'patch' | 'minor' | 'breaking'; propagateBreakingToDependents: boolean };
}

const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
	const hit = args.find((a) => a.startsWith(`--${name}=`));
	return hit?.slice(name.length + 3);
};
const asJson = args.includes('--json');

const registry = loadRegistry(ROOT);
const policyRaw = JSON.parse(readFileSync(join(ROOT, 'releases/policy.json'), 'utf8')) as PolicyFile;
const policy: PolicyOptions = {
	preReleaseBumpAsMinor: policyRaw.versioning.preReleaseBumpAsMinor,
	adoptDependencyAs: policyRaw.propagation.adoptDependencyAs,
	propagateBreakingToDependents: policyRaw.propagation.propagateBreakingToDependents,
};

const statePath = join(ROOT, 'releases/state.json');
const published = existsSync(statePath)
	? (JSON.parse(readFileSync(statePath, 'utf8')) as ReturnType<typeof loadPublishedState>)
	: loadPublishedState(ROOT);

const target = flag('target') ?? 'HEAD';
// The baseline is the LAST RELEASE (recorded revision or last tag), never
// the parent of the target commit: a diff against HEAD~1 would only see
// the last commit and would miss every change since the release.
const resolved = resolveBaseline(published, target);
const baseline = flag('baseline') ?? resolved.revision;

const plan = planRelease(registry, published, baseline, target, policy);

if (asJson) {
	console.log(JSON.stringify(plan, null, 2));
	process.exit(plan.blockers.length ? 1 : 0);
}

console.log('YamPdf Release Engine — deterministic plan');
console.log(`  baseline ${plan.baseline.slice(0, 12)} (${resolved.source}) → target ${plan.target.slice(0, 12)}`);
console.log('');
for (const c of plan.components) {
	const mark = c.publish ? 'PUBLISH' : c.bump === 'none' ? 'skip   ' : 'held   ';
	console.log(`  ${mark} ${c.component.padEnd(8)} ${c.currentVersion} → ${c.nextVersion}  (${c.rule})`);
	console.log(`          ${c.reason}`);
	if (c.apiChange.added.length) console.log(`          added: ${c.apiChange.added.join(', ')}`);
	if (c.apiChange.changed.length) console.log(`          changed: ${c.apiChange.changed.join(', ')}`);
	if (c.apiChange.removed.length) console.log(`          removed: ${c.apiChange.removed.join(', ')}`);
}
console.log('');
if (plan.publishOrder.length) console.log(`  publish order: ${plan.publishOrder.join(' → ')}`);
else console.log('  publish order: (nothing to publish)');
if (plan.blockers.length) {
	console.log('');
	console.log('  BLOCKERS:');
	for (const b of plan.blockers) console.log(`   - ${b}`);
}
console.log('');
console.log(plan.blockers.length ? 'PLAN BLOCKED' : 'PLAN READY — owner approval required before any publication');
process.exit(plan.blockers.length ? 1 : 0);
