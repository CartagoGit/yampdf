import { expect, test } from 'bun:test';
import { mkdirSync, readFileSync, renameSync, rmdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { git } from '../git.helper.ts';
import { insertProjectRelease, projectChangeNotes } from '../project-changelog.service.ts';
import { ROOT, loadRegistry } from '../registry.helper.ts';
import { buildReleaseNotes } from '../release-notes.service.ts';
import { buildCompatibility } from '../compatibility.service.ts';
import { writeComponentChangelogs } from '../changelog_files.service.ts';
import { dependenciesHash } from '../fingerprint.service.ts';
import { copyReleaseEngineFixture, createFixture, FIXTURE_COMPONENT_TAGS, FIXTURE_PROJECT_TAG } from './fixture.helper.ts';

test('project notes use the requested Git revision range and product paths', () => {
	const fixture = createFixture();
	try {
		const commit = (subject: string, file: string) => {
			const path = join(fixture.root, file);
			mkdirSync(dirname(path), { recursive: true });
			writeFileSync(path, subject);
			git(['add', '--', file], fixture.root);
			git(['commit', '-qm', subject], fixture.root);
		};
		commit('feat(preview): copy [source]', 'apps/preview/src/editor.ts');
		commit('feat(preview): copy [source]', 'apps/preview/src/viewer.ts');
		commit('fix(ci): adjust the test runtime', 'apps/preview/src/ci.ts');
		commit('fix(release): bind the packaged SDK guide to its source', 'apps/preview/src/package.ts');
		commit('chore(release): prepare the release bundle', 'apps/preview/src/version.ts');
		commit('fix(release): fix internal planning documentation', 'docs/packaging.txt');
		commit('fix(security): reject unsafe dependency', 'product/yampdf/core/Cargo.lock');
		commit('fix(preview): mention a documentation-only change', 'docs/preview.txt');
		commit('Preserve [effective] PDF versions', 'product/yampdf/core/src/merge.rs');
		commit('Preserve [effective] PDF versions', 'product/yampdf/core/src/repeat.rs');
		commit('fixup! Preserve [effective] PDF versions', 'product/yampdf/core/src/catalog.rs');
		commit('chore(core): scaffold candidate', 'product/yampdf/core/src/version.rs');
		commit('Extend diagnostic test coverage', 'product/yampdf/core/tests/merge.rs');
		commit('Update the PDF version guide', 'product/yampdf/core/docs/versions.md');
		const target = git(['rev-parse', 'HEAD'], fixture.root).trim();
		commit('feat(preview): exclude changes after target', 'apps/preview/src/future.ts');

		const notes = projectChangeNotes(fixture.baseline, target, { productionPaths: ['apps/preview', 'product/yampdf/core'] }, fixture.root);
		expect(notes).toBe('### Added\n\n- Copy \\[source\\]\n\n### Changed\n\n- Preserve \\[effective\\] PDF versions\n\n### Fixed\n\n- Bind the packaged SDK guide to its source\n\n### Security\n\n- Reject unsafe dependency');
	} finally {
		fixture.cleanup();
	}
});

test('Git history can distinguish a hexadecimal filename from its commit ID', () => {
	const fixture = createFixture();
	try {
		const commit = (subject: string, ...paths: string[]) => {
			for (const path of paths) writeFileSync(join(fixture.root, path), subject);
			git(['add', '--', ...paths], fixture.root);
			git(['commit', '-qm', subject], fixture.root);
		};
		commit('fix: include multiple root paths', 'abcdea', 'deadbeef');
		commit('fix: keep the next commit distinct', 'cafe');
		const details = projectChangeNotes(fixture.target, 'HEAD', { productionPaths: [], additionalPaths: ['.'] }, fixture.root);
		expect(details).toBe('### Fixed\n\n- Include multiple root paths\n- Keep the next commit distinct');
	} finally {
		fixture.cleanup();
	}
});

test('only generated release preparation is excluded from plain product history', () => {
	const fixture = createFixture();
	try {
		const manifest = 'bindings/lib/package.json';
		const writeJson = (path: string, value: unknown) => writeFileSync(join(fixture.root, path), JSON.stringify(value));
		const commit = (subject: string) => {
			git(['add', '-A'], fixture.root);
			git(['commit', '-qm', subject], fixture.root);
			return git(['rev-parse', 'HEAD'], fixture.root).trim();
		};
		const prepare = (version: string, manifestChanges: Record<string, unknown> = {}) => {
			const versions = { core: '0.1.0', lib: version };
			writeJson('package.json', { name: 'fixture', version });
			writeJson(manifest, { name: 'fixture-lib', version, ...manifestChanges });
			writeJson('releases/state.json', { versions, published: { lib: '0.1.0' } });
			writeJson('releases/compatibility.json', buildCompatibility(fixture.registry, versions, fixture.root));
			writeFileSync(join(fixture.root, 'CHANGELOG.md'), `# Changelog\n\n## [${version}] - 2026-01-01\n`);
		};
		const title = (version: string) => `Prepare YamPdf ${version} pre-alpha Git release`;
		const scope = { productionPaths: ['bindings/lib'] };
		prepare('0.1.0');
		const baseline = commit('fixture candidate metadata');
		prepare('0.2.0');
		const generated = commit(title('0.2.0'));
		expect(projectChangeNotes(baseline, generated, scope, fixture.root)).toBe('');

		writeFileSync(join(fixture.root, 'bindings/lib/src/editor.ts'), 'export const value = 2;\n');
		commit(title('0.2.0'));
		prepare('0.3.0');
		writeFileSync(join(fixture.root, 'unscoped-product.ts'), 'export const value = 3;\n');
		commit(title('0.3.0'));
		prepare('0.4.0', { dependencies: { 'fixture-dependency': '1.0.0' } });
		commit(title('0.4.0'));
		const notes = projectChangeNotes(baseline, 'HEAD', scope, fixture.root);
		expect(notes).toBe([
			'### Changed', '', `- ${title('0.2.0')}`, `- ${title('0.3.0')}`, `- ${title('0.4.0')}`,
		].join('\n'));
	} finally {
		fixture.cleanup();
	}
});

test('refreshing project notes preserves the release date and historical text and is byte-idempotent', () => {
	const previous = '# Changelog\n\n## [Unreleased]\n\nUpcoming note.\n\n## [0.8.0] - 2026-12-11\n\nPrior release.\n';
	const prepared = insertProjectRelease(previous, '0.8.1', '2026-12-11', [
		'Lifecycle stage: pre-alpha.', '', '### Fixed\n\n- Copy exact source.',
	]);
	expect(prepared).toContain('## [0.8.1] - 2026-12-11\n\nLifecycle stage: pre-alpha.\n\n### Fixed\n\n- Copy exact source.');
	expect(prepared).toContain('## [Unreleased]\n\nUpcoming note.');
	expect(prepared.endsWith('## [0.8.0] - 2026-12-11\n\nPrior release.\n')).toBe(true);
	const refreshed = insertProjectRelease(prepared, '0.8.1', '2026-12-12', ['Updated candidate notes.']);
	expect(refreshed).toContain('## [0.8.1] - 2026-12-11\n\nUpdated candidate notes.');
	expect(refreshed).toContain('## [0.8.0] - 2026-12-11\n\nPrior release.');
	expect(insertProjectRelease(refreshed, '0.8.1', '2026-12-13', ['Updated candidate notes.'])).toBe(refreshed);
});

test('prepared SDK notes record a core range change before the manifest is committed', () => {
	const fixture = createFixture();
	try {
		const manifest = 'bindings/lib/package.json';
		const changelog = 'bindings/lib/CHANGELOG.md';
		const writeManifest = (version: string, coreRange: string) => {
			writeFileSync(join(fixture.root, manifest), JSON.stringify({ name: 'fixture-lib', version, yampdfCore: coreRange }));
		};
		const commit = (subject: string, ...paths: string[]) => {
			git(['add', '--', ...paths], fixture.root);
			git(['commit', '-qm', subject], fixture.root);
			return git(['rev-parse', 'HEAD'], fixture.root).trim();
		};
		writeManifest('0.1.0', '>=0.1.0 <0.2.0');
		const baseline = commit('fixture: record released core range', manifest);
		const source = 'bindings/lib/src/index.ts';
		writeFileSync(join(fixture.root, source), 'export function render(input: string): string { return input.trim(); }');
		const sourceRevision = commit('fix: normalize consumer input', source);
		const def = fixture.registry.components.lib!;
		const versions = { lib: '0.1.1' };
		const refresh = (target: string, coreVersion: string) => writeComponentChangelogs({
			baseline,
			target,
			components: [{
				component: 'lib',
				reason: 'Fixture update',
				dependenciesChanged: dependenciesHash(target, def, fixture.root) !== dependenciesHash(baseline, def, fixture.root),
				apiChange: { added: [], changed: [], deprecated: [], removed: [] },
			}],
		}, fixture.registry, versions, coreVersion, fixture.root);
		const readChangelog = () => readFileSync(join(fixture.root, changelog), 'utf8');
		const dependencyNote = 'Changed production dependency requirements or locked versions.';

		writeManifest('0.1.1', '>=0.1.0 <0.2.0');
		refresh(sourceRevision, '0.1.1');
		expect(readChangelog()).not.toContain(dependencyNote);

		writeManifest('0.1.1', '>=0.2.0 <0.3.0');
		refresh(sourceRevision, '0.2.0');
		const first = readChangelog();
		expect(first).toContain(dependencyNote);
		expect(refresh(sourceRevision, '0.2.0')).toEqual([]);

		const prepared = commit('chore(release): prepare fixture', manifest, changelog);
		expect(refresh(prepared, '0.2.0')).toEqual([]);
		expect(readChangelog()).toBe(first);
	} finally {
		fixture.cleanup();
	}
});


test('preparation and exact release bodies attribute a shared production fix to both consumers', () => {
	const fixture = createFixture();
	try {
		const write = (path: string, value: string) => {
			const absolute = join(fixture.root, path);
			mkdirSync(dirname(absolute), { recursive: true });
			writeFileSync(absolute, value);
		};
		const commit = (subject: string, ...paths: string[]) => {
			git(['add', '--', ...paths], fixture.root);
			git(['commit', '-qm', subject], fixture.root);
		};
		const sdkPath = 'bindings/lib/CHANGELOG.md';
		const previewPath = 'apps/preview/CHANGELOG.md';
		const corePath = 'core/CHANGELOG.md';
		const paths = ['CHANGELOG.md', sdkPath, previewPath, corePath];
		const releaseSection = '## 0.1.0 - 2026-01-01\n\nOriginal component release.\n';
		const unchangedCore = '# Core\n\n' + releaseSection;
		const shared = 'libs/native/platform-package.service.ts';
		const docs = 'libs/native/docs/resolver.md';
		const spec = 'libs/native/platform-package.service.spec.ts';
		const historicalPreview = { ...loadRegistry(ROOT).components.preview!, productionInputs: undefined };
		const historicalSdk = { ...fixture.registry.components.lib!, registry: 'npm' };
		const historical = {
			...fixture.registry,
			components: { ...fixture.registry.components, lib: historicalSdk, preview: historicalPreview },
		};

		git(['checkout', '--detach', fixture.baseline], fixture.root);
		write('package.json', '{"version":"0.0.1"}\n');
		write('CHANGELOG.md', '# Changelog\n\n## [Unreleased]\n\n## [0.0.1] - 2026-01-01\n\nOriginal project release.\n');
		write(corePath, unchangedCore);
		write(sdkPath, '# SDK\n\n' + releaseSection);
		write(previewPath, '# Preview\n\n' + releaseSection);
		write('releases/components.json', JSON.stringify(historical));
		write('releases/state.json', '{"versions":{"core":"0.1.0","lib":"0.1.0","preview":"0.1.0"},"published":{}}\n');
		write('releases/policy.json', readFileSync(join(ROOT, 'releases/policy.json'), 'utf8'));
		write('bindings/lib/package.json', '{"name":"fixture-lib","version":"0.1.0","yampdfCore":">=0.1.0 <0.2.0"}\n');
		write('bindings/lib/src/index.ts', "import { selection } from '../../../libs/native/platform-package.service.ts';\nexport function render(input: string): string { return selection + input; }\n");
		write('apps/preview/view.ts', "export { render } from '../../bindings/lib/src/index.ts';\n");
		const resolver = readFileSync(join(ROOT, shared), 'utf8');
		write(shared, resolver + "\nexport const selection = 'linux-x64';\n");
		commit('fixture: establish published shared inputs', '.');
		// A fast consecutive release can share the previous tag's creator timestamp.
		const tagRelease = (tag: string, revision: string) => {
			const run = Bun.spawnSync(['git', 'tag', '--force', '--annotate', '--message', tag, tag, revision], {
				cwd: fixture.root,
				env: { ...process.env, GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z' },
				stderr: 'pipe',
			});
			expect(run.exitCode, run.stderr.toString()).toBe(0);
		};
		for (const tag of [FIXTURE_PROJECT_TAG, ...Object.values(FIXTURE_COMPONENT_TAGS), 'preview/v0.1.0']) {
			tagRelease(tag, 'HEAD');
		}

		const registry = {
			...historical,
			components: {
				...historical.components,
				lib: { ...historicalSdk, productionInputs: ['libs/native', shared] },
				preview: { ...historicalPreview, productionInputs: [shared] },
			},
		};
		write('releases/components.json', JSON.stringify(registry));
		commit('chore: declare existing production inputs', 'releases/components.json');
		write(docs, '# Resolver example\n');
		commit('fix(runtime): explain what the resolver does', docs);
		write(spec, "import { selection } from './platform-package.service.ts';\n");
		commit('fix(runtime): cover more resolver examples', spec);
		write(shared, resolver + "\nexport const selection = 'linux-musl';\n");
		commit('fix(runtime): select the correct native package', shared);
		write(shared, resolver + "\nexport const selection = 'linux-arm64';\n");
		commit('fix(runtime): select the correct native package', shared);
		write(shared, resolver + "\nexport const selection = 'linux-arm64-gnu';\n");
		commit('Preserve the resolved native target', shared);
		expect(git(['diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD'], fixture.root).trim()).toBe(shared);

		const engine = join(fixture.root, 'tools/scripts/release/engine');
		copyReleaseEngineFixture(fixture.root);
		const typescript = dirname(createRequire(import.meta.url).resolve('typescript/package.json'));
		const dependencies = join(fixture.root, 'node_modules');
		mkdirSync(dependencies);
		symlinkSync(typescript, join(dependencies, 'typescript'), process.platform === 'win32' ? 'junction' : 'dir');
		const invokePrepare = (...args: string[]) =>
			Bun.spawnSync([process.execPath, '--no-install', join(engine, 'prepare.script.ts'), '--json', ...args], {
				cwd: fixture.root, stdout: 'pipe', stderr: 'pipe',
			});
		const prepare = () => {
			const run = invokePrepare();
			expect(run.exitCode, run.stderr.toString()).toBe(0);
			return JSON.parse(run.stdout.toString());
		};
		const rootManifest = readFileSync(join(fixture.root, 'package.json'), 'utf8');
		write('package.json', '{"version":"9.9.9"}\n');
		const status = () => git(['status', '--porcelain=v1', '--untracked-files=all'], fixture.root);
		const trackedDiff = () => git(['diff', '--binary', 'HEAD', '--'], fixture.root);
		const beforeStatus = status();
		const beforeDiff = trackedDiff();
		for (const flags of [['--dry-run'], []]) {
			const run = invokePrepare('--prerelease=alpha', ...flags);
			expect(run.exitCode).not.toBe(0);
			expect(run.stderr.toString()).toContain('package.json carries 9.9.9; expected 0.0.1 or 0.1.0-alpha.1');
			expect(status()).toBe(beforeStatus);
			expect(trackedDiff()).toBe(beforeDiff);
		}
		write('package.json', rootManifest);
		const ledgerPath = 'releases/state.json';
		const ledger = JSON.parse(readFileSync(join(fixture.root, ledgerPath), 'utf8'));
		ledger.versions.preview = '0.9.9';
		const previousLedger = JSON.stringify(ledger);
		write(ledgerPath, previousLedger);
		const staleDraft = '## 0.9.9 - 2026-01-02\n\nOld Preview draft.\n\n';
		write(previewPath, `# Preview\n\n${staleDraft}${releaseSection}`);
		const previewNotes = join(fixture.root, previewPath);
		const heldNotes = `${previewNotes}.held`;
		renameSync(previewNotes, heldNotes);
		mkdirSync(previewNotes);
		const interrupted = invokePrepare();
		expect(interrupted.exitCode).not.toBe(0);
		expect(interrupted.stderr.toString()).toContain('EISDIR');
		expect(readFileSync(join(fixture.root, ledgerPath), 'utf8')).toBe(previousLedger);
		rmdirSync(previewNotes);
		renameSync(heldNotes, previewNotes);

		const readChangelogs = () => paths.map((path) => readFileSync(join(fixture.root, path), 'utf8'));
		const supersededProjectVersion = '0.0.2-alpha.1';
		const supersededProjectTag = `v${supersededProjectVersion}`;
		const previousProjectNotes = readChangelogs()[0]!;
		const projectDraftHeading = `## [${supersededProjectVersion}] - 2026-01-02`;
		const draftChangelog = previousProjectNotes.replace('## [Unreleased]', `## [Unreleased]\n\n${projectDraftHeading}\n\nLifecycle stage: pre-alpha.\n\nOld project draft.`);
		write('package.json', JSON.stringify({ version: supersededProjectVersion }) + '\n');
		write('CHANGELOG.md', draftChangelog);
		ledger.lastRelease = { tag: FIXTURE_PROJECT_TAG, revision: git(['rev-parse', FIXTURE_PROJECT_TAG + '^{}'], fixture.root).trim(),
			versions: { core: '0.1.0', lib: '0.1.0', preview: '0.1.0' } };
		write(ledgerPath, JSON.stringify(ledger));
		commit('chore(release): stage unpublished project notes', 'package.json', 'CHANGELOG.md');
		const isolatedOrigin = join(fixture.root, '.git/registry-ref-fixture.git');
		git(['init', '--bare', isolatedOrigin], fixture.root);
		git(['remote', 'add', 'origin', isolatedOrigin], fixture.root);
		const supersede = `--supersede-untagged=${supersededProjectVersion}`;
		expect(invokePrepare('--dry-run').exitCode).not.toBe(0);
		expect(invokePrepare('--dry-run', '--supersede-untagged=0.0.2-alpha.2').exitCode).not.toBe(0);
		git(['tag', supersededProjectTag], fixture.root);
		expect(invokePrepare('--dry-run', supersede).exitCode).not.toBe(0);
		git(['push', 'origin', `refs/tags/${supersededProjectTag}`], fixture.root);
		git(['tag', '--delete', supersededProjectTag], fixture.root);
		expect(invokePrepare('--dry-run', supersede).exitCode).not.toBe(0);
		git(['push', 'origin', '--delete', supersededProjectTag], fixture.root);
		const dryRun = invokePrepare('--dry-run', supersede);
		expect(dryRun.exitCode, dryRun.stderr.toString()).toBe(0);
		expect(readChangelogs()[0]).toBe(draftChangelog);
		const replacement = invokePrepare(supersede);
		expect(replacement.exitCode, replacement.stderr.toString()).toBe(0);
		const changes = JSON.parse(replacement.stdout.toString());
		expect(readChangelogs()[0]).not.toContain(projectDraftHeading);
		expect(readChangelogs()[0]).toContain(previousProjectNotes.split('## [0.0.1] - ')[1]!);
		expect(changes.project.nextVersion).toBe('0.0.2');
		expect(changes.changes.map(({ component }: { component: string }) => component)).toEqual(['lib', 'preview']);
		const initial = readChangelogs();
		expect(initial[2]).not.toContain('0.9.9');
		const expectedFix = /Select the correct native package/gu;
		for (const notes of initial.slice(0, 3)) {
			expect(notes.match(expectedFix)).toHaveLength(1);
			expect(notes.match(/Preserve the resolved native target/gu)).toHaveLength(1);
			expect(notes).not.toContain('Explain what the resolver does');
			expect(notes).not.toContain('Cover more resolver examples');
		}
		expect(initial[1]).not.toContain('Updated YamPdf Core');
		expect(initial[3]).toBe(unchangedCore);

		const preparePaths = ['package.json', 'releases', ...paths, 'bindings/lib/package.json'];
		commit('chore(release): prepare fixture', ...preparePaths);
		const prepared = git(['rev-parse', 'HEAD'], fixture.root).trim();
		prepare();
		expect(readChangelogs()).toEqual(initial);
		const notes = buildReleaseNotes({ root: fixture.root, revision: prepared, repositoryUrl: 'https://github.com/example/yampdf' });
		for (const tag of ['v0.0.2', 'lib/v0.1.1', 'preview/v0.1.1']) {
			expect(notes.byTag[tag]?.match(expectedFix)).toHaveLength(1);
			expect(notes.byTag[tag]?.match(/Preserve the resolved native target/gu)).toHaveLength(1);
		}
		expect(notes.byTag['core/v0.1.0']).not.toMatch(expectedFix);

		for (const tag of ['v0.0.2', 'lib/v0.1.1', 'preview/v0.1.1', 'lib/v99.0.0-preview']) {
			tagRelease(tag, prepared);
		}
		write(shared, resolver + "\nexport const selection = 'linux-x64-musl';\n");
		commit('fix(runtime): cover a later shared change', shared);
		prepare();
		const afterTag = readChangelogs();
		const publishedHeadings = ['\n## [0.0.2] - ', '\n## 0.1.1 - ', '\n## 0.1.1 - '];
		for (const [index, heading] of publishedHeadings.entries()) {
			expect(afterTag[index]).toContain('Cover a later shared change');
			const original = initial[index]!;
			const publishedStart = original.indexOf(heading);
			expect(publishedStart).toBeGreaterThan(0);
			expect(afterTag[index]?.slice(afterTag[index]!.indexOf(heading))).toBe(original.slice(publishedStart));
		}
		expect(afterTag[3]).toBe(unchangedCore);
	} finally {
		fixture.cleanup();
	}
}, 30_000);

test('replanning replaces only the superseded untagged component draft', () => {
	const fixture = createFixture();
	try {
		const registry = loadRegistry(ROOT);
		const changelog = join(fixture.root, registry.components.ts!.path, 'CHANGELOG.md');
		mkdirSync(dirname(changelog), { recursive: true });
		const history = '## 0.9.0 - 2026-01-01\n\nCertified historical notes.\n';
		const draft = '## 0.9.1 - 2026-01-02\n\nSuperseded draft notes.\n\n';
		writeFileSync(changelog, `# TypeScript SDK\n\n${draft}${history}`);
		git(['tag', '-am', 'Historical TypeScript release', 'ts/v0.9.0'], fixture.root);
		const plan = {
			baseline: fixture.baseline,
			target: fixture.baseline,
			components: [{
				component: 'ts',
				reason: 'The public API gained an entry',
				apiChange: { added: ['inspect'], changed: [], deprecated: [], removed: [] },
			}],
		};
		const refresh = (previous: string, next: string) => (
			writeComponentChangelogs(plan, registry, { ts: next }, null, fixture.root, { ts: previous })
		);
		expect(refresh('0.9.1', '0.10.0')).toHaveLength(1);
		const completed = readFileSync(changelog, 'utf8');
		expect(completed).toContain('## 0.10.0 - ');
		expect(completed).not.toContain('0.9.1');
		expect(completed).toEndWith(history);
		expect(refresh('0.10.0', '0.10.0')).toEqual([]);
		expect(readFileSync(changelog, 'utf8')).toBe(completed);
		const reopened = `# TypeScript SDK\n\n${history}`;
		writeFileSync(changelog, reopened);
		expect(refresh('0.9.0', '0.10.0')).toHaveLength(1);
		expect(readFileSync(changelog, 'utf8')).toEndWith(history);
	} finally {
		fixture.cleanup();
	}
});
