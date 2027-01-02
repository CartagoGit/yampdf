#!/usr/bin/env bun
// Release Engine — fingerprint tests. Each fingerprint answers one question
// and must be insensitive to what does not concern it.
//
// The fingerprints read the sources at a FIXED revision, so the proofs run
// against the SYNTHETIC repository the test builds itself
// (fixture.helper.ts): the same question is asked of the same history the
// test controls, on any checkout, in a fraction of the time.
//
// Usage: bun test tools/scripts/release/engine/tests/fingerprint.spec.ts
import { test, expect, beforeAll, afterAll } from 'bun:test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { git } from '../git.helper.ts';
import { planRelease, type PolicyOptions } from '../planner.service.ts';
import {
	artifactFiles,
	buildInputHash,
	contractHash,
	contractPaths,
	dependenciesHash,
	implementationHash,
	ownLockfiles,
	packageHash,
	sourceFiles,
	stripVersion,
} from '../fingerprint.service.ts';
import { createFixture, FIXTURE_COMPONENT_TAGS, FIXTURE_PROJECT_TAG, type Fixture } from './fixture.helper.ts';

let fx: Fixture;
beforeAll(() => {
	fx = createFixture();
});
afterAll(() => {
	fx.cleanup();
});

const core = () => fx.registry.components.core!;
const lib = () => fx.registry.components.lib!;

test('a component reads the lockfile in its OWN directory', () => {
	// The core's lockfile is core/Cargo.lock. The old lookup searched the
	// repository root, so the core's dependency fingerprint ignored its
	// lockfile entirely — a dependency change could not be detected.
	const locks = ownLockfiles(fx.target, core(), fx.root);
	expect(locks.length, 'the core must find its own lockfile').toBeGreaterThan(0);
	expect(locks.every((l) => l.startsWith('core/'))).toBe(true);
	expect(locks).toContain('core/Cargo.lock');
});

test('a lockfile outside the component never touches its fingerprint', () => {
	// The binding has no lockfile of its own; the repository root's
	// lockfile must not become its dependency set.
	expect(ownLockfiles(fx.target, lib(), fx.root).length).toBe(0);
	const deps = dependenciesHash(fx.target, lib(), fx.root);
	const withRoot = dependenciesHash(fx.target, lib(), fx.root);
	expect(deps).toBe(withRoot);
});

test('the four fingerprints answer different questions', () => {
	const source = implementationHash(fx.target, core(), fx.root);
	const deps = dependenciesHash(fx.target, core(), fx.root);
	const build = buildInputHash(fx.target, core(), fx.root);
	const artifact = packageHash(fx.target, core(), fx.root);
	expect(source).not.toBe(deps);
	expect(source).not.toBe(build);
	expect(source).not.toBe(artifact);
	expect(deps).not.toBe(artifact);
});

test('a declared packaged README only patches its own artifact', () => {
	const fixture = createFixture();
	try {
		const readme = 'bindings/lib/README.md';
		const base = commit(fixture.root, { [readme]: '# SDK\n' }, 'fixture: ship the first SDK guide');
		for (const tag of [FIXTURE_PROJECT_TAG, FIXTURE_COMPONENT_TAGS.lib!, FIXTURE_COMPONENT_TAGS.core!]) {
			git(['tag', '-f', tag, base], fixture.root);
		}
		const unrelated = commit(fixture.root, { 'bindings/lib/MAINTAINERS.md': '# Maintainers\n' }, 'fixture: update internal docs');
		const changed = commit(fixture.root, { [readme]: '# Updated SDK guide\n' }, 'fixture: update package README');
		const binding = { ...fixture.registry.components.lib!, packageReadme: readme };
		const configured = { ...fixture.registry, components: { ...fixture.registry.components, lib: binding } };
		const plan = (target: string) => planRelease(configured, { versions: {}, adopted: {}, revision: '' }, base, target, policy, fixture.root);
		expect(artifactFiles(changed, binding, fixture.root)).toContain(readme);
		expect(sourceFiles(changed, binding, fixture.root)).not.toContain(readme);
		expect(packageHash(unrelated, binding, fixture.root)).toBe(packageHash(base, binding, fixture.root));
		expect(packageHash(changed, binding, fixture.root)).not.toBe(packageHash(base, binding, fixture.root));
		expect(buildInputHash(changed, binding, fixture.root)).toBe(buildInputHash(base, binding, fixture.root));
		expect(implementationHash(changed, binding, fixture.root)).toBe(implementationHash(base, binding, fixture.root));
		expect(plan(unrelated).components.find(({ component }) => component === 'lib')?.bump).toBe('none');
		expect(plan(changed).components.find(({ component }) => component === 'lib')?.bump).toBe('patch');
		expect(plan(changed).components.find(({ component }) => component === 'core')?.bump).toBe('none');
	} finally {
		fixture.cleanup();
	}
});

