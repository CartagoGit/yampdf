import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, mkdir, open, opendir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { assertOwnedCacheDirectory, assertTrustedCacheAncestry, cacheLockPath, repositoryProcessIdentity, repositoryProcessIsActive } from './repository-cache.service.ts';

const OWNER_FILE = '.yampdf-stress-proof-owner.json';
const SUMMARY_FILE = 'summary.json';
const GENERATED_ARTIFACTS = ['input', 'request.json', 'expectations.jsonl', 'worker', 'output'] as const;
const MAX_TREE_ENTRIES = 250_000;
const MAX_CHECKPOINT_HASH_BYTES = 256 * 1024 * 1024;
const MAX_EXPECTATION_BYTES = 64 * 1024 * 1024;
const RUN_ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;

interface StressProofOwner {
	schemaVersion: 1;
	kind: 'yampdf-stress-proof';
	runId: string;
	directory: string;
	uid: number;
	device: number;
	inode: number;
	retainArtifacts: boolean;
	pid: number;
	processIdentity: string;
}

export type StressProofDirectory = Readonly<StressProofOwner>;

function currentUid(): number {
	return process.getuid?.() ?? -1;
}

export async function createStressProofDirectory(path: string, runId: string, retainArtifacts: boolean, createParent = false): Promise<StressProofDirectory> {
	const directory = resolve(path);
	if (createParent) assertOwnedCacheDirectory(dirname(directory), true);
	else assertTrustedCacheAncestry(dirname(directory));
	await mkdir(directory, { mode: 0o700 });
	assertTrustedCacheAncestry(directory);
	const info = await lstat(directory);
	const owner: StressProofOwner = {
		schemaVersion: 1, kind: 'yampdf-stress-proof', runId, directory,
		uid: currentUid(), device: info.dev, inode: info.ino, retainArtifacts,
		pid: process.pid, processIdentity: repositoryProcessIdentity(process.pid),
	};
	await writeFile(join(directory, OWNER_FILE), JSON.stringify(owner), { flag: 'wx', mode: 0o600 });
	return owner;
}

async function assertOwnedDirectory(owner: StressProofDirectory): Promise<void> {
	assertTrustedCacheAncestry(owner.directory);
	const info = await lstat(owner.directory);
	if (!info.isDirectory() || info.isSymbolicLink() || info.uid !== currentUid() || owner.uid !== currentUid()
		|| info.dev !== owner.device || info.ino !== owner.inode || (info.mode & 0o077) !== 0
		|| await realpath(owner.directory) !== owner.directory) {
		throw new Error('Stress proof directory ownership changed.');
	}
	const marker = join(owner.directory, OWNER_FILE);
	const markerInfo = await lstat(marker);
	if (!markerInfo.isFile() || markerInfo.isSymbolicLink() || markerInfo.uid !== currentUid() || markerInfo.nlink !== 1 || (markerInfo.mode & 0o077) !== 0 || markerInfo.size > 4096
		|| JSON.stringify(JSON.parse(await readFile(marker, 'utf8'))) !== JSON.stringify(owner)) {
		throw new Error('Stress proof ownership marker changed.');
	}
}

async function safeArtifactTree(path: string, budget: { count: number }, depth = 0): Promise<void> {
	if (++budget.count > MAX_TREE_ENTRIES || depth > 64) throw new Error('Stress proof artifact tree exceeds its inspection bound.');
	const info = await lstat(path);
	if (info.isSymbolicLink() || info.uid !== currentUid() || (info.mode & 0o022) !== 0) throw new Error('Stress proof artifact is linked, writable or foreign-owned.');
	if (info.isDirectory()) {
		for await (const entry of await opendir(path)) await safeArtifactTree(join(path, entry.name), budget, depth + 1);
	} else if (!info.isFile() || info.nlink !== 1) {
		throw new Error('Stress proof artifact is not a private regular file.');
	}
}

