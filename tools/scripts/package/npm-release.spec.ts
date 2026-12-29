import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertNpmRecoveryChannel, attachNpmAssets, historicAlphaAliasAction, missingReleaseAssets, npmChannel, npmLatest, npmRegistryAction } from './npm-release.script.ts';

test('assigns every release its lifecycle tag', () => {
	expect(npmChannel('v0.21.0')).toBe('prealpha');
	expect(npmChannel('v0.22.0-alpha.1')).toBe('alpha');
	expect(npmChannel('v0.23.0-beta.2')).toBe('beta');
	expect(npmChannel('v1.0.0')).toBe('stable');
	expect(() => npmChannel('latest')).toThrow('project version tag');
});

test('pre-alpha default ignores the published alpha channel and an alpha latest alias', () => {
	const candidate = '0.14.0';
	const alpha = '0.14.0-alpha.1';
	expect(npmLatest({ prealpha: '0.13.1', alpha, latest: alpha }, candidate, 'prealpha', 'pre-alpha')).toBe(candidate);
	expect(npmLatest({ latest: alpha }, candidate, 'prealpha', 'pre-alpha')).toBe(candidate);
	expect(npmLatest({ prealpha: alpha, stable: alpha, latest: alpha }, candidate, 'prealpha', 'pre-alpha')).toBe(candidate);
	expect(npmLatest({ prealpha: alpha, latest: alpha }, alpha, 'prealpha', 'pre-alpha')).toBeNull();
	expect(npmLatest({ alpha, latest: alpha }, alpha, 'alpha', 'pre-alpha')).toBeNull();
	expect(npmLatest({ prealpha: candidate, alpha, latest: candidate }, alpha, 'alpha', 'pre-alpha')).toBe(candidate);
	expect(npmLatest({ stable: '1.0.0', alpha }, candidate, 'prealpha', 'alpha')).toBe(alpha);
	expect(npmLatest({ stable: '1.0.0', beta: '0.15.0-beta.1' }, alpha, 'alpha', 'beta')).toBe('0.15.0-beta.1');
	expect(npmLatest({ stable: '1.0.0', beta: '0.15.0-beta.1' }, alpha, 'alpha', 'production')).toBe('1.0.0');
});

test('retires only the observed historical alpha alias during pre-alpha', () => {
	const version = '0.18.4';
	const defaults = { latest: version, prealpha: version };
	const historic = { ...defaults, alpha: '0.14.0-alpha.1' };
	expect(historicAlphaAliasAction(historic, version, 'pre-alpha')).toBe('remove');
	expect(historicAlphaAliasAction(defaults, version, 'pre-alpha')).toBe('absent');
	expect(() => historicAlphaAliasAction({ ...historic, alpha: '0.19.0-alpha.1' }, version, 'pre-alpha')).toThrow('changed');
	expect(() => historicAlphaAliasAction({ ...historic, latest: historic.alpha }, version, 'pre-alpha')).toThrow('aliases');
	for (const stage of ['alpha', 'beta', 'production'] as const) {
		expect(() => historicAlphaAliasAction(historic, version, stage)).toThrow('certified pre-alpha');
	}
});

test('latest ignores the bootstrap placeholder and selects the best available lifecycle', () => {
	expect(npmLatest({ latest: '0.0.0-stage' }, '0.11.3', 'prealpha', 'production')).toBe('0.11.3');
	expect(npmLatest({ prealpha: '0.99.0' }, '0.12.0-alpha.1', 'alpha', 'production')).toBe('0.12.0-alpha.1');
	expect(npmLatest({ beta: '0.14.0-beta.1' }, '0.15.0-alpha.1', 'alpha', 'production')).toBe('0.14.0-beta.1');
	expect(npmLatest({ latest: '1.0.0', beta: '2.0.0-beta.1' }, '1.1.0-beta.1', 'beta', 'production')).toBe('1.0.0');
});

