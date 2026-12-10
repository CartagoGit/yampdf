#!/usr/bin/env bun
// YamPdf tiered-CI workflow audit (S12, docs/planning/06-quality-ci.md).
// Tools convention §3.1 (TS+Bun). Static structural audit of the workflows:
//   - pr.yml: changed-surface selection (paths-filter) + always-on aggregator
//   - nightly.yml: schedule cron + declared Tier-1 matrix + package smoke
//   - release.yml: workflow_dispatch ONLY (owner-gated), artifacts + smoke,
//     and NO registry publication step anywhere
//   - Release Engine jobs: full checkout with tags + an explicit timeout
//   - the monolithic validate.yml is retired (no duplicate heavy PR suite)
// YAML validity is checked by the validate gate; this audits the CI design.
// Usage: bun tools/scripts/ci/workflows.script.ts
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const WF = join(ROOT, '.github/workflows');
let failures = 0;
const ok = (m: string) => console.log(`  ok  ${m}`);
const fail = (m: string) => { console.error(`FAIL  ${m}`); failures++; };

function read(name: string): string | null {
	const p = join(WF, name);
	if (!existsSync(p)) { fail(`${name} missing`); return null; }
	return readFileSync(p, 'utf8');
}

/**
 * The aggregator's shell block, extracted from the workflow.
 *
 * The audit must PROVE the aggregator's decision, not read it: a `required()`
 * that is never called, or that accepts a skipped selected job, is a hole in
 * the gate that only running the block can show.
 */
function aggregatorShell(wf: string): string | null {
	const lines = wf.split('\n');
	const job = lines.findIndex((l) => /^\s{2}ci:\s*$/.test(l));
	if (job < 0) return null;
	const run = lines.findIndex((l, i) => i > job && /^\s*run:\s*\|\s*$/.test(l));
	if (run < 0) return null;
	const indent = (lines[run]?.match(/^\s*/)?.[0].length ?? 0) + 2;
	const body: string[] = [];
	for (let i = run + 1; i < lines.length; i++) {
		const line = lines[i] ?? '';
		if (line.trim() === '') { body.push(''); continue; }
		const ind = line.match(/^\s*/)?.[0].length ?? 0;
		if (ind < indent) break;
		body.push(line.slice(indent));
	}
	return body.length ? body.join('\n') : null;
}

function workflowFilters(wf: string): Map<string, string[]> {
	const lines = wf.split('\n');
	const marker = lines.findIndex((line) => /^\s*filters:\s*\|\s*$/.test(line));
	const filters = new Map<string, string[]>();
	if (marker < 0) return filters;
	const indent = lines[marker]?.match(/^\s*/)?.[0].length ?? 0;
	let current: string | null = null;
	for (const line of lines.slice(marker + 1)) {
		const leading = line.match(/^\s*/)?.[0].length ?? 0;
		if (line.trim() !== '' && leading <= indent) break;
		const surface = leading === indent + 2 ? /^\s*([a-z-]+):\s*$/.exec(line)?.[1] ?? null : null;
		if (surface) {
			current = surface;
			filters.set(surface, []);
			continue;
		}
		const pattern = leading === indent + 4 ? /^\s*-\s*'([^']+)'\s*$/.exec(line)?.[1] ?? null : null;
		if (current && pattern) filters.get(current)?.push(pattern);
	}
	return filters;
}

function globMatches(pattern: string, path: string): boolean {
	const expression = pattern
		.replace(/[.+?^${}()|[\]\\]/g, '\\$&')
		.replace(/\*\*/g, '__YAMPDF_DOUBLE_STAR__')
		.replace(/\*/g, '[^/]*')
		.replace(/__YAMPDF_DOUBLE_STAR__/g, '.*');
	return new RegExp(`^${expression}$`).test(path);
}

