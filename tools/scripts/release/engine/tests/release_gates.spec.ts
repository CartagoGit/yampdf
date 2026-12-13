#!/usr/bin/env bun
// Release Engine — release gate tests. The per-component changelogs and
// the per-component tags are the last pieces of "each component publishes
// on its own": these tests prove the gates really catch a missing or stale
// changelog, and that the tag plan is what the registry declares.
//
// Usage: bun test tools/scripts/release/engine/tests/
import { test, expect } from 'bun:test';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertCertification, assertExactPullRequestRun, assertGreenChecks, assertMergedPromotion, assertSameTree, releasePlan, runRelease } from '../../release.script.ts';
import { resolveTag } from '../tag.script.ts';
import type { CommandResult, CommandRunner } from '../../release.script.ts';
import { SURFACES } from '../../../ci/certification.script.ts';
import { loadRegistry, releasesFromGit, ROOT } from '../registry.helper.ts';
import { checkChangelogs, changelogPath, renderChangelog, writeComponentChangelogs } from '../changelog_files.service.ts';
import { extractSurface, sdkSnapshotSymbols } from '../surface.analyzer.ts';

const registry = loadRegistry(ROOT);
const ledger = JSON.parse(readFileSync(join(ROOT, 'releases/state.json'), 'utf8')) as { versions: Record<string, string> };

test('every released component has a changelog next to it', () => {
	for (const [id, def] of Object.entries(registry.components)) {
		if (!releasesFromGit(def) || !ledger.versions[id]) continue;
		const path = changelogPath(def.path);
		expect(existsSync(join(ROOT, path)), `${id} → ${path}`).toBe(true);
	}
});

test('Go, .NET and Java stay Git-only and preserve their product release prefixes', () => {
	for (const [id, prefix] of [['go', 'go/v'], ['dotnet', 'dotnet/v'], ['java', 'java/v']] as const) {
		const component = registry.components[id]!;
		expect(component.tagPrefix).toBe(prefix);
		expect(component.registry).toBeNull();
		expect(component.manifest).toBeNull();
		expect(component.publishable).toBe(false);
		expect(component.publicApi).toEqual([`${component.path}/api.snapshot.json`]);
	}
});

test('only the Go SDK opts into a nested module tag', () => {
	const go = registry.components.go!;
	expect(Object.entries(registry.components).filter(([, component]) => component.goModuleRepository).map(([id]) => id)).toEqual(['go']);
	const module = readFileSync(join(ROOT, go.path, 'go.mod'), 'utf8').match(/^module\s+(\S+)/mu)?.[1];
	expect(module).toBe(`${go.goModuleRepository}/${go.path}`);
});

test('Git-only SDKs have nonempty checked public API snapshots', () => {
	for (const id of ['go', 'dotnet', 'java']) {
		const component = registry.components[id]!;
		const [snapshotPath] = component.publicApi;
		expect(snapshotPath).toBe(`${component.path}/api.snapshot.json`);
		const symbols = sdkSnapshotSymbols(readFileSync(join(ROOT, snapshotPath!), 'utf8'), snapshotPath!);
		expect(symbols.length, `${id} public API snapshot is empty`).toBeGreaterThan(0);
	}
});

test('every component changelog documents the version the ledger records', () => {
	const problems = checkChangelogs(registry, ledger.versions, ROOT);
	expect(problems.map((p) => `${p.component}: ${p.problem}`)).toEqual([]);
});

test('a stale changelog is detected and named (the check is not vacuous)', () => {
	// A ledger version the changelog does not mention must be reported.
	const problems = checkChangelogs(registry, { ...ledger.versions, ts: '9.9.9' }, ROOT);
	expect(problems.length).toBeGreaterThan(0);
	expect(problems.some((p) => p.component === 'ts')).toBe(true);
});

