import { expect, test } from 'bun:test';
import { COMPOSER_METADATA, expandComposerVersions, readComposerMetadata } from '../composer-metadata.service.ts';

const commit = 'a'.repeat(40);
function entry(version = '0.13.1') {
	return { name: 'yampdf/yampdf', version, version_normalized: `${version}.0`, source: { type: 'git', url: 'https://github.com/CartagoGit/yampdf.git', reference: commit },
		dist: { type: 'zip', reference: commit, url: `https://api.github.com/repos/CartagoGit/yampdf/zipball/${commit}` } };
}
test('Composer minifier inheritance and __unset share exact source/dist checks', () => {
	const first = entry();
	const doc = { minified: 'composer/2.0', packages: { 'yampdf/yampdf': [first, { version: '0.13.0', version_normalized: '0.13.0.0' }] } };
	expect([...expandComposerVersions(doc).keys()]).toEqual(['0.13.1.0', '0.13.0.0']);
	expect(() => expandComposerVersions({ ...doc, minified: 'future/3' })).toThrow();
	doc.packages['yampdf/yampdf'][1] = { version: '0.13.0', version_normalized: '0.13.0.0', source: '__unset' } as never;
	expect(() => expandComposerVersions(doc)).toThrow();
	expect(() => expandComposerVersions({ packages: { 'yampdf/yampdf': [first, first] } })).toThrow();
});
test('fixed anonymous fresh bounded reader retains actual endpoint body digest', async () => {
	const body = JSON.stringify({ packages: { 'yampdf/yampdf': [entry()] } });
	const result = await readComposerMetadata(async (url, options) => {
		expect(url).toBe(COMPOSER_METADATA);
		expect(options).toMatchObject({ method: 'GET', redirect: 'error', credentials: 'omit' });
		expect(new Headers(options.headers).has('authorization')).toBe(false);
		return new Response(body, { headers: { date: new Date().toUTCString(), age: '0' } });
	});
	expect(result.bodySha256).toMatch(/^[a-f0-9]{64}$/u);
	expect(result.versions.get('0.13.1.0')?.sourceReference).toBe(commit);
	await expect(readComposerMetadata(async () => new Response(body, { headers: { date: new Date().toUTCString(), age: '301' } }))).rejects.toMatchObject({ status: 'stale' });
	await expect(readComposerMetadata(async () => new Response('{', { headers: { date: new Date().toUTCString() } }))).rejects.toMatchObject({ status: 'malformed' });
	await expect(readComposerMetadata(async () => new Response('{}', { status: 404 }))).rejects.toMatchObject({ status: 'not-indexed' });
	await expect(readComposerMetadata(async () => new Response(' '.repeat(4 * 1024 * 1024 + 1), { headers: { date: new Date().toUTCString() } }))).rejects.toThrow();
});
