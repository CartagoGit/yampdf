import { expect, test } from 'bun:test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { copyReleaseEngineFixture, createFixture, FIXTURE_PROJECT_TAG } from './fixture.helper.ts';
import { git, ROOT } from '../git.helper.ts';
import { loadRegistryAt, projectRootComposerManifest, type ComponentDef } from '../registry.helper.ts';
import { composerAliasQualificationAt, phpAliasPackageFingerprint, qualifiedComposerTagAt, type PhpDefaultRenderProof } from '../composer-alias-qualification.service.ts';
import { phpWorkerAdoptionAt } from '../php-worker-adoption.service.ts';
import { planTags } from '../tag.script.ts';
import { loadPublishedState, planRelease, prepareAlphaQualificationRepairIntent } from '../planner.service.ts';

const digest = (text: string) => createHash('sha256').update(text).digest('hex');
function qualificationFixture() {
	const fixture = createFixture();
	const run = (...args: string[]) => git(args, fixture.root).trim();
	run('checkout', '-q', fixture.baseline);
	const write = (path: string, value: unknown) => {
		mkdirSync(dirname(join(fixture.root, path)), { recursive: true });
		writeFileSync(join(fixture.root, path), typeof value === 'string' ? value : JSON.stringify(value));
	};
	const commit = (subject: string) => { run('add', '-A'); run('-c', 'user.name=Qualification fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', subject); return run('rev-parse', 'HEAD'); };
	const tag = (name: string, revision: string) => run('-c', 'user.name=Qualification fixture', '-c', 'user.email=fixture@example.invalid', 'tag', '-a', name, revision, '-m', 'fixture certified release');
	write('package.json', { version: FIXTURE_PROJECT_TAG.slice(1) });
	write('core/toolchain/chrome-headless-shell.json', { version: 'fixture-browser', revoked: [], targets: { 'linux-x64-glibc': { sha256: 'e'.repeat(64), archiveRoot: 'fixture-browser', executable: 'browser' } } });
	const workerRevision = commit('chore(release): fixture published worker');
	run('tag', '-d', FIXTURE_PROJECT_TAG); tag(FIXTURE_PROJECT_TAG, workerRevision);
	run('update-ref', 'refs/remotes/origin/main', workerRevision);
	const php: ComponentDef = {
		title: 'Fixture PHP', path: 'bindings/php', kind: 'php', registry: 'packagist', manifest: 'bindings/php/composer.json', versionField: 'version', tagPrefix: 'php/v',
		composerVersionAlias: true, composerAliasQualification: 'installed-default-render-v1', productionInputs: ['composer.json'], dependsOn: ['core'], publishable: true, publicApi: [], validations: [],
	};
	const registry = { ...fixture.registry, components: { ...fixture.registry.components, php } };
	write('releases/components.json', registry);
	const assets = JSON.parse(readFileSync(join(ROOT, 'product/yampdf/bindings/php/src/worker-assets.json'), 'utf8'));
	Object.assign(assets, { releaseTag: FIXTURE_PROJECT_TAG, revision: workerRevision, coreVersion: '0.1.0' });
	for (const asset of assets.assets) Object.assign(asset, { sha256: 'a'.repeat(64), bytes: 64 });
	write('bindings/php/src/worker-assets.json', `${JSON.stringify(assets, null, 2)}\n`);
	write('bindings/php/src/VersionConstant.php', '<?php final class VersionConstant { public const CORE_VERSION = "0.1.0"; }\n');
	write('bindings/php/src/Client.php', '<?php final class Client {}\n');
	write('bindings/php/composer.json', { name: 'yampdf/yampdf', version: '0.1.1', extra: { 'yampdf-core': '>=0.1.0 <0.2.0' }, autoload: { 'psr-4': { 'YamPdf\\': 'src/' }, files: [] } });
	write('composer.json', { name: 'yampdf/yampdf', version: '0.1.1', autoload: { 'psr-4': { 'YamPdf\\': 'bindings/php/src/' }, files: [] } });
	write('package.json', { version: '0.2.0' });
	write('core/Cargo.toml', '[package]\nname = "fixture-core"\nversion = "0.2.0"\n');
	write('releases/state.json', { versions: { core: '0.2.0', lib: '0.1.0', php: '0.1.1' }, published: {}, lastRelease: { versions: { core: '0.1.0', lib: '0.1.0', php: '0.1.0' } } });
	const source = commit('fix(php): prepare independent candidate');
	const proof: PhpDefaultRenderProof = {
		schemaVersion: 1, kind: 'php-installed-default-render', component: 'php', version: '0.1.1', sourceCommit: source,
		packageFingerprint: phpAliasPackageFingerprint(source, fixture.root), workerManifestSha256: digest(readFileSync(join(fixture.root, 'bindings/php/src/worker-assets.json'), 'utf8')),
		workerSha256: 'a'.repeat(64), workerBytes: 64, platform: 'linux-x64-glibc', measuredAt: new Date().toISOString(),
		candidateReceipt: { schemaVersion: 1, component: 'php', commit: source, version: '0.1.1', artifacts: [{ file: 'candidate.zip', bytes: 7, sha256: 'b'.repeat(64) }], consumers: [{ platform: 'linux-x64-glibc', archives: ['b'.repeat(64)] }] },
		engineActivation: { version: 'fixture-browser', platform: 'linux-x64-glibc', archiveSha256: 'e'.repeat(64), binarySha256: 'f'.repeat(64), recordJson: JSON.stringify({ version: 'fixture-browser', sha256: 'e'.repeat(64), binarySha256: 'f'.repeat(64) }), recordSha256: digest(JSON.stringify({ version: 'fixture-browser', sha256: 'e'.repeat(64), binarySha256: 'f'.repeat(64) })), cacheRelativePath: 'runtime-cache/yampdf/engine/fixture-browser/linux-x64-glibc/engine.lock.json', executableRelativePath: 'runtime-cache/yampdf/engine/fixture-browser/linux-x64-glibc/fixture-browser/browser' },
		consumer: { runtime: 'synthetic PHP fixture', installedReference: source, installedRootComposerSha256: digest(readFileSync(join(fixture.root, 'composer.json'), 'utf8')), archiveFormat: 'zip', defaultHtml: 'passed', coldCache: true, engineOverride: false, workerOverride: false, pages: 1, pdfSha256: 'c'.repeat(64), qpdf: 'passed', textOracle: 'passed', cleanup: 'passed' },
	};
	return { ...fixture, registry, php, source, proof, write, commit, tag, run };
}
function ledgerWithProof(proof: PhpDefaultRenderProof, component?: unknown) {
	return { versions: { core: '0.2.0', lib: '0.1.0', php: proof.version }, published: {}, components: component ? { php: component } : {}, lastRelease: { versions: { core: '0.1.0', lib: '0.1.0', php: '0.1.0' } }, composerAliasQualifications: { php: { versions: { [proof.version]: proof } } } };
}