async function artifactExists(path: string): Promise<boolean> {
	try { await lstat(path); return true; }
	catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
		throw error;
	}
}

/** Atomically replace only the receipt belonging to this newly created proof directory. */
async function writeReceipt(owner: StressProofDirectory, summary: Record<string, unknown>): Promise<void> {
	await assertOwnedDirectory(owner);
	const destination = join(owner.directory, SUMMARY_FILE);
	if (await artifactExists(destination)) {
		const info = await lstat(destination);
		if (!info.isFile() || info.isSymbolicLink() || info.uid !== owner.uid || info.nlink !== 1) {
			throw new Error('Stress proof receipt is unsafe.');
		}
	}
	const pending = join(owner.directory, `.summary-${randomUUID()}.pending`);
	try {
		const file = await open(pending, 'wx', 0o600);
		try {
			await file.writeFile(`${JSON.stringify(summary, null, 2)}\n`);
			await file.sync();
		} finally { await file.close(); }
		await assertOwnedDirectory(owner);
		await rename(pending, destination);
		const directory = await open(owner.directory, 'r');
		try { await directory.sync(); }
		finally { await directory.close(); }
	} finally {
		if (await artifactExists(pending)) {
			await assertOwnedDirectory(owner);
			await rm(pending, { force: true });
		}
	}
}

/** Receipt precedes disposal. Missing proof of container teardown preserves all generated artifacts. */
export async function finalizeStressProof(owner: StressProofDirectory, summary: Record<string, unknown>, teardownVerified: boolean): Promise<void> {
	summary.runId = owner.runId;
	summary.artifactRetention = {
		retainArtifacts: owner.retainArtifacts, teardownVerified,
		status: teardownVerified ? 'pending' : 'preserved-unverified-teardown',
	};
	await writeReceipt(owner, summary);
	if (!teardownVerified) return;
	const candidates = (owner.retainArtifacts ? ['input'] as const : GENERATED_ARTIFACTS)
		.map(name => join(owner.directory, name));
	const existing: string[] = [];
	const budget = { count: 0 };
	try {
		for (const path of candidates) {
			if (!await artifactExists(path)) continue;
			await safeArtifactTree(path, budget);
			existing.push(path);
		}
		for (const path of existing) {
			await assertOwnedDirectory(owner);
			await rm(path, { recursive: true, force: true });
		}
		summary.artifactRetention = { retainArtifacts: owner.retainArtifacts, status: 'complete', teardownVerified };
	} catch (error) {
		summary.artifactRetention = { retainArtifacts: owner.retainArtifacts, status: 'failed', teardownVerified, reason: error instanceof Error ? error.message : String(error) };
		summary.status = 'failed';
		throw error;
	} finally {
		await writeReceipt(owner, summary);
	}
}

async function readOwnedProof(path: string): Promise<StressProofOwner | null> {
	try {
		assertTrustedCacheAncestry(path);
		const directory = await lstat(path);
		if (!directory.isDirectory() || directory.isSymbolicLink() || directory.uid !== currentUid()
			|| await realpath(path) !== resolve(path)) return null;
		const marker = join(path, OWNER_FILE);
		const info = await lstat(marker);
		if (!info.isFile() || info.isSymbolicLink() || info.uid !== currentUid() || info.nlink !== 1
			|| (info.mode & 0o077) !== 0 || info.size > 4096) return null;
		const owner = JSON.parse(await readFile(marker, 'utf8')) as StressProofOwner;
		if (owner.schemaVersion !== 1 || owner.kind !== 'yampdf-stress-proof' || owner.directory !== resolve(path)
			|| !RUN_ID.test(owner.runId) || typeof owner.retainArtifacts !== 'boolean' || typeof owner.processIdentity !== 'string') return null;
		await assertOwnedDirectory(owner);
		return owner;
	} catch { return null; }
}

