#!/usr/bin/env bun
// Release Engine — release gate tests. The per-component changelogs and
// the per-component tags are the last pieces of "each component publishes
// on its own": these tests prove the gates really catch a missing or stale
// changelog, and that the tag plan is what the registry declares.
//
// Usage: bun test tools/scripts/release/engine/tests/
import { test, expect } from 'bun:test';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import * as ts from 'typescript';
import { assertCertification, assertExactPullRequestRun, assertGreenChecks, assertMergedPromotion, assertSameTree, dispatchNativeSdkRelease, dispatchPreviewProof, dispatchPythonRelease, dispatchPythonWorkers, dispatchCratesRelease, dispatchNugetRelease, inspectNpmPublication, releasePlan, runRelease } from '../../release.script.ts';
import { resolveTag, runTag } from '../tag.script.ts';
import { assertPreAlphaQualificationReplacement, prepareAlphaQualificationRepairIntent } from '../planner.service.ts';
import type { CommandResult, CommandRunner } from '../../release.script.ts';
import { SURFACES } from '../../../ci/certification.script.ts';
import { composerTagAt, loadRegistry, releasesFromGit, ROOT } from '../registry.helper.ts';
import { checkChangelogs, changelogPath, renderChangelog, writeComponentChangelogs } from '../changelog_files.service.ts';
import { extractSurface, sdkSnapshotSymbols } from '../surface.analyzer.ts';
import { encodeCertificationAudit } from '../../../ci/certification.service.ts';

const registry = loadRegistry(ROOT);
const ledger = JSON.parse(readFileSync(join(ROOT, 'releases/state.json'), 'utf8')) as { versions: Record<string, string> };

test('every released component has a changelog next to it', () => {
	for (const [id, def] of Object.entries(registry.components)) {
		if (!releasesFromGit(def) || !ledger.versions[id]) continue;
		const path = changelogPath(def.path);
		expect(existsSync(join(ROOT, path)), `${id} → ${path}`).toBe(true);
	}
});

test('every runnable application has its own private workspace, changelog and Git release', () => {
	const apps = readdirSync(join(ROOT, 'apps')).filter((id) => existsSync(join(ROOT, 'apps', id, 'package.json')));
	const registered = Object.keys(registry.components).filter((id) => registry.components[id]!.path.startsWith('apps/'));
	expect(registered.sort()).toEqual(apps.sort());
	for (const id of apps) {
		const component = registry.components[id]!;
		expect(component.path, id).toBe(`apps/${id}`);
		expect(component.tagPrefix, id).toBe(`${id}/v`);
		expect(component.registry, id).toBeNull();
		expect(component.publishable, id).toBe(false);
		expect(component.validations.length, id).toBeGreaterThan(0);
		const manifest = JSON.parse(readFileSync(join(ROOT, component.path, 'package.json'), 'utf8'));
		expect(manifest.name, id).toBe(`@yampdf/${id}`);
		expect(manifest.private, id).toBe(true);
		expect(existsSync(join(ROOT, changelogPath(component.path))), id).toBe(true);
	}
	expect(registry.components.docs!.validations).toContain('docs-suite');
	expect(registry.components['external-mcp']!.validations).toContain('mcp-suite');
	expect(registry.components.runner!.validations).toContain('bindings-tier1');
});

test('Docs and external MCP include their shared runtime sources', () => {
	for (const [id, inputs] of Object.entries({
		docs: ['libs/capabilities', 'libs/app-shell', 'libs/benchmark-contract', 'libs/package-downloads', 'apps/benchmarks/src', 'apps/downloads/src'],
		'external-mcp': [
			'libs/native/java-toolchain.helper.ts', 'libs/native/product-path.helper.ts', 'libs/package-downloads/downloads.registry.ts',
			'product/yampdf/bindings/ts/src/worker-frame.service.ts', 'product/yampdf/bindings/ts/src/version.constant.ts',
		],
	})) {
		for (const path of ['product/yampdf/core/contract/capability.registry.json', ...inputs]) {
			expect(registry.components[id]?.productionInputs, id).toContain(path);
		}
	}
});

test('MCP tracks its transitive capability imports without browser preferences', () => {
	const directory = 'apps/external-mcp/src';
	const sources = new Set(readdirSync(join(ROOT, directory)).filter((file) => file.endsWith('.ts')).map((file) => directory + '/' + file));
	const capability = (file: string) => file.startsWith('libs/capabilities/');
	for (const source of sources) {
		const file = join(ROOT, source);
		for (const entry of ts.preProcessFile(readFileSync(file, 'utf8')).importedFiles) {
			if (!entry.fileName.startsWith('.')) continue;
			const path = relative(ROOT, resolve(dirname(file), entry.fileName)).replaceAll('\\', '/');
			if (capability(path)) sources.add(path);
		}
	}
	const inputs = registry.components['external-mcp']!.productionInputs!;
	expect(inputs).not.toContain('libs/capabilities');
	expect(inputs.filter(capability).sort()).toEqual([...sources].filter(capability).sort());
});

test('Staged SDKs preserve independent ledger release identities', () => {
	for (const [id, prefix, channel] of [['go', 'go/v', 'go-modules'], ['dotnet', 'dotnet/v', 'nuget.org'], ['java', 'java/v', 'maven-central']] as const) {
		const component = registry.components[id]!;
		expect(component.tagPrefix).toBe(prefix);
		expect(component.registry).toBe(component.publishable ? channel : null);
		if (id === 'go') expect(component.publishable).toBe(true);
		expect(component.manifest).toBeNull();
		expect(component.versionSource).toBe('ledger');
		expect(component.workerManifest?.startsWith(`${component.path}/`)).toBe(true);
		expect(component.publicApi).toEqual([`${component.path}/api.snapshot.json`]);
	}
});

test('only the Go SDK opts into a nested module tag', () => {
	const go = registry.components.go!;
	expect(Object.entries(registry.components).filter(([, component]) => component.goModuleRepository).map(([id]) => id)).toEqual(['go']);
	const module = readFileSync(join(ROOT, go.path, 'go.mod'), 'utf8').match(/^module\s+(\S+)/mu)?.[1];
	expect(module).toBe(`${go.goModuleRepository}/${go.path}`);
});

test('Staged SDKs have nonempty checked public API snapshots', () => {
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
		surfaces: SURFACES.filter(({ name }) => name !== 'docs').map(({ name }) => ({ name, covered: true })),
	}), candidate)).toThrow('exact candidate');
	expect(() => assertCertification(JSON.stringify({
		candidateSha: candidate, covered: true,
		surfaces: SURFACES.map(({ name }) => ({ name, covered: name !== 'preview' })),
	}), candidate)).toThrow('exact candidate');
});

test('release certification accepts compact v3 while keeping its exact surface checks', () => {
	const candidate = 'a'.repeat(40);
	const valid = encodeCertificationAudit({
		candidateSha: candidate,
		covered: true,
		advancedRecords: [],
		surfaces: SURFACES.map(({ name }) => ({ name, covered: true })),
	});
	expect(assertCertification(valid, candidate).covered).toBe(true);
	expect(() => assertCertification(valid, 'b'.repeat(40))).toThrow('exact candidate');
});

