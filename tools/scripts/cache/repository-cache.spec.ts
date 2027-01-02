import { expect, test } from 'bun:test';
import { createProcessInspector } from '../../../libs/repository-cache/process-inspection.helper.ts';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { CACHE_OWNER_FILE, CACHE_POLICY, cacheLockPath, cacheRoot, createRepositoryFixture, inventoryRepositoryCaches, markRepositoryCache, openRepositoryFixture, pruneRepositoryCaches } from './repository-cache.service.ts';
const script = join(import.meta.dir, 'repository-cache.script.ts');
const linuxTest = test.skipIf(process.platform !== 'linux');
const key = (n: number) => n.toString(16).padStart(64, '0');
function fixture(run: (root: string) => void): void {
 const root = mkdtempSync(join(tmpdir(), 'yampdf-cache-policy-'));
 try { run(root); } finally { rmSync(root, { recursive: true, force: true }); }
}

test('owned test workspaces are removed only by their handles after teardown', () => fixture(root => {
 const workspace = openRepositoryFixture(root);
 const sibling = openRepositoryFixture(root);
 const key = basename(workspace.path);
 markRepositoryCache(root, 'generated-test-tmp', key, false, 1);
 writeFileSync(join(workspace.path, 'input'), 'test');
 writeFileSync(join(sibling.path, 'evidence'), 'retain');
 expect(inventoryRepositoryCaches(root).find(entry => entry.path === workspace.path)?.state).toBe('retained');
 workspace.dispose();
 workspace.dispose();
 expect(existsSync(workspace.path)).toBe(false);
 expect(readFileSync(join(sibling.path, 'evidence'), 'utf8')).toBe('retain');
 sibling.dispose();
}));

test('owned workspaces refuse to remove a replacement with a copied ownership marker', () => fixture(root => {
 const workspace = openRepositoryFixture(root);
 const replacement = `${workspace.path}.replacement`;
 mkdirSync(replacement);
 writeFileSync(join(replacement, CACHE_OWNER_FILE), readFileSync(join(workspace.path, CACHE_OWNER_FILE)));
 writeFileSync(join(replacement, 'unrelated'), 'retain');
 renameSync(workspace.path, `${workspace.path}.previous`);
 renameSync(replacement, workspace.path);
 expect(() => workspace.dispose()).toThrow('replaced or unowned test workspace');
 expect(readFileSync(join(workspace.path, 'unrelated'), 'utf8')).toBe('retain');
}));

linuxTest('owned cache creation rejects replaceable ancestors while trusted sticky parent works', () => fixture(root => {
 chmodSync(root, 0o777);
 expect(() => markRepositoryCache(root, 'all-targets', key(1), false)).toThrow('replaceable cache ancestor');
 expect(existsSync(join(root, '.cache'))).toBe(false);
 chmodSync(root, 0o1777);
 expect(existsSync(markRepositoryCache(root, 'all-targets', key(1), false))).toBe(true);
}));

linuxTest('concurrent fixture creators safely adopt only the existing trusted parent', async () => {
 const root = mkdtempSync(join(tmpdir(), 'yampdf-concurrent-fixture-parent-'));
 const module = join(import.meta.dir, 'repository-cache.service.ts');
 try {
  const processes = Array.from({ length: 4 }, () => Bun.spawn([process.execPath, '-e', `
   import { createRepositoryFixture } from ${JSON.stringify(module)};
   createRepositoryFixture(${JSON.stringify(root)});
  `], { stdout: 'pipe', stderr: 'pipe' }));
  expect(await Promise.all(processes.map(child => child.exited))).toEqual([0, 0, 0, 0]);
  expect(inventoryRepositoryCaches(root).filter(entry => entry.kind === 'generated-test-tmp')).toHaveLength(4);
 } finally { rmSync(root, { recursive: true, force: true }); }
});

