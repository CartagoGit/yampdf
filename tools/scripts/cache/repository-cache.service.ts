import { randomUUID } from 'node:crypto';
import { closeSync, existsSync, lstatSync, openSync, mkdirSync, readFileSync, readSync, readlinkSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

export const CACHE_OWNER_FILE = '.yampdf-cache-owner.json';
export const CACHE_POLICY = { keepTargets: 2, graceMs: 24 * 60 * 60 * 1000, maximumEntries: 100_000 } as const;
export type CacheKind = 'all-targets' | 'generated-test-tmp' | 'registry-candidates';
interface Owner {
	schema: 1;
	owner: 'yampdf-repository-cache';
	root: string;
	kind: CacheKind;
	key: string;
	uid: number;
	lastUsedAt: number;
	pid: number;
	processIdentity: string;
	active: boolean;
}
export interface CacheEntry {
	kind: CacheKind;
	key: string;
	path: string;
	state: 'unknown' | 'unsafe' | 'active' | 'retained' | 'eligible';
	bytes: number | null;
	lastUsedAt?: number;
}

function uid(): number {
	return process.getuid?.() ?? -1;
}

function keyValid(kind: CacheKind, key: string): boolean {
	if (kind === 'all-targets') return /^[a-f0-9]{64}$/.test(key);
	if (kind === 'registry-candidates') return /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(key);
	return /^fixture-[a-f0-9-]{36}$/.test(key);
}

export function cacheRoot(root: string, kind: CacheKind): string {
	return join(resolve(root), '.cache/yampdf', kind);
}

export function repositoryProcessIdentity(pid: number): string {
	try {
		const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
		return stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19] ?? '';
	} catch {
		return '';
	}
}

function directory(path: string, create = false): void {
	if (!existsSync(path)) {
		if (!create) throw new Error(`Missing directory ${path}`);
		directory(dirname(path), true);
		mkdirSync(path, { mode: 0o700 });
	}
	const info = lstatSync(path);
	if (!info.isDirectory() || info.isSymbolicLink() || realpathSync(path) !== resolve(path)) throw new Error(`Unsafe directory ${path}`);
}

function ownedDirectory(path: string, create = false): void {
	directory(path, create);
	const info = lstatSync(path);
	if (info.uid !== uid() || (info.mode & 0o022) !== 0) throw new Error(`Foreign or writable cache directory ${path}`);
}

function marker(root: string, kind: CacheKind, key: string): Owner | null {
	try {
		const path = join(cacheRoot(root, kind), key);
		ownedDirectory(path);
		if ((lstatSync(path).mode & 0o077) !== 0) return null;
		const file = join(path, CACHE_OWNER_FILE);
		const info = lstatSync(file);
		if (!info.isFile() || info.isSymbolicLink() || info.uid !== uid() || info.size > 4096) return null;
		const value = JSON.parse(readFileSync(file, 'utf8')) as Owner;
		return value.schema === 1 && value.owner === 'yampdf-repository-cache' && value.root === realpathSync(root)
			&& value.kind === kind && value.key === key && value.uid === uid() && Number.isSafeInteger(value.lastUsedAt)
			&& value.lastUsedAt >= 0 && Number.isSafeInteger(value.pid) && value.pid > 0 && typeof value.processIdentity === 'string'
			&& typeof value.active === 'boolean' ? value : null;
	} catch {
		return null;
	}
}

export function repositoryProcessIsActive(pid: number, processIdentity: string): boolean {
	// Missing platform/process proof is conservative. Never infer inactivity from age.
	if (process.platform !== 'linux' || !processIdentity || !Number.isSafeInteger(pid) || pid <= 0) return true;
	const current = repositoryProcessIdentity(pid);
	if (current) return current === processIdentity;
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return (error as NodeJS.ErrnoException).code !== 'ESRCH';
	}
}

function active(owner: Owner): boolean {
	return owner.active && repositoryProcessIsActive(owner.pid, owner.processIdentity);
}
interface ProcessSnapshot {
	activeTargets: Set<string>;
	activeFixtures: Set<string>;
	uncertain: boolean;
}

const PROCESS_LIMIT = 32768;
const PROCESS_RECORD_BYTES = 64 * 1024;

/** Never read more than the bound, including procfs records reporting size zero. */
function boundedProcessRecord(path: string): Buffer {
	const descriptor = openSync(path, 'r');
	try {
		const bytes = Buffer.alloc(PROCESS_RECORD_BYTES + 1);
		let length = 0;
		while (length < bytes.length) {
			const count = readSync(descriptor, bytes, length, bytes.length - length, null);
			if (count === 0) break;
			length += count;
		}
		if (length > PROCESS_RECORD_BYTES) throw new Error('Process record exceeds inspection bound');
		return bytes.subarray(0, length);
	} finally {
		closeSync(descriptor);
	}
}

