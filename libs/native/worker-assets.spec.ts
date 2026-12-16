import { expect, test } from 'bun:test';
import { nativePlatformTargets } from './platform-package.service.ts';
import { parseWorkerAssetManifest, workerAssetFilename, workerAssetUrl } from './worker-assets.service.ts';

const targets = nativePlatformTargets();
const assets = targets.map(({ id }, index) => ({
	target: id,
	filename: workerAssetFilename(id),
	bytes: index + 10,
	sha256: String(index).repeat(64),
}));
const fixture = { schemaVersion: 1, releaseTag: 'v0.21.0-alpha.1', revision: 'a'.repeat(40), coreVersion: '0.10.3-alpha.1', assets };

test('canonical worker assets use native target order and the exact project tag', () => {
	const reversed = { ...fixture, assets: [...assets].reverse() };
	expect(JSON.stringify(parseWorkerAssetManifest(reversed))).toBe(JSON.stringify(parseWorkerAssetManifest(fixture)));
	expect(parseWorkerAssetManifest(fixture).assets.map(({ target }) => target)).toEqual(targets.map(({ id }) => id));
	expect(workerAssetUrl(fixture.releaseTag, 'windows-arm64')).toBe('https://github.com/CartagoGit/yampdf/releases/download/v0.21.0-alpha.1/yampdf-worker-windows-arm64.exe');
	expect(workerAssetFilename('linux-x64-musl')).toBe('yampdf-worker-linux-x64-musl');
});

test('worker assets must cover each known target exactly once', () => {
	const [first, ...rest] = assets;
	expect(parseWorkerAssetManifest(fixture).assets).toHaveLength(8);
	expect(() => parseWorkerAssetManifest({ ...fixture, assets: rest })).toThrow('Missing worker asset');
	expect(() => parseWorkerAssetManifest({ ...fixture, assets: [...assets, first] })).toThrow('Duplicate worker target');
	expect(() => parseWorkerAssetManifest({ ...fixture, assets: [{ ...first, target: 'unsupported' }, ...rest] })).toThrow('Unknown worker target');
});

test('invalid identities, mutable references, traversal and invalid integrity values fail closed', () => {
	expect(() => parseWorkerAssetManifest({ ...fixture, revision: 'main' })).toThrow('manifest identity');
	expect(() => parseWorkerAssetManifest({ ...fixture, coreVersion: '^0.10.3' })).toThrow('manifest identity');
	expect(() => workerAssetUrl('latest', 'linux-x64-glibc')).toThrow('exact project version tag');
	expect(() => workerAssetUrl('v0.21.0/../another', 'linux-x64-glibc')).toThrow('exact project version tag');
	const [first, ...rest] = assets;
	for (const override of [{ bytes: 0 }, { bytes: 1.5 }, { bytes: 64 * 1024 * 1024 + 1 }, { sha256: 'not-a-digest' }]) {
		expect(() => parseWorkerAssetManifest({ ...fixture, assets: [{ ...first, ...override }, ...rest] })).toThrow('asset metadata');
	}
	expect(() => parseWorkerAssetManifest({ ...fixture, assets: [{ ...first, filename: '../other' }, ...rest] })).toThrow('asset filename');
});