test('a Git-only component changelog must match its recorded version', () => {
	const problems = checkChangelogs(registry, { ...ledger.versions, preview: '99.0.0' }, ROOT);
	expect(problems.some((p) => p.component === 'preview')).toBe(true);
	const javaProblems = checkChangelogs(registry, { ...ledger.versions, java: '99.0.0' }, ROOT);
	expect(javaProblems.some((p) => p.component === 'java')).toBe(true);
});

test('the changelog entry describes the consumer view, not the internals', () => {
	const text = renderChangelog(null, {
		nextVersion: '0.3.0',
		reason: 'implementation changed',
		apiChange: { added: ['bindings/ts/src/index.ts::function:render'], changed: [], deprecated: [], removed: [] },
	}, 'YamPdf TypeScript/JavaScript binding', 'npm', '0.1.1');
	expect(text).toContain('## 0.3.0');
	expect(text).toContain('Updated YamPdf Core to 0.1.1.');
	expect(text).toContain('render');
	expect(text).toContain('nothing here is typed by hand');
});

test('the core changelog does not claim to adopt a core', () => {
	const text = renderChangelog(null, {
		nextVersion: '0.1.2',
		reason: 'implementation changed',
		apiChange: { added: [], changed: [], deprecated: [], removed: [] },
	}, 'YamPdf Rust core', 'crates.io', null);
	expect(text).not.toContain('Updated YamPdf Core to');
});

test('every registry package and Preview declare a component Git tag prefix', () => {
	const required = Object.entries(registry.components).filter(([id, def]) => def.publishable || id === 'preview');
	for (const [id, def] of required) expect(def.tagPrefix, id).toBe(`${id}/v`);
});

test('Git release prefixes are unique', () => {
	const prefixes = Object.values(registry.components).filter(releasesFromGit).map((definition) => definition.tagPrefix);
	expect(new Set(prefixes).size).toBe(prefixes.length);
	expect(prefixes.every((prefix) => prefix?.endsWith('/v'))).toBe(true);
});

// --- regressions found by the independent review -----------------------------

test('the first component changelog is byte-identical after refreshing the same release', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-first-changelog-'));
	try {
		const component = registry.components.ts!;
		mkdirSync(join(root, component.path), { recursive: true });
		const relativePath = changelogPath(component.path);
		const path = join(root, relativePath);
		writeFileSync(path, '# TypeScript changelog\n');
		const plan = {
			baseline: 'HEAD',
			target: 'HEAD',
			components: [{
				component: 'ts',
				reason: 'First component release',
				apiChange: { added: [], changed: [], deprecated: [], removed: [] },
			}],
		};
		const versions = { ts: '0.1.0' };
		expect(writeComponentChangelogs(plan, registry, versions, '0.1.0', root)).toEqual([relativePath]);
		const first = readFileSync(path, 'utf8');
		expect(first).toContain('## 0.1.0 - ');
		expect(first.endsWith('\n\n')).toBe(false);
		expect(writeComponentChangelogs(plan, registry, versions, '0.1.0', root)).toEqual([]);
		expect(readFileSync(path, 'utf8')).toBe(first);
	} finally {
		rmSync(root, { force: true, recursive: true });
	}
});

