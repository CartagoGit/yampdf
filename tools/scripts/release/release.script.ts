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
	// Guard (policy §2): the release PR must be MERGED before anything is
	// tagged. Tagging an unmerged main silently re-tags the previous release.
	const prList = spawnSync('gh', ['pr', 'list', '--base', 'main', '--head', 'develop', '--state', 'all', '--limit', '20', '--json', 'number,state,title,mergeCommit'], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, GH_PAGER: 'cat' } });
	if (prList.status !== 0) { console.error(`cannot query release PRs: ${prList.stderr}`); process.exit(1); }
	const prs = JSON.parse(prList.stdout) as { number: number; state: string; title: string; mergeCommit: { oid: string } | null }[];
	const pr = prs.find((p) => p.title.includes(`v${version}`));
	if (!pr) { console.error(`no develop→main PR found for v${version}; run 'open ${version}' first`); process.exit(1); }
	if (pr.state !== 'MERGED' || !pr.mergeCommit) { console.error(`PR #${pr.number} for v${version} is ${pr.state}, not MERGED — merge it on GitHub after validations pass, then re-run finish. Nothing tagged.`); process.exit(1); }
	const mainSha = git(['rev-parse', 'origin/main']);
	if (mainSha !== pr.mergeCommit.oid) { console.error(`origin/main (${mainSha.slice(0, 7)}) is not the PR #${pr.number} merge commit (${pr.mergeCommit.oid.slice(0, 7)}); fetch/inspect before tagging. Nothing tagged.`); process.exit(1); }
	// Tag ONLY the main merge commit, without switching the shared checkout.
	git(['tag', '-a', `v${version}`, mainSha, '-m', `YamPdf v${version} (BSD-3-Clause)`]);
	git(['push', 'origin', `v${version}`]);
		// Per-component tags: each component can be released on its own, so it
		// carries its own tag (core/v…, ts/v…, python/v…, php/v…). They point
		// at the same main merge commit and are created in dependency order.
		// A failure here must not undo the project tag.
		const tagRun = run('bun', ['tools/scripts/release/engine/tag.script.ts', `--revision=${mainSha}`]);
		if (tagRun !== 0) console.error('per-component tags failed — the project tag is in place; fix and re-run the tag script');
	// Rehydrate develop from main (policy §2.5): merge, never reset.
	git(['merge', '--ff-only', 'origin/develop']);
	const merged = git(['merge', 'origin/main', '--no-edit', '-m', `chore: rehydrate develop from main after v${version}`], true);
	git(['push', 'origin', 'develop']);
	// Record the release in the ledger: the tag, the revision it points at
	// and the version each component carried AT THAT REVISION (read from the
	// tagged commit, never from the working checkout). The ledger is the
	// human-readable trace; the engine's baseline comes from each
	// component's own release tag, so this never changes a decision — it
	// keeps the history honest instead.
	const rec = run('bun', ['tools/scripts/release/engine/record.script.ts', `--revision=${mainSha}`, `--tag=v${version}`]);
	if (rec !== 0) {
		console.error('could not record the release in releases/state.json — the tag is in place; run the record script by hand');
	} else {
		git(['add', 'releases/state.json']);
		git(['commit', '-m', `chore(release): record v${version} in the release ledger`]);
		git(['push', 'origin', 'develop']);
	}
	console.log(`tag v${version} on main (${mainSha.slice(0, 7)}); develop rehydrated. ${merged ? '' : '(merge needed review)'}`);
}