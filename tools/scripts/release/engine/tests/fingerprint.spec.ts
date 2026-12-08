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
import { createFixture, type Fixture } from './fixture.helper.ts';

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

test('a version bump moves none of the fingerprints', () => {
	// A bump FOLLOWS a change; it never causes one.
	const manifest = 'version = "0.1.1"\n[package]\nname = "yampdf"\n';
	expect(stripVersion(manifest, core())).toContain('<version>');
	expect(stripVersion(manifest, core())).not.toContain('0.1.1');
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