linuxTest('deterministic retention protects current, recent and active while pruning owned old caches only', () => fixture(root => {
 const now = Date.now();
 for (const n of [1, 2, 3, 4]) {
  const path = markRepositoryCache(root, 'all-targets', key(n), false, now - (10 - n) * CACHE_POLICY.graceMs);
  writeFileSync(join(path, 'build-output'), 'data');
 }
 markRepositoryCache(root, 'all-targets', key(5), true, now - 20 * CACHE_POLICY.graceMs);
 const fixturePath = createRepositoryFixture(root);
 const runtime = join(root, '.cache/yampdf/engine'); mkdirSync(runtime); writeFileSync(join(runtime, 'keep'), 'runtime');
 const evidence = join(root, '.cache/tmp'); mkdirSync(evidence); writeFileSync(join(evidence, 'receipt.json'), 'evidence');
 const unknown = join(cacheRoot(root, 'all-targets'), 'unknown'); mkdirSync(unknown);
 const foreign = markRepositoryCache(root, 'all-targets', key(6), false, 1);
 const ownerPath = join(foreign, CACHE_OWNER_FILE); const owner = JSON.parse(readFileSync(ownerPath, 'utf8')); owner.root = '/foreign/repository'; writeFileSync(ownerPath, JSON.stringify(owner));
 const unsafe = markRepositoryCache(root, 'all-targets', key(7), false, 1); symlinkSync(runtime, join(unsafe, 'outside'));
 const inventory = inventoryRepositoryCaches(root, key(1), now);
 expect(inventory).toEqual(inventoryRepositoryCaches(root, key(1), now));
 expect(inventory.find(entry => entry.key === key(5))?.state).toBe('active');
 const result = pruneRepositoryCaches(root, script, key(1), now);
 expect(result.filter(entry => entry.removed).map(entry => entry.key)).toEqual([key(2), key(3)]);
 for (const preserved of [key(1), key(4), key(5), key(6), key(7), 'unknown']) expect(existsSync(join(cacheRoot(root, 'all-targets'), preserved))).toBe(true);
 expect(existsSync(fixturePath)).toBe(true);
 expect(readFileSync(join(runtime, 'keep'), 'utf8')).toBe('runtime');
 expect(readFileSync(join(evidence, 'receipt.json'), 'utf8')).toBe('evidence');
}));

linuxTest('grace protects new entries and stale inactive generated fixtures are reclaimed', () => fixture(root => {
 const now = Date.now();
 markRepositoryCache(root, 'all-targets', key(1), false, now);
 markRepositoryCache(root, 'all-targets', key(2), false, now);
 markRepositoryCache(root, 'all-targets', key(3), false, now);
 const keyValue = 'fixture-00000000-0000-0000-0000-000000000001';
 const path = markRepositoryCache(root, 'generated-test-tmp', keyValue, false, now - 2 * CACHE_POLICY.graceMs);
 const result = pruneRepositoryCaches(root, script, undefined, now);
 expect(result.filter(entry => entry.removed).map(entry => entry.key)).toEqual([key(3), keyValue]);
 expect(existsSync(path)).toBe(false);
}));

linuxTest('same-day inactive Cargo fingerprints are swept while current and newest remain', () => fixture(root => {
 const now = Date.now();
 for (const n of [1, 2, 3, 4, 5]) {
  const path = markRepositoryCache(root, 'all-targets', key(n), false, now - n);
  writeFileSync(join(path, 'build-output'), 'same-day target');
 }
 const result = pruneRepositoryCaches(root, script, key(1), now);
 expect(result.filter(entry => entry.removed).map(entry => entry.key)).toEqual([key(3), key(4), key(5)]);
 expect(existsSync(join(cacheRoot(root, 'all-targets'), key(1)))).toBe(true);
 expect(existsSync(join(cacheRoot(root, 'all-targets'), key(2)))).toBe(true);
}));

linuxTest('current-only retention needs an owned current fingerprint and preserves active targets', () => fixture(root => {
 const now = Date.now();
 const previous = markRepositoryCache(root, 'all-targets', key(1), false, now);
 const current = markRepositoryCache(root, 'all-targets', key(2), false, now - 1);
 const active = markRepositoryCache(root, 'all-targets', key(3), true, now);
 const unmarked = join(cacheRoot(root, 'all-targets'), key(4));
 mkdirSync(unmarked);

 expect(pruneRepositoryCaches(root, script, key(4), now, 'current-only').some(entry => entry.removed)).toBe(false);
 expect(pruneRepositoryCaches(root, script, key(2), now, 'current-only').filter(entry => entry.removed).map(entry => entry.path)).toEqual([previous]);
 expect(existsSync(current)).toBe(true);
 expect(existsSync(active)).toBe(true);
 expect(existsSync(unmarked)).toBe(true);
}));

