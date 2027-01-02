#!/usr/bin/env bun
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { copyReleaseEngineFixture } from './fixture.helper.ts';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, test } from 'bun:test';
import { buildReleaseNotes } from '../release-notes.service.ts';
import { loadTargetRegistry, ROOT, type ComponentDef } from '../registry.helper.ts';
import { planTags, verifyPlannedTags, writeVerifiedTags } from '../tag.script.ts';
import { publishExistingTags } from '../publish.script.ts';
import { assertNpmOnlyProjectTag, NPM_ONLY_TAG_MARKER } from '../release-registry-scope.service.ts';
import type { CommandRunner } from '../../release.script.ts';
import { adoptedCoreVersionAtRelease } from '../php-worker-adoption.service.ts';

const roots: string[] = [];

function git(root: string, args: string[]): string {
	const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
	if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stderr}`);
	return (result.stdout ?? '').trim();
}

function write(root: string, path: string, text: string): void {
	const absolute = join(root, path);
	mkdirSync(dirname(absolute), { recursive: true });
	writeFileSync(absolute, text);
}

function fixture(omitComponentHeading = false, omitProjectHeading = false): { root: string; revision: string } {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-release-notes-'));
	roots.push(root);
	git(root, ['init', '-q', '-b', 'main']);
	git(root, ['config', 'user.email', 'fixture@yampdf.invalid']);
	git(root, ['config', 'user.name', 'YamPdf Fixture']);
	git(root, ['config', 'commit.gpgsign', 'false']);
	write(root, 'package.json', '{"version":"0.9.0"}\n');
	write(root, 'releases/components.json', `${JSON.stringify({ schemaVersion: 1, components: {
		core: {
			title: 'YamPdf Core', path: 'core', kind: 'rust', registry: null,
			manifest: 'core/Cargo.toml', versionField: 'package.version', tagPrefix: 'core/v',
			dependsOn: [], publishable: true, publicApi: [], validations: [],
		},
	} }, null, 2)}\n`);
	write(root, 'releases/state.json', '{"versions":{"core":"0.1.0"},"published":{}}\n');
	write(root, 'core/Cargo.toml', '[package]\nname = "fixture-core"\nversion = "0.1.0"\n');
	write(root, 'core/README.md', 'Fixture readme.\n');
	write(root, 'core/CHANGELOG.md', '# Core\n\n## 0.1.0 - 2026-01-01\n\nInitial release.\n');
	write(root, 'CHANGELOG.md', '# Changelog\n\n## [Unreleased]\n\n## [0.9.0] - 2026-01-01\n\nOld project release.\n');
	git(root, ['add', '-A']);
	git(root, ['commit', '-q', '-m', 'chore(release): fixture baseline']);
	const baseline = git(root, ['rev-parse', 'HEAD']);
	git(root, ['tag', 'v0.9.0', baseline]);
	git(root, ['tag', 'core/v0.1.0', baseline]);

	write(root, 'package.json', '{"version":"1.0.0"}\n');
	write(root, 'releases/state.json', '{"versions":{"core":"0.2.0"},"published":{}}\n');
	write(root, 'core/Cargo.toml', '[package]\nname = "fixture-core"\nversion = "0.2.0"\n');
	write(root, 'core/README.md', 'Safer fixture engine.\n');
	write(root, 'CHANGELOG.md', omitProjectHeading
		? '# Changelog\n\n## [Unreleased]\n\n## [0.9.0] - 2026-01-01\n\nOld project release.\n'
		: '# Changelog\n\n## [Unreleased]\n\n## [1.0.0] - 2026-02-01\n\n### Added\n\n- Ship the core [changelog](core/CHANGELOG.md).\n- Visit [the upstream page](https://example.test/guide).\n\n```md\n[example](core/CHANGELOG.md)\n```\n\n## [0.9.0] - 2026-01-01\n\nOld project release.\n');
	const componentChangelog = omitComponentHeading
		? '# Core\n\n## 0.1.0 - 2026-01-01\n\nInitial release.\n'
		: '# Core\n\n## 0.2.0 - 2026-02-01\n\n### Fixed\n\n- Keep the [engine guide](README.md) current.\n\n## 0.1.0 - 2026-01-01\n\nInitial release.\n';
	write(root, 'core/CHANGELOG.md', componentChangelog);
	git(root, ['add', '-A']);
	git(root, ['commit', '-q', '-m', 'feat(core): add safer engine']);
	return { root, revision: git(root, ['rev-parse', 'HEAD']) };
}

afterEach(() => {
	for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

test('release recording retains then advances the core pinned by each verified PHP worker release', () => {
	const fx = fixture();
	try {
		const root = fx.root;
		const base = git(root, ['rev-parse', 'v0.9.0^{commit}']);
		git(root, ['tag', '--delete', 'v0.9.0']);
		git(root, ['tag', '--annotate', 'v0.9.0', base, '--message=fixture released project']);
		git(root, ['update-ref', 'refs/remotes/origin/main', base]);
		const core = loadTargetRegistry(base, root).components.core!;
		const php: ComponentDef = {
			title: 'YamPdf PHP binding', path: 'bindings/php', kind: 'php', registry: 'packagist',
			manifest: 'bindings/php/composer.json', versionField: 'version', tagPrefix: 'php/v',
			dependsOn: ['core'], publishable: true,
			publicApi: ['bindings/php/src/Client.php', 'bindings/php/src/functions.php'], validations: [],
		};
		const assets = JSON.parse(readFileSync(join(ROOT, 'product/yampdf/bindings/php/src/worker-assets.json'), 'utf8')) as Record<string, unknown>;
		const manifest = (tag: string, revision: string, coreVersion: string) =>
			`${JSON.stringify({ ...assets, releaseTag: tag, revision, coreVersion }, null, 2)}\n`;
		const state = (projectTag: string, revision: string, coreVersion: string, phpVersion: string) => ({
			versions: { core: coreVersion, php: phpVersion }, published: {},
			lastRelease: { tag: projectTag, revision, versions: { core: coreVersion, php: phpVersion } },
			components: { core: { releasedVersion: coreVersion }, php: { releasedVersion: phpVersion, adoptedCoreVersion: coreVersion } },
		});
		const writeRegistry = () => write(root, 'releases/components.json', `${JSON.stringify({
			schemaVersion: 1, components: { core, php },
		}, null, 2)}\n`);
		writeRegistry();
		write(root, 'releases/state.json', `${JSON.stringify(state('v0.9.0', base, '0.1.0', '0.0.0'), null, 2)}\n`);
		write(root, 'core/Cargo.toml', '[package]\nname = "fixture-core"\nversion = "0.2.0"\n');
		write(root, 'core/README.md', 'Fixture core v0.2.0.\n');
		write(root, 'package.json', '{"version":"1.0.0"}\n');
		write(root, 'bindings/php/composer.json', '{"name":"fixture/php","version":"0.1.0","extra":{"yampdf-core":">=0.1.0 <1.0.0"}}\n');
		write(root, 'bindings/php/src/Client.php', '<?php class Client { public function render(): string { return ""; } }\n');
		write(root, 'bindings/php/src/functions.php', '<?php function render(): string { return ""; }\n');
		write(root, 'bindings/php/src/VersionConstant.php', '<?php final class VersionConstant { public const CORE_VERSION = "0.1.0"; }\n');
		write(root, 'bindings/php/src/worker-assets.json', manifest('v0.9.0', base, '0.1.0'));
		const releaseOne = git(root, ['rev-parse', 'HEAD']);
		git(root, ['add', '-A']);
		git(root, ['commit', '-qm', 'fix(php): add worker provisioning']);
		const releaseOneCommit = git(root, ['rev-parse', 'HEAD']);
		git(root, ['tag', '--annotate', 'v1.0.0', releaseOneCommit, '--message=fixture project']);
		git(root, ['tag', '--annotate', 'core/v0.2.0', releaseOneCommit, '--message=fixture core']);
		git(root, ['tag', '--annotate', 'php/v0.1.0', releaseOneCommit, '--message=fixture php']);
		git(root, ['update-ref', 'refs/remotes/origin/main', releaseOneCommit]);

		const enginePath = 'tools/scripts/release/engine';
		copyReleaseEngineFixture(root);
		const record = (revision: string, tag: string) => Bun.spawnSync([
			process.execPath, '--no-install', join(root, enginePath, 'record.script.ts'), `--revision=${revision}`, `--tag=${tag}`,
		], { cwd: root });
		const firstRecord = record(releaseOneCommit, 'v1.0.0');
		expect(firstRecord.exitCode, firstRecord.stderr.toString() || firstRecord.stdout.toString()).toBe(0);
		let recorded = JSON.parse(readFileSync(join(root, 'releases/state.json'), 'utf8')) as { components: Record<string, { adoptedCoreVersion?: string }> };
		expect(recorded.components.php?.adoptedCoreVersion).toBe('0.1.0');

		write(root, 'package.json', '{"version":"1.1.0"}\n');
		write(root, 'releases/state.json', `${JSON.stringify(state('v1.0.0', releaseOneCommit, '0.2.0', '0.1.0'), null, 2)}\n`);
		write(root, 'core/Cargo.toml', '[package]\nname = "fixture-core"\nversion = "0.3.0"\n');
		write(root, 'core/README.md', 'Fixture core v0.3.0.\n');
		write(root, 'bindings/php/composer.json', '{"name":"fixture/php","version":"0.2.0","extra":{"yampdf-core":">=0.1.0 <1.0.0"}}\n');
		write(root, 'bindings/php/src/VersionConstant.php', '<?php final class VersionConstant { public const CORE_VERSION = "0.2.0"; }\n');
		write(root, 'bindings/php/src/worker-assets.json', manifest('v1.0.0', releaseOneCommit, '0.2.0'));
		git(root, ['add', '-A']);
		git(root, ['commit', '-qm', 'fix(php): adopt released worker']);
		const releaseTwo = git(root, ['rev-parse', 'HEAD']);
		git(root, ['tag', '--annotate', 'v1.1.0', releaseTwo, '--message=fixture project']);
		git(root, ['tag', '--annotate', 'core/v0.3.0', releaseTwo, '--message=fixture core']);
		git(root, ['tag', '--annotate', 'php/v0.2.0', releaseTwo, '--message=fixture php']);
		git(root, ['update-ref', 'refs/remotes/origin/main', releaseTwo]);
		const secondRecord = record(releaseTwo, 'v1.1.0');
		expect(secondRecord.exitCode, secondRecord.stderr.toString() || secondRecord.stdout.toString()).toBe(0);
		recorded = JSON.parse(readFileSync(join(root, 'releases/state.json'), 'utf8')) as { components: Record<string, { adoptedCoreVersion?: string }> };
		expect(recorded.components.php?.adoptedCoreVersion).toBe('0.2.0');
		const mismatched = git(root, ['rev-parse', 'HEAD']);
		write(root, 'bindings/php/src/VersionConstant.php', '<?php final class VersionConstant { public const CORE_VERSION = "0.9.0"; }\n');
		git(root, ['add', '-A']);
		git(root, ['commit', '-qm', 'test: introduce a generated pin mismatch']);
		expect(() => adoptedCoreVersionAtRelease('php', php, git(root, ['rev-parse', 'HEAD']), root)).toThrow('does not match');
		expect(mismatched).not.toBe('');
	} finally {
		// fixture() registers this root with the suite's afterEach cleanup.
	}
});

describe('buildReleaseNotes', () => {
	test('uses exact candidate sections, links the release matrix, and writes the same annotation body', () => {
		const fx = fixture();
		const notes = buildReleaseNotes({ root: fx.root, revision: fx.revision, repositoryUrl: 'https://github.com/example/yampdf' });
		expect(notes.project.body).toContain('Ship the core [changelog](https://github.com/example/yampdf/blob/');
		expect(notes.project.body).toContain(`/blob/${fx.revision}/core/CHANGELOG.md`);
		expect(notes.project.body).toContain('https://example.test/guide');
		expect(notes.project.body).toContain('[core/v0.2.0](https://github.com/example/yampdf/releases/tag/core/v0.2.0)');
		expect(notes.project.body).not.toContain('Old project release.');
		expect(notes.project.body).toContain('[example](core/CHANGELOG.md)'); // fenced example is unchanged
		expect(notes.components).toHaveLength(1);
		expect(notes.components[0]?.body).toContain('Keep the [engine guide](https://github.com/example/yampdf/blob/');
		expect(notes.components[0]?.body).toContain(`/blob/${fx.revision}/core/README.md`);
		expect(notes.components[0]?.body).toContain('[YamPdf 1.0.0 (v1.0.0)](https://github.com/example/yampdf/releases/tag/v1.0.0)');

		const notePath = join(fx.root, 'note.md');
		writeFileSync(notePath, `${notes.byTag['v1.0.0']}\n`);
		git(fx.root, ['tag', '--cleanup=verbatim', '-a', 'v1.0.0', fx.revision, '-F', notePath]);
		expect(git(fx.root, ['for-each-ref', '--format=%(contents)', 'refs/tags/v1.0.0'])).toBe(notes.byTag['v1.0.0']!);
	});

	test('uses the exact same-revision project heading when component notes are absent', () => {
		const fx = fixture(true);
		const notes = buildReleaseNotes({ root: fx.root, revision: fx.revision, repositoryUrl: 'https://github.com/example/yampdf' });
		const component = notes.components[0]?.body ?? '';
		expect(component).toContain('No exact component core changelog section for 0.2.0 exists');
		expect(component).toContain('project changelog below comes from the same commit');
		expect(component).toContain('Matching project changelog section (project-wide)');
		expect(component).toContain('Ship the core [changelog](https://github.com/example/yampdf/blob/');
	});

	test('uses a scoped verified Git log and diff when both changelog sections are absent', () => {
		const fx = fixture(true, true);
		const notes = buildReleaseNotes({ root: fx.root, revision: fx.revision, repositoryUrl: 'https://github.com/example/yampdf' });
		const component = notes.components[0]?.body ?? '';
		expect(component).toContain('No exact component core changelog section for 0.2.0 exists');
		expect(component).toContain('since `core/v0.1.0`');
		expect(component).toContain('feat(core): add safer engine');
		expect(component).toContain('Verified Git diff summary');
	});

	test('history fallback includes current and historical production paths while excluding docs and specs', () => {
		const { root } = fixture(true, true);
		const registry = (path: string, shared: string) => JSON.stringify({
			schemaVersion: 1,
			components: {
				core: {
					title: 'YamPdf Core', path, kind: 'rust', registry: null,
					manifest: `${path}/Cargo.toml`, versionField: 'package.version', tagPrefix: 'core/v',
					dependsOn: [], publishable: true, publicApi: [], productionInputs: [shared], validations: [],
				},
			},
		});
		const commit = (subject: string) => {
			git(root, ['add', '-A']);
			git(root, ['commit', '-qm', subject]);
		};
		git(root, ['checkout', '--detach', 'core/v0.1.0']);
		write(root, 'releases/components.json', registry('core', 'libs/previous-native'));
		write(root, 'libs/previous-native/resolver.ts', 'export const cpu = "x64";\n');
		commit('fixture: declare the original production inputs');
		git(root, ['tag', '-f', 'core/v0.1.0']);
		write(root, 'core/src/render.rs', 'pub fn render() {}\n');
		commit('fix(core): fix rendering under the historical root');
		write(root, 'libs/previous-native/resolver.ts', 'export const cpu = "arm64";\n');
		commit('fix(native): select the historical shared worker');
		mkdirSync(join(root, 'product/yampdf'), { recursive: true });
		git(root, ['mv', 'core', 'product/yampdf/core']);
		write(root, 'releases/components.json', registry('product/yampdf/core', 'libs/native'));
		commit('chore: move packaging and update declared input paths');
		write(root, 'libs/native/platform-package.ts', 'export const cpu = "arm64";\n');
		commit('fix(native): select the current shared worker');
		write(root, 'libs/native/docs/worker.md', '# Worker example\n');
		commit('fix(native): explain the example worker');
		write(root, 'libs/native/platform-package.spec.ts', 'export const testCpu = "arm64";\n');
		commit('fix(native): test the example worker');
		write(root, 'tools/unrelated.ts', 'export {};\n');
		commit('fix(unrelated): adjust an independent tool');
		write(root, 'package.json', '{"version":"1.0.0"}\n');
		write(root, 'releases/state.json', '{"versions":{"core":"0.2.0"},"published":{}}\n');
		write(root, 'product/yampdf/core/Cargo.toml', '[package]\nname = "fixture-core"\nversion = "0.2.0"\n');
		commit('chore(release): prepare fixture without generated changelogs');

		const revision = git(root, ['rev-parse', 'HEAD']);
		const notes = buildReleaseNotes({ root, revision, repositoryUrl: 'https://github.com/example/yampdf' });
		const component = notes.byTag['core/v0.2.0']!;
		expect(component).toContain('Verified non-merge commits');
		expect(component).toContain('fix rendering under the historical root');
		expect(component).toContain('select the historical shared worker');
		expect(component).toContain('select the current shared worker');
		expect(component).not.toContain('example worker');
		expect(component).not.toContain('independent tool');
		expect(component).not.toContain('worker.md');
		expect(component).not.toContain('.spec.ts');
	});

	test('supports historical project-only tags before a release registry exists', () => {
		const root = mkdtempSync(join(tmpdir(), 'yampdf-old-release-notes-'));
		roots.push(root);
		git(root, ['init', '-q', '-b', 'main']);
		git(root, ['config', 'user.email', 'fixture@yampdf.invalid']);
		git(root, ['config', 'user.name', 'YamPdf Fixture']);
		write(root, 'CHANGELOG.md', '# Changelog\n\n## [0.1.0] - 2020-01-01\n\nHistorical project notes.\n');
		git(root, ['add', '-A']);
		git(root, ['commit', '-q', '-m', 'initial historical release']);
		const revision = git(root, ['rev-parse', 'HEAD']);
		git(root, ['tag', 'v0.1.0', revision]);
		const notes = buildReleaseNotes({ root, revision, repositoryUrl: 'https://github.com/example/yampdf', projectTag: 'v0.1.0' });
		expect(notes.project.body).toContain('Historical project notes.');
		expect(notes.components).toEqual([]);
		expect(Object.keys(notes.byTag)).toEqual(['v0.1.0']);
	});
});

const goRoot = 'product/yampdf/bindings/go';
const fixtureRepository = 'https://github.com/Test/YamPdf';

function goFixture(projectVersion: string, version: string) {
	const { root } = fixture();
	const go: ComponentDef = {
		title: 'YamPdf Go SDK', path: goRoot, kind: 'go', registry: null,
		manifest: null, versionField: null, tagPrefix: 'go/v',
		dependsOn: [], publishable: false, publicApi: [], validations: [],
	};
	const previousVersion = '0.1.1';
	const commit = (subject: string) => {
		git(root, ['add', '-A']);
		git(root, ['commit', '-qm', subject]);
		return git(root, ['rev-parse', 'HEAD']);
	};
	const writeRegistry = (definition: ComponentDef) =>
		write(root, 'releases/components.json', JSON.stringify({ schemaVersion: 1, components: { go: definition } }));
	writeRegistry(go);
	write(root, 'releases/state.json', JSON.stringify({ versions: { go: previousVersion } }));
	write(root, 'package.json', '{"version":"1.0.1"}');
	write(root, `${goRoot}/go.mod`, `module github.com/Test/YamPdf/${goRoot}\n\ngo 1.26\n`);
	const historical = commit('release historical Go binding');
	git(root, ['tag', 'v1.0.1', historical]);
	git(root, ['tag', `go/v${previousVersion}`, historical]);

	writeRegistry({ ...go, goModuleRepository: 'github.com/Test/YamPdf' });
	write(root, 'package.json', JSON.stringify({ version: projectVersion }));
	write(root, 'releases/state.json', JSON.stringify({ versions: { go: version }, lastRelease: { versions: { go: previousVersion } } }));
	write(root, `${goRoot}/CHANGELOG.md`, `# Go\n\n## ${version} - 2026-02-01\n\nGo changes for this release.\n`);
	const revision = commit('prepare Go module release');
	return { root, revision, historical, previousVersion, commit };
}