test('missing default-render evidence defers numeric alias without blocking primary PHP or core tags', () => {
	const fixture = qualificationFixture();
	try {
		expect(phpWorkerAdoptionAt(fixture.source, fixture.root)?.coreVersion).toBe('0.1.0');
		const status = composerAliasQualificationAt(fixture.php, '0.1.1', fixture.source, fixture.root);
		expect(status.status).toBe('deferred'); expect(status.workerReleaseTag).toBe(FIXTURE_PROJECT_TAG);
		const tags = planTags('0.2.0', { core: '0.2.0', php: '0.1.1', lib: '0.1.0' }, { core: '0.1.0', php: '0.1.0', lib: '0.1.0' }, fixture.registry, { revision: fixture.source, root: fixture.root });
		expect(tags.map(tag => tag.tag)).toEqual(['v0.2.0', 'core/v0.2.0', 'php/v0.1.1']);
		expect(qualifiedComposerTagAt(fixture.php, '0.1.1', fixture.source, fixture.root)).toBeNull();
	} finally { fixture.cleanup(); }
});

test('a durable proof binds exact package/worker inputs without containing its own future ledger commit', () => {
	const fixture = qualificationFixture();
	try {
		fixture.write('releases/state.json', ledgerWithProof(fixture.proof));
		const recorded = fixture.commit('chore(release): record installed default-render proof');
		expect(recorded).not.toBe(fixture.proof.sourceCommit);
		expect(phpAliasPackageFingerprint(recorded, fixture.root)).toBe(fixture.proof.packageFingerprint);
		const first = composerAliasQualificationAt(fixture.php, '0.1.1', recorded, fixture.root);
		expect(first.status).toBe('qualified');
		expect(composerAliasQualificationAt(fixture.php, '0.1.1', recorded, fixture.root)).toEqual(first);
		expect(qualifiedComposerTagAt(fixture.php, '0.1.1', recorded, fixture.root)).toBe('0.1.1');
		fixture.write('bindings/php/src/Client.php', '<?php final class Client { public function changed() {} }');
		const changed = fixture.commit('fix(php): change runtime inputs after proof');
		expect(composerAliasQualificationAt(fixture.php, '0.1.1', changed, fixture.root).status).toBe('deferred');
	} finally { fixture.cleanup(); }
});

