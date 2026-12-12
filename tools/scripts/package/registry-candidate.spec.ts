import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { verifyRegistryReceipt } from './registry-candidate.script.ts';

const identity = { component: 'ts', commit: 'a'.repeat(40), version: '0.19.0-alpha.1' };
const sdk = Buffer.from('synthetic SDK archive');
const worker = Buffer.from('synthetic native archive');
const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const sdkArchive = { file: 'sdk.tgz', bytes: sdk.length, sha256: sha256(sdk) };
const workerArchive = { file: 'worker.tgz', bytes: worker.length, sha256: sha256(worker) };

function receipt() {
	return {
		schemaVersion: 1 as const,
		...identity,
		artifacts: [sdkArchive, workerArchive],
		consumers: [{ platform: 'linux-x64-gnu', archives: [sdkArchive.sha256, workerArchive.sha256] }],
	};
}

describe('local registry candidate evidence', () => {
	let directory: string;

	beforeEach(async () => {
		directory = await mkdtemp(join(tmpdir(), 'yampdf-registry-receipt-'));
		await Promise.all([
			writeFile(join(directory, sdkArchive.file), sdk),
			writeFile(join(directory, workerArchive.file), worker),
		]);
	});

	afterEach(async () => {
		await rm(directory, { recursive: true, force: true });
	});

	test('verifies exact archive bytes and the named clean consumer target', async () => {
		expect(await verifyRegistryReceipt(directory, identity, receipt(), ['linux-x64-gnu'])).toEqual(receipt());
	});

	test.each([
		{ ...identity, component: 'python' },
		{ ...identity, commit: 'b'.repeat(40) },
		{ ...identity, version: '0.19.0-alpha.2' },
	])('rejects a receipt for a conflicting identity', async (other) => {
		await expect(verifyRegistryReceipt(directory, other, receipt())).rejects.toThrow('identity mismatch');
	});

	test('rejects byte substitutions even if the size is unchanged', async () => {
		await writeFile(join(directory, workerArchive.file), Buffer.alloc(worker.length, 32));
		await expect(verifyRegistryReceipt(directory, identity, receipt())).rejects.toThrow('hash mismatch');
	});

	test('requires the receipt and every artifact to be covered', async () => {
		await expect(verifyRegistryReceipt(directory, identity, { ...receipt(), consumers: [] })).rejects.toThrow('Missing');
		const partial = { ...receipt(), consumers: [{ platform: 'linux-x64-gnu', archives: [sdkArchive.sha256] }] };
		await expect(verifyRegistryReceipt(directory, identity, partial)).rejects.toThrow('Missing consumer proof');
		await expect(verifyRegistryReceipt(directory, identity, receipt(), ['win32-x64'])).rejects.toThrow('win32-x64');
	});

	test('rejects consumer references to archives that are absent from the receipt', async () => {
		const unrelated = { ...receipt(), consumers: [{ platform: 'linux-x64-gnu', archives: ['9'.repeat(64)] }] };
		await expect(verifyRegistryReceipt(directory, identity, unrelated)).rejects.toThrow('unlisted archive');
	});

	test('rejects archive paths outside the candidate directory', async () => {
		const outside = await mkdtemp(join(tmpdir(), 'yampdf-registry-outside-'));
		try {
			const outsideFile = join(outside, 'outside.tgz');
			await writeFile(outsideFile, sdk);
			await symlink(outsideFile, join(directory, 'elsewhere.tgz'), 'file');
			await expect(verifyRegistryReceipt(directory, identity, {
				...receipt(), artifacts: [{ ...sdkArchive, file: 'elsewhere.tgz' }],
			})).rejects.toThrow('leaves the candidate directory');
		} finally {
			await rm(outside, { recursive: true, force: true });
		}
	});

	test('rejects excessive receipt entries before reading any archive', async () => {
		await expect(verifyRegistryReceipt(directory, identity, {
			...receipt(), artifacts: Array.from({ length: 65 }, () => sdkArchive),
		})).rejects.toThrow('excessive registry receipt entries');
	});
});
