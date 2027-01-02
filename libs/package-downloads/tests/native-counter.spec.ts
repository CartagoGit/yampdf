import { expect, test } from 'bun:test';
import { CANONICAL_RELEASE_REPOSITORY } from '../downloads.model.ts';
import { nativeArchiveCounters } from '../native-counter.service.ts';
import { nativeSdkReleaseAsset } from '../native-distribution.service.ts';

const core = { version: '0.1.1', componentTag: 'core/v0.1.1', componentCommit: 'a'.repeat(40) };
const target = 'linux-x64-glibc';
const asset = nativeSdkReleaseAsset(core, CANONICAL_RELEASE_REPOSITORY, target);
const sha256 = 'f'.repeat(64);
const channels = ['c', 'cpp'].map(id => ({
	...core, id, target, sha256, availability: 'verified-publication', registry: 'native-archive',
	installation: { url: asset.downloadUrl, command: 'test' },
} as const));
const file = { name: asset.filename, browser_download_url: asset.downloadUrl, digest: 'sha256:' + sha256, download_count: 7, state: 'uploaded' };
const release = { tag_name: core.componentTag, draft: false, assets: [file, { ...file, name: file.name + '.sha256', download_count: 8 }] };

test('native channels count one exact GitHub archive for both languages, including on the C++ detail page', async () => {
	let requests = 0;
	const request = async (input: string | URL | Request, init?: RequestInit) => {
		requests++;
		expect(String(input)).toBe('https://api.github.com/repos/CartagoGit/yampdf/releases/tags/core%2Fv0.1.1');
		expect(init).toMatchObject({ credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
		return Response.json(release);
	};
	for (const id of [undefined, 'cpp']) {
		const result = await nativeArchiveCounters(channels, id, request);
		expect(result).toHaveLength(1);
		expect(result[0]).toMatchObject({ downloads: 7, languages: ['c', 'cpp'], version: core.version });
	}
	expect(await nativeArchiveCounters(channels, 'ts', request)).toEqual([]);
	expect(requests).toBe(2);
});

test('wrong artifacts, rate limits and invalid counters are omitted while measured zeros remain visible', async () => {
	for (const data of [{ ...release, tag_name: 'core/v0.2.0' }, { ...release, draft: true },
		{ ...release, assets: [file, file] }, ...[{ digest: 'wrong' }, { browser_download_url: 'other' }, { download_count: -1 }]
			.map(change => ({ ...release, assets: [{ ...file, ...change }] }))]) {
		expect(await nativeArchiveCounters(channels, undefined, async () => Response.json(data))).toEqual([]);
	}
	expect(await nativeArchiveCounters(channels, undefined, async () => new Response(null, { status: 429 }))).toEqual([]);
	expect((await nativeArchiveCounters(channels, 'c', async () => Response.json({
		...release, assets: [{ ...file, download_count: 0 }],
	})))[0]?.downloads).toBe(0);
});