test('inspect-only, overrides, warm caches, wrong worker, archive and package identities cannot qualify', () => {
	const fixture = qualificationFixture();
	try {
		for (const mutate of [
			(proof: PhpDefaultRenderProof) => { proof.consumer.defaultHtml = 'inspect-only' as never; },
			(proof: PhpDefaultRenderProof) => { proof.consumer.engineOverride = true as never; },
			(proof: PhpDefaultRenderProof) => { proof.consumer.workerOverride = true as never; },
			(proof: PhpDefaultRenderProof) => { proof.consumer.coldCache = false as never; },
			(proof: PhpDefaultRenderProof) => { proof.workerSha256 = 'f'.repeat(64); },
			(proof: PhpDefaultRenderProof) => { proof.candidateReceipt.consumers[0]!.archives = ['f'.repeat(64)]; },
			(proof: PhpDefaultRenderProof) => { proof.packageFingerprint = 'f'.repeat(64); },
			(proof: PhpDefaultRenderProof) => { proof.engineActivation.archiveSha256 = 'f'.repeat(64); },
			(proof: PhpDefaultRenderProof) => { proof.engineActivation.binarySha256 = 'e'.repeat(64); },
			(proof: PhpDefaultRenderProof) => { proof.consumer.installedReference = 'f'.repeat(40); },
		]) {
			const proof = structuredClone(fixture.proof); mutate(proof);
			fixture.write('releases/state.json', ledgerWithProof(proof));
			const revision = fixture.commit('fixture invalid qualification');
			expect(composerAliasQualificationAt(fixture.php, '0.1.1', revision, fixture.root).status).toBe('deferred');
		}
	} finally { fixture.cleanup(); }
}, 20_000);

test('a recorded deferred PHP version cannot acquire a late alias on a later project release', () => {
	const fixture = qualificationFixture();
	try {
		const reason = 'Recorded prerequisite release: worker default render not qualified';
		fixture.write('releases/state.json', ledgerWithProof(fixture.proof, { releasedVersion: '0.1.1', composerAlias: { status: 'deferred', reason } }));
		const revision = fixture.commit('chore(release): retain deferred version despite a late proof');
		expect(composerAliasQualificationAt(fixture.php, '0.1.1', revision, fixture.root)).toEqual({ status: 'deferred', reason });
		expect(qualifiedComposerTagAt(fixture.php, '0.1.1', revision, fixture.root)).toBeNull();
	} finally { fixture.cleanup(); }
});

