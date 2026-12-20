// Contract tests for the TS binding package (roadmap S5): real PDFs from the
// package entry, common fixtures, host callbacks stay host-side, stable codes.
import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, copyFileSync, chmodSync, readlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as yampdf from '../src/index.ts';
import { parseFrames } from '../src/client.service.ts';
import compatibility from '../../../../../releases/compatibility.json';
import { orphanEnginePidsForScope } from '../../../../../tools/scripts/rust/engine-process.helper.ts';
import { chromeTestPath, ensureTestChrome } from '../../../../../libs/native/chrome-toolchain.helper.ts';

const root = join(import.meta.dir, '../../..');
const repoRoot = resolve(root, '../..');
const ENGINE = chromeTestPath(repoRoot);
const opts = { enginePath: ENGINE };
const ENGINE_SCOPE = process.env.YAMPDF_TEST_ENGINE_SCOPE ?? `ts-contract-${process.pid}-${Date.now()}`;
process.env.YAMPDF_TEST_ENGINE_SCOPE = ENGINE_SCOPE;
let dir: string;
let labelPath: string;

function mockJsonWorker(): (value: unknown) => void {
	const framePath = join(dir, 'json-frame.bin');
	const workerPath = join(dir, 'json-frame-worker');
	writeFileSync(workerPath, `#!/bin/sh\ncat ${JSON.stringify(framePath)}\n`);
	chmodSync(workerPath, 0o755);
	process.env.YAMPDF_WORKER = workerPath;
	return (value) => {
		const payload = Buffer.from(JSON.stringify(value));
		const header = Buffer.from(JSON.stringify({ ok: true, kind: 'json', payloadLength: payload.length }));
		const length = Buffer.alloc(4);
		length.writeUInt32BE(header.length);
		writeFileSync(framePath, Buffer.concat([length, header, payload]));
	};
}

/** The stable code a refusal carries — the diagnostic, not only its text. */
function refusalCode(run: () => unknown): string {
	try {
		run();
	} catch (e) {
		const err = e as { diagnostic?: { code?: string } };
		return err.diagnostic?.code ?? 'NO_DIAGNOSTIC';
	}
	return 'NO_REFUSAL';
}

beforeAll(() => {
	ensureTestChrome(repoRoot);
	dir = mkdtempSync(join(repoRoot, '.cache/yampdf/ts-binding-test-'));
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
		expect(v.coreVersion).toBe(compatibility.components.ts.coreVersion);
		expect(v.coreVersionRange).toBe(pkg.yampdfCore);
		expect(v.contractVersion).toBe(0);
		expect(v.workerProtocolVersion).toBe(0);
		expect(v.abiVersion).toBe(0);
		expect(v.platform).toMatch(/^[a-z]+-[a-z0-9]+$/);
	});
	test('version() starts nothing', () => {
		yampdf.version();
		expect(orphanEnginePidsForScope(ENGINE_SCOPE)).toEqual([]);
	});
});

