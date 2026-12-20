import { expect, test } from 'bun:test';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRepositoryFixture } from '../../../cache/repository-cache.service.ts';
import { ROOT } from '../git.helper.ts';
import { packagistExpectation, type PackagistExpectation } from '../reconcile-packagist.script.ts';
import { COMPOSER_METADATA } from '../composer-metadata.service.ts';
import { preparePackagistRecord, recordPackagist } from '../record-packagist.script.ts';

function releaseFixture() {
	const scratch = createRepositoryFixture(ROOT);
	const root = join(scratch, 'repo');
	mkdirSync(root);
	const put = (path: string, content: unknown) => {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		writeFileSync(join(root, path), typeof content === 'string' ? content : JSON.stringify(content));
	};
	const git = (...args: string[]) => {
		const result = Bun.spawnSync(['git', '-c', 'user.name=Packagist fixture', '-c', 'user.email=fixture@example.invalid', ...args], { cwd: root });
		if (result.exitCode !== 0) throw new Error(result.stderr.toString());
		return result.stdout.toString().trim();
	};
	const commit = (message: string) => { git('add', '.'); git('commit', '-qm', message); return git('rev-parse', 'HEAD'); };
	const tag = (name: string) => git('tag', '-a', name, '-m', 'fixture certified release');
	git('init', '-q', '-b', 'main');
	const phpPath = 'product/yampdf/bindings/php';
	const definition = { title: 'PHP', path: phpPath, kind: 'php', registry: 'packagist', manifest: `${phpPath}/composer.json`, versionField: 'version', tagPrefix: 'php/v', composerVersionAlias: true, productionInputs: ['composer.json'], dependsOn: ['core'], publishable: true, publicApi: [], validations: [] };
	put('releases/components.json', { schemaVersion: 1, components: { php: definition, core: { title: 'Core', path: 'product/yampdf/core', kind: 'rust', registry: null, manifest: 'product/yampdf/core/Cargo.toml', versionField: 'package.version', tagPrefix: 'core/v', dependsOn: [], publishable: true, publicApi: [], validations: [] } } });
	put('package.json', { version: '0.20.0' });
	put('product/yampdf/core/toolchain/chrome-headless-shell.json', { version: '158.0.0.1', targets: { 'linux-x64-glibc': { sha256: 'e'.repeat(64) } }, revoked: [] });
	put('product/yampdf/core/Cargo.toml', '[package]\nname = "fixture-core"\nversion = "0.11.2"\n');
	const workerCommit = commit('fixture released worker');
	tag('v0.20.0');
	git('update-ref', 'refs/remotes/origin/main', workerCommit);
	const manifest = JSON.parse(readFileSync(join(ROOT, `${phpPath}/src/worker-assets.json`), 'utf8'));
	Object.assign(manifest, { releaseTag: 'v0.20.0', revision: workerCommit, coreVersion: '0.11.2' });
	put(`${phpPath}/src/worker-assets.json`, `${JSON.stringify(manifest, null, 2)}\n`);
	put(`${phpPath}/src/VersionConstant.php`, '<?php final class VersionConstant { public const CORE_VERSION = "0.11.2"; }\n');
	put(`${phpPath}/src/Client.php`, '<?php final class Client {}\n');
	put(`${phpPath}/composer.json`, { name: 'yampdf/yampdf', version: '0.12.1', extra: { 'yampdf-core': '>=0.11.2 <0.12.0' }, autoload: { 'psr-4': { 'YamPdf\\': 'src/' }, files: ['src/functions.php'] } });
	put('composer.json', { name: 'yampdf/yampdf', version: '0.12.1', autoload: { 'psr-4': { 'YamPdf\\': `${phpPath}/src/` }, files: [`${phpPath}/src/functions.php`] } });
	put('releases/compatibility.json', { components: { php: { version: '0.12.1', coreVersion: '0.11.2' } } });
	put('releases/state.json', { unchanged: 'publication observation never rewrites this file' });
	put('package.json', { version: '0.37.0' });
	put('product/yampdf/core/toolchain/chrome-headless-shell.json', { version: '158.0.0.1', targets: { 'linux-x64-glibc': { sha256: 'e'.repeat(64) } }, revoked: [] });
	put('product/yampdf/core/Cargo.toml', '[package]\nname = "fixture-core"\nversion = "0.14.1"\n');
	const phpCommit = commit('fixture independent PHP package');
	for (const name of ['v0.37.0', 'php/v0.12.1', '0.12.1']) tag(name);
	put('package.json', { version: '0.38.0' });
	put('product/yampdf/core/toolchain/chrome-headless-shell.json', { version: '158.0.0.1', targets: { 'linux-x64-glibc': { sha256: 'e'.repeat(64) } }, revoked: [] });
	put('product/yampdf/core/Cargo.toml', '[package]\nname = "fixture-core"\nversion = "0.14.2"\n');
	const contextCommit = commit('fixture later project carrying the same PHP');
	tag('v0.38.0');
	git('update-ref', 'refs/remotes/origin/main', contextCommit);
	return { root, git, put, commit, tag, phpCommit, contextCommit, cleanup: () => rmSync(scratch, { recursive: true, force: true }) };
}
function packageDocument(expected: PackagistExpectation) {
	const entry = { name: 'yampdf/yampdf', version: '0.12.1', version_normalized: '0.12.1.0', source: { type: 'git', url: 'https://github.com/CartagoGit/yampdf.git', reference: expected.phpCommit }, dist: { type: 'zip', url: `https://api.github.com/repos/CartagoGit/yampdf/zipball/${expected.phpCommit}`, reference: expected.phpCommit } };
	return { package: { name: 'yampdf/yampdf', repository: 'https://github.com/CartagoGit/yampdf', versions: { '0.12.1': entry } } };
}
function recorderFixture() {
	const fixture = releaseFixture();
	const expected = packagistExpectation('v0.38.0', fixture.root);
	const ledger = {
		schemaVersion: 1, versions: { php: '0.12.1', ts: '0.15.1' }, published: { ts: '0.15.1' },
		components: { php: { releasedVersion: '0.12.1', releasedCommit: expected.phpCommit, publishedVersion: null } },
		publicationReceipts: { ts: { registry: 'npm', package: 'yampdf', version: '0.15.1', commit: 'a'.repeat(40) } },
		publicationHistory: { php: { '0.11.0': { version: '0.11.0', commit: 'b'.repeat(40) } } },
		githubEvidence: { untouched: true },
	};
	fixture.put('releases/state.json', ledger);
	const document = packageDocument(expected);
	const read = async (url: string = COMPOSER_METADATA) => new Response(JSON.stringify(url === COMPOSER_METADATA ? { packages: { 'yampdf/yampdf': Object.values(document.package.versions) } } : document), { status: 200, headers: { date: new Date().toUTCString() } });
	return { ...fixture, expected, ledger, document, read, state: () => JSON.parse(readFileSync(join(fixture.root, 'releases/state.json'), 'utf8')) };
}

