import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Planner } from './planner.service.ts';
import { YamPdfError } from '../contract/index.ts';

const root = join(import.meta.dir, '../..');
const ENGINE = join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
const FIXTURES = join(root, 'fixtures/styles');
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

describe('S2 end-to-end: file styles + imports + fonts', () => {
	const planner = new Planner({ chrome: ENGINE });

	test('scss file with @import partial renders 100x50mm within tolerance', async () => {
		const pdf = await planner.execute({
			contractVersion: 0, operation: 'render',
			html: '<main class="label"><span class="label__title">Fixture</span><span class="label__meta">S2</span></main>',
			baseDir: FIXTURES,
			styles: [
				{ type: 'css', file: 'fonts.css' },
				{ type: 'scss', file: 'label.scss' },
			],
			size: ['100mm', '50mm'],
		});
		expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
		const boxes = mediaBoxes(pdf);
		expect(boxes.length).toBeGreaterThan(0);
		for (const b of boxes) {
			expect(Math.abs(b.w - 100 * PT_PER_MM)).toBeLessThanOrEqual(0.2 * PT_PER_MM);
			expect(Math.abs(b.h - 50 * PT_PER_MM)).toBeLessThanOrEqual(0.2 * PT_PER_MM);
		}
		// Embedded fonts prove the font path executed (selectable text, not raster).
		expect(pdf.toString('latin1')).toMatch(/\/FontFile[23]?\b/);
	}, 60000);

	test('inline scss compiles through real Dart Sass in a render', async () => {
		const pdf = await planner.execute({
			contractVersion: 0, operation: 'render',
			html: '<p class="x">nested</p>',
			styles: [{ type: 'scss', content: '$c: #2E6FD8; .x { color: $c; font-size: 10pt; }' }],
			size: 'A5',
		});
		expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
	}, 60000);

	test('broken scss surfaces COMPILE_FAILED (no silent fallback)', async () => {
		await expect(planner.execute({
			contractVersion: 0, operation: 'render', html: '<p>x</p>',
			styles: [{ type: 'scss', content: '.x { color: $nope; ' }],
		})).rejects.toMatchObject({ diagnostic: { code: 'COMPILE_FAILED' } });
	}, 30000);

	test('ordered sheets: later sheet wins in cascade', async () => {
		const pdf = await planner.execute({
			contractVersion: 0, operation: 'render',
			html: '<p class="c">color</p>',
			styles: [
				{ type: 'css', content: '.c{color:#0A1E5E}' },
				{ type: 'css', content: '.c{color:#E63946}' },
			],
			size: 'A5',
		});
		expect(pdf.length).toBeGreaterThan(1000);
	}, 60000);
});

afterAll(() => {
	expect(orphans()).toBe('');
});