// 1. PR level: surface selection + aggregator.
const pr = read('pr.yml');
if (pr) {
	if (!pr.includes('dorny/paths-filter')) fail('pr.yml: no changed-surface filter (docs PRs would compile Rust)');
	else ok('pr.yml selects jobs by changed surface');
	for (const surface of ['docs:', 'core:', 'bindings:', 'tools:', 'preview:', 'libs:']) {
		if (!pr.includes(surface)) fail(`pr.yml: missing surface ${surface}`);
	}
	if (!/needs\.changes\.outputs\.core/.test(pr)) fail('pr.yml: core-suite not keyed off the core surface');
	if (!/if: always\(\)/.test(pr)) fail('pr.yml: aggregator must always run (branch protection)');
	else ok('pr.yml has an always-on aggregator');
	if (!pr.includes('cancel-in-progress: true')) fail('pr.yml: obsolete PR runs not cancelled');
	if (!/node tools\/scripts\/bindings\/node-smoke\.script\.mjs/.test(pr)) fail('pr.yml: plain-Node agnostic smoke missing from Tier-1');

        // The surface must be detected against WHAT THE RUN CHANGES. The
        // filter's default base is the default branch, and the default
        // branch IS the integration branch here: a push to it compared the
        // branch with itself, saw an empty diff and skipped every heavy
        // suite over a real change.
        const baseDecl = /base:\s*\$\{\{\s*github\.event\.pull_request\.base\.sha\s*\|\|\s*github\.event\.before\s*\}\}/.test(pr);
        if (!baseDecl) fail('pr.yml: the surface filter must name the base it compares against (the PR base or the commit before the push)');
        else ok('pr.yml detects the changed surface on a push as well as on a PR');
        if (!/fetch-depth:\s*0/.test(pr)) fail('pr.yml: the surface filter needs the history to compare against');
        else ok('pr.yml checks out the history the surface is detected against');

        // A selected job must have RUN and PASSED: a skip over a selected
        // surface is a hole in the gate, not a pass.
        if (!/required\(\)/.test(pr)) fail('pr.yml: the aggregator must require the selected jobs to have succeeded');
        else ok('pr.yml requires a selected job to have succeeded');
        if (!/CHANGES_RESULT[^\n]*!= *"success"/.test(pr) && !/CHANGES_RESULT"\s*!=\s*"success"/.test(pr)) {
                fail('pr.yml: the aggregator must require the changed-surface detector to have succeeded');
        } else ok('pr.yml requires the changed-surface detector to have succeeded');
        // The old rule accepted `skipped` from every heavy job.
        if (/success\|skipped\)/.test(pr)) fail('pr.yml: the aggregator still accepts a skipped result from a heavy job');
        else ok('pr.yml no longer accepts a skipped heavy job as a pass');

        // Every path a suite CONSUMES must select a surface. A path that
        // selects nothing skips the very suite that would prove the change.
        //
        // The toolbox image is what the core suite BUILDS before it runs
        // (the suite needs php, qpdf and the sass toolchain inside it), and
        // the release manifests are the inputs the release engine reads.
        // Neither was watched: a change to the image landed with every
        // heavy job skipped.
        const filtersAt = pr.indexOf('filters: |');
        const filters = filtersAt < 0 ? '' : pr.slice(filtersAt);
        for (const [path, why] of [
                ['docker/**', 'the toolbox image the core suite builds'],
                ['releases/**', 'the manifests the release engine reads'],
                ['apps/preview/**', 'the executable preview application'],
                ['assets/preview/**', 'preview-owned runtime assets'],
                ['assets/branding/**', 'canonical preview branding assets'],
                ['libs/**', 'shared internal libraries'],
        ] as const) {
                if (!filters.includes(`'${path}'`)) {
                        fail(`pr.yml: ${path} selects no surface (${why})`);
                } else {
                        ok(`pr.yml ${path} selects a surface`);
                }
        }

        const parsedFilters = workflowFilters(pr);
        for (const [path, surface] of [
                ['apps/preview/src/client/app.ui.tsx', 'preview'],
                ['assets/preview/icons/typescript.svg', 'preview'],
                ['assets/branding/logo.png', 'preview'],
                ['libs/document-model/src/job.model.ts', 'libs'],
        ] as const) {
                if (!(parsedFilters.get(surface) ?? []).some((pattern) => globMatches(pattern, path))) {
                        fail(`pr.yml: ${path} is not selected by the ${surface} surface`);
                } else {
                        ok(`pr.yml the ${surface} surface selects ${path}`);
                }
        }
        const previewJob = jobsOf(pr).find(([name]) => name === 'preview-suite')?.[1] ?? '';
        for (const surface of ['preview', 'libs']) {
                if (!new RegExp(`needs\\.changes\\.outputs\\.${surface}\\s*==\\s*'true'`).test(previewJob)) {
                        fail(`pr.yml: preview-suite is not selected by the ${surface} surface`);
                } else {
                        ok(`pr.yml preview-suite is selected by the ${surface} surface`);
                }
        }

        // The aggregator's DECISION is proved, not read: the workflow's own
        // shell block is extracted and RUN with the cases that must fail and
        // the case that must pass. A `required()` that is never called, or
        // that lets a skipped selected job through, fails HERE.
        const aggregator = aggregatorShell(pr);
        if (!aggregator) {
                fail('pr.yml: the aggregator job must carry a shell block the audit can run');
        } else {
                const every = {
                        CHANGES_RESULT: 'success', GATE_RESULT: 'success',
                        CORE_RESULT: 'success', BINDINGS_RESULT: 'success', PREVIEW_RESULT: 'success',
                        SURFACE_CORE: 'true', SURFACE_BINDINGS: 'true', SURFACE_TOOLS: 'true',
                        SURFACE_PREVIEW: 'true', SURFACE_LIBS: 'true',
                };
                const decide = (over: Record<string, string>): number => {
                        const r = spawnSync('sh', ['-c', aggregator], {
                                env: { ...process.env, ...every, ...over },
                                encoding: 'utf8',
                        });
                        return r.status === null ? 1 : r.status;
                };
                if (decide({}) !== 0) fail('pr.yml: the aggregator rejects a run where every selected job succeeded');
                else ok('pr.yml the aggregator accepts a run where every selected job succeeded');
                if (decide({ CORE_RESULT: 'skipped' }) === 0) fail('pr.yml: the aggregator accepts a SKIPPED selected job as a pass');
                else ok('pr.yml the aggregator rejects a skipped selected job');
                if (decide({ CORE_RESULT: 'cancelled' }) === 0) fail('pr.yml: the aggregator accepts a CANCELLED selected job as a pass');
                else ok('pr.yml the aggregator rejects a cancelled selected job');
                if (decide({ CHANGES_RESULT: 'failure' }) === 0) fail('pr.yml: the aggregator accepts a failed changed-surface detector');
                else ok('pr.yml the aggregator rejects a failed changed-surface detector');
                if (decide({ GATE_RESULT: 'failure' }) === 0) fail('pr.yml: the aggregator accepts a failed gate');
                else ok('pr.yml the aggregator rejects a failed gate');
                for (const [surface, env] of [
                        ['preview', 'SURFACE_PREVIEW'],
                        ['libs', 'SURFACE_LIBS'],
                ] as const) {
                        const selectedOnly = {
                                SURFACE_CORE: 'false', SURFACE_BINDINGS: 'false', SURFACE_TOOLS: 'false',
                                SURFACE_PREVIEW: 'false', SURFACE_LIBS: 'false',
                                CORE_RESULT: 'skipped', BINDINGS_RESULT: 'skipped', PREVIEW_RESULT: 'skipped',
                                [env]: 'true',
                        };
                        if (decide(selectedOnly) === 0) fail(`pr.yml: the aggregator accepts a skipped preview-suite selected only by ${surface}`);
                        else ok(`pr.yml the aggregator requires preview-suite for a ${surface}-only change`);
                }
                // A docs-only PR selects no heavy job: their skips are legal.
                if (decide({
                        SURFACE_CORE: 'false', SURFACE_BINDINGS: 'false', SURFACE_TOOLS: 'false',
                        SURFACE_PREVIEW: 'false', SURFACE_LIBS: 'false',
                        CORE_RESULT: 'skipped', BINDINGS_RESULT: 'skipped', PREVIEW_RESULT: 'skipped',
                }) !== 0) fail('pr.yml: the aggregator rejects a docs-only run where the heavy jobs were skipped');
                else ok('pr.yml the aggregator accepts a docs-only run where the heavy jobs were skipped');
        }
}