test('a second release does NOT duplicate the changelog preamble', () => {
	// Reviewer finding: the old header block was kept, so the second entry
	// repeated the whole preamble — an invalid Keep a Changelog document.
	const first = renderChangelog(null, {
		nextVersion: '0.2.0',
		reason: 'x',
		apiChange: { added: [], changed: [], deprecated: [], removed: [] },
	}, 'YamPdf TS binding', 'npm', '0.1.1');
	const second = renderChangelog(first, {
		nextVersion: '0.2.1',
		reason: 'y',
		apiChange: { added: [], changed: [], deprecated: [], removed: [] },
	}, 'YamPdf TS binding', 'npm', '0.1.1');
	expect(second.match(/nothing here is typed by hand/g)?.length ?? 0).toBe(1);
	expect(second.match(/^## /gm)?.length ?? 0).toBe(2);
	expect(second).toContain('## 0.2.0');
	expect(second).toContain('## 0.2.1');
});

test('the public surface of every binding is NOT empty', () => {
	// Reviewer finding: the PHP binding's surface was almost empty (only
	// the client class), so a breaking change in its functional API would
	// have gone UNDETECTED and the engine would publish a patch.
	for (const [id, def] of Object.entries(registry.components)) {
		if (!def.publishable) continue;
		const surface = extractSurface('HEAD', id, def.kind, def.publicApi);
		expect(surface.symbols.length, `${id} public surface is empty`).toBeGreaterThan(0);
	}
});

test('every binding publishes its version() in its surface', () => {
	for (const id of ['ts', 'python', 'php']) {
		const def = registry.components[id]!;
		const surface = extractSurface('HEAD', id, def.kind, def.publicApi);
		const names = surface.symbols.map((s) => s.name.split('::').pop() ?? '');
		expect(names.some((n) => n.endsWith(':version')), `${id} does not publish version()`).toBe(true);
	}
});

test('a symbol is counted ONCE even when it is re-exported', () => {
	// A re-export and its declaration are the same published symbol: two
	// entries would make every plan report a false "added".
	const def = registry.components.ts!;
	const surface = extractSurface('HEAD', 'ts', def.kind, def.publicApi);
	const bare = surface.symbols.map((s) => (s.name.split('::').pop() ?? '').split(':').pop() ?? '');
	expect(new Set(bare).size).toBe(bare.length);
});

test('an unchanged re-export is NOT reported as changed', () => {
	// A false "changed" would make the engine publish a BREAKING version.
	const def = registry.components.ts!;
	const surface = extractSurface('HEAD', 'ts', def.kind, def.publicApi);
	const reExported = surface.symbols.filter((s) => s.reExport);
	for (const s of reExported) {
		expect(s.signature, s.name).not.toContain('export function');
		expect(s.signature.length, s.name).toBeLessThan(160);
	}
});

test('release certification requires the exact candidate and every recorded surface', () => {
	const candidate = 'a'.repeat(40);
	const valid = JSON.stringify({
		candidateSha: candidate,
		covered: true,
		surfaces: SURFACES.map(({ name }) => ({ name, covered: true })),
	});
	expect(assertCertification(valid, candidate).covered).toBe(true);
	expect(() => assertCertification(valid, 'b'.repeat(40))).toThrow('exact candidate');
	expect(() => assertCertification(JSON.stringify({
		candidateSha: candidate, covered: true,
		surfaces: SURFACES.map(({ name }) => ({ name, covered: name !== 'preview' })),
	}), candidate)).toThrow('exact candidate');
});

test('release checks recognize skipped certification surfaces by their actual workflow names', () => {
	const required = [{ name: 'ci', state: 'SUCCESS' }, { name: 'gate', state: 'SUCCESS' }];
	assertGreenChecks([
		...required,
		{ name: 'ci', state: 'SUCCESS' }, { name: 'gate', state: 'success' },
		{ name: 'bindings-tier1', state: 'SKIPPED' },
		{ name: 'core-suite', state: 'SKIPPED' },
		{ name: 'preview-suite', state: 'SKIPPED' },
		{ name: 'mcp-suite', state: 'SKIPPED' },
		{ name: 'Offline PDF-only worker (${{ matrix.platform }})', state: 'SKIPPED' },
		{ name: 'Offline PDF-only worker (windows-x64)', state: 'SKIPPING' },
	]);
	for (const name of ['changes', 'unrelated', 'Offline PDF-only worker (unknown-platform)']) {
		expect(() => assertGreenChecks([...required, { name, state: 'SKIPPED' }])).toThrow(`${name} is SKIPPED`);
	}
	for (const state of ['FAILURE', 'CANCELLED', 'IN_PROGRESS', 'PENDING']) {
		expect(() => assertGreenChecks([...required, { name: 'mcp-suite', state }])).toThrow(`mcp-suite is ${state}`);
	}
	expect(() => assertGreenChecks([{ name: 'ci', state: 'SUCCESS' }, { name: 'gate', state: 'SKIPPED' }])).toThrow('gate');
	expect(() => assertGreenChecks([{ name: 'ci', state: 'SUCCESS' }])).toThrow('gate');
});

test('promotion must match exact develop candidate and exact main merge commit', () => {
	const candidate = 'a'.repeat(40);
	const main = 'b'.repeat(40);
	const promotion = { number: 42, state: 'MERGED', baseRefName: 'main', headRefName: 'develop', headRefOid: candidate, mergeCommit: { oid: main } };
	assertMergedPromotion(promotion, candidate, main);
	expect(() => assertMergedPromotion({ ...promotion, headRefOid: 'c'.repeat(40) }, candidate, main)).toThrow('exact merged');
	expect(() => assertMergedPromotion(promotion, candidate, 'd'.repeat(40))).toThrow('exact merged');
	assertSameTree('e'.repeat(40), 'e'.repeat(40));
	expect(() => assertSameTree('e'.repeat(40), 'f'.repeat(40))).toThrow('tree differs');
});

test('PR workflow evidence must come from the exact successful pull_request run for its head SHA', () => {
	const candidate = 'a'.repeat(40);
	const pr = { number: 42, state: 'MERGED', baseRefName: 'main', headRefName: 'develop', headRefOid: candidate };
	const runs = [
		{ databaseId: 2, attempt: 1, workflowName: 'pr', event: 'pull_request', headBranch: 'develop', headSha: candidate, status: 'completed', conclusion: 'success' },
		{ databaseId: 3, attempt: 1, workflowName: 'pr', event: 'push', headBranch: 'develop', headSha: candidate, status: 'completed', conclusion: 'success' },
		{ databaseId: 4, attempt: 1, workflowName: 'pr', event: 'pull_request', headBranch: 'develop', headSha: 'b'.repeat(40), status: 'completed', conclusion: 'success' },
	];
	expect(assertExactPullRequestRun(runs, pr).databaseId).toBe(2);
	expect(() => assertExactPullRequestRun([{ ...runs[0]!, conclusion: 'failure' }], pr)).toThrow('No successful pr.yml');
});

test('existing project and component tags are idempotent only at their exact target', () => {
	const target = 'a'.repeat(40);
	expect(resolveTag(null, null, target)).toBe('create');
	expect(resolveTag(target, null, target)).toBe('push');
	expect(resolveTag(target, target, target)).toBe('skip');
	expect(() => resolveTag('b'.repeat(40), null, target)).toThrow('expected');
	expect(() => resolveTag(null, 'b'.repeat(40), target)).toThrow('expected');
});

test('open refuses missing exact-hosted certification before asking Delendai to promote', () => {
	const candidate = 'a'.repeat(40);
	const rootVersion = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }).version;
	const calls: string[] = [];
	const fake: CommandRunner = (command, args): CommandResult => {
		calls.push(`${command} ${args.join(' ')}`);
		if (command === 'git' && args[0] === 'rev-parse') return { status: 0, stdout: args[1] === 'HEAD' || args[1] === 'origin/develop' ? candidate : '', stderr: '' };
		if (command === 'git' && args[0] === 'branch') return { status: 0, stdout: 'develop', stderr: '' };
		if (command === 'git' && args[0] === 'status') return { status: 0, stdout: '', stderr: '' };
		if (command === 'delendai' && args[0] === 'validate') return { status: 0, stdout: '', stderr: '' };
		if (command === 'bun' && args[0] === 'tools/scripts/release/engine/plan.script.ts') {
			return { status: 0, stdout: JSON.stringify({ target: candidate, blockers: [], project: { nextVersion: rootVersion } }), stderr: '' };
		}
		if (command === 'gh' && args[0] === 'run' && args[1] === 'list') return { status: 0, stdout: '[]', stderr: '' };
		return { status: 0, stdout: '', stderr: '' };
	};
	expect(() => runRelease(['open'], fake)).toThrow('No successful develop CI run');
	expect(calls.some((call) => call.startsWith('delendai release promote'))).toBe(false);
	expect(calls.some((call) => call.startsWith('gh pr create'))).toBe(false);
});

