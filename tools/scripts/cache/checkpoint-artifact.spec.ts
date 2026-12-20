import { expect, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStressProofDirectory, finalizeStressProof } from './checkpoint-artifact.service.ts';

async function fixture(retainArtifacts = false) {
	const root = await mkdtemp(join(tmpdir(), 'yampdf-stress-proof-test-'));
	const owner = await createStressProofDirectory(join(root, 'proof'), 'test-run', retainArtifacts);
	for (const directory of ['worker', 'input', 'output']) {
		await mkdir(join(owner.directory, directory));
		await writeFile(join(owner.directory, directory, 'proof.bin'), directory);
	}
	for (const file of ['request.json', 'expectations.jsonl']) await writeFile(join(owner.directory, file), 'generated');
	return { root, owner };
}

test('completed default proof retains only its owner and summary, including replay digests', async () => {
	const { root, owner } = await fixture();
	try {
		const summary = { status: 'validated', replayArtifacts: { request: { sha256: 'fixture' } } };
		await finalizeStressProof(owner, summary, true);
		expect((await readdir(owner.directory)).sort()).toEqual(['.yampdf-stress-proof-owner.json', 'summary.json']);
		expect(JSON.parse(await readFile(join(owner.directory, 'summary.json'), 'utf8'))).toMatchObject({
			status: 'validated', replayArtifacts: summary.replayArtifacts, artifactRetention: { status: 'complete' },
		});
		await finalizeStressProof(owner, summary, true);
		expect((await readdir(owner.directory)).sort()).toEqual(['.yampdf-stress-proof-owner.json', 'summary.json']);
	} finally { await rm(root, { force: true, recursive: true }); }
});

test('explicit replay retention removes only the generated input corpus', async () => {
	const { root, owner } = await fixture(true);
	try {
		await finalizeStressProof(owner, { status: 'validated' }, true);
		expect((await readdir(owner.directory)).sort()).toEqual([
			'.yampdf-stress-proof-owner.json', 'expectations.jsonl', 'output', 'request.json', 'summary.json', 'worker',
		]);
	} finally { await rm(root, { force: true, recursive: true }); }
});

test('unverified container teardown preserves all generated artifacts', async () => {
	const { root, owner } = await fixture();
	try {
		await finalizeStressProof(owner, { status: 'failed' }, false);
		expect(await readFile(join(owner.directory, 'output', 'proof.bin'), 'utf8')).toBe('output');
		expect(JSON.parse(await readFile(join(owner.directory, 'summary.json'), 'utf8')).artifactRetention.status)
			.toBe('preserved-unverified-teardown');
	} finally { await rm(root, { force: true, recursive: true }); }
});

test('linked artifact prevents every deletion and preserves unrelated content', async () => {
	const { root, owner } = await fixture();
	try {
		const outside = join(root, 'outside.txt');
		await writeFile(outside, 'keep');
		await symlink(outside, join(owner.directory, 'output', 'link'));
		await expect(finalizeStressProof(owner, { status: 'validated' }, true)).rejects.toThrow('linked');
		expect(await readFile(outside, 'utf8')).toBe('keep');
		expect(await readFile(join(owner.directory, 'input', 'proof.bin'), 'utf8')).toBe('input');
		expect(JSON.parse(await readFile(join(owner.directory, 'summary.json'), 'utf8')).status).toBe('failed');
	} finally { await rm(root, { force: true, recursive: true }); }
});

test('directory replacement or pre-existing output cannot be adopted', async () => {
	const { root, owner } = await fixture();
	try {
		await expect(createStressProofDirectory(owner.directory, 'different-run', false)).rejects.toThrow();
		await rm(owner.directory, { force: true, recursive: true });
		await mkdir(owner.directory, { mode: 0o700 });
		await writeFile(join(owner.directory, 'unrelated.txt'), 'keep');
		await expect(finalizeStressProof(owner, { status: 'failed' }, true)).rejects.toThrow();
		expect(await readFile(join(owner.directory, 'unrelated.txt'), 'utf8')).toBe('keep');
	} finally { await rm(root, { force: true, recursive: true }); }
});