linuxTest('a held kernel lock protects an old Cargo target even with a dead owner record', async () => {
 const root = mkdtempSync(join(tmpdir(), 'yampdf-cache-lock-'));
 let child: ReturnType<typeof Bun.spawn> | undefined;
 try {
  for (const n of [1, 2, 3]) markRepositoryCache(root, 'all-targets', key(n), false, n);
  const lock = cacheLockPath(root, 'all-targets', key(1));
  child = Bun.spawn(['flock', '--exclusive', lock, process.execPath, '-e', "console.log('locked'); await Bun.sleep(30000)"], { stdout: 'pipe', detached: true });
  if (!child.stdout || typeof child.stdout === 'number') throw new Error('Expected piped lock witness');
  const reader = child.stdout.getReader();
  const first = await reader.read(); expect(new TextDecoder().decode(first.value)).toContain('locked');
  const result = pruneRepositoryCaches(root, script, undefined, Date.now());
  expect(result.find(entry => entry.key === key(1))?.removed).toBe(false);
  expect(existsSync(join(cacheRoot(root, 'all-targets'), key(1)))).toBe(true);
  reader.releaseLock();
 } finally { if (child) { try { process.kill(-child.pid, 'SIGKILL'); } catch {} await child.exited; } rmSync(root, { recursive: true, force: true }); }
});

linuxTest('refuses symlink roots, lock symlinks, unknown adoption and moved foreign markers', () => fixture(root => {
 const outside = join(root, 'outside'); mkdirSync(outside);
 const base = join(root, '.cache/yampdf'); mkdirSync(base, { recursive: true });
 symlinkSync(outside, join(base, 'all-targets'));
 expect(() => inventoryRepositoryCaches(root)).toThrow('Unsafe');
 rmSync(join(base, 'all-targets'));
 mkdirSync(join(base, 'all-targets'));
 mkdirSync(join(base, 'all-targets', key(1)));
 expect(() => markRepositoryCache(root, 'all-targets', key(1), false)).toThrow('unmarked');
 const lock = cacheLockPath(root, 'all-targets', key(2)); rmSync(lock); symlinkSync(join(root, 'outside'), lock);
 expect(() => cacheLockPath(root, 'all-targets', key(2))).toThrow('Unsafe');
}));


linuxTest('locked target wrapper preserves compiler exit code and records completed ownership', () => fixture(root => {
 const path = join(cacheRoot(root, 'all-targets'), key(1));
 const result = Bun.spawnSync([process.execPath, script, '--run-target', root, key(1), '--', process.execPath, '-e',
  `const owner = JSON.parse(await Bun.file(${JSON.stringify(join(path, CACHE_OWNER_FILE))}).text()); if (!owner.active) process.exit(99); process.exit(7);`]);
 expect(result.exitCode).toBe(7);
 expect(JSON.parse(readFileSync(join(path, CACHE_OWNER_FILE), 'utf8')).active).toBe(false);
 expect(inventoryRepositoryCaches(root)[0]?.state).toBe('retained');
}));


linuxTest('orphaned compiler-like process arguments protect a target independently of owner liveness', async () => {
 const root = mkdtempSync(join(tmpdir(), 'yampdf-cache-orphan-'));
 let child: ReturnType<typeof Bun.spawn> | undefined;
 try {
  for (const n of [1, 2, 3]) markRepositoryCache(root, 'all-targets', key(n), false, n);
  const target = join(cacheRoot(root, 'all-targets'), key(1));
  child = Bun.spawn([process.execPath, '-e', "console.log('ready'); await Bun.sleep(30000)", target], { stdout: 'pipe', detached: true });
  if (!child.stdout || typeof child.stdout === 'number') throw new Error('Expected process witness');
  const reader = child.stdout.getReader(); await reader.read(); reader.releaseLock();
  expect(inventoryRepositoryCaches(root).find(entry => entry.key === key(1))?.state).toBe('active');
  expect(pruneRepositoryCaches(root, script).find(entry => entry.key === key(1))?.removed).toBe(false);
 } finally { if (child) { try { process.kill(-child.pid, 'SIGKILL'); } catch {} await child.exited; } rmSync(root, { recursive: true, force: true }); }
});