test('release flow never writes develop directly and finishes Git-only when no follow route exists', () => {
	const source = readFileSync(join(ROOT, 'tools/scripts/release/release.script.ts'), 'utf8');
	const tagSource = readFileSync(join(ROOT, 'tools/scripts/release/engine/tag.script.ts'), 'utf8');
	expect(source).toContain("['release', 'promote', 'main']");
	expect(source).toContain('No certified release-follow route is configured');
	expect(source).not.toContain("['push', 'origin', 'develop']");
	expect(source).not.toContain("['merge', 'origin/main'");
	expect(tagSource).toContain("['push', '--atomic', 'origin', ...refs]");
	expect(tagSource).toContain("['ls-remote', '--tags', 'origin'");
});

test('release plan forwards explicit prerelease selection to the canonical planner', () => {
	const candidate = 'a'.repeat(40);
	const calls: string[] = [];
	const fake: CommandRunner = (command, args): CommandResult => {
		calls.push(`${command} ${args.join(' ')}`);
		return { status: 0, stdout: JSON.stringify({
			target: candidate, blockers: [], project: { nextVersion: '0.19.0-alpha.1' },
		}), stderr: '' };
	};
	expect(releasePlan(fake, candidate, 'alpha')).toEqual({ version: '0.19.0-alpha.1', blockers: [] });
	expect(calls).toEqual(['bun tools/scripts/release/engine/plan.script.ts --json --prerelease=alpha']);
});