test('after corrected PHP baseline, project-only features do not bump PHP or emit an alias', () => {
	const fixture = qualificationFixture();
	try {
		fixture.write('releases/state.json', ledgerWithProof(fixture.proof));
		const baseline = fixture.commit('chore(release): corrected qualified PHP baseline');
		for (const tag of ['v0.2.0', 'core/v0.2.0', 'php/v0.1.1', '0.1.1']) fixture.tag(tag, baseline);
		fixture.run('update-ref', 'refs/remotes/origin/main', baseline);
		const before = readFileSync(join(fixture.root, 'composer.json'), 'utf8');
		fixture.write('apps/preview/README.md', 'Project-only Preview documentation.');
		const target = fixture.commit('feat(preview): improve project-only documentation');
		const plan = planRelease(loadRegistryAt(target, fixture.root)!, { versions: { core: '0.2.0', php: '0.1.1', lib: '0.1.0' }, adopted: { php: '0.1.0' }, revision: baseline }, baseline, target, { preReleaseBumpAsMinor: true, projectMinorForFeatures: true, adoptDependencyAs: 'patch', propagateBreakingToDependents: false }, fixture.root);
		const php = plan.components.find(row => row.component === 'php')!;
		expect(plan.project.nextVersion).not.toBe(plan.project.currentVersion);
		expect(php.nextVersion).toBe('0.1.1'); expect(php.publish).toBe(false); expect(php.bump).toBe('none');
		expect(php.composerAlias).toBeUndefined();
		expect(readFileSync(join(fixture.root, 'composer.json'), 'utf8')).toBe(before);
		const tags = planTags(plan.project.nextVersion, Object.fromEntries(plan.components.map(row => [row.component, row.nextVersion])), { core: '0.2.0', php: '0.1.1', lib: '0.1.0' }, fixture.registry, { revision: target, root: fixture.root });
		expect(tags.some(row => row.tag.startsWith('php/') || row.tag === '0.1.1')).toBe(false);
	} finally { fixture.cleanup(); }
});


