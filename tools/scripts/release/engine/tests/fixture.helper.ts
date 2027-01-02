#!/usr/bin/env bun
// Release Engine — SYNTHETIC repository fixture.
//
// The engine's own suite must prove the version decision against history
// the test CONTROLS, not against this project's history. A suite that
// resolves `v0.6.1` is a suite that breaks the moment the project is
// checked out shallow (or its tags are renamed, or its history is
// rewritten) — which is exactly how the CI went red.
//
// This helper builds a small git repository with controlled commits and
// controlled tags: its own project tag, its own per-component tags, and
// its own component sources. It is SYNTHETIC (PROJECT-POLICY inherited
// prohibitions: synthetic fixtures only) and it lives in a temporary
// directory that is removed when the test ends.
//
// What the fixture deliberately does NOT carry: any tag of THIS project.
// That is what makes the hermeticity proof possible — the suite can only
// be green if it read the fixture.
// Tools convention §3.1 (TS+Bun).
import { readFileSync, appendFileSync, cpSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, symlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { CACHE_FIXTURE_SOURCES } from '../../../cache/repository-cache-fixture.helper.ts';
import { loadRegistry, ROOT, type Registry } from '../registry.helper.ts';

/** Use the real classification rules with a lifecycle controlled by the fixture. */
export function preAlphaFixturePolicy() {
	const policy = JSON.parse(readFileSync(join(ROOT, 'releases/policy.json'), 'utf8'));
	policy.versioning.lifecycleStage = 'pre-alpha';
	return policy;
}

/** Copy the release command sources used by isolated CLI fixtures. */
export function copyReleaseEngineFixture(root: string): void {
	// Temporary repositories sit outside the workspace dependency tree.
	// Use the locked compiler even in a fresh runner with no registry cache.
	const dependencies = join(root, 'node_modules');
	const compiler = join(dependencies, 'typescript');
	if (!existsSync(compiler)) {
		const installed = dirname(createRequire(import.meta.url).resolve('typescript/package.json'));
		mkdirSync(dependencies, { recursive: true });
		// A broad fixture commit must never capture an absolute path on the host.
		const info = join(root, '.git', 'info');
		mkdirSync(info, { recursive: true });
		appendFileSync(join(info, 'exclude'), '\n/node_modules/\n');
		symlinkSync(installed, compiler, process.platform === 'win32' ? 'junction' : 'dir');
	}
	for (const path of [
		'tools/scripts/release/engine',
		'libs/native/platform-package.service.ts',
		'libs/native/worker-assets.service.ts',
		...CACHE_FIXTURE_SOURCES,
		'tools/scripts/cache/release-candidate-cache.service.ts',
	]) {
		const destination = join(root, path);
		mkdirSync(dirname(destination), { recursive: true });
		cpSync(join(ROOT, path), destination, { recursive: true });
	}
}

/** The project tag the fixture carries — deliberately NOT a tag of this project. */
export const FIXTURE_PROJECT_TAG = 'v0.0.1';

/** The per-component tags the fixture carries, one per component. */
export const FIXTURE_COMPONENT_TAGS: Record<string, string> = {
	core: 'core/v0.1.0',
	lib: 'lib/v0.1.0',
};

export interface Fixture {
	/** The fixture repository's root: every git read is rooted here. */
	root: string;
	/** The fixture's own component registry. */
	registry: Registry;
	/** The revision the plan compares against (the tagged commit). */
	baseline: string;
	/** The revision under analysis (the commit after the change). */
	target: string;
	/** The fixture's project tag. */
	projectTag: string;
	/** Remove the fixture from disk. */
	cleanup(): void;
}

/** The fixture's registry: a core and a binding that depends on it. */
const FIXTURE_REGISTRY: Registry = {
	schemaVersion: 1,
	components: {
		core: {
			title: 'Fixture core',
			path: 'core',
			kind: 'rust',
			registry: null,
			manifest: 'core/Cargo.toml',
			versionField: 'package.version',
			tagPrefix: 'core/v',
			dependsOn: [],
			publishable: true,
			publicApi: ['core/src/lib.rs'],
			contract: 'core/contract/job.schema.json',
			validations: [],
		},
		lib: {
			title: 'Fixture binding',
			path: 'bindings/lib',
			kind: 'typescript',
			registry: null,
			manifest: 'bindings/lib/package.json',
			versionField: 'version',
			tagPrefix: 'lib/v',
			dependsOn: ['core'],
			publishable: true,
			publicApi: ['bindings/lib/src/index.ts'],
			validations: [],
		},
	},
};

const FILES: Record<string, string> = {
	'releases/components.json': `${JSON.stringify(FIXTURE_REGISTRY, null, 2)}\n`,
	'core/Cargo.toml': '[package]\nname = "fixture-core"\nversion = "0.1.0"\n',
	'core/Cargo.lock': 'version = 3\n\n[[package]]\nname = "fixture-core"\nversion = "0.1.0"\n',
	'core/include/yampdf.h': 'YAMPDF_API int yampdf_render(const char *input);\n',
	'core/contract/job.schema.json': '{\n  "type": "object"\n}\n',
	'core/src/lib.rs': 'pub fn render(input: &str) -> String {\n    input.to_string()\n}\n',
	'core/src/transport/protocol.rs': 'pub const PROTOCOL_VERSION: u32 = 1;\n',
	'bindings/lib/package.json': '{\n  "name": "fixture-lib",\n  "version": "0.1.0"\n}\n',
	'bindings/lib/src/index.ts': 'export function render(input: string): string {\n  return input;\n}\n',
};

/** The change the fixture makes AFTER its baseline: a new published symbol. */
const CHANGED: Record<string, string> = {
	'core/src/lib.rs': 'pub fn render(input: &str) -> String {\n    input.to_string()\n}\n\npub fn inspect(input: &str) -> usize {\n    input.len()\n}\n',
};

/** Run a git command inside the fixture; throws on failure. */
function git(root: string, args: string[]): string {
	const r = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
	if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${(r.stderr ?? '').slice(0, 400)}`);
	return (r.stdout ?? '').trim();
}

/** Write a set of files into the fixture, creating their directories. */
function write(root: string, files: Record<string, string>): void {
	for (const [path, content] of Object.entries(files)) {
		const abs = join(root, path);
		mkdirSync(dirname(abs), { recursive: true });
		writeFileSync(abs, content);
	}
}

/**
 * Build the synthetic repository.
 *
 * The history is exactly two commits: the baseline (tagged with the
 * project tag and with each component's own tag) and the target, which
 * adds a published symbol. A plan that compares them sees a REAL change
 * — so the bump it decides is a real one, never 'none'.
 */
export function createFixture(): Fixture {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-release-fixture-'));

	git(root, ['init', '-q', '-b', 'main']);
	git(root, ['config', 'user.email', 'fixture@yampdf.invalid']);
	git(root, ['config', 'user.name', 'Yampdf Fixture']);
	git(root, ['config', 'commit.gpgsign', 'false']);

	write(root, FILES);
	git(root, ['add', '-A']);
	git(root, ['commit', '-q', '-m', 'fixture: the baseline release']);

	// The project tag and each component's own tag, all on the baseline.
	git(root, ['tag', FIXTURE_PROJECT_TAG]);
	for (const tag of Object.values(FIXTURE_COMPONENT_TAGS)) git(root, ['tag', tag]);

	// The change under analysis.
	write(root, CHANGED);
	git(root, ['add', '-A']);
	git(root, ['commit', '-q', '-m', 'fixture: the change under analysis']);

	const baseline = git(root, ['rev-parse', `${FIXTURE_PROJECT_TAG}^{commit}`]);
	const target = git(root, ['rev-parse', 'HEAD']);

	return {
		root,
		registry: loadRegistry(root),
		baseline,
		target,
		projectTag: FIXTURE_PROJECT_TAG,
		cleanup(): void {
			rmSync(root, { recursive: true, force: true });
		},
	};
}
