// Hardening negative/edge cases (roadmap S8, quality doc minimum list):
// damaged PDFs, permission errors, engine failure cleanup, two simultaneous
// jobs, blocked network resources. Independent oracle where applicable.
import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { Planner } from './planner/planner.service.ts';
import { inspect, merge, split } from './pdf/backend.service.ts';
import { save } from './io/save.service.ts';
import { YamPdfError } from './contract/index.ts';

const root = join(import.meta.dir, '..');
const ENGINE = join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
let dir: string;

beforeAll(() => {
	if (!existsSync(ENGINE)) {
		const r = spawnSync('bun', [join(root, 'tools/scripts/engine/fetch-engine.script.ts')], { cwd: root, stdio: 'inherit', timeout: 180000 });
		if (r.status !== 0) throw new Error('engine fetch failed');
	}
	dir = mkdtempSync(join(root, '.cache/yampdf/hardening-'));
}, 200000);

function orphans(): string {
	const r = spawnSync('bash', ['-c', `pgrep -af 'chrome-headless-shell.*yampdf-' | grep -v pgrep || true`], { encoding: 'utf8' });
	return r.stdout.trim();
}

describe('damaged PDFs (oracle-independent negatives)', () => {
	test('garbage bytes -> PDF_INVALID or IO_ERROR, never silent success', () => {
		const bad = Buffer.from('this is not a pdf at all');
		expect(() => inspect(bad)).toThrow(YamPdfError);
	});
	test('truncated PDF -> error, no crash', async () => {
		const p = new Planner({ chrome: ENGINE });
		const good = await p.execute({ contractVersion: 0, operation: 'render', html: '<p>ok</p>', size: 'A5' });
		const truncated = good.subarray(0, Math.floor(good.length / 2));
		expect(() => inspect(truncated)).toThrow();
	}, 60000);
	test('merge with a damaged input -> error', () => {
		const bad = join(dir, 'bad.pdf');
		writeFileSync(bad, 'NOTPDF');
		expect(() => merge([bad])).toThrow(YamPdfError);
	});
});

describe('permission errors', () => {
	test('save into a read-only directory -> IO_ERROR', () => {
		const ro = join(dir, 'readonly');
		mkdirSync(ro);
		chmodSync(ro, 0o555);
		try {
			expect(() => save(Buffer.from('%PDF-1.7 x'), join(ro, 'x.pdf'))).toThrow(YamPdfError);
		} finally { chmodSync(ro, 0o755); }
	});
	test('inspect a file without read permission -> error', () => {
		const f = join(dir, 'noperm.pdf');
		writeFileSync(f, '%PDF-1.7');
		chmodSync(f, 0o000);
		try {
			expect(() => inspect(f)).toThrow();
		} finally { chmodSync(f, 0o644); }
	});
});

describe('engine failure cleanup', () => {
	test('missing engine binary -> ENGINE_UNAVAILABLE, zero orphans', async () => {
		const p = new Planner({ chrome: join(dir, 'nonexistent-engine') });
		await expect(p.execute({ contractVersion: 0, operation: 'render', html: '<p>x</p>', size: 'A5' }))
			.rejects.toMatchObject({ diagnostic: { code: 'ENGINE_UNAVAILABLE' } });
		expect(orphans()).toBe('');
	}, 30000);
	test('render timeout path cleans up (invalid htmlFile -> RESOURCE_MISSING, no orphan)', async () => {
		const p = new Planner({ chrome: ENGINE });
		await expect(p.execute({ contractVersion: 0, operation: 'render', htmlFile: join(dir, 'missing.html'), size: 'A5' }))
			.rejects.toMatchObject({ diagnostic: { code: 'RESOURCE_MISSING' } });
		expect(orphans()).toBe('');
	}, 30000);
});

describe('two simultaneous jobs', () => {
	test('parallel planners both produce valid PDFs, zero orphans after', async () => {
		const a = new Planner({ chrome: ENGINE });
		const b = new Planner({ chrome: ENGINE });
		const [pa, pb] = await Promise.all([
			a.execute({ contractVersion: 0, operation: 'render', html: '<p>JOB-A</p>', size: 'A5' }),
			b.execute({ contractVersion: 0, operation: 'render', html: '<p>JOB-B</p>', size: 'A4' }),
		]);
		expect(inspect(pa).boxesMm[0]!.w).toBeCloseTo(148, 0);
		expect(inspect(pb).boxesMm[0]!.w).toBeCloseTo(210, 0);
		expect(orphans()).toBe('');
	}, 120000);
});

describe('blocked network resources', () => {
	test('unreachable remote image: load-only default fails RENDER_TIMEOUT (not infinite hang), cleanup zero orphans', async () => {
		const p = new Planner({ chrome: ENGINE });
		const t0 = performance.now();
		// Blackhole address: the load event never fires while the subresource
		// hangs. The session timeout (30s) bounds it — honest RENDER_TIMEOUT,
		// never an infinite hang; trusted local documents are the default use.
		await expect(p.execute({
			contractVersion: 0, operation: 'render',
			html: '<img src="http://10.255.255.1/hang.png" width="10" height="10"><p>NETWORKBLOCKED</p>',
			size: 'A5',
		})).rejects.toMatchObject({ diagnostic: { code: 'RENDER_TIMEOUT' } });
		expect(performance.now() - t0).toBeLessThan(45000);
		expect(orphans()).toBe('');
	}, 60000);
	test('blocked remote resource with waitForNetwork opt-in also bounded', async () => {
		const p = new Planner({ chrome: ENGINE });
		await expect(p.execute({
			contractVersion: 0, operation: 'render',
			html: '<img src="http://10.255.255.1/hang2.png"><p>X</p>',
			size: 'A5', waitForNetwork: true,
		})).rejects.toMatchObject({ diagnostic: { code: 'RENDER_TIMEOUT' } });
		expect(orphans()).toBe('');
	}, 60000);
});

afterAll(() => {
	rmSync(dir, { recursive: true, force: true });
	expect(orphans()).toBe('');
});