test('preflight reads a single exact tag set and rejects partial or malformed advertisements', () => {
	const revision = 'a'.repeat(40);
	const object = 'b'.repeat(40);
	const tags = ['v1.1.0', 'php/v0.1.1', '0.1.1'].map(tag => ({ tag, message: tag }));
	const requests: string[][] = [];
	let response = `${object}\trefs/tags/v1.1.0\n${revision}\trefs/tags/v1.1.0^{}\n${revision}\trefs/tags/php/v0.1.1`;
	const run: CommandRunner = (command, args) => {
		if (command !== 'git') throw new Error('Unexpected non-Git operation');
		if (args[0] === 'show-ref') return { status: 1, stdout: '', stderr: '' };
		if (args[0] !== 'ls-remote') throw new Error('Unexpected write during preflight');
		requests.push([...args]);
		return { status: 0, stdout: response, stderr: '' };
	};
	expect(verifyPlannedTags([], revision, run)).toEqual([]);
	expect(verifyPlannedTags(tags, revision, run).map(item => item.action)).toEqual(['skip', 'skip', 'create']);
	expect(requests).toEqual([['ls-remote', '--tags', 'origin',
		'refs/tags/v1.1.0', 'refs/tags/v1.1.0^{}', 'refs/tags/php/v0.1.1', 'refs/tags/php/v0.1.1^{}',
		'refs/tags/0.1.1', 'refs/tags/0.1.1^{}']]);
	response = `${revision}\trefs/tags/v1.1.0^{}`;
	expect(() => verifyPlannedTags(tags, revision, run)).toThrow('Missing origin tag object');
	response = 'broken';
	expect(() => verifyPlannedTags(tags, revision, run)).toThrow('Invalid origin tag advertisement');
	response = `${object}\trefs/tags/0.1.1`;
	expect(() => verifyPlannedTags(tags, revision, run)).toThrow('0.1.1: Remote tag points at');
});