test('a later admitted worker qualifies a new PHP version and reanchors the deferred alpha pin on record', () => {
	const fixture = qualificationFixture();
	try {
		for (const tag of ['v0.2.0', 'core/v0.2.0', 'php/v0.1.1']) fixture.tag(tag, fixture.source);
		fixture.run('update-ref', 'refs/remotes/origin/main', fixture.source);
		const anchor = { tag: 'v0.2.0', commit: fixture.source };
		const versions = { core: '0.2.0', lib: '0.1.0', php: '0.1.1' };
		const ledger = {
			versions, published: {}, alphaQualificationTarget: anchor,
			components: { php: { releasedVersion: versions.php, releasedCommit: anchor.commit, composerAlias: { status: 'deferred', reason: 'Prerequisite worker release' } } },
			lastRelease: { tag: anchor.tag, revision: anchor.commit, versions },
		};
		fixture.write('releases/state.json', ledger);
		const worker = JSON.parse(readFileSync(join(fixture.root, 'bindings/php/src/worker-assets.json'), 'utf8'));
		Object.assign(worker, { releaseTag: 'v0.2.0', revision: fixture.source, coreVersion: '0.2.0' });
		for (const asset of worker.assets) Object.assign(asset, { sha256: 'd'.repeat(64), bytes: 100 });
		fixture.write('bindings/php/src/worker-assets.json', `${JSON.stringify(worker, null, 2)}\n`);
		fixture.write('bindings/php/src/VersionConstant.php', '<?php final class VersionConstant { public const CORE_VERSION = "0.2.0"; }');
		const manifest = JSON.parse(readFileSync(join(fixture.root, 'bindings/php/composer.json'), 'utf8'));
		manifest.extra['yampdf-core'] = '>=0.2.0 <0.3.0'; fixture.write('bindings/php/composer.json', manifest);
		const changed = fixture.commit('fix(php): adopt the released default-capable worker');
		const policy = { preReleaseBumpAsMinor: true, projectMinorForFeatures: true, adoptDependencyAs: 'patch', propagateBreakingToDependents: false } as const;
		const planFrom = (revision: string, prepareRepair = false) => planRelease(
			loadRegistryAt(revision, fixture.root)!, loadPublishedState(fixture.root), fixture.source, revision, policy, fixture.root,
			{ prepareAlphaQualificationRepair: prepareRepair },
		);
		expect(planFrom(changed).blockers.join(' ')).toContain('pinned to v0.2.0');
		const plan = planFrom(changed, true);
		expect(plan.blockers).toEqual([]);
		const php = plan.components.find(row => row.component === 'php')!;
		expect(php.publish).toBe(true); expect(php.nextVersion).toBe('0.1.2'); expect(php.adoptedCoreVersion).toBe('0.2.0');
		expect(qualifiedComposerTagAt(fixture.php, '0.1.1', changed, fixture.root)).toBeNull();
		manifest.version = php.nextVersion; fixture.write('bindings/php/composer.json', manifest);
		const adapter = JSON.parse(readFileSync(join(fixture.root, 'composer.json'), 'utf8')); adapter.version = php.nextVersion; fixture.write('composer.json', adapter);
		fixture.write('package.json', { version: plan.project.nextVersion });
		const repair = prepareAlphaQualificationRepairIntent(ledger, php.nextVersion);
		fixture.write('releases/state.json', { ...ledger, versions: { ...versions, php: php.nextVersion }, alphaQualificationRepair: repair });
		const candidate = fixture.commit('chore(release): prepare the independently bumped PHP');
		expect(planFrom(candidate).blockers.join(' ')).toContain('pinned to v0.2.0');
		const proof = structuredClone(fixture.proof);
		Object.assign(proof, { version: php.nextVersion, sourceCommit: candidate, packageFingerprint: phpAliasPackageFingerprint(candidate, fixture.root), workerManifestSha256: digest(readFileSync(join(fixture.root, 'bindings/php/src/worker-assets.json'), 'utf8')), workerSha256: 'd'.repeat(64), workerBytes: 100 });
		Object.assign(proof.candidateReceipt, { version: php.nextVersion, commit: candidate });
		proof.consumer.installedReference = candidate; proof.consumer.installedRootComposerSha256 = digest(readFileSync(join(fixture.root, 'composer.json'), 'utf8'));
		fixture.write('releases/state.json', { ...ledger, versions: { ...versions, php: php.nextVersion }, alphaQualificationRepair: repair, composerAliasQualifications: { php: { versions: { [php.nextVersion]: proof } } } });
		const qualified = fixture.commit('chore(release): record exact installed default-render proof');
		expect(composerAliasQualificationAt(fixture.php, php.nextVersion, qualified, fixture.root).status).toBe('qualified');
		expect(qualifiedComposerTagAt(fixture.php, php.nextVersion, qualified, fixture.root)).toBe(php.nextVersion);
		expect(fixture.run('tag', '--list', php.nextVersion)).toBe('');
		expect(planFrom(qualified).blockers).toEqual([]);

		const projectTag = `v${plan.project.nextVersion}`;
		fixture.tag(projectTag, qualified);
		fixture.tag(`php/v${php.nextVersion}`, qualified);
		fixture.run('update-ref', 'refs/remotes/origin/main', qualified);
		copyReleaseEngineFixture(fixture.root);
		const path = join(fixture.root, 'releases/state.json');
		const originalLedger = readFileSync(path, 'utf8');
		const record = () => Bun.spawnSync([
			process.execPath, '--no-install', join(fixture.root, 'tools/scripts/release/engine/record.script.ts'), `--revision=${qualified}`, `--tag=${projectTag}`,
		], { cwd: fixture.root });
		expect(record().exitCode).not.toBe(0);
		expect(readFileSync(path, 'utf8')).toBe(originalLedger);
		fixture.tag(php.nextVersion, qualified);
		const recorded = record();
		expect(recorded.exitCode, recorded.stderr.toString()).toBe(0);
		const after = readFileSync(path, 'utf8');
		expect(JSON.parse(after)).toMatchObject({
			alphaQualificationTarget: { tag: projectTag, commit: qualified },
			lastRelease: { tag: projectTag, revision: qualified },
			components: { php: { composerTag: php.nextVersion, composerAlias: { status: 'qualified' } } },
		});
		expect(JSON.parse(after)).not.toHaveProperty('alphaQualificationRepair');
		expect(record().exitCode).toBe(0);
		expect(readFileSync(path, 'utf8')).toBe(after);
		fixture.commit('chore(release): record the repair and its new qualification pin');
		fixture.write('core/src/lib.rs', 'pub fn render() -> String { "further work".to_owned() }\n');
		const subsequent = fixture.commit('fix(core): unrelated follow-on work');
		const blocked = planRelease(loadRegistryAt(subsequent, fixture.root)!, loadPublishedState(fixture.root),
			qualified, subsequent, policy, fixture.root);
		expect(blocked.project.nextVersion).not.toBe(plan.project.nextVersion);
		expect(blocked.blockers.join(' ')).toContain(`pinned to ${projectTag}`);
	} finally { fixture.cleanup(); }
}, 20_000);


