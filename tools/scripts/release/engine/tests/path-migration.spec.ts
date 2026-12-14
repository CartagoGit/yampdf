#!/usr/bin/env bun
// A repository-only move under product/yampdf must not create release work.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdtempSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import type { Registry } from '../registry.helper.ts';
import { canonicalRepositoryPath, legacyComponentLayout, loadRegistryAt, loadTargetRegistry } from '../registry.helper.ts';
import {
	buildInputHash,
	contractHash,
	dependenciesHash,
	implementationHash,
	packageHash,
} from '../fingerprint.service.ts';
import { extractSurface } from '../surface.analyzer.ts';
import { planRelease, type PolicyOptions } from '../planner.service.ts';

const root = mkdtempSync(join(tmpdir(), 'yampdf-path-migration-'));
let baseline = '';
let legacy = '';
let moved = '';
let feature = '';

const git = (args: string[], directory = root): string => {
	const result = spawnSync('git', args, { cwd: directory, encoding: 'utf8' });
	if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
	return (result.stdout ?? '').trim();
};

const write = (path: string, content: string, directory = root): void => {
	const absolute = join(directory, path);
	mkdirSync(dirname(absolute), { recursive: true });
	writeFileSync(absolute, content);
};

const registryFor = (prefix: '' | 'product/yampdf/'): Registry => {
	const core = `${prefix}core`;
	const ts = `${prefix}bindings/ts`;
	return {
		schemaVersion: 1,
		components: {
			core: {
				title: 'Fixture core', path: core, kind: 'rust', registry: 'crates.io',
				manifest: `${core}/Cargo.toml`, versionField: 'package.version', tagPrefix: 'core/v',
				dependsOn: [], publishable: true,
				publicApi: [`${core}/src/lib.rs`, `${core}/src/one.rs`, `${core}/src/two.rs`, `${core}/include/yampdf.h`],
				contract: [`${core}/contract/job.schema.json`, `${core}/src/transport`], validations: [],
			},
			ts: {
				title: 'Fixture TypeScript binding', path: ts, kind: 'typescript', registry: 'npm',
				manifest: `${ts}/package.json`, versionField: 'version', tagPrefix: 'ts/v',
				dependsOn: ['core'], publishable: true,
				publicApi: [`${ts}/src/index.ts`], contract: [`${prefix}core/src/transport`], validations: [],
			},
		},
	};
};

const policy: PolicyOptions = {
	preReleaseBumpAsMinor: true,
	adoptDependencyAs: 'patch',
	propagateBreakingToDependents: true,
	lifecycleStage: 'alpha',
};

