import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { decodeFrame, type FrameHeader } from './protocol.contract.ts';
import { inspect } from '../pdf/backend.service.ts';
import { Planner } from '../planner/planner.service.ts';

const root = join(import.meta.dir, '../..');
const ENGINE = join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
const WORKER = join(root, 'core/worker/worker.service.ts');

let label: Buffer;
let dir: string;

beforeAll(async () => {
	if (!existsSync(ENGINE)) {
		const r = spawnSync('bun', [join(root, 'tools/scripts/engine/fetch-engine.script.ts')], { cwd: root, stdio: 'inherit', timeout: 180000 });
		if (r.status !== 0) throw new Error('engine fetch failed');
	}
	const p = new Planner({ chrome: ENGINE });
	label = await p.execute({
		contractVersion: 0, operation: 'render', html: '<main style="width:100mm;height:50mm">W</main>',
		styles: [{ type: 'css', content: '@page{size:100mm 50mm;margin:0}*{margin:0}' }], size: ['100mm', '50mm'],
	});
	dir = mkdtempSync(join(root, '.cache/yampdf/worker-test-'));
	writeFileSync(join(dir, 'label.pdf'), label);
}, 200000);

function runWorker(jobs: unknown[]): { header: FrameHeader; payload: Buffer }[] {
	const r = spawnSync('bun', [WORKER], {
		input: jobs.map((j) => JSON.stringify(j)).join('\n'),
		cwd: root, encoding: null, maxBuffer: 256 * 1024 * 1024, timeout: 120000,
		env: { ...process.env, YAMPDF_CHROME: ENGINE },
	});
	if (r.status !== 0) throw new Error(`worker exit ${r.status}: ${r.stderr.toString().slice(0, 300)}`);
	// Diagnostics must never leak as text on stdout: every byte is framed.
	const frames: { header: FrameHeader; payload: Buffer }[] = [];
	let buf: Buffer = r.stdout;
	while (buf.length > 0) {
		const f = decodeFrame(buf);
		if (!f) throw new Error(`unframed trailing bytes: ${buf.length}`);
		frames.push({ header: f.header, payload: f.payload });
		buf = f.rest as Buffer;
	}
	return frames;
}

function engineRunning(): string {
	const r = spawnSync('bash', ['-c', `pgrep -af 'chrome-headless-shell.*yampdf-' | grep -v pgrep || true`], { encoding: 'utf8' });
	return r.stdout.trim();
}

describe('worker transport (contract v0 over framed stdin/stdout)', () => {
	test('render job -> pdf frame with real dimensions', () => {
		const [f] = runWorker([{ contractVersion: 0, operation: 'render', html: '<p>worker</p>', size: 'A5' }]);
		expect(f!.header.ok).toBe(true);
		if (f!.header.ok) expect(f!.header.kind).toBe('pdf');
		expect(inspect(f!.payload).boxesMm[0]!.w).toBeCloseTo(148, 0);
	}, 60000);
	test('repeat count=20 -> 20 pages, one engine session', () => {
		const [f] = runWorker([{
			contractVersion: 0, operation: 'repeat', html: '<main style="width:100mm;height:50mm">R</main>',
			styles: [{ type: 'css', content: '@page{size:100mm 50mm;margin:0}*{margin:0}' }],
			size: ['100mm', '50mm'], repeat: { count: 20 },
		}]);
		expect(f!.header.ok).toBe(true);
		expect(inspect(f!.payload).pages).toBe(20);
	}, 60000);
	test('inspect + merge jobs -> json and pdf frames in order', () => {
		const p = join(dir, 'label.pdf');
		const frames = runWorker([
			{ contractVersion: 0, operation: 'inspect', inputs: [p] },
			{ contractVersion: 0, operation: 'merge', inputs: [p, p] },
		]);
		expect(frames.length).toBe(2);
		const h0 = frames[0]!.header;
		expect(h0.ok && h0.kind).toBe('json');
		expect(JSON.parse(frames[0]!.payload.toString()).pages).toBe(1);
		expect(inspect(frames[1]!.payload).pages).toBe(2);
	}, 60000);
	test('split -> one pdf frame per range', () => {
		const p = join(dir, 'label.pdf');
		const merged = runWorker([{ contractVersion: 0, operation: 'merge', inputs: [p, p, p] }])[0]!.payload;
		const mp = join(dir, 'merged.pdf');
		writeFileSync(mp, merged);
		const frames = runWorker([{ contractVersion: 0, operation: 'split', inputs: [mp], ranges: ['1', '2-3'] }]);
		expect(frames.length).toBe(2);
		expect(inspect(frames[0]!.payload).pages).toBe(1);
		expect(inspect(frames[1]!.payload).pages).toBe(2);
	}, 60000);
	test('invalid job -> INVALID_INPUT error frame (no crash, no text)', () => {
		const [f] = runWorker([{ contractVersion: 0, operation: 'render' }]);
		expect(f!.header.ok).toBe(false);
		if (!f!.header.ok) expect(f!.header.code).toBe('INVALID_INPUT');
	});
	test('repeat data+template -> UNSUPPORTED_CAPABILITY (callbacks stay host-side)', () => {
		const [f] = runWorker([{ contractVersion: 0, operation: 'repeat', repeat: { data: [1], template: 'not-a-function' } }]);
		expect(f!.header.ok).toBe(false);
		if (!f!.header.ok) expect(['UNSUPPORTED_CAPABILITY', 'INVALID_INPUT']).toContain(f!.header.code);
	});
	test('malformed JSON line -> INVALID_INPUT frame', () => {
		const r = spawnSync('bun', [WORKER], { input: '{oops', cwd: root, encoding: null, timeout: 30000 });
		const f = decodeFrame(r.stdout)!;
		expect(f.header.ok).toBe(false);
		if (!f.header.ok) expect(f.header.code).toBe('INVALID_INPUT');
	});
});

afterAll(() => {
	rmSync(dir, { recursive: true, force: true });
	expect(engineRunning()).toBe('');
});