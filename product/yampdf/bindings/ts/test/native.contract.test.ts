// S10/S11 — native-core contract tests: the TS binding consumes the Rust core
// through bun:ffi (C ABI). Real PDFs, real dimensions, stable error codes,
// worker fallback untouched. Builds the native lib if missing (cargo).
import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { renderNative, nativeVersion } from '../src/native.client.ts';
import compatibility from '../../../../../releases/compatibility.json';
import * as yampdf from '../src/index.ts';
import { orphanEnginePidsForScope } from '../../../../../tools/scripts/rust/engine-process.helper.ts';
import { chromeTestPath, ensureTestChrome } from '../../../../../libs/native/chrome-toolchain.helper.ts';
const { YamPdfBindingError } = yampdf;

const root = join(import.meta.dir, '../../..');
const repoRoot = resolve(root, '../..');
const ENGINE = chromeTestPath(repoRoot);
const LIB = join(root, 'core/target/release/libyampdf.so');
const opts = { chrome: ENGINE };
const previousEngineScope = process.env.YAMPDF_TEST_ENGINE_SCOPE;
const ENGINE_SCOPE = previousEngineScope ?? `ts-native-contract-${process.pid}-${Date.now()}`;
process.env.YAMPDF_TEST_ENGINE_SCOPE = ENGINE_SCOPE;

beforeAll(() => {
	ensureTestChrome(repoRoot);
	if (!existsSync(LIB)) {
		const r = spawnSync('cargo', ['build', '--release'], { cwd: join(root, 'core'), stdio: 'inherit', timeout: 300000 });
		if (r.status !== 0) throw new Error('cargo build failed');
	}
}, 400000);

afterAll(() => {
	if (previousEngineScope === undefined) delete process.env.YAMPDF_TEST_ENGINE_SCOPE;
	else process.env.YAMPDF_TEST_ENGINE_SCOPE = previousEngineScope;
});

describe('native core via bun:ffi', () => {
	test('version resolves from the library', () => {
		expect(nativeVersion()).toBe(compatibility.components.core.version);
	});

	test('renders the neutral label fixture to real PDF bytes', () => {
		const pdf = renderNative({
			html: '<style>@page{size:100mm 50mm;margin:0}h1{font-size:14pt}</style><h1>Producto A</h1>',
			size: ['100mm', '50mm'],
		}, opts);
		expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
		expect(pdf.length).toBeGreaterThan(1000);
	}, 60000);

	test('dimensions match the worker transport within 0.2mm (qpdf oracle)', () => {
		const job = {
			html: '<main style="width:100mm;height:50mm">B</main>',
			styles: [{ type: 'css' as const, content: '@page{size:100mm 50mm;margin:0}*{margin:0}' }],
			size: ['100mm', '50mm'] as [string, string],
		};
		const native = renderNative(job, opts);
		const worker = yampdf.render(job, { enginePath: ENGINE });
		// inspect via the existing binding (qpdf toolbox) — write both to temp
		const { mkdtempSync, writeFileSync, rmSync } = require('node:fs') as typeof import('node:fs');
		const dir = mkdtempSync(join(repoRoot, '.cache/yampdf/native-test-'));
		try {
			const a = join(dir, 'native.pdf'); const b = join(dir, 'worker.pdf');
			writeFileSync(a, native); writeFileSync(b, worker);
			const ia = yampdf.inspect(a, { enginePath: ENGINE });
			const ib = yampdf.inspect(b, { enginePath: ENGINE });
			const catalog = yampdf.inspect(a, { enginePath: ENGINE, includeCatalog: true });
			expect(ia.pages).toBe(1);
			expect(ia.catalog).toBeUndefined();
			expect(catalog.catalog).toBeDefined();
			expect(Math.abs(ia.boxesMm[0]!.w - ib.boxesMm[0]!.w)).toBeLessThanOrEqual(0.2);
			expect(Math.abs(ia.boxesMm[0]!.h - ib.boxesMm[0]!.h)).toBeLessThanOrEqual(0.2);
		} finally { rmSync(dir, { recursive: true, force: true }); }
	}, 120000);

	test('stable error codes map to YamPdfBindingError', () => {
		try {
			renderNative({ htmlFile: '/nonexistent/yampdf-native-test.html' }, opts);
			throw new Error('should have thrown');
		} catch (e) {
			expect(e).toBeInstanceOf(YamPdfBindingError);
			expect((e as InstanceType<typeof YamPdfBindingError>).diagnostic.code).toBe('RESOURCE_MISSING');
		}
	});

	test('invalid contract rejected before any engine launch', () => {
		// deliberately invalid neutral job (no html/htmlFile) through the ABI
		expect(() => renderNative({ size: 'A4' }, opts)).toThrow(YamPdfBindingError);
	});

	test('no orphan engine processes after native renders', () => {
		renderNative({ html: '<p>cleanup</p>', size: 'A5' }, opts);
		expect(orphanEnginePidsForScope(ENGINE_SCOPE)).toEqual([]);
	}, 60000);
});
