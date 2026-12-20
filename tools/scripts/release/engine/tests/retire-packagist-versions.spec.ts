import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, symlinkSync, utimesSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createFixture, FIXTURE_PROJECT_TAG } from './fixture.helper.ts';
import { git, ROOT } from '../git.helper.ts';
import type { ComponentDef } from '../registry.helper.ts';
import { phpAliasPackageFingerprint, type PhpDefaultRenderProof } from '../composer-alias-qualification.service.ts';
import { applyRetirement, COMPOSER_METADATA, composerVersions, planRetirement } from '../retire-packagist-versions.script.ts';
import { readPublicConsumerReceipt, validatePublicConsumerReceipt } from '../../../package/public-consumer-receipt.service.ts';
import { normalizedPhpVersion, type RegistryRead } from '../reconcile-packagist.script.ts';
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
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
	fixture.registry.components.ts = { title: 'TS', path: 'bindings/ts', kind: 'ts', registry: 'npm', manifest: 'bindings/ts/package.json', versionField: 'version', tagPrefix: 'ts/v', dependsOn: ['core'], publishable: true, publicApi: [], validations: [] };
	write('releases/components.json', { ...fixture.registry, components: { ...fixture.registry.components, php: { title: 'PHP', path: 'bindings/php', kind: 'php', registry: 'packagist', manifest: 'bindings/php/composer.json', versionField: 'version', tagPrefix: 'php/v', dependsOn: ['core'], publicApi: [], validations: [] } } });
	write('bindings/ts/package.json', { name: 'yampdf', version: '0.1.0' });
	write('bindings/php/composer.json', { name: 'yampdf/yampdf', version: '0.1.0' });
	write('composer.json', { name: 'yampdf/yampdf' });
	write('package.json', { version: '9.0.0' });
	const wrongRevision = commit('fixture historic wrong project Composer listing');
	tag('v9.0.0', wrongRevision);
	write('package.json', { version: '9.0.1-alpha.1' });
	const secondWrongRevision = commit('fixture second historic wrong listing');
	tag('v9.0.1-alpha.1', secondWrongRevision);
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
	write('releases/compatibility.json', { components: { php: { version: '0.1.1', coreVersion: '0.1.0' } } });
	const source = commit('fix(php): prepare independent candidate');
	const proof: PhpDefaultRenderProof = {
		schemaVersion: 1, kind: 'php-installed-default-render', component: 'php', version: '0.1.1', sourceCommit: source,
		packageFingerprint: phpAliasPackageFingerprint(source, fixture.root), workerManifestSha256: digest(readFileSync(join(fixture.root, 'bindings/php/src/worker-assets.json'), 'utf8')),
		workerSha256: 'a'.repeat(64), workerBytes: 64, platform: 'linux-x64-glibc', measuredAt: new Date().toISOString(),
		candidateReceipt: { schemaVersion: 1, component: 'php', commit: source, version: '0.1.1', artifacts: [{ file: 'candidate.zip', bytes: 7, sha256: 'b'.repeat(64) }], consumers: [{ platform: 'linux-x64-glibc', archives: ['b'.repeat(64)] }] },
		engineActivation: { version: 'fixture-browser', platform: 'linux-x64-glibc', archiveSha256: 'e'.repeat(64), binarySha256: 'f'.repeat(64), recordJson: JSON.stringify({ version: 'fixture-browser', sha256: 'e'.repeat(64), binarySha256: 'f'.repeat(64) }), recordSha256: digest(JSON.stringify({ version: 'fixture-browser', sha256: 'e'.repeat(64), binarySha256: 'f'.repeat(64) })), cacheRelativePath: 'runtime-cache/yampdf/engine/fixture-browser/linux-x64-glibc/engine.lock.json', executableRelativePath: 'runtime-cache/yampdf/engine/fixture-browser/linux-x64-glibc/fixture-browser/browser' },
		consumer: { runtime: 'synthetic PHP fixture', installedReference: source, installedRootComposerSha256: digest(readFileSync(join(fixture.root, 'composer.json'), 'utf8')), archiveFormat: 'zip', defaultHtml: 'passed', coldCache: true, engineOverride: false, workerOverride: false, pages: 1, pdfSha256: 'c'.repeat(64), qpdf: 'passed', textOracle: 'passed', cleanup: 'passed' },
	};
	return { ...fixture, registry, php, source, proof, write, commit, tag, run, workerRevision, wrongRevision, secondWrongRevision };
}
function ledgerWithProof(proof: PhpDefaultRenderProof, component?: unknown) {
	return { versions: { core: '0.2.0', lib: '0.1.0', php: proof.version }, published: {}, components: component ? { php: component } : {}, lastRelease: { versions: { core: '0.1.0', lib: '0.1.0', php: '0.1.0' } }, composerAliasQualifications: { php: { versions: { [proof.version]: proof } } } };
}

