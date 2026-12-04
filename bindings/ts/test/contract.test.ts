// Contract tests for the TS binding package (roadmap S5): real PDFs from the
// package entry, common fixtures, host callbacks stay host-side, stable codes.
import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as yampdf from '../src/index.ts';

const root = join(import.meta.dir, '../../..');
const ENGINE = join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
const opts = { enginePath: ENGINE };
let dir: string;
let labelPath: string;

beforeAll(() => {
	if (!existsSync(ENGINE)) {
		const r = spawnSync('bun', [join(root, 'tools/scripts/engine/fetch-engine.script.ts')], { cwd: root, stdio: 'inherit', timeout: 180000 });
		if (r.status !== 0) throw new Error('engine fetch failed');
	}
	dir = mkdtempSync(join(root, '.cache/yampdf/ts-binding-test-'));
	const label = yampdf.render({
		html: '<main style="width:100mm;height:50mm">B</main>',
		styles: [{ type: 'css', content: '@page{size:100mm 50mm;margin:0}*{margin:0}' }],
		size: ['100mm', '50mm'],
	}, opts);
	labelPath = join(dir, 'label.pdf');
	writeFileSync(labelPath, label);
}, 200000);

describe('TS binding: version information', () => {
	test('version() reports the binding, core and contract versions', () => {
		const v = yampdf.version();
		const pkg = JSON.parse(readFileSync(join(root, 'bindings/ts/package.json'), 'utf8')) as { version: string; yampdfCore: string };
		// The binding id is the registry's component id: ONE vocabulary
		// across the ledger, the compatibility manifest, the tags and this API.
		expect(v.binding).toBe('ts');
		expect(v.bindingVersion).toBe(pkg.version);
		expect(v.coreVersion).toMatch(/^\d+\.\d+\.\d+$/);
		expect(v.coreVersionRange).toBe(pkg.yampdfCore);
		expect(v.contractVersion).toBe(0);
		expect(v.workerProtocolVersion).toBe(0);
		expect(v.abiVersion).toBe(0);
		expect(v.platform).toMatch(/^[a-z]+-[a-z0-9]+$/);
	});
	test('version() starts nothing', () => {
		yampdf.version();
		const r = spawnSync('bash', ['-c', `pgrep -af 'chrome-headless-shell.*yampdf-' | grep -v pgrep || true`], { encoding: 'utf8' });
		expect(r.stdout.trim()).toBe('');
	});
});

describe('TS binding: import is inert', () => {
	test('no engine process exists after import', () => {
		const r = spawnSync('bash', ['-c', `pgrep -af 'chrome-headless-shell.*yampdf-' | grep -v pgrep || true`], { encoding: 'utf8' });
		expect(r.stdout.trim()).toBe('');
	});
});

describe('TS binding: contract operations over the worker', () => {
	test('render A5 real dimensions', () => {
		const pdf = yampdf.render({ html: '<p>binding</p>', size: 'A5' }, opts);
		expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
		const p = join(dir, 'a5.pdf');
		yampdf.save(pdf, p);
		expect(yampdf.inspect(p, opts).boxesMm[0]!.w).toBeCloseTo(148, 0);
	}, 60000);
	test('repeat count=50 -> 50 pages', () => {
		const pdf = yampdf.repeat({
			repeat: {
				count: 50, html: '<main style="width:100mm;height:50mm">R</main>',
				styles: [{ type: 'css', content: '@page{size:100mm 50mm;margin:0}*{margin:0}' }],
				size: ['100mm', '50mm'],
			},
		}, opts) as Buffer;
		const p = join(dir, 'r50.pdf');
		yampdf.save(pdf, p);
		expect(yampdf.inspect(p, opts).pages).toBe(50);
	}, 60000);
	test('repeat data+template: callback runs in THIS runtime', async () => {
		const seen: number[] = [];
		const pdf = await yampdf.repeat({
			repeat: {
				data: [10, 20, 30],
				template: (item) => { seen.push(item as number); return { html: `<p>${item}</p>`, size: 'A5' }; },
			},
		}, opts);
		expect(seen).toEqual([10, 20, 30]); // host-side, in order
		const p = join(dir, 'cb.pdf');
		yampdf.save(pdf, p);
		expect(yampdf.inspect(p, opts).pages).toBe(3);
	}, 60000);
	test('callback error -> CANCELLED', async () => {
		await expect(yampdf.repeat({
			repeat: { data: [1], template: () => { throw new Error('hostboom'); } },
		}, opts)).rejects.toMatchObject({ diagnostic: { code: 'CANCELLED' } });
	});
	test('merge + split roundtrip', () => {
		const merged = yampdf.merge([labelPath, labelPath, labelPath], opts);
		const mp = join(dir, 'merged.pdf');
		yampdf.save(merged, mp);
		const parts = yampdf.split(mp, ['1', '2-3'], opts);
		expect(parts.length).toBe(2);
		const p1 = join(dir, 's1.pdf'); const p2 = join(dir, 's2.pdf');
		yampdf.save(parts[0]!, p1); yampdf.save(parts[1]!, p2);
		expect(yampdf.inspect(p1, opts).pages).toBe(1);
		expect(yampdf.inspect(p2, opts).pages).toBe(2);
	}, 60000);
	test('compose labels on A4', () => {
		const pdf = yampdf.compose(Array.from({ length: 8 }, () => labelPath), 'A4', { ...opts, gap: '2mm', margin: '5mm' });
		const p = join(dir, 'composed.pdf');
		yampdf.save(pdf, p);
		expect(yampdf.inspect(p, opts).pages).toBeGreaterThanOrEqual(1);
	}, 60000);
	test('invalid job -> stable INVALID_INPUT code', () => {
		expect(() => yampdf.render({} as never, opts)).toThrow(/INVALID_INPUT/);
	});
	test('save refuses overwrite by default', () => {
		expect(() => yampdf.save(Buffer.from('x'), labelPath)).toThrow(/refusing to overwrite/);
	});
    test('save is the CORE save: the first writer wins, the rest are refused', () => {
        // The binding keeps no second implementation: the write goes
        // through the worker to the core's atomic save, so exactly ONE
        // writer may create the file and the others are refused with the
        // stable code — the file is never replaced.
        const p = join(dir, 'race.pdf');
        const outcomes = Array.from({ length: 6 }, (_, i) => {
            try {
                yampdf.save(Buffer.from(`writer-${i}`), p);
                return 'written';
            } catch (e) {
                expect((e as { diagnostic?: { code?: string } }).diagnostic?.code).toBe('IO_ERROR');
                return 'refused';
            }
        });
        expect(outcomes.filter((o) => o === 'written').length).toBe(1);
        expect(outcomes.filter((o) => o === 'refused').length).toBe(5);
        expect(readFileSync(p, 'utf8')).toMatch(/^writer-\d$/);
    });
});

afterAll(() => {
	rmSync(dir, { recursive: true, force: true });
	const r = spawnSync('bash', ['-c', `pgrep -af 'chrome-headless-shell.*yampdf-' | grep -v pgrep || true`], { encoding: 'utf8' });
	expect(r.stdout.trim()).toBe('');
});