// 2. Nightly level: schedule + declared matrix + package smoke + bench.
const nightly = read('nightly.yml');
if (nightly) {
	if (!/schedule:\s*\n\s*- cron:/.test(nightly)) fail('nightly.yml: no schedule cron');
	else ok('nightly.yml is scheduled');
	if (!/matrix:\s*\n\s*runtime: \[bun, node, python, php\]/.test(nightly)) fail('nightly.yml: declared Tier-1 runtime matrix missing');
	else ok('nightly.yml covers the declared Tier-1 matrix (no Cartesian explosion)');
	if (!nightly.includes('bun run package') || !nightly.includes('bun run smoke')) fail('nightly.yml: package + clean-install smoke missing');
	if (!nightly.includes('upload-artifact')) fail('nightly.yml: artifacts not retained');
	// Platform CLAIMS are runs-on/matrix entries, not honest comment mentions.
	const claimLines = nightly.split('\n').filter((l) => /^\s*(runs-on:|.*- (macos|windows))/i.test(l) || /matrix:.*\b(macos|windows)\b/i.test(l));
	if (claimLines.some((l) => /macos|windows/i.test(l))) fail('nightly.yml: claims unverified platforms in runs-on/matrix (no native runners)');
	else ok('nightly.yml claims only linux (macOS/Windows honestly unverified)');
}

