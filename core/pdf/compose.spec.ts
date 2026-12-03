import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { compose } from './compose.service.ts';
import { inspect } from './backend.service.ts';
import { Planner } from '../planner/planner.service.ts';

const root = join(import.meta.dir, '../..');
const ENGINE = join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');

let label: Buffer;   // 100x50mm
let invoice: Buffer; // A4

beforeAll(async () => {
	if (!existsSync(ENGINE)) {
		const r = spawnSync('bun', [join(root, 'tools/scripts/engine/fetch-engine.script.ts')], { cwd: root, stdio: 'inherit', timeout: 180000 });
		if (r.status !== 0) throw new Error('engine fetch failed');
	}
	const planner = new Planner({ chrome: ENGINE });
	label = await planner.execute({
		contractVersion: 0, operation: 'render', html: '<main style="width:100mm;height:50mm">L</main>',
		styles: [{ type: 'css', content: '@page{size:100mm 50mm;margin:0}*{margin:0}' }], size: ['100mm', '50mm'],
	});
	invoice = await planner.execute({
		contractVersion: 0, operation: 'render', html: '<p>inv</p>',
		styles: [{ type: 'css', content: '@page{size:A4;margin:10mm}' }], size: 'A4',
	});
}, 200000);

function engineRunning(): string {
	const r = spawnSync('bash', ['-c', `pgrep -af 'chrome-headless-shell.*yampdf-' | grep -v pgrep || true`], { encoding: 'utf8' });
	return r.stdout.trim();
}

const PT_PER_MM = 72 / 25.4;

describe('compose: 100x50mm labels on A4 (no engine)', () => {
	test('10 labels, 5mm gap, 10mm margin -> 2 sheets (5 rows each), geometry within 0.5mm', () => {
		const before = engineRunning();
		const inputs = Array.from({ length: 10 }, () => label);
		const r = compose(inputs, { sheet: 'A4', margin: '10mm', gap: '5mm' });
		// Two ~100mm labels + 5mm gap = 205mm > 190mm usable -> 1 per row;
		// 5 rows of ~50mm + 4 gaps fit 277mm usable height -> 5 per sheet.
		expect(r.sheets).toBe(2);
		expect(r.placements.length).toBe(10);
		const info = inspect(r.pdf);
		expect(info.pages).toBe(2);
		expect(info.boxesMm[0]!.w).toBeCloseTo(210, 0);
		expect(info.boxesMm[0]!.h).toBeCloseTo(297, 0);
		const labelMm = inspect(label).boxesMm[0]!; // engine box ≈100.161x50.123mm
		for (let i = 0; i < 10; i++) {
			const p = r.placements[i]!;
			expect(p.sheet).toBe(1 + Math.floor(i / 5));
			expect(p.xPt / PT_PER_MM).toBeCloseTo(10, 1);
			// Top-anchored shelf layout: y from bottom = sheetH - margin - h - row*(h+gap)
			expect(p.yPt / PT_PER_MM).toBeCloseTo(297 - 10 - labelMm.h - (i % 5) * (labelMm.h + 5), 1);
		}
		expect(engineRunning()).toBe(before); // no engine started by compose
	}, 60000);
	test('gap 0 margin 0: 2 per row x 5 rows = 10 labels on one A4', () => {
		const r = compose(Array.from({ length: 10 }, () => label), { sheet: 'A4' });
		expect(r.sheets).toBe(1);
		expect(r.placements[1]!.xPt / PT_PER_MM).toBeCloseTo(100, 0); // second column (engine box ≈100.16mm)
		expect(r.placements[2]!.yPt).toBeLessThan(r.placements[0]!.yPt); // next row down
	}, 60000);
	test('overflow to a second sheet when rows exceed the page', () => {
		const r = compose(Array.from({ length: 14 }, () => label), { sheet: 'A4' });
		expect(r.sheets).toBe(2);
		expect(r.placements[13]!.sheet).toBe(2);
	}, 60000);
});

describe('compose: no implicit scaling, explicit OVERFLOW', () => {
	test('A4 page onto 100x50mm sheet -> OVERFLOW', () => {
		const before = engineRunning();
		expect(() => compose([invoice], { sheet: ['100mm', '50mm'] }))
			.toThrow(expect.objectContaining({ diagnostic: expect.objectContaining({ code: 'OVERFLOW' }) }));
		expect(engineRunning()).toBe(before);
	}, 30000);
	test('page exactly the usable area fits (boundary)', () => {
		const r = compose([invoice], { sheet: 'A4' });
		expect(r.sheets).toBe(1);
		expect(r.placements.length).toBe(1);
	}, 30000);
});

describe('compose: input validation', () => {
	test('empty inputs -> INVALID_INPUT', () => {
		expect(() => compose([], { sheet: 'A4' })).toThrow(/at least one input/);
	});
	test('scalar sheet -> INVALID_INPUT', () => {
		expect(() => compose([label], { sheet: '100mm' as never })).toThrow(/two dimensions/);
	});
	test('missing file -> RESOURCE_MISSING', () => {
		expect(() => compose(['/nonexistent/x.pdf'], { sheet: 'A4' })).toThrow(/not found/);
	});
});

afterAll(() => {
	expect(engineRunning()).toBe('');
});