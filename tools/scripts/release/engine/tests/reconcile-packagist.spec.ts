import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRepositoryFixture } from '../../../cache/repository-cache.service.ts';
import { ROOT } from '../git.helper.ts';
import { MAX_METADATA_BYTES, observePackagist, observePackagistRelease, PACKAGIST_ENDPOINT, packagistExpectation, reconcilePackagist, type PackagistExpectation } from '../reconcile-packagist.script.ts';
import { NPM_ONLY_TAG_MARKER } from '../release-registry-scope.service.ts';

function releaseFixture(decision?: 'deferred' | 'qualified') {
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
	const definition = { title: 'PHP', path: phpPath, kind: 'php', registry: 'packagist', manifest: `${phpPath}/composer.json`, versionField: 'version', tagPrefix: 'php/v', composerVersionAlias: true, ...(decision ? { composerAliasQualification: 'installed-default-render-v1' } : {}), productionInputs: ['composer.json'], dependsOn: ['core'], publishable: true, publicApi: [], validations: [] };
	put('releases/components.json', { schemaVersion: 1, components: { php: definition, core: { title: 'Core', path: 'product/yampdf/core', kind: 'rust', registry: null, manifest: 'product/yampdf/core/Cargo.toml', versionField: 'package.version', tagPrefix: 'core/v', dependsOn: [], publishable: true, publicApi: [], validations: [] } } });
	put('package.json', { version: '0.20.0' });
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
	put('releases/state.json', { unchanged: 'publication observation never rewrites this file', ...(decision ? { components: { php: { releasedVersion: '0.12.1', composerAlias: { status: decision, reason: 'fixture persisted immutable decision' } } } } : {}) });
	put('package.json', { version: '0.37.0' });
	put('product/yampdf/core/Cargo.toml', '[package]\nname = "fixture-core"\nversion = "0.14.1"\n');
	const phpCommit = commit('fixture independent PHP package');
	for (const name of ['v0.37.0', 'php/v0.12.1', '0.12.1', 'v0.12.1']) tag(name);
	put('package.json', { version: '0.38.0' });
	put('product/yampdf/core/Cargo.toml', '[package]\nname = "fixture-core"\nversion = "0.14.2"\n');
	const contextCommit = commit('fixture later project carrying the same PHP');
	tag('v0.38.0');
	git('update-ref', 'refs/remotes/origin/main', contextCommit);
	return { root, git, put, commit, tag, phpCommit, contextCommit, cleanup: () => rmSync(scratch, { recursive: true, force: true }) };
}
function packageDocument(expected: Pick<PackagistExpectation, 'phpCommit'>) {
	const entry = { name: 'yampdf/yampdf', version: '0.12.1', version_normalized: '0.12.1.0', source: { type: 'git', url: 'https://github.com/CartagoGit/yampdf.git', reference: expected.phpCommit }, dist: { type: 'zip', url: `https://api.github.com/repos/CartagoGit/yampdf/zipball/${expected.phpCommit}`, reference: expected.phpCommit } };
	return { package: { name: 'yampdf/yampdf', repository: 'https://github.com/CartagoGit/yampdf', versions: { '0.12.1': entry } } };
}
const body = (value: unknown) => Buffer.from(JSON.stringify(value));
const headers = () => new Headers({ date: new Date().toUTCString(), 'content-type': 'application/json' });

test('exact annotated PHP alias has its own source commit and compatible worker independent of later project core', async () => {
	const fixture = releaseFixture();
	try {
		const expected = packagistExpectation('v0.38.0', fixture.root);
		expect(expected.phpCommit).toBe(fixture.phpCommit);
		expect(expected.projectCommit).toBe(fixture.contextCommit);
		expect(expected.componentProjectTag).toBe('v0.37.0');
		expect(expected.coreVersion).toBe('0.11.2');
		const ledgerBefore = readFileSync(join(fixture.root, 'releases/state.json'));
		const productBefore = readFileSync(join(fixture.root, 'composer.json'));
		const bytes = body(packageDocument(expected));
		const observedAt = new Date().toISOString();
		const responseHeaders = headers();
		const receipt = reconcilePackagist(bytes, 200, responseHeaders, expected, observedAt);
		expect(receipt.status).toBe('verified');
		expect(receipt.publication?.composerTag).toBe('0.12.1');
		expect(receipt.bodySha256).toBe(createHash('sha256').update(bytes).digest('hex'));
		expect(reconcilePackagist(bytes, 200, responseHeaders, expected, observedAt)).toEqual(receipt);
		const observed = await observePackagist(expected, async (url, options) => {
			expect(url).toBe(PACKAGIST_ENDPOINT);
			expect(options).toMatchObject({ method: 'GET', redirect: 'error', credentials: 'omit' });
			expect(new Headers(options.headers).has('authorization')).toBe(false);
			return new Response(bytes, { status: 200, headers: headers() });
		});
		expect(observed.status).toBe('verified');
		expect(readFileSync(join(fixture.root, 'releases/state.json'))).toEqual(ledgerBefore);
		expect(readFileSync(join(fixture.root, 'composer.json'))).toEqual(productBefore);
	} finally { fixture.cleanup(); }
});