function cleanupFixture(second = false) {
	const fixture = qualificationFixture();
	fixture.write('releases/state.json', ledgerWithProof(fixture.proof));
	const phpCommit = fixture.commit('fixture qualified Composer release');
	for (const tag of ['v0.2.0', 'php/v0.1.1', '0.1.1']) fixture.tag(tag, phpCommit);
	fixture.tag('ts/v0.1.0', fixture.workerRevision);
	fixture.run('update-ref', 'refs/remotes/origin/main', phpCommit);
	fixture.write('releases/state.json', { registryObservations: { packagist: { schemaVersion: 1, endpoint: 'https://packagist.org/packages/yampdf/yampdf.json', package: 'yampdf/yampdf', reservations: [
		{ version: 'v9.0.0', normalized: '9.0.0.0', sourceReference: fixture.wrongRevision, distReference: fixture.wrongRevision, firstObservedAt: new Date().toISOString(), firstBodySha256: 'a'.repeat(64) },
		...(second ? [{ version: 'v9.0.1-alpha.1', normalized: '9.0.1.0-alpha1', sourceReference: fixture.secondWrongRevision, distReference: fixture.secondWrongRevision, firstObservedAt: new Date().toISOString(), firstBodySha256: 'a'.repeat(64) }] : []),
	] } } });
	fixture.commit('fixture reviewed immutable observation ledger');
	const worker = JSON.parse(readFileSync(join(fixture.root, 'bindings/php/src/worker-assets.json'), 'utf8'));
	const integrity = `sha512-${Buffer.from('synthetic public package integrity').toString('base64')}`;
	const receipt = (kind: 'php' | 'npm') => {
		const version = kind === 'php' ? '0.1.1' : '0.1.0';
		const render = { version: { bindingVersion: version, coreVersion: '0.1.0' }, noWorkerProcessRemained: true,
			pages: 1, size: 'A5', bytes: 100, sha256: 'b'.repeat(64), text: `YamPdf public ${kind} installed default render`, milliseconds: 100 };
		return { kind, expectedVersion: version, expectedCommit: kind === 'php' ? phpCommit : fixture.workerRevision,
			exactConstraint: kind === 'php', result: 'passed', importInert: true, scratchRemoved: true,
			registry: kind === 'php' ? { installed: version, runtime: '8.4', source: source(phpCommit), dist: dist(phpCommit) }
				: { installed: version, runtime: 'v24', tags: { latest: version }, integrity, topLevelPackages: ['yampdf'] },
			worker: { releaseTag: worker.releaseTag, revision: worker.revision, coreVersion: worker.coreVersion, sha256: 'a'.repeat(64), bytes: 64 },
			engine: { version: 'fixture-browser', archiveSha256: 'e'.repeat(64), binarySha256: 'f'.repeat(64), recordSha256: 'c'.repeat(64) }, cold: render, warm: render };
	};
	const phpProof = receipt('php');
	const npmProof = receipt('npm');
	const state = { present: true, secondPresent: second, failSecond: false, remove: true, deleteStatus: 204, stale: false, wrongSource: false, secretFailure: false, aliasDrift: false, driftAfterDelete: false, mirrorDelayReads: 0, pendingAbsence: 0 };
	const calls: Array<{ url: string; method: string; auth: boolean }> = [];
	const row = (version: string, commit: string) => ({ name: 'yampdf/yampdf', version, version_normalized: normalizedPhpVersion(version.replace(/^v/u, '')), source: source(commit), dist: dist(commit) });
	const rows = () => [row('0.1.1', state.aliasDrift ? fixture.workerRevision : phpCommit), ...((state.present || state.pendingAbsence > 0) ? [row('v9.0.0', state.wrongSource ? fixture.workerRevision : fixture.wrongRevision)] : []), ...(state.secondPresent ? [row('v9.0.1-alpha.1', fixture.secondWrongRevision)] : []), row('v10.0.0', fixture.workerRevision), { version: 'dev-main' }];
	const read: RegistryRead = async (url, options) => {
		calls.push({ url, method: options.method ?? 'GET', auth: new Headers(options.headers).has('authorization') });
		if (options.method === 'DELETE') {
			if (state.secretFailure) throw new Error('Bearer synthetic-user:NEVER_LOG_THIS_SECRET');
			const secondTarget = url.endsWith('/v9.0.1-alpha.1');
			const status = secondTarget && state.failSecond ? 403 : state.deleteStatus;
			if (state.remove && [204, 404].includes(status)) {
				state.aliasDrift = state.driftAfterDelete;
				if (secondTarget) state.secondPresent = false;
				else if (state.mirrorDelayReads > 0) { state.present = false; state.pendingAbsence = state.mirrorDelayReads; }
				else state.present = false;
			}
			return new Response(null, { status });
		}
		const headers = { date: new Date().toUTCString(), age: state.stale ? '301' : '0' };
		if (url === COMPOSER_METADATA) {
			const response = new Response(JSON.stringify({ packages: { 'yampdf/yampdf': rows() } }), { headers });
			if (state.pendingAbsence > 0 && --state.pendingAbsence === 0) state.present = false;
			return response;
		}
		if (url === 'https://packagist.org/packages/yampdf/yampdf.json') throw new Error('Cached UI inventory must not gate current Composer truth');
		if (url.endsWith('/dist-tags')) return new Response(JSON.stringify({ latest: '0.1.0' }), { headers });
		if (url === 'https://registry.npmjs.org/yampdf/0.1.0') return new Response(JSON.stringify({ name: 'yampdf', version: '0.1.0', gitHead: fixture.workerRevision, dist: { integrity } }), { headers });
		if (url === `https://api.github.com/repos/CartagoGit/yampdf/releases/tags/${worker.releaseTag}`) return new Response(JSON.stringify({ tag_name: worker.releaseTag, draft: false, assets: worker.assets.map((asset: { filename: string; bytes: number; sha256: string }) => ({ name: asset.filename, size: asset.bytes, digest: `sha256:${asset.sha256}` })) }));
		throw new Error('Unexpected mocked metadata route');
	};
	return { ...fixture, phpCommit, phpProof, npmProof, state, read, calls, worker };
}
function source(commit: string) { return { type: 'git', url: 'https://github.com/CartagoGit/yampdf.git', reference: commit }; }
function dist(commit: string) { return { type: 'zip', url: `https://api.github.com/repos/CartagoGit/yampdf/zipball/${commit}`, reference: commit }; }
const credentials = () => ({ username: 'synthetic-user', token: 'NEVER_LOG_THIS_SECRET' });

