import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Planner } from './planner.service.ts';
import { YamPdfError } from '../contract/index.ts';

const root = join(import.meta.dir, '../..');
const ENGINE = join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
const PT_PER_MM = 72 / 25.4;

function mediaBoxes(pdf: Buffer): { w: number; h: number }[] {
	const text = pdf.toString('latin1');
	return [...text.matchAll(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/g)]
		.map((m) => ({ w: Number(m[3]) - Number(m[1]), h: Number(m[4]) - Number(m[2]) }));
}
function orphans(): string {
	const r = spawnSync('bash', ['-c', `pgrep -af 'chrome-headless-shell.*yampdf-' | grep -v pgrep || true`], { encoding: 'utf8' });
	return r.stdout.trim();
}

beforeAll(async () => {
	if (!existsSync(ENGINE)) {
		const r = spawnSync('bun', [join(root, 'tools/scripts/engine/fetch-engine.script.ts')], { cwd: root, stdio: 'inherit', timeout: 180000 });
		if (r.status !== 0) throw new Error('engine fetch failed');
	}
}, 200000);

describe('planner invalid input (no engine launched)', () => {
	const planner = new Planner({ chrome: ENGINE });
	test('rejects bad job with INVALID_INPUT', async () => {
		await expect(planner.execute({ contractVersion: 0, operation: 'render' })).rejects.toMatchObject({ diagnostic: { code: 'INVALID_INPUT' } });
	});
	test('rejects unknown preprocessor at the contract boundary (INVALID_INPUT)', async () => {
		await expect(planner.execute({ contractVersion: 0, operation: 'render', html: '<p>x</p>', styles: [{ type: 'less' as never, content: 'x' }] }))
			.rejects.toMatchObject({ diagnostic: { code: 'INVALID_INPUT' } });
	});
	test('missing htmlFile is RESOURCE_MISSING', async () => {
		await expect(planner.execute({ contractVersion: 0, operation: 'render', htmlFile: '/nonexistent/yampdf.html' }))
			.rejects.toMatchObject({ diagnostic: { code: 'RESOURCE_MISSING' } });
	});
});

describe('planner real renders', () => {
	const planner = new Planner({ chrome: ENGINE });
	test('render 100x50mm label within 0.2mm', async () => {
		const pdf = await planner.execute({
			contractVersion: 0, operation: 'render',
			html: '<main style="width:100mm;height:50mm;background:#F7F0E3;color:#0A1E5E;font-family:sans-serif">Label</main>',
			styles: [{ type: 'css', content: '@page{size:100mm 50mm;margin:0}*{box-sizing:border-box;margin:0}' }],
			size: ['100mm', '50mm'], margin: '0mm',
		});
		expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
		const boxes = mediaBoxes(pdf);
		expect(boxes.length).toBeGreaterThan(0);
		for (const b of boxes) {
			expect(Math.abs(b.w - 100 * PT_PER_MM)).toBeLessThanOrEqual(0.2 * PT_PER_MM);
			expect(Math.abs(b.h - 50 * PT_PER_MM)).toBeLessThanOrEqual(0.2 * PT_PER_MM);
		}
	}, 30000);

	test('renderBatch 3 docs concatenated in order, mixed sizes preserved', async () => {
		const mk = (w: string, h: string, label: string) => ({
			contractVersion: 0 as const, operation: 'render' as const,
			html: `<main style="width:${w};height:${h}">${label}</main>`,
			styles: [{ type: 'css' as const, content: `@page{size:${w} ${h};margin:0}*{margin:0}` }],
			size: [w, h] as [string, string],
		});
		const pdf = await planner.execute({
			contractVersion: 0, operation: 'renderBatch',
			documents: [mk('100mm', '50mm', 'A'), mk('210mm', '297mm', 'B'), mk('100mm', '50mm', 'C')],
		});
		const boxes = mediaBoxes(pdf);
		expect(boxes.length).toBe(3);
		expect(boxes[0]!.w / PT_PER_MM).toBeCloseTo(100, 0);
		expect(boxes[1]!.w / PT_PER_MM).toBeCloseTo(210, 0);
		expect(boxes[2]!.w / PT_PER_MM).toBeCloseTo(100, 0);
	}, 60000);

	test('session recycling: recycleEvery=2 across 5 renders still correct', async () => {
		const pdf = await planner.execute({
			contractVersion: 0, operation: 'renderBatch', recycleEvery: 2,
			documents: Array.from({ length: 5 }, (_, i) => ({
				contractVersion: 0 as const, operation: 'render' as const,
				html: `<p>doc ${i}</p>`, size: 'A5' as const,
			})),
		});
		expect(mediaBoxes(pdf).length).toBe(5);
	}, 60000);
});

afterAll(() => {
	// Cleanup guarantee: zero orphan engines after the whole suite.
	expect(orphans()).toBe('');
});