test('release checks recognize skipped certification surfaces by their actual workflow names', () => {
	const required = [{ name: 'ci', state: 'SUCCESS' }, { name: 'gate', state: 'SUCCESS' }];
	assertGreenChecks([
		...required,
		{ name: 'ci', state: 'SUCCESS' }, { name: 'gate', state: 'success' },
		{ name: 'bindings-tier1', state: 'SKIPPED' },
		{ name: 'core-suite', state: 'SKIPPED' },
		{ name: 'preview-suite', state: 'SKIPPED' },
		{ name: 'docs-suite', state: 'SKIPPED' },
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
	const rootVersion = '0.33.0';
	const calls: string[] = [];
	const fake: CommandRunner = (command, args): CommandResult => {
		calls.push(`${command} ${args.join(' ')}`);
		if (command === 'git' && args[0] === 'rev-parse') return { status: 0, stdout: args[1] === 'HEAD' || args[1] === 'origin/develop' ? candidate : '', stderr: '' };
		if (command === 'git' && args[0] === 'branch') return { status: 0, stdout: 'develop', stderr: '' };
		if (command === 'git' && args[0] === 'status') return { status: 0, stdout: '', stderr: '' };
		if (command === 'git' && args[0] === 'show' && args[1] === `${candidate}:releases/policy.json`) {
			return { status: 0, stdout: JSON.stringify({ versioning: { lifecycleStage: 'pre-alpha' } }), stderr: '' };
		}
		if (command === 'git' && args[0] === 'show' && args[1] === `${candidate}:package.json`) {
			return { status: 0, stdout: JSON.stringify({ version: rootVersion }), stderr: '' };
		}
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

test('release tool never writes develop directly or invokes registry commands', () => {
	const source = readFileSync(join(ROOT, 'tools/scripts/release/release.script.ts'), 'utf8');
	const tagSource = readFileSync(join(ROOT, 'tools/scripts/release/engine/tag.script.ts'), 'utf8');
	expect(source).toContain("['release', 'promote', 'main']");
	expect(source).toContain('No certified release-follow route is configured');
	expect(source).not.toContain("['push', 'origin', 'develop']");
	expect(source).not.toContain("['merge', 'origin/main'");
	expect(tagSource).toContain("['push', '--atomic', 'origin', ...refs]");
	expect(tagSource).toContain('readRemoteReleaseTagObjects(runCommand, ROOT, tags.map');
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

test('open rejects a suffixed live release before forge access', () => {
	const candidate = 'a'.repeat(40);
	const calls: string[] = [];
	const fake: CommandRunner = (command, args): CommandResult => {
		calls.push(`${command} ${args.join(' ')}`);
		if (command === 'git' && args[0] === 'branch') return { status: 0, stdout: 'develop', stderr: '' };
		if (command === 'git' && args[0] === 'rev-parse') return { status: 0, stdout: candidate, stderr: '' };
		if (command === 'git' && args[0] === 'status') return { status: 0, stdout: '', stderr: '' };
		if (command === 'git' && args[0] === 'show' && args[1] === `${candidate}:releases/policy.json`) {
			return { status: 0, stdout: JSON.stringify({ versioning: { lifecycleStage: 'alpha' } }), stderr: '' };
		}
		if (command === 'git' && args[0] === 'show' && args[1] === `${candidate}:package.json`) {
			return { status: 0, stdout: JSON.stringify({ version: '0.19.0' }), stderr: '' };
		}
		if (command === 'bun' && args[0] === 'tools/scripts/release/engine/plan.script.ts') {
			return { status: 0, stdout: JSON.stringify({
				target: candidate, blockers: [], project: { nextVersion: '0.19.0-alpha.1' },
			}), stderr: '' };
		}
		return { status: 0, stdout: '', stderr: '' };
	};
	expect(() => runRelease(['open', '--prerelease=alpha'], fake)).toThrow('configured alpha lifecycle stage');
	expect(calls).toContain('bun tools/scripts/release/engine/plan.script.ts --json --prerelease=alpha');
	expect(calls.some((call) => call.startsWith('gh '))).toBe(false);
});

interface FinishScenario {
	readonly projectVersion: string;
	readonly candidate: string;
	readonly main: string;
	readonly tsVersion: string;
	readonly previousTsVersion?: string;
	readonly workflowExists: boolean;
	readonly tsTagTarget?: string;
	readonly dispatchStatuses?: readonly number[];
	readonly npmRuns?: readonly { databaseId: number; status: string; conclusion: string | null; jobs: number; snapshotStatus?: string }[];
	readonly npmReceipt?: { commit: string; integrity: string };
	readonly native?: {
		readonly previousCore?: string;
		readonly mainTip?: string;
		readonly coreTarget?: string;
		readonly projectTarget?: string;
		readonly runStatus?: string;
		readonly runConclusion?: string;
	};

}

function finishRunner(scenario: FinishScenario): { readonly calls: string[]; readonly runner: CommandRunner } {
	const calls: string[] = [];
	let dispatchAttempts = 0;
	const runner: CommandRunner = (command, args): CommandResult => {
		const call = `${command} ${args.join(' ')}`;
		calls.push(call);
		if (command === 'git' && args[0] === 'fetch') return { status: 0, stdout: '', stderr: '' };
		if (command === 'gh' && args[0] === 'pr' && args[1] === 'list') {
			return { status: 0, stdout: JSON.stringify([{
				number: 42, state: 'MERGED', baseRefName: 'main', headRefName: 'develop',
				headRefOid: scenario.candidate, mergeCommit: { oid: scenario.main },
			}]), stderr: '' };
		}
		if (command === 'git' && args[0] === 'show' && args[1] === `${scenario.candidate}:package.json`) {
			return { status: 0, stdout: JSON.stringify({ version: scenario.projectVersion }), stderr: '' };
		}
		if (command === 'bun' && args[0] === 'tools/scripts/release/engine/tag.script.ts') {
			return { status: 0, stdout: '', stderr: '' };
		}
		if (scenario.native && command === 'git' && args[0] === 'show') {
			if (args[1] === `${scenario.main}:.github/workflows/publish-native-sdk.yml`) {
				return { status: 0, stdout: readFileSync(join(ROOT, '.github/workflows/publish-native-sdk.yml'), 'utf8'), stderr: '' };
			}
			if (args[1] === `${scenario.main}:releases/distribution.json`) {
				return { status: 0, stdout: readFileSync(join(ROOT, 'releases/distribution.json'), 'utf8'), stderr: '' };
			}
		}
		if (command === 'git' && args[0] === 'ls-tree') {
			return { status: 0, stdout: scenario.workflowExists ? '.github/workflows/publish-npm.yml\n' : '', stderr: '' };
		}
		if (command === 'git' && args[0] === 'show' && args[1] === `${scenario.main}:releases/state.json`) {
			return { status: 0, stdout: JSON.stringify({
				versions: { ts: scenario.tsVersion, core: scenario.native && '0.17.1' },
				lastRelease: { versions: { ts: scenario.previousTsVersion, core: scenario.native?.previousCore } },
			}), stderr: '' };
		}
		if (command === 'git' && args[0] === 'show' && args[1] === 'HEAD:releases/state.json') {
			return { status: 0, stdout: JSON.stringify({ publicationReceipts: { ts: { versions: { [scenario.tsVersion]: scenario.npmReceipt } } } }), stderr: '' };
		}
		if (command === 'git' && args[0] === 'ls-remote' && args[1] === '--heads') {
			return { status: 0, stdout: `${scenario.native?.mainTip ?? scenario.main}\trefs/heads/main`, stderr: '' };
		}
		if (command === 'git' && args[0] === 'ls-remote' && args[1] === '--tags') {
			const tag = args[3]!.replace(/^refs\/tags\//u, '');
			const tagObject = 'c'.repeat(40);
			const customTarget = tag.startsWith('ts/') ? scenario.tsTagTarget
				: tag.startsWith('core/') ? scenario.native?.coreTarget
					: scenario.native?.projectTarget;
			const peeled = customTarget ?? scenario.main;
			return { status: 0, stdout: `${tagObject}\trefs/tags/${tag}\n${peeled}\trefs/tags/${tag}^{}\n`, stderr: '' };
		}
		if (command === 'gh' && args[0] === 'run' && args[1] === 'list' && args.includes('publish-native-sdk.yml')) {
			return { status: 0, stderr: '', stdout: JSON.stringify(scenario.native?.runStatus ? [{
				headSha: scenario.main, displayTitle: `Native SDK core/v0.17.1 (v${scenario.projectVersion})`,
				status: scenario.native.runStatus, conclusion: scenario.native.runConclusion ?? null,
			}] : []) };
		}
		if (command === 'gh' && args[0] === 'run' && args[1] === 'list') {
			return { status: 0, stdout: JSON.stringify((scenario.npmRuns ?? []).map(run => ({ databaseId: run.databaseId,
				attempt: 1, headSha: scenario.main, status: run.status, conclusion: run.conclusion,
				url: `https://github.com/owner/repo/actions/runs/${run.databaseId}`, createdAt: '2026-01-01T00:00:00Z' }))), stderr: '' };
		}
		if (command === 'gh' && args[0] === 'run' && args[1] === 'view') {
			const run = scenario.npmRuns!.find(value => value.databaseId === Number(args[2]))!;
			return { status: 0, stdout: JSON.stringify({ headSha: scenario.main, status: run.snapshotStatus ?? run.status,
				conclusion: run.conclusion, jobs: Array.from({ length: run.jobs }, () => ({})) }), stderr: '' };
		}
		if (command === 'gh' && args[0] === 'workflow' && args[1] === 'run') {
			const status = scenario.dispatchStatuses?.[dispatchAttempts++] ?? 0;
			return { status, stdout: status === 0 ? 'workflow run queued' : '', stderr: status === 0 ? '' : 'dispatch unavailable' };
		}
		return { status: 1, stdout: '', stderr: `unexpected fake command: ${call}` };
	};
	return { calls, runner };
}

const nativePromotion = {
	candidate: 'a'.repeat(40), main: 'b'.repeat(40), projectVersion: '0.46.0',
	tsVersion: '0.18.1', previousTsVersion: '0.18.1', workflowExists: false,
};

test('finish dispatches one shared native archive for a new core version at the certified promotion', () => {
	const scenario = finishRunner({ ...nativePromotion, native: { previousCore: '0.17.0' } });
	runRelease(['finish', nativePromotion.projectVersion], scenario.runner);
	const dispatch = scenario.calls.findIndex(call => call.startsWith('gh workflow run publish-native-sdk.yml'));
	expect(dispatch).toBeGreaterThan(scenario.calls.findIndex(call => call.startsWith('bun tools/scripts/release/engine/tag.script.ts')));
	expect(scenario.calls[dispatch]).toBe(
		`gh workflow run publish-native-sdk.yml --ref main -f project_tag=v0.46.0 -f core_tag=core/v0.17.1 -f promotion=42 -f expected_main=${nativePromotion.main}`,
	);
});

test.each([
	{ previousCore: '0.17.1' },
	{ previousCore: '0.17.0', runStatus: 'queued' },
	{ previousCore: '0.17.0', runStatus: 'completed', runConclusion: 'success' },
])('skips native SDK dispatch for an unchanged core or an active or successful run (%j)', (native) => {
	const { runner, calls } = finishRunner({ ...nativePromotion, native });
	expect(dispatchNativeSdkRelease(runner, nativePromotion.main, nativePromotion.projectVersion, 42)).toBe(false);
	expect(calls.some(call => call.startsWith('gh workflow run'))).toBe(false);
});

test.each([
	[{ mainTip: 'f'.repeat(40) }, 'exact live main'],
	[{ coreTarget: 'f'.repeat(40) }, 'Remote core/v0.17.1 must be an annotated tag'],
	[{ projectTarget: 'f'.repeat(40) }, 'Remote v0.46.0 must be an annotated tag'],
] as const)('rejects native dispatch for a stale source or tag (%j)', (override, message) => {
	const { runner, calls } = finishRunner({ ...nativePromotion, native: { previousCore: '0.17.0', ...override } });
	expect(() => dispatchNativeSdkRelease(runner, nativePromotion.main, nativePromotion.projectVersion, 42)).toThrow(message);
	expect(calls.some(call => call.startsWith('gh workflow run'))).toBe(false);
});

test('native SDK dispatch can retry its exact terminal failure', () => {
	const { runner } = finishRunner({
		...nativePromotion, native: { previousCore: '0.17.0', runStatus: 'completed', runConclusion: 'failure' },
	});
	expect(dispatchNativeSdkRelease(runner, nativePromotion.main, nativePromotion.projectVersion, 42)).toBe(true);
});

test('npm-only finish never starts the native SDK attachment', () => {
	const { runner, calls } = finishRunner({ ...nativePromotion, native: { previousCore: '0.17.0' } });
	runRelease(['finish', nativePromotion.projectVersion, '--npm-only'], runner);
	expect(calls.some(call => call.includes('publish-native-sdk.yml'))).toBe(false);
});

test.each(['component release', 'later catalog grant'])('ordinary finish dispatches Ruby once on the %s', timing => {
	const { main, projectVersion } = nativePromotion;
	const later = timing === 'later catalog grant';
	const baseline = '1'.repeat(40);
	const component = later ? '2'.repeat(40) : main;
	const originalCandidate = '3'.repeat(40);
	const beforeSource = '4'.repeat(40);
	const olderMain = '5'.repeat(40);
	const unknown = '6'.repeat(40);
	const legacyTitle = 'RubyGems candidate rehearsal';
	const promotion = later ? 38 : 42;
	const workflow = 'publish-rubygems.yml';
	const path = `.github/workflows/${workflow}`;
	const source = readFileSync(join(ROOT, path), 'utf8');
	const definition = Bun.YAML.parse(source) as { 'run-name': string; on: { workflow_dispatch: { inputs: Record<string, unknown> } } };
	expect(definition['run-name']).toBe("RubyGems ${{ inputs.component_tag }} (${{ inputs.publish && 'publish' || 'rehearse' }})");
	expect(definition.on.workflow_dispatch.inputs).toMatchObject({
		expected_main: { type: 'string' }, expected_component: { type: 'string' }, expected_gem_sha256: { type: 'string' },
	});
	expect(source.match(/EXPECTED_GEM_SHA256: \$\{\{ inputs.expected_gem_sha256 \}\}/gu)).toHaveLength(2);
	const tag = 'ruby/v0.1.5';
	const scope = { componentTag: tag, promotion, workerTag: 'v0.45.0', gemSha256: 'd'.repeat(64) };
	const publisher = { mode: 'trusted-publisher', workflow, environment: 'publish-rubygems', registryWriteAuthorized: true };
	const workerManifest = 'bindings/ruby/worker-assets.json';
	const scenario = finishRunner(nativePromotion);
	const rehearsal = { headSha: main, displayTitle: `RubyGems ${tag} (rehearse)`, status: 'completed', conclusion: 'success' };
	const runs = [rehearsal];
	let update: typeof scope | undefined = scope;
	const previous = later ? '0.1.5' : '0.1.4';
	let priorGrant = false;
	let olderCatalog: string | null = null;
	let receipt = '0.1.4';
	let releasedVersion = '0.1.5';
	let local = component;
	let remote = component;
	let originalMerge = component;
	const ok = (stdout: string) => ({ status: 0, stdout, stderr: '' });
	const runner: CommandRunner = (command, args) => {
		if (command === 'git') {
			if (args[0] === 'ls-tree' && args.at(-1) === path) return ok(path);
			if (args[0] === 'show' && args[1] === `${main}:releases/distribution.json`) {
				return ok(JSON.stringify({ publishers: { ruby: { ...publisher, updates: { [tag]: update } } } }));
			}
			if (args[0] === 'show' && args[1] === `${main}:releases/state.json`) return ok(JSON.stringify({
				versions: { ruby: '0.1.5' }, lastRelease: { revision: baseline, versions: { ruby: previous } },
				components: { ruby: { releasedVersion, releasedCommit: component } },
				publicationReceipts: { ruby: { kind: 'verified-rubygems-publication', version: receipt } },
			}));
			if (args[1] === `${baseline}:releases/distribution.json`) {
				return ok(JSON.stringify({ publishers: { ruby: { updates: priorGrant ? { [tag]: scope } : {} } } }));
			}
			if (args[1] === `${olderMain}:releases/distribution.json`) {
				return olderCatalog === null ? { status: 1, stdout: '', stderr: 'missing' } : ok(olderCatalog);
			}
			if (args[0] === 'merge-base' && args[1] === '--is-ancestor') {
				if (args[2] === beforeSource && args[3] === component) return ok('');
				if (args[2] === unknown) return { status: 128, stdout: '', stderr: 'unknown revision' };
				if (later && args[2] === olderMain && args[3] === component) return { ...ok(''), status: 1 };
				if (later && ((args[2] === component && args[3] === olderMain) || (args[2] === olderMain && args[3] === main))) return ok('');
				expect([[baseline, main], [component, baseline]]).toContainEqual(args.slice(2));
				return ok('');
			}
			if (later && args[1] === `${component}:releases/state.json`) {
				return ok(JSON.stringify({ versions: { ruby: '0.1.5' }, lastRelease: { versions: { ruby: '0.1.4' } } }));
			}
			if (args[1] === `${component}:releases/components.json`) return ok(JSON.stringify({ components: { ruby: { workerManifest } } }));
			if (args[1] === `${component}:${workerManifest}`) return ok(JSON.stringify({ releaseTag: scope.workerTag }));
			if (args[0] === 'rev-parse' && [`${originalCandidate}^{tree}`, `${component}^{tree}`].includes(args[1]!)) return ok('9'.repeat(40));
			if (args[0] === 'rev-parse' && args[1] === `refs/tags/${tag}^{commit}`) return ok(local);
			if (args[0] === 'ls-remote' && args[3] === `refs/tags/${tag}`) {
				return ok(`${'f'.repeat(40)}\trefs/tags/${tag}\n${remote}\trefs/tags/${tag}^{}`);
			}
		}
		if (later && command === 'gh' && args[0] === 'pr' && args[1] === 'view') {
			expect(args[2]).toBe(String(update?.promotion));
			return ok(JSON.stringify({ number: promotion, state: 'MERGED', headRefName: 'develop', baseRefName: 'main',
				headRefOid: originalCandidate, mergeCommit: { oid: originalMerge } }));
		}
		if (command === 'gh' && args[0] === 'run' && args.includes(workflow)) {
			expect(args.join(' ')).toContain('--branch main --event workflow_dispatch');
			expect(args).not.toContain('--commit');
			return ok(JSON.stringify(runs));
		}
		return scenario.runner(command, args);
	};
	const finish = () => runRelease(['finish', projectVersion], runner);
	const dispatches = () => scenario.calls.filter(call => call.startsWith('gh workflow run '));
	runRelease(['finish', projectVersion, '--npm-only'], runner);
	priorGrant = true;
	finish();
	priorGrant = false;
	if (later) {
		releasedVersion = '0.1.4';
		finish();
		releasedVersion = '0.1.5';
		originalMerge = main;
		expect(finish).toThrow('exact merged develop candidate');
		originalMerge = component;
	}
	receipt = '0.1.5';
	finish();
	receipt = '0.1.4';
	for (update of [undefined, { ...scope, promotion: 43 }, { ...scope, workerTag: 'v0.46.0' }]) finish();
	update = { ...scope, gemSha256: 'invalid' };
	expect(finish).toThrow('exact update');
	update = scope;
	local = 'a'.repeat(40);
	finish();
	local = component;
	remote = 'e'.repeat(40);
	expect(finish).toThrow('annotated tag');
	remote = component;
	for (const ambiguous of [{ headSha: 'invalid' }, { displayTitle: '' }, { displayTitle: legacyTitle },
		{ headSha: unknown, displayTitle: legacyTitle }]) {
		runs[0] = { ...rehearsal, ...ambiguous };
		finish();
	}
	runs.length = 500;
	finish();
	runs.length = 1;
	const bootstrapOnly = { ...publisher, bootstrap: { componentTag: 'ruby/v0.1.3' } };
	if (later) {
		runs[0] = { ...rehearsal, headSha: olderMain, displayTitle: legacyTitle };
		for (olderCatalog of [null, 'broken', '{}', JSON.stringify({
			publishers: { ruby: { ...bootstrapOnly, updates: { [tag]: scope } } },
		})]) finish();
		olderCatalog = JSON.stringify({ publishers: { ruby: bootstrapOnly } });
		runs.push({ ...rehearsal, headSha: olderMain, displayTitle: legacyTitle });
	}
	runs[0] = rehearsal;
	runs.push({ ...rehearsal, headSha: beforeSource, displayTitle: legacyTitle });
	expect(dispatches()).toEqual([]);
	const start = scenario.calls.length;
	finish();
	const expected = `gh workflow run ${workflow} --ref main -f component_tag=${tag} -f promotion=${promotion} -f worker_tag=${scope.workerTag} -f publish=true -f bootstrap=false -f expected_component=${component} -f expected_gem_sha256=${scope.gemSha256} -f expected_main=${main}`;
	expect(dispatches()).toEqual([expected]);
	const tagged = scenario.calls.findIndex((call, index) => index >= start && call.startsWith('bun tools/scripts/release/engine/tag.script.ts'));
	expect(tagged).toBeGreaterThanOrEqual(start);
	expect(scenario.calls.indexOf(expected)).toBeGreaterThan(tagged);
	for (const [status, conclusion] of [['queued', ''], ['completed', 'success'], ['completed', 'failure']] as const) {
		runs[0] = { headSha: baseline, displayTitle: `RubyGems ${tag} (publish)`, status, conclusion };
		finish();
	}
	expect(dispatches()).toEqual([expected]);
});

test('finish advances promotion cache only after exact release tagging succeeds', () => {
	const { runner, calls } = finishRunner(nativePromotion);
	const observed: unknown[] = [];
	const failTagging: CommandRunner = (command, args) => {
		if (command === 'bun' && args[0] === 'tools/scripts/release/engine/tag.script.ts') {
			return { status: 1, stdout: '', stderr: 'Certification does not match the candidate' };
		}
		return runner(command, args);
	};
	const args = ['finish', nativePromotion.projectVersion, '--npm-only'];
	const observe = (event: unknown) => observed.push(event);
	expect(() => runRelease(args, failTagging, fetch, observe)).toThrow('Certification does not match the candidate');
	expect(observed).toEqual([]);

	runRelease(args, runner, fetch, event => {
		expect(calls).toContain(`bun tools/scripts/release/engine/tag.script.ts --revision=${nativePromotion.main} --candidate=${nativePromotion.candidate} --pr=42 --version=${nativePromotion.projectVersion} --npm-only`);
		observe(event);
	});
	expect(observed).toEqual([{
		action: 'finish', candidate: nativePromotion.candidate, revision: nativePromotion.main,
		version: nativePromotion.projectVersion,
	}]);
});

const trackingRefRace = `error: cannot lock ref 'refs/remotes/origin/main': is at ${'b'.repeat(40)} but expected ${'a'.repeat(40)}\nFrom example\n`;

test('finish retries a concurrent tracking-ref advance before executing the release once', () => {
	const candidate = 'a'.repeat(40);
	const main = 'b'.repeat(40);
	const version = '0.24.0';
	const { calls, runner } = finishRunner({
		projectVersion: version, candidate, main, tsVersion: '0.11.7', workflowExists: false,
	});
	let fetches = 0;
	const raced: CommandRunner = (command, args) => {
		if (command === 'git' && args[0] === 'fetch' && ++fetches === 1) return { status: 1, stdout: '', stderr: trackingRefRace };
		return runner(command, args);
	};
	runRelease(['finish', version], raced);
	expect(fetches).toBe(2);
	expect(calls.filter((call) => call.startsWith('bun tools/scripts/release/engine/tag.script.ts'))).toEqual([
		`bun tools/scripts/release/engine/tag.script.ts --revision=${main} --candidate=${candidate} --pr=42 --version=${version}`,
	]);
});

test.each([
	['a second tracking-ref race', trackingRefRace, 2],
	['an unrelated fetch error', 'fatal: Authentication failed', 1],
] as const)('finish refuses %s before touching tags', (_case, stderr, expectedFetches) => {
	const calls: string[] = [];
	const failing: CommandRunner = (command, args) => {
		calls.push(`${command} ${args.join(' ')}`);
		return { status: 1, stdout: '', stderr };
	};
	expect(() => runRelease(['finish', '0.24.0'], failing)).toThrow(stderr.trim());
	expect(calls).toEqual(Array.from({ length: expectedFetches }, () => 'git fetch origin --tags'));
});

test('open rechecks the clean candidate against origin after retrying a concurrent fetch', () => {
	let fetches = 0;
	const runner: CommandRunner = (command, args) => {
		if (command === 'git' && args[0] === 'fetch') {
			return ++fetches === 1 ? { status: 1, stdout: '', stderr: trackingRefRace } : { status: 0, stdout: '', stderr: '' };
		}
		if (command === 'git' && args[0] === 'branch') return { status: 0, stdout: 'develop', stderr: '' };
		if (command === 'git' && args[0] === 'status') return { status: 0, stdout: '', stderr: '' };
		if (command === 'git' && args[0] === 'rev-parse') return { status: 0, stdout: (args[1] === 'HEAD' ? 'a' : 'b').repeat(40), stderr: '' };
		throw new Error(`unexpected command ${command} ${args.join(' ')}`);
	};
	expect(() => runRelease(['open', '0.24.0'], runner)).toThrow('Local develop must equal exact origin/develop');
	expect(fetches).toBe(2);
});

test('finish accepts the canonical prerelease only for its exact merged promotion and skips its historical workflow absence', () => {
	const candidate = 'a'.repeat(40);
	const main = 'b'.repeat(40);
	const version = '0.19.0-alpha.1';
	const { calls, runner } = finishRunner({
		projectVersion: version, candidate, main, tsVersion: '0.11.2', previousTsVersion: '0.11.2', workflowExists: false,
	});
	runRelease(['finish', version], runner);
	expect(calls).toContain(`bun tools/scripts/release/engine/tag.script.ts --revision=${main} --candidate=${candidate} --pr=42 --version=${version}`);
	expect(calls.some((call) => call.startsWith('git ls-tree --name-only'))).toBe(true);
	expect(calls.some((call) => call.startsWith('gh workflow run publish-npm.yml'))).toBe(false);
});

test('finish dispatches the exact new TypeScript release only from the tagged main promotion', () => {
	const scenario = finishRunner({
		projectVersion: '0.20.2-alpha.1', candidate: 'a'.repeat(40), main: 'b'.repeat(40),
		tsVersion: '0.11.3-alpha.1', previousTsVersion: '0.11.2', workflowExists: true,
	});
	runRelease(['finish', '0.20.2-alpha.1'], scenario.runner);
	const tagStep = scenario.calls.findIndex((call) => call.startsWith('bun tools/scripts/release/engine/tag.script.ts'));
	const workflowStep = scenario.calls.findIndex((call) => call === 'gh workflow run publish-npm.yml --ref main -f project_tag=v0.20.2-alpha.1 -f ts_tag=ts/v0.11.3-alpha.1 -f promotion=42');
	expect(tagStep).toBeGreaterThanOrEqual(0);
	expect(workflowStep).toBeGreaterThan(tagStep);
	expect(scenario.calls).toContain(`git ls-remote --tags origin refs/tags/ts/v0.11.3-alpha.1 refs/tags/ts/v0.11.3-alpha.1^{}`);
});

test('npm-only finish carries its scope through tagging and skips every other publisher', () => {
	const scenario = finishRunner({
		projectVersion: '0.20.2-alpha.1', candidate: 'a'.repeat(40), main: 'b'.repeat(40),
		tsVersion: '0.11.3-alpha.1', previousTsVersion: '0.11.2', workflowExists: true,
	});
	const run: CommandRunner = (command, args) => {
		if (command === 'git' && args[0] === 'ls-tree' && /publish-(pypi|crates|nuget|maven|rubygems)/u.test(args.at(-1) ?? '')) {
			throw new Error('npm-only finish touched an unrelated registry');
		}
		return scenario.runner(command, args);
	};
	expect(() => runRelease(['finish', '0.20.2-alpha.1', '--npm-only', '--npm-only'], run)).toThrow('usage:');
	expect(scenario.calls).toEqual([]);
	runRelease(['finish', '0.20.2-alpha.1', '--npm-only'], run);
	expect(scenario.calls).toContain(`bun tools/scripts/release/engine/tag.script.ts --revision=${'b'.repeat(40)} --candidate=${'a'.repeat(40)} --pr=42 --version=0.20.2-alpha.1 --npm-only`);
	expect(scenario.calls.filter((call) => call.startsWith('gh workflow run '))).toEqual([
		'gh workflow run publish-npm.yml --ref main -f project_tag=v0.20.2-alpha.1 -f ts_tag=ts/v0.11.3-alpha.1 -f promotion=42',
	]);
});

test('finish skips npm dispatch when the TypeScript version did not change', () => {
	const { calls, runner } = finishRunner({
		projectVersion: '0.20.2', candidate: 'a'.repeat(40), main: 'b'.repeat(40),
		tsVersion: '0.11.2', previousTsVersion: '0.11.2', workflowExists: false,
	});
	runRelease(['finish', '0.20.2'], runner);
	expect(calls.some((call) => call.startsWith('gh workflow run publish-npm.yml'))).toBe(false);
	expect(calls.some((call) => call.startsWith('git ls-remote --tags'))).toBe(false);
});

function previewDispatchRunner(options: { readonly changed?: boolean; readonly prior?: string; readonly retained?: boolean; readonly historical?: boolean } = {}) {
	const calls: string[] = [];
	const main = 'b'.repeat(40);
	const prior = options.prior ?? 'c'.repeat(40);
	const success = (stdout = ''): CommandResult => ({ status: 0, stdout, stderr: '' });
	const runner: CommandRunner = (command, args) => {
		calls.push(`${command} ${args.join(' ')}`);
		if (command === 'git' && args[0] === 'show' && args[1]?.endsWith('preview-sdk-proof.yml')) {
			return success(options.historical ? 'on: {workflow_dispatch: {}}'
				: 'on: {workflow_dispatch: {inputs: {build_worker_proof: {type: boolean}}}}');
		}
		if (command === 'git' && args[0] === 'show') return success(JSON.stringify({ lastRelease: { revision: prior } }));
		if (command === 'bun' && args[1]?.startsWith('--fingerprint-commit=')) {
			return success(`sha256:${(options.changed && args[1].endsWith(main) ? 'b' : 'a').repeat(64)}`);
		}
		if (command === 'git' && args[0] === 'ls-remote' && args[1] === '--heads') return success(`${main}\trefs/heads/main\n`);
		if (command === 'git' && args[0] === 'ls-remote' && args[1] === '--tags') {
			return success(`a\trefs/tags/v0.20.2\n${main}\trefs/tags/v0.20.2^{}\n`);
		}
		if (command === 'gh' && args[0] === 'run' && args[1] === 'list') {
			return success(JSON.stringify(options.retained ? [{ databaseId: 59, attempt: 1, headSha: prior }] : []));
		}
		if (command === 'git' && args[0] === 'merge-base') return success();
		if (command === 'gh' && args[0] === 'run' && args[1] === 'download') {
			if (args.includes('yampdf-certification-v3-1') || args.includes('yampdf-certification-v2-1')) return { status: 1, stdout: '', stderr: 'no artifacts found for workflow run' };
			const directory = args[args.indexOf('--dir') + 1]!;
			writeFileSync(join(directory, 'proof-receipt.json'), '{}');
			writeFileSync(join(directory, 'project-rehearsal.json'), '{}');
			return success();
		}
		if (command === 'bun' && args[1]?.startsWith('--check-evidence=') && options.retained) return success('59');
		if (command === 'gh' && args[0] === 'workflow') return success('queued');
		return { status: 1, stdout: '', stderr: `unexpected ${command} ${args.join(' ')}` };
	};
	return { main, calls, runner };
}

test.each([
	['the proof inputs changed', { changed: true }],
	['an established baseline cannot be resolved', { prior: 'not-a-sha' }],
	['the input fingerprint is unchanged but no verified evidence exists', {}],
] as const)('Preview-only release dispatches evidence when %s', (_why, options) => {
	const { main, calls, runner } = previewDispatchRunner(options);
	expect(dispatchPreviewProof(runner, main, '0.20.2', 42)).toBe(true);
	expect(calls.at(-1)).toBe('gh workflow run preview-sdk-proof.yml --ref main -f project_tag=v0.20.2 -f promotion=42 -f build_worker_proof=true');
});

test('Preview-only docs release retains exact evidence for the same proof fingerprint', () => {
	const { main, calls, runner } = previewDispatchRunner({ retained: true });
	expect(dispatchPreviewProof(runner, main, '0.20.2', 42)).toBe(false);
	expect(calls.some((call) => call.startsWith('gh run download 59'))).toBe(true);
	expect(calls.some((call) => call.startsWith('gh workflow run'))).toBe(false);
});

test('historical Preview proof without the project rehearsal input is not dispatched', () => {
	const { main, calls, runner } = previewDispatchRunner({ historical: true });
	expect(dispatchPreviewProof(runner, main, '0.20.2', 42)).toBe(false);
	expect(calls).toHaveLength(1);
});

test('finish refuses npm dispatch when the new TypeScript tag does not point at exact main', () => {
	const { calls, runner } = finishRunner({
		projectVersion: '0.20.2', candidate: 'a'.repeat(40), main: 'b'.repeat(40),
		tsVersion: '0.11.3', previousTsVersion: '0.11.2', workflowExists: true, tsTagTarget: 'd'.repeat(40),
	});
	expect(() => runRelease(['finish', '0.20.2'], runner)).toThrow('annotated tag whose peeled target');
	expect(calls.some((call) => call.startsWith('gh workflow run publish-npm.yml'))).toBe(false);
});

test('a dispatch failure surfaces and a retry reruns the idempotent tag step before dispatch', () => {
	const scenario = finishRunner({
		projectVersion: '0.20.2', candidate: 'a'.repeat(40), main: 'b'.repeat(40),
		tsVersion: '0.11.3', previousTsVersion: '0.11.2', workflowExists: true, dispatchStatuses: [1, 0],
	});
	expect(() => runRelease(['finish', '0.20.2'], scenario.runner)).toThrow('dispatch unavailable');
	runRelease(['finish', '0.20.2'], scenario.runner);
	expect(scenario.calls.filter((call) => call.startsWith('bun tools/scripts/release/engine/tag.script.ts'))).toHaveLength(2);
	expect(scenario.calls.filter((call) => call.startsWith('gh workflow run publish-npm.yml'))).toHaveLength(2);
});

const npmObservationScenario = {
	projectVersion: '0.20.2', candidate: 'a'.repeat(40), main: 'b'.repeat(40),
	tsVersion: '0.11.3', previousTsVersion: '0.11.2', workflowExists: true,
};
const absentNpmVersion = async () => new Response(null, { status: 404 });

test('a repeated release finish observes the exact queued dispatch instead of starting another', () => {
	const scenario = finishRunner({ ...npmObservationScenario, npmRuns: [{ databaseId: 99, status: 'queued', conclusion: null, jobs: 0 }] });
	runRelease(['finish', '0.20.2'], scenario.runner);
	expect(scenario.calls.some(call => call.startsWith('gh run list --workflow publish-npm.yml'))).toBe(true);
	expect(scenario.calls.some(call => call.startsWith('gh workflow run publish-npm.yml'))).toBe(false);
});

test('queued workflow with zero jobs and contradictory snapshots are observable without inventing success', async () => {
	const scenario = finishRunner({ ...npmObservationScenario, npmRuns: [
		{ databaseId: 99, status: 'queued', conclusion: null, jobs: 0 },
		{ databaseId: 100, status: 'queued', snapshotStatus: 'completed', conclusion: 'failure', jobs: 0 },
	] });
	const result = await inspectNpmPublication(scenario.runner, '0.20.2', absentNpmVersion);
	expect(result).toMatchObject({ mainSha: npmObservationScenario.main, registry: { status: 'absent' }, verified: false,
		runs: [{ databaseId: 99, status: 'queued', jobs: 0, consistent: true }, { databaseId: 100, consistent: false }] });
	await expect(runRelease(['npm-retry', '0.20.2'], scenario.runner, absentNpmVersion)).rejects.toThrow('consistent terminal failures');
	expect(scenario.calls.some(call => call.startsWith('gh workflow run publish-npm.yml'))).toBe(false);
});

test('an absent version with a consistent terminal failure can be retried on exact main', async () => {
	const scenario = finishRunner({ ...npmObservationScenario, npmRuns: [{ databaseId: 99, status: 'completed', conclusion: 'failure', jobs: 3 }] });
	await runRelease(['npm-retry', '0.20.2'], scenario.runner, absentNpmVersion);
	expect(scenario.calls.filter(call => call.startsWith('gh workflow run publish-npm.yml'))).toHaveLength(1);
});

test('an absent public version without an observed exact prior dispatch cannot authorize a retry', async () => {
	const scenario = finishRunner(npmObservationScenario);
	await expect(runRelease(['npm-retry', '0.20.2'], scenario.runner, absentNpmVersion)).rejects.toThrow('consistent terminal failures');
	expect(scenario.calls.some(call => call.startsWith('gh workflow run publish-npm.yml'))).toBe(false);
});

test('registry unavailability preserves the observable workflow state and cannot authorize a retry', async () => {
	const scenario = finishRunner({ ...npmObservationScenario, npmRuns: [{ databaseId: 99, status: 'completed', conclusion: 'failure', jobs: 3 }] });
	const unavailable = async () => new Response(null, { status: 503 });
	expect(await inspectNpmPublication(scenario.runner, '0.20.2', unavailable)).toMatchObject({ registry: { status: 'unavailable' }, verified: false,
		runs: [{ databaseId: 99, status: 'completed', conclusion: 'failure' }] });
	await expect(runRelease(['npm-retry', '0.20.2'], scenario.runner, unavailable)).rejects.toThrow('currently absent public version');
	expect(scenario.calls.some(call => call.startsWith('gh workflow run publish-npm.yml'))).toBe(false);
});

test('retry refuses a dispatch history that changes after the terminal observation', async () => {
	const scenario = finishRunner({ ...npmObservationScenario, npmRuns: [{ databaseId: 99, status: 'completed', conclusion: 'failure', jobs: 3 }] });
	let lists = 0;
	const changing: CommandRunner = (command, args) => {
		if (command === 'gh' && args[0] === 'run' && args[1] === 'list' && ++lists === 2) return { status: 0, stdout: '[]', stderr: '' };
		return scenario.runner(command, args);
	};
	await expect(runRelease(['npm-retry', '0.20.2'], changing, absentNpmVersion)).rejects.toThrow('dispatch history changed');
	expect(scenario.calls.some(call => call.startsWith('gh workflow run publish-npm.yml'))).toBe(false);
});

test('a present public version requires matching recorded integrity and commit before it is verified', async () => {
	const read = async () => new Response(JSON.stringify({ name: 'yampdf', version: '0.11.3', gitHead: npmObservationScenario.main, dist: { integrity: 'sha512-fixture' } }));
	const observed = finishRunner({ ...npmObservationScenario, npmRuns: [{ databaseId: 99, status: 'completed', conclusion: 'success', jobs: 4 }] });
	expect((await inspectNpmPublication(observed.runner, '0.20.2', read)).verified).toBe(false);
	const recorded = finishRunner({ ...npmObservationScenario, npmReceipt: { commit: npmObservationScenario.main, integrity: 'sha512-fixture' } });
	expect((await inspectNpmPublication(recorded.runner, '0.20.2', read)).verified).toBe(true);
	await expect(runRelease(['npm-retry', '0.20.2'], observed.runner, read)).rejects.toThrow('currently absent public version');
	expect(observed.calls.some(call => call.startsWith('gh workflow run publish-npm.yml'))).toBe(false);
});

test('tag writer refuses a supplied alpha version against the exact pre-alpha revision policy', async () => {
	const revision = 'a'.repeat(40);
	const candidate = 'b'.repeat(40);
	const calls: string[] = [];
	const fake: CommandRunner = (command, args) => {
		calls.push(`${command} ${args.join(' ')}`);
		if (command === 'git' && args[0] === 'fetch') return { status: 0, stdout: '', stderr: '' };
		if (command === 'git' && args[0] === 'show' && args[1] === `${revision}:releases/policy.json`) {
			return { status: 0, stdout: JSON.stringify({ versioning: { lifecycleStage: 'pre-alpha' } }), stderr: '' };
		}
		throw new Error('Tag writer passed the lifecycle boundary');
	};
	await expect(runTag([`--revision=${revision}`, `--candidate=${candidate}`, '--pr=42', '--version=0.33.0-alpha.1'], fake))
		.rejects.toThrow('configured pre-alpha lifecycle stage');
	expect(calls).toEqual(['git fetch origin --tags', `git show ${revision}:releases/policy.json`]);
});

test.each([['alpha', '0.33.0'], ['beta', '0.34.0'], ['production', '1.0.0']] as const)(
	'tag writer refuses %s without evidence before hosted promotion or tag mutations', async (stage, version) => {
	const revision = 'a'.repeat(40);
	const candidate = 'b'.repeat(40);
	const calls: string[] = [];
	const fake: CommandRunner = (command, args) => {
		calls.push(`${command} ${args.join(' ')}`);
		if (command === 'git' && args[0] === 'fetch') return { status: 0, stdout: '', stderr: '' };
		if (command === 'git' && args[1] === `${revision}:releases/policy.json`) {
			return { status: 0, stdout: JSON.stringify({ versioning: { lifecycleStage: stage } }), stderr: '' };
		}
		if (command === 'bun' && args[0] === 'tools/scripts/release/engine/alpha-distribution-check.script.ts') {
			return { status: 1, stdout: '', stderr: 'Missing public distribution evidence' };
		}
		throw new Error('Tag writer passed the evidence boundary');
	};
	await expect(runTag([`--revision=${revision}`, `--candidate=${candidate}`, '--pr=42', `--version=${version}`], fake))
		.rejects.toThrow('Missing public distribution evidence');
	expect(calls).toEqual([
		'git fetch origin --tags', `git show ${revision}:releases/policy.json`,
		`bun tools/scripts/release/engine/alpha-distribution-check.script.ts ${revision}`,
	]);
});

test.each([
	[true, '0.33.0', 'pre-alpha', true, true],
	[false, '0.33.0', 'pre-alpha', true, true],
	[true, '0.33.0', 'alpha', true, true],
	[true, '0.33.0', 'alpha', true, false],
	[true, '0.33.0', 'beta', true, true],
	[true, '0.33.0', 'beta', true, false],
	[true, '1.0.0', 'production', true, true],
	[true, '1.0.0', 'production', true, false],
	[true, '0.33.0-alpha.1', 'alpha', false, true],
	[true, '0.33.0-beta.1', 'beta', false, true],
	[true, '0.33.0-alpha.1', 'pre-alpha', false, true],
	[true, '0.33.0-beta.1', 'alpha', false, true],
] as const)('opens only the stage-matched, eligible candidate (%s, %s, %s, %s, %s)', (configured, packageVersion, stage, allowed, evidenceReady) => {
	const candidate = 'a'.repeat(40);
	const calls: string[] = [];
	let listCalls = 0;
	const fake: CommandRunner = (command, args): CommandResult => {
		calls.push(`${command} ${args.join(' ')}`);
		if (command === 'git' && args[0] === 'rev-parse') return { status: 0, stdout: candidate, stderr: '' };
		if (command === 'git' && args[0] === 'branch') return { status: 0, stdout: 'develop', stderr: '' };
		if (command === 'git' && args[0] === 'status') return { status: 0, stdout: '', stderr: '' };
		if (command === 'git' && args[0] === 'show' && args[1] === `${candidate}:releases/policy.json`) {
			return { status: 0, stdout: JSON.stringify({ versioning: { lifecycleStage: stage } }), stderr: '' };
		}
		if (command === 'git' && args[0] === 'show' && args[1] === `${candidate}:package.json`) {
			return { status: 0, stdout: JSON.stringify({ version: packageVersion }), stderr: '' };
		}
		if (command === 'bun' && args[0] === 'tools/scripts/release/engine/alpha-distribution-check.script.ts') {
			expect(args[1]).toBe(candidate);
			return evidenceReady ? { status: 0, stdout: '', stderr: '' }
				: { status: 1, stdout: '', stderr: 'Missing public documentation and consumer proof' };
		}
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
			if (args.some((arg) => arg.startsWith('yampdf-certification-v3-') || arg.startsWith('yampdf-certification-v2-'))) {
				return { status: 1, stdout: '', stderr: 'no artifacts found for workflow run' };
			}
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
	const options = packageVersion.includes('-alpha') ? ['--prerelease=alpha']
		: packageVersion.includes('-beta') ? ['--prerelease=beta'] : [];
	if (!allowed) {
		expect(() => runRelease(['open', ...options], fake)).toThrow(`configured ${stage} lifecycle stage`);
		expect(calls.some((call) => call.startsWith('gh run '))).toBe(false);
		expect(calls.some((call) => call.startsWith('delendai release promote'))).toBe(false);
		return;
	}
	const distributionCheck = `bun tools/scripts/release/engine/alpha-distribution-check.script.ts ${candidate}`;
	if (!evidenceReady) {
		expect(() => runRelease(['open', ...options], fake)).toThrow('Missing public documentation and consumer proof');
		expect(calls).toContain(distributionCheck);
		expect(calls.some((call) => call.startsWith('gh run '))).toBe(false);
		expect(calls.some((call) => call.startsWith('delendai release promote'))).toBe(false);
		return;
	}
	runRelease(['open', ...options], fake);
	expect(calls.includes(distributionCheck)).toBe(stage !== 'pre-alpha');
	expect(calls.some((call) => call === 'delendai release promote main')).toBe(true);
	expect(calls.some((call) => call.startsWith('gh pr create'))).toBe(!configured);
	expect(calls.some((call) => call.includes('yampdf-certification-v1-1'))).toBe(true);
	expect(calls.some((call) => call === 'git push origin develop')).toBe(false);
});


test('Composer alias validates root generation and blocks manifest-bearing normalized historical collisions', () => {
 const root = mkdtempSync(join(tmpdir(), 'yampdf-composer-alias-'));
 const php = registry.components.php!;
 const git = (...args: string[]) => {
  const result = Bun.spawnSync(['git', '-c', 'user.name=Composer fixture', '-c', 'user.email=fixture@example.invalid', ...args], { cwd: root });
  if (result.exitCode !== 0) throw new Error(result.stderr.toString());
  return result.stdout.toString().trim();
 };
 try {
  git('init', '-q');
  writeFileSync(join(root, 'README.md'), 'historical source without Composer');
  git('add', '.'); git('commit', '-qm', 'historical'); git('tag', 'v0.12.1');
  mkdirSync(join(root, php.path), { recursive: true });
  const nested = { name: 'yampdf/yampdf', version: '0.12.1', autoload: { 'psr-4': { 'YamPdf\\': 'src/' }, files: ['src/functions.php'] } };
  const adapter = { ...nested, autoload: { 'psr-4': { 'YamPdf\\': `${php.path}/src/` }, files: [`${php.path}/src/functions.php`] } };
  writeFileSync(join(root, php.manifest!), JSON.stringify(nested));
  writeFileSync(join(root, 'composer.json'), JSON.stringify(adapter));
  git('add', '.'); git('commit', '-qm', 'versioned PHP adapter');
  const release = git('rev-parse', 'HEAD');
  expect(composerTagAt(php, '0.12.1', release, root)).toBe('0.12.1');
  expect(() => composerTagAt(php, '0.12.2', release, root)).toThrow('versions must agree');
  git('tag', 'v0.12.2');
  writeFileSync(join(root, php.manifest!), JSON.stringify({ ...nested, version: '0.12.2' }));
  writeFileSync(join(root, 'composer.json'), JSON.stringify({ ...adapter, version: '0.12.2' }));
  git('add', '.'); git('commit', '-qm', 'next PHP adapter');
  const next = git('rev-parse', 'HEAD');
  // Earlier explicit0.12.1 at tagv0.12.2 was ignored by Composer.
  expect(composerTagAt(php, '0.12.2', next, root)).toBe('0.12.2');
  git('tag', '-f', 'v0.12.1', next);
  writeFileSync(join(root, 'composer.json'), JSON.stringify({ ...adapter, version: '0.12.1' }));
  writeFileSync(join(root, php.manifest!), JSON.stringify(nested));
  git('add', '.'); git('commit', '-qm', 'restore metadata');
  const final = git('rev-parse', 'HEAD');
  // A genuine unversioned package-bearing project tag reserves its number.
  writeFileSync(join(root, 'composer.json'), JSON.stringify({ name: 'yampdf/yampdf', autoload: adapter.autoload }));
  git('add', '.'); git('commit', '-qm', 'legacy indexed adapter'); git('tag', '-f', 'v0.12.1');
  expect(() => composerTagAt(php, '0.12.1', final, root)).toThrow('immutable historical tag');
  git('tag', '-d', 'v0.12.1'); git('tag', 'v0.12.1.0');
  expect(() => composerTagAt(php, '0.12.1', final, root)).toThrow('immutable historical tag');
 } finally { rmSync(root, { recursive: true, force: true }); }
});


test('Python-only release starts one certified worker producer before registry candidate preparation', () => {
	const main = 'a'.repeat(40), stale = 'b'.repeat(40);
	const projectTag = 'v0.47.0', pythonTag = 'python/v0.17.2';
	for (const scenario of ['python-only', 'combined', 'unchanged', 'recorded', 'active', 'finished', 'failed', 'stale-main', 'wrong-tag', 'disabled', 'absent'] as const) {
		const dispatched: string[][] = [];
		const ok = (stdout = ''): CommandResult => ({ status: 0, stdout, stderr: '' });
		const runner: CommandRunner = (command, args) => {
			if (command === 'git' && args[0] === 'ls-tree') return ok(scenario === 'absent' ? '' : args[4]);
			if (command === 'git' && args[0] === 'show' && args[1]?.endsWith('distribution.json')) {
				return ok(JSON.stringify({ publishers: { python: { workflow: 'publish-pypi.yml', environment: 'publish-pypi', registryWriteAuthorized: scenario !== 'disabled' } } }));
			}
			if (command === 'git' && args[0] === 'show') return ok(JSON.stringify({
				versions: { python: '0.17.2', ts: '0.18.2' },
				lastRelease: { versions: { python: scenario === 'unchanged' ? '0.17.2' : '0.17.1', ts: scenario === 'combined' ? '0.18.1' : '0.18.2' } },
				publicationReceipts: scenario === 'recorded' ? { python: { version: '0.17.2', kind: 'verified-pypi-publication' } } : {},
			}));
			if (command === 'git' && args[0] === 'ls-remote' && args[1] === '--heads') return ok(`${scenario === 'stale-main' ? stale : main}\trefs/heads/main`);
			if (command === 'git' && args[0] === 'ls-remote') {
				const ref = args[3]!;
				return ok(`${'c'.repeat(40)}\t${ref}\n${scenario === 'wrong-tag' && ref.endsWith(pythonTag) ? stale : main}\t${ref}^{}`);
			}
			if (command === 'gh' && args[0] === 'run') return ok(JSON.stringify(['active', 'finished', 'failed'].includes(scenario) ? [{
				displayTitle: `Project workers ${projectTag}`, headSha: main, status: scenario === 'active' ? 'in_progress' : 'completed',
				conclusion: scenario === 'finished' ? 'success' : 'failure',
			}] : []));
			if (command === 'gh' && args[0] === 'workflow') { dispatched.push([...args]); return ok(); }
			throw new Error(`Unexpected command: ${command} ${args.join(' ')}`);
		};
		const execute = () => dispatchPythonWorkers(runner, main, projectTag.slice(1), 89);
		if (scenario === 'stale-main' || scenario === 'wrong-tag') expect(execute).toThrow('exact');
		else expect(execute()).toBe(['python-only', 'active', 'finished', 'failed'].includes(scenario));
		expect(dispatched).toEqual(['python-only', 'failed'].includes(scenario) ? [[
			'workflow', 'run', 'publish-project-workers.yml', '--ref', 'main', '-f', `project_tag=${projectTag}`,
			'-f', `python_tag=${pythonTag}`, '-f', 'promotion=89', '-f', `expected_main=${main}`,
		]] : []);
	}
});

test('project-only worker workflow grants writes only for the checked GitHub attachment', () => {
	const workflow = Bun.YAML.parse(readFileSync(join(ROOT, '.github/workflows/publish-project-workers.yml'), 'utf8')) as {
		permissions: Record<string, string>;
		jobs: Record<string, { needs?: string; permissions?: Record<string, string>; uses?: string; steps?: { run?: string }[] }>;
	};
	expect(Object.values(workflow.permissions)).toEqual(['read', 'read', 'read', 'read']);
	expect(workflow.jobs['build-workers']?.needs).toBe('admission');
	expect(workflow.jobs['build-workers']?.uses).toBe('./.github/workflows/worker-artifacts.yml');
	expect(workflow.jobs['attach-workers']?.needs).toBe('build-workers');
	expect(workflow.jobs['attach-workers']?.permissions).toEqual({ contents: 'write', actions: 'read' });
	expect(workflow.jobs['attach-workers']?.steps?.at(-1)?.run).toContain('npm-release.script.ts attach');
	expect(workflow.jobs['packaged-preview-proof']?.needs).toBe('attach-workers');
	expect(Object.values(workflow.jobs).filter(job => job.permissions)).toHaveLength(1);
});

test('Python bootstrap dispatch is independently versioned and refuses duplicate, unauthorized and changed main', () => {
	const main = 'a'.repeat(40), source = 'b'.repeat(40), tag = 'python/v0.15.0';
	for (const mode of ['ready', 'recorded', 'duplicate', 'active', 'failure', 'cancelled', 'disabled', 'carried', 'historical', 'wrong-main'] as const) {
		const calls: string[][] = [];
		const runner: CommandRunner = (command, args) => {
			calls.push([command, ...args]);
			const ok = (value: string): CommandResult => ({ status: 0, stdout: value, stderr: '' });
			if (args[0] === 'ls-tree') return ok('.github/workflows/publish-pypi.yml');
			if (args[0] === 'show' && args[1]?.endsWith('distribution.json')) return ok(JSON.stringify({publishers:{python:{workflow:'publish-pypi.yml',environment:'publish-pypi',registryWriteAuthorized:mode!=='disabled'}}}));
			if (args[0] === 'show') return ok(JSON.stringify({lastRelease:{versions:{python:mode==='carried'?tag.split('/v')[1]:'0.0.1'}},versions:{python:'0.15.0'},publicationReceipts:mode==='recorded'?{python:{version:'0.15.0',kind:'verified-pypi-publication'}}:{}}));
			if (args[0] === 'ls-remote' && args.includes('--heads')) return ok(`${mode==='wrong-main'?source:main}\trefs/heads/main`);
			if (args[0] === 'rev-parse') return ok(mode === 'historical' ? source : main);
			if (args[0] === 'ls-remote') return ok(`${'c'.repeat(40)}\trefs/tags/${tag}\n${mode === 'historical' ? source : main}\trefs/tags/${tag}^{}`);
			if (args[0] === 'merge-base') return ok('');
			if (args[0] === 'pr') return ok(JSON.stringify([{number:75,mergeCommit:{oid:mode==='historical'?source:main}}]));
			if (args[0] === 'run') {
				expect(args.slice(args.indexOf('--commit'), args.indexOf('--commit') + 2)).toEqual(['--commit', main]);
				return ok(JSON.stringify(['duplicate','active','failure','cancelled'].includes(mode)?[{displayTitle:`PyPI ${tag} (publish)`,status:mode==='active'?'in_progress':'completed',conclusion:mode==='duplicate'?'success':mode==='active'?null:mode}]:[]));
			}
			if (args[0] === 'workflow') return ok('');
			throw new Error('Unexpected mocked command');
		};
		const shouldDispatch = ['ready','failure','cancelled'].includes(mode);
		if (mode === 'wrong-main') expect(() => dispatchPythonRelease(runner,main)).toThrow('exact live main');
		else expect(dispatchPythonRelease(runner,main)).toBe(shouldDispatch);
		const writes=calls.filter(call=>call[1]==='workflow');
		expect(writes.length).toBe(shouldDispatch?1:0);
		if (mode === 'carried' || mode === 'historical') expect(calls.some(call => call[1] === 'run')).toBe(false);
		if (shouldDispatch) {
			expect(writes[0]).toContain('promotion=75');
			expect(writes[0]).toContain(`expected_main=${main}`);
		}
	}
});

test('Crates bootstrap and OIDC dispatch is independently versioned and refuses duplicate, unauthorized and changed main', () => {
	const main = 'a'.repeat(40), source = 'b'.repeat(40), tag = 'core/v0.15.0';
	for (const mode of ['ready', 'oidc', 'recorded', 'duplicate', 'active', 'failure', 'cancelled', 'disabled', 'carried', 'historical', 'wrong-main'] as const) {
		const calls: string[][] = [];
		const runner: CommandRunner = (command, args) => {
			calls.push([command, ...args]);
			const ok = (value: string): CommandResult => ({ status: 0, stdout: value, stderr: '' });
			if (args[0] === 'ls-tree') return ok('.github/workflows/publish-crates.yml');
			if (args[0] === 'show' && args[1]?.endsWith('distribution.json')) return ok(JSON.stringify({publishers:{core:{workflow:'publish-crates.yml',environment:'publish-crates',registryWriteAuthorized:mode!=='disabled'}}}));
			if (args[0] === 'show') return ok(JSON.stringify({lastRelease:{versions:{core:mode==='carried'?tag.split('/v')[1]:'0.0.1'}},versions:{core:'0.15.0'},publicationReceipts:['recorded','oidc'].includes(mode)?{core:{version:mode==='oidc'?'0.14.0':'0.15.0',kind:'verified-crates-publication'}}:{}}));
			if (args[0] === 'ls-remote' && args.includes('--heads')) return ok(`${mode==='wrong-main'?source:main}\trefs/heads/main`);
			if (args[0] === 'rev-parse') return ok(mode === 'historical' ? source : main);
			if (args[0] === 'ls-remote') return ok(`${'c'.repeat(40)}\trefs/tags/${tag}\n${mode === 'historical' ? source : main}\trefs/tags/${tag}^{}`);
			if (args[0] === 'merge-base') return ok('');
			if (args[0] === 'pr') return ok(JSON.stringify([{number:75,mergeCommit:{oid:mode==='historical'?source:main}}]));
			if (args[0] === 'run') {
				expect(args.slice(args.indexOf('--commit'), args.indexOf('--commit') + 2)).toEqual(['--commit', main]);
				return ok(JSON.stringify(['duplicate','active','failure','cancelled'].includes(mode)?[{displayTitle:`crates.io ${tag} (bootstrap)`,status:mode==='active'?'in_progress':'completed',conclusion:mode==='duplicate'?'success':mode==='active'?null:mode}]:[]));
			}
			if (args[0] === 'workflow') return ok('');
			throw new Error('Unexpected mocked command');
		};
		const shouldDispatch = ['ready','oidc','failure','cancelled'].includes(mode);
		if (mode === 'wrong-main') expect(() => dispatchCratesRelease(runner,main)).toThrow('exact live main');
		else expect(dispatchCratesRelease(runner,main)).toBe(shouldDispatch);
		const writes=calls.filter(call=>call[1]==='workflow');
		expect(writes.length).toBe(shouldDispatch?1:0);
		if (mode === 'carried' || mode === 'historical') expect(calls.some(call => call[1] === 'run')).toBe(false);
		if (shouldDispatch) {
			expect(writes[0]).toContain('promotion=75');
			expect(writes[0]).toContain(`expected_main=${main}`);
			expect(writes[0]).toContain(mode === 'oidc' ? 'mode=oidc' : 'mode=bootstrap');
		}
	}
});


test('NuGet dispatch carries independently versioned managed .NET source and refuses legacy or duplicate publication', () => {
	const main = 'a'.repeat(40), source = 'b'.repeat(40), tag = 'dotnet/v0.2.9';
	for (const mode of ['ready', 'recorded', 'duplicate', 'active', 'failure', 'cancelled', 'journal', 'submission', 'missing-steps', 'unknown', 'disabled', 'legacy', 'carried', 'historical', 'wrong-main'] as const) {
		const calls: string[][] = [];
		const runner: CommandRunner = (command, args) => {
			calls.push([command, ...args]);
			const ok = (value: string): CommandResult => ({ status: 0, stdout: value, stderr: '' });
			if (args[0] === 'ls-tree') return ok(args.includes('product/yampdf/bindings/dotnet/src/worker-assets.json') && mode === 'legacy' ? '' : args.at(-1)!);
			if (args[0] === 'show' && args[1]?.endsWith('distribution.json')) return ok(JSON.stringify({publishers:{dotnet:{workflow:'publish-nuget.yml',environment:'publish-nuget',registryWriteAuthorized:mode!=='disabled'}}}));
			if (args[0] === 'show') return ok(JSON.stringify({lastRelease:{versions:{dotnet:mode==='carried'?tag.split('/v')[1]:'0.0.1'}},versions:{dotnet:'0.2.9'},publicationReceipts:mode==='recorded'?{dotnet:{version:'0.2.9',kind:'verified-nuget-publication'}}:{}}));
			if (args[0] === 'ls-remote' && args.includes('--heads')) return ok(`${mode==='wrong-main'?source:main}\trefs/heads/main`);
			if (args[0] === 'rev-parse') return ok(mode === 'historical' ? source : main);
			if (args[0] === 'ls-remote') return ok(`${'c'.repeat(40)}\trefs/tags/${tag}\n${mode === 'historical' ? source : main}\trefs/tags/${tag}^{}`);
			if (args[0] === 'merge-base') return ok('');
			if (args[0] === 'pr') return ok(JSON.stringify([{number:79,mergeCommit:{oid:mode==='historical'?source:main}}]));
			if (args[0] === 'run') {
				expect(args[args.indexOf('--commit') + 1]).toBe(main);
				if (!['duplicate', 'active', 'failure', 'cancelled', 'journal', 'submission', 'missing-steps', 'unknown'].includes(mode)) return ok('[]');
				return ok(JSON.stringify([{ databaseId: 42, displayTitle: `NuGet ${tag} (publish)`, status: mode === 'active' ? 'in_progress' : 'completed',
					conclusion: mode === 'duplicate' ? 'success' : mode === 'active' ? null : mode === 'cancelled' ? 'cancelled' : 'failure' }]));
			}
			if (args[0] === 'api' && args.at(-1)?.includes('/artifacts?')) {
				if (mode === 'unknown') return { status: 1, stdout: '', stderr: 'unavailable' };
				const artifacts = mode === 'journal' ? [{ name: 'nuget-submission-42-1', workflow_run: { id: 42 } }] : [];
				return ok(JSON.stringify({ total_count: artifacts.length, artifacts }));
			}
			if (args[0] === 'api' && args.at(-1)?.includes('/jobs?')) {
				const jobs = mode === 'submission' ? [{ name: 'publish', steps: [{ name: 'Publish exact admitted package or verify matching existing signed bytes',
					started_at: '2026-12-21T00:00:00Z', conclusion: 'failure' }] }] : mode === 'missing-steps' ? [{ name: 'publish' }] : [];
				return ok(JSON.stringify({ total_count: jobs.length, jobs }));
			}
			if (args[0] === 'workflow') return ok('');
			throw new Error('Unexpected mocked command');
		};
		const shouldDispatch = ['ready','failure','cancelled'].includes(mode);
		if (mode === 'wrong-main') expect(() => dispatchNugetRelease(runner,main)).toThrow('exact live main');
		else expect(dispatchNugetRelease(runner,main)).toBe(shouldDispatch);
		const writes=calls.filter(call=>call[1]==='workflow');
		expect(writes.length).toBe(shouldDispatch?1:0);
		if (mode === 'carried' || mode === 'historical') expect(calls.some(call => call[1] === 'run')).toBe(false);
		if (shouldDispatch) {
			expect(writes[0]).toContain('promotion=79');
			expect(writes[0]).toContain(`expected_main=${main}`);
		}
	}
});

test('a pinned pre-alpha successor requires a one-use Composer repair intent and a qualified numeric alias', () => {
	const anchor = { tag: 'v0.58.0', commit: 'a'.repeat(40) };
	const next = { tag: 'v0.59.0', revision: 'b'.repeat(40) };
	const ledger = {
		alphaQualificationTarget: anchor,
		lastRelease: { tag: anchor.tag, revision: anchor.commit, versions: { php: '0.17.0' } },
		components: { php: { releasedVersion: '0.17.0', releasedCommit: anchor.commit, composerAlias: { status: 'deferred' } } },
	};
	const intent = prepareAlphaQualificationRepairIntent(ledger, '0.17.1');
	const prepared = { ...ledger, alphaQualificationRepair: intent };
	expect(prepareAlphaQualificationRepairIntent(ledger, '0.17.1')).toEqual({ ...anchor, composerVersion: '0.17.1' });
	expect(() => prepareAlphaQualificationRepairIntent(ledger, '0.17.0')).toThrow('newer PHP release');
	expect(assertPreAlphaQualificationReplacement(prepared, next, '0.17.1', '0.17.1', false)).toBe(true);
	expect(assertPreAlphaQualificationReplacement(ledger, { tag: anchor.tag, revision: anchor.commit }, '0.17.0', null, true)).toBe(false);
	expect(assertPreAlphaQualificationReplacement({}, next, undefined, null, false)).toBe(false);
	const mismatchedPhp = { ...ledger.components.php, releasedCommit: 'c'.repeat(40) };
	const invalid = [
		[{ ...prepared, components: { php: mismatchedPhp } }, next, '0.17.1', '0.17.1', false],
		[ledger, next, '0.17.1', '0.17.1', false],
		[prepared, next, '0.17.1', '0.17.1', true],
		[prepared, next, '0.17.1', null, false],
		[prepared, next, '0.17.2', '0.17.2', false],
		[prepared, { ...next, tag: 'v0.57.0' }, '0.17.1', '0.17.1', false],
		[{ ...prepared, lastRelease: { ...ledger.lastRelease, revision: 'c'.repeat(40) } }, next, '0.17.1', '0.17.1', false],
	] as const;
	for (const [state, release, version, alias, npmOnly] of invalid) {
		expect(() => assertPreAlphaQualificationReplacement(state, release, version, alias, npmOnly)).toThrow('requires an exact Composer repair intent');
	}
});

for (const [workflow, selector, consumer] of [
	['Public npm native consumer', 'admit-public-receipt', '${{ matrix.target }} ordinary npm consumer'],
	['GitHub Packages', 'select', 'mirror'],
	['package downloads', 'versions', 'collect'],
] as const) test(`only inactive ${workflow} jobs with their own successful admission may skip`, () => {
	const required = ['ci', 'gate'].map((name) => ({ name, state: 'SUCCESS' }));
	const url = 'https://github.com/CartagoGit/yampdf/actions/runs/43/job/';
	const admission = { workflow, name: selector, link: url + '1', state: 'SUCCESS' };
	const matrix = { workflow, name: consumer, link: url + '2', state: 'SKIPPED' };
	assertGreenChecks([...required, admission, matrix]);
	expect(() => assertGreenChecks([...required, matrix])).toThrow('SKIPPED');
	for (const change of [{ link: matrix.link }, { name: 'other' }, { link: url.replace('/43/', '/44/') + '1' }, { workflow: 'other' }, { state: 'FAILURE' }]) {
		expect(() => assertGreenChecks([...required, { ...admission, ...change }, matrix])).toThrow();
	}
	for (const change of [{ state: 'FAILURE' }, { state: 'CANCELLED' }, { name: 'linux-x64 ordinary npm consumer' }, { workflow: 'other' }]) {
		expect(() => assertGreenChecks([...required, admission, { ...matrix, ...change }])).toThrow();
	}
});