test.each([
	['1.0.2', '0.1.2'],
	['1.1.0-alpha.10', '0.2.0-alpha.10'],
	['1.1.0-beta.2', '0.2.0-beta.2'],
])('Go tag plan and metadata use the same release commit for project %s', async (projectVersion, version) => {
	const { root, revision, historical, previousVersion, commit } = goFixture(projectVersion, version);
	const nested = `${goRoot}/v${version}`;
	const primary = `go/v${version}`;
	const project = `v${projectVersion}`;
	const registry = loadTargetRegistry(revision, root);
	const tags = planTags(projectVersion, { go: version }, { go: previousVersion }, registry, { root, revision });
	const restricted = planTags(projectVersion, { go: version }, { go: previousVersion }, registry, { root, revision, deferRegistryAliases: true });
	expect(restricted.map(({ tag }) => tag)).toEqual([project, primary]);
	expect(tags.map(({ tag }) => tag)).toEqual([project, primary, nested]);
	expect(planTags(projectVersion, { go: version }, { go: version }, registry, { root, revision }).map(({ tag }) => tag)).toEqual([project]);
	const notes = buildReleaseNotes({ root, revision, repositoryUrl: fixtureRepository });
	expect(notes.project.body).toContain(`[${nested}](${fixtureRepository}/releases/tag/${nested})`);
	expect(notes.byTag[primary]).toContain(`[${nested}](${fixtureRepository}/releases/tag/${nested})`);
	expect(notes.byTag[nested]).toContain(`[${primary}](${fixtureRepository}/releases/tag/${primary})`);
	expect(notes.byTag[nested]).toContain(`(${fixtureRepository}/releases/tag/${project})`);
	expect(notes.byTag[nested]).toContain(`(${fixtureRepository}/commit/${revision})`);
	expect(notes.byTag[nested]).toContain('Go changes for this release.');
	const old = buildReleaseNotes({ root, revision: historical, repositoryUrl: fixtureRepository });
	expect(old.moduleTags).toEqual([]);
	expect(old.project.body).toContain(`[go/v${previousVersion}]`);

	// A mismatched working go.mod doesn't affect either reader. The same
	// mismatch in the certified tree is refused even when the checkout is fixed.
	write(root, `${goRoot}/go.mod`, 'module github.com/Test/YamPdf/another-module\n');
	expect(buildReleaseNotes({ root, revision, repositoryUrl: fixtureRepository }).moduleTags[0]?.tag).toBe(nested);
	const mismatched = commit('change the module declaration');
	git(root, ['reset', '--hard', revision]);
	expect(() => planTags(projectVersion, { go: version }, {}, registry, { root, revision: mismatched })).toThrow('must declare module');

	const remote = mkdtempSync(join(tmpdir(), 'yampdf-release-origin-'));
	roots.push(remote);
	git(remote, ['init', '-q', '--bare']);
	git(root, ['remote', 'add', 'origin', remote]);
	git(root, ['push', '-q', 'origin', 'main']);
	git(root, ['push', '-q', 'origin', 'refs/tags/v1.0.1', `refs/tags/go/v${previousVersion}`]);
	const publicationCalls: string[][] = [];
	const output = (stdout: string) => ({ status: 0, stdout, stderr: '' });
	const run: CommandRunner = (command, args) => {
		if (command === 'git' && args[0] === 'remote') return output(fixtureRepository);
		if (command === 'gh') {
			publicationCalls.push([...args]);
			return output('[[]]');
		}
		const result = spawnSync(command, [...args], { cwd: root, encoding: 'utf8' });
		return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
	};

	git(root, ['tag', nested, historical]);
	expect(() => verifyPlannedTags(tags, revision, run)).toThrow(`${nested}: Local tag points at ${historical}`);
	git(root, ['push', '-q', 'origin', `refs/tags/${nested}`]);
	git(root, ['tag', '-d', nested]);
	expect(() => verifyPlannedTags(tags, revision, run)).toThrow(`${nested}: Remote tag points at ${historical}`);
	git(root, ['push', '-q', 'origin', `:refs/tags/${nested}`]);
	expect(git(root, ['tag', '--list', project, primary, nested])).toBe('');

	writeVerifiedTags(verifyPlannedTags(tags, revision, run), revision, run);
	for (const { tag } of tags) expect(git(remote, ['rev-parse', `refs/tags/${tag}^{commit}`])).toBe(revision);
	expect(verifyPlannedTags(tags, revision, run).map(({ action }) => action)).toEqual(['skip', 'skip', 'skip']);
	await publishExistingTags(['--all'], root, run);
	expect(publicationCalls).toEqual([['api', '--paginate', '--slurp', 'repos/Test/YamPdf/releases?per_page=100']]);
	git(root, ['push', '-q', 'origin', `:refs/tags/${nested}`]);
	await expect(publishExistingTags([`--revision=${revision}`, `--version=${projectVersion}`], root, run)).rejects.toThrow(`Origin tag ${nested} does not resolve`);
	expect(publicationCalls).toHaveLength(1);
	expect(git(root, ['rev-parse', `refs/tags/go/v${previousVersion}^{commit}`])).toBe(historical);
}, 10_000);

