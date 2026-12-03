import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Planner } from './planner.service.ts';
import { inspect } from '../pdf/backend.service.ts';
import { YamPdfError } from '../contract/index.ts';

const root = join(import.meta.dir, '../..');
const ENGINE = join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');

beforeAll(() => {
	if (!existsSync(ENGINE)) {
		const r = spawnSync('bun', [join(root, 'tools/scripts/engine/fetch-engine.script.ts')], { cwd: root, stdio: 'inherit', timeout: 180000 });
		if (r.status !== 0) throw new Error('engine fetch failed');
	}
}, 200000);

function orphans(): string {
	const r = spawnSync('bash', ['-c', `pgrep -af 'chrome-headless-shell.*yampdf-' | grep -v pgrep || true`], { encoding: 'utf8' });
	return r.stdout.trim();
}

describe('repeat count (identical source, render once + qpdf duplicate)', () => {
	const planner = new Planner({ chrome: ENGINE });
	test('count=100 produces 100 pages without per-item engine work', async () => {
		const t0 = performance.now();
		const pdf = await planner.execute({
			contractVersion: 0, operation: 'repeat',
			html: '<main style="width:100mm;height:50mm">R</main>',
			styles: [{ type: 'css', content: '@page{size:100mm 50mm;margin:0}*{margin:0}' }],
			size: ['100mm', '50mm'],
			repeat: { count: 100 },
		});
		const ms = performance.now() - t0;
		const info = inspect(pdf);
		expect(info.pages).toBe(100);
		expect(info.boxesMm.every((b) => Math.abs(b.w - 100) < 1)).toBe(true);
		// One render (~100ms) + one qpdf dup: far below 100 sequential renders.
		expect(ms).toBeLessThan(15000);
	}, 60000);
	test('count=1 is a plain render', async () => {
		const pdf = await planner.execute({
			contractVersion: 0, operation: 'repeat', html: '<p>one</p>', size: 'A5',
			repeat: { count: 1 },
		});
		expect(inspect(pdf).pages).toBe(1);
	}, 30000);
});

describe('repeat data + host callback', () => {
	const planner = new Planner({ chrome: ENGINE });
	test('callback runs in host, items rendered in order', async () => {
		const seen: number[] = [];
		const pdf = await planner.execute({
			contractVersion: 0, operation: 'repeat',
			repeat: {
				data: [1, 2, 3],
				template: (item: unknown) => {
					seen.push(item as number);
					return { html: `<p>item ${item}</p>`, size: 'A5' as const };
				},
			},
		});
		expect(seen).toEqual([1, 2, 3]);
		expect(inspect(pdf).pages).toBe(3);
	}, 60000);
	test('callback error cancels batch with CANCELLED and cleans up', async () => {
		await expect(planner.execute({
			contractVersion: 0, operation: 'repeat',
			repeat: {
				data: [1, 2],
				template: (item: unknown) => {
					if (item === 2) throw new Error('hostboom');
					return { html: '<p>x</p>', size: 'A5' as const };
				},
			},
		})).rejects.toMatchObject({ diagnostic: { code: 'CANCELLED' } });
	}, 30000);
	test('count xor data enforced', async () => {
		await expect(planner.execute({
			contractVersion: 0, operation: 'repeat', html: '<p>x</p>',
			repeat: { count: 2, data: [1], template: (_item: unknown) => ({ html: '<p>y</p>' }) } as never,
		})).rejects.toMatchObject({ diagnostic: { code: 'INVALID_INPUT' } });
	});
});

afterAll(() => {
	expect(orphans()).toBe('');
});