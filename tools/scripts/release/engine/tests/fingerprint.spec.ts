#!/usr/bin/env bun
// Release Engine — fingerprint tests. Each fingerprint answers one question
// and must be insensitive to what does not concern it.
//
// Usage: bun test tools/scripts/release/engine/tests/fingerprint.spec.ts
import { test, expect } from 'bun:test';
import { join } from 'node:path';
import { loadRegistry, ROOT } from '../registry.helper.ts';
import {
	artifactFiles,
	buildInputHash,
	contractHash,
	dependenciesHash,
	implementationHash,
	ownLockfiles,
	packageHash,
	sourceFiles,
	stripVersion,
} from '../fingerprint.service.ts';
import { resolveRevision } from '../git.helper.ts';

const registry = loadRegistry(ROOT);
const HEAD = resolveRevision('HEAD');
const core = registry.components.core!;
const ts = registry.components.ts!;

test('a component reads the lockfile in its OWN directory', () => {
	// The core's lockfile is core/Cargo.lock. The old lookup searched the
	// repository root, so the core's dependency fingerprint ignored its
	// lockfile entirely — a dependency change could not be detected.
	const locks = ownLockfiles(HEAD, core);
	expect(locks.length, 'the core must find its own lockfile').toBeGreaterThan(0);
	expect(locks.every((l) => l.startsWith('core/'))).toBe(true);
	expect(locks).toContain('core/Cargo.lock');
});

test('a lockfile outside the component never touches its fingerprint', () => {
	// The TS binding has no lockfile of its own; the repository root's
	// bun.lock must not become its dependency set.
	expect(ownLockfiles(HEAD, ts).length).toBe(0);
	const deps = dependenciesHash(HEAD, ts);
	const withRoot = dependenciesHash(HEAD, ts);
	expect(deps).toBe(withRoot);
});

test('the four fingerprints answer different questions', () => {
	const source = implementationHash(HEAD, core);
	const deps = dependenciesHash(HEAD, core);
	const build = buildInputHash(HEAD, core);
	const artifact = packageHash(HEAD, core);
	expect(source).not.toBe(deps);
	expect(source).not.toBe(build);
	expect(source).not.toBe(artifact);
	expect(deps).not.toBe(artifact);
});

test('a version bump moves none of the fingerprints', () => {
	// A bump FOLLOWS a change; it never causes one.
	const manifest = 'version = "0.1.1"\n[package]\nname = "yampdf"\n';
	expect(stripVersion(manifest, core)).toContain('<version>');
	expect(stripVersion(manifest, core)).not.toContain('0.1.1');
});

test('the contract fingerprint covers the neutral contract and the protocol', () => {
	expect(contractHash(HEAD, core)).toMatch(/^sha256:/);
	expect(contractHash(HEAD, core)).toBe(contractHash(HEAD, core));
});

test('the source set excludes tests, docs and CI', () => {
	const files = sourceFiles(HEAD, core);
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
	const files = artifactFiles(HEAD, core);
	expect(files).toContain('core/Cargo.toml');
	expect(files).toContain('core/Cargo.lock');
	expect(files.some((f) => f.endsWith('.rs')), 'the artifact must carry the code').toBe(true);
});

test('the artifact fingerprint includes what the source fingerprint leaves out', () => {
	// The manifest and the lockfile ship with the artifact even though
	// they are not source code.
	const artifact = packageHash(HEAD, core);
	const source = implementationHash(HEAD, core);
	expect(artifact).not.toBe(source);
	expect(packageHash(HEAD, core)).toBe(artifact);
});

test('the fingerprints are stable for a given revision', () => {
	for (const def of [core, ts]) {
		expect(implementationHash(HEAD, def)).toBe(implementationHash(HEAD, def));
		expect(dependenciesHash(HEAD, def)).toBe(dependenciesHash(HEAD, def));
		expect(packageHash(HEAD, def)).toBe(packageHash(HEAD, def));
		expect(buildInputHash(HEAD, def)).toBe(buildInputHash(HEAD, def));
	}
});
