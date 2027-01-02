#!/usr/bin/env bun
// Release Engine — `plan`: compute the release plan deterministically and
// print it. No AI, no questions, no version guessing. The owner reviews the
// PLAN (and only approves it); the engine decides versions, components,
// validations and order.
//
// Usage:
//   bun tools/scripts/release/engine/plan.script.ts [--baseline=<rev>] [--target=<rev>] [--prerelease=alpha|beta] [--json]
//
// Defaults: baseline = the latest reachable project release tag,
// target = HEAD. With no published state yet, the baseline is the commit
// before HEAD, so the first plan reports everything that shipped.
// Tools convention §3.1 (TS+Bun).
import { loadTargetRegistry, ROOT } from './registry.helper.ts';
import { planRelease, loadPublishedState, resolveBaseline, loadReleasePolicy } from './planner.service.ts';

const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
	const hit = args.find((a) => a.startsWith(`--${name}=`));
	return hit?.slice(name.length + 3);
};
const asJson = args.includes('--json');
const prereleaseFlags = args.filter((arg) => arg === '--prerelease' || arg.startsWith('--prerelease='));
const prerelease = flag('prerelease');
if (prereleaseFlags.length > 1 || (prereleaseFlags.length === 1 && prerelease !== 'alpha' && prerelease !== 'beta')) {
	throw new Error('Use exactly one --prerelease=alpha or --prerelease=beta to preview a candidate');
}
const options = prerelease === 'alpha' || prerelease === 'beta' ? { prerelease } as const : {};

const target = flag('target') ?? 'HEAD';
const registry = loadTargetRegistry(target, ROOT);
const policy = loadReleasePolicy(ROOT);

const published = loadPublishedState(ROOT);

// The baseline is the LAST RELEASE (recorded revision or last tag), never
// the parent of the target commit: a diff against HEAD~1 would only see
// the last commit and would miss every change since the release.
const resolved = resolveBaseline(published, target, ROOT, options);
const baseline = flag('baseline') ?? resolved.revision;

const plan = planRelease(registry, published, baseline, target, policy, ROOT, options);

if (asJson) {
	console.log(JSON.stringify(plan, null, 2));
	process.exit(plan.blockers.length ? 1 : 0);
}

console.log('YamPdf Release Engine — deterministic plan');
console.log(`  baseline ${plan.baseline.slice(0, 12)} (${resolved.source}) → target ${plan.target.slice(0, 12)}`);
console.log(`  YamPdf ${plan.project.currentVersion} → ${plan.project.nextVersion} (${plan.project.stage})`);
if (plan.project.prerelease) console.log(`  Prerelease preview: ${plan.project.prerelease}`);
console.log('');
for (const c of plan.components) {
	const mark = c.publish ? 'RELEASE' : c.bump === 'none' ? 'skip   ' : 'held   ';
	console.log(`  ${mark} ${c.component.padEnd(8)} ${c.currentVersion} → ${c.nextVersion}  (${c.rule})`);
	console.log(`          ${c.reason}`);
	if (c.apiChange.added.length) console.log(`          added: ${c.apiChange.added.join(', ')}`);
	if (c.apiChange.changed.length) console.log(`          changed: ${c.apiChange.changed.join(', ')}`);
	if (c.apiChange.removed.length) console.log(`          removed: ${c.apiChange.removed.join(', ')}`);
}
console.log('');
if (plan.publishOrder.length) console.log(`  release order: ${plan.publishOrder.join(' → ')}`);
else console.log('  release order: (nothing to publish)');
if (plan.blockers.length) {
	console.log('');
	console.log('  BLOCKERS:');
	for (const b of plan.blockers) console.log(`   - ${b}`);
}
console.log('');
console.log(plan.blockers.length ? 'PLAN BLOCKED' : 'PLAN READY — owner approval required before any publication');
process.exit(plan.blockers.length ? 1 : 0);