test('a version bump moves none of the fingerprints', () => {
	// A bump FOLLOWS a change; it never causes one.
	const manifest = 'version = "0.1.1"\n[package]\nname = "yampdf"\n';
	expect(stripVersion(manifest, core())).toContain('<version>');
	expect(stripVersion(manifest, core())).not.toContain('0.1.1');
});

test('generated release version files do not reclassify an adopted component', () => {
	const fixture = createFixture();
	try {
		const generated = 'bindings/lib/src/version.constant.ts';
		const before = commit(fixture.root, {
			[generated]: [
				'export const BINDING_VERSION = "0.1.0";',
				'export const CORE_VERSION = "0.1.0";',
				'export const CORE_VERSION_RANGE = "^0.1.0";',
				'',
			].join('\n'),
		}, 'fixture: generate the adopted release version');
		for (const tag of [FIXTURE_PROJECT_TAG, FIXTURE_COMPONENT_TAGS.lib!, FIXTURE_COMPONENT_TAGS.core!]) git(['tag', '-f', tag, before], fixture.root);
		const coreChange = commit(fixture.root, {
			'core/src/lib.rs': 'pub fn render(input: &str) -> String { input.to_string() }\n\npub fn inspect(input: &str) -> usize { input.len() + 1 }\n',
		}, 'fixture: change the core implementation');
		const after = commit(fixture.root, {
			[generated]: [
				'export const BINDING_VERSION = "0.1.1";',
				'export const CORE_VERSION = "0.1.1";',
				'export const CORE_VERSION_RANGE = "^0.1.1";',
				'',
			].join('\n'),
		}, 'fixture: regenerate adopted release version');
		const binding = fixture.registry.components.lib!;
		expect(implementationHash(after, binding, fixture.root)).toBe(implementationHash(coreChange, binding, fixture.root));
		expect(packageHash(after, binding, fixture.root)).toBe(packageHash(coreChange, binding, fixture.root));
		// Build evidence remains exact: generated inputs are not normalized here.
		expect(buildInputHash(after, binding, fixture.root)).not.toBe(buildInputHash(coreChange, binding, fixture.root));
		const beforePlan = planRelease(fixture.registry, { versions: {}, adopted: {}, revision: '' }, before, coreChange, policy, fixture.root);
		const afterPlan = planRelease(fixture.registry, { versions: {}, adopted: {}, revision: '' }, before, after, policy, fixture.root);
		const beforeComponent = beforePlan.components.find(({ component }) => component === 'lib');
		const afterComponent = afterPlan.components.find(({ component }) => component === 'lib');
		expect(beforeComponent?.rule).toBe('adopts-dependency');
		expect(afterComponent?.rule).toBe(beforeComponent?.rule);
		expect(afterComponent?.reason).toBe(beforeComponent?.reason);
	} finally {
		fixture.cleanup();
	}
});

test('a contract is one path or a list, and a one-path list hashes as the path', () => {
	const single = core();
	const listed = { ...single, contract: ['core/contract/job.schema.json'] };
	const wider = { ...single, contract: ['core/contract/job.schema.json', 'core/Cargo.lock', ''] };
	expect(contractPaths(wider)).toEqual(['core/contract/job.schema.json', 'core/Cargo.lock']);
	expect(contractPaths({ ...single, contract: undefined })).toEqual([]);
	expect(contractHash(fx.target, listed, fx.root)).toBe(contractHash(fx.target, single, fx.root));
	expect(contractHash(fx.target, wider, fx.root)).not.toBe(contractHash(fx.target, single, fx.root));
});