linuxTest('env-only Cargo target protects an orphan without exposing its environment', async () => {
 const root = mkdtempSync(join(tmpdir(), 'yampdf-cache-env-orphan-'));
 let child: ReturnType<typeof Bun.spawn> | undefined;
 try {
  for (const n of [1, 2, 3]) markRepositoryCache(root, 'all-targets', key(n), false, n);
  const target = join(cacheRoot(root, 'all-targets'), key(1));
  const cargo = join(root, 'cargo');
  symlinkSync(process.execPath, cargo);
  for (const cargoTarget of [target, `.cache/yampdf/all-targets/${key(1)}`]) {
   child = Bun.spawn([cargo, '-e', "console.log('ready'); await Bun.sleep(30000)"], {
    cwd: root,
    env: { ...process.env, CARGO_TARGET_DIR: cargoTarget, YAMPDF_SYNTHETIC_SECRET: 'never-record-this-fixture-value' },
    stdout: 'pipe', detached: true,
   });
   if (!child.stdout || typeof child.stdout === 'number') throw new Error('Expected process witness');
   const reader = child.stdout.getReader(); await reader.read(); reader.releaseLock();
   const inventory = inventoryRepositoryCaches(root);
   expect(inventory.find(entry => entry.key === key(1))?.state).toBe('active');
   expect(pruneRepositoryCaches(root, script).find(entry => entry.key === key(1))?.removed).toBe(false);
   expect(JSON.stringify(inventory)).not.toContain('never-record-this-fixture-value');
   expect(JSON.stringify(inventory)).not.toContain('YAMPDF_SYNTHETIC_SECRET');
   process.kill(-child.pid, 'SIGKILL'); await child.exited; child = undefined;
   expect(inventoryRepositoryCaches(root).find(entry => entry.key === key(1))?.state).toBe('eligible');
  }
 } finally {
  if (child) { try { process.kill(-child.pid, 'SIGKILL'); } catch {} await child.exited; }
  rmSync(root, { recursive: true, force: true });
 }
});

linuxTest('a marked target made accessible to other users becomes unknown and is preserved', () => fixture(root => {
 const target = markRepositoryCache(root, 'all-targets', key(1), false, 1);
 chmodSync(target, 0o755);
 const entry = inventoryRepositoryCaches(root).find(entry => entry.key === key(1));
 expect(entry?.state).toBe('unknown');
 expect(pruneRepositoryCaches(root, script).find(entry => entry.key === key(1))?.removed).toBe(false);
}));


linuxTest('split and joined target-dir arguments resolve relative to the compiler cwd', async () => {
 const root = mkdtempSync(join(tmpdir(), 'yampdf-cache-relative-argument-'));
 let child: ReturnType<typeof Bun.spawn> | undefined;
 try {
  for (const n of [1, 2, 3]) markRepositoryCache(root, 'all-targets', key(n), false, n);
  const target = join(cacheRoot(root, 'all-targets'), key(1));
  const relative = `.cache/yampdf/all-targets/${key(1)}`;
  for (const args of [['--target-dir', relative], ['--target-dir', target], [`--target-dir=${relative}`]]) {
   child = Bun.spawn([process.execPath, '-e', "console.log('ready'); await Bun.sleep(30000)", '--', ...args], {
    cwd: root, stdout: 'pipe', detached: true,
   });
   if (!child.stdout || typeof child.stdout === 'number') throw new Error('Expected process witness');
   const reader = child.stdout.getReader(); await reader.read(); reader.releaseLock();
   expect(inventoryRepositoryCaches(root).find(entry => entry.key === key(1))?.state).toBe('active');
   expect(pruneRepositoryCaches(root, script).find(entry => entry.key === key(1))?.removed).toBe(false);
   process.kill(-child.pid, 'SIGKILL'); await child.exited; child = undefined;
   expect(inventoryRepositoryCaches(root).find(entry => entry.key === key(1))?.state).toBe('eligible');
  }
 } finally {
  if (child) { try { process.kill(-child.pid, 'SIGKILL'); } catch {} await child.exited; }
  rmSync(root, { recursive: true, force: true });
 }
});

linuxTest('registry candidate ownership is commit-scoped and does not adopt existing generated files', () => fixture(root => {
 const commit = 'a'.repeat(40);
 const candidate = markRepositoryCache(root, 'registry-candidates', commit, true);
 expect(candidate).toBe(join(cacheRoot(root, 'registry-candidates'), commit));
 expect(cacheLockPath(root, 'registry-candidates', commit)).toContain(`registry-candidates-${commit}.lock`);
 markRepositoryCache(root, 'registry-candidates', commit, false);
 expect(JSON.parse(readFileSync(join(candidate, CACHE_OWNER_FILE), 'utf8')).active).toBe(false);
 expect(() => markRepositoryCache(root, 'registry-candidates', '../outside', false)).toThrow('Invalid owned cache identity');
 const unknown = 'b'.repeat(40);
 mkdirSync(join(cacheRoot(root, 'registry-candidates'), unknown));
 expect(() => markRepositoryCache(root, 'registry-candidates', unknown, false)).toThrow('unmarked');
}));

