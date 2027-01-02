#!/usr/bin/env bun
// Release Engine — behavioural tests. The engine decides versions; these
// tests prove the decision is DETERMINISTIC and that no rule is violated.
// A failure here blocks the release (the CI gate runs this suite).
//
// Usage: bun test tools/scripts/release/engine/tests/
import { test, expect } from 'bun:test';
import { applyBump, canonicalManifestVersion, compareVersions, formatManifestVersion, formatPep440Version, formatVersion, maxBump, parsePep440Version, parseVersion, planPrereleaseVersion } from '../version.helper.ts';
import { classify } from '../classify.service.ts';
import { diffApi } from '../analyzer.model.ts';
import { hashJson } from '../hash.helper.ts';
import { normalizeSource, pythonSymbols, rustSymbols, tsSymbols, phpSymbols } from '../surface.analyzer.ts';
import { loadRegistry, loadRegistryAt, parseReleaseTag, topoOrder, dependentsOf } from '../registry.helper.ts';
import { extractSurface } from '../surface.analyzer.ts';
import { buildInputHash, contractHash, dependenciesHash, implementationHash, packageHash, stripVersion } from '../fingerprint.service.ts';
import { git, resolveRevision, readFile, listFiles } from '../git.helper.ts';
import { createFixture } from './fixture.helper.ts';
import { hashFiles } from '../hash.helper.ts';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadPublishedState, planRelease } from '../planner.service.ts';

const noDelta = {
	implementationChanged: false,
	publicApiChanged: false,
	contractChanged: false,
	dependenciesChanged: false,
	packageChanged: false,
};

const emptySurface = { component: 'x', symbols: [] as { name: string; signature: string; deprecated: boolean }[] };

test('semver: parse and format round-trip', () => {
	expect(formatVersion(parseVersion('1.2.3'))).toBe('1.2.3');
	expect(() => parseVersion('1.2')).toThrow();
	expect(() => parseVersion('v1.2.3')).toThrow();
});

test('prerelease identity orders numeric counters and projects the same versions to Python', () => {
	const identities = ['1.2.3-alpha.2', '1.2.3-alpha.10', '1.2.3-beta.1', '1.2.3', '1.2.4-alpha.1'];
	expect([...identities].reverse().sort(compareVersions)).toEqual(identities);
	expect(compareVersions(identities[0]!, identities[0]!)).toBe(0);
	for (const [canonical, python] of [
		['1.2.3-alpha.2', '1.2.3a2'],
		['1.2.3-beta.10', '1.2.3b10'],
		['1.2.3', '1.2.3'],
	] as const) {
		expect(formatVersion(parseVersion(canonical))).toBe(canonical);
		expect(formatPep440Version(parseVersion(canonical))).toBe(python);
		expect(formatManifestVersion(parseVersion(canonical), 'python')).toBe(python);
		expect(formatManifestVersion(parseVersion(canonical), 'rust')).toBe(canonical);
		expect(canonicalManifestVersion(python, 'python')).toBe(canonical);
		expect(formatVersion(parsePep440Version(python))).toBe(canonical);
	}
});

test('ambiguous and unsupported build or prerelease spellings cannot enter release history', () => {
	for (const invalid of [
		'01.2.3', '1.2.3 ', '1.2.3-alpha', '1.2.3-alpha.01', '1.2.3-alpha.1\n',
		'1.2.3-beta.-1', '1.2.3-rc.1', '1.2.3+build', '1.2.3a1', '1.2.3-alpha.9007199254740992',
	]) expect(() => parseVersion(invalid)).toThrow('invalid release version');
	expect(() => parsePep440Version('1.2.3a01')).toThrow('invalid release version');
});

test('a candidate must sort above a stable carried version even when the previous tag shares its numeric base', () => {
	const tagged = parseVersion('0.1.1-alpha.10');
	for (const [carried, bump, expected] of [
		['0.1.1', 'none', '0.1.2-alpha.1'],
		['0.1.1', 'patch', '0.1.2-alpha.1'],
		['0.1.2', 'patch', '0.1.3-alpha.1'],
		['0.1.1-alpha.999', 'patch', '0.1.1-alpha.11'],
	] as const) {
		const planned = formatVersion(planPrereleaseVersion(tagged, parseVersion(carried), bump, 'alpha', true));
		expect(planned, `carrying ${carried} with a ${bump} bump`).toBe(expected);
	}
});