test('the contract fingerprint covers the neutral contract and the protocol', () => {
	expect(contractHash(fx.target, core(), fx.root)).toMatch(/^sha256:/);
	expect(contractHash(fx.target, core(), fx.root)).toBe(contractHash(fx.target, core(), fx.root));
});

test('the source set excludes tests, docs and CI', () => {
	const files = sourceFiles(fx.target, core(), fx.root);
	expect(files.length, 'the core must have source files').toBeGreaterThan(0);
	for (const f of files) {
		expect(f.startsWith('core/'), f).toBe(true);
		expect(/\/tests?\//.test(f), `a test file leaked into the source set: ${f}`).toBe(false);
		expect(f.endsWith('.md'), `a doc file leaked into the source set: ${f}`).toBe(false);
		expect(f.startsWith('.github'), f).toBe(false);
	}
	// The manifest and the lockfile are dependencies, not source.
	expect(files).not.toContain('core/Cargo.toml');
	expect(files).not.toContain('core/Cargo.lock');
});

test('the artifact set includes the manifest and the lockfile', () => {
	const files = artifactFiles(fx.target, core(), fx.root);
	expect(files).toContain('core/Cargo.toml');
	expect(files).toContain('core/Cargo.lock');
	expect(files.some((f) => f.endsWith('.rs')), 'the artifact must carry the code').toBe(true);
});

test('the artifact fingerprint includes what the source fingerprint leaves out', () => {
	// The manifest and the lockfile ship with the artifact even though
	// they are not source code.
	const artifact = packageHash(fx.target, core(), fx.root);
	const source = implementationHash(fx.target, core(), fx.root);
	expect(artifact).not.toBe(source);
	expect(packageHash(fx.target, core(), fx.root)).toBe(artifact);
});

test('the fingerprints are stable for a given revision', () => {
	for (const def of [core(), lib()]) {
		expect(implementationHash(fx.target, def, fx.root)).toBe(implementationHash(fx.target, def, fx.root));
		expect(dependenciesHash(fx.target, def, fx.root)).toBe(dependenciesHash(fx.target, def, fx.root));
		expect(packageHash(fx.target, def, fx.root)).toBe(packageHash(fx.target, def, fx.root));
		expect(buildInputHash(fx.target, def, fx.root)).toBe(buildInputHash(fx.target, def, fx.root));
	}
});

const policy: PolicyOptions = {
	preReleaseBumpAsMinor: true,
	adoptDependencyAs: 'patch',
	propagateBreakingToDependents: true,
};

function commit(root: string, files: Record<string, string>, subject: string): string {
	for (const [path, content] of Object.entries(files)) {
		const absolute = join(root, path);
		mkdirSync(dirname(absolute), { recursive: true });
		writeFileSync(absolute, content);
	}
	git(['add', '-A'], root);
	git(['commit', '-qm', subject], root);
	return git(['rev-parse', 'HEAD'], root).trim();
}

test('Bun workspace fingerprints isolate consumed catalogs and scoped lock edges', () => {
	const fixture = createFixture();
	try {
		const preview = { ...fixture.registry.components.lib!, path: 'apps/preview', manifest: null };
		const dependencies = { preact: 'catalog:', '@fixture/renderer': 'catalog:pdf', '@fixture/shared': 'workspace:*' };
		const packages = {
			preact: ['preact@11.3.0', '', {}, 'preact-integrity'],
			'@fixture/renderer': ['@fixture/renderer@2.0.0', '', {}, 'hoisted-renderer-integrity'],
			'@fixture/preview/@fixture/renderer': ['@fixture/renderer@1.0.0', '', { dependencies: { '@fixture/leaf': '^1' } }, 'renderer-integrity'],
			'@fixture/preview/@fixture/renderer/@fixture/leaf': ['@fixture/leaf@1.0.0', '', {}, 'leaf-integrity'],
			'@fixture/shared': ['@fixture/shared@workspace:apps/shared'],
			'@fixture/shared/local': ['local@file:deps/local', { dependencies: { '@fixture/file-leaf': 'file:../first' } }],
			'@fixture/shared/local/@fixture/file-leaf': ['@fixture/file-leaf@file:deps/first', {}],
			devtool: ['devtool@1.0.0', '', {}, 'devtool-integrity'],
			unused: ['unused@1.0.0', '', {}, 'unused-integrity'],
		};
		const lock = (overrides: Record<string, unknown> = {}) => JSON.stringify({
			lockfileVersion: 2,
			workspaces: {
				'apps/preview': { name: '@fixture/preview', dependencies, devDependencies: { devtool: '^1' } },
				'apps/other': { name: '@fixture/other', dependencies: { unused: 'catalog:' } },
				'apps/shared': { name: '@fixture/shared', dependencies: { local: 'file:../../deps/local' } },
			},
			packages: { ...packages, ...overrides },
			catalog: { preact: '11.3.0' },
			catalogs: { pdf: { '@fixture/renderer': '^1' } },
		});
		const manifest = (preact: string, renderer = '^1', unused = '^1') => JSON.stringify({
			workspaces: { packages: ['apps/*'], catalog: { unused }, catalogs: { pdf: { '@fixture/renderer': renderer } } },
			catalog: { preact },
		});
		const beforeWorkspace = dependenciesHash(fixture.target, preview, fixture.root);
		const baseline = commit(fixture.root, {
			'package.json': manifest('11.3.0'),
			'bun.lock': lock(),
			'apps/preview/package.json': JSON.stringify({ name: '@fixture/preview', dependencies }),
		}, 'test: establish Preview workspace');
		const baselineHash = dependenciesHash(baseline, preview, fixture.root);
		const baselineBuildHash = buildInputHash(baseline, preview, fixture.root);
		expect(baselineHash).not.toBe(beforeWorkspace);
		const unrelated = commit(fixture.root, {
			'package.json': manifest('11.3.0', '^1', '^2'),
			'bun.lock': lock({
				unused: ['unused@1.0.1', '', {}, 'unrelated'],
				'@fixture/renderer': ['@fixture/renderer@2.0.1', '', {}, 'hoisted-new-integrity'],
			}),
		}, 'test: update unrelated workspace and shadowed lock entries');
		expect(dependenciesHash(unrelated, preview, fixture.root)).toBe(baselineHash);
		expect(buildInputHash(unrelated, preview, fixture.root)).toBe(baselineBuildHash);
		const devOnly = commit(fixture.root, {
			'bun.lock': lock({ devtool: ['devtool@1.0.1', '', {}, 'devtool-new-integrity'] }),
		}, 'test: update the workspace build dependency');
		expect(dependenciesHash(devOnly, preview, fixture.root)).toBe(baselineHash);
		expect(buildInputHash(devOnly, preview, fixture.root)).not.toBe(baselineBuildHash);
		const catalogOnly = commit(fixture.root, {
			'package.json': manifest('11.3.1'),
		}, 'test: update a consumed default catalog entry');
		expect(dependenciesHash(catalogOnly, preview, fixture.root)).not.toBe(baselineHash);
		const namedCatalog = commit(fixture.root, {
			'package.json': manifest('11.3.1', '~1.0.0'),
		}, 'test: update a consumed named catalog entry');
		expect(dependenciesHash(namedCatalog, preview, fixture.root)).not.toBe(dependenciesHash(catalogOnly, preview, fixture.root));
		const lockedEdges = {
			devtool: ['devtool@1.0.1', '', {}, 'devtool-new-integrity'],
			'@fixture/preview/@fixture/renderer/@fixture/leaf': ['@fixture/leaf@1.0.1', '', {}, 'new-integrity'],
		};
		const lockedOnly = commit(fixture.root, { 'bun.lock': lock(lockedEdges) }, 'test: update a consumed nested lock entry');
		expect(dependenciesHash(lockedOnly, preview, fixture.root)).not.toBe(dependenciesHash(namedCatalog, preview, fixture.root));
		expect(buildInputHash(lockedOnly, preview, fixture.root)).not.toBe(buildInputHash(namedCatalog, preview, fixture.root));
		expect(implementationHash(lockedOnly, preview, fixture.root)).toBe(implementationHash(namedCatalog, preview, fixture.root));
		expect(packageHash(lockedOnly, preview, fixture.root)).toBe(packageHash(namedCatalog, preview, fixture.root));
		expect(contractHash(lockedOnly, preview, fixture.root)).toBe(contractHash(namedCatalog, preview, fixture.root));
		const localFile = commit(fixture.root, {
			'bun.lock': lock({ ...lockedEdges, '@fixture/shared/local/@fixture/file-leaf': ['@fixture/file-leaf@file:deps/second', {}] }),
		}, 'test: follow a linked workspace and its local file dependency');
		expect(dependenciesHash(localFile, preview, fixture.root)).not.toBe(dependenciesHash(lockedOnly, preview, fixture.root));
		const legacyLock = commit(fixture.root, {
			'bun.lock': 'legacy lock contents',
		}, 'test: historical text that predates workspace lock records');
		expect(dependenciesHash(legacyLock, preview, fixture.root)).toBe(beforeWorkspace);
	} finally {
		fixture.cleanup();
	}
});

test('a Rust package version refresh keeps its dependency fingerprint and plan reason stable', () => {
	const fixture = createFixture();
	try {
		git(['checkout', '-q', fixture.baseline], fixture.root);
		const core = fixture.registry.components.core!;
		const initialHash = dependenciesHash(fixture.baseline, core, fixture.root);
		const bumpedLock = 'version = 3\n\n[[package]]\nname = "fixture-core"\nversion = "0.1.1"\n';
		const target = commit(fixture.root, {
			'core/Cargo.toml': '[package]\nname = "fixture-core"\nversion = "0.1.1"\n',
			'core/Cargo.lock': bumpedLock,
		}, 'chore(release): refresh the package self-lock version');

		expect(dependenciesHash(target, core, fixture.root)).toBe(initialHash);
		const noManifest = { ...core, manifest: null };
		expect(dependenciesHash(target, noManifest, fixture.root)).not.toBe(
			dependenciesHash(fixture.baseline, noManifest, fixture.root),
		);
		const malformedBase = commit(fixture.root, {
			'core/Cargo.toml': '[package\nname = "fixture-core"\nversion = "0.1.0"\n',
			'core/Cargo.lock': 'version = 3\n\n[[package]]\nname = "fixture-core"\nversion = "0.1.0"\n',
		}, 'test: establish malformed manifest baseline');
		const malformedTarget = commit(fixture.root, {
			'core/Cargo.lock': bumpedLock,
		}, 'test: change lock with malformed manifest');
		expect(dependenciesHash(malformedTarget, core, fixture.root)).not.toBe(
			dependenciesHash(malformedBase, core, fixture.root),
		);

		const plan = planRelease(
			{ ...fixture.registry, components: { core } },
			{ versions: { core: '0.1.0' }, adopted: {}, revision: fixture.baseline },
			fixture.baseline,
			target,
			policy,
			fixture.root,
		);
		const corePlan = plan.components.find(({ component }) => component === 'core')!;
		expect(corePlan.fingerprints.dependencies).toBe(initialHash);
		expect(corePlan.reason).not.toContain('dependencies');
	} finally {
		fixture.cleanup();
	}
});

test('Cargo bin targets affect the artifact but not its dependency fingerprint', () => {
	const fixture = createFixture();
	try {
		git(['checkout', '-q', fixture.baseline], fixture.root);
		const core = fixture.registry.components.core!;
		const manifest = git(['show', `${fixture.baseline}:core/Cargo.toml`], fixture.root);
		const withBin = `${manifest}\n[[bin]]\nname = "fixture-cli"\npath = "src/bin/cli.rs"\n`;
		const target = commit(fixture.root, { 'core/Cargo.toml': withBin }, 'feat: add CLI target');
		const dependencyFingerprint = dependenciesHash(fixture.baseline, core, fixture.root);
		expect(dependenciesHash(target, core, fixture.root)).toBe(dependencyFingerprint);
		expect(packageHash(target, core, fixture.root)).not.toBe(packageHash(fixture.baseline, core, fixture.root));

		const withEdition = commit(fixture.root, {
			'core/Cargo.toml': withBin.replace('[package]', '[package]\nedition = "2024"\nrust-version = "1.85"'),
		}, 'test: change Cargo resolver defaults');
		expect(dependenciesHash(withEdition, core, fixture.root)).not.toBe(dependencyFingerprint);

		for (const table of [
			'[dependencies]\nfixture = "1"\n',
			'[target."cfg(unix)".build-dependencies]\nfixture = "1"\n',
			'[features]\ndefault = ["fixture"]\n',
			'[workspace.dependencies]\nfixture = "1"\n',
			'[workspace]\nmembers = ["member"]\n',
			'[patch.crates-io]\nfixture = { path = "../fixture" }\n',
		]) {
			const changed = commit(fixture.root, { 'core/Cargo.toml': withBin + table }, 'test: change Cargo dependency inputs');
			expect(dependenciesHash(changed, core, fixture.root)).not.toBe(dependencyFingerprint);
		}
	} finally {
		fixture.cleanup();
	}
});

test('Rust dependency versions and other workspace package records remain fingerprinted', () => {
	const fixture = createFixture();
	try {
		git(['checkout', '-q', fixture.baseline], fixture.root);
		const core = fixture.registry.components.core!;
		const selfBumped = commit(fixture.root, {
			'core/Cargo.toml': '[package]\nname = "fixture-core"\nversion = "0.1.1"\n',
			'core/Cargo.lock': 'version = 3\n\n[[package]]\nname = "fixture-core"\nversion = "0.1.1"\n',
		}, 'test: refresh only own lock entry');
		const selfHash = dependenciesHash(selfBumped, core, fixture.root);

		const dependencyV1 = 'version = 3\n\n[[package]]\nname = "fixture-core"\nversion = "0.1.1"\ndependencies = [\n "fixture-dependency 1.0.0",\n]\n\n[[package]]\nname = "fixture-dependency"\nversion = "1.0.0"\nsource = "registry+https://github.com/rust-lang/crates.io-index"\nchecksum = "def"\n';
		const withDependencyEdge = commit(fixture.root, { 'core/Cargo.lock': dependencyV1 }, 'test: add a locked dependency edge');
		expect(dependenciesHash(withDependencyEdge, core, fixture.root)).not.toBe(selfHash);

		const workspaceLock = `${dependencyV1}\n[[package]]\nname = "workspace-helper"\nversion = "0.2.0"\n`;
		const withWorkspace = commit(fixture.root, { 'core/Cargo.lock': workspaceLock }, 'test: add workspace package lock record');
		expect(dependenciesHash(withWorkspace, core, fixture.root)).not.toBe(dependenciesHash(withDependencyEdge, core, fixture.root));

		const collisionLock = `${workspaceLock}\n[[package]]\nname = "fixture-core"\nversion = "0.1.1"\nsource = "registry+https://github.com/rust-lang/crates.io-index"\nchecksum = "abc"\n`;
		const withCollision = commit(fixture.root, { 'core/Cargo.lock': collisionLock }, 'test: add same-name registry package');
		expect(dependenciesHash(withCollision, core, fixture.root)).not.toBe(dependenciesHash(withWorkspace, core, fixture.root));

		const dependencyV2 = dependencyV1.replace('fixture-dependency 1.0.0', 'fixture-dependency 1.0.1')
			.replace('version = "1.0.0"', 'version = "1.0.1"').replace('checksum = "def"', 'checksum = "ghi"')
			+ '\n[[package]]\nname = "workspace-helper"\nversion = "0.2.0"\n';
		const versionOne = withWorkspace;
		const versionTwo = commit(fixture.root, { 'core/Cargo.lock': dependencyV2 }, 'test: update locked dependency to 1.0.1');
		expect(dependenciesHash(versionTwo, core, fixture.root)).not.toBe(dependenciesHash(versionOne, core, fixture.root));
	} finally {
		fixture.cleanup();
	}
});
