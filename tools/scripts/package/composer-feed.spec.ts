import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stageComposerFeed } from './composer-feed.script.ts';

const packageName = 'yampdf/yampdf';
const baseUrl = 'https://cartagogit.github.io/yampdf/composer';

async function writeCandidate(directory: string, version: string, commit = 'a'.repeat(40)) {
	await mkdir(directory);
	await Bun.write(join(directory, 'composer.json'), JSON.stringify({ name: packageName, version, require: { php: '>=8.0' } }));
	const file = 'yampdf-composer.zip';
	execFileSync('python3', ['-m', 'zipfile', '-c', file, 'composer.json'], { cwd: directory });
	const zip = Bun.file(join(directory, file));
	const bytes = new Uint8Array(await zip.arrayBuffer());
	const sha256 = createHash('sha256').update(bytes).digest('hex');
	const identity = { component: 'php', version, commit };
	await Bun.write(join(directory, 'provenance.json'), JSON.stringify({ ...identity, tag: `php/v${version}` }));
	await Bun.write(join(directory, 'receipt.json'), JSON.stringify({
		...identity,
		schemaVersion: 1,
		artifacts: [{ file, sha256, bytes: bytes.length }],
		consumers: [{ platform: 'linux-x64-glibc', archives: [sha256] }],
	}));
	return { bytes, sha256, commit };
}

test('indexes all verified component versions with exact archived bytes and Composer metadata', async () => {
	const root = await mkdtemp(join(tmpdir(), 'yampdf-composer-index-'));
	try {
		const alpha = join(root, 'alpha');
		const latest = join(root, 'latest');
		await writeCandidate(alpha, '0.10.2');
		const candidate = await writeCandidate(latest, '0.11.0-alpha.1');
		const output = join(root, 'feed');
		await stageComposerFeed(output, baseUrl, [latest, alpha, latest]);
		const versions = (await Bun.file(join(output, 'packages.json')).json()).packages[packageName];
		expect(Object.keys(versions)).toEqual(['0.10.2', '0.11.0-alpha.1']);
		expect(versions['0.11.0-alpha.1']).toEqual({
			name: packageName,
			version: '0.11.0-alpha.1',
			require: { php: '>=8.0' },
			dist: {
				type: 'zip',
				url: `${baseUrl}/dist/yampdf-0.11.0-alpha.1.zip`,
				reference: candidate.commit,
				shasum: createHash('sha1').update(candidate.bytes).digest('hex'),
			},
		});
		expect(new Uint8Array(await Bun.file(join(output, 'dist/yampdf-0.11.0-alpha.1.zip')).arrayBuffer())).toEqual(candidate.bytes);
		expect(await Bun.file(join(output, 'SHA256SUMS')).text()).toContain(`${candidate.sha256}  dist/yampdf-0.11.0-alpha.1.zip\n`);
	} finally {
		await rm(root, { force: true, recursive: true });
	}
});

test('rejects conflicting certified versions and tampered archives before writing a feed', async () => {
	const root = await mkdtemp(join(tmpdir(), 'yampdf-composer-reject-'));
	try {
		const first = join(root, 'first');
		const second = join(root, 'second');
		const output = join(root, 'feed');
		const { bytes } = await writeCandidate(first, '0.10.2');
		await writeCandidate(second, '0.10.2', 'b'.repeat(40));
		await expect(stageComposerFeed(output, baseUrl, [first, second])).rejects.toThrow('Conflicting');
		bytes[0] = 0;
		await Bun.write(join(first, 'yampdf-composer.zip'), bytes);
		await expect(stageComposerFeed(output, baseUrl, [first])).rejects.toThrow('hash mismatch');
		expect(await Bun.file(join(output, 'packages.json')).exists()).toBeFalse();
	} finally {
		await rm(root, { force: true, recursive: true });
	}
});