linuxTest('long command lines protect late targets and preserve all caches on overflow', async () => {
 const root = mkdtempSync(join(tmpdir(), 'yampdf-cache-long-command-'));
 try {
  for (const n of [1, 2, 3, 4]) markRepositoryCache(root, 'all-targets', key(n), false, n);
  const target = join(cacheRoot(root, 'all-targets'), key(1));
  const padding = 'private-argument-' + 'x'.repeat(96 * 1024);
  for (const count of [1, 3]) {
   const child = Bun.spawn([process.execPath, '-e', "console.log('ready'); await Bun.sleep(30000)", '--',
    ...Array<string>(count).fill(padding), '--target-dir', target], { stdout: 'pipe' });
   try {
    const reader = child.stdout.getReader();
    const ready = await reader.read();
    reader.releaseLock();
    expect(ready.done).toBe(false);
    const entries = inventoryRepositoryCaches(root);
    expect(entries.find(entry => entry.key === key(1))?.state).toBe('active');
    expect(entries.map(entry => entry.state)).toEqual(count === 1
     ? ['active', 'eligible', 'retained', 'retained']
     : ['active', 'active', 'active', 'active']);
    expect(JSON.stringify(entries)).not.toContain('private-argument-');
   } finally {
    child.kill();
    await child.exited;
   }
   expect(inventoryRepositoryCaches(root).find(entry => entry.key === key(1))?.state).toBe('eligible');
  }
  expect(pruneRepositoryCaches(root, script).filter(entry => entry.removed).map(entry => entry.key)).toEqual([key(1), key(2)]);
 } finally {
  rmSync(root, { recursive: true, force: true });
 }
});

test('process inspection retries only denied reads and shares one bounded delay per round', () => {
 const visits: string[] = [];
 const waits: number[] = [];
 const targets = new Set<string>();
 const complete = createProcessInspector(ms => { waits.push(ms); })(['1', '2', '3', '4'], pid => {
  visits.push(pid);
  if (pid === '1') return;
  if (pid === '4') throw Object.assign(new Error(), { code: 'ESRCH' });
  targets.add(pid + '-' + waits.length);
  if (waits.length < Number(pid) - 1) throw Object.assign(new Error(), { code: 'EACCES' });
 });
 expect(complete).toBe(true);
 expect(visits).toEqual(['1', '2', '3', '4', '2', '3', '3']);
 expect(waits).toHaveLength(2);
 expect([...targets]).toEqual(['2-0', '3-0', '2-1', '3-1', '3-2']);
});

test('process inspection fails closed on persistent denial, invalid input and exhausted inspection bounds', () => {
 for (const code of ['EACCES', 'EIO', undefined]) {
  const waits: number[] = [];
  let calls = 0;
  const complete = createProcessInspector(ms => { waits.push(ms); })(['1', '2'], () => {
   calls++;
   throw Object.assign(new Error(), { code });
  });
  expect(complete).toBe(false);
  expect(waits.length).toBe(code === 'EACCES' ? 4 : 0);
  expect(waits.reduce((sum, ms) => sum + ms, 0)).toBeLessThanOrEqual(100);
  expect(calls).toBe(2 * (1 + waits.length));
 }
});

test('a process that exits during the bounded retry no longer blocks inspection', () => {
 let calls = 0;
 expect(createProcessInspector(() => {})(['9'], () => {
  throw Object.assign(new Error(), { code: ++calls === 1 ? 'EACCES' : 'ENOENT' });
 })).toBe(true);
 expect(calls).toBe(2);
});

test('the fallback snapshot shares the first scan retry budget', () => {
 const delays: number[] = [];
 const inspect = createProcessInspector(ms => { delays.push(ms); });
 const denied = () => { throw Object.assign(new Error(), { code: 'EACCES' }); };
 expect(inspect(['1'], denied)).toBe(false);
 expect(inspect(['1', '2'], denied)).toBe(false);
 expect(delays).toEqual([2, 8, 24, 64]);
 expect(inspect(['2'], () => {})).toBe(true);
});
