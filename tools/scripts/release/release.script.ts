#!/usr/bin/env bun
// YamPdf release helper — enforces PROJECT-POLICY §2 (ALWAYS):
//   1. validated PR develop -> main
//   2. tag ONLY on main (on the PR merge commit)
//   3. rehydrate develop from main
// Tools convention §3.1 (TS + Bun). Replaces scripts/release.sh.
// Usage:
//   bun tools/scripts/release/release.script.ts open   <version>
//   bun tools/scripts/release/release.script.ts finish <version>   # after PR merged
// Never commits to main directly; never tags develop. The shared checkout stays
// on develop: finish tags the fetched origin/main commit without switching.
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const [cmd, version] = process.argv.slice(2);

function git(args: string[], allowFail = false): string {
	const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
	if (r.status !== 0 && !allowFail) { console.error(r.stderr || r.stdout); process.exit(r.status ?? 1); }
	return (r.stdout ?? '').trim();
}
function run(file: string, args: string[]): number {
	return spawnSync(file, args, { cwd: ROOT, stdio: 'inherit' }).status ?? 1;
}

if (!version || (cmd !== 'open' && cmd !== 'finish')) {
	console.error('usage: release.script.ts open <version> | finish <version>');
	process.exit(1);
}

if (cmd === 'open') {
	git(['fetch', 'origin']);
	// Gate must pass on develop before the PR exists.
	if (run('delendai', ['validate']) !== 0) process.exit(1);
	const r = run('gh', ['pr', 'create', '--base', 'main', '--head', 'develop',
		'--title', `release: v${version}`,
		'--body', `Release v${version} per PROJECT-POLICY §2. Validated PR develop→main; tag created on main only, then develop rehydrated. Evidence: docs/planning/S0-RESULTS.md and proposal ledger.`]);
	if (r !== 0) process.exit(r);
	console.log('PR opened. Merge it on GitHub only after all validations pass.');
} else {
	git(['fetch', 'origin']);
	const branch = git(['branch', '--show-current']);
	if (branch !== 'develop') { console.error(`shared checkout must stay on develop (is on ${branch})`); process.exit(1); }
	const mainSha = git(['rev-parse', 'origin/main']);
	// Tag ONLY the main merge commit, without switching the shared checkout.
	git(['tag', '-a', `v${version}`, mainSha, '-m', `YamPdf v${version} (BSD-3-Clause)`]);
	git(['push', 'origin', `v${version}`]);
	// Rehydrate develop from main (policy §2.5): merge, never reset.
	git(['merge', '--ff-only', 'origin/develop']);
	const merged = git(['merge', 'origin/main', '--no-edit', '-m', `chore: rehydrate develop from main after v${version}`], true);
	git(['push', 'origin', 'develop']);
	console.log(`tag v${version} on main (${mainSha.slice(0, 7)}); develop rehydrated. ${merged ? '' : '(merge needed review)'}`);
}