/** Retain only cache identities, never process environments or unrelated arguments. */
export function processSnapshot(root: string, includeFixtures = true, procRoot = '/proc'): ProcessSnapshot {
	const snapshot: ProcessSnapshot = { activeTargets: new Set(), activeFixtures: new Set(), uncertain: false };
	if (process.platform !== 'linux') {
		snapshot.uncertain = true;
		return snapshot;
	}
	const parent = cacheRoot(root, 'all-targets');
	const fixtureParent = cacheRoot(root, 'generated-test-tmp');
	const rememberTarget = (path: string) => {
		const normalized = resolve(path);
		if (!normalized.startsWith(`${parent}/`)) return;
		const key = normalized.slice(parent.length + 1).split('/')[0];
		if (key && keyValid('all-targets', key)) snapshot.activeTargets.add(join(parent, key));
	};
	const rememberFixture = (path: string) => {
		const normalized = resolve(path);
		if (!normalized.startsWith(`${fixtureParent}/`)) return;
		const key = normalized.slice(fixtureParent.length + 1).split('/')[0];
		if (key && keyValid('generated-test-tmp', key)) snapshot.activeFixtures.add(join(fixtureParent, key));
	};
	let processes: string[];
	try {
		processes = readdirSync(procRoot).filter(name => /^\d+$/.test(name));
	} catch {
		snapshot.uncertain = true;
		return snapshot;
	}
	if (processes.length > PROCESS_LIMIT) {
		snapshot.uncertain = true;
		return snapshot;
	}
	for (const pid of processes) {
		try {
			// Private owned entries cannot be shared with another unprivileged UID.
			// Never inspect or expose another user's environment.
			const processRoot = join(procRoot, pid);
			const status = boundedProcessRecord(join(processRoot, 'status')).toString();
			const userIds = /^Uid:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)/m.exec(status);
			if (!userIds) throw new Error('Cannot determine process ownership');
			if (/^State:\s+[ZX]\b/m.test(status)) continue;
			if (!userIds.slice(1).some(value => Number(value) === uid())) continue;
			const command = boundedProcessRecord(join(processRoot, 'cmdline'));
			const arguments_ = command.toString().split('\0');
			const resolveProcessTarget = (value: string) => {
				if (!value) throw new Error('Empty compiler target argument');
				return value.startsWith('/') ? value : resolve(readlinkSync(join(processRoot, 'cwd')), value);
			};
			for (let index = 0; index < arguments_.length; index++) {
				const argument = arguments_[index]!;
				if (argument.startsWith('/')) rememberTarget(argument);
				else if (argument === '--target-dir') {
					rememberTarget(resolveProcessTarget(arguments_[++index] ?? ''));
				} else if (argument.startsWith('--target-dir=')) {
					rememberTarget(resolveProcessTarget(argument.slice('--target-dir='.length)));
				}
				if (includeFixtures) {
					if (argument === '--user-data-dir') rememberFixture(resolveProcessTarget(arguments_[++index] ?? ''));
					else if (argument.startsWith('--user-data-dir=')) rememberFixture(resolveProcessTarget(argument.slice('--user-data-dir='.length)));
				}
			}
			let environment: Buffer;
			try {
				environment = boundedProcessRecord(join(processRoot, 'environ'));
			} catch (error) {
				const executable = basename(command.toString().split('\0')[0] ?? '');
				const compiler = /^(?:cargo(?:-[a-zA-Z0-9_-]+)?|rustc|rustdoc|clippy-driver|sccache)(?:\.exe)?$/.test(executable);
				// Nondumpable unrelated user services (for example sd-pam) do
				// not veto every cache. Unreadable compiler environments do.
				if ((error as NodeJS.ErrnoException).code === 'EACCES' && executable && !compiler) continue;
				throw error;
			}
			const key = Buffer.from('CARGO_TARGET_DIR=');
			let offset = 0;
			while (offset < environment.length) {
				const end = environment.indexOf(0, offset);
				const record = environment.subarray(offset, end === -1 ? environment.length : end);
				if (record.subarray(0, key.length).equals(key)) {
					const value = record.subarray(key.length).toString();
					if (value) {
						const target = value.startsWith('/') ? value : resolve(readlinkSync(join(processRoot, 'cwd')), value);
						rememberTarget(target);
					}
					break;
				}
				if (end === -1) break;
				offset = end + 1;
			}
		} catch (error) {
			// Processes may disappear during inspection. Permission failures and any
			// other unavailable proof are not evidence that a target is idle.
			const code = (error as NodeJS.ErrnoException).code;
			if (code !== 'ENOENT' && code !== 'ESRCH') snapshot.uncertain = true;
		}
	}
	return snapshot;
}