test('fresh exact anonymous observation records PHP identity independently and preserves npm and history', async () => {
	const fixture = recorderFixture();
	try {
		const prior = fixture.state();
		prior.registryObservations = { packagist: { schemaVersion: 1, endpoint: 'https://packagist.org/packages/yampdf/yampdf.json', package: 'yampdf/yampdf', latest: { kind: 'historical-fixture', bodySha256: 'f'.repeat(64) }, reservations: [{ version: 'v0.36.0', normalized: '0.36.0.0', sourceReference: 'c'.repeat(40), distReference: 'c'.repeat(40), firstObservedAt: '2026-01-01T00:00:00Z', firstBodySha256: 'd'.repeat(64) }] } };
		fixture.put('releases/state.json', prior);
		const before = fixture.state();
		const dry = await preparePackagistRecord(fixture.root, 'v0.38.0', fixture.read);
		expect(fixture.state()).toEqual(before);
		expect(dry.observation.status).toBe('verified');
		await recordPackagist(fixture.root, 'v0.38.0', fixture.read);
		const state = fixture.state();
		expect(state.registryObservations.packagist.latest).toEqual(before.registryObservations.packagist.latest);
		expect(state.registryObservations.packagist.currentComposer).toMatchObject({ kind: 'composer-p2-read-only-observation', endpoint: COMPOSER_METADATA, status: 'verified' });
		expect(state.registryObservations.packagist.reservations.map((entry: { normalized: string }) => entry.normalized)).toEqual(['0.12.1.0', '0.36.0.0']);
		expect(state.publicationReceipts.php.kind).toBe('verified-composer-p2-publication');
		expect(state.published).toEqual({ ts: '0.15.1', php: '0.12.1' });
		expect(state.publicationReceipts.php).toMatchObject({ version: '0.12.1', componentTag: 'php/v0.12.1', composerTag: '0.12.1', commit: fixture.phpCommit, projectTag: 'v0.38.0', componentProjectTag: 'v0.37.0', coreVersion: '0.11.2' });
		expect(state.publicationReceipts.ts).toEqual(before.publicationReceipts.ts);
		expect(state.publicationHistory.php['0.11.0']).toEqual(before.publicationHistory.php['0.11.0']);
		expect(state.githubEvidence).toEqual(before.githubEvidence);
		const bytes = readFileSync(join(fixture.root, 'releases/state.json'), 'utf8');
		await recordPackagist(fixture.root, 'v0.38.0', fixture.read);
		expect(readFileSync(join(fixture.root, 'releases/state.json'), 'utf8')).toBe(bytes);
	} finally { fixture.cleanup(); }
});