test('npm-only Git notes can be reconciled before and after an authorized Go alias on the exact release', async () => {
	const version = '0.1.2';
	const projectVersion = '1.0.2';
	const { root, revision, previousVersion } = goFixture(projectVersion, version);
	const project = `v${projectVersion}`;
	const resolver = `${goRoot}/v${version}`;
	const registry = loadTargetRegistry(revision, root);
	const origin = mkdtempSync(join(tmpdir(), 'yampdf-release-origin-'));
	roots.push(origin);
	git(origin, ['init', '-q', '--bare']);
	git(root, ['remote', 'add', 'origin', origin]);
	git(root, ['push', '-q', 'origin', 'main']);
	const run: CommandRunner = (command, args) => {
		if (command === 'git' && args[0] === 'remote') return { status: 0, stdout: fixtureRepository, stderr: '' };
		if (command === 'gh') return { status: 0, stdout: '[[]]', stderr: '' };
		const result = spawnSync(command, [...args], { cwd: root, encoding: 'utf8' });
		return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
	};
	const plan = (deferRegistryAliases: boolean) => planTags(projectVersion, { go: version }, { go: previousVersion }, registry,
		{ root, revision, deferRegistryAliases }).map(({ tag, message }) => ({
		tag, message: deferRegistryAliases && tag === project ? `${message}\n\n${NPM_ONLY_TAG_MARKER}` : message,
	}));
	const options = [`--revision=${revision}`, `--version=${projectVersion}`];
	writeVerifiedTags(verifyPlannedTags(plan(true), revision, run), revision, run);
	const projectObject = git(origin, ['rev-parse', `refs/tags/${project}`]);
	expect(git(origin, ['tag', '--list', resolver])).toBe('');
	await publishExistingTags(options, root, run);
	writeVerifiedTags(verifyPlannedTags(plan(false), revision, run), revision, run);
	expect(git(origin, ['rev-parse', `refs/tags/${resolver}^{commit}`])).toBe(revision);
	expect(git(origin, ['rev-parse', `refs/tags/${project}`])).toBe(projectObject);
	await publishExistingTags(options, root, run);
	git(root, ['tag', '-f', '-a', project, revision, '-m', 'local replacement at the same commit']);
	expect(git(root, ['rev-parse', `refs/tags/${project}^{commit}`])).toBe(revision);
	await expect(publishExistingTags(options, root, run)).rejects.toThrow('project tag object');
});