test('wrong public project versions are retained as reservations without PHP publication claims', () => {
	const fixture = releaseFixture();
	try {
		const expected = packagistExpectation('v0.38.0', fixture.root);
		const document = packageDocument(expected);
		const entry = document.package.versions['0.12.1'];
		const wrong = { ...entry, version: 'v0.36.0', version_normalized: '0.36.0.0' };
		const bytes = body({ package: { ...document.package, versions: { 'v0.36.0': wrong } } });
		const observation = reconcilePackagist(bytes, 200, headers(), null);
		expect(observation.status).toBe('observed');
		expect(observation.versions.map(row => row.normalized)).toEqual(['0.36.0.0']);
		expect(observation.publication).toBeNull();
		expect(reconcilePackagist(bytes, 200, headers(), expected).status).toBe('alias-not-indexed');
	} finally { fixture.cleanup(); }
});

test('conflicting source/dist, ambiguous normalized identities, stale and malformed data fail closed', async () => {
	const fixture = releaseFixture();
	try {
		const expected = packagistExpectation('v0.38.0', fixture.root);
		for (const field of ['source', 'dist'] as const) {
			const document = packageDocument(expected);
			document.package.versions['0.12.1'][field].reference = fixture.contextCommit;
			const observation = reconcilePackagist(body(document), 200, headers(), expected);
			expect(observation.status).toBe('conflict'); expect(observation.publication).toBeNull();
		}
		const document = packageDocument(expected);
		const duplicate = { ...document.package.versions, duplicate: { ...document.package.versions['0.12.1'], version: 'v0.12.1' } };
		expect(reconcilePackagist(body({ package: { ...document.package, versions: duplicate } }), 200, headers(), expected).status).toBe('conflict');
		expect(reconcilePackagist(body(document), 200, new Headers({ age: '43201' }), expected).status).toBe('stale');
		expect(reconcilePackagist(Buffer.from('{'), 200, headers(), expected).status).toBe('malformed');
		expect(reconcilePackagist(Buffer.alloc(MAX_METADATA_BYTES + 1), 200, headers(), expected).status).toBe('malformed');
		expect(reconcilePackagist(body(document), 404, headers(), expected).status).toBe('not-indexed');
		expect((await observePackagist(expected, async () => { throw new Error('fixture unavailable'); })).status).toBe('unavailable');
		const wrongIdentity = packageDocument(expected); wrongIdentity.package.repository = 'https://github.com/Other/Repository';
		expect(reconcilePackagist(body(wrongIdentity), 200, headers(), expected).status).toBe('conflict');
	} finally { fixture.cleanup(); }
});

test('missing/lightweight alias, unrelated project tag and changed PHP worker source are refused', () => {
	const fixture = releaseFixture();
	try {
		fixture.git('tag', '-d', '0.12.1'); fixture.git('tag', '0.12.1', fixture.phpCommit);
		expect(() => packagistExpectation('v0.38.0', fixture.root)).toThrow('annotated');
		fixture.git('tag', '-d', '0.12.1'); fixture.git('tag', '-a', '0.12.1', fixture.phpCommit, '-m', 'fixture restored');
		fixture.tag('v0.38.1');
		expect(() => packagistExpectation('v0.38.1', fixture.root)).toThrow('disagrees');
		fixture.put('product/yampdf/bindings/php/src/VersionConstant.php', '<?php public const CORE_VERSION = "0.14.2";');
		fixture.put('package.json', { version: '0.39.0' });
		const changed = fixture.commit('fixture unadmitted PHP source'); fixture.tag('v0.39.0');
		fixture.git('update-ref', 'refs/remotes/origin/main', changed);
		expect(() => packagistExpectation('v0.39.0', fixture.root)).toThrow();
	} finally { fixture.cleanup(); }
});


