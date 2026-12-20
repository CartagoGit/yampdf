import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

const OWNER_FILE = '.yampdf-stress-proof-owner.json';
const SUMMARY_FILE = 'summary.json';
const GENERATED_ARTIFACTS = ['input', 'request.json', 'expectations.jsonl', 'worker', 'output'] as const;
const MAX_TREE_ENTRIES = 250_000;

interface StressProofOwner {
	schemaVersion: 1;
	kind: 'yampdf-stress-proof';
	runId: string;
	directory: string;
	uid: number;
	device: number;
	inode: number;
	retainArtifacts: boolean;
}

export type StressProofDirectory = Readonly<StressProofOwner>;

function currentUid(): number {
	return process.getuid?.() ?? -1;
}

export async function createStressProofDirectory(path: string, runId: string, retainArtifacts: boolean): Promise<StressProofDirectory> {
	const directory = resolve(path);
	if (await realpath(dirname(directory)) !== dirname(directory)) throw new Error('Stress proof parent must be a direct directory.');
	await mkdir(directory, { mode: 0o700 });
	const info = await lstat(directory);
	const owner: StressProofOwner = {
		schemaVersion: 1, kind: 'yampdf-stress-proof', runId, directory,
		uid: currentUid(), device: info.dev, inode: info.ino, retainArtifacts,
	};
	await writeFile(join(directory, OWNER_FILE), JSON.stringify(owner), { flag: 'wx', mode: 0o600 });
	return owner;
}

async function assertOwnedDirectory(owner: StressProofDirectory): Promise<void> {
	const info = await lstat(owner.directory);
	if (!info.isDirectory() || info.isSymbolicLink() || info.uid !== currentUid()
		|| info.dev !== owner.device || info.ino !== owner.inode || (info.mode & 0o077) !== 0
		|| await realpath(owner.directory) !== owner.directory) {
		throw new Error('Stress proof directory ownership changed.');
	}
	const marker = join(owner.directory, OWNER_FILE);
	const markerInfo = await lstat(marker);
	if (!markerInfo.isFile() || markerInfo.isSymbolicLink() || markerInfo.uid !== currentUid() || markerInfo.size > 4096
		|| JSON.stringify(JSON.parse(await readFile(marker, 'utf8'))) !== JSON.stringify(owner)) {
		throw new Error('Stress proof ownership marker changed.');
	}
}

async function safeArtifactTree(path: string, budget: { count: number }, depth = 0): Promise<void> {
	if (++budget.count > MAX_TREE_ENTRIES || depth > 64) throw new Error('Stress proof artifact tree exceeds its inspection bound.');
	const info = await lstat(path);
	if (info.isSymbolicLink() || info.uid !== currentUid()) throw new Error('Stress proof artifact is linked or foreign-owned.');
	if (info.isDirectory()) {
		for (const name of await readdir(path)) await safeArtifactTree(join(path, name), budget, depth + 1);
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
	await writeFile(pending, `${JSON.stringify(summary, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
	try { await rename(pending, destination); }
	finally { await rm(pending, { force: true }); }
}

/** Receipt precedes disposal. Missing proof of container teardown preserves all generated artifacts. */
export async function finalizeStressProof(owner: StressProofDirectory, summary: Record<string, unknown>, teardownVerified: boolean): Promise<void> {
	summary.artifactRetention = {
		retainArtifacts: owner.retainArtifacts,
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
		await assertOwnedDirectory(owner);
		for (const path of existing) await rm(path, { recursive: true, force: true });
		summary.artifactRetention = { retainArtifacts: owner.retainArtifacts, status: 'complete' };
	} catch (error) {
		summary.artifactRetention = { retainArtifacts: owner.retainArtifacts, status: 'failed', reason: error instanceof Error ? error.message : String(error) };
		summary.status = 'failed';
		throw error;
	} finally {
		await writeReceipt(owner, summary);
	}
}
