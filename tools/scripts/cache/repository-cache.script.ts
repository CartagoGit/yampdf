#!/usr/bin/env bun
import { dirname, join, resolve } from 'node:path';
import { cacheLockPath, inventoryRepositoryCaches, markRepositoryCache, pruneLockedRepositoryEntry, pruneRepositoryCaches, type CacheKind } from './repository-cache.service.ts';
import { rustTargetIdentity } from '../ci/rust-all-targets.script.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
const script = import.meta.path;
const [action, ...args] = process.argv.slice(2);
try {
 if (action === '--locked-prune') {
  const [root, kind, key, current, now] = args;
  if (!root || !['all-targets', 'generated-test-tmp'].includes(kind ?? '') || !key || !Number.isSafeInteger(Number(now))) throw new Error('Invalid internal prune invocation');
  console.log(pruneLockedRepositoryEntry(root, kind as CacheKind, key, current || undefined, Number(now)) ? 'removed' : 'preserved');
 } else if (action === '--run-target' || action === '--locked-run-target') {
  const [root, key, separator, ...command] = args;
  if (!root || !key || separator !== '--' || !command.length) throw new Error('Invalid target invocation');
  if (action === '--run-target') {
   const lock = cacheLockPath(root, 'all-targets', key);
   process.exitCode = Bun.spawnSync(['flock', '--exclusive', lock, process.execPath, script, '--locked-run-target', root, key, '--', ...command], { stdout: 'inherit', stderr: 'inherit' }).exitCode;
  } else {
   markRepositoryCache(root, 'all-targets', key, true);
   try { process.exitCode = Bun.spawnSync(command, { stdout: 'inherit', stderr: 'inherit' }).exitCode; }
   finally { markRepositoryCache(root, 'all-targets', key, false); }
  }
 } else {
  if (action && action !== '--prune') throw new Error('usage: repository-cache.script.ts [--prune]');
  const checkout = resolve(import.meta.dir, '../../..');
  const git = Bun.spawnSync(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: checkout });
  if (git.exitCode !== 0) throw new Error('Cannot identify the shared repository');
  const root = dirname(git.stdout.toString().trim());
  const current = rustTargetIdentity(root, productPaths(root).core) ?? undefined;
  console.log(JSON.stringify({ root, current, policy: { targets: 'current and one most recent owned target; other inactive targets are eligible immediately', fixtures: 'owned inactive fixtures after 24h' }, entries: action === '--prune' ? pruneRepositoryCaches(root, script, current) : inventoryRepositoryCaches(root, current) }, null, 2));
 }
} catch (error) { console.error(String(error)); process.exitCode = 1; }