test('stale, unavailable, malformed, conflicting or missing source proof never writes publication state', async () => {
	const fixture = recorderFixture();
	try {
		const before = fixture.state();
		const wrong = structuredClone(fixture.document);
		wrong.package.versions['0.12.1'].source.reference = fixture.contextCommit;
		for (const read of [
			async () => new Response(JSON.stringify(fixture.document), { headers: { age: '43201' } }),
			async () => new Response('{}', { status: 503 }),
			async () => new Response('{'),
			async () => new Response(JSON.stringify({ packages: { 'yampdf/yampdf': Object.values(wrong.package.versions) } }), { headers: { date: new Date().toUTCString() } }),
		]) {
			await expect(recordPackagist(fixture.root, 'v0.38.0', read)).rejects.toThrow();
			expect(fixture.state()).toEqual(before);
		}
		await expect(recordPackagist(fixture.root, 'v999.0.0', fixture.read)).rejects.toThrow();
		expect(fixture.state()).toEqual(before);
		fixture.put('releases/state.json', { ...before, versions: { php: '0.12.2' } });
		await expect(recordPackagist(fixture.root, 'v0.38.0', fixture.read)).rejects.toThrow('current recorded');
	} finally { fixture.cleanup(); }
});

test('inventory reserves wrong public versions monotonically without forging a PHP publication', async () => {
	const fixture = recorderFixture();
	try {
		const entry = { ...fixture.document.package.versions['0.12.1'], version: 'v0.36.0', version_normalized: '0.36.0.0' };
		const read = async () => new Response(JSON.stringify({ package: { ...fixture.document.package, versions: { 'v0.36.0': entry } } }));
		await recordPackagist(fixture.root, undefined, read);
		expect(fixture.state().registryObservations.packagist.reservations.map((entry: { normalized: string }) => entry.normalized)).toEqual(['0.36.0.0']);
		expect(fixture.state().published.php).toBeUndefined();
		expect(fixture.state().publicationReceipts.php).toBeUndefined();
		await recordPackagist(fixture.root, undefined, async () => new Response(JSON.stringify({ package: { ...fixture.document.package, versions: {} } })));
		expect(fixture.state().registryObservations.packagist.reservations).toHaveLength(1);
		entry.source.reference = 'c'.repeat(40);
		await expect(recordPackagist(fixture.root, undefined, read)).rejects.toThrow('Immutable public version identity changed');
	} finally { fixture.cleanup(); }
});