test('only an exact PHP release deferral can explain an absent alias; qualification flags alone cannot', async () => {
	for (const decision of ['deferred', 'qualified', undefined] as const) {
		const fixture = releaseFixture(decision);
		try {
			fixture.git('tag', '-d', '0.12.1');
			const registry = JSON.parse(readFileSync(join(fixture.root, 'releases/components.json'), 'utf8'));
			registry.components.php.composerAliasQualification = 'installed-default-render-v1';
			fixture.put('releases/components.json', registry);
			fixture.put('package.json', { version: '0.39.0' });
			const commit = fixture.commit('fixture later project qualification policy');
			fixture.tag('v0.39.0'); fixture.git('update-ref', 'refs/remotes/origin/main', commit);
			const document = packageDocument({ phpCommit: fixture.phpCommit });
			const entry = { ...document.package.versions['0.12.1'], version: 'v0.36.0', version_normalized: '0.36.0.0' };
			const bytes = body({ packages: { 'yampdf/yampdf': [entry] } });
			const read = async () => new Response(bytes, { status: 200, headers: headers() });
			const observation = await observePackagistRelease('v0.39.0', fixture.root, read);
			expect(observation.releaseEvidence?.status).toBe(decision === 'deferred' ? 'deferred' : 'missing-proof');
			expect(observation.versions).toHaveLength(1); expect(observation.publication).toBeNull();
			const missing = await observePackagistRelease('v999.0.0', fixture.root, read);
			expect(missing.releaseEvidence?.status).toBe('missing-proof'); expect(missing.publication).toBeNull();
		} finally { fixture.cleanup(); }
	}
});


test('Composer observation recognizes npm-only alias deferral at the exact PHP source release', async () => {
	const fixture = releaseFixture();
	try {
		fixture.git('tag', '-d', '0.12.1', 'v0.38.0');
		const note = (version: string) => `YamPdf v${version} (BSD-3-Clause)\n\n${NPM_ONLY_TAG_MARKER}`;
		fixture.git('tag', '-a', 'v0.38.0', fixture.contextCommit, '-m', note('0.38.0'));
		expect(() => packagistExpectation('v0.38.0', fixture.root)).toThrow('Missing numeric PHP alias');
		fixture.git('tag', '-d', 'v0.37.0');
		fixture.git('tag', '-a', 'v0.37.0', fixture.phpCommit, '-m', note('0.37.0'));
		const origin = join(dirname(fixture.root), 'scope-origin.git');
		fixture.git('init', '-q', '--bare', origin);
		fixture.git('remote', 'add', 'origin', origin);
		fixture.git('push', '-q', 'origin', 'refs/tags/v0.37.0');
		const bytes = body({ packages: { 'yampdf/yampdf': [] } });
		const observed = await observePackagistRelease('v0.38.0', fixture.root, async () => new Response(bytes, { headers: headers() }));
		expect(observed.releaseEvidence).toMatchObject({ status: 'deferred', reason: expect.stringContaining('npm-only') });
		expect(observed.publication).toBeNull();
		fixture.git('tag', '-f', '-a', 'v0.37.0', fixture.phpCommit, '-m', `${note('0.37.0')}\n\nlocal extra metadata`);
		expect(() => packagistExpectation('v0.38.0', fixture.root)).toThrow('project tag object');
		fixture.git('tag', '-a', '0.12.1', fixture.phpCommit, '-m', 'fixture authorized alias');
		expect(packagistExpectation('v0.38.0', fixture.root).phpCommit).toBe(fixture.phpCommit);
	} finally { fixture.cleanup(); }
});

test('current Composer p2 verifies carried exact alias without requesting cached full inventory', async () => {
	const fixture = releaseFixture();
	try {
		const expected = packagistExpectation('v0.38.0', fixture.root);
		const entry = packageDocument(expected).package.versions['0.12.1'];
		const read = async (url: string) => {
			expect(url).toBe('https://repo.packagist.org/p2/yampdf/yampdf.json');
			return new Response(JSON.stringify({ packages: { 'yampdf/yampdf': [entry] } }), { headers: headers() });
		};
		expect(await observePackagistRelease('v0.38.0', fixture.root, read)).toMatchObject({ status: 'verified', kind: 'composer-p2-read-only-observation', publication: expected });
		const absent = async () => new Response(JSON.stringify({ packages: { 'yampdf/yampdf': [] } }), { headers: headers() });
		expect((await observePackagistRelease('v0.38.0', fixture.root, absent)).status).toBe('alias-not-indexed');
		const stale = async () => new Response(JSON.stringify({ packages: { 'yampdf/yampdf': [entry] } }), { headers: { date: new Date().toUTCString(), age: '301' } });
		expect((await observePackagistRelease('v0.38.0', fixture.root, stale)).status).toBe('stale');
		entry.source.reference = fixture.contextCommit;
		expect((await observePackagistRelease('v0.38.0', fixture.root, read)).status).toBe('conflict');
	} finally { fixture.cleanup(); }
});
