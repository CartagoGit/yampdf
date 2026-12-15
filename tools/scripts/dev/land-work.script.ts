#!/usr/bin/env bun
// Land a unit of work on develop, tolerating a MOVING integration branch.
//
// Two facts this tool exists for, both measured on this repository:
//
// 1. `develop` moves every few minutes: the other agents land their work
//    there too. A publish then refuses with "not built on <sha>" because
//    the head moved between the merge and the publish. That is a race,
//    not a defect: it must be retried, not reported.
//
// 2. A publish PUSHES the merge to origin but does NOT move the shared
//    checkout's `develop` ref. The checkout therefore falls behind, and
//    the next publish refuses for a head that is not even the one the
//    user sees. So after every landing the shared checkout is
//    fast-forwarded to origin/develop: a develop that is behind is a
//    develop nobody can trust.
//
// Usage:
//   bun tools/scripts/dev/land-work.script.ts \
//       <ref-scope> <proposal> <slice> <agent> <topic> [generation] [--kind=<kind>]
//
// The ref-scope is what follows `wip/<kind>/<agent>/` in the work ref
// (for example `x-6940f381-all`), so the unit is found by its ref.

import { spawnSync } from 'node:child_process';
import { dirname } from 'node:path';

const run = (
	cmd: string,
	args: string[],
	cwd: string,
): { ok: boolean; out: string } => {
	const result = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
	return { ok: result.status === 0, out: `${result.stdout ?? ''}${result.stderr ?? ''}` };
};

const argv = process.argv.slice(2);
const flag = (name: string): string | undefined => {
	const found = argv.find((a) => a.startsWith(`--${name}=`));
	return found?.slice(name.length + 3);
};
const positional = argv.filter((a) => !a.startsWith('--'));

const scope = positional[0];
const proposal = positional[1];
const slice = positional[2];
const agent = positional[3];
const topic = positional[4];
const generation = positional[5];
const kind = flag('kind') ?? 'reconcile';

if (!scope || !proposal || !slice || !agent || !topic) {
	console.error(
		'usage: land-work <ref-scope> <proposal> <slice> <agent> <topic> [generation] [--kind=<kind>]',
	);
	process.exit(64);
}

/** The shared checkout: the working tree that holds the common git dir. */
const sharedCheckout = (): string => {
	const common = run('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], process.cwd()).out.trim();
	return dirname(common);
};

const ROOT = sharedCheckout();

const worktrees = run('git', ['worktree', 'list', '--porcelain'], ROOT);
const units = worktrees.out.split('\n').reduce<{ path: string; branch: string }[]>(
	(acc, line) => {
		if (line.startsWith('worktree ')) acc.push({ path: line.slice(9), branch: '' });
		else if (line.startsWith('branch ') && acc.length > 0) acc[acc.length - 1]!.branch = line.slice(7);
		return acc;
	},
	[],
);
const wanted = `wip/${kind}/${agent}/${scope}/${topic}`;
const unit = units.find((w) => w.branch.endsWith(wanted) || w.branch.endsWith(`/${scope}/${topic}`));

if (!unit) {
	console.error(`land: no worktree for ${wanted}`);
	console.error(run('git', ['worktree', 'list'], ROOT).out);
	process.exit(1);
}
console.log(`land: unit ${unit.path}`);

const publishArgs = [
	'work',
	'publish',
	`--kind=${kind}`,
	`--proposal=${proposal}`,
	`--slice=${slice}`,
	`--agent=${agent}`,
	`--topic=${topic}`,
];
if (generation) publishArgs.push(`--generation=${generation}`);

/**
 * The shared checkout must show what the origin shows. A fast-forward
 * only: the tool never writes a commit of its own into develop.
 */
const align = (): void => {
	run('git', ['fetch', 'origin', '--quiet'], ROOT);
	const local = run('git', ['rev-parse', 'develop'], ROOT).out.trim();
	const remote = run('git', ['rev-parse', 'origin/develop'], ROOT).out.trim();
	if (local === remote) return;
	if (run('git', ['merge', '--ff-only', 'origin/develop'], ROOT).ok) {
		console.log('land: the shared checkout is aligned with origin/develop');
	} else {
		console.error('land: WARNING — the shared checkout could not be aligned (it has commits of its own)');
		console.error(`land: develop        ${local}`);
		console.error(`land: origin/develop ${remote}`);
	}
};

const attempts = Number(process.env.LAND_ATTEMPTS ?? '8');
for (let attempt = 1; attempt <= attempts; attempt += 1) {
	run('git', ['fetch', 'origin', '--quiet'], unit.path);
	const merged = run('git', ['merge', '--no-edit', 'origin/develop'], unit.path);
	if (!merged.ok) {
		console.error('land: the merge CONFLICTS — resolve it by hand:');
		console.error(run('git', ['diff', '--name-only', '--diff-filter=U'], unit.path).out);
		process.exit(2);
	}

	const published = run('delendai', publishArgs, unit.path);
	if (published.ok) {
		console.log(`land: OK on attempt ${attempt}`);
		align();
		process.exit(0);
	}

	// The head moved while we were publishing: that is the race.
	if (/not built on|not landed|revalidating/.test(published.out)) {
		console.log(`land: attempt ${attempt} — the head moved; replaying`);
		align();
		continue;
	}

	console.error(`land: FAILED on attempt ${attempt}`);
	console.error(published.out.split('\n').slice(-8).join('\n'));
	align();
	process.exit(1);
}

console.error(`land: gave up after ${attempts} attempts — the integration branch keeps moving`);
align();
process.exit(3);