function targetProcessActive(path: string, snapshot: ProcessSnapshot): boolean {
	return snapshot.uncertain || snapshot.activeTargets.has(path);
}

function fixtureProcessActive(path: string, snapshot: ProcessSnapshot): boolean {
	return snapshot.uncertain || snapshot.activeFixtures.has(path);
}

function treeBytes(path: string): number {
	let count = 0;
	let bytes = 0;
	const walk = (path: string, depth: number) => {
		if (++count > CACHE_POLICY.maximumEntries || depth > 64) throw new Error('Cache tree exceeds inspection bound');
		const info = lstatSync(path);
		if (info.isSymbolicLink() || info.uid !== uid()) throw new Error('Unsafe or foreign cache member');
		if (info.isDirectory()) {
			for (const name of readdirSync(path).sort()) walk(join(path, name), depth + 1);
		} else if (info.isFile()) {
			bytes += info.size;
		} else {
			throw new Error('Special cache member');
		}
	};
	walk(path, 0);
	return bytes;
}

export function markRepositoryCache(root: string, kind: CacheKind, key: string, isActive: boolean, now = Date.now()): string {
	if (!keyValid(kind, key)) throw new Error('Invalid owned cache identity');
	const parent = cacheRoot(root, kind);
	ownedDirectory(parent, true);
	const path = join(parent, key);
	if (existsSync(path) && !marker(root, kind, key)) throw new Error('Refusing to adopt an unmarked or foreign cache');
	ownedDirectory(path, true);
	const owner: Owner = {
		schema: 1,
		owner: 'yampdf-repository-cache',
		root: realpathSync(root),
		kind,
		key,
		uid: uid(),
		lastUsedAt: now,
		pid: process.pid,
		processIdentity: repositoryProcessIdentity(process.pid),
		active: isActive,
	};
	writeFileSync(join(path, CACHE_OWNER_FILE), JSON.stringify(owner), { mode: 0o600 });
	return path;
}

export function isOwnedRepositoryCache(root: string, kind: CacheKind, key: string): boolean {
	return marker(root, kind, key) !== null;
}

/** The caller must hold the exact stable candidate lock before inspecting the tree. */
export function inactiveRegistryCandidate(root: string, key: string): boolean {
	if (!keyValid('registry-candidates', key)) return false;
	const owner = marker(root, 'registry-candidates', key);
	if (!owner || active(owner)) return false;
	try {
		treeBytes(join(cacheRoot(root, 'registry-candidates'), key));
		return true;
	} catch {
		return false;
	}
}

export function createRepositoryFixture(root: string, sharedRepository = true): string {
	if (sharedRepository) {
		const common = Bun.spawnSync(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root });
		if (common.exitCode === 0) root = dirname(common.stdout.toString().trim());
	}
	return markRepositoryCache(root, 'generated-test-tmp', `fixture-${randomUUID()}`, true);
}

/** Mark a fixture idle after its child processes have been stopped. */
export function releaseRepositoryFixture(path: string, now = Date.now()): void {
	const directory = resolve(path);
	const fixtureRoot = dirname(dirname(dirname(dirname(directory))));
	const key = basename(directory);
	const owner = keyValid('generated-test-tmp', key) && join(cacheRoot(fixtureRoot, 'generated-test-tmp'), key) === directory
		? marker(fixtureRoot, 'generated-test-tmp', key) : null;
	if (!owner || owner.pid !== process.pid || owner.processIdentity !== repositoryProcessIdentity(process.pid)) {
		throw new Error(`Refusing to release an unknown or foreign repository fixture ${path}`);
	}
	markRepositoryCache(fixtureRoot, 'generated-test-tmp', key, false, now);
}