test('open forwards an explicit prerelease request and refuses an unprepared candidate before forge access', () => {
	const candidate = 'a'.repeat(40);
	const calls: string[] = [];
	const fake: CommandRunner = (command, args): CommandResult => {
		calls.push(`${command} ${args.join(' ')}`);
		if (command === 'git' && args[0] === 'branch') return { status: 0, stdout: 'develop', stderr: '' };
		if (command === 'git' && args[0] === 'rev-parse') return { status: 0, stdout: candidate, stderr: '' };
		if (command === 'git' && args[0] === 'status') return { status: 0, stdout: '', stderr: '' };
		if (command === 'bun' && args[0] === 'tools/scripts/release/engine/plan.script.ts') {
			return { status: 0, stdout: JSON.stringify({
				target: candidate, blockers: [], project: { nextVersion: '0.19.0-alpha.1' },
			}), stderr: '' };
		}
		return { status: 0, stdout: '', stderr: '' };
	};
	expect(() => runRelease(['open', '--prerelease=alpha'], fake)).toThrow('package.json must be mechanically prepared');
	expect(calls).toContain('bun tools/scripts/release/engine/plan.script.ts --json --prerelease=alpha');
	expect(calls.some((call) => call.startsWith('gh '))).toBe(false);
});

test('finish accepts the canonical prerelease only for its exact merged promotion', () => {
	const candidate = 'a'.repeat(40);
	const main = 'b'.repeat(40);
	const version = '0.19.0-alpha.1';
	const calls: string[] = [];
	const fake: CommandRunner = (command, args): CommandResult => {
		calls.push(`${command} ${args.join(' ')}`);
		if (command === 'gh' && args[0] === 'pr' && args[1] === 'list') {
			return { status: 0, stdout: JSON.stringify([{
				number: 42, state: 'MERGED', baseRefName: 'main', headRefName: 'develop',
				headRefOid: candidate, mergeCommit: { oid: main },
			}]), stderr: '' };
		}
		if (command === 'git' && args[0] === 'show' && args[1] === `${candidate}:package.json`) {
			return { status: 0, stdout: JSON.stringify({ version }), stderr: '' };
		}
		if (command === 'bun' && args[0] === 'tools/scripts/release/engine/tag.script.ts') {
			return { status: 0, stdout: '', stderr: '' };
		}
		return { status: 0, stdout: '', stderr: '' };
	};
	runRelease(['finish', version], fake);
	expect(calls).toContain(`bun tools/scripts/release/engine/tag.script.ts --revision=${main} --candidate=${candidate} --pr=42 --version=${version}`);
});

