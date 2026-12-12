#!/usr/bin/env bun
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, test } from 'bun:test';
import { buildReleaseNotes } from '../release-notes.service.ts';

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