test('concurrent ledger edits during observation are preserved and an existing recorder lock is refused', async () => {
	const fixture = recorderFixture();
	try {
		const changed = { ...fixture.state(), ownerChange: true };
		await expect(recordPackagist(fixture.root, undefined, async () => {
			fixture.put('releases/state.json', changed);
			return fixture.read('https://packagist.org/packages/yampdf/yampdf.json');
		})).rejects.toThrow('changed during');
		expect(fixture.state()).toEqual(changed);
		writeFileSync(join(fixture.root, 'releases/state.json.packagist-lock'), 'foreign lock');
		await expect(recordPackagist(fixture.root, undefined, fixture.read)).rejects.toThrow();
		expect(readFileSync(join(fixture.root, 'releases/state.json.packagist-lock'), 'utf8')).toBe('foreign lock');
	} finally { fixture.cleanup(); }
});


test('current public default receipt is validated against tagged worker and browser before recording', async () => {
	const fixture = recorderFixture();
	try {
		const worker = JSON.parse(readFileSync(join(fixture.root, 'product/yampdf/bindings/php/src/worker-assets.json'), 'utf8'));
		const asset = worker.assets.find((entry: { target: string }) => entry.target === 'linux-x64-glibc');
		const render = { version: { bindingVersion: fixture.expected.phpVersion, coreVersion: worker.coreVersion }, noWorkerProcessRemained: true,
			pages: 1, size: 'A5', bytes: 12000, sha256: 'a'.repeat(64), text: 'YamPdf public php installed default render', milliseconds: 30 };
		const proof = { kind: 'php', result: 'passed', expectedVersion: fixture.expected.phpVersion, expectedCommit: fixture.expected.phpCommit,
			exactConstraint: false, importInert: true, scratchRemoved: true,
			registry: { installed: fixture.expected.phpVersion, runtime: '8.2.0', source: { type: 'git', url: 'https://github.com/CartagoGit/yampdf.git', reference: fixture.expected.phpCommit }, dist: { type: 'zip', reference: fixture.expected.phpCommit, url: `https://api.github.com/repos/CartagoGit/yampdf/zipball/${fixture.expected.phpCommit}` } },
			worker: { ...worker, sha256: asset.sha256, bytes: asset.bytes },
			engine: { version: '158.0.0.1', archiveSha256: 'e'.repeat(64), binarySha256: 'b'.repeat(64), recordSha256: 'c'.repeat(64) }, cold: render, warm: render };
		const before = fixture.state();
		for (const invalid of [{ ...proof, result: 'failed' }, { ...proof, exactConstraint: true }, { ...proof, engine: { ...proof.engine, archiveSha256: 'f'.repeat(64) } }]) {
			await expect(recordPackagist(fixture.root, 'v0.38.0', fixture.read, invalid)).rejects.toThrow();
			expect(fixture.state()).toEqual(before);
		}
		await recordPackagist(fixture.root, 'v0.38.0', fixture.read, proof);
		expect(fixture.state().publicationReceipts.php.publicDefaultConsumer).toMatchObject({ protocol: 'public-consumer-checkpoint-v1', version: fixture.expected.phpVersion, commit: fixture.expected.phpCommit });
		const durable = { ...proof, schemaVersion: 1, protocol: 'public-installed-default-render-v1', producerSourceSha256: 'd'.repeat(64),
			startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), platform: 'linux-x64-glibc', network: { cold: 'bridge', warm: 'none' },
			cold: { ...render, qpdf: 'passed' }, warm: { ...render, qpdf: 'passed' } };
		await recordPackagist(fixture.root, 'v0.38.0', fixture.read, durable);
		expect(fixture.state().publicationReceipts.php.publicDefaultConsumer.protocol).toBe('public-installed-default-render-v1');
		await recordPackagist(fixture.root, 'v0.38.0', fixture.read);
		expect(fixture.state().publicationReceipts.php.publicDefaultConsumer.protocol).toBe('public-installed-default-render-v1');
	} finally { fixture.cleanup(); }
}, 30_000);
