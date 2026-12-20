import { randomUUID } from 'node:crypto';
import { expect, test } from 'bun:test';
import { chmod, chown, link, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStressProofDirectory, finalizeStressProof, inventoryHistoricalCheckpoints, retryInterruptedStressProof, retryOwnedStressProofs } from './checkpoint-artifact.service.ts';
import { cacheLockPath } from './repository-cache.service.ts';

async function fixture(retainArtifacts = false) {
	const root = await mkdtemp(join(tmpdir(), 'yampdf-stress-proof-test-'));
	const owner = await createStressProofDirectory(join(root, 'proof'), randomUUID(), retainArtifacts);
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

test('creation rejects replaceable ancestors and accepts trusted sticky directories', async () => {
	const root = await mkdtemp(join(tmpdir(), 'yampdf-stress-ancestry-'));
	try {
		const parent = join(root, 'parent');
		await mkdir(parent);
		await chmod(root, 0o777);
		await expect(createStressProofDirectory(join(parent, 'proof'), randomUUID(), false)).rejects.toThrow('replaceable cache ancestor');
		await expect(createStressProofDirectory(join(parent, 'new-default-parent', 'proof'), randomUUID(), false, true)).rejects.toThrow('replaceable cache ancestor');
		expect(await readdir(parent)).toEqual([]);
		await chmod(root, 0o1777);
		const owner = await createStressProofDirectory(join(parent, 'new-default-parent', 'proof'), randomUUID(), false, true);
		await finalizeStressProof(owner, { status: 'validated' }, true);
		expect((await readdir(owner.directory)).sort()).toEqual(['.yampdf-stress-proof-owner.json', 'summary.json']);
		await symlink(parent, join(root, 'linked'));
		await expect(createStressProofDirectory(join(root, 'linked', 'another'), randomUUID(), false)).rejects.toThrow('replaceable cache ancestor');
	} finally { await rm(root, { force: true, recursive: true }); }
});

test('changed ancestor permissions prevent receipt and recursive removal', async () => {
	const { root, owner } = await fixture();
	try {
		await chmod(root, 0o777);
		await expect(finalizeStressProof(owner, { status: 'validated' }, true)).rejects.toThrow('replaceable cache ancestor');
		expect(await retryInterruptedStressProof(owner.directory)).toBe(false);
		expect(await readFile(join(owner.directory, 'output', 'proof.bin'), 'utf8')).toBe('output');
		expect((await readdir(owner.directory))).not.toContain('summary.json');
	} finally { await rm(root, { force: true, recursive: true }); }
});

test('writable generated artifact and hardlinked ownership marker fail closed', async () => {
	const { root, owner } = await fixture();
	try {
		await chmod(join(owner.directory, 'output'), 0o777);
		await expect(finalizeStressProof(owner, { status: 'validated' }, true)).rejects.toThrow('writable');
		expect(await readFile(join(owner.directory, 'input', 'proof.bin'), 'utf8')).toBe('input');
		await chmod(join(owner.directory, 'output'), 0o700);
		await link(join(owner.directory, '.yampdf-stress-proof-owner.json'), join(root, 'linked-marker.json'));
		await expect(finalizeStressProof(owner, { status: 'validated' }, true)).rejects.toThrow('ownership marker changed');
		expect(await readFile(join(owner.directory, 'output', 'proof.bin'), 'utf8')).toBe('output');
	} finally { await rm(root, { force: true, recursive: true }); }
});

test.skipIf(process.getuid?.() !== 0)('foreign-owned ancestor is rejected even with private mode', async () => {
	const root = await mkdtemp(join(tmpdir(), 'yampdf-stress-foreign-owner-'));
	try {
		const parent = join(root, 'parent');
		await mkdir(parent, { mode: 0o700 });
		await chown(parent, 65534, 65534);
		await expect(createStressProofDirectory(join(parent, 'proof'), randomUUID(), false)).rejects.toThrow('replaceable cache ancestor');
		expect(await readdir(parent)).toEqual([]);
	} finally { await rm(root, { force: true, recursive: true }); }
});

test('historical inventory measures owned files, reports byte-identical expectations and preserves links', async () => {
	const root = await mkdtemp(join(tmpdir(), 'yampdf-checkpoint-inventory-'));
	try {
		const checkpoints = join(root, '.cache/yampdf/checkpoints');
		for (const [name, content] of [['one', 'same'], ['two', 'same'], ['three', 'diff']]) {
			const directory = join(checkpoints, name!);
			await mkdir(directory, { recursive: true });
			await writeFile(join(directory, 'expectations.jsonl'), content!);
		}
		await symlink(join(checkpoints, 'one'), join(checkpoints, 'linked'));
		const inventory = await inventoryHistoricalCheckpoints(root);
		expect(inventory.complete).toBe(false);
		expect(inventory.entries.find(entry => entry.path.endsWith('/linked'))?.state).toBe('partial');
		expect(inventory.duplicateExpectations).toHaveLength(1);
		expect(inventory.duplicateExpectations[0]).toMatchObject({ bytes: 4, paths: [
			join(checkpoints, 'one/expectations.jsonl'), join(checkpoints, 'two/expectations.jsonl'),
		] });
		expect(await readFile(join(checkpoints, 'two/expectations.jsonl'), 'utf8')).toBe('same');
	} finally { await rm(root, { force: true, recursive: true }); }
});

test.skipIf(process.platform !== 'linux' || !Bun.which('flock'))('interrupted proof retries only after owner exit and under its stable lock', async () => {
	const root = await mkdtemp(join(tmpdir(), 'yampdf-stress-proof-retry-'));
	const runId = randomUUID();
	const path = join(root, 'proof');
	const module = join(import.meta.dir, 'checkpoint-artifact.service.ts');
	const child = Bun.spawnSync([process.execPath, '-e', `
		import { createStressProofDirectory } from ${JSON.stringify(module)};
		import { mkdir, writeFile } from 'node:fs/promises';
		const path = ${JSON.stringify(path)};
		const runId = ${JSON.stringify(runId)};
		await createStressProofDirectory(path, runId, false);
		await mkdir(path + '/output');
		await writeFile(path + '/output/merged.pdf', 'generated');
		await writeFile(path + '/summary.json', JSON.stringify({
			runId, status: 'validated', artifactRetention: { status: 'pending', retainArtifacts: false, teardownVerified: true },
		}));
	`]);
	try {
		expect(child.exitCode).toBe(0);
		const lock = cacheLockPath(root, 'generated-test-tmp', `fixture-${runId}`);
		const busy = Bun.spawnSync(['flock', '--exclusive', lock, process.execPath, '-e', `
			import { retryOwnedStressProofs } from ${JSON.stringify(module)};
			console.log(await retryOwnedStressProofs(${JSON.stringify(root)}, [${JSON.stringify(path)}]));
		`]);
		expect(busy.exitCode).toBe(0);
		expect(busy.stdout.toString().trim()).toBe('0');
		expect(await readFile(join(path, 'output/merged.pdf'), 'utf8')).toBe('generated');
		expect(await retryOwnedStressProofs(root, [path])).toBe(1);
		expect((await readdir(path)).sort()).toEqual(['.yampdf-stress-proof-owner.json', 'summary.json']);
		expect(await retryInterruptedStressProof(path)).toBe(false);
	} finally { await rm(root, { force: true, recursive: true }); }
});

test('a live owner with a pending receipt cannot be compacted by maintenance', async () => {
	const { root, owner } = await fixture();
	try {
		await writeFile(join(owner.directory, 'summary.json'), JSON.stringify({
			runId: owner.runId, status: 'validated', artifactRetention: { status: 'pending', retainArtifacts: false, teardownVerified: true },
		}));
		expect(await retryInterruptedStressProof(owner.directory)).toBe(false);
		expect(await readFile(join(owner.directory, 'output', 'proof.bin'), 'utf8')).toBe('output');
	} finally { await rm(root, { force: true, recursive: true }); }
});

test('historical inventory stops outer and nested enumeration at the global inspection bound', async () => {
	const root = await mkdtemp(join(tmpdir(), 'yampdf-checkpoint-bound-'));
	try {
		const checkpoints = join(root, '.cache/yampdf/checkpoints');
		for (const name of ['a', 'b', 'c', 'd']) {
			const directory = join(checkpoints, name);
			await mkdir(directory, { recursive: true });
			for (const file of ['one', 'two', 'three']) await writeFile(join(directory, file), 'generated');
		}
		const inventory = await inventoryHistoricalCheckpoints(root, 3);
		expect(inventory.complete).toBe(false);
		expect(inventory.entries).toHaveLength(1);
		expect(inventory.entries[0]).toMatchObject({ state: 'partial', files: 2, issue: 'Checkpoint inspection bound exceeded.' });
		expect(await readFile(join(checkpoints, 'd/three'), 'utf8')).toBe('generated');
	} finally { await rm(root, { force: true, recursive: true }); }
});
