import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import catalog from '../../../releases/components.json';
import state from '../../../releases/state.json';
import { planReleaseDownloads } from './release-download-plan.script.ts';

const component = 'php';
const release = state.components[component];
const tag = `${catalog.components[component].tagPrefix}${release.releasedVersion}`;

async function candidate(directory: string, data = Buffer.from('synthetic candidate archive'), filename = 'yampdf-composer.zip'): Promise<void> {
	const sha256 = createHash('sha256').update(data).digest('hex');
	await writeFile(join(directory, filename), data);
	await writeFile(join(directory, 'provenance.json'), JSON.stringify({
		schemaVersion: 1, component, tag, pullRequest: 52, commit: release.releasedCommit,
		version: release.releasedVersion, certifiedCandidate: 'b'.repeat(40),
	}));
	await writeFile(join(directory, 'receipt.json'), JSON.stringify({
		schemaVersion: 1, component, commit: release.releasedCommit, version: release.releasedVersion,
		artifacts: [{ file: filename, bytes: data.length, sha256 }],
		consumers: [{ platform: 'linux-x64-glibc', archives: [sha256] }],
	}));
}

async function withCandidate(run: (directory: string) => Promise<void>): Promise<void> {
	const directory = await mkdtemp(join(tmpdir(), 'yampdf-release-download-plan-'));
	try {
		await candidate(directory);
		await run(directory);
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
}

test('creates a deterministic offline plan bound to the recorded release and verified archive', async () => {
	await withCandidate(async (directory) => {
		const first = await planReleaseDownloads(component, directory);
		const second = await planReleaseDownloads(component, directory);
		expect(first).toEqual(second);
		expect(first).toMatchObject({
			action: 'offline-release-download-plan', status: 'awaiting-owner-authorized-release-upload',
			componentTag: tag, componentCommit: release.releasedCommit,
			registryReleaseReference: { registry: 'packagist', component, version: release.releasedVersion, status: 'candidate-unpublished' },
			assetCount: 4,
		});
		expect(first.assets.map(({ kind, name }) => [kind, name])).toEqual([
			['archive', 'yampdf-composer.zip'],
			['checksum', 'yampdf-composer.zip.sha256'],
			['provenance', `yampdf-php-${release.releasedVersion}-provenance.json`],
			['checksum', `yampdf-php-${release.releasedVersion}-provenance.json.sha256`],
		]);
		expect(first.assets.every((asset) => asset.sha256.length === 64)).toBe(true);
	});
});

test('rejects candidate provenance for a different version, tag, or commit', async () => {
	await withCandidate(async (directory) => {
		const path = join(directory, 'provenance.json');
		const original = await Bun.file(path).json() as Record<string, unknown>;
		for (const [field, value] of [['version', '99.0.0'], ['tag', 'php/v99.0.0'], ['commit', 'c'.repeat(40)]] as const) {
			await writeFile(path, JSON.stringify({ ...original, [field]: value }));
			await expect(planReleaseDownloads(component, directory)).rejects.toThrow('does not match the recorded component release');
		}
	});
});

test('rejects a tampered archive and a path escaping the candidate directory', async () => {
	await withCandidate(async (directory) => {
		await writeFile(join(directory, 'yampdf-composer.zip'), 'tampered');
		await expect(planReleaseDownloads(component, directory)).rejects.toThrow('archive size mismatch');
		await candidate(directory);
		const receiptPath = join(directory, 'receipt.json');
		const receipt = await Bun.file(receiptPath).json() as Record<string, unknown>;
		await writeFile(receiptPath, JSON.stringify({
			...receipt, artifacts: [{ file: '../outside.zip', bytes: 10, sha256: 'a'.repeat(64) }],
		}));
		await expect(planReleaseDownloads(component, directory)).rejects.toThrow('Invalid release asset name');
	});
});

test('rejects individual assets at GitHub’s 2 GiB boundary before reading them', async () => {
	await withCandidate(async (directory) => {
		const receiptPath = join(directory, 'receipt.json');
		const receipt = await Bun.file(receiptPath).json() as Record<string, unknown>;
		const artifacts = receipt.artifacts as Array<Record<string, unknown>>;
		await writeFile(receiptPath, JSON.stringify({
			...receipt, artifacts: [{ ...artifacts[0], bytes: 2 * 1024 ** 3 }],
		}));
		await expect(planReleaseDownloads(component, directory)).rejects.toThrow('under 2 GiB');
	});
});

test('rejects provenance companion name collisions and absent archives', async () => {
	await withCandidate(async (directory) => {
		await candidate(directory, Buffer.from('candidate'), `yampdf-${component}-${release.releasedVersion}-provenance.json`);
		await expect(planReleaseDownloads(component, directory)).rejects.toThrow('Conflicting release asset name');
		await candidate(directory);
		await rm(join(directory, 'yampdf-composer.zip'));
		await expect(planReleaseDownloads(component, directory)).rejects.toThrow();
	});
});
