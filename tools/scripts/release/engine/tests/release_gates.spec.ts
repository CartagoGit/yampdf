#!/usr/bin/env bun
// Release Engine — release gate tests. The per-component changelogs and
// the per-component tags are the last pieces of "each component publishes
// on its own": these tests prove the gates really catch a missing or stale
// changelog, and that the tag plan is what the registry declares.
//
// Usage: bun test tools/scripts/release/engine/tests/
import { test, expect } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadRegistry, ROOT } from '../registry.helper.ts';
import { checkChangelogs, changelogPath, renderChangelog } from '../changelog_files.service.ts';

const registry = loadRegistry(ROOT);
const ledger = JSON.parse(readFileSync(join(ROOT, 'releases/state.json'), 'utf8')) as { versions: Record<string, string> };

test('every publishable component has a changelog next to it', () => {
	for (const [id, def] of Object.entries(registry.components)) {
		if (!def.publishable) continue;
		const path = changelogPath(def.path);
		expect(existsSync(join(ROOT, path)), `${id} → ${path}`).toBe(true);
	}
});

test('every publishable changelog documents the version the ledger records', () => {
	const problems = checkChangelogs(registry, ledger.versions, ROOT);
	expect(problems.map((p) => `${p.component}: ${p.problem}`)).toEqual([]);
});

test('a stale changelog is detected and named (the check is not vacuous)', () => {
	// A ledger version the changelog does not mention must be reported.
	const problems = checkChangelogs(registry, { ...ledger.versions, ts: '9.9.9' }, ROOT);
	expect(problems.length).toBeGreaterThan(0);
	expect(problems.some((p) => p.component === 'ts')).toBe(true);
});

test('a component that is never published needs no changelog', () => {
	const problems = checkChangelogs(registry, ledger.versions, ROOT);
	expect(problems.some((p) => p.component === 'preview')).toBe(false);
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

test('the registry declares a tag prefix for every publishable component', () => {
	for (const [id, def] of Object.entries(registry.components)) {
		if (!def.publishable) continue;
		expect(def.tagPrefix, `${id} declares no tag prefix`).toBeTruthy();
		expect(def.tagPrefix!.endsWith('/v'), `${id} tag prefix must end with /v`).toBe(true);
	}
});

test('the per-component tags are distinct from the project tag', () => {
	const prefixes = Object.entries(registry.components)
		.filter(([, d]) => d.publishable)
		.map(([id, d]) => `${d.tagPrefix}${ledger.versions[id]}`);
	expect(new Set(prefixes).size).toBe(prefixes.length);
	expect(prefixes.some((p) => !p.includes('/'))).toBe(false);
});