test('retrying an older release preserves the highest version within its lifecycle', () => {
	expect(npmLatest({ beta: '0.14.0-beta.10' }, '0.14.0-beta.2', 'beta', 'production')).toBe('0.14.0-beta.10');
	expect(npmLatest({ stable: '1.1.0', latest: '1.2.0' }, '1.0.1', 'stable', 'production')).toBe('1.2.0');
	expect(npmLatest({ prealpha: '0.11.4' }, '0.11.3', 'prealpha', 'production')).toBe('0.11.4');
});

test('release attachment retries retain matching assets and refuse conflicts', () => {
	const expected = new Map([['worker-assets.json', 'a'.repeat(64)], ['SHA256SUMS', 'b'.repeat(64)]]);
	const attached = { name: 'worker-assets.json', digest: `sha256:${'a'.repeat(64)}` };
	expect(missingReleaseAssets(expected, [attached])).toEqual(['SHA256SUMS']);
	expect(() => missingReleaseAssets(expected, [{ ...attached, digest: null }])).toThrow('conflicting asset');
	expect(() => missingReleaseAssets(expected, [attached, attached])).toThrow('conflicting asset');
});

test('a missing npm name produces the bootstrap artifact while an existing name can publish', async () => {
	const missing = () => new Response(null, { status: 404 });
	expect(await npmRegistryAction('0.11.3', 'expected', async () => missing())).toBe('bootstrap');
	const urls: string[] = [];
	expect(await npmRegistryAction('0.11.3', 'expected', async (url) => {
		urls.push(url);
		return url.endsWith('/0.11.3') ? missing() : new Response(null);
	})).toBe('publish');
	expect(urls).toEqual(['https://registry.npmjs.org/yampdf/0.11.3', 'https://registry.npmjs.org/yampdf']);
});

test('an existing version is idempotent only when its registry digest matches', async () => {
	const existing = () => Response.json({ name: 'yampdf', version: '0.11.3', dist: { integrity: 'expected' } });
	expect(await npmRegistryAction('0.11.3', 'expected', async () => existing())).toBe('existing');
	await expect(npmRegistryAction('0.11.3', 'different', async () => existing())).rejects.toThrow('differs');
	await expect(npmRegistryAction('0.11.3', 'expected', async () => new Response(null, { status: 503 }))).rejects.toThrow('HTTP 503');
});

const version = '0.11.3';
const tag = `ts/v${version}`;
const versionUrl = `https://registry.npmjs.org/yampdf/${version}`;
const commit = 'a'.repeat(40);
const annotation = 'b'.repeat(40);
const filename = `yampdf-${version}.tgz`;
const archive = Buffer.from('synthetic registry archive contents\n');
const sha256 = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');
const archiveSha256 = sha256(archive);
const integrity = `sha512-${createHash('sha512').update(archive).digest('base64')}`;
const checksum = `${archiveSha256}  ${filename}\n`;
const archiveAsset = { name: filename, digest: `sha256:${archiveSha256}` };