test('semver: bumps', () => {
	expect(formatVersion(applyBump(parseVersion('1.2.3'), 'patch', true))).toBe('1.2.4');
	expect(formatVersion(applyBump(parseVersion('1.2.3'), 'minor', true))).toBe('1.3.0');
	expect(formatVersion(applyBump(parseVersion('1.2.3'), 'breaking', true))).toBe('2.0.0');
});

test('semver: pre-1.0 breaking is published as the next minor (policy)', () => {
	expect(formatVersion(applyBump(parseVersion('0.6.0'), 'breaking', true))).toBe('0.7.0');
	expect(formatVersion(applyBump(parseVersion('0.6.0'), 'breaking', false))).toBe('1.0.0');
});

test('semver: accumulated bumps take the highest impact, never the sum', () => {
	expect(maxBump('patch', 'minor')).toBe('minor');
	expect(maxBump('minor', 'breaking')).toBe('breaking');
	expect(maxBump('none', 'patch')).toBe('patch');
	expect(maxBump('patch', 'patch')).toBe('patch');
});

test('classification: nothing distributed changed → no release', () => {
	expect(classify({ delta: noDelta, api: diffApi(emptySurface, emptySurface) })).toEqual({ bump: 'none', rule: 'docs-only' });
});

test('classification: implementation-only change → patch', () => {
	const r = classify({ delta: { ...noDelta, implementationChanged: true, packageChanged: true }, api: diffApi(emptySurface, emptySurface) });
	expect(r.bump).toBe('patch');
	expect(r.rule).toBe('implementation-changed');
});

test('classification: new public symbol → minor', () => {
	const after = { component: 'x', symbols: [{ name: 'function:render', signature: 'render()', deprecated: false }] };
	const r = classify({ delta: { ...noDelta, publicApiChanged: true, implementationChanged: true }, api: diffApi(emptySurface, after) });
	expect(r.bump).toBe('minor');
	expect(r.rule).toBe('public-api-added');
});

test('classification: removed public symbol → breaking', () => {
	const before = { component: 'x', symbols: [{ name: 'function:render', signature: 'render()', deprecated: false }] };
	const r = classify({ delta: { ...noDelta, publicApiChanged: true, implementationChanged: true }, api: diffApi(before, emptySurface) });
	expect(r.bump).toBe('breaking');
	expect(r.rule).toBe('public-api-removed');
});

test('classification: changed signature → breaking', () => {
	const before = { component: 'x', symbols: [{ name: 'function:render', signature: 'render(a)', deprecated: false }] };
	const after = { component: 'x', symbols: [{ name: 'function:render', signature: 'render(a,b)', deprecated: false }] };
	const r = classify({ delta: { ...noDelta, publicApiChanged: true, implementationChanged: true }, api: diffApi(before, after) });
	expect(r.bump).toBe('breaking');
	expect(r.rule).toBe('public-api-changed');
});

test('classification: deprecation only → minor (still works)', () => {
	const before = { component: 'x', symbols: [{ name: 'function:render', signature: 'render()', deprecated: false }] };
	const after = { component: 'x', symbols: [{ name: 'function:render', signature: 'render()', deprecated: true }] };
	const r = classify({ delta: { ...noDelta, publicApiChanged: true, implementationChanged: true }, api: diffApi(before, after) });
	expect(r.bump).toBe('minor');
	expect(r.rule).toBe('public-api-deprecated');
});

test('classification: contract change → breaking for everyone', () => {
	const r = classify({ delta: { ...noDelta, contractChanged: true, implementationChanged: true }, api: diffApi(emptySurface, emptySurface) });
	expect(r.bump).toBe('breaking');
	expect(r.rule).toBe('contract-changed');
});

test('classification: a component never gets a lower bump than its impact', () => {
	// A breaking public-API change can never be downgraded to a patch by
	// the accumulation rule (the planner takes the MAXIMUM).
	const before = { component: 'x', symbols: [{ name: 'function:render', signature: 'render()', deprecated: false }] };
	const r = classify({ delta: { ...noDelta, publicApiChanged: true, implementationChanged: true }, api: diffApi(before, emptySurface) });
	expect(maxBump(r.bump, 'patch')).toBe(r.bump);
});