test('dry-run requires real public receipt shape and exact known historical source, never auth or writes', async () => {
	const fixture = cleanupFixture();
	try {
		const plan = await planRetirement(fixture.root, 'v0.2.0', fixture.phpProof, fixture.npmProof, fixture.read);
		expect(plan.targets.map(target => target.version)).toEqual(['v9.0.0']);
		expect(plan.ignored).toEqual(['0.1.1', 'v10.0.0']);
		expect(fixture.calls.every(call => call.method === 'GET' && !call.auth)).toBe(true);
		expect(fixture.calls.some(call => call.url === 'https://packagist.org/packages/yampdf/yampdf.json')).toBe(false);
		for (const changed of [{ result: 'failed' }, { kind: 'php-installed-default-render' }, { exactConstraint: false }, { importInert: false }, { scratchRemoved: false }, { warm: {} }]) {
			await expect(planRetirement(fixture.root, 'v0.2.0', { ...fixture.phpProof, ...changed }, fixture.npmProof, fixture.read)).rejects.toThrow();
		}
		fixture.state.wrongSource = true;
		await expect(planRetirement(fixture.root, 'v0.2.0', fixture.phpProof, fixture.npmProof, fixture.read)).rejects.toThrow('source changed');
	} finally { fixture.cleanup(); }
}, 30_000);