export function inventoryRepositoryCaches(root: string, current?: string, now = Date.now()): CacheEntry[] {
	const entries: CacheEntry[] = [];
	let targetProcesses: ProcessSnapshot | undefined;
	let fixtureProcesses: ProcessSnapshot | undefined;
	for (const kind of ['all-targets', 'generated-test-tmp'] as const) {
		const parent = cacheRoot(root, kind);
		if (!existsSync(parent)) continue;
		ownedDirectory(parent);
		const names = readdirSync(parent).sort();
		if (names.length > 4096) throw new Error('Cache root exceeds inventory bound');
		for (const key of names) {
			const entry: CacheEntry = { kind, key, path: join(parent, key), state: 'unknown', bytes: null };
			entries.push(entry);
			if (!keyValid(kind, key)) continue;
			const owner = marker(root, kind, key);
			if (!owner) {
				try { entry.bytes = treeBytes(entry.path); } catch { /* Unknown or unsafe content is never removed. */ }
				continue;
			}
			entry.lastUsedAt = owner.lastUsedAt;
			if (kind === 'all-targets') targetProcesses ??= processSnapshot(root, false);
			if (kind === 'generated-test-tmp') fixtureProcesses ??= processSnapshot(root, true);
			if (active(owner) || (kind === 'all-targets' && targetProcessActive(entry.path, targetProcesses!))
				|| (kind === 'generated-test-tmp' && fixtureProcessActive(entry.path, fixtureProcesses!))) {
				entry.state = 'active';
				continue;
			}
			try {
				entry.bytes = treeBytes(entry.path);
			} catch {
				entry.state = 'unsafe';
				continue;
			}
			// Cargo fingerprints are content-addressed and are swept after every
			// owned run; only the current and most recent reusable target survive.
			// Generated fixtures retain their grace period because a crashed test
			// may still be finishing child-process teardown.
			entry.state = kind === 'all-targets' || now - owner.lastUsedAt >= CACHE_POLICY.graceMs ? 'eligible' : 'retained';
		}
	}
	const targets = entries.filter(entry => entry.kind === 'all-targets' && entry.lastUsedAt !== undefined && entry.state !== 'unsafe' && entry.state !== 'unknown')
		.sort((a, b) => Number(b.key === current) - Number(a.key === current) || b.lastUsedAt! - a.lastUsedAt! || a.key.localeCompare(b.key));
	for (const entry of targets.slice(0, CACHE_POLICY.keepTargets)) if (entry.state === 'eligible') entry.state = 'retained';
	return entries;
}

export function cacheLockPath(root: string, kind: CacheKind, key: string): string {
	if (!keyValid(kind, key)) throw new Error('Invalid lock identity');
	const locks = join(resolve(root), '.cache/yampdf/repository-cache-locks');
	ownedDirectory(locks, true);
	const path = join(locks, `${kind}-${key}.lock`);
	if (existsSync(path)) {
		const info = lstatSync(path);
		if (!info.isFile() || info.isSymbolicLink() || info.uid !== uid() || (info.mode & 0o022)) throw new Error('Unsafe cache lock');
	} else {
		try { writeFileSync(path, '', { flag: 'wx', mode: 0o600 }); }
		catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
			return cacheLockPath(root, kind, key);
		}
	}
	return path;
}
/** Caller must hold the stable external kernel lock for this exact key. */
export function pruneLockedRepositoryEntry(root: string, kind: CacheKind, key: string, current?: string, now = Date.now()): boolean {
	const entry = inventoryRepositoryCaches(root, current, now).find(entry => entry.kind === kind && entry.key === key);
	if (entry?.state !== 'eligible') return false;
	// Recheck the marker and complete bounded tree immediately before removing.
	const owner = marker(root, kind, key);
	if (!owner || active(owner)) return false;
	treeBytes(entry.path);
	// Tree preflight can take time. Recheck process use immediately before
	// deletion while the stable entry lock is still held by the caller.
	if (kind === 'all-targets' && targetProcessActive(entry.path, processSnapshot(root, false))) return false;
	if (kind === 'generated-test-tmp' && fixtureProcessActive(entry.path, processSnapshot(root, true))) return false;
	rmSync(entry.path, { recursive: true });
	return true;
}

export function pruneRepositoryCaches(root: string, script: string, current?: string, now = Date.now()): Array<CacheEntry & { removed: boolean }> {
	return inventoryRepositoryCaches(root, current, now).map(entry => {
		if (entry.state !== 'eligible' || process.platform !== 'linux') return { ...entry, removed: false };
		const lock = cacheLockPath(root, entry.kind, entry.key);
		const result = Bun.spawnSync(['flock', '--nonblock', '--exclusive', '--conflict-exit-code', '75', lock,
			process.execPath, script, '--locked-prune', root, entry.kind, entry.key, current ?? '', String(now)], { stdout: 'pipe', stderr: 'pipe' });
		if (result.exitCode !== 0 && result.exitCode !== 75) throw new Error(result.stderr.toString() || 'Cache lock/prune failed');
		return { ...entry, removed: result.exitCode === 0 && result.stdout.toString().trim() === 'removed' };
	});
}