test('api diff: unchanged surfaces are unchanged', () => {
	const s = { component: 'x', symbols: [{ name: 'a', signature: 'a()', deprecated: false }] };
	expect(diffApi(s, s).kind).toBe('unchanged');
});

test('surface: python private symbols never enter the surface', () => {
	const names = pythonSymbols('def public_fn(a):\n    pass\n\ndef _private(b):\n    pass\n\nclass Klass:\n    pass\n').map((s) => s.name);
	expect(names).toContain('def:public_fn');
	expect(names).toContain('class:Klass');
	expect(names.some((n) => n.includes('_private'))).toBe(false);
});

test('surface: rust pub items are detected, private ones are not', () => {
	const src = 'pub fn render_json(a: &str) -> Result<Vec<u8>, E> { todo!() }\nfn helper() {}\npub struct Job {}\n';
	const names = rustSymbols(src).map((s) => s.name);
	expect(names).toContain('fn:render_json');
	expect(names).toContain('struct:Job');
	expect(names.some((n) => n.includes('helper'))).toBe(false);
});

test('surface: typescript exports are detected', () => {
	const src = 'export function render(job: RenderFields): Buffer { return Buffer.alloc(0); }\nexport interface InspectResult { pages: number }\nfunction internal() {}\n';
	const names = tsSymbols(src).map((s) => s.name);
	expect(names).toContain('function:render');
	expect(names).toContain('interface:InspectResult');
	expect(names.some((n) => n.includes('internal'))).toBe(false);
});

test('surface: TypeScript named export changes are scoped to the exported name', () => {
	const surface = (source: string) => ({ component: 'ts', symbols: tsSymbols(source) });
	const before = surface("export { inspect, type Result } from './worker';");
	const added = diffApi(before, surface('export { type Result, inspect, merge } from "./worker";'));
	expect(added.changed).toEqual([]);
	expect(added.removed).toEqual([]);
	expect(added.added).toEqual(['value:merge']);
	const modified = diffApi(before, surface("export { alternate as inspect, type Result } from './worker';"));
	expect(modified.changed).toEqual(['value:inspect']);
	const moved = diffApi(before, surface("export { inspect } from './other'; export type { Result } from './worker';"));
	expect(moved.changed).toEqual(['value:inspect']);
});

test('surface: TypeScript overloads use declarations and exclude implementation bodies', () => {
	const src = `export function merge(inputs: string[]): Buffer;
export function merge(inputs: readonly Uint8Array[]): Buffer;
export function merge(inputs: string[] | readonly Uint8Array[]): Buffer { throw new Error('implementation detail'); }
export function mergeBytes(inputs: readonly Uint8Array[]): Buffer { return Buffer.alloc(0); }`;
	const merge = tsSymbols(src).find((symbol) => symbol.name === 'function:merge');
	expect(merge).toBeDefined();
	expect(merge!.signature).toContain('merge(inputs:string[]):Buffer');
	expect(merge!.signature).toContain('merge(inputs:readonly Uint8Array[]):Buffer');
	expect(merge!.signature).not.toContain('implementation detail');
	expect(merge!.signature).not.toContain('mergeBytes');
});

test('surface: adjacent TypeScript exports and function bodies do not change an unchanged signature', () => {
	const before = tsSymbols('export function merge(inputs: string[], opts?: ClientOptions): Buffer { return Buffer.alloc(0); }');
	const after = tsSymbols(`export function merge(inputs: string[], opts?: ClientOptions): Buffer { return Buffer.from('new body'); }
/** added API */
export function mergeBytes(inputs: readonly Uint8Array[]): Buffer { return Buffer.alloc(0); }`);
	const change = diffApi({ component: 'ts', symbols: before }, { component: 'ts', symbols: after });
	expect(change.changed).toEqual([]);
	expect(change.added).toEqual(['function:mergeBytes']);
});

