import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'bun:test';
import { cacheRoot, markRepositoryCache } from './repository-cache.service.ts';
import { compactLockedReleaseCandidate, compactReleaseCandidates } from './release-candidate-cache.service.ts';

const linuxTest = test.skipIf(process.platform !== 'linux');
const old = 'a'.repeat(40);
const current = 'b'.repeat(40);
const digest = (data: string) => createHash('sha256').update(data).digest('hex');
const evidence = { registry: 'packagist', kind: 'verified-composer-p2-publication', version: '0.1.0', commit: old, bodySha256: 'c'.repeat(64), publicDefaultConsumer: { sha256: 'd'.repeat(64) } };
async function fixture(run: (root: string, ledger: string, component: string) => Promise<void>): Promise<void> {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-release-cache-'));
	try {
		const base = markRepositoryCache(root, 'registry-candidates', old, false);
		const component = join(base, 'php');
		mkdirSync(component);
		const archive = 'verified archive bytes';
		writeFileSync(join(component, 'package.zip'), archive);
		writeFileSync(join(component, 'receipt.json'), JSON.stringify({ schemaVersion: 1, component: 'php', version: '0.1.0', commit: old, artifacts: [{ file: 'package.zip', bytes: archive.length, sha256: digest(archive) }], consumers: [{ platform: 'linux', archives: [digest(archive)] }] }));
		const ledger = join(root, 'state.json');
		writeFileSync(ledger, JSON.stringify({ lastRelease: { revision: current }, components: { php: { releasedCommit: current } }, publicationHistory: { php: { '0.1.0': evidence } } }));
		await run(root, ledger, component);
	} finally { rmSync(root, { recursive: true, force: true }); }
}

linuxTest('compacts only verified historical owned archives and retains the exact receipt for retry', async () => fixture(async (root, ledger, component) => {
	const original = readFileSync(join(component, 'receipt.json'), 'utf8');
	expect(await compactLockedReleaseCandidate(root, old, ledger, current)).toBe('verified archive bytes'.length);
	expect(existsSync(join(component, 'package.zip'))).toBe(false);
	expect(readFileSync(join(component, 'receipt.json'), 'utf8')).toBe(original);
	const compact = JSON.parse(readFileSync(join(component, 'compacted-receipt.json'), 'utf8'));
	expect(compact.receiptSha256).toBe(digest(original));
	expect(compact.publication).toEqual(evidence);
	expect(await compactLockedReleaseCandidate(root, old, ledger, current)).toBe(0);
	// The receipt was committed before deletion; a retried partially compacted archive is safe.
	writeFileSync(join(component, 'package.zip'), 'verified archive bytes');
	expect(await compactLockedReleaseCandidate(root, old, ledger, current)).toBe('verified archive bytes'.length);
}));

linuxTest('protects current, pending, active, unknown, and unsafe candidates', async () => fixture(async (root, ledger, component) => {
	expect(await compactLockedReleaseCandidate(root, old, ledger, old)).toBe(0);
	markRepositoryCache(root, 'registry-candidates', old, true);
	expect(await compactLockedReleaseCandidate(root, old, ledger, current)).toBe(0);
	markRepositoryCache(root, 'registry-candidates', old, false);
	const recorded = readFileSync(ledger, 'utf8');
	writeFileSync(ledger, JSON.stringify({ lastRelease: { revision: current }, components: { php: { releasedCommit: old } } }));
	expect(await compactLockedReleaseCandidate(root, old, ledger, current)).toBe(0);
	writeFileSync(ledger, JSON.stringify({ lastRelease: { revision: current } }));
	expect(await compactLockedReleaseCandidate(root, old, ledger, current)).toBe(0);
	writeFileSync(ledger, recorded);
	const unmarked = 'e'.repeat(40);
	mkdirSync(join(cacheRoot(root, 'registry-candidates'), unmarked));
	expect(await compactLockedReleaseCandidate(root, unmarked, ledger, current)).toBe(0);
	symlinkSync(join(root, 'state.json'), join(component, 'unsafe'));
	expect(await compactLockedReleaseCandidate(root, old, ledger, current)).toBe(0);
	expect(existsSync(join(component, 'package.zip'))).toBe(true);
}));

linuxTest('does not compact corrupted receipt or modified archive', async () => fixture(async (root, ledger, component) => {
	writeFileSync(join(component, 'package.zip'), 'tampered');
	expect(await compactLockedReleaseCandidate(root, old, ledger, current)).toBe(0);
	expect(existsSync(join(component, 'package.zip'))).toBe(true);
	expect(existsSync(join(component, 'compacted-receipt.json'))).toBe(false);
	writeFileSync(join(component, 'receipt.json'), '{invalid');
	expect(await compactLockedReleaseCandidate(root, old, ledger, current)).toBe(0);
}));

linuxTest('normal lifecycle sweep uses the stable external lock and compacts after the lock is released', async () => fixture(async (root, ledger, component) => {
 expect(Bun.spawnSync(['git', 'init', '-q', root]).exitCode).toBe(0);
 mkdirSync(join(root, 'releases'));
 writeFileSync(join(root, 'releases/state.json'), readFileSync(ledger));
 const lock = join(root, '.cache/yampdf/repository-cache-locks/registry-candidates-' + old + '.lock');
 mkdirSync(join(root, '.cache/yampdf/repository-cache-locks'));
 writeFileSync(lock, '', { mode: 0o600 });
 const child = Bun.spawn(['flock', '--exclusive', '--no-fork', lock, process.execPath, '-e', "console.log('locked'); await Bun.sleep(30000)"], { stdout: 'pipe' });
 try {
  const reader = child.stdout.getReader();
  const first = await reader.read();
  reader.releaseLock();
  expect(new TextDecoder().decode(first.value)).toContain('locked');
  compactReleaseCandidates(root, current);
  expect(existsSync(join(component, 'package.zip'))).toBe(true);
 } finally {
  child.kill();
  await child.exited;
 }
 compactReleaseCandidates(root, current);
 expect(existsSync(join(component, 'package.zip'))).toBe(false);
}));