test('explicit apply is sequential version-only and re-observes absence; rerun skips removed versions', async () => {
	const fixture = cleanupFixture();
	try {
		const plan = await planRetirement(fixture.root, 'v0.2.0', fixture.phpProof, fixture.npmProof, fixture.read);
		expect(await applyRetirement(plan, fixture.read, credentials)).toEqual({ status: 'completed', completed: [{ version: 'v9.0.0', status: 'removed' }] });
		const writes = fixture.calls.filter(call => call.method === 'DELETE');
		expect(writes).toEqual([{ url: 'https://packagist.org/api/packages/yampdf/yampdf/versions/v9.0.0', method: 'DELETE', auth: true }]);
		const again = await planRetirement(fixture.root, 'v0.2.0', fixture.phpProof, fixture.npmProof, fixture.read);
		expect(await applyRetirement(again, fixture.read, credentials)).toMatchObject({ status: 'completed', completed: [{ status: 'already-absent' }] });
		expect(fixture.calls.filter(call => call.method === 'DELETE')).toHaveLength(1);
	} finally { fixture.cleanup(); }
}, 30_000);

test('bounded polling tolerates delayed Packagist disappearance without repeating DELETE', async () => {
	const fixture = cleanupFixture();
	try {
		const plan = await planRetirement(fixture.root, 'v0.2.0', fixture.phpProof, fixture.npmProof, fixture.read);
		fixture.state.mirrorDelayReads = 2;
		const result = await applyRetirement(plan, fixture.read, credentials, async () => undefined);
		expect(result).toEqual({ status: 'completed', completed: [{ version: 'v9.0.0', status: 'removed' }] });
		expect(fixture.calls.filter(call => call.method === 'DELETE')).toHaveLength(1);
	} finally { fixture.cleanup(); }
}, 30_000);

test('bounded polling stops on timeout or certified alias drift and never advances', async () => {
	const timeoutFixture = cleanupFixture(true);
	try {
		const plan = await planRetirement(timeoutFixture.root, 'v0.2.0', timeoutFixture.phpProof, timeoutFixture.npmProof, timeoutFixture.read);
		timeoutFixture.state.mirrorDelayReads = 30;
		const result = await applyRetirement(plan, timeoutFixture.read, credentials, async () => undefined);
		expect(result).toMatchObject({ status: 'stopped', completed: [], failedVersion: 'v9.0.0' });
		expect(timeoutFixture.calls.filter(call => call.method === 'DELETE')).toHaveLength(1);
	} finally { timeoutFixture.cleanup(); }

	const driftFixture = cleanupFixture(true);
	try {
		const plan = await planRetirement(driftFixture.root, 'v0.2.0', driftFixture.phpProof, driftFixture.npmProof, driftFixture.read);
		driftFixture.state.driftAfterDelete = true;
		const result = await applyRetirement(plan, driftFixture.read, credentials, async () => undefined);
		expect(result).toMatchObject({ status: 'stopped', completed: [], failedVersion: 'v9.0.0' });
		expect(driftFixture.calls.filter(call => call.method === 'DELETE')).toHaveLength(1);
		expect(JSON.stringify(result)).not.toContain('NEVER_LOG_THIS_SECRET');
	} finally { driftFixture.cleanup(); }
}, 30_000);