test('Composer numeric alias has reciprocal project and PHP notes at the same exact source', () => {
	const { root } = fixture();
	const definition = { title: 'YamPdf PHP', path: 'bindings/php', kind: 'php', registry: 'packagist', manifest: 'bindings/php/composer.json', versionField: 'version', tagPrefix: 'php/v', composerVersionAlias: true, dependsOn: [], publishable: true, publicApi: [], validations: [] };
	const registry = JSON.parse(readFileSync(join(root, 'releases/components.json'), 'utf8'));
	registry.components.php = definition;
	write(root, 'releases/components.json', JSON.stringify(registry));
	write(root, 'releases/state.json', JSON.stringify({ versions: { core: '0.2.0', php: '0.12.1' }, published: {}, lastRelease: { versions: { core: '0.1.0', php: '0.12.0' } } }));
	write(root, 'bindings/php/composer.json', JSON.stringify({ name: 'yampdf/yampdf', version: '0.12.1', autoload: { 'psr-4': { 'YamPdf\\': 'src/' }, files: ['src/functions.php'] } }));
	write(root, 'composer.json', JSON.stringify({ name: 'yampdf/yampdf', version: '0.12.1', autoload: { 'psr-4': { 'YamPdf\\': 'bindings/php/src/' }, files: ['bindings/php/src/functions.php'] } }));
	write(root, 'bindings/php/CHANGELOG.md', '# PHP\n\n## 0.12.1 - 2026-02-01\n\nIndependent Composer version.\n');
	git(root, ['add', '-A']); git(root, ['commit', '-qm', 'fix(php): independent Composer identity']);
	const revision = git(root, ['rev-parse', 'HEAD']);
	const target = loadTargetRegistry(revision, root);
	const planned = planTags('1.0.0', { core: '0.2.0', php: '0.12.1' }, { core: '0.1.0', php: '0.12.0' }, target, { revision, root });
	assertNpmOnlyProjectTag('1.0.0', revision, root);
	expect(() => assertNpmOnlyProjectTag('0.12.1', revision, root)).toThrow('Composer version');
	const restricted = planTags('1.0.0', { core: '0.2.0', php: '0.12.1' }, { core: '0.1.0', php: '0.12.0' }, target,
		{ revision, root, deferRegistryAliases: true });
	expect(restricted.map(({ tag }) => tag)).toEqual(['v1.0.0', 'core/v0.2.0', 'php/v0.12.1']);
	expect(planned.map(row => row.tag)).toContain('0.12.1');
	const notes = buildReleaseNotes({ revision, repositoryUrl: 'https://github.com/Test/YamPdf', root });
	const alias = notes.moduleTags.find(row => row.tag === '0.12.1');
	expect(alias?.componentTag).toBe('php/v0.12.1');
	expect(alias?.title).toBe('YamPdf Composer PHP');
	expect(alias?.body).toContain('/releases/tag/php/v0.12.1');
	expect(alias?.body).toContain('/releases/tag/v1.0.0');
	expect(notes.components.find(row => row.tag === 'php/v0.12.1')?.body).toContain('/releases/tag/0.12.1');
	expect(notes.project.body).toContain('/releases/tag/0.12.1');
	git(root, ['tag', '-a', '0.12.1', 'v0.9.0', '-m', 'fixture conflicting alias']);
	const preflight: CommandRunner = (command, args) => {
		if (command === 'git' && args[0] === 'ls-remote') return { status: 0, stdout: '', stderr: '' };
		const result = Bun.spawnSync([command, ...args], { cwd: root });
		return { status: result.exitCode, stdout: result.stdout.toString(), stderr: result.stderr.toString() };
	};
	expect(() => verifyPlannedTags(planned, revision, preflight)).toThrow();
	expect(git(root, ['tag', '--list', 'v1.0.0'])).toBe('');
	expect(git(root, ['tag', '--list', 'php/v0.12.1'])).toBe('');
	git(root, ['tag', '-d', '0.12.1']);
	for (const { tag, message } of restricted) {
		const body = tag === 'v1.0.0' ? `${message}\n\n${NPM_ONLY_TAG_MARKER}` : message;
		git(root, ['tag', '-a', tag, revision, '-m', body]);
	}
	const restrictedNotes = buildReleaseNotes({ revision, repositoryUrl: 'https://github.com/Test/YamPdf', root });
	expect(restrictedNotes.moduleTags).toEqual([]);
	expect(restrictedNotes.project.body).toContain('npm-only release');
	expect(restrictedNotes.project.body).not.toContain('/releases/tag/0.12.1');
	const afterAuthorization = buildReleaseNotes({ revision, repositoryUrl: 'https://github.com/Test/YamPdf', root,
		publishedRegistryAlias: (tag) => tag === '0.12.1' });
	expect(afterAuthorization.moduleTags[0]?.tag).toBe('0.12.1');
	const origin = mkdtempSync(join(tmpdir(), 'yampdf-release-origin-'));
	roots.push(origin);
	git(origin, ['init', '-q', '--bare']);
	git(root, ['remote', 'add', 'origin', origin]);
	git(root, ['push', '-q', 'origin', ...restricted.map(({ tag }) => `refs/tags/${tag}`)]);
	git(root, ['update-ref', 'refs/remotes/origin/main', revision]);
	copyReleaseEngineFixture(root);
	const recordedWithDeferral = Bun.spawnSync([process.execPath, '--no-install', join(root, 'tools/scripts/release/engine/record.script.ts'), `--revision=${revision}`, '--tag=v1.0.0'], { cwd: root });
	expect(recordedWithDeferral.exitCode, recordedWithDeferral.stderr.toString()).toBe(0);
	const restrictedLedger = JSON.parse(readFileSync(join(root, 'releases/state.json'), 'utf8'));
	expect(restrictedLedger.lastRelease.registryAliasesDeferred).toBe(true);
	expect(restrictedLedger.components.php.composerTag).toBeUndefined();
	git(root, ['tag', '-a', '0.12.1', revision, '-m', 'fixture authorized alias']);
	git(root, ['push', '-q', 'origin', 'refs/tags/0.12.1']);
	git(root, ['update-ref', 'refs/remotes/origin/main', revision]);
	copyReleaseEngineFixture(root);
	const record = Bun.spawnSync([process.execPath, '--no-install', join(root, 'tools/scripts/release/engine/record.script.ts'), `--revision=${revision}`, '--tag=v1.0.0'], { cwd: root });
	expect(record.exitCode, record.stderr.toString()).toBe(0);
	const recorded = JSON.parse(readFileSync(join(root, 'releases/state.json'), 'utf8'));
	expect(recorded.components.php.composerTag).toBe('0.12.1');
	expect(recorded.components.php.releasedCommit).toBe(revision);
});

