#!/usr/bin/env bun
// Release Engine — compatibility manifest tests. The manifest and the
// generated per-binding constants must always describe the repository as it
// IS, never as somebody remembers it.
//
// Usage: bun test tools/scripts/release/engine/tests/
import { test, expect } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadRegistry, releasesFromGit, ROOT } from '../registry.helper.ts';
import {
	buildCompatibility,
	checkCompatibility,
	compatibilityJson,
	readCoreRequirement,
	satisfiesRange,
} from '../compatibility.service.ts';
import { versionFilePath, versionFileSource } from '../version_files.service.ts';
import { nativeDependencyDrift, writeNativeDependencies } from '../native_dependencies.service.ts';
import { tryParseVersion } from '../version.helper.ts';
import { managedWorkerAdoptionFromWorkingTree, phpCoreAdoptionAt, phpCoreAdoptionFromWorkingTree } from '../php-worker-adoption.service.ts';

const registry = loadRegistry(ROOT);
const ledger = JSON.parse(readFileSync(join(ROOT, 'releases/state.json'), 'utf8')) as {
	versions: Record<string, string>;
	components?: Record<string, { adoptedCoreVersion?: string; releasedVersion?: string; releasedCommit?: string }>;
};

test('ranges: the supported grammar is evaluated exactly', () => {
	expect(satisfiesRange('0.1.1', '>=0.1.0 <0.2.0')).toBe(true);
	expect(satisfiesRange('0.1.0', '>=0.1.0 <0.2.0')).toBe(true);
	expect(satisfiesRange('0.2.0', '>=0.1.0 <0.2.0')).toBe(false);
	expect(satisfiesRange('0.0.9', '>=0.1.0 <0.2.0')).toBe(false);
	expect(satisfiesRange('1.0.0', '>=0.1.0 <0.2.0')).toBe(false);
	// comma separated (PEP 440 style) works too
	expect(satisfiesRange('0.1.5', '>=0.1.0,<0.2.0')).toBe(true);
	expect(satisfiesRange('0.2.1', '>=0.1.0,<0.2.0')).toBe(false);
	// an unknown term is NOT satisfied — the conservative answer
	expect(satisfiesRange('0.1.1', '^0.1.0')).toBe(false);
	expect(satisfiesRange('0.1.1', '')).toBe(false);
	expect(satisfiesRange('not-a-version', '>=0.1.0 <0.2.0')).toBe(false);
	expect(satisfiesRange('0.10.0-alpha.1', '>=0.10.0-alpha.1 <0.11.0')).toBe(true);
	expect(satisfiesRange('0.10.0-alpha.1', '>=0.10.0a1,<0.11.0')).toBe(true);
	expect(satisfiesRange('0.10.0-beta.2', '>=0.10.0a1,<0.11.0')).toBe(true);
	expect(satisfiesRange('0.10.0-alpha.1', '>=0.10.0b1 <0.11.0')).toBe(false);
	expect(satisfiesRange('0.10.0', '>=0.10.0a1,<0.11.0')).toBe(true);
});

test('every binding declares the core range it requires', () => {
	const compatibility = buildCompatibility(registry, ledger.versions, ROOT);
	for (const [id, def] of Object.entries(registry.components)) {
		if (def.kind === 'rust' && def.dependsOn.length === 0) continue;
		if (!def.publishable) continue; // a developer tool ships no package
		const req = readCoreRequirement(ROOT, id, def.kind, def.manifest, def);
		const range = req.range;
		expect(range, `${id} declares no core range (${req.source})`).toBeTruthy();
		const adoptedCore = compatibility.components[id]?.coreVersion ?? ledger.versions.core ?? '';
		expect(satisfiesRange(adoptedCore, range ?? ''), `${id} range does not admit its recorded core ${adoptedCore}`).toBe(true);
	}
});

test('PHP compatibility uses its certified worker adoption, independently of the project core version', () => {
	const php = buildCompatibility(registry, ledger.versions, ROOT).components.php!;
	const released = ledger.components?.php;
	const admitted = phpCoreAdoptionFromWorkingTree(ROOT);
	expect(php.coreVersion).toBe(admitted);
	if (released?.adoptedCoreVersion) {
		// The released ledger records the immutable tagged package; a prepared
		// candidate may already adopt a newer published worker of its own.
		expect(released.releasedCommit).toBeTruthy();
		expect(phpCoreAdoptionAt(released.releasedCommit!, ROOT)).toBe(released.adoptedCoreVersion);
		if (released.releasedVersion === ledger.versions.php) expect(admitted).toBe(released.adoptedCoreVersion);
	}
	expect(php.coreVersion).not.toBeNull();
});

test('the compatibility manifest on disk matches what the engine generates', () => {
	const problems = checkCompatibility(registry, ledger.versions, ROOT, 'releases/compatibility.json');
	expect(problems.map((p) => `${p.component}: ${p.problem}`)).toEqual([]);
});