test('surface: php public methods are detected', () => {
	const src = 'class Client { public function render(array $j) { return null; } private function hidden() {} }';
	const names = phpSymbols(src).map((s) => s.name);
	expect(names).toContain('function:render');
	expect(names.some((n) => n.includes('hidden'))).toBe(false);
});

test('hashing: order-independent and content-sensitive', () => {
	const a = hashFiles([{ path: 'b', content: '2' }, { path: 'a', content: '1' }]);
	const b = hashFiles([{ path: 'a', content: '1' }, { path: 'b', content: '2' }]);
	expect(a).toBe(b);
	expect(a).not.toBe(hashFiles([{ path: 'a', content: '1' }]));
	expect(hashJson({ b: 1, a: 2 })).toBe(hashJson({ a: 2, b: 1 }));
});

test('normalization: comments and whitespace never change a signature', () => {
	expect(normalizeSource('pub fn a( x: u8 ) -> u8 { 1 }')).toBe(normalizeSource('pub fn a(x: u8) -> u8 {\n// comment\n1\n}'));
});

test('registry: every component resolves and the graph is acyclic', () => {
	const reg = loadRegistry();
	for (const [id, c] of Object.entries(reg.components)) {
		expect(c.path, id).toBeTruthy();
		expect(c.kind, id).toBeTruthy();
		for (const dep of c.dependsOn) expect(reg.components[dep], `${id} → ${dep}`).toBeDefined();
	}
	const order = topoOrder(reg);
	expect(order.length).toBe(Object.keys(reg.components).length);
	expect(order.indexOf('core')).toBeLessThan(order.indexOf('ts'));
});

test('surface: a DECLARED but missing public-API file is a hard error', () => {
	// Reviewer finding: a registry typo silently produced an empty surface,
	// blinding the breaking/minor detection for that component.
	const reg = loadRegistry();
	for (const [id, c] of Object.entries(reg.components)) {
		for (const file of c.publicApi) {
			expect(existsSync(join(process.cwd(), file)), `${id} → ${file}`).toBe(true);
		}
	}
	// And the analyzer itself must throw instead of returning an empty surface.
	expect(() => extractSurface('HEAD', 'ghost', 'python', ['does/not/exist.py'])).toThrow(/not found/);
});

test('registry: every component declares a non-empty public API (except tools)', () => {
	const reg = loadRegistry();
	for (const [id, c] of Object.entries(reg.components)) {
		if (!c.publishable) continue;
		expect(c.publicApi.length, id).toBeGreaterThan(0);
	}
});

test('surface: the real python surface is NOT empty', () => {
	const reg = loadRegistry();
	const def = reg.components.python!;
	const surface = extractSurface('HEAD', 'python', 'python', def.publicApi);
	expect(surface.symbols.length).toBeGreaterThan(0);
	const names = surface.symbols.map((s) => s.name);
	expect(names.some((n) => n.includes('render'))).toBe(true);
	expect(names.some((n) => n.includes('YamPdfError'))).toBe(true);
});

test('fingerprint: a version bump alone does not change the dependency fingerprint', () => {
	// Reviewer finding: the dependency fingerprint hashed the manifest WITH
	// its version, so a version bump looked like a dependency change.
	const reg = loadRegistry();
	const def = reg.components.ts!;
	const raw = readFileSync(def.manifest!, 'utf8');
	const bumpedRaw = raw.replace(/"version"\s*:\s*"[^"]+"/, '"version": "9.9.9"');
	expect(bumpedRaw).not.toBe(raw); // the replacement really happened
	const before = hashFiles([{ path: def.manifest!, content: stripVersion(raw, def) }]);
	const after = hashFiles([{ path: def.manifest!, content: stripVersion(bumpedRaw, def) }]);
	expect(after).toBe(before);
});

test('registry: dependents are computed transitively', () => {
	const reg = loadRegistry();
	const deps = dependentsOf(reg, 'core');
	expect(deps).toContain('ts');
	expect(deps).toContain('python');
	expect(deps).toContain('php');
	expect(deps).not.toContain('core');
});


test('canonical Composer numeric aliases are release tags without project prefix', () => {
 expect(parseReleaseTag('0.12.1')).toEqual({ prefix: '', version: '0.12.1' });
 expect(parseReleaseTag('php/v0.12.1')).toEqual({ prefix: 'php/v', version: '0.12.1' });
 expect(parseReleaseTag('v0.37.0')).toEqual({ prefix: 'v', version: '0.37.0' });
 expect(parseReleaseTag('0.12')).toBeNull();
});


