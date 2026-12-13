import { expect, test } from 'bun:test';
import { missingReleaseAssets, npmChannel, npmRegistryAction } from './npm-release.script.ts';

test('publishes pre-releases separately from the stable npm channel', () => {
	expect(npmChannel('v0.21.0')).toBe('prealpha');
	expect(npmChannel('v0.22.0-alpha.1')).toBe('alpha');
	expect(npmChannel('v0.23.0-beta.2')).toBe('beta');
	expect(npmChannel('v1.0.0')).toBe('latest');
	expect(() => npmChannel('latest')).toThrow('project version tag');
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