test('404 needs absence confirmation; auth failures, stale responses, unconfirmed deletion and secret-bearing errors stop safely', async () => {
	for (const mode of ['already-removed', 'forbidden', 'not-removed', 'secret-error', 'stale'] as const) {
		const fixture = cleanupFixture();
		try {
			const plan = await planRetirement(fixture.root, 'v0.2.0', fixture.phpProof, fixture.npmProof, fixture.read);
			if (mode === 'already-removed') fixture.state.deleteStatus = 404;
			if (mode === 'forbidden') fixture.state.deleteStatus = 403;
			if (mode === 'not-removed') fixture.state.remove = false;
			if (mode === 'secret-error') fixture.state.secretFailure = true;
			if (mode === 'stale') fixture.state.stale = true;
			const result = await applyRetirement(plan, fixture.read, credentials, mode === 'not-removed' ? async () => undefined : undefined);
			expect(result.status).toBe(mode === 'already-removed' ? 'completed' : 'stopped');
			expect(JSON.stringify(result)).not.toContain('NEVER_LOG_THIS_SECRET');
			if (mode === 'stale') expect(fixture.calls.filter(call => call.method === 'DELETE')).toHaveLength(0);
		} finally { fixture.cleanup(); }
	}
}, 30_000);

test('forged or changed plans, missing credentials and changed reservation ledger cannot mutate', async () => {
	const fixture = cleanupFixture();
	try {
		const initialLedger = readFileSync(join(fixture.root, 'releases/state.json'), 'utf8');
		const plan = await planRetirement(fixture.root, 'v0.2.0', fixture.phpProof, fixture.npmProof, fixture.read);
		await expect(applyRetirement(JSON.parse(JSON.stringify(plan)), fixture.read, credentials)).rejects.toThrow('verified in this process');
		await expect(applyRetirement(plan, fixture.read, () => ({ username: undefined, token: undefined }))).rejects.toThrow('environment credentials');
		fixture.write('releases/state.json', { changedByOwner: true });
		expect(await applyRetirement(plan, fixture.read, credentials)).toMatchObject({ status: 'stopped', completed: [] });
		expect(fixture.calls.filter(call => call.method === 'DELETE')).toHaveLength(0);
		fixture.write('releases/state.json', initialLedger);
		let changed = false;
		await expect(planRetirement(fixture.root, 'v0.2.0', fixture.phpProof, fixture.npmProof, async (url, options) => {
			if (url === COMPOSER_METADATA && !changed) { fixture.write('releases/state.json', { changedDuringNetwork: true }); changed = true; }
			return fixture.read(url, options);
		})).rejects.toThrow('changed during planning');
	} finally { fixture.cleanup(); }
}, 30_000);

test('Composer minifier expansion preserves references, rejects __unset identity loss and unknown protocols', async () => {
	const entries = [
		{ name: 'yampdf/yampdf', version: '0.1.1', version_normalized: '0.1.1.0', source: source('a'.repeat(40)), dist: dist('a'.repeat(40)) },
		{ version: 'v9.0.0', version_normalized: '9.0.0.0' },
	];
	const read: RegistryRead = async () => new Response(JSON.stringify({ minified: 'composer/2.0', packages: { 'yampdf/yampdf': entries } }), { headers: { date: new Date().toUTCString() } });
	expect((await composerVersions(read)).get('9.0.0.0')?.sourceReference).toBe('a'.repeat(40));
	await expect(composerVersions(async () => new Response(JSON.stringify({ minified: 'unknown', packages: {} }), { headers: { date: new Date().toUTCString() } }))).rejects.toThrow('Unsupported');
	await expect(composerVersions(async () => new Response(JSON.stringify({ minified: 'composer/2.0', packages: { 'yampdf/yampdf': [entries[0], { ...entries[1], source: '__unset' }] } }), { headers: { date: new Date().toUTCString() } }))).rejects.toThrow();
});