test.each([true, false])('opens the exact candidate with a configured Delendai route (%s)', (configured) => {
	const candidate = 'a'.repeat(40);
	const packageVersion = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }).version;
	const calls: string[] = [];
	let listCalls = 0;
	const fake: CommandRunner = (command, args): CommandResult => {
		calls.push(`${command} ${args.join(' ')}`);
		if (command === 'git' && args[0] === 'rev-parse') return { status: 0, stdout: candidate, stderr: '' };
		if (command === 'git' && args[0] === 'branch') return { status: 0, stdout: 'develop', stderr: '' };
		if (command === 'git' && args[0] === 'status') return { status: 0, stdout: '', stderr: '' };
		if (command === 'delendai' && args[0] === 'validate') return { status: 0, stdout: '', stderr: '' };
		if (command === 'delendai' && args[0] === 'release' && !configured) {
			return {
				status: 4, stderr: '',
				stdout: 'promote main <- : failed — `main` declares no `promotedFrom` in `development.branches.rules`.',
			};
		}
		if (command === 'bun' && args[0] === 'tools/scripts/release/engine/plan.script.ts') {
			return { status: 0, stdout: JSON.stringify({ target: candidate, blockers: [], project: { nextVersion: packageVersion } }), stderr: '' };
		}
		if (command === 'gh' && args[0] === 'run' && args[1] === 'list') {
			return { status: 0, stdout: JSON.stringify([{ databaseId: 99, attempt: 1, headSha: candidate, event: 'push', status: 'completed', conclusion: 'success', workflowName: 'pr' }]), stderr: '' };
		}
		if (command === 'gh' && args[0] === 'run' && args[1] === 'view') {
			return { status: 0, stdout: JSON.stringify({ headSha: candidate, event: 'push', status: 'completed', conclusion: 'success', jobs: [
				{ name: 'ci', conclusion: 'success' }, { name: 'gate', conclusion: 'success' },
			] }), stderr: '' };
		}
		if (command === 'gh' && args[0] === 'run' && args[1] === 'download') {
			const directory = args[args.indexOf('--dir') + 1]!;
			writeFileSync(join(directory, 'yampdf-certification.json'), JSON.stringify({
				candidateSha: candidate, covered: true, surfaces: SURFACES.map(({ name }) => ({ name, covered: true })),
			}));
			return { status: 0, stdout: '', stderr: '' };
		}
		if (command === 'gh' && args[0] === 'pr' && args[1] === 'list') {
			listCalls++;
			const prs = listCalls === 1 ? [] : [{ number: 42, state: 'OPEN', baseRefName: 'main', headRefName: 'develop', headRefOid: candidate }];
			return { status: 0, stdout: JSON.stringify(prs), stderr: '' };
		}
		return { status: 0, stdout: '', stderr: '' };
	};
	runRelease(['open'], fake);
	expect(calls.some((call) => call === 'delendai release promote main')).toBe(true);
	expect(calls.some((call) => call.startsWith('gh pr create'))).toBe(!configured);
	expect(calls.some((call) => call.startsWith('gh run download 99'))).toBe(true);
	expect(calls.some((call) => call === 'git push origin develop')).toBe(false);
});