test('the TS package removes native worker optional dependencies and preserves other optional dependencies', () => {
	const scratch = mkdtempSync(join(tmpdir(), 'yampdf-native-dependencies-'));
	try {
		const manifestPath = 'renamed-sdk/package.json';
		const packagePath = join(scratch, manifestPath);
		mkdirSync(join(scratch, 'renamed-sdk'), { recursive: true });
		writeFileSync(packagePath, `${JSON.stringify({ name: 'yampdf', optionalDependencies: {
			'yampdf-native-worker-linux-x64-glibc': '9.8.7', 'future-helper': '^2.0.0',
		} }, null, '\t')}\n`);
		expect(nativeDependencyDrift(scratch, manifestPath, '9.8.7')).not.toBeNull();
		writeNativeDependencies(scratch, manifestPath, '9.8.7');
		expect(nativeDependencyDrift(scratch, manifestPath, '9.8.7')).toBeNull();
		const generated = JSON.parse(readFileSync(packagePath, 'utf8')) as { optionalDependencies: Record<string, string> };
		expect(generated.optionalDependencies).toEqual({ 'future-helper': '^2.0.0' });
		writeFileSync(packagePath, `${JSON.stringify({ name: 'yampdf', optionalDependencies: {
			'yampdf-native-worker-windows-x64': '0.1.0', 'future-helper': '^2.0.0',
		} }, null, '\t')}\n`);
		expect(nativeDependencyDrift(scratch, manifestPath, '0.10.0-alpha.1')).not.toBeNull();
		writeNativeDependencies(scratch, manifestPath, '0.10.0-alpha.1');
		expect(nativeDependencyDrift(scratch, manifestPath, '0.10.0-alpha.1')).toBeNull();
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
});

test('the manifest is regenerated identically (deterministic)', () => {
	const a = compatibilityJson(buildCompatibility(registry, ledger.versions, ROOT));
	const b = compatibilityJson(buildCompatibility(registry, ledger.versions, ROOT));
	expect(a).toBe(b);
});

test('the manifest records every component with its contract versions', () => {
	const m = buildCompatibility(registry, ledger.versions, ROOT);
	for (const [id, c] of Object.entries(m.components)) {
		expect(c.component, id).toBe(id);
		expect(tryParseVersion(c.version), id).not.toBeNull();
		expect(c.contractVersions, id).toEqual([0]);
		expect(c.workerProtocolVersions, id).toEqual([0]);
		expect(c.abiVersions, id).toEqual([0]);
		if (id === 'core' || !releasesFromGit(registry.components[id]!)) {
			expect(c.coreVersion, id).toBeNull();
		} else if (id === 'php') {
			expect(c.coreVersion, id).toBe(phpCoreAdoptionFromWorkingTree(ROOT));
		} else if (registry.components[id]!.workerManifest) {
			expect(c.coreVersion, id).toBe(managedWorkerAdoptionFromWorkingTree(id, registry.components[id]!, ROOT)?.coreVersion ?? null);
		} else {
			expect(c.coreVersion, id).toBe(ledger.versions.core ?? null);
		}
	}
});

test('the generated component constants exist and match', () => {
	const m = buildCompatibility(registry, ledger.versions, ROOT);
	for (const entry of Object.values(m.components)) {
		const path = versionFilePath(entry);
		if (!path) continue;
		expect(existsSync(join(ROOT, path)), path).toBe(true);
		expect(readFileSync(join(ROOT, path), 'utf8').trim(), path).toBe(versionFileSource(entry).trim());
	}
});

test('the Preview constant follows its independent release line', () => {
	const preview = buildCompatibility(registry, ledger.versions, ROOT).components.preview!;
	expect(versionFilePath(preview)).toBe('apps/preview/src/server/version.constant.ts');
	expect(versionFileSource(preview)).toContain(`PREVIEW_VERSION = "${ledger.versions.preview}"`);
	const next = buildCompatibility(registry, { ...ledger.versions, preview: '9.9.9' }, ROOT).components.preview!;
	expect(versionFileSource(next)).toContain('PREVIEW_VERSION = "9.9.9"');
});

test('the generated constants carry the facts a user needs', () => {
	const m = buildCompatibility(registry, ledger.versions, ROOT);
	const ts = versionFileSource(m.components.ts!);
	expect(ts).toContain(`BINDING_VERSION = "${ledger.versions.ts}"`);
	expect(ts).toContain(`CORE_VERSION = "${ledger.versions.core}"`);
	expect(ts).toContain('CONTRACT_VERSION = 0');
	expect(ts).toContain('WORKER_PROTOCOL_VERSION = 0');
	expect(ts).toContain('ABI_VERSION = 0');
	const py = versionFileSource(m.components.python!);
	expect(py).toContain(`BINDING_VERSION = "${ledger.versions.python}"`);
	const php = versionFileSource(m.components.php!);
	expect(php).toContain('final class VersionConstant');
	expect(php).toContain('namespace YamPdf;');
});

test('drift is detected and named (the check must not pass vacuously)', () => {
	// A version that does not match the ledger must be reported by name.
	const problems = checkCompatibility(registry, { ...ledger.versions, ts: '9.9.9' }, ROOT, 'releases/compatibility.json');
	expect(problems.length).toBeGreaterThan(0);
	expect(problems.some((p) => p.component === 'ts')).toBe(true);
});