// 3. Release level: owner-gated dispatch only, dry-run artifacts, NO publication.
const release = read('release.yml');
if (release) {
	if (!release.includes('workflow_dispatch')) fail('release.yml: must be workflow_dispatch (human decision)');
	if (/^\s*push:|^\s*schedule:/m.test(release)) fail('release.yml: must NOT trigger on push/schedule');
	else ok('release.yml is owner-gated (dispatch only)');
	if (!release.includes('bun run package') || !release.includes('bun run smoke')) fail('release.yml: dry-run must build + smoke the final package');
	if (!release.includes('THIRD-PARTY.md')) fail('release.yml: license inventory check missing');
}

// 4. No registry publication ANYWHERE (owner gate).
let publicationClean = true;
for (const name of ['pr.yml', 'nightly.yml', 'release.yml']) {
	const t = read(name);
	if (!t) continue;
	if (/npm publish|twine upload|cargo publish|gem push|nuget push|apt-get.*publish/i.test(t)) {
		fail(`${name}: contains a registry publication step — publication is owner-gated`);
		publicationClean = false;
	}
}
if (publicationClean) ok('no automated registry publication in any workflow');

// 4b. The toolbox image is NOT published: every JOB that consumes it MUST
// build it first (fresh GitHub runners have no yampdf-toolbox image). Two
// reviewer findings: core-suite ran the qpdf fixtures without the image, and
// a file-level check hid nightly's bench job lacking it while tier1 built it.
// Consumers: worker-parity, PHP bindings, and every qpdf-oracle gate
// (fixtures / pdf-parity / planner-parity / parity bench).
function jobsOf(t: string): Array<[string, string]> {
	const jobs: Array<[string, string]> = [];
	let inJobs = false, cur: string | null = null, buf: string[] = [];
	for (const line of t.split('\n')) {
		if (/^jobs:\s*$/.test(line)) { inJobs = true; continue; }
		if (!inJobs) continue;
		if (/^\S/.test(line)) break; // next top-level key ends the jobs map
		const m = /^  ([A-Za-z0-9_-]+):\s*$/.exec(line);
		if (m && m[1] !== undefined) { if (cur) jobs.push([cur, buf.join('\n')]); cur = m[1]; buf = []; }
		else if (cur) buf.push(line);
	}
	if (cur) jobs.push([cur, buf.join('\n')]);
	return jobs;
}