async function pendingReceipt(owner: StressProofOwner): Promise<Record<string, unknown> | null> {
	const receipt = join(owner.directory, SUMMARY_FILE);
	try {
		const info = await lstat(receipt);
		if (!info.isFile() || info.isSymbolicLink() || info.uid !== owner.uid || info.nlink !== 1 || info.size > 1024 * 1024) return null;
		const summary = JSON.parse(await readFile(receipt, 'utf8')) as Record<string, unknown>;
		const retention = summary.artifactRetention as { status?: string; teardownVerified?: boolean; retainArtifacts?: boolean } | undefined;
		return summary.runId === owner.runId && retention?.teardownVerified === true && retention.status === 'pending'
			&& retention.retainArtifacts === owner.retainArtifacts ? summary : null;
	} catch { return null; }
}

/** Internal lock-held retry: only a terminal owned process and a durable teardown receipt admit disposal. */
export async function retryInterruptedStressProof(path: string): Promise<boolean> {
	const owner = await readOwnedProof(path);
	if (!owner || repositoryProcessIsActive(owner.pid, owner.processIdentity)) return false;
	const summary = await pendingReceipt(owner);
	if (!summary) return false;
	try {
		await finalizeStressProof(owner, summary, true);
		return true;
	} catch { return false; }
}

/** Stable external lock is shared with explicit maintenance; a live or unverifiable owner is never retried. */
export async function retryOwnedStressProofs(root: string, paths: readonly string[]): Promise<number> {
	if (process.platform !== 'linux' || !Bun.which('flock')) return 0;
	let compacted = 0;
	for (const path of paths) {
		const owner = await readOwnedProof(path);
		if (!owner || repositoryProcessIsActive(owner.pid, owner.processIdentity) || !await pendingReceipt(owner)) continue;
		try {
			const lock = cacheLockPath(root, 'generated-test-tmp', `fixture-${owner.runId}`);
			const result = Bun.spawnSync(['flock', '--nonblock', '--exclusive', '--conflict-exit-code', '75', lock,
			process.execPath, join(import.meta.dir, 'repository-cache.script.ts'), '--locked-compact-stress', owner.directory],
		{ stdout: 'pipe', stderr: 'pipe' });
			if (result.exitCode === 0 && result.stdout.toString().trim() === 'compacted') compacted++;
		} catch { /* Missing lock authority or an unavailable cache preserves the proof. */ }
	}
	return compacted;
}

async function boundedNames(directory: string, limit: number): Promise<{ names: string[]; complete: boolean }> {
	const names: string[] = [];
	for await (const entry of await opendir(directory)) {
		if (names.length >= limit) return { names: names.sort(), complete: false };
		names.push(entry.name);
	}
	return { names: names.sort(), complete: true };
}

export async function retryDefaultStressProofs(root: string): Promise<number> {
	const directory = join(resolve(root), '.cache/yampdf/benchmarks');
	try {
		const info = await lstat(directory);
		if (!info.isDirectory() || info.isSymbolicLink() || info.uid !== currentUid() || await realpath(directory) !== directory) return 0;
		const { names, complete } = await boundedNames(directory, 4096);
		if (!complete) return 0;
		return retryOwnedStressProofs(root, names.filter(name => name.startsWith('stress-') && RUN_ID.test(name.slice(7)))
			.map(name => join(directory, name)));
	} catch { return 0; }
}

interface CheckpointEntry {
	path: string;
	bytes: number;
	files: number;
	state: 'measured' | 'partial';
	issue?: string;
}
interface ExpectationFile { path: string; bytes: number }

export interface CheckpointInventory {
	entries: CheckpointEntry[];
	duplicateExpectations: Array<{ sha256: string; bytes: number; paths: string[] }>;
	ownedProofs: string[];
	complete: boolean;
}

