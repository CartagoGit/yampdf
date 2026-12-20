import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export const CACHE_OWNER_FILE = '.yampdf-cache-owner.json';
export const CACHE_POLICY = { keepTargets: 2, graceMs: 24 * 60 * 60 * 1000, maximumEntries: 100_000 } as const;
export type CacheKind = 'all-targets' | 'generated-test-tmp';
interface Owner { schema: 1; owner: 'yampdf-repository-cache'; root: string; kind: CacheKind; key: string; uid: number; lastUsedAt: number; pid: number; processIdentity: string; active: boolean }
export interface CacheEntry { kind: CacheKind; key: string; path: string; state: 'unknown' | 'unsafe' | 'active' | 'retained' | 'eligible'; bytes: number | null; lastUsedAt?: number }
const uid = () => process.getuid?.() ?? -1;
const keyValid = (kind: CacheKind, key: string) => kind === 'all-targets' ? /^[a-f0-9]{64}$/.test(key) : /^fixture-[a-f0-9-]{36}$/.test(key);
export function cacheRoot(root: string, kind: CacheKind): string { return join(resolve(root), '.cache/yampdf', kind); }
function identity(pid: number): string {
 try { const stat = readFileSync(`/proc/${pid}/stat`, 'utf8'); return stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19] ?? ''; } catch { return ''; }
}
function directory(path: string, create = false): void {
 if (!existsSync(path)) {
  if (!create) throw new Error(`Missing directory ${path}`);
  directory(dirname(path), true); mkdirSync(path, { mode: 0o700 });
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
  const file = join(path, CACHE_OWNER_FILE);
  const info = lstatSync(file);
  if (!info.isFile() || info.isSymbolicLink() || info.uid !== uid() || info.size > 4096) return null;
  const value = JSON.parse(readFileSync(file, 'utf8')) as Owner;
  return value.schema === 1 && value.owner === 'yampdf-repository-cache' && value.root === realpathSync(root)
   && value.kind === kind && value.key === key && value.uid === uid() && Number.isSafeInteger(value.lastUsedAt)
   && value.lastUsedAt >= 0 && Number.isSafeInteger(value.pid) && value.pid > 0 && typeof value.processIdentity === 'string'
   && typeof value.active === 'boolean' ? value : null;
 } catch { return null; }
}
function active(owner: Owner): boolean {
 if (!owner.active) return false;
 // Missing platform/process proof is conservative. Never infer inactivity from age.
 if (process.platform !== 'linux' || !owner.processIdentity) return true;
 const current = identity(owner.pid);
 if (current) return current === owner.processIdentity;
 try { process.kill(owner.pid, 0); return true; } catch (error) { return (error as NodeJS.ErrnoException).code !== 'ESRCH'; }
}
function targetProcessActive(path: string): boolean {
 if (process.platform !== 'linux') return true;
 const processes = readdirSync('/proc').filter(name => /^\d+$/.test(name));
 if (processes.length > 32768) return true;
 for (const pid of processes) {
  try {
   if (lstatSync(`/proc/${pid}`).uid !== uid()) continue;
   const command = readFileSync(`/proc/${pid}/cmdline`);
   if (command.length > 65536) return true;
   if (command.toString().split('\0').some(argument => argument === path || argument.startsWith(`${path}/`))) return true;
  } catch (error) {
   if (!['ENOENT', 'ESRCH'].includes((error as NodeJS.ErrnoException).code ?? '')) return true;
  }
 }
 return false;
}
function treeBytes(path: string): number {
 let count = 0, bytes = 0;
 const walk = (path: string, depth: number) => {
  if (++count > CACHE_POLICY.maximumEntries || depth > 64) throw new Error('Cache tree exceeds inspection bound');
  const info = lstatSync(path);
  if (info.isSymbolicLink() || info.uid !== uid()) throw new Error('Unsafe or foreign cache member');
  if (info.isDirectory()) for (const name of readdirSync(path).sort()) walk(join(path, name), depth + 1);
  else if (info.isFile()) bytes += info.size;
  else throw new Error('Special cache member');
 };
 walk(path, 0); return bytes;
}
export function markRepositoryCache(root: string, kind: CacheKind, key: string, isActive: boolean, now = Date.now()): string {
 if (!keyValid(kind, key)) throw new Error('Invalid owned cache identity');
 const parent = cacheRoot(root, kind);
 ownedDirectory(parent, true);
 const path = join(parent, key);
 if (existsSync(path) && !marker(root, kind, key)) throw new Error('Refusing to adopt an unmarked or foreign cache');
 ownedDirectory(path, true);
 const owner: Owner = { schema: 1, owner: 'yampdf-repository-cache', root: realpathSync(root), kind, key, uid: uid(), lastUsedAt: now, pid: process.pid, processIdentity: identity(process.pid), active: isActive };
 writeFileSync(join(path, CACHE_OWNER_FILE), JSON.stringify(owner), { mode: 0o600 });
 return path;
}
export function isOwnedRepositoryCache(root: string, kind: CacheKind, key: string): boolean { return marker(root, kind, key) !== null; }
export function createRepositoryFixture(root: string): string {
 const common = Bun.spawnSync(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root });
 if (common.exitCode === 0) root = dirname(common.stdout.toString().trim());
 return markRepositoryCache(root, 'generated-test-tmp', `fixture-${randomUUID()}`, true);
}
export function inventoryRepositoryCaches(root: string, current?: string, now = Date.now()): CacheEntry[] {
 const entries: CacheEntry[] = [];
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
   if (active(owner) || (kind === 'all-targets' && targetProcessActive(entry.path))) { entry.state = 'active'; continue; }
   try { entry.bytes = treeBytes(entry.path); } catch { entry.state = 'unsafe'; continue; }
   entry.state = now - owner.lastUsedAt < CACHE_POLICY.graceMs ? 'retained' : 'eligible';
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
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; return cacheLockPath(root, kind, key); }
 }
 return path;
}
/** Caller must hold the stable external kernel lock for this exact key. */
export function pruneLockedRepositoryEntry(root: string, kind: CacheKind, key: string, current?: string, now = Date.now()): boolean {
 const entry = inventoryRepositoryCaches(root, current, now).find(entry => entry.kind === kind && entry.key === key);
 if (entry?.state !== 'eligible') return false;
 // Recheck the marker and complete bounded tree immediately before removing.
 const owner = marker(root, kind, key);
 if (!owner || active(owner) || (kind === 'all-targets' && targetProcessActive(entry.path))) return false;
 treeBytes(entry.path);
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