async function withNpmCandidate(check: (directory: string) => Promise<void>): Promise<void> {
	const directory = await mkdtemp(join(tmpdir(), 'yampdf-npm-release-'));
	try {
		const identity = { component: 'ts', commit, version };
		await writeFile(join(directory, filename), archive);
		await writeFile(join(directory, 'provenance.json'), JSON.stringify({ ...identity, tag }));
		await writeFile(join(directory, 'receipt.json'), JSON.stringify({
			...identity,
			schemaVersion: 1,
			artifacts: [{ file: filename, bytes: archive.length, sha256: archiveSha256 }],
			consumers: [{ platform: 'linux-x64', archives: [archiveSha256] }],
		}));
		await check(directory);
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
}

function attachmentFixture(directory: string) {
	const api = 'https://api.github.com/repos/CartagoGit/yampdf';
	const assetsPath = '/releases/89/assets';
	const requests: string[] = [];
	const waits: number[] = [];
	const uploads: { name: string; bytes: Buffer }[] = [];
	const assets: { name: string; digest: string | null }[] = [];
	const registry = { name: 'yampdf', version, dist: { integrity } };
	const registryResponses: Response[] = [];
	const ref = { ref: `refs/tags/${tag}`, object: { type: 'tag', sha: annotation } };
	const annotated = { sha: annotation, tag, object: { type: 'commit', sha: commit } };
	const release = { id: 89, tag_name: tag, draft: false, immutable: false };
	const upload = { validDigest: true, fails: false };
	const request = async (url: string, options: RequestInit): Promise<Response> => {
		requests.push(url);
		if (url.startsWith('https://registry.npmjs.org/')) {
			expect(options.headers).toBeUndefined();
			expect(options.redirect).toBe('error');
			expect(options.cache).toBe('no-store');
			expect(url).toBe(versionUrl);
			return registryResponses.shift() ?? Response.json(registry);
		}
		expect(new Headers(options.headers).get('authorization')).toBe('Bearer fixture-token');
		if (url === `${api}/git/ref/tags%2Fts%2Fv${version}`) return Response.json(ref);
		if (url === `${api}/git/tags/${annotation}`) return Response.json(annotated);
		if (url === `${api}/releases/tags/ts%2Fv${version}`) return Response.json(release);
		if (url.startsWith(`${api}${assetsPath}?`)) {
			const query = new URL(url).searchParams;
			const size = Number(query.get('per_page'));
			const start = (Number(query.get('page')) - 1) * size;
			return Response.json(assets.slice(start, start + size));
		}
		expect(url.startsWith(`https://uploads.github.com/repos/CartagoGit/yampdf${assetsPath}?`)).toBe(true);
		expect(options.method).toBe('POST');
		expect(options.redirect).toBe('error');
		expect(options.body).toBeInstanceOf(Blob);
		const name = new URL(url).searchParams.get('name')!;
		const bytes = Buffer.from(await (options.body as Blob).arrayBuffer());
		uploads.push({ name, bytes });
		if (upload.fails && name !== filename) return new Response(null, { status: 502 });
		expect(assets.some((asset) => asset.name === name)).toBe(false);
		const asset = { name, digest: `sha256:${sha256(bytes)}`, size: bytes.length, state: 'uploaded' };
		assets.push(asset);
		return Response.json(upload.validDigest ? asset : { ...asset, digest: 'wrong' }, { status: 201 });
	};
	return {
		requests, waits, uploads, assets, registry, registryResponses, ref, annotated, release, upload,
		attach: (planned = integrity) => attachNpmAssets(tag, commit, directory, planned, 'fixture-token', request, async (milliseconds) => {
			waits.push(milliseconds);
		}),
	};
}

test('uploads only the certified public npm bytes and checksum and skips matching uploads on retry', async () => {
	await withNpmCandidate(async (directory) => {
		const fixture = attachmentFixture(directory);
		await fixture.attach();
		expect(fixture.uploads).toEqual([
			{ name: filename, bytes: archive },
			{ name: `${filename}.sha256`, bytes: Buffer.from(checksum) },
		]);
		fixture.release.immutable = true;
		await fixture.attach();
		expect(fixture.uploads).toHaveLength(2);
	});
});

test('fails before any GitHub request when npm, the plan, or the candidate differs', async () => {
	await withNpmCandidate(async (directory) => {
		const fixture = attachmentFixture(directory);
		await expect(fixture.attach('wrong')).rejects.toThrow('differs from the publication plan');
		expect(fixture.requests).toEqual([]);
		fixture.registry.version = '0.11.4';
		await expect(fixture.attach()).rejects.toThrow('package identity');
		fixture.registry.version = version;
		fixture.registry.dist.integrity = 'wrong';
		await expect(fixture.attach()).rejects.toThrow('differs from the certified tarball');
		await writeFile(join(directory, filename), Buffer.alloc(archive.length));
		await expect(fixture.attach()).rejects.toThrow('archive hash mismatch');
		expect(fixture.requests).toHaveLength(2);
		expect(fixture.waits).toEqual([]);
		expect(fixture.requests.every((url) => url.startsWith('https://registry.npmjs.org/'))).toBe(true);
	});
});

test('waits after a 404 for the same npm version before contacting GitHub', async () => {
	await withNpmCandidate(async (directory) => {
		const fixture = attachmentFixture(directory);
		fixture.registryResponses.push(new Response(null, { status: 404 }));
		await fixture.attach();
		expect(fixture.requests.slice(0, 3)).toEqual([
			versionUrl, versionUrl, `https://api.github.com/repos/CartagoGit/yampdf/git/ref/tags%2Fts%2Fv${version}`,
		]);
		expect(fixture.waits).toEqual([20_000]);
		expect(fixture.uploads.map(({ name }) => name)).toEqual([filename, `${filename}.sha256`]);
	});
});

test('exhausts the npm confirmation window without GitHub requests', async () => {
	await withNpmCandidate(async (directory) => {
		const fixture = attachmentFixture(directory);
		for (let attempt = 0; attempt < 15; attempt++) fixture.registryResponses.push(new Response(null, { status: 404 }));
		await expect(fixture.attach()).rejects.toThrow('within five minutes. Retry the attachment job');
		expect(fixture.requests).toEqual(Array(15).fill(versionUrl));
		expect(fixture.waits).toEqual(Array(14).fill(20_000));
		expect(fixture.uploads).toEqual([]);
	});
});

test('stops without retrying an npm HTTP error, invalid JSON, or missing digest', async () => {
	await withNpmCandidate(async (directory) => {
		const fixture = attachmentFixture(directory);
		fixture.registryResponses.push(
			new Response(null, { status: 503 }),
			new Response('invalid JSON'),
			Response.json({ name: 'yampdf', version }),
		);
		await expect(fixture.attach()).rejects.toThrow('HTTP 503');
		await expect(fixture.attach()).rejects.toBeInstanceOf(SyntaxError);
		await expect(fixture.attach()).rejects.toThrow('differs from the certified tarball');
		expect(fixture.requests).toEqual([versionUrl, versionUrl, versionUrl]);
		expect(fixture.waits).toEqual([]);
	});
});

test('refuses lightweight or moved tags and mismatched or draft GitHub releases', async () => {
	await withNpmCandidate(async (directory) => {
		const fixture = attachmentFixture(directory);
		fixture.ref.object.type = 'commit';
		await expect(fixture.attach()).rejects.toThrow('exact annotated TypeScript release tag');
		fixture.ref.object.type = 'tag';
		fixture.annotated.object.sha = 'c'.repeat(40);
		await expect(fixture.attach()).rejects.toThrow('certified main commit');
		fixture.annotated.object.sha = commit;
		fixture.release.tag_name = 'v0.21.0';
		await expect(fixture.attach()).rejects.toThrow('public TypeScript GitHub release');
		fixture.release.tag_name = tag;
		fixture.release.draft = true;
		await expect(fixture.attach()).rejects.toThrow('public TypeScript GitHub release');
		expect(fixture.uploads).toEqual([]);
	});
});

test('preflights immutable releases, conflicts on later pages, and GitHub asset limits', async () => {
	await withNpmCandidate(async (directory) => {
		const fixture = attachmentFixture(directory);
		fixture.release.immutable = true;
		await expect(fixture.attach()).rejects.toThrow('release is immutable');
		fixture.release.immutable = false;
		fixture.assets.push(...Array.from({ length: 998 }, (_, index) => ({ name: `asset-${index}`, digest: null })));
		fixture.assets.push({ ...archiveAsset, digest: null });
		await expect(fixture.attach()).rejects.toThrow('conflicting asset');
		fixture.assets[998] = { name: 'unrelated', digest: null };
		await expect(fixture.attach()).rejects.toThrow('asset count would exceed 1000');
		expect(fixture.uploads).toEqual([]);
		fixture.assets[998] = archiveAsset;
		await fixture.attach();
		expect(fixture.assets).toHaveLength(1000);
		expect(fixture.uploads.map(({ name }) => name)).toEqual([`${filename}.sha256`]);
		await fixture.attach();
		expect(fixture.uploads).toHaveLength(1);

		await truncate(join(directory, filename), 2 * 1024 ** 3);
		const previousRequests = fixture.requests.length;
		await expect(fixture.attach()).rejects.toThrow('under 2 GiB');
		expect(fixture.requests).toHaveLength(previousRequests);
	});
});

test('checks the returned digest and resumes a partial attachment without replacing an asset', async () => {
	await withNpmCandidate(async (directory) => {
		const fixture = attachmentFixture(directory);
		fixture.upload.validDigest = false;
		await expect(fixture.attach()).rejects.toThrow(`unexpected upload receipt for ${filename}`);
		expect(fixture.uploads.map(({ name }) => name)).toEqual([filename]);
		fixture.upload.validDigest = true;
		fixture.upload.fails = true;
		await expect(fixture.attach()).rejects.toThrow('HTTP 502');
		fixture.upload.fails = false;
		await fixture.attach();
		expect(fixture.uploads.map(({ name }) => name)).toEqual([filename, `${filename}.sha256`, `${filename}.sha256`]);
	});
});

test('historical recovery rejects an earlier possible or unobservable registry write', async () => {
	const { assertNpmRecoveryBeforeRegistry } = await import('../release/release.script.ts');
	const source = 'a'.repeat(40);
	const run = 123;
	const attempt = 2;
	const job = (name: string, conclusion: string, steps: unknown[] = []) => ({
		name, conclusion, steps, status: 'completed', head_sha: source, run_id: run, run_attempt: attempt,
	});
	const proof = job('packaged-preview-proof / package-execution', 'failure');
	const publish = job('publish-npm', 'skipped');
	const archive = job('attach-npm-assets', 'skipped');
	expect(() => assertNpmRecoveryBeforeRegistry([proof, publish, archive], run, attempt, source)).not.toThrow();
	for (const jobs of [[proof, archive], [proof, publish, archive, publish],
		[proof, { ...publish, run_attempt: 1 }, archive], [proof, { ...publish, head_sha: 'b'.repeat(40) }, archive],
		[proof, job('publish-npm', 'failure'), archive], [proof, job('publish-npm', 'skipped', [{}]), archive],
		[proof, publish, job('attach-npm-assets', 'success')]]) {
		expect(() => assertNpmRecoveryBeforeRegistry(jobs, run, attempt, source)).toThrow('no earlier registry write');
	}
});

test('historical recovery cannot move a channel back or override a lifecycle promotion', () => {
	const base = { prealpha: '0.18.4', latest: '0.18.4' };
	expect(() => assertNpmRecoveryChannel(base, '0.18.5', 'prealpha', 'pre-alpha', 'pre-alpha')).not.toThrow();
	expect(() => assertNpmRecoveryChannel({ ...base, prealpha: '0.18.6' }, '0.18.5', 'prealpha', 'pre-alpha', 'pre-alpha')).toThrow('older release');
	expect(() => assertNpmRecoveryChannel(base, '0.18.5', 'prealpha', 'pre-alpha', 'alpha')).toThrow('older release');
});

test('numeric lifecycle channels preserve priority and existing newer versions', () => {
	expect(npmChannel('v0.60.0', 'alpha')).toBe('alpha');
	expect(npmChannel('v0.61.0', 'beta')).toBe('beta');
	expect(npmLatest({ prealpha: '0.20.0' }, '0.19.1', 'alpha', 'alpha')).toBe('0.19.1');
	expect(npmLatest({ alpha: '0.19.2', latest: '0.19.2' }, '0.19.1', 'alpha', 'alpha')).toBe('0.19.2');
	expect(npmLatest({ alpha: '0.19.1', beta: '0.20.0' }, '0.21.0', 'alpha', 'beta')).toBe('0.20.0');
	expect(npmLatest({ stable: '1.0.0' }, '0.21.0', 'beta', 'production')).toBe('1.0.0');
	expect(npmLatest({}, '0.21.0', 'stable', 'production')).toBeNull();
});