test('fingerprint: immutable reads preserve current and historical decisions byte for byte', () => {
	const fixture = createFixture();
	try {
		for (const revision of ['HEAD', fixture.projectTag]) {
			const sha = resolveRevision(revision, fixture.root);
			const registry = loadRegistryAt(sha, fixture.root);
			expect(registry).not.toBeNull();
			for (const id of ['core', 'lib']) {
				const def = registry!.components[id]!;
				const fingerprints = (rev: string) => [implementationHash(rev, def, fixture.root, id), dependenciesHash(rev, def, fixture.root), buildInputHash(rev, def, fixture.root), contractHash(rev, def, fixture.root), packageHash(rev, def, fixture.root, id)];
				const uncached = fingerprints(revision);
				expect(fingerprints(sha)).toEqual(uncached);
				expect(fingerprints(sha)).toEqual(uncached);
			}
			expect(readFile(sha, 'missing/fixture', fixture.root)).toBe(readFile(revision, 'missing/fixture', fixture.root));
			expect(readFile(sha, '../outside', fixture.root)).toBe(readFile(revision, '../outside', fixture.root));
		}
		expect(readFile('not-a-revision', 'package.json', fixture.root)).toBeNull();
		expect(() => listFiles('not-a-revision', 'product', fixture.root)).toThrow('git ls-tree');
	} finally { fixture.cleanup(); }
});

test('a staged Ruby SDK derives its first independent Git version and keeps it after tagging', () => {
	const fixture = createFixture();
	const { root, baseline } = fixture;
	try {
		const policy = { preReleaseBumpAsMinor: false, adoptDependencyAs: 'patch', propagateBreakingToDependents: true } as const;
		const plan = () => planRelease(loadRegistry(root), loadPublishedState(root), baseline, 'HEAD', policy, root);
		const before = plan();
		const path = 'bindings/ruby';
		const snapshot = `${path}/api.snapshot.json`;
		const commit = (subject: string) => {
			git(['add', '-A'], root);
			git(['commit', '-qm', subject], root);
		};
		mkdirSync(join(root, path), { recursive: true });
		writeFileSync(join(root, snapshot), JSON.stringify([
			{ name: 'function:YamPdf.render', signature: 'YamPdf.render(req document)', deprecated: false },
		]));
		const registry = loadRegistry(root);
		registry.components.ruby = {
			title: 'Fixture Ruby', path, kind: 'ruby', versionSource: 'ledger',
			workerManifest: `${path}/worker-assets.json`,
			manifest: null, versionField: null, registry: null, tagPrefix: 'ruby/v',
			dependsOn: ['core'], publishable: false, publicApi: [snapshot], validations: [],
		};
		writeFileSync(join(root, 'releases/components.json'), JSON.stringify(registry));
		commit('fixture: stage Ruby for its first release');
		const first = plan();
		expect(first.blockers).toEqual([]);
		expect(first.components.filter(({ component }) => component !== 'ruby')).toEqual(before.components);
		const ruby = first.components.find(({ component }) => component === 'ruby')!;
		expect(ruby).toMatchObject({
			currentVersion: '0.0.0', nextVersion: '0.1.0', rule: 'first-git-release', publish: true, registry: null,
		});
		expect(ruby.apiChange.added).toEqual([`${snapshot}::function:YamPdf.render`]);

		writeFileSync(join(root, 'releases/state.json'), JSON.stringify({ versions: { ruby: ruby.nextVersion }, published: {} }));
		commit('fixture: prepare the independent Ruby version');
		expect(plan().components.find(({ component }) => component === 'ruby')?.nextVersion).toBe(ruby.nextVersion);
		git(['tag', '-a', 'ruby/v0.1.0', '-m', 'Fixture Ruby release'], root);
		expect(plan().components.find(({ component }) => component === 'ruby')).toMatchObject({
			baselineTag: 'ruby/v0.1.0', nextVersion: '0.1.0', publish: false,
		});
	} finally {
		fixture.cleanup();
	}
});
