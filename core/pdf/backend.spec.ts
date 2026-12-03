import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { merge, split, inspect } from './backend.service.ts';
import { Planner } from '../planner/planner.service.ts';
import { YamPdfError } from '../contract/index.ts';

const root = join(import.meta.dir, '../..');
const ENGINE = join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');

// Fixtures: real PDFs rendered once (label 100x50, invoice A4 multipage).
let label: Buffer;
let invoice: Buffer;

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
		contractVersion: 0, operation: 'render',
		html: '<div>' + '<p style="break-after:page">page</p>'.repeat(3) + '<p>last</p></div>',
		styles: [{ type: 'css', content: '@page{size:A4;margin:10mm}' }], size: 'A4',
	});
}, 200000);

function engineRunning(): string {
	const r = spawnSync('bash', ['-c', `pgrep -af 'chrome-headless-shell.*yampdf-' | grep -v pgrep || true`], { encoding: 'utf8' });
	return r.stdout.trim();
}

describe('inspect (no engine)', () => {
	test('label: 1 page, 100x50mm within tolerance', () => {
		const before = engineRunning();
		const info = inspect(label);
		expect(info.pages).toBe(1);
		expect(info.boxesMm[0]!.w).toBeCloseTo(100, 0);
		expect(info.boxesMm[0]!.h).toBeCloseTo(50, 0);
		expect(info.encrypted).toBe(false);
		expect(engineRunning()).toBe(before); // no engine started
	});
	test('invoice: multipage A4', () => {
		const info = inspect(invoice);
		expect(info.pages).toBeGreaterThanOrEqual(2);
		expect(info.boxesMm[0]!.w).toBeCloseTo(210, 0);
	});
});

describe('merge (no engine)', () => {
	test('mixed sizes preserve source boxes and order', () => {
		const merged = merge([label, invoice, label]);
		const info = inspect(merged);
		expect(info.pages).toBe(1 + inspect(invoice).pages + 1);
		expect(info.boxesMm[0]!.w).toBeCloseTo(100, 0);
		expect(info.boxesMm[info.pages - 1]!.w).toBeCloseTo(100, 0);
		expect(info.boxesMm[1]!.w).toBeCloseTo(210, 0);
	});
	test('empty inputs rejected INVALID_INPUT', () => {
		expect(() => merge([])).toThrow(YamPdfError);
	});
});

describe('split (1-based public ranges, no engine)', () => {
	test('split invoice into single pages', () => {
		const n = inspect(invoice).pages;
		const parts = split(invoice, Array.from({ length: n }, (_, i) => `${i + 1}`));
		expect(parts.length).toBe(n);
		for (const p of parts) expect(inspect(p).pages).toBe(1);
	}, 60000); // 9 container invocations exceed bun's 5s default test timeout
	test('range 1-2 keeps two pages', () => {
		const parts = split(invoice, ['1-2']);
		expect(inspect(parts[0]!).pages).toBe(2);
	});
	test('out-of-bounds range rejected', () => {
		expect(() => split(invoice, ['1-999'])).toThrow(YamPdfError);
	});
	test('bad range syntax rejected', () => {
		expect(() => split(invoice, ['0-2'])).toThrow(YamPdfError);
		expect(() => split(invoice, ['abc'])).toThrow(YamPdfError);
	});
});

afterAll(() => {
	expect(engineRunning()).toBe('');
});