test.each([true, false])('first alpha and beta include the previous phase and roadmap (historical suffixes %s)', (historical) => {
	const alphaVersion = historical ? '0.10.0-alpha.2' : '0.10.0';
	const nextVersion = historical ? '0.11.0-alpha.1' : '0.11.0';
	const betaVersion = historical ? '0.12.0-beta.1' : '0.12.0';
	const { root } = fixture();
	const repositoryUrl = 'https://github.com/CartagoGit/yampdf';
	const build = (revision: string) => buildReleaseNotes({ root, repositoryUrl, revision });
	const roadmapPath = 'docs/planning/ROADMAP.md';
	const createRelease = (version: string, stage: string, previous: string, history: string): string => {
		const previousRevision = git(root, ['rev-parse', `${previous}^{commit}`]);
		write(root, 'package.json', JSON.stringify({ version }));
		write(root, 'releases/policy.json', JSON.stringify({ versioning: { lifecycleStage: stage } }));
		write(root, 'releases/state.json', JSON.stringify({
			versions: { core: '0.2.0' },
			lastRelease: { tag: previous, revision: previousRevision, versions: { core: '0.2.0' } },
		}));
		write(root, 'CHANGELOG.md', `# Changelog\n\n## [${version}]\n\nLifecycle stage: ${stage}.\n\n- Current release.\n\n${history}`);
		git(root, ['add', '-A']);
		git(root, ['commit', '-qm', `chore(release): fixture ${version}`]);
		const revision = git(root, ['rev-parse', 'HEAD']);
		git(root, ['tag', '-a', `v${version}`, '-m', version, revision]);
		return revision;
	};
	const renderedHistory = () => readFileSync(join(root, 'CHANGELOG.md'), 'utf8').replace(/^# Changelog\n\n/u, '');
	const preAlpha = createRelease('0.9.1', 'pre-alpha', 'v0.9.0', [
		'## [0.8.0-alpha.1]\n\nLifecycle stage: pre-alpha.\n\n- Historical alias.',
		'## [0.8.0]\n\n- Earlier work.',
	].join('\n\n'));
	expect(build(preAlpha).project.body).not.toContain('What shipped in pre-alpha');

	write(root, roadmapPath, [
		'# Roadmap',
		'## Pre-alpha results\n\n- Verified [installed SDKs](../distribution.md).',
		'## Alpha to beta\n\n- Qualify every [public consumer](../delendai/PROJECT-POLICY.md).',
		'## Beta to production\n\n- Certify the stable compatibility contract.',
	].join('\n\n'));
	const alpha = createRelease(alphaVersion, 'alpha', 'v0.9.1', renderedHistory());
	const alphaNotes = build(alpha);
	expect(alphaNotes.project.title).toBe(historical ? 'YamPdf' : 'YamPdf alpha');
	expect(alphaNotes.project.tag).toBe(`v${alphaVersion}`);
	expect(alphaNotes.project.body).toContain('## First alpha release');
	expect(alphaNotes.project.body).toContain(`Verified [installed SDKs](${repositoryUrl}/blob/${alpha}/docs/distribution.md)`);
	expect(alphaNotes.project.body).toContain(`Complete changelog through v0.9.1](${repositoryUrl}/blob/${preAlpha}/CHANGELOG.md)`);
	expect(alphaNotes.project.body).toContain('Versions in this phase: `0.9.1`, `0.8.0-alpha.1`, `0.8.0`.');
	expect(alphaNotes.project.body).toContain(`[public consumer](${repositoryUrl}/blob/${alpha}/docs/delendai/PROJECT-POLICY.md)`);
	expect(alphaNotes.project.body).toContain(`${repositoryUrl}/blob/${alpha}/${roadmapPath}#alpha-to-beta`);
	expect(alphaNotes.project.body).not.toContain('Certify the stable compatibility contract.');
	expect(alphaNotes.byTag[alphaNotes.project.tag]).toBe(alphaNotes.project.body);
	expect(alphaNotes.components[0]?.body).not.toContain('First alpha release');

	const nextAlpha = createRelease(nextVersion, 'alpha', `v${alphaVersion}`, renderedHistory());
	expect(build(nextAlpha).project.body).not.toContain('First alpha release');

	const beta = createRelease(betaVersion, 'beta', `v${nextVersion}`, renderedHistory());
	const betaNotes = build(beta);
	expect(betaNotes.project.tag).toBe(`v${betaVersion}`);
	expect(betaNotes.project.body).toContain('## First beta release');
	expect(betaNotes.project.body).not.toContain('Verified [installed SDKs]');
	expect(betaNotes.project.body).toContain('Versions in this phase: `' + nextVersion + '`, `' + alphaVersion + '`.');
	expect(betaNotes.project.body).toContain(`Complete changelog through v${nextVersion}](${repositoryUrl}/blob/${nextAlpha}/CHANGELOG.md)`);
	expect(betaNotes.project.body).toContain('Certify the stable compatibility contract.');
	expect(betaNotes.project.body).not.toContain('Qualify every');
});
