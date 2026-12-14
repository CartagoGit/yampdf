import { expect, test } from 'bun:test';
import { missingReleaseAssets, npmChannel, npmLatest, npmRegistryAction } from './npm-release.script.ts';

test('assigns every release its lifecycle tag', () => {
	expect(npmChannel('v0.21.0')).toBe('prealpha');
	expect(npmChannel('v0.22.0-alpha.1')).toBe('alpha');
	expect(npmChannel('v0.23.0-beta.2')).toBe('beta');
	expect(npmChannel('v1.0.0')).toBe('stable');
	expect(() => npmChannel('latest')).toThrow('project version tag');
});

test('latest ignores the bootstrap placeholder and selects the best available lifecycle', () => {
	expect(npmLatest({ latest: '0.0.0-stage' }, '0.11.3', 'prealpha')).toBe('0.11.3');
	expect(npmLatest({ prealpha: '0.99.0' }, '0.12.0-alpha.1', 'alpha')).toBe('0.12.0-alpha.1');
	expect(npmLatest({ beta: '0.14.0-beta.1' }, '0.15.0-alpha.1', 'alpha')).toBe('0.14.0-beta.1');
	expect(npmLatest({ latest: '1.0.0', beta: '2.0.0-beta.1' }, '1.1.0-beta.1', 'beta')).toBe('1.0.0');
});

test('retrying an older release preserves the highest version within its lifecycle', () => {
	expect(npmLatest({ beta: '0.14.0-beta.10' }, '0.14.0-beta.2', 'beta')).toBe('0.14.0-beta.10');
	expect(npmLatest({ stable: '1.1.0', latest: '1.2.0' }, '1.0.1', 'stable')).toBe('1.2.0');
	expect(npmLatest({ prealpha: '0.11.4' }, '0.11.3', 'prealpha')).toBe('0.11.4');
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
	const existing = () => Response.json({ dist: { integrity: 'expected' } });
	expect(await npmRegistryAction('0.11.3', 'expected', async () => existing())).toBe('existing');
	await expect(npmRegistryAction('0.11.3', 'different', async () => existing())).rejects.toThrow('differs');
	await expect(npmRegistryAction('0.11.3', 'expected', async () => new Response(null, { status: 503 }))).rejects.toThrow('HTTP 503');
});