test('partial multi-version results retain the first confirmed success and stop on the second failure', async () => {
	const fixture = cleanupFixture(true);
	try {
		const plan = await planRetirement(fixture.root, 'v0.2.0', fixture.phpProof, fixture.npmProof, fixture.read);
		fixture.state.failSecond = true;
		const result = await applyRetirement(plan, fixture.read, credentials);
		expect(result).toMatchObject({ status: 'stopped', completed: [{ version: 'v9.0.0', status: 'removed' }], failedVersion: 'v9.0.1-alpha.1' });
		expect(fixture.state.present).toBe(false);
		expect(fixture.state.secondPresent).toBe(true);
		expect(fixture.calls.filter(call => call.method === 'DELETE').map(call => call.url)).toEqual([
			'https://packagist.org/api/packages/yampdf/yampdf/versions/v9.0.0',
			'https://packagist.org/api/packages/yampdf/yampdf/versions/v9.0.1-alpha.1',
		]);
	} finally { fixture.cleanup(); }
}, 30_000);

test('public receipts require actual oracle, worker and engine fields; stale and symlink receipt files are refused', () => {
	const fixture = cleanupFixture();
	try {
		const proof = fixture.phpProof;
		const expected = { kind: 'php' as const, version: '0.1.1', commit: fixture.phpCommit, worker: fixture.worker,
			engine: { version: 'fixture-browser', archiveSha256: 'e'.repeat(64) } };
		expect(validatePublicConsumerReceipt(proof, expected).sha256).toHaveLength(64);
		for (const changed of [
			{ ...proof, cold: { ...proof.cold, pages: 2 } },
			{ ...proof, warm: { ...proof.warm, noWorkerProcessRemained: false } },
			{ ...proof, cold: { ...proof.cold, text: 'inspect only' } },
			{ ...proof, worker: { ...proof.worker, sha256: 'b'.repeat(64) } },
			{ ...proof, engine: { ...proof.engine, archiveSha256: 'b'.repeat(64) } },
			{ ...proof, registry: { ...proof.registry, source: { type: 'git', url: 'file:///local-candidate', reference: fixture.phpCommit } } },
		]) expect(() => validatePublicConsumerReceipt(changed, expected)).toThrow();
		const path = join(fixture.root, 'public-proof.json');
		writeFileSync(path, JSON.stringify(proof));
		expect(readPublicConsumerReceipt(path)).toEqual(proof);
		symlinkSync(path, `${path}.link`);
		expect(() => readPublicConsumerReceipt(`${path}.link`)).toThrow('regular file');
		utimesSync(path, new Date(0), new Date(0));
		expect(() => readPublicConsumerReceipt(path)).toThrow('fresh');
	} finally { fixture.cleanup(); }
}, 30_000);

test('qualified public PHP cleanup does not wait for an unrelated pending npm publication', async () => {
	const fixture = cleanupFixture();
	try {
		const withoutNpm: RegistryRead = async (url, options) => {
			if (url.startsWith('https://registry.npmjs.org/')) throw new Error('Unrelated npm publication is pending');
			return fixture.read(url, options);
		};
		const plan = await planRetirement(fixture.root, 'v0.2.0', fixture.phpProof, undefined, withoutNpm);
		expect(plan.npm).toBeUndefined();
		expect(plan.proofs.npm).toBeUndefined();
		expect(fixture.calls.some(call => call.url.startsWith('https://registry.npmjs.org/'))).toBe(false);
		expect(await applyRetirement(plan, withoutNpm, credentials)).toMatchObject({ status: 'completed', completed: [{ version: 'v9.0.0', status: 'removed' }] });
		await expect(planRetirement(fixture.root, 'v0.2.0', { ...fixture.phpProof, result: 'failed' }, undefined, withoutNpm)).rejects.toThrow('Public consumer proof rejected');
	} finally { fixture.cleanup(); }
}, 30_000);