const RUST_ALL_TARGETS_COMMAND = 'cargo check --locked --all-targets --manifest-path core/Cargo.toml';

function rustAllTargetsProblems(job: string): string[] {
	const code = job.split('\n').filter((line) => !/^\s*#/.test(line)).join('\n');
	const compileAt = code.indexOf(RUST_ALL_TARGETS_COMMAND);
	if (compileAt < 0) return [`core-suite never runs ${RUST_ALL_TARGETS_COMMAND}`];
	const firstCoreTest = code.indexOf('cargo test --release --manifest-path core/Cargo.toml');
	if (firstCoreTest >= 0 && compileAt > firstCoreTest) return ['core-suite runs cargo test before all-target compilation'];
	return [];
}

const prCoreJob = pr ? jobsOf(pr).find(([name]) => name === 'core-suite')?.[1] ?? null : null;
if (!prCoreJob) {
	fail('pr.yml is missing core-suite for the all-target compile gate');
} else {
	const problems = rustAllTargetsProblems(prCoreJob);
	for (const problem of problems) fail(`pr.yml ${problem}`);
	if (problems.length === 0) ok('pr.yml compiles every Rust target before core tests');
	const mutationProblems = rustAllTargetsProblems(prCoreJob.replaceAll(RUST_ALL_TARGETS_COMMAND, ''));
	if (mutationProblems.length === 0) fail('workflow audit self-probe: accepted core-suite without all-target compilation');
	else ok('workflow audit rejects a core-suite missing all-target compilation');
}

function indentOf(line: string): number {
	return line.match(/^ */)?.[0].length ?? 0;
}

function stepsOf(job: string): string[] {
	const lines = job.split('\n');
	const stepsAt = lines.findIndex((line) => /^\s+steps:\s*$/.test(line));
	if (stepsAt < 0) return [];
	const stepsIndent = indentOf(lines[stepsAt] ?? '');
	const stepIndent = stepsIndent + 2;
	const steps: string[] = [];
	let current: string[] | null = null;
	for (const line of lines.slice(stepsAt + 1)) {
		if (line.trim() === '') {
			if (current) current.push(line);
			continue;
		}
		const indent = indentOf(line);
		if (indent <= stepsIndent) break;
		if (indent === stepIndent && /^\s*-\s+/.test(line)) {
			if (current) steps.push(current.join('\n'));
			current = [line];
		} else if (current) {
			current.push(line);
		}
	}
	if (current) steps.push(current.join('\n'));
	return steps;
}

function shellCommands(lines: string[]): string[] {
	const commands: string[] = [];
	let pending = '';
	for (const line of lines) {
		const trimmed = line.trim();
		if (trimmed === '' || trimmed.startsWith('#')) continue;
		const continued = /\\\s*$/.test(trimmed);
		const fragment = trimmed.replace(/\\\s*$/, '').trim();
		pending = pending === '' ? fragment : `${pending} ${fragment}`;
		if (!continued) {
			commands.push(pending);
			pending = '';
		}
	}
	if (pending !== '') commands.push(pending);
	return commands;
}

function runCommandsOf(step: string): string[] {
	const lines = step.split('\n');
	const commands: string[] = [];
	for (let index = 0; index < lines.length; index++) {
		const line = lines[index] ?? '';
		const match = /^(\s*)(?:-\s*)?run:\s*(.*)$/.exec(line);
		if (!match) continue;
		const value = match[2]?.trim() ?? '';
		if (!/^[|>]/.test(value)) {
			if (value !== '') commands.push(...shellCommands([value]));
			continue;
		}
		const runIndent = match[1]?.length ?? 0;
		const body: string[] = [];
		let next = index + 1;
		for (; next < lines.length; next++) {
			const bodyLine = lines[next] ?? '';
			if (bodyLine.trim() !== '' && indentOf(bodyLine) <= runIndent) break;
			body.push(bodyLine);
		}
		if (value.startsWith('>')) {
			const folded = body.map((bodyLine) => bodyLine.trim()).filter((bodyLine) => bodyLine !== '' && !bodyLine.startsWith('#')).join(' ');
			if (folded !== '') commands.push(folded);
		} else {
			commands.push(...shellCommands(body));
		}
		index = next - 1;
	}
	return commands;
}

function withBlockOf(step: string): string | null {
	const lines = step.split('\n');
	const withAt = lines.findIndex((line) => /^\s+with:\s*$/.test(line));
	if (withAt < 0) return null;
	const withIndent = indentOf(lines[withAt] ?? '');
	const body: string[] = [];
	for (const line of lines.slice(withAt + 1)) {
		if (line.trim() !== '' && indentOf(line) <= withIndent) break;
		body.push(line);
	}
	return body.join('\n');
}

const RELEASE_ENGINE_SUITE = /tools\/scripts\/release\/engine\/tests(?:\/|\b)/;

function releaseEngineJobProblems(job: string): string[] {
	const steps = stepsOf(job);
	const releaseCommands: string[] = [];
	for (const step of steps) {
		for (const command of runCommandsOf(step)) {
			for (const executable of command.split(/\s*(?:&&|\|\||;|\|)\s*/)) {
				if (RELEASE_ENGINE_SUITE.test(executable)) releaseCommands.push(executable);
			}
		}
	}
	if (releaseCommands.length === 0) return [];

	const problems: string[] = [];
	const checkoutSteps = steps.filter((step) => /^\s*(?:-\s*)?uses:\s*actions\/checkout@[^\s]+/m.test(step));
	if (checkoutSteps.length === 0) {
		problems.push('runs the Release Engine suite but has no actions/checkout step');
	}
	for (const checkout of checkoutSteps) {
		const withBlock = withBlockOf(checkout);
		if (!withBlock || !/^\s*fetch-depth:\s*['"]?0['"]?\s*(?:#.*)?$/m.test(withBlock)) {
			problems.push('the Release Engine checkout must declare fetch-depth: 0 in its own with block');
		}
		if (!withBlock || !/^\s*fetch-tags:\s*['"]?true['"]?\s*(?:#.*)?$/im.test(withBlock)) {
			problems.push('the Release Engine checkout must declare fetch-tags: true in its own with block');
		}
	}
	for (const command of releaseCommands) {
		const timeouts = [...command.matchAll(/(?:^|\s)--timeout(?:=|\s+)(\d+)\b/g)];
		const last = timeouts[timeouts.length - 1]?.[1];
		if (last === undefined || !Number.isSafeInteger(Number(last)) || Number(last) < 60000) {
			problems.push(`Release Engine command has no valid numeric timeout of at least 60000 ms: ${command}`);
		}
	}
	return problems;
}

function syntheticReleaseWorkflow(checkout: string[], command: string): string {
	return [
		'jobs:',
		'  release-probe:',
		'    runs-on: ubuntu-latest',
		'    steps:',
		'      - uses: actions/checkout@v7',
		'        with:',
		...checkout.map((line) => `          ${line}`),
		'      - name: Release Engine',
		`        run: ${command}`,
	].join('\n');
}

function syntheticReleaseProblems(workflow: string): string[] {
	const job = jobsOf(workflow)[0]?.[1];
	return job === undefined ? ['synthetic job was not parsed'] : releaseEngineJobProblems(job);
}

for (const name of ['pr.yml', 'nightly.yml', 'release.yml']) {
	const workflow = read(name);
	if (!workflow) continue;
	for (const [job, body] of jobsOf(workflow)) {
		for (const problem of releaseEngineJobProblems(body)) {
			fail(`${name} job '${job}': ${problem}`);
		}
	}
}

const shallowReleaseProblems = syntheticReleaseProblems(syntheticReleaseWorkflow(
	['fetch-depth: 1'],
	'bun test tools/scripts/release/engine/tests/ --timeout 60000',
));
if (!shallowReleaseProblems.some((problem) => problem.includes('fetch-depth')) || !shallowReleaseProblems.some((problem) => problem.includes('fetch-tags'))) {
	fail('workflow audit self-probe: a shallow, tagless Release Engine checkout was accepted');
} else ok('workflow audit rejects a shallow, tagless Release Engine checkout');

const unboundedReleaseProblems = syntheticReleaseProblems(syntheticReleaseWorkflow(
	['fetch-depth: 0', 'fetch-tags: true'],
	'bun test tools/scripts/release/engine/tests/',
));
if (!unboundedReleaseProblems.some((problem) => problem.includes('timeout'))) {
	fail('workflow audit self-probe: a Release Engine command without a timeout was accepted');
} else ok('workflow audit rejects a Release Engine command without a timeout');

const validReleaseProblems = syntheticReleaseProblems(syntheticReleaseWorkflow(
	['fetch-depth: 0', 'fetch-tags: true'],
	'bun test tools/scripts/release/engine/tests/ --timeout 60000',
));
if (validReleaseProblems.length !== 0) {
	fail(`workflow audit self-probe: a correct Release Engine job was rejected (${validReleaseProblems.join('; ')})`);
} else ok('workflow audit accepts a correctly configured Release Engine job');

const NEEDS_TOOLBOX = /test:worker|worker-parity|php bindings\/php|test:fixtures|test:pdf|test:planner|test:parity|fixtures\.script|pdf-parity|planner-parity|parity\.script|yampdf-toolbox/i;
const PREVIEW_TOOLBOX_TESTS = /^bun test apps\/preview\/tests(?:\/[^\s]*)?(?:\s|$)/;
const TOOLBOX_BUILD = /^bun run toolbox build$/;

function previewToolboxProblem(workflow: string): string | null {
	const job = jobsOf(workflow).find(([name]) => name === 'preview-suite')?.[1] ?? '';
	let ready = false;
	for (const step of stepsOf(job)) {
		const commands = runCommandsOf(step);
		if (!ready && commands.some((command) => PREVIEW_TOOLBOX_TESTS.test(command))) {
			return "pr.yml job 'preview-suite': run bun run toolbox build in an earlier step before preview tests";
		}
		if (!/^\s*if:/m.test(step) && !/^\s*continue-on-error:/m.test(step)
			&& commands.some((command) => TOOLBOX_BUILD.test(command))) {
			ready = true;
		}
	}
	return null;
}

if (pr) {
	const problem = previewToolboxProblem(pr);
	if (problem) fail(problem);
	else ok('pr.yml preview-suite builds the toolbox before projection tests');

	const withoutBuild = pr.replace(/^\s*run: bun run toolbox build\s*$/gm, '');
	if (!previewToolboxProblem(withoutBuild)?.includes("job 'preview-suite'")) {
		fail('workflow audit self-probe: preview-suite accepted projection tests without a toolbox build');
	} else ok('workflow audit rejects preview-suite without its toolbox build');
}

for (const name of ['pr.yml', 'nightly.yml', 'release.yml']) {
	const t = read(name);
	if (!t) continue;
	for (const [job, body] of jobsOf(t)) {
		// Comments are not commands: judge only executable/config lines.
		const code = body.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
		if (NEEDS_TOOLBOX.test(code) && !/bun run toolbox build/.test(code)) {
			fail(`${name} job '${job}': consumes the toolbox (PHP/worker-parity/qpdf oracle) but never builds the image — a fresh runner would fail`);
		}
	}
}
ok('every toolbox-consuming JOB builds the image first');

// 5. The monolithic validate.yml is retired.
if (existsSync(join(WF, 'validate.yml'))) fail('validate.yml still present — the tiered set replaces it (duplicate heavy PR suite)');
else ok('monolithic validate.yml retired');

console.log(failures === 0 ? 'CI WORKFLOWS AUDIT PASS' : `CI WORKFLOWS AUDIT: ${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
