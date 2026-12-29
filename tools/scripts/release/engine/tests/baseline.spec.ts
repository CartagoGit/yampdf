#!/usr/bin/env bun
// Release Engine — baseline and idempotency tests.
//
// The engine's version decision must be STABLE: running prepare() twice must
// not move the version twice. That property was broken (prepare() three
// times moved core 0.1.1 → 0.1.2 → 0.1.3 → 0.1.4) because the bump was
// computed from the version the engine itself last wrote instead of from
// the version the component carried at its own release.
//
// The proofs run against a SYNTHETIC repository the test builds itself
// (fixture.helper.ts), never against this project's own history: a suite
// that resolves `v0.6.1` fails on a shallow checkout, and that is exactly
// how the CI went red.
//
// Usage: bun test tools/scripts/release/engine/tests/baseline.spec.ts
import { test, expect, beforeAll, afterAll } from 'bun:test';
import { dirname, join } from 'node:path';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { loadRegistry, loadRegistryAt, topoOrder, type ComponentDef, type Registry } from '../registry.helper.ts';
import { planRelease, resolveBaseline, compareVersions, loadPublishedState, manifestVersion, readManifestVersion, publishedVersion, nextPublishedVersion, type PolicyOptions, type ReleasePlan } from '../planner.service.ts';
import { componentBaseline, versionFromTag, resolveRevision, git, readFile, readFiles } from '../git.helper.ts';
import { formatPep440Version, parseVersion } from '../version.helper.ts';
import { buildInputHash, dependenciesHash, implementationHash, packageHash } from '../fingerprint.service.ts';
import { ROOT } from '../registry.helper.ts';
import { planTags } from '../tag.script.ts';
import { copyReleaseEngineFixture, createFixture, FIXTURE_COMPONENT_TAGS, FIXTURE_PROJECT_TAG, type Fixture } from './fixture.helper.ts';
import { admitPhpWorkerManifest, adoptedCoreVersionAtRelease, phpCoreAdoptionAt } from '../php-worker-adoption.service.ts';
import { buildCompatibility, compatibilityJson } from '../compatibility.service.ts';
import { versionFileSource } from '../version_files.service.ts';
import { renderChangelog } from '../changelog_files.service.ts';

const policy: PolicyOptions = {
	preReleaseBumpAsMinor: true,
	adoptDependencyAs: 'patch',
	propagateBreakingToDependents: true,
};

// The real registry, for the checks that are about this project and need
// no git history at all.
const registry = loadRegistry(ROOT);