describe('TS binding: import is inert', () => {
		test('a separate import probe starts no owned engine process', () => {
			const importScope = `${ENGINE_SCOPE}-import-probe`;
			const entry = join(root, 'bindings/ts/src/index.ts');
			const result = spawnSync(process.execPath, ['-e', `await import(${JSON.stringify(entry)});`], {
				cwd: repoRoot,
				encoding: 'utf8',
				env: { ...process.env, YAMPDF_TEST_ENGINE_SCOPE: importScope },
			});
			expect(result.status, result.stderr).toBe(0);
			expect(orphanEnginePidsForScope(importScope)).toEqual([]);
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
	test('image optimization policies cross every render API unchanged', async () => {
		const policies: yampdf.ImageOptimization[] = [
			{ mode: 'none' },
			{ mode: 'lossless' },
			{ mode: 'lossy', qualityPercent: 50 },
		];
		for (const imageOptimization of policies) {
			const source = { html: '<p>optimized</p>', size: 'A5', imageOptimization };
			expect(yampdf.render(source, opts).subarray(0, 5).toString()).toBe('%PDF-');
			expect(yampdf.renderBatch([source], opts).subarray(0, 5).toString()).toBe('%PDF-');
			const counted = yampdf.repeat({ repeat: { count: 1, ...source } }, opts) as Buffer;
			expect(counted.subarray(0, 5).toString()).toBe('%PDF-');
			const callback = await yampdf.repeat({
				repeat: { data: [1], template: () => source },
			}, opts);
			expect(callback.subarray(0, 5).toString()).toBe('%PDF-');
		}
	}, 120000);
	test('image optimization invalid combinations keep INVALID_INPUT', async () => {
		const invalid = [
			{ mode: 'none', qualityPercent: 50 },
			{ mode: 'lossless', qualityPercent: 50 },
			{ mode: 'lossy' },
			{ mode: 'lossy', qualityPercent: 0 },
			{ mode: 'lossy', qualityPercent: 101 },
			{ mode: 'lossy', qualityPercent: 50.5 },
		];
		for (const imageOptimization of invalid) {
			const source = {
				html: '<p>invalid</p>',
				size: 'A5',
				imageOptimization,
			} as unknown as Parameters<typeof yampdf.render>[0];
			expect(refusalCode(() => yampdf.render(source, opts))).toBe('INVALID_INPUT');
			expect(refusalCode(() => yampdf.renderBatch([source], opts))).toBe('INVALID_INPUT');
			expect(refusalCode(() => yampdf.repeat({ repeat: { count: 1, ...source } }, opts))).toBe('INVALID_INPUT');
			await expect(yampdf.repeat({
				repeat: { data: [1], template: () => source },
			}, opts)).rejects.toMatchObject({ diagnostic: { code: 'INVALID_INPUT' } });
		}
	}, 120000);
	test('managed engine policy is carried through the public render helpers', () => {
		const source = { html: '<p>Managed policy</p>', enginePolicy: 'managed' as const };
		expect(yampdf.render(source, opts).subarray(0, 5).toString()).toBe('%PDF-');
		expect(yampdf.renderBatch([source], opts).subarray(0, 5).toString()).toBe('%PDF-');
		expect(yampdf.renderJob({ contractVersion: 0, operation: 'renderBatch', enginePolicy: 'managed', documents: [source] }, opts).subarray(0, 5).toString()).toBe('%PDF-');
	});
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
	test('arrangePages shares ordered geometry, rotation and typed native errors', () => {
		const source = yampdf.renderBatch([
			{ html: '<main>A</main>', size: ['100mm', '60mm'], styles: [{ type: 'css', content: '@page{size:100mm 60mm;margin:0}' }] },
			{ html: '<main>B</main>', size: ['70mm', '120mm'], styles: [{ type: 'css', content: '@page{size:70mm 120mm;margin:0}' }] },
			{ html: '<main>C</main>', size: ['150mm', '80mm'], styles: [{ type: 'css', content: '@page{size:150mm 80mm;margin:0}' }] },
		], opts);
		const sourcePath = join(dir, 'arrange-source.pdf');
		const outputPath = join(dir, 'arrange-output.pdf');
		writeFileSync(sourcePath, source);
		const plan: yampdf.PageSelection[] = [
			{ sourceIndex: 0, from: 1, to: 3, parity: 'odd', reverse: true, rotation: 90 },
			{ sourceIndex: 1, from: 1 },
		];
		const bytes = yampdf.arrangePages([sourcePath, labelPath], plan, { ...opts, discardTaggedStructure: true });
		yampdf.save(bytes, outputPath);
		expect(yampdf.inspect(outputPath, opts).boxesMm).toEqual([
			{ w: expect.closeTo(80, 0), h: expect.closeTo(150, 0) },
			{ w: expect.closeTo(60, 0), h: expect.closeTo(100, 0) },
			{ w: expect.closeTo(100, 0), h: expect.closeTo(50, 0) },
		]);
		const collation = yampdf.arrangePages([sourcePath, labelPath], plan, {
			...opts, discardTaggedStructure: true, selectionOrder: 'interleaved',
		});
		writeFileSync(outputPath, collation);
		expect(yampdf.inspect(outputPath, opts).boxesMm).toEqual([
			{ w: expect.closeTo(80, 0), h: expect.closeTo(150, 0) },
			{ w: expect.closeTo(100, 0), h: expect.closeTo(50, 0) },
			{ w: expect.closeTo(60, 0), h: expect.closeTo(100, 0) },
		]);
		try {
			yampdf.arrangePages([sourcePath], [{ sourceIndex: 0, from: 99 }], opts);
			throw new Error('invalid page range was accepted');
		} catch (error) {
			expect((error as yampdf.YamPdfBindingError).diagnostic).toMatchObject({ code: 'INVALID_INPUT', operation: 'arrangePages' });
		}
	}, 60000);
	test('relative PDF and render paths use the caller working directory', async () => {
		const consumer = mkdtempSync(join(dir, 'relative-path-consumer-'));
		copyFileSync(labelPath, join(consumer, 'input.pdf'));
		writeFileSync(join(consumer, 'source.html'), '<main>relative render input</main>');
		writeFileSync(join(consumer, 'style.css'), '@page{size:80mm 40mm;margin:0}');
		const assets = join(consumer, 'assets');
		mkdirSync(assets);
		writeFileSync(join(assets, 'source.html'), '<main>relative base directory</main>');
		writeFileSync(join(assets, 'style.css'), '@page{size:80mm 40mm;margin:0}');
		writeFileSync(join(assets, 'style.scss'), '$ink: #123456; main { color: $ink; }');
		const previousDirectory = process.cwd();
		try {
			process.chdir(consumer);
			const source = { htmlFile: 'source.html', styles: [{ type: 'css' as const, file: 'style.css' }] };
			expect(yampdf.render(source, opts).subarray(0, 5).toString()).toBe('%PDF-');
			expect(yampdf.renderJob({ ...source, contractVersion: 0, operation: 'render' }, opts).subarray(0, 5).toString()).toBe('%PDF-');
			expect(yampdf.renderBatch([source], opts).subarray(0, 5).toString()).toBe('%PDF-');
			expect((yampdf.repeat({ repeat: { count: 1, ...source } }, opts) as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
			expect((await yampdf.repeat({ repeat: { data: [1], template: () => source } }, opts) as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
			expect(yampdf.render({ ...source, baseDir: 'assets' }, opts).subarray(0, 5).toString()).toBe('%PDF-');
			const managed = {
				htmlFile: 'source.html', baseDir: 'assets',
				styles: [{ type: 'scss' as const, file: 'style.scss' }], size: ['80mm', '40mm'] as [string, string],
			};
			const explicitEnv = new Map<string, string | undefined>();
			for (const name of ['YAMPDF_HOME', 'YAMPDF_ENGINE', 'YAMPDF_CHROME', 'CARGO_MANIFEST_DIR', 'YAMPDF_WORKER']) {
				explicitEnv.set(name, process.env[name]);
				delete process.env[name];
			}
			try {
				expect(yampdf.render(managed).subarray(0, 5).toString()).toBe('%PDF-');
			} finally {
				for (const [name, value] of explicitEnv) {
					if (value === undefined) delete process.env[name];
					else process.env[name] = value;
				}
			}
			const merged = yampdf.merge(['input.pdf', 'input.pdf'], opts);
			yampdf.save(merged, 'merged.pdf');
			expect(yampdf.inspect('merged.pdf', opts).pages).toBe(2);
			expect(yampdf.split('merged.pdf', ['1', '2'], opts)).toHaveLength(2);
			expect(yampdf.compose(['input.pdf'], 'A4', opts).subarray(0, 5).toString()).toBe('%PDF-');
		} finally {
			process.chdir(previousDirectory);
		}
	}, 60000);
	test('mergeBytes uses Buffer, exact Uint8Array views and ArrayBuffer in source order', () => {
		const label = readFileSync(labelPath);
		const wideJob = yampdf.render({ html: '<p>wide</p>', size: ['100mm', '40mm'] }, opts);
		const wide = new Uint8Array(wideJob.byteLength + 2);
		wide.set(wideJob, 1);
		const third = Uint8Array.from(label).buffer;
		const widePath = join(dir, 'wide-binary-merge.pdf');
		yampdf.save(wideJob, widePath);
		const merged = yampdf.mergeBytes([label, wide.subarray(1, -1), third], opts);
		expect(merged).toEqual(yampdf.merge([labelPath, widePath, labelPath], opts));
	});

	test('mergeFiles publishes ordered pages atomically with explicit overwrite', () => {
		const widePath = join(dir, 'wide-file-merge.pdf');
		yampdf.save(yampdf.render({ html: '<p>wide</p>', size: ['100mm', '40mm'] }, opts), widePath);
		const path = join(dir, 'file-merge-result.pdf');
		const inputs = [widePath, labelPath];
		const boxes = inputs.flatMap((input) => yampdf.inspect(input, opts).boxesMm);
		expect(yampdf.mergeFiles(inputs, path, opts)).toBe(path);
		expect(yampdf.inspect(path, opts).boxesMm).toEqual(boxes);
		const previous = readFileSync(path);
		expect(() => yampdf.mergeFiles([labelPath], path, opts)).toThrow(/IO_ERROR.*mergeFiles/);
		expect(readFileSync(path)).toEqual(previous);
		expect(yampdf.mergeFiles([...inputs].reverse(), path, { ...opts, overwrite: true })).toBe(path);
		expect(yampdf.inspect(path, opts).boxesMm).toEqual([...boxes].reverse());
	}, 60000);

	test('mergeBytes refuses unsupported or oversized values before resolving the worker', () => {
		const detached = new ArrayBuffer(4);
		structuredClone(detached, { transfer: [detached] });
		const types = [
			new Blob(['pdf']),
			new File(['pdf'], 'pdf'),
			new DataView(new ArrayBuffer(4)),
			new Uint8ClampedArray(4),
			new SharedArrayBuffer(4),
			new Uint8Array(new SharedArrayBuffer(4)),
			detached,
			[1, 2, 3],
			new Uint8Array(32 * 1024 * 1024 + 1),
		];
		const previousWorker = process.env.YAMPDF_WORKER;
		process.env.YAMPDF_WORKER = join(dir, 'worker-does-not-exist');
		try {
			expect(refusalCode(() => yampdf.mergeBytes([readFileSync(labelPath)]))).toBe('ENGINE_UNAVAILABLE');
			for (const input of types) {
				const unsupported = [input] as unknown as readonly yampdf.PdfBytes[];
				expect(refusalCode(() => yampdf.mergeBytes(unsupported))).toBe('INVALID_INPUT');
			}
			const base = new Uint8Array(32 * 1024 * 1024);
			expect(refusalCode(() => yampdf.mergeBytes([base, base, base, base, new Uint8Array(1)]))).toBe('INVALID_INPUT');
		} finally {
			if (previousWorker === undefined) delete process.env.YAMPDF_WORKER;
			else process.env.YAMPDF_WORKER = previousWorker;
		}
	});
	test('PDF-only render helpers reject worker-only results before launch and type-check replies', () => {
		const previousWorker = process.env.YAMPDF_WORKER;
		const outputPath = join(dir, 'must-not-be-published.pdf');
		process.env.YAMPDF_WORKER = join(dir, 'worker-does-not-exist');
		try {
			expect(refusalCode(() => yampdf.render({ html: '<p>x</p>', includeImageEvidence: true } as never))).toBe('INVALID_INPUT');
			expect(refusalCode(() => yampdf.render({ html: '<p>x</p>', outputPath } as never))).toBe('ENGINE_UNAVAILABLE');
			expect(refusalCode(() => yampdf.renderJob({ contractVersion: 0, operation: 'repeat', repeat: { count: 1, allowLargeOutput: true }, outputPath } as never))).toBe('INVALID_INPUT');
			expect(existsSync(outputPath)).toBe(false);
		} finally {
			if (previousWorker === undefined) delete process.env.YAMPDF_WORKER;
			else process.env.YAMPDF_WORKER = previousWorker;
		}

		try {
			mockJsonWorker()({});
			expect(refusalCode(() => yampdf.renderJob({ contractVersion: 0, operation: 'render', html: '<p>x</p>' }))).toBe('IO_ERROR');
		} finally {
			if (previousWorker === undefined) delete process.env.YAMPDF_WORKER;
			else process.env.YAMPDF_WORKER = previousWorker;
		}
	});
	test('inspect validates worker result shape and retains legacy opt-in behavior', () => {
		const previousWorker = process.env.YAMPDF_WORKER;
		const base = { pages: 1, boxesMm: [{ w: 0, h: 0 }], encrypted: false };
		const catalog = { metadata: {}, formNames: [], formNamesTruncated: true, pageLabels: [], bookmarks: [{ title: 'Unresolved', page: null }], attachments: [] };
		const inspect = (includeCatalog: boolean) => yampdf.inspect('synthetic-only.pdf', { includeCatalog });
		try {
			const reply = mockJsonWorker();
			for (const bad of [null, [], { ...base, catalog: [] }, { ...base, catalog: null }, { ...base, catalog: {} },
				{ ...base, catalog: { ...catalog, attachments: [17] } }, { ...base, catalog: { ...catalog, bookmarks: [{ title: 'Missing page' }] } },
				{ ...base, boxesMm: [{ w: '148', h: 210 }] }, { ...base, pages: 2 }]) {
				reply(bad);
				expect(refusalCode(() => inspect(true))).toBe('IO_ERROR');
				expect(refusalCode(() => inspect(false))).toBe('IO_ERROR');
			}
			reply({ ...base, catalog });
			expect(inspect(true)).toEqual({ ...base, catalog });
			reply(base);
			expect(inspect(false)).toEqual(base);
			expect(refusalCode(() => inspect(true))).toBe('UNSUPPORTED_CAPABILITY');
		} finally {
			if (previousWorker === undefined) delete process.env.YAMPDF_WORKER;
			else process.env.YAMPDF_WORKER = previousWorker;
		}
	});
	test('compose labels on A4', () => {
		const pdf = yampdf.compose(Array.from({ length: 8 }, () => labelPath), 'A4', { ...opts, gap: '2mm', margin: '5mm' });
		const p = join(dir, 'composed.pdf');
		yampdf.save(pdf, p);
		expect(yampdf.inspect(p, opts).pages).toBeGreaterThanOrEqual(1);
	}, 60000);
	test('a truncated frame is refused, not returned as a whole document', () => {
		// The frame announces a payload that never arrived: returning the
		// short bytes would hand the caller half a PDF as if it were whole.
		const dir = join(import.meta.dir, 'fixtures');
		const truncated = readFileSync(join(dir, 'truncated_payload.bin'));
		expect(() => parseFrames(truncated, 1)).toThrow(/truncated frame payload/);
		expect(refusalCode(() => parseFrames(truncated, 1))).toBe('IO_ERROR');
	});
	test('a frame with a short header is refused', () => {
		const dir = join(import.meta.dir, 'fixtures');
		const short = readFileSync(join(dir, 'short_header.bin'));
		expect(() => parseFrames(short, 1)).toThrow(/truncated frame header/);
		expect(refusalCode(() => parseFrames(short, 1))).toBe('IO_ERROR');
	});
	test('trailing bytes that no frame claims are refused', () => {
		const dir = join(import.meta.dir, 'fixtures');
		const trailing = readFileSync(join(dir, 'trailing_bytes.bin'));
		expect(() => parseFrames(trailing, 1)).toThrow(/expected 1 results, got 2|truncated|frame header too large/);
		expect(refusalCode(() => parseFrames(trailing, 1))).toBe('IO_ERROR');
	});
	test('a frame that announces more results than it delivers is refused', () => {
		// Two whole frames where the caller asked for one: the extra frame is
		// as much a lie as a missing one, and the count is checked exactly.
		const dir = join(import.meta.dir, 'fixtures');
		const two = readFileSync(join(dir, 'two_frames.bin'));
		expect(() => parseFrames(two, 1)).toThrow(/expected 1 results, got 2/);
		expect(refusalCode(() => parseFrames(two, 1))).toBe('IO_ERROR');
	});
	test('a malformed header is refused with the stable code, never with a raw exception', () => {
			// The HEADER is validated too, not only the lengths. Every case
			// below must answer with the binding's own stable diagnostic: a
			// caller that catches the documented error type must not meet
			// the language's own exception.
			const dir = join(import.meta.dir, 'fixtures');
			const cases: [string, RegExp][] = [
					['header_not_json.bin', /frame header is not JSON/],
					['length_string.bin', /invalid payload length/],
					['length_negative.bin', /invalid payload length/],
					['length_fractional.bin', /invalid payload length/],
					['length_missing.bin', /announces no payload length/],
					['unknown_kind.bin', /unknown frame kind/],
					['header_too_large.bin', /frame header too large/],
			];
			for (const [name, pattern] of cases) {
					const bytes = readFileSync(join(dir, name));
					expect(() => parseFrames(bytes, 1)).toThrow(pattern);
					expect(refusalCode(() => parseFrames(bytes, 1))).toBe('IO_ERROR');
			}
	});
	test('the three bindings read the SAME shared corruption fixtures', () => {
		// The bytes are copied, never re-created: a drift here would mean one
		// binding is proven against different corruption than another.
		const names = ['short_header.bin', 'truncated_payload.bin', 'trailing_bytes.bin', 'two_frames.bin',
                        'header_not_json.bin', 'length_string.bin', 'length_negative.bin', 'length_fractional.bin',
                        'length_missing.bin', 'unknown_kind.bin', 'header_too_large.bin'];
		const dirs = [
			join(import.meta.dir, 'fixtures'),
			join(root, 'bindings/python/tests/fixtures'),
			join(root, 'bindings/php/tests/fixtures'),
		];
		for (const name of names) {
			const copies = dirs.map((d) => readFileSync(join(d, name)));
			for (const copy of copies) expect(copy.equals(copies[0]!)).toBe(true);
		}
	});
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
	expect(orphanEnginePidsForScope(ENGINE_SCOPE)).toEqual([]);
});