beforeAll(() => {
	git(['init', '-q', '-b', 'main']);
	git(['config', 'user.email', 'fixture@yampdf.invalid']);
	git(['config', 'user.name', 'YamPdf Fixture']);
	git(['config', 'commit.gpgsign', 'false']);
	write('package.json', '{"version":"0.5.0"}\n');
	write('releases/policy.json', '{"versioning":{"lifecycleStage":"alpha","preReleaseBumpAsMinor":true},"propagation":{"adoptDependencyAs":"patch","propagateBreakingToDependents":true}}\n');
	write('core/Cargo.toml', '[package]\nname="fixture-core"\nversion="0.1.0"\n');
	write('core/Cargo.lock', 'version = 3\n\n[[package]]\nname = "fixture-core"\nversion = "0.1.0"\n');
	write('core/src/lib.rs', 'pub fn render(input: &str) -> String { input.to_owned() }\n');
	write('core/src/one.rs', 'pub fn inspect(input: u32) -> u32 { input }\n');
	write('core/src/two.rs', 'pub fn inspect(input: u64) -> u64 { input }\n');
	write('core/include/yampdf.h', 'YAMPDF_API int yampdf_render(const char *input);\n');
	write('core/contract/job.schema.json', '{"type":"object"}\n');
	write('core/src/transport/protocol.rs', 'pub const PROTOCOL_VERSION: u32 = 1;\n');
	write('bindings/ts/package.json', '{"name":"fixture-ts","version":"0.2.0"}\n');
	write('bindings/ts/src/index.ts', 'export function render(input: string): string { return input; }\n');
	git(['add', '-A']);
	git(['commit', '-q', '-m', 'chore: legacy fixture before the component registry']);
	legacy = git(['rev-parse', 'HEAD']);
	write('releases/components.json', `${JSON.stringify(registryFor(''), null, 2)}\n`);
	git(['add', 'releases/components.json']);
	git(['commit', '-q', '-m', 'chore: fixture release baseline']);
	baseline = git(['rev-parse', 'HEAD']);
	git(['tag', 'v0.5.0']);
	git(['tag', 'core/v0.1.0']);
	git(['tag', 'ts/v0.2.0']);

	for (const path of ['core', 'bindings']) {
		const destination = join(root, 'product/yampdf', path);
		mkdirSync(dirname(destination), { recursive: true });
		renameSync(join(root, path), destination);
	}
	write('releases/components.json', `${JSON.stringify(registryFor('product/yampdf/'), null, 2)}\n`);
	git(['add', '-A']);
	git(['commit', '-q', '-m', 'refactor: move libraries under product directory']);
	moved = git(['rev-parse', 'HEAD']);

	write('product/yampdf/core/src/lib.rs', 'pub fn render(input: &str) -> String { input.to_owned() }\npub fn inspect_feature(input: usize) -> usize { input }\n');
	git(['add', '-A']);
	git(['commit', '-q', '-m', 'feat(core): add inspection API']);
	feature = git(['rev-parse', 'HEAD']);
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

test('[<1000ms] a pure core and TypeScript move keeps every release fingerprint and API identity', () => {
	expect(canonicalRepositoryPath('product/yampdf/core/src/lib.rs')).toBe('core/src/lib.rs');
	expect(canonicalRepositoryPath('product/yampdf/example/src/lib.rs')).toBe('product/yampdf/example/src/lib.rs');
	expect(canonicalRepositoryPath('product/yampdfish/core/src/lib.rs')).toBe('product/yampdfish/core/src/lib.rs');
	expect(canonicalRepositoryPath('product/archive/core/src/lib.rs')).toBe('product/archive/core/src/lib.rs');
	const before = loadTargetRegistry(baseline, root);
	const after = loadTargetRegistry(moved, root);
	for (const id of ['core', 'ts']) {
		const oldDef = before.components[id]!;
		const newDef = after.components[id]!;
		expect(legacyComponentLayout(newDef)).toEqual(oldDef);
		expect(implementationHash(moved, newDef, root)).toBe(implementationHash(baseline, oldDef, root));
		expect(dependenciesHash(moved, newDef, root)).toBe(dependenciesHash(baseline, oldDef, root));
		expect(buildInputHash(moved, newDef, root)).toBe(buildInputHash(baseline, oldDef, root));
		expect(packageHash(moved, newDef, root)).toBe(packageHash(baseline, oldDef, root));
		expect(contractHash(moved, newDef, root)).toBe(contractHash(baseline, oldDef, root));
		const oldApi = extractSurface(baseline, id, oldDef.kind, oldDef.publicApi, oldDef.kind === 'rust' ? oldDef.publicApi.find((path) => path.endsWith('/include/yampdf.h')) : undefined, undefined, root);
		const newApi = extractSurface(moved, id, newDef.kind, newDef.publicApi, newDef.kind === 'rust' ? newDef.publicApi.find((path) => path.endsWith('/include/yampdf.h')) : undefined, undefined, root);
		expect(newApi.symbols).toEqual(oldApi.symbols);
	}
	const core = after.components.core!;
	const names = extractSurface(moved, 'core', core.kind, core.publicApi, core.publicApi.find((path) => path.endsWith('/include/yampdf.h')), undefined, root).symbols.map((symbol) => symbol.name);
	expect(names).toContain('core/src/one.rs::fn:inspect');
	expect(names).not.toContain('core/src/two.rs::fn:inspect');
	const plan = planRelease(after, { versions: { core: '0.1.0', ts: '0.2.0' }, adopted: {}, revision: baseline }, baseline, moved, policy, root);
	expect(plan.components.filter((component) => component.publish)).toEqual([]);
	expect(plan.components.map((component) => component.component)).toEqual(['core', 'ts']);
	for (const component of plan.components) expect(component.apiChange.kind).toBe('unchanged');
});

test('[<1000ms] the planner can compare revisions from before the component registry existed', () => {
	expect(loadRegistryAt(legacy, root)).toBeNull();
	const plan = planRelease(loadTargetRegistry(legacy, root), {
		versions: { core: '0.1.0', ts: '0.2.0' },
		adopted: {},
		revision: legacy,
		stage: 'alpha',
	}, legacy, legacy, policy, root);
	expect(plan.blockers).toEqual([]);
	expect(plan.components.filter((component) => component.publish)).toEqual([]);
});

test('[<1000ms] moving the runner keeps its release identity and historical baseline', () => {
	const directory = mkdtempSync(join(tmpdir(), 'yampdf-runner-path-'));
	try {
		git(['init', '-q', '-b', 'main'], directory);
		git(['config', 'user.email', 'fixture@yampdf.invalid'], directory);
		git(['config', 'user.name', 'YamPdf Fixture'], directory);
		git(['config', 'commit.gpgsign', 'false'], directory);
		const registry: Registry = {
			schemaVersion: 1,
			components: {
				runner: {
					title: 'Fixture runner', path: 'apps/yampdf', kind: 'typescript', registry: null,
					manifest: null, versionField: null, tagPrefix: 'runner/v', dependsOn: [],
					publishable: false, publicApi: [], validations: [],
				},
			},
		};
		const oldRunner = registry.components.runner!;
		write('package.json', '{"version":"0.5.0"}\n', directory);
		write('releases/components.json', `${JSON.stringify(registry)}\n`, directory);
		write('apps/yampdf/src/host.service.ts', 'export const operation = "render";\n', directory);
		git(['add', '-A'], directory);
		git(['commit', '-q', '-m', 'chore: fixture runner baseline'], directory);
		const previous = git(['rev-parse', 'HEAD'], directory);
		git(['tag', '-a', 'v0.5.0', '-m', 'project'], directory);
		git(['tag', '-a', 'runner/v0.1.0', '-m', 'runner'], directory);

		renameSync(join(directory, 'apps/yampdf'), join(directory, 'apps/runner'));
		const newRunner = { ...oldRunner, path: 'apps/runner' };
		registry.components.runner = newRunner;
		write('releases/components.json', `${JSON.stringify(registry)}\n`, directory);
		git(['add', '-A'], directory);
		git(['commit', '-q', '-m', 'refactor: move runner to descriptive directory'], directory);
		const current = git(['rev-parse', 'HEAD'], directory);

		expect(canonicalRepositoryPath('apps/runner-tools/src/host.service.ts')).toBe('apps/runner-tools/src/host.service.ts');
		expect(implementationHash(current, newRunner, directory)).toBe(implementationHash(previous, oldRunner, directory));
		expect(buildInputHash(current, newRunner, directory)).toBe(buildInputHash(previous, oldRunner, directory));
		expect(packageHash(current, newRunner, directory)).toBe(packageHash(previous, oldRunner, directory));
		const plan = planRelease(registry, { versions: { runner: '0.1.0' }, adopted: {}, revision: previous, stage: 'alpha' }, previous, current, policy, directory);
		expect(plan.components[0]).toMatchObject({ baselineTag: 'runner/v0.1.0', nextVersion: '0.1.0', publish: false });
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
});

test('[<1000ms] a real API feature after the move still classifies as a minor release', () => {
	const movedRegistry = loadRegistryAt(moved, root)!;
	const plan = planRelease(movedRegistry, { versions: { core: '0.1.0', ts: '0.2.0' }, adopted: {}, revision: baseline }, baseline, feature, policy, root);
	const corePlan = plan.components.find((component) => component.component === 'core')!;
	expect(corePlan.apiChange.kind).toBe('added');
	expect(corePlan.apiChange.added).toContain('core/src/lib.rs::fn:inspect_feature');
	expect(corePlan.bump).toBe('minor');
	expect(corePlan.publish).toBe(true);
});