function makePhpAdoptionFixture() {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-php-adoption-'));
	const runGit = (args: string[]) => {
		const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
		if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stderr}`);
		return (result.stdout ?? '').trim();
	};
	const write = (path: string, value: string) => {
		const absolute = join(root, path);
		mkdirSync(dirname(absolute), { recursive: true });
		writeFileSync(absolute, value);
	};
	const commit = (subject: string) => {
		runGit(['add', '-A']);
		runGit(['commit', '-qm', subject]);
		return runGit(['rev-parse', 'HEAD']);
	};
	const core: ComponentDef = {
		title: 'Fixture core', path: 'core', kind: 'rust', registry: null,
		manifest: 'core/Cargo.toml', versionField: 'package.version', tagPrefix: 'core/v',
		dependsOn: [], publishable: true, publicApi: ['core/src/lib.rs'], validations: [],
	};
	const php: ComponentDef = {
		title: 'Fixture PHP', path: 'bindings/php', kind: 'php', registry: 'packagist',
		manifest: 'bindings/php/composer.json', versionField: 'version', tagPrefix: 'php/v',
		dependsOn: ['core'], publishable: true,
		publicApi: ['bindings/php/src/Client.php', 'bindings/php/src/functions.php'], validations: [],
	};
	const writeRegistry = () => write('releases/components.json', `${JSON.stringify({ schemaVersion: 1, components: { core, php } }, null, 2)}\n`);
	runGit(['init', '-q', '-b', 'main']);
	runGit(['config', 'user.email', 'fixture@yampdf.invalid']);
	runGit(['config', 'user.name', 'YamPdf Fixture']);
	runGit(['config', 'commit.gpgsign', 'false']);
	write('package.json', '{"version":"0.27.0"}\n');
	write('releases/policy.json', readFileSync(join(ROOT, 'releases/policy.json'), 'utf8'));
	writeRegistry();
	write('releases/state.json', `${JSON.stringify({
		versions: { core: '0.11.2', php: '0.10.6' }, published: {},
		components: { core: { releasedVersion: '0.11.2' }, php: { releasedVersion: '0.10.6', adoptedCoreVersion: '0.11.2' } },
		lastRelease: { tag: 'v0.27.0', revision: '', versions: { core: '0.11.2', php: '0.10.6' } },
	}, null, 2)}\n`);
	write('core/Cargo.toml', '[package]\nname = "fixture-core"\nversion = "0.11.2"\n');
	write('core/src/lib.rs', 'pub fn render() -> String { String::new() }\n');
	write('bindings/php/composer.json', '{"name":"fixture/php","version":"0.10.6","extra":{"yampdf-core":">=0.11.0 <0.12.0"}}\n');
	write('bindings/php/src/Client.php', '<?php class Client { public function render(): string { return ""; } }\n');
	write('bindings/php/src/functions.php', '<?php function render(): string { return ""; }\n');
	write('bindings/php/src/VersionConstant.php', '<?php final class VersionConstant { public const CORE_VERSION = "0.11.2"; }\n');
	write('CHANGELOG.md', '# Changelog\n\n## [Unreleased]\n\n## [0.27.0] - 2026-12-01\n\nPrior fixture release.\n');
	const release = commit('chore(release): fixture v0.27');
	write('releases/state.json', `${JSON.stringify({
		versions: { core: '0.11.2', php: '0.10.6' }, published: {},
		components: { core: { releasedVersion: '0.11.2' }, php: { releasedVersion: '0.10.6', adoptedCoreVersion: '0.11.2' } },
		lastRelease: { tag: 'v0.27.0', revision: release, versions: { core: '0.11.2', php: '0.10.6' } },
	}, null, 2)}\n`);
	const releaseWithState = commit('chore(release): record fixture v0.27');
	runGit(['tag', '--annotate', 'v0.27.0', release, '--message=fixture release']);
	runGit(['tag', '--annotate', 'core/v0.11.2', release, '--message=fixture core']);
	runGit(['tag', '--annotate', 'php/v0.10.6', release, '--message=fixture php']);
	runGit(['update-ref', 'refs/remotes/origin/main', releaseWithState]);
	const assets = JSON.parse(readFileSync(join(ROOT, 'product/yampdf/bindings/php/src/worker-assets.json'), 'utf8')) as Record<string, unknown>;
	const manifestFor = (releaseTag: string, revision: string, coreVersion: string) => {
		const value = { ...assets, releaseTag, revision, coreVersion };
		return `${JSON.stringify(value, null, 2)}\n`;
	};
	write('core/Cargo.toml', '[package]\nname = "fixture-core"\nversion = "0.11.3"\n');
	write('core/src/lib.rs', 'pub fn render() -> String { "updated".to_owned() }\n');
	write('package.json', '{"version":"0.28.0"}\n');
	write('bindings/php/composer.json', '{"name":"fixture/php","version":"0.10.7","extra":{"yampdf-core":">=0.11.0 <0.12.0"}}\n');
	write('bindings/php/src/Client.php', '<?php class Client { public function render(): string { return "updated"; } }\n');
	write('bindings/php/src/WorkerProvisionService.php', '<?php final class WorkerProvisionService {}\n');
	write('bindings/php/src/worker-assets.json', manifestFor('v0.27.0', release, '0.11.2'));
	writeRegistry();
	const firstCandidate = commit('feat(php): provision the released worker');
	const publishFirstRelease = (preparedRevision: string) => {
		runGit(['tag', '--annotate', 'v0.28.0', preparedRevision, '--message=fixture project']);
		runGit(['tag', '--annotate', 'core/v0.11.3', preparedRevision, '--message=fixture core']);
		runGit(['tag', '--annotate', 'php/v0.10.7', preparedRevision, '--message=fixture php']);
		runGit(['update-ref', 'refs/remotes/origin/main', preparedRevision]);
		write('releases/state.json', `${JSON.stringify({
			versions: { core: '0.11.3', php: '0.10.7' }, published: {},
			components: { core: { releasedVersion: '0.11.3' }, php: { releasedVersion: '0.10.7', adoptedCoreVersion: '0.11.2' } },
			lastRelease: { tag: 'v0.28.0', revision: preparedRevision, versions: { core: '0.11.3', php: '0.10.7' } },
		}, null, 2)}\n`);
		write('bindings/php/src/worker-assets.json', manifestFor('v0.28.0', preparedRevision, '0.11.3'));
		write('bindings/php/src/VersionConstant.php', '<?php final class VersionConstant { public const CORE_VERSION = "0.11.3"; }\n');
		return commit('fix(php): adopt the certified core release');
	};
	return { root, release, firstCandidate, core, php, publishFirstRelease, commit, runGit, write, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

// The synthetic repository: its own commits, its own tags, its own
// sources. Every git read below is rooted there.
let fx: Fixture;
beforeAll(() => {
	fx = createFixture();
});
afterAll(() => {
	fx.cleanup();
});

test('a component tag carries a plain version', () => {
	expect(versionFromTag('core/v0.1.1')).toBe('0.1.1');
	expect(versionFromTag('ts/v0.2.1')).toBe('0.2.1');
	expect(versionFromTag('v0.6.1')).toBe('');
});

test('immutable Git batches preserve ordinary, empty, missing and unusual paths', () => {
	const fixture = createFixture();
	try {
		const files: Record<string, string> = {
			'odd paths/space name.txt': 'spaces stay exact\n',
			'odd paths/naïve—file.txt': 'unicode stays exact\n',
			'odd paths/line\nbreak.txt': 'newline stays exact\n',
			'odd paths/empty blob': '',
			'nested/child.txt': 'tree paths fall back exactly\n',
		};
		for (const [path, content] of Object.entries(files)) {
			const absolute = join(fixture.root, path);
			mkdirSync(dirname(absolute), { recursive: true });
			writeFileSync(absolute, content);
		}
		git(['add', '-A'], fixture.root);
		git(['commit', '-qm', 'fixture: add unusual batch paths'], fixture.root);
		const revision = git(['rev-parse', 'HEAD'], fixture.root).trim();
		const paths = [...Object.keys(files), 'nested', 'missing-blob', 'odd paths/missing blob'];
		const expected = new Map<string, string | null>();
		for (const path of paths) {
			try {
				expected.set(path, git(['show', `${revision}:${path}`], fixture.root));
			} catch {
				expected.set(path, null);
			}
		}
		expect(readFile(revision, paths[1]!, fixture.root)).toBe(expected.get(paths[1]!) ?? null);
		const batched = readFiles(revision, paths, fixture.root);
		expect([...batched.keys()]).toEqual(paths);
		expect(batched).toEqual(expected);
		for (const path of paths) expect(readFile(revision, path, fixture.root)).toBe(expected.get(path) ?? null);
	} finally {
		fixture.cleanup();
	}
});

test('an unknown binding baseline does not produce a claimed core update', () => {
	for (const [title, packageRegistry] of [['YamPdf PHP', 'packagist'], ['YamPdf TypeScript', 'npm']]) {
		const notes = renderChangelog(null, {
			nextVersion: '0.10.1',
			reason: 'first binding release',
			apiChange: { added: [], changed: [], deprecated: [], removed: [] },
		}, title!, packageRegistry!, '0.11.2', null);
		expect(notes).toContain(`(distribution registry: ${packageRegistry})`);
		expect(notes).not.toContain('Updated YamPdf Core');
	}
});

test('the published version is the bump applied to the BASELINE, never to the carried one', () => {
        // The state that broke it: a prepare wrote 0.1.2 into the manifest
        // while the component's last release is still 0.1.1. The bump is
        // computed against the BASELINE, so the answer is 0.1.2 — applying
        // it to the carried version would give 0.1.3 and prepare() would
        // compound on every run.
        expect(publishedVersion('0.1.1', '0.1.2', 'patch', true)).toBe('0.1.2');
        // The ordinary case: the manifest still carries the released
        // version, so the bump moves it.
        expect(publishedVersion('0.1.1', '0.1.1', 'patch', true)).toBe('0.1.2');
        // A version never DECREASES: a manifest that already carries
        // something newer keeps it.
        expect(publishedVersion('0.1.1', '0.3.0', 'patch', true)).toBe('0.3.0');
        expect(publishedVersion('0.1.1', '0.1.1', 'none', true)).toBe('0.1.1');
});

test('a first release is not a bump: the rule in ONE place', () => {
        // A component that was NEVER released has no baseline: the version
        // it carries IS the version to publish. Applying the bump there
        // moved a never-released component from 0.1.1 to 0.1.2 — a version
        // nobody had released and nobody had asked for.
        expect(nextPublishedVersion('', '0.1.1', 'patch', true)).toBe('0.1.1');
        expect(nextPublishedVersion('', '0.1.1', 'minor', true)).toBe('0.1.1');
        expect(nextPublishedVersion('', '0.1.1', 'breaking', true)).toBe('0.1.1');
        // With a baseline, the rule is the one it always was: the bump
        // applies to the baseline, and a version never decreases.
        expect(nextPublishedVersion('0.1.1', '0.1.1', 'patch', true)).toBe('0.1.2');
        expect(nextPublishedVersion('0.1.1', '0.1.2', 'patch', true)).toBe('0.1.2');
        expect(nextPublishedVersion('0.1.1', '0.3.0', 'patch', true)).toBe('0.3.0');
});

test('a component that was NEVER released publishes the version it carries', () => {
        // The case the plan must answer: a publishable component whose id
        // was never tagged, with a source change classified as a bump. Its
        // manifest carries 0.1.1 and its first release must BE 0.1.1 — a
        // first release is not a bump.
        //
        // The synthetic component borrows the core's real files (so the
        // surface it publishes is real) under an id that was never tagged.
        const neverReleased: ComponentDef = {
                ...fx.registry.components.core!,
                title: 'Never released component',
        };
        const synthetic: Registry = {
                schemaVersion: 1,
                components: { 'never-released': neverReleased },
        };
        // The baseline is the fixture's own release, where the component's
        // sources were different: with the target as its own baseline there
        // would be no change at all, the bump would be 'none', and the old
        // code would publish the very same version — a proof that passes
        // for the wrong reason.
        const state = { versions: {}, adopted: {}, revision: '' };
        const plan = planRelease(synthetic, state, fx.baseline, fx.target, policy, fx.root);
        const c = plan.components.find((x) => x.component === 'never-released');
        expect(c, 'the never-released component must be planned').toBeDefined();
        expect(c!.baselineTag, 'it was never released: it has no baseline tag').toBe('');
        expect(c!.currentVersion, 'its manifest carries a version').toMatch(/^\d+\.\d+\.\d+$/);
        // The change IS there: the sources differ since the last release,
        // so the classified bump is a real one. Without this the proof
        // would hold for the old code too.
        expect(c!.bump, 'the sources changed since the last release').not.toBe('none');
        expect(
                c!.nextVersion,
                `a first release is not a bump: ${c!.currentVersion} must be published as it is`,
        ).toBe(c!.currentVersion);
});

test('preparing twice yields the same version, whatever the manifest carries', () => {
        // The idempotency, in numbers: the SECOND prepare sees the version
        // the first one wrote and must land on the same answer. With the
        // carried version as the base of the bump it would move again
        // (0.1.2 → 0.1.3 → 0.1.4).
        for (const bump of ['patch', 'minor', 'breaking'] as const) {
                const first = publishedVersion('0.1.1', '0.1.1', bump, true);
                const second = publishedVersion('0.1.1', first, bump, true);
                expect(second, `${bump}: preparing twice must not move the version`).toBe(first);
                // And a third time, for the same reason.
                const third = publishedVersion('0.1.1', second, bump, true);
                expect(third, `${bump}: a third prepare must not move it either`).toBe(first);
        }
});

test('every planned version is derived from the component baseline', () => {
        // The rule holds for the WHOLE plan, not only for the components
        // that changed: the version a component publishes is the bump
        // applied to the version it carried at its own baseline.
        const state = { versions: {}, adopted: {}, revision: '' };
        const plan = planRelease(fx.registry, state, fx.baseline, fx.target, policy, fx.root);
        for (const c of plan.components) {
                const def = fx.registry.components[c.component]!;
                if (!def.publishable || !def.versionField) continue;
                expect(
                        c.nextVersion,
                        `${c.component}: the version must come from the baseline ${c.baselineVersion || '(none: a first release)'}`,
                ).toBe(nextPublishedVersion(c.baselineTag ? c.baselineVersion : '', c.currentVersion, c.bump, policy.preReleaseBumpAsMinor));
        }
});

test('PHP adoption follows an admitted released worker manifest across a two-release sequence', () => {
	const fixture = makePhpAdoptionFixture();
	try {
		const legacyRegistry = loadRegistryAt(fixture.release, fixture.root)!;
		const legacy = planRelease(legacyRegistry, {
			versions: { core: '0.11.2', php: '0.10.6' }, adopted: { php: '0.11.2' }, revision: fixture.release,
		}, fixture.release, fixture.release, policy, fixture.root);
		expect(legacy.components.find(({ component }) => component === 'php')?.adoptedCoreVersion).toBe('0.11.2');
		expect(adoptedCoreVersionAtRelease('php', fixture.php, fixture.release, fixture.root)).toBe('0.11.2');

		const published = {
			versions: { core: '0.11.2', php: '0.10.6' },
			adopted: { php: '0.11.2' },
			revision: fixture.release,
		};
		const firstRegistry = loadRegistry(fixture.root);
		const first = planRelease(firstRegistry, published, fixture.release, fixture.firstCandidate, policy, fixture.root);
		const firstCore = first.components.find(({ component }) => component === 'core')!;
		const firstPhp = first.components.find(({ component }) => component === 'php')!;
		expect(firstCore.nextVersion).toBe('0.11.3');
		expect(firstPhp).toMatchObject({
			nextVersion: '0.10.7', publish: true,
			adoptedCoreVersion: '0.11.2', previousAdoptedCoreVersion: '0.11.2',
		});
		const staleLedgerPlan = planRelease(firstRegistry, {
			...published, adopted: { php: '0.11.4' },
		}, fixture.release, fixture.firstCandidate, policy, fixture.root);
		const staleLedgerPhp = staleLedgerPlan.components.find(({ component }) => component === 'php')!;
		expect(staleLedgerPhp.previousAdoptedCoreVersion).toBe('0.11.2');
		expect(staleLedgerPlan.blockers.some((blocker) => blocker.includes('php would regress'))).toBe(false);
		expect(firstPhp.reason).not.toContain('adopts core 0.11.3');
		const firstCompatibility = buildCompatibility(firstRegistry, { core: '0.11.3', php: firstPhp.nextVersion }, fixture.root);
		expect(firstCompatibility.components.php?.coreVersion).toBe('0.11.2');
		expect(versionFileSource(firstCompatibility.components.php!)).toContain('CORE_VERSION = "0.11.2"');
		expect(adoptedCoreVersionAtRelease('php', fixture.php, fixture.firstCandidate, fixture.root)).toBe('0.11.2');

		const followupCandidate = fixture.publishFirstRelease(fixture.firstCandidate);
		const followupPublished = {
			versions: { core: '0.11.3', php: '0.10.7' },
			adopted: { php: '0.11.2' },
			revision: fixture.firstCandidate,
		};
		const followupRegistry = loadRegistry(fixture.root);
		const followup = planRelease(followupRegistry, followupPublished, fixture.firstCandidate, followupCandidate, policy, fixture.root);
		const followupPhp = followup.components.find(({ component }) => component === 'php')!;
		expect(followupPhp.nextVersion).toBe('0.10.8');
		expect(followupPhp.adoptedCoreVersion).toBe('0.11.3');
		const followupCompatibility = buildCompatibility(followupRegistry, { core: '0.11.3', php: followupPhp.nextVersion }, fixture.root);
		expect(followupCompatibility.components.php?.coreVersion).toBe('0.11.3');
		expect(versionFileSource(followupCompatibility.components.php!)).toContain('CORE_VERSION = "0.11.3"');
		expect(adoptedCoreVersionAtRelease('php', fixture.php, followupCandidate, fixture.root)).toBe('0.11.3');
		expect(loadPublishedState(fixture.root).adopted.php).toBe('0.11.2');

		const badManifest = JSON.parse(readFileSync(join(fixture.root, 'bindings/php/src/worker-assets.json'), 'utf8')) as Record<string, unknown>;
		badManifest.revision = fixture.release;
		expect(() => admitPhpWorkerManifest(`${JSON.stringify(badManifest, null, 2)}\n`, fixture.root)).toThrow('revision does not match');

		const statePath = join(fixture.root, 'releases/state.json');
		writeFileSync(statePath, JSON.stringify({ published: { php: '0.11.2' }, components: { php: { adoptedCoreVersion: '0.11.3' } } }));
		expect(loadPublishedState(fixture.root).adopted.php).toBe('0.11.3');
		writeFileSync(statePath, JSON.stringify({ published: { php: '0.11.2' }, components: { php: {} } }));
		expect(loadPublishedState(fixture.root).adopted.php).toBe('0.11.2');

		const registryPath = join(fixture.root, 'releases/components.json');
		const registryBytes = readFileSync(registryPath, 'utf8');
		const manifestPath = join(fixture.root, 'bindings/php/src/worker-assets.json');
		const manifestBytes = readFileSync(manifestPath, 'utf8');
		writeFileSync(join(fixture.root, 'bindings/php/src/VersionConstant.php'), '<?php final class VersionConstant { public const CORE_VERSION = "0.11.2"; }\n');
		git(['rm', '-f', 'releases/components.json', 'bindings/php/src/worker-assets.json'], fixture.root);
		git(['add', '-A'], fixture.root);
		git(['commit', '-qm', 'fixture: model a pre-registry PHP release'], fixture.root);
		const preRegistry = git(['rev-parse', 'HEAD'], fixture.root).trim();
		git(['tag', '--annotate', 'v0.28.1', preRegistry, '--message=fixture legacy PHP release'], fixture.root);
		writeFileSync(registryPath, registryBytes);
		writeFileSync(manifestPath, manifestBytes);
		expect(loadRegistryAt(preRegistry, fixture.root)).toBeNull();
		expect(phpCoreAdoptionAt(preRegistry, fixture.root)).toBe('0.11.2');
		expect(adoptedCoreVersionAtRelease('php', fixture.php, preRegistry, fixture.root)).toBe('0.11.2');
	} finally {
		fixture.cleanup();
	}
});

test('prepare notes and core range match PHP adoption across the deferred and certified releases', () => {
	const fixture = makePhpAdoptionFixture();
	try {
		const oldRange = '>=0.11.0 <0.11.3';
		const phpManifest = 'bindings/php/composer.json';
		fixture.write(phpManifest, readFileSync(join(fixture.root, phpManifest), 'utf8').replace('>=0.11.0 <0.12.0', oldRange));
		fixture.commit('test(fixture): bound PHP compatibility below the upcoming core');
		const engine = join(fixture.root, 'tools/scripts/release/engine');
		copyReleaseEngineFixture(fixture.root);
		const invokePrepare = () => Bun.spawnSync(
			[process.execPath, '--no-install', join(engine, 'prepare.script.ts'), '--json'],
			{ cwd: fixture.root, stdout: 'pipe', stderr: 'pipe' },
		);
		const prepare = () => {
			const result = invokePrepare();
			expect(result.exitCode, result.stderr.toString()).toBe(0);
		};
		const phpChangelog = () => readFileSync(join(fixture.root, 'bindings/php/CHANGELOG.md'), 'utf8');
		const phpConstant = () => readFileSync(join(fixture.root, 'bindings/php/src/VersionConstant.php'), 'utf8');
		const compatibility = () => JSON.parse(readFileSync(join(fixture.root, 'releases/compatibility.json'), 'utf8')) as {
			components: { php: { version: string; coreVersion: string; coreVersionRange: string } };
		};

		prepare();
		const first = {
			changelog: phpChangelog(),
			constant: phpConstant(),
			compatibility: readFileSync(join(fixture.root, 'releases/compatibility.json'), 'utf8'),
			state: readFileSync(join(fixture.root, 'releases/state.json'), 'utf8'),
		};
		expect(first.changelog).toContain('## 0.10.7');
		expect(first.changelog).toContain('(distribution registry: packagist)');
		expect(first.changelog).not.toContain('published on packagist');
		expect(first.changelog).not.toContain('Updated YamPdf Core');
		expect(first.constant).toContain('CORE_VERSION = "0.11.2"');
		expect(compatibility().components.php).toMatchObject({ version: '0.10.7', coreVersion: '0.11.2', coreVersionRange: oldRange });
		const preparedRevision = fixture.commit('chore(release): prepare fixture v0.28.0');
		expect(fixture.runGit(['ls-files', '--', 'node_modules'])).toBe('');
		const committedDiff = fixture.runGit(['diff', '--binary', 'HEAD', '--']);
		const committedStatus = fixture.runGit(['status', '--porcelain=v1', '--untracked-files=all']);
		prepare();
		expect({
			changelog: phpChangelog(),
			constant: phpConstant(),
			compatibility: readFileSync(join(fixture.root, 'releases/compatibility.json'), 'utf8'),
			state: readFileSync(join(fixture.root, 'releases/state.json'), 'utf8'),
		}).toEqual(first);
		expect(fixture.runGit(['diff', '--binary', 'HEAD', '--'])).toBe(committedDiff);
		expect(fixture.runGit(['status', '--porcelain=v1', '--untracked-files=all'])).toBe(committedStatus);

		fixture.publishFirstRelease(preparedRevision);
		prepare();
		expect(phpChangelog()).toContain('Updated YamPdf Core to 0.11.3.');
		expect(phpConstant()).toContain('CORE_VERSION = "0.11.3"');
		expect(compatibility().components.php).toMatchObject({ version: '0.10.8', coreVersion: '0.11.3', coreVersionRange: '>=0.11.3 <0.12.0' });
	} finally {
		fixture.cleanup();
	}
}, 30_000);

test('each component finds its OWN baseline tag, not a shared one', () => {
	for (const id of Object.keys(fx.registry.components)) {
		const def = fx.registry.components[id]!;
		if (!def.publishable || !def.tagPrefix) continue;
		const base = componentBaseline(id, fx.target, fx.root);
		expect(base.tag, `${id} must find a baseline tag`).not.toBe('');
		expect(base.tag.startsWith(`${def.tagPrefix}`), `${id} baseline tag ${base.tag}`).toBe(true);
		expect(base.revision.length, `${id} baseline revision`).toBeGreaterThan(0);
		expect(base.version, `${id} baseline version`).toMatch(/^\d+\.\d+\.\d+$/);
	}
});

test('the plan is idempotent: planning twice yields the same versions', () => {
	const state = { versions: {}, adopted: {}, revision: '' };
	const first = planRelease(fx.registry, state, fx.baseline, fx.target, policy, fx.root);
	const second = planRelease(fx.registry, state, fx.baseline, fx.target, policy, fx.root);
	for (const c of first.components) {
		const other = second.components.find((x) => x.component === c.component)!;
		expect(other.nextVersion, `${c.component} version must not move between two plans`).toBe(c.nextVersion);
		expect(other.bump, `${c.component} bump`).toBe(c.bump);
	}
});

test('the reference version is the one at the component baseline, not the manifest', () => {
	const state = { versions: {}, adopted: {}, revision: '' };
	const plan = planRelease(fx.registry, state, fx.baseline, fx.target, policy, fx.root);
	for (const c of plan.components) {
		const def = fx.registry.components[c.component]!;
		if (!def.publishable || !def.versionField) continue;
		const base = componentBaseline(c.component, fx.target, fx.root);
		if (!base.version) continue;
		// The reference is the RELEASED version. The next version is derived
		// from it, so the decision cannot compound.
		expect(c.baselineVersion, `${c.component} reference version`).toBe(base.version);
		expect(compareVersions(c.nextVersion, c.baselineVersion) >= 0, `${c.component} version must not decrease`).toBe(true);
	}
});

test('a version never decreases, even if the manifest carries a newer one', () => {
	const state = { versions: {}, adopted: {}, revision: '' };
	const plan = planRelease(fx.registry, state, fx.baseline, fx.target, policy, fx.root);
	for (const c of plan.components) {
		const def = fx.registry.components[c.component]!;
		if (!def.publishable || !def.versionField) continue;
		const carried = manifestVersion(fx.target, def, fx.root);
		expect(compareVersions(c.nextVersion, carried) >= 0, `${c.component}: ${c.nextVersion} < carried ${carried}`).toBe(true);
	}
});

test('a component whose sources did not change since its own tag is not re-versioned', () => {
	const state = { versions: {}, adopted: {}, revision: '' };
	const plan = planRelease(fx.registry, state, fx.baseline, fx.target, policy, fx.root);
	for (const c of plan.components) {
		const def = fx.registry.components[c.component]!;
		if (!def.publishable || !def.tagPrefix) continue;
		const base = componentBaseline(c.component, fx.target, fx.root);
		if (!base.revision) continue;
		// The comparison is against the component's OWN baseline, so an
		// unrelated component moving never re-versions this one.
		expect(c.baselineTag, `${c.component} baseline tag`).toBe(base.tag);
	}
});

test('the registry keeps every publishable component on a dependency order', () => {
	const order = topoOrder(registry);
	for (const [id, def] of Object.entries(registry.components)) {
		for (const dep of def.dependsOn) {
			expect(order.indexOf(dep), `${dep} must precede ${id}`).toBeLessThan(order.indexOf(id));
		}
	}
});

test('the engine reports the per-component baselines it used', () => {
	const state = { versions: {}, adopted: {}, revision: '' };
	const plan = planRelease(fx.registry, state, fx.baseline, fx.target, policy, fx.root);
	expect(plan.componentBaselines).toBeDefined();
	for (const c of plan.components) {
		expect(plan.componentBaselines![c.component], `${c.component} baseline revision`).toBeTruthy();
	}
});

test.each(['0.13.0', '0.13.0-alpha.1', '0.13.0-beta.2'])('reads the complete Cargo version %s', (version) => {
	const manifest = `[package]\nname = "core"\nversion = "${version}"\n`;
	const publishedVersion = readManifestVersion(manifest, registry.components.core!);
	expect(publishedVersion).toBe(version);
});

test('the suite is HERMETIC: it reads the fixture, not this project', () => {
	// The proof that the suite no longer depends on this project's
	// history: the baseline it decides against is the FIXTURE's tag, and
	// the tags of THIS project mean nothing inside the fixture.
	const state = { versions: {}, adopted: {}, revision: '' };
	const plan = planRelease(fx.registry, state, fx.baseline, fx.target, policy, fx.root);
	const core = plan.components.find((c) => c.component === 'core');
	expect(core, 'the fixture core must be planned').toBeDefined();
	expect(core!.baselineTag, 'the baseline is the FIXTURE tag').toBe(FIXTURE_COMPONENT_TAGS.core!);

	// This project's own tags are NOT in the fixture: a suite that read
	// them would fail here, and a suite that read this project's history
	// would fail on a tagless checkout.
	for (const tag of ['v0.6.1', 'v0.5.0', 'core/v0.1.1', 'ts/v0.2.1']) {
		expect(() => resolveRevision(tag, fx.root), `${tag} must not resolve inside the fixture`).toThrow();
	}
	// And the fixture's own tag is the one the plan used.
	expect(resolveRevision(FIXTURE_PROJECT_TAG, fx.root)).toBe(fx.baseline);
});


test('the project tag takes precedence over a stale ledger and component tags', () => {
	const baseline = resolveBaseline({ versions: {}, adopted: {}, revision: fx.target }, fx.target, fx.root);
	expect(baseline).toEqual({ revision: fx.baseline, source: `tag ${FIXTURE_PROJECT_TAG}` });
});

test('an implementation-only correction advances the project patch', () => {
	const fixture = createFixture();
	try {
		git(['checkout', '--detach', fixture.baseline], fixture.root);
		const core = join(fixture.root, 'core/src/lib.rs');
		writeFileSync(core, readFileSync(core, 'utf8').replace('input.to_string()', 'input.trim().to_owned()'));
		git(['commit', '-am', 'fix(core): normalize input'], fixture.root);
		const state = { versions: {}, adopted: {}, revision: '' };
		const plan = planRelease(fixture.registry, state, fixture.baseline, 'HEAD', policy, fixture.root);
		expect(plan.project.nextVersion).toBe('0.0.2');
		expect(plan.components.find((component) => component.component === 'core')?.nextVersion).toBe('0.1.1');
	} finally {
		fixture.cleanup();
	}
});

test('a pinned pre-alpha release resists unrelated advances and admits the next lifecycle plan', () => {
	const fixture = createFixture();
	try {
		const { root, baseline, target, registry } = fixture;
		const state = {
			versions: {}, adopted: {}, revision: baseline,
			alphaQualificationTarget: { tag: 'v0.0.1', commit: baseline },
		};
		const pending = planRelease(registry, state, baseline, target, policy, root);
		expect(pending.blockers).toContain('Alpha qualification is pinned to v0.0.1. Prepare alpha when its public distribution passes.');
		expect(planRelease(registry, state, baseline, baseline, policy, root).blockers).toEqual([]);
		expect(planRelease(registry, { versions: {}, adopted: {}, revision: baseline }, baseline, target, policy, root).blockers).toEqual([]);

		const prerelease = planRelease(registry, state, baseline, target, policy, root, { prerelease: 'alpha' });
		expect(prerelease.blockers).toEqual([]);
		expect(prerelease.project.prerelease).toBe('alpha');
		expect(planRelease(registry, state, baseline, target, { ...policy, lifecycleStage: 'alpha' }, root).blockers).toEqual([]);

		for (const bad of [null, { tag: 'v0.0.1', commit: target }, { tag: 'v0.0.2', commit: baseline }]) {
			expect(planRelease(registry, { ...state, alphaQualificationTarget: bad }, baseline, target, policy, root).blockers)
				.toContain('Alpha qualification target does not match the recorded pre-alpha release.');
		}
		git(['tag', 'v0.0.2', target], root);
		expect(planRelease(registry, state, target, target, policy, root).blockers)
			.toContain('Alpha qualification target does not match the recorded pre-alpha release.');
	} finally {
		fixture.cleanup();
	}
});

test('a pinned deferred Composer failure allows only an explicit private draft', () => {
	const fixture = makePhpAdoptionFixture();
	try {
		const { root, release } = fixture;
		const statePath = 'releases/state.json';
		const registryPath = 'releases/components.json';
		const ledger = JSON.parse(readFileSync(join(root, statePath), 'utf8'));
		const target = { tag: 'v0.27.0', commit: release };
		ledger.alphaQualificationTarget = target;
		ledger.components.php.composerAlias = { status: 'deferred' };
		ledger.components.php.releasedCommit = release;
		fixture.write(statePath, JSON.stringify(ledger));
		const fixtureRegistry = JSON.parse(readFileSync(join(root, registryPath), 'utf8'));
		fixtureRegistry.components.php.composerVersionAlias = true;
		fixtureRegistry.components.php.composerAliasQualification = 'installed-default-render-v1';
		fixture.write(registryPath, JSON.stringify(fixtureRegistry));
		const manifestPath = 'bindings/php/composer.json';
		const manifest = JSON.parse(readFileSync(join(root, manifestPath), 'utf8'));
		manifest.name = 'yampdf/yampdf';
		manifest.autoload = { 'psr-4': { 'YamPdf\\': 'src/' }, files: ['src/functions.php'] };
		fixture.write(manifestPath, JSON.stringify(manifest));
		fixture.commit('chore(release): pin the deferred test version');

		copyReleaseEngineFixture(root);
		const prepare = (...flags: string[]) => Bun.spawnSync([
			process.execPath, '--no-install', join(root, 'tools/scripts/release/engine/prepare.script.ts'), '--json', ...flags,
		], { cwd: root });
		const ordinary = prepare('--dry-run');
		expect(ordinary.exitCode).toBe(1);
		expect(ordinary.stderr.toString()).toContain('pinned to v0.27.0');
		const draft = prepare('--repair-alpha-qualification', '--dry-run');
		expect(draft.exitCode, draft.stderr.toString()).toBe(0);
		expect(JSON.parse(draft.stdout.toString()).changes.find(({ component }: { component: string }) => component === 'php')?.to).toBe('0.10.7');
		expect(JSON.parse(readFileSync(join(root, statePath), 'utf8'))).toEqual(ledger);
		expect(prepare('--repair-alpha-qualification', '--prerelease=alpha').exitCode).toBe(1);
		const prepared = prepare('--repair-alpha-qualification');
		expect(prepared.exitCode, prepared.stderr.toString()).toBe(0);
		expect(JSON.parse(readFileSync(join(root, statePath), 'utf8'))).toMatchObject({
			alphaQualificationTarget: target,
			alphaQualificationRepair: { ...target, composerVersion: '0.10.7' },
		});
		expect(fixture.runGit(['tag', '--list', 'v0.28.0'])).toBe('');
	} finally {
		fixture.cleanup();
	}
}, 20_000);

test('alpha Git history uses reachable numeric counters and replay ignores untagged manifest counters', () => {
	const fixture = createFixture();
	try {
		const { root, baseline, registry } = fixture;
		const state = { versions: {}, adopted: {}, revision: '' };
		const alpha = { prerelease: 'alpha' } as const;
		const coreFile = join(root, 'core/src/lib.rs');
		git(['checkout', '--detach', baseline], root);
		writeFileSync(coreFile, readFileSync(coreFile, 'utf8').replace('input.to_string()', 'input.trim().to_owned()'));
		git(['commit', '-am', 'fix(core): normalize input'], root);
		const first = planRelease(registry, state, baseline, 'HEAD', policy, root, alpha);
		expect(first.project).toEqual({ currentVersion: '0.0.1', nextVersion: '0.1.0-alpha.1', stage: 'pre-alpha', prerelease: 'alpha' });
		expect(first.components.filter((component) => component.publish).map((component) => component.nextVersion))
			.toEqual(['0.1.1-alpha.1', '0.1.1-alpha.1']);
		expect(planRelease(registry, state, baseline, 'HEAD', policy, root, alpha)).toEqual(first);

		git(['tag', 'v0.1.0-alpha.10'], root);
		git(['tag', 'core/v0.1.1-alpha.10'], root);
		git(['tag', 'lib/v0.1.1-alpha.10'], root);
		git(['tag', 'v0.1.0-alpha.9', baseline], root);
		git(['tag', 'core/v0.1.1-alpha.9', baseline], root);
		git(['tag', 'v9.0.0-beta.1', fixture.target], root);
		git(['tag', 'v0.1.0-alpha.099'], root);
		const pending = resolveBaseline(state, 'HEAD', root, alpha);
		expect(pending.source).toBe('tag v0.1.0-alpha.10');
		expect(componentBaseline('core', 'HEAD', root, true).version).toBe('0.1.1-alpha.10');
		expect(resolveBaseline(state, 'HEAD', root).revision).toBe(baseline);
		expect(componentBaseline('core', 'HEAD', root).version).toBe('0.1.0');
		const unchanged = planRelease(registry, state, pending.revision, 'HEAD', policy, root, alpha);
		expect(unchanged.project.nextVersion).toBe('0.1.0-alpha.10');
		expect(unchanged.publishOrder).toEqual([]);

		writeFileSync(coreFile, readFileSync(coreFile, 'utf8').replace('input.trim()', 'input.trim_end()'));
		const cargo = join(root, 'core/Cargo.toml');
		writeFileSync(cargo, readFileSync(cargo, 'utf8').replace('"0.1.0"', '"0.1.1-alpha.999"'));
		git(['commit', '-am', 'fix(core): preserve leading whitespace'], root);
		const continued = planRelease(registry, state, pending.revision, 'HEAD', policy, root, alpha);
		expect(continued.project.nextVersion).toBe('0.1.0-alpha.11');
		expect(continued.components.find((component) => component.component === 'core')?.nextVersion).toBe('0.1.1-alpha.11');
		expect(planRelease(registry, state, pending.revision, 'HEAD', policy, root, alpha)).toEqual(continued);
		const ordinary = planRelease(registry, state, baseline, 'HEAD', policy, root);
		expect(ordinary.project.nextVersion).toBe('0.0.2');
		expect(ordinary.components.find((component) => component.component === 'core')?.nextVersion).toBe('0.1.1');

		writeFileSync(cargo, readFileSync(cargo, 'utf8').replace('"0.1.1-alpha.999"', '"0.1.1"'));
		writeFileSync(join(root, 'package.json'), '{"version":"0.1.0"}\n');
		git(['add', 'package.json'], root);
		git(['commit', '-am', 'test: carry the stable core version'], root);
		const stableCarried = planRelease(registry, state, pending.revision, 'HEAD', policy, root, alpha);
		expect(stableCarried.project.nextVersion).toBe('0.1.1-alpha.1');
		expect(stableCarried.components.find((component) => component.component === 'core')?.nextVersion).toBe('0.1.2-alpha.1');
	} finally {
		fixture.cleanup();
	}
}, 30_000);

test('pre-alpha prepare recovers only from the exact published annotated alpha ancestor', () => {
	const fixture = createFixture();
	const { root } = fixture;
	try {
		const enginePath = 'tools/scripts/release/engine';
		copyReleaseEngineFixture(root);
		const write = (file: string, value: unknown) => writeFileSync(join(root, file), JSON.stringify(value));
		const coreOnly = { ...fixture.registry, components: { core: fixture.registry.components.core } };
		write('releases/components.json', coreOnly);
		const fixturePolicy = JSON.parse(readFileSync(join(ROOT, 'releases/policy.json'), 'utf8'));
		fixturePolicy.versioning.lifecycleStage = 'pre-alpha';
		write('releases/policy.json', fixturePolicy);
		write('package.json', { version: '0.1.0-alpha.1' });
		git(['add', 'package.json', 'releases/policy.json', 'releases/components.json'], root);
		git(['commit', '-qm', 'test: prepare the historical rehearsal'], root);
		const alphaSource = git(['rev-parse', 'HEAD'], root).trim();
		const tag = 'v0.1.0-alpha.1';
		const ledger = (revision: string) => write('releases/state.json', {
			versions: { core: '0.1.0' }, published: {},
			lastRelease: { tag, revision, versions: { core: '0.1.0' } },
		});
		const prepare = () => Bun.spawnSync([process.execPath, '--no-install', join(root, enginePath, 'prepare.script.ts'), '--dry-run', '--json'], { cwd: root });
		const expectRejected = () => {
			const result = prepare();
			expect(result.exitCode).toBe(1);
			expect(result.stderr.toString()).toContain('package.json carries 0.1.0-alpha.1');
		};
		ledger(alphaSource);
		expectRejected();
		git(['tag', tag, alphaSource], root);
		expectRejected();
		git(['tag', '-d', tag], root);
		git(['tag', '-a', tag, fixture.baseline, '-m', 'wrong tagged version'], root);
		ledger(fixture.baseline);
		expectRejected();
		git(['tag', '-d', tag], root);
		const unrelated = git(['commit-tree', `${alphaSource}^{tree}`, '-p', fixture.baseline, '-m', 'unrelated alpha'], root).trim();
		git(['tag', '-a', tag, unrelated, '-m', 'unrelated alpha'], root);
		ledger(unrelated);
		expectRejected();
		git(['tag', '-d', tag], root);
		git(['tag', '-a', tag, alphaSource, '-m', 'published alpha'], root);
		ledger(alphaSource);
		git(['add', 'releases/state.json'], root);
		git(['commit', '-qm', 'test: record the historical release'], root);
		const before = git(['status', '--porcelain', '--untracked-files=no'], root);
		const result = prepare();
		expect(result.exitCode, result.stderr.toString() || result.stdout.toString()).toBe(0);
		expect(JSON.parse(result.stdout.toString())).toMatchObject({
			dryRun: true, project: { currentVersion: '0.0.1', nextVersion: '0.1.0', stage: 'pre-alpha' },
		});
		expect(git(['status', '--porcelain', '--untracked-files=no'], root)).toBe(before);
	} finally {
		fixture.cleanup();
	}
}, 30_000);

test('only an explicit plan CLI option previews alpha or beta and projects to Python', () => {
	const fixture = createFixture();
	try {
		const enginePath = 'tools/scripts/release/engine';
		copyReleaseEngineFixture(fixture.root);
		const coreOnly = { ...fixture.registry, components: { core: fixture.registry.components.core } };
		writeFileSync(join(fixture.root, 'releases/components.json'), JSON.stringify(coreOnly));
		git(['commit', '-am', 'test: plan a core-only candidate'], fixture.root);
		const initialHead = git(['rev-parse', 'HEAD'], fixture.root);
		const policyPath = join(fixture.root, 'releases/policy.json');
		const fixturePolicy = JSON.parse(readFileSync(join(ROOT, 'releases/policy.json'), 'utf8'));
		const run = (...args: string[]) => Bun.spawnSync([process.execPath, '--no-install', join(fixture.root, enginePath, 'plan.script.ts'), '--json', ...args], { cwd: fixture.root });
		writeFileSync(policyPath, JSON.stringify(fixturePolicy));
		const ordinary = run();
		expect(ordinary.exitCode, ordinary.stderr.toString() || ordinary.stdout.toString()).toBe(0);
		expect((JSON.parse(ordinary.stdout.toString()) as ReleasePlan).project).toEqual({ currentVersion: '0.0.1', nextVersion: '0.1.0', stage: 'pre-alpha' });
		const alpha = run('--prerelease=alpha');
		expect(alpha.exitCode, alpha.stderr.toString() || alpha.stdout.toString()).toBe(0);
		const alphaPlan = JSON.parse(alpha.stdout.toString()) as ReleasePlan;
		expect(alphaPlan.project.stage).toBe('pre-alpha');
		expect(formatPep440Version(parseVersion(alphaPlan.project.nextVersion))).toBe('0.1.0a1');
		expect(run('--prerelease=beta').exitCode).toBe(1);
		expect(git(['rev-parse', 'HEAD'], fixture.root)).toBe(initialHead);
		expect(git(['tag', '--list', '*-alpha.*', '*-beta.*'], fixture.root).trim()).toBe('');
		for (const args of [['--prerelease'], ['--prerelease=rc'], ['--prerelease=alpha', '--prerelease=alpha']]) {
			const invalid = run(...args);
			expect(invalid.exitCode).toBe(1);
			expect(invalid.stderr.toString()).toContain('Use exactly one --prerelease');
		}
		fixturePolicy.versioning.lifecycleStage = 'alpha';
		writeFileSync(policyPath, JSON.stringify(fixturePolicy));
		expect(run('--prerelease=beta').exitCode).toBe(1);
		git(['add', 'releases/policy.json'], fixture.root);
		git(['commit', '-m', 'test: record the alpha lifecycle'], fixture.root);
		git(['tag', 'v0.1.0-alpha.1'], fixture.root);
		const head = git(['rev-parse', 'HEAD'], fixture.root);
		const beta = run('--prerelease=beta');
		expect(beta.exitCode, beta.stderr.toString() || beta.stdout.toString()).toBe(0);
		const betaPlan = JSON.parse(beta.stdout.toString()) as ReleasePlan;
		expect(betaPlan.project.stage).toBe('alpha');
		expect(formatPep440Version(parseVersion(betaPlan.project.nextVersion))).toBe('0.2.0b1');
		expect(git(['rev-parse', 'HEAD'], fixture.root)).toBe(head);
		expect(git(['tag', '--list', '*-alpha.*', '*-beta.*'], fixture.root).trim()).toBe('v0.1.0-alpha.1');
	} finally {
		fixture.cleanup();
	}
}, 30_000);

test('project feature commits and lifecycle transitions advance the minor without retagging unchanged components', () => {
	const state = { versions: {}, adopted: {}, revision: '' };
	git(['checkout', '--detach', fx.baseline], fx.root);
	git(['commit', '--allow-empty', '-m', 'feat(preview): add accessible controls'], fx.root);
	const featureTarget = resolveRevision('HEAD', fx.root);
	const feature = planRelease(fx.registry, state, fx.baseline, featureTarget, {
		...policy, projectMinorForFeatures: true,
	}, fx.root);
	expect(feature.project.nextVersion).toBe('0.1.0');

	const alpha = planRelease(fx.registry, state, fx.baseline, fx.baseline, {
		...policy, lifecycleStage: 'alpha',
	}, fx.root);
	expect(alpha.project).toEqual({ currentVersion: '0.0.1', nextVersion: '0.1.0', stage: 'alpha' });
	expect(alpha.publishOrder).toEqual([]);
	const prematurelyProduction = planRelease(fx.registry, state, fx.baseline, fx.baseline, {
		...policy, lifecycleStage: 'production',
	}, fx.root);
	expect(prematurelyProduction.blockers).toContain('Invalid release progression from pre-alpha to production');
});

test('a tagged beta plans the shared first production major even if the ledger has not caught up', () => {
	const state = { versions: {}, adopted: {}, revision: '' };
	const untagged = resolveRevision('HEAD', fx.root);
	git(['checkout', '--detach', fx.baseline], fx.root);
	try {
		const dir = join(fx.root, 'releases');
		mkdirSync(dir, { recursive: true });
		writeFileSync(join(dir, 'policy.json'), JSON.stringify({ versioning: { lifecycleStage: 'beta' } }));
		git(['add', 'releases/policy.json'], fx.root);
		git(['commit', '-m', 'test: publish a beta baseline'], fx.root);
		git(['tag', 'v0.2.0'], fx.root);
		const production = planRelease(fx.registry, state, 'HEAD', 'HEAD', {
			...policy, lifecycleStage: 'production',
		}, fx.root);
		expect(production.blockers).toEqual([]);
		expect(production.project.nextVersion).toBe('1.0.0');
		const releases = production.components.filter((component) => component.publish);
		expect(releases.map((component) => component.component)).toEqual(production.publishOrder);
		expect(releases.length).toBeGreaterThan(1);
		expect(releases.every((component) => component.nextVersion === '1.0.0')).toBe(true);
	} finally {
		git(['checkout', '--detach', untagged], fx.root);
		git(['tag', '-d', 'v0.2.0'], fx.root);
	}
});

test('shared production inputs change only the fingerprints and releases of their consumers', () => {
	const fixture = createFixture();
	try {
		git(['checkout', '--detach', fixture.baseline], fixture.root);
		const resolver = 'libs/native/platform-package.service.ts';
		const guide = 'libs/native/docs/resolver.md';
		mkdirSync(join(fixture.root, 'libs/native/docs'), { recursive: true });
		writeFileSync(join(fixture.root, resolver), "export const selection = 'linux-x64';\n");
		const packagedAsset = 'libs/native/dispatch.table';
		writeFileSync(join(fixture.root, packagedAsset), 'linux-x64\n');
		writeFileSync(join(fixture.root, 'bindings/lib/src/index.ts'), [
			"import { selection } from '../../../libs/native/platform-package.service.ts';",
			"export function render(input: string): string { return `${selection}:${input}`; }",
		].join('\n'));
		writeFileSync(join(fixture.root, guide), '# How to select a native package\n');
		const preview = { ...registry.components.preview!, productionInputs: undefined };
		mkdirSync(join(fixture.root, preview.path), { recursive: true });
		writeFileSync(join(fixture.root, preview.path, 'view.ts'), "export { render } from '../../bindings/lib/src/index.ts';\n");
		const historic: Registry = {
			...fixture.registry,
			components: { ...fixture.registry.components, preview },
		};
		const writeRegistry = (value: Registry) =>
			writeFileSync(join(fixture.root, 'releases/components.json'), JSON.stringify(value));
		writeRegistry(historic);
		writeFileSync(join(fixture.root, 'releases/state.json'), JSON.stringify({ versions: { preview: '0.1.0' } }));
		git(['add', '.'], fixture.root);
		git(['commit', '-m', 'fixture: publish a bundle with a shared resolver'], fixture.root);
		const baseline = resolveRevision('HEAD', fixture.root);
		git(['tag', '-f', FIXTURE_COMPONENT_TAGS.lib!], fixture.root);
		git(['tag', 'preview/v0.1.0'], fixture.root);

		const lib: ComponentDef = {
			...fixture.registry.components.lib!,
			productionInputs: ['libs/native', resolver],
		};
		const previewWithInputs = { ...preview, productionInputs: ['bindings/lib/src', resolver] };
		const tracked: Registry = {
			...fixture.registry,
			components: { ...fixture.registry.components, lib, preview: previewWithInputs },
		};
		writeRegistry(tracked);
		git(['add', 'releases/components.json'], fixture.root);
		git(['commit', '-m', 'fixture: declare existing bundle inputs'], fixture.root);
		const declared = resolveRevision('HEAD', fixture.root);
		const state = { versions: {}, adopted: {}, revision: '' };
		expect(loadRegistry(fixture.root).components.lib?.productionInputs).toEqual(['libs/native', resolver]);
		expect(planRelease(tracked, state, baseline, declared, policy, fixture.root).publishOrder).toEqual([]);

		writeFileSync(join(fixture.root, guide), '# Updated resolver documentation\n');
		git(['add', guide], fixture.root);
		git(['commit', '-m', 'docs: explain native selection'], fixture.root);
		const docs = resolveRevision('HEAD', fixture.root);
		const core = fixture.registry.components.core!;
		expect(planRelease(tracked, state, baseline, docs, policy, fixture.root).publishOrder).toEqual([]);

		const spec = 'libs/native/platform-package.service.spec.ts';
		writeFileSync(join(fixture.root, spec), "import { selection } from './platform-package.service.ts';\n");
		git(['add', spec], fixture.root);
		git(['commit', '-m', 'test: cover native package selection'], fixture.root);
		const tests = resolveRevision('HEAD', fixture.root);
		expect(planRelease(tracked, state, baseline, tests, policy, fixture.root).publishOrder).toEqual([]);

		writeFileSync(join(fixture.root, resolver), "export const selection = 'linux-arm64';\n");
		git(['add', resolver], fixture.root);
		git(['commit', '-m', 'fix: select the correct native package'], fixture.root);
		const changed = resolveRevision('HEAD', fixture.root);
		expect(git(['diff', '--name-only', tests, changed], fixture.root).trim()).toBe(resolver);
		for (const fingerprint of [implementationHash, buildInputHash, packageHash]) {
			for (const consumer of [lib, previewWithInputs]) {
				const docsHash = fingerprint(docs, consumer, fixture.root);
				expect(docsHash).toBe(fingerprint(declared, consumer, fixture.root));
				expect(fingerprint(tests, consumer, fixture.root)).toBe(docsHash);
				expect(fingerprint(changed, consumer, fixture.root)).not.toBe(docsHash);
			}
			expect(fingerprint(changed, core, fixture.root)).toBe(fingerprint(docs, core, fixture.root));
		}
		expect(packageHash(changed, lib, fixture.root)).toBe(
			packageHash(changed, { ...lib, productionInputs: ['libs/native'] }, fixture.root),
		);
		expect(dependenciesHash(changed, lib, fixture.root)).toBe(dependenciesHash(docs, lib, fixture.root));
		const plan = planRelease(tracked, state, baseline, changed, policy, fixture.root);
		expect(plan.publishOrder).toEqual(['lib', 'preview']);
		for (const id of plan.publishOrder) {
			expect(plan.components.find(({ component }) => component === id)).toMatchObject({
				bump: 'patch', nextVersion: '0.1.1',
			});
		}

		writeFileSync(join(fixture.root, packagedAsset), 'linux-arm64\n');
		git(['add', packagedAsset], fixture.root);
		git(['commit', '-m', 'fixture: update shared dispatch asset'], fixture.root);
		const assetChange = resolveRevision('HEAD', fixture.root);
		expect(buildInputHash(assetChange, lib, fixture.root)).not.toBe(buildInputHash(changed, lib, fixture.root));
		expect(buildInputHash(assetChange, previewWithInputs, fixture.root)).toBe(buildInputHash(changed, previewWithInputs, fixture.root));
	} finally {
		fixture.cleanup();
	}
}, 30_000);

test('Docs and MCP receive independent first Git releases and only changed apps move afterwards', () => {
	const fixture = createFixture();
	try {
		const ids = ['docs', 'external-mcp'];
		const apps: Registry = {
			schemaVersion: 1,
			components: Object.fromEntries(ids.map((id) => [id, { ...registry.components[id]!, dependsOn: [] }])),
		};
		const state = { versions: {}, adopted: {}, revision: '' };
		const plan = () => planRelease(apps, state, fixture.baseline, 'HEAD', policy, fixture.root);
		const first = plan();
		const versions = Object.fromEntries(first.components.map(({ component, nextVersion }) => [component, nextVersion]));
		expect(versions).toEqual({ docs: '0.1.0', 'external-mcp': '0.1.0' });
		expect(planTags('0.2.0', versions, {}, apps).map(({ tag }) => tag).sort())
			.toEqual(['docs/v0.1.0', 'external-mcp/v0.1.0', 'v0.2.0']);
		expect(loadRegistryAt(fixture.baseline, fixture.root)?.components.docs).toBeUndefined();

		writeFileSync(join(fixture.root, 'releases/components.json'), JSON.stringify(apps));
		writeFileSync(join(fixture.root, 'releases/state.json'), JSON.stringify({ versions }));
		const commit = (subject: string) => {
			git(['add', '.'], fixture.root);
			git(['commit', '-m', subject], fixture.root);
		};
		commit('fixture: release private applications');
		for (const id of ids) git(['tag', `${id}/v${versions[id]}`], fixture.root);
		for (const path of ['apps/docs/tests/unit.spec.ts', 'apps/docs/CHANGELOG.md', 'docs/guide.ts']) {
			mkdirSync(dirname(join(fixture.root, path)), { recursive: true });
			writeFileSync(join(fixture.root, path), 'fixture');
		}
		commit('fixture: change tests, changelog and repository documentation');
		expect(plan().publishOrder).toEqual([]);
		for (const id of ids) {
			const directory = join(fixture.root, 'apps', id, 'src');
			mkdirSync(directory, { recursive: true });
			writeFileSync(join(directory, 'server.script.ts'), 'export const content = true;');
			commit(`fix: change ${id} runtime`);
			const next = plan();
			expect(next.publishOrder).toEqual([id]);
			expect(next.components.find((entry) => entry.component === id)).toMatchObject({
				registry: null, baselineTag: `${id}/v0.1.0`, nextVersion: '0.1.1',
			});
			git(['tag', `${id}/v0.1.1`], fixture.root);
		}
	} finally {
		fixture.cleanup();
	}
}, 30_000);

test('Preview receives an independent Git release and later a patch without a registry', () => {
	const fixture = createFixture();
	try {
		const preview = { ...registry.components.preview!, dependsOn: [], contract: undefined };
		const previewRegistry: Registry = { schemaVersion: 1, components: { preview } };
		const state = { versions: {}, adopted: {}, revision: '' };
		const first = planRelease(previewRegistry, state, fixture.baseline, fixture.target, policy, fixture.root);
		expect(first.components[0]).toMatchObject({
			component: 'preview', registry: null, baselineTag: '', nextVersion: '0.1.0', publish: true,
		});
		expect(planTags('0.12.0', { preview: '0.1.0' }, {}, previewRegistry).map(({ tag }) => tag))
			.toEqual(['v0.12.0', 'preview/v0.1.0']);

		mkdirSync(join(fixture.root, 'releases'), { recursive: true });
		writeFileSync(join(fixture.root, 'releases/state.json'), JSON.stringify({ versions: { preview: '0.1.0' } }));
		git(['add', 'releases/state.json'], fixture.root);
		git(['commit', '-m', 'Prepare Preview'], fixture.root);
		expect(planRelease(previewRegistry, state, fixture.baseline, 'HEAD', policy, fixture.root).components[0]?.nextVersion).toBe('0.1.0');
		git(['tag', 'preview/v0.1.0'], fixture.root);
		mkdirSync(join(fixture.root, 'apps/preview'), { recursive: true });
		writeFileSync(join(fixture.root, 'apps/preview/view.ts'), 'export const pageCount = 1;\n');
		git(['add', 'apps/preview'], fixture.root);
		git(['commit', '-m', 'Fix Preview behavior'], fixture.root);
		const next = planRelease(previewRegistry, state, fixture.baseline, 'HEAD', policy, fixture.root);
		expect(next.components[0]).toMatchObject({
			baselineTag: 'preview/v0.1.0', currentVersion: '0.1.0', nextVersion: '0.1.1', publish: true,
		});
	} finally {
		fixture.cleanup();
	}
});

test('prepare and record a Preview Git release without writing registry state', () => {
	const fixture = createFixture();
	try {
		const enginePath = 'tools/scripts/release/engine';
		copyReleaseEngineFixture(fixture.root);
		const write = (file: string, value: unknown) => writeFileSync(join(fixture.root, file), JSON.stringify(value));
		const preview = { ...registry.components.preview!, dependsOn: [], contract: undefined };
		write('releases/components.json', { schemaVersion: 1, components: { preview } });
		const fixturePolicy = JSON.parse(readFileSync(join(ROOT, 'releases/policy.json'), 'utf8'));
		fixturePolicy.versioning.lifecycleStage = 'pre-alpha';
		write('releases/policy.json', fixturePolicy);
		write('releases/state.json', { versions: {}, published: {} });
		const rootManifest = (version: string, renderer = '^1', unrelated = '^1') =>
			write('package.json', { version, catalog: { renderer, unrelated }, workspaces: [preview.path] });
		const workspaceLock = (unrelatedVersion = '1.0.0') => write('bun.lock', {
			lockfileVersion: 2,
			workspaces: { [preview.path]: { name: '@fixture/preview', dependencies: { renderer: 'catalog:' } } },
			packages: {
				renderer: ['renderer@1.2.0', '', {}, 'renderer-integrity'],
				unrelated: [`unrelated@${unrelatedVersion}`, '', {}, 'unrelated-integrity'],
			},
		});
		rootManifest(fixture.projectTag.slice(1));
		workspaceLock();
		writeFileSync(join(fixture.root, 'CHANGELOG.md'), '# Releases\n\n## [Unreleased]\n');
		const previewRoot = join(fixture.root, preview.path);
		mkdirSync(previewRoot, { recursive: true });
		write(`${preview.path}/package.json`, { name: '@fixture/preview', dependencies: { renderer: 'catalog:' } });
		const previewView = join(previewRoot, 'view.ts');
		const previewVersion = join(previewRoot, 'src/server/version.constant.ts');
		writeFileSync(previewView, 'export const pageCount = 1;\n');
		git(['add', 'releases', 'package.json', 'bun.lock', 'CHANGELOG.md', preview.path], fixture.root);
		git(['commit', '-m', 'feat(preview): add workspace view'], fixture.root);

		const run = (script: string, ...args: string[]) => {
			const result = Bun.spawnSync([process.execPath, '--no-install', join(fixture.root, enginePath, script), ...args], { cwd: fixture.root });
			if (result.exitCode !== 0) throw new Error(result.stderr.toString());
			return result.stdout.toString();
		};
		run('prepare.script.ts');
		expect(existsSync(join(fixture.root, 'product', 'yampdf', 'bindings', 'ts'))).toBeFalse();
		const ledgerPath = join(fixture.root, 'releases/state.json');
		const prepared = readFileSync(ledgerPath, 'utf8');
		const rootChangelogPath = join(fixture.root, 'CHANGELOG.md');
		const rootChangelog = readFileSync(rootChangelogPath, 'utf8');
		const notes = readFileSync(join(fixture.root, preview.path, 'CHANGELOG.md'), 'utf8');
		const versionSource = readFileSync(previewVersion, 'utf8');
		expect(versionSource).toContain('PREVIEW_VERSION = "0.1.0"');
		expect(notes).toContain('## 0.1.0');
		expect(notes).toContain('Add workspace view');
		expect(JSON.parse(prepared)).toMatchObject({ versions: { preview: '0.1.0' }, published: {} });
		git(['add', 'releases', 'package.json', 'CHANGELOG.md', preview.path], fixture.root);
		git(['commit', '-m', 'chore(release): prepare fixture'], fixture.root);
		writeFileSync(previewView, 'export const pageCount = 2;\n');
		git(['add', preview.path], fixture.root);
		git(['commit', '-m', 'fix(preview): preserve another workspace behavior'], fixture.root);
		run('prepare.script.ts');
		expect(readFileSync(ledgerPath, 'utf8')).toBe(prepared);
		expect(readFileSync(previewVersion, 'utf8')).toBe(versionSource);
		const refreshedRootChangelog = readFileSync(rootChangelogPath, 'utf8');
		const refreshedComponentNotes = readFileSync(join(fixture.root, preview.path, 'CHANGELOG.md'), 'utf8');
		expect(refreshedRootChangelog).toContain('- Preserve another workspace behavior');
		expect(refreshedRootChangelog).toContain('## [0.1.0] - ');
		expect(refreshedComponentNotes).toContain('Preserve another workspace behavior');
		expect(refreshedComponentNotes).not.toBe(notes);
		git(['tag', 'v0.1.0'], fixture.root);
		git(['tag', 'preview/v0.1.0'], fixture.root);
		const frozenRootChangelog = readFileSync(rootChangelogPath, 'utf8');
		const frozenComponentNotes = readFileSync(join(fixture.root, preview.path, 'CHANGELOG.md'), 'utf8');
		run('prepare.script.ts');
		expect(readFileSync(rootChangelogPath, 'utf8')).toBe(frozenRootChangelog);
		expect(readFileSync(join(fixture.root, preview.path, 'CHANGELOG.md'), 'utf8')).toBe(frozenComponentNotes);
		const section = (text: string, marker: string) => {
			const start = text.indexOf(marker);
			const next = text.indexOf('\n## ', start + marker.length);
			return text.slice(start, next < 0 ? text.length : next);
		};
		const frozenProjectSection = section(frozenRootChangelog, '## [0.1.0] - ');
		const frozenComponentSection = section(frozenComponentNotes, '## 0.1.0 - ');
		writeFileSync(previewView, 'export const pageCount = 3;\n');
		git(['add', preview.path], fixture.root);
		git(['commit', '-m', 'fix(preview): add post-tag candidate fix'], fixture.root);
		run('prepare.script.ts');
		expect(readFileSync(rootChangelogPath, 'utf8')).toContain(frozenProjectSection);
		expect(readFileSync(join(fixture.root, preview.path, 'CHANGELOG.md'), 'utf8')).toContain(frozenComponentSection);

		const revision = resolveRevision('HEAD', fixture.root);
		const componentRevision = resolveRevision('preview/v0.1.0', fixture.root);
		const tag = `v${JSON.parse(readFileSync(join(fixture.root, 'package.json'), 'utf8')).version}`;
		const tags = planTags(tag.slice(1), JSON.parse(readFileSync(ledgerPath, 'utf8')).versions, {}, loadRegistry(fixture.root));
		for (const componentTag of tags) git(['tag', componentTag.tag], fixture.root);
		git(['update-ref', 'refs/remotes/origin/main', revision], fixture.root);
		run('record.script.ts', `--revision=${revision}`, `--tag=${tag}`);
		const recorded = readFileSync(ledgerPath, 'utf8');
		expect(JSON.parse(recorded)).toMatchObject({
			lastRelease: { tag, revision, versions: { preview: '0.1.0' } },
			published: {},
			components: { preview: { releasedVersion: '0.1.0', releasedCommit: componentRevision, publishedVersion: null } },
		});
		run('record.script.ts', `--revision=${revision}`, `--tag=${tag}`);
		expect(readFileSync(ledgerPath, 'utf8')).toBe(recorded);
		expect(JSON.parse(run('prepare.script.ts', '--dry-run', '--json')).changes).toEqual([]);

		rootManifest(tag.slice(1), '^1', '^2');
		workspaceLock('2.0.0');
		git(['add', 'package.json', 'bun.lock'], fixture.root);
		git(['commit', '-m', 'fix(deps): change an unrelated root dependency'], fixture.root);
		expect(JSON.parse(run('prepare.script.ts', '--dry-run', '--json')).changes).toEqual([]);

		rootManifest(tag.slice(1), '~1.2.0', '^2');
		git(['add', 'package.json'], fixture.root);
		git(['commit', '-m', 'fix(deps): tighten the consumed renderer range'], fixture.root);
		expect(git(['tag', '--list', 'preview/v0.1.1'], fixture.root).trim()).toBe('preview/v0.1.1');
		expect(JSON.parse(run('prepare.script.ts', '--json')).changes).toEqual([
			{ component: 'preview', from: '0.1.0', to: '0.1.2', registry: null },
		]);
		const componentNotes = join(fixture.root, preview.path, 'CHANGELOG.md');
		const workspaceNotes = readFileSync(componentNotes, 'utf8');
		expect(workspaceNotes).toContain('## 0.1.2 - ');
		expect(workspaceNotes).toContain('Changed production dependency requirements or locked versions.');
		expect(workspaceNotes).not.toContain('Change an unrelated root dependency');
		const candidate = readFileSync(ledgerPath, 'utf8');
		git(['add', 'releases', 'package.json', 'CHANGELOG.md', preview.path], fixture.root);
		git(['commit', '-m', 'chore(release): prepare the dependency-only candidate'], fixture.root);
		expect(JSON.parse(run('prepare.script.ts', '--json')).changes).toEqual([]);
		expect(readFileSync(componentNotes, 'utf8')).toBe(workspaceNotes);
		expect(readFileSync(ledgerPath, 'utf8')).toBe(candidate);
	} finally {
		fixture.cleanup();
	}
}, 30_000);
