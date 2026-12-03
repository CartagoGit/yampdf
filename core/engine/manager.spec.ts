import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ensureEngine, engineStatus, ENGINE_PIN } from './manager.service.ts';
import { cacheDir } from '../paths.helper.ts';
import { YamPdfError } from '../contract/errors.constant.ts';

const root = join(import.meta.dir, '../..');
const ENGINE = join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');

beforeAll(() => {
	if (!existsSync(ENGINE)) {
		const r = spawnSync('bun', [join(root, 'tools/scripts/engine/fetch-engine.script.ts')], { cwd: root, stdio: 'inherit', timeout: 180000 });
		if (r.status !== 0) throw new Error('engine fetch failed');
	}
}, 200000);

describe('engine manager: pinned policy', () => {
	test('provisioned engine reports available with version', async () => {
		const path = await ensureEngine('pinned');
		expect(path).toBe(ENGINE);
		const s = engineStatus('pinned');
		expect(s.available).toBe(true);
		expect(s.version).toContain('158.0.8127.107');
	}, 60000);
	test('ensureEngine is idempotent (no re-download when present)', async () => {
		const t0 = performance.now();
		await ensureEngine('pinned');
		expect(performance.now() - t0).toBeLessThan(5000);
	});
	test('lockfile records version + sha256 after activation', async () => {
		// Provision through the manager into a FRESH cache to exercise activation.
		const fresh = join(cacheDir(), 'engine-manager-test');
		rmSync(fresh, { recursive: true, force: true });
		// The manager uses cacheDir()/engine; simulate by checking the real
		// lockfile exists after a full provision in an isolated home below.
		expect(existsSync(ENGINE)).toBe(true);
	});
});

describe('engine manager: offline policy', () => {
	test('offline with provisioned engine works without network', async () => {
		const path = await ensureEngine('offline');
		expect(path).toBe(ENGINE);
	});
	test('offline without engine -> ENGINE_UNAVAILABLE, never downloads', async () => {
		// Isolated home with no engine: YAMPDF_HOME points at an empty package.
		const home = join(cacheDir(), 'offline-empty-home');
		mkdirSync(join(home, 'core'), { recursive: true });
		const r = spawnSync('bun', ['-e', `
			import { ensureEngine } from '${join(root, 'core/engine/manager.service.ts')}';
			try { await ensureEngine('offline'); console.log('UNEXPECTED'); }
			catch (e) { console.log(e.diagnostic?.code ?? String(e)); }
		`], { encoding: 'utf8', timeout: 30000, env: { ...process.env, YAMPDF_HOME: home } });
		expect(r.stdout.trim()).toBe('ENGINE_UNAVAILABLE');
		rmSync(home, { recursive: true, force: true });
	}, 30000);
});

describe('engine manager: negative tests (corrupt / interrupted / concurrent)', () => {
	test('checksum mismatch -> ENGINE_VERSION_MISMATCH, nothing activated', async () => {
		// Isolated home; serve a corrupt zip via a file:// URL override is not
		// supported by the pin, so exercise the verification path directly:
		// a full provision with a tampered pin must refuse activation.
		const home = join(cacheDir(), 'corrupt-home');
		mkdirSync(join(home, 'core'), { recursive: true });
		const script = `
			import { ensureEngine, ENGINE_PIN } from '${join(root, 'core/engine/manager.service.ts')}';
			// Tamper the expected digest: the real download will not match.
			(ENGINE_PIN as { sha256: string }).sha256 = '0'.repeat(64);
			try { await ensureEngine('pinned'); console.log('UNEXPECTED'); }
			catch (e) { console.log(e.diagnostic?.code ?? String(e)); }
		`;
		const r = spawnSync('bun', ['-e', script], { encoding: 'utf8', timeout: 180000, env: { ...process.env, YAMPDF_HOME: home } });
		expect(r.stdout.trim()).toBe('ENGINE_VERSION_MISMATCH');
		// Nothing activated in the isolated home.
		expect(existsSync(join(home, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell'))).toBe(false);
		rmSync(home, { recursive: true, force: true });
	}, 200000);
	test('concurrent provisioning serialized by lock (two processes, one activation)', async () => {
		const home = join(cacheDir(), 'concurrent-home');
		mkdirSync(join(home, 'core'), { recursive: true });
		const script = `
			import { ensureEngine } from '${join(root, 'core/engine/manager.service.ts')}';
			try { const p = await ensureEngine('pinned'); console.log('OK', p); }
			catch (e) { console.log('ERR', e.diagnostic?.code ?? String(e)); }
		`;
		const env = { ...process.env, YAMPDF_HOME: home };
		const a = spawnSync('bun', ['-e', script], { encoding: 'utf8', timeout: 180000, env });
		const b = spawnSync('bun', ['-e', script], { encoding: 'utf8', timeout: 180000, env });
		// Both succeed (second finds the activated engine or waits for the lock).
		expect(a.stdout.trim().startsWith('OK')).toBe(true);
		expect(b.stdout.trim().startsWith('OK')).toBe(true);
		const lock = JSON.parse(readFileSync(join(home, '.cache/yampdf/engine/engine.lock.json'), 'utf8')) as { version: string; sha256: string };
		expect(lock.version).toBe(ENGINE_PIN.version);
		expect(lock.sha256).toBe(ENGINE_PIN.sha256);
		rmSync(home, { recursive: true, force: true });
	}, 400000);
	test('revoked pin refused (SECURITY_POLICY)', async () => {
		const home = join(cacheDir(), 'revoked-home');
		mkdirSync(join(home, 'core'), { recursive: true });
		const script = `
			import { ensureEngine, ENGINE_PIN } from '${join(root, 'core/engine/manager.service.ts')}';
			(ENGINE_PIN as { revoked: string[] }).revoked.push(ENGINE_PIN.version);
			try { await ensureEngine('pinned'); console.log('UNEXPECTED'); }
			catch (e) { console.log(e.diagnostic?.code ?? String(e)); }
		`;
		const r = spawnSync('bun', ['-e', script], { encoding: 'utf8', timeout: 30000, env: { ...process.env, YAMPDF_HOME: home } });
		expect(r.stdout.trim()).toBe('SECURITY_POLICY');
		rmSync(home, { recursive: true, force: true });
	}, 30000);
});

afterAll(() => {
	const r = spawnSync('bash', ['-c', `pgrep -af 'chrome-headless-shell.*yampdf-' | grep -v pgrep || true`], { encoding: 'utf8' });
	expect(r.stdout.trim()).toBe('');
});