/** Read-only historical inventory. Unknown or unreadable data is never deletion authority. */
export async function inventoryHistoricalCheckpoints(root: string, maximumEntries = MAX_TREE_ENTRIES): Promise<CheckpointInventory> {
	if (!Number.isSafeInteger(maximumEntries) || maximumEntries < 1 || maximumEntries > MAX_TREE_ENTRIES) throw new Error('Invalid checkpoint inspection bound.');
	const directory = join(resolve(root), '.cache/yampdf/checkpoints');
	const inventory: CheckpointInventory = { entries: [], duplicateExpectations: [], ownedProofs: [], complete: true };
	const expectations = new Map<number, ExpectationFile[]>();
	let visited = 0;
	const walk = async (path: string, entry: CheckpointEntry, depth: number): Promise<void> => {
		try {
			if (++visited > maximumEntries || depth > 64) throw new Error('Checkpoint inspection bound exceeded.');
			const info = await lstat(path);
			if (info.isSymbolicLink() || info.uid !== currentUid()) throw new Error('Unsafe or foreign checkpoint member.');
			if (info.isDirectory()) {
				const { names, complete } = await boundedNames(path, maximumEntries - visited);
				if (!complete) {
					entry.state = 'partial';
					entry.issue ??= 'Checkpoint inspection bound exceeded.';
				}
				for (const name of names) {
					if (visited >= maximumEntries) { entry.state = 'partial'; entry.issue ??= 'Checkpoint inspection bound exceeded.'; break; }
					await walk(join(path, name), entry, depth + 1);
				}
			} else if (info.isFile()) {
				entry.bytes += info.size;
				entry.files++;
				if (basename(path) === OWNER_FILE) inventory.ownedProofs.push(dirname(path));
				if (basename(path) === 'expectations.jsonl' && info.nlink === 1 && info.size > 0 && info.size <= MAX_EXPECTATION_BYTES) {
					const group = expectations.get(info.size) ?? [];
					group.push({ path, bytes: info.size });
					expectations.set(info.size, group);
				}
			} else throw new Error('Special checkpoint member.');
		} catch (error) {
			entry.state = 'partial';
			entry.issue ??= (error as NodeJS.ErrnoException).code ?? (error instanceof Error ? error.message : 'Inspection failed.');
		}
	};
	try {
		if (await realpath(directory) !== directory) throw new Error('Unsafe historical checkpoint directory.');
		const roots = await boundedNames(directory, maximumEntries);
		if (!roots.complete) inventory.complete = false;
		for (const name of roots.names) {
			if (visited >= maximumEntries) { inventory.complete = false; break; }
			const entry: CheckpointEntry = { path: join(directory, name), bytes: 0, files: 0, state: 'measured' };
			await walk(entry.path, entry, 0);
			inventory.entries.push(entry);
		}
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ENOENT') inventory.complete = false;
	}
	let hashed = 0;
	for (const [bytes, files] of expectations) {
		if (files.length < 2) continue;
		if (hashed + bytes * files.length > MAX_CHECKPOINT_HASH_BYTES) { inventory.complete = false; continue; }
		hashed += bytes * files.length;
		const hashes = new Map<string, string[]>();
		for (const file of files) {
			try {
				const info = await lstat(file.path);
				if (!info.isFile() || info.isSymbolicLink() || info.uid !== currentUid() || info.size !== file.bytes
					|| info.nlink !== 1 || await realpath(file.path) !== file.path) { inventory.complete = false; continue; }
				const hash = createHash('sha256');
				let length = 0;
				for await (const chunk of createReadStream(file.path)) {
					length += chunk.length;
					if (length > file.bytes) throw new Error('Historical expectation size changed.');
					hash.update(chunk);
				}
				if (length !== file.bytes) throw new Error('Historical expectation size changed.');
				const digest = hash.digest('hex');
				const paths = hashes.get(digest) ?? [];
				paths.push(file.path);
				hashes.set(digest, paths);
			} catch { inventory.complete = false; }
		}
		for (const [sha256, paths] of hashes) {
			if (paths.length > 1) inventory.duplicateExpectations.push({ sha256, bytes, paths });
		}
	}
	inventory.complete &&= inventory.entries.every(entry => entry.state === 'measured');
	return inventory;
}