test('root Composer projection preserves canonical metadata and all independently adopted PHP requirements', () => {
	const path = 'product/yampdf/bindings/php';
	const raw = readFileSync(join(ROOT, path, 'composer.json'), 'utf8');
	const nested = JSON.parse(raw);
	const projected = projectRootComposerManifest(raw, path, nested.version);
	const root = JSON.parse(projected);
	expect(root).toEqual({ ...nested, autoload: { 'psr-4': { 'YamPdf\\': `${path}/src/` }, files: [`${path}/src/functions.php`] } });
	expect(projected).toBe(readFileSync(join(ROOT, 'composer.json'), 'utf8'));
	expect(root.homepage).toBe('https://cartagogit.github.io/yampdf/downloads/php/');
	expect(root.support.source).toBe('https://github.com/CartagoGit/yampdf/tree/main/product/yampdf/bindings/php');
	expect(root.require.php).toBe(nested.require.php);
	expect(root.extra['yampdf-core']).toBe(nested.extra['yampdf-core']);
	const next = { ...nested, version: '0.99.1', description: 'Updated PHP SDK details' };
	expect(JSON.parse(projectRootComposerManifest(JSON.stringify(next), path, next.version))).toMatchObject({ version: next.version, description: next.description });
	expect(() => projectRootComposerManifest(raw, path, next.version)).toThrow('release version');
	expect(() => projectRootComposerManifest(JSON.stringify({ ...nested, name: 'other/package' }), path, nested.version)).toThrow('release version');
	expect(() => projectRootComposerManifest(JSON.stringify({ ...nested, 'autoload-dev': { files: ['tests/bootstrap.php'] } }), path, nested.version)).toThrow('autoload layout');
	expect(() => projectRootComposerManifest(JSON.stringify({ ...nested, autoload: { ...nested.autoload, classmap: ['src/'] } }), path, nested.version)).toThrow('autoload layout');
	for (const file of ['../unowned.php', '/absolute.php', 'C:\\unsafe.php']) {
		expect(() => projectRootComposerManifest(JSON.stringify({ ...nested, autoload: { ...nested.autoload, files: [file] } }), path, nested.version)).toThrow('relative');
	}
});

test('PHP metadata changes bump the SDK and cannot reuse a historical alias qualification', () => {
	const fixture = qualificationFixture();
	try {
		fixture.write('releases/state.json', ledgerWithProof(fixture.proof));
		const baseline = fixture.commit('chore(release): corrected qualified PHP baseline');
		for (const tag of ['v0.2.0', 'core/v0.2.0', 'php/v0.1.1', '0.1.1']) fixture.tag(tag, baseline);
		fixture.run('update-ref', 'refs/remotes/origin/main', baseline);
		const manifest = JSON.parse(readFileSync(join(fixture.root, 'bindings/php/composer.json'), 'utf8'));
		manifest.description = 'Updated PHP SDK details';
		fixture.write('bindings/php/composer.json', manifest);
		fixture.write('composer.json', projectRootComposerManifest(JSON.stringify(manifest), 'bindings/php', manifest.version));
		const changed = fixture.commit('fix(php): correct public package metadata');
		const plan = planRelease(loadRegistryAt(changed, fixture.root)!, { versions: { core: '0.2.0', php: '0.1.1', lib: '0.1.0' }, adopted: { php: '0.1.0' }, revision: baseline }, baseline, changed, { preReleaseBumpAsMinor: true, projectMinorForFeatures: true, adoptDependencyAs: 'patch', propagateBreakingToDependents: false }, fixture.root);
		const php = plan.components.find(row => row.component === 'php')!;
		expect(php.nextVersion).toBe('0.1.2');
		expect(php.publish).toBe(true);
		expect(qualifiedComposerTagAt(fixture.php, '0.1.1', baseline, fixture.root)).toBe('0.1.1');
		expect(qualifiedComposerTagAt(fixture.php, '0.1.1', changed, fixture.root)).toBeNull();
		expect(qualifiedComposerTagAt(fixture.php, '0.1.2', changed, fixture.root)).toBeNull();
	} finally { fixture.cleanup(); }
});
