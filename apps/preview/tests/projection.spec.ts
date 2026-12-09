import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { nativeInspect } from '../../../tools/scripts/rust/native.helper.ts';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';
import {
	projectionRuntimeForSdk,
	resolveBrowserProjection,
	resolveJobOnlyProjection,
	validateProjectionDraft,
	type ProjectionDocument,
} from '../src/client/projection-adapter.ui.ts';
import {
	containerMountedPath,
	executeServerProjection,
	validateServerProjectionSource,
	type ServerProjectionRequest,
} from '../src/server/projection-runtime.service.ts';

const baseDocument = {
	styles: [{ type: 'css', content: 'pre{font:12pt monospace}' }],
	size: 'A4',
};

let projectionServer: PreviewServer;
beforeAll(async () => { projectionServer = await createPreviewServer({ port: 0 }); }, 120_000);
afterAll(() => projectionServer?.stop());

describe('projection adapter', () => {
	test('maps repository paths into the Docker projection mount and refuses paths outside it', () => {
		const root = join(import.meta.dir, '../../..');
		const localEngine = join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
		expect(containerMountedPath(localEngine)).toBe('/work/.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
		expect(containerMountedPath('/tmp/unmounted-chrome-headless-shell')).toBeNull();
	});

	test('maps browser, server and C SDK modes to distinct honest runtimes', () => {
		expect(projectionRuntimeForSdk('web-ts')).toBe('browser-ts');
		expect(projectionRuntimeForSdk('ts')).toBe('server-ts');
		expect(projectionRuntimeForSdk('js')).toBe('server-js');
		expect(projectionRuntimeForSdk('php')).toBe('server-php');
		expect(projectionRuntimeForSdk('python')).toBe('server-python');
		expect(projectionRuntimeForSdk('c')).toBe('c-job');
	});

	test('debounced draft validation separates bad JSON from bad projection source', () => {
		const valid = validateProjectionDraft('browser-ts', '[{"name":"Ada"}]', 'return { html: `<p>${item.name}</p>` };');
		expect(valid.ok).toBe(true);
		if (valid.ok) expect(valid.data).toEqual([{ name: 'Ada' }]);

		const badData = validateProjectionDraft('browser-ts', '{"name":"Ada"}', 'return { html: item.name };');
		expect(badData).toMatchObject({ ok: false, reason: 'invalid-data' });

		const badSource = validateProjectionDraft('browser-ts', '[{"name":"Ada"}]', 'return { html: ;');
		expect(badSource).toMatchObject({ ok: false, reason: 'invalid-projection' });
	});

	test('browser projection runs only in browser runtimes and emits one neutral render job', () => {
		const job = resolveBrowserProjection('browser-ts', {
			data: [{ name: 'Ada', size: ['100mm', '50mm'] }],
			code: 'return { html: `<main>${item.name}</main><img src="${asset(\'logo\')}">`, size: item.size };',
			asset: (reference) => reference === 'logo' ? 'data:image/png;base64,AA==' : reference,
			baseDocument,
			repeatOrder: 'interleaved',
		});
		expect(job.repeatOrder).toBe('interleaved');
		expect(job.operation).toBe('renderBatch');
		expect(job.documents).toHaveLength(1);
		expect(job.documents[0]).toMatchObject({
			operation: 'render',
			html: '<main>Ada</main><img src="data:image/png;base64,AA==">',
			size: ['100mm', '50mm'],
			styles: baseDocument.styles,
		});
		expect(() => resolveBrowserProjection('server-php', { data: [], code: 'return { html: "x" };', baseDocument })).toThrow(/browser runtime/i);
	});

	test('C job mode never executes callback source and returns resolved renderBatch documents', () => {
		const job = resolveJobOnlyProjection({
			data: [{ name: '<unsafe>' }],
			code: 'throw new Error("callback must never run")',
			baseDocument,
			repeatOrder: 'interleaved',
		});
		expect(job.repeatOrder).toBe('interleaved');
		expect(job.operation).toBe('renderBatch');
		expect(job.documents).toHaveLength(1);
		expect(JSON.stringify(job)).not.toContain('callback');
		expect(JSON.stringify(job)).not.toContain('template');
		const document = job.documents[0] as ProjectionDocument;
		expect(document.html).toContain('&lt;unsafe&gt;');
		expect(document.styles).toEqual(baseDocument.styles);
	});

	test('browser and Bun server projections receive the equivalent base document snapshot', async () => {
		const editedBase = {
			html: '<main><h1>{{title}}</h1></main>',
			styles: [{ type: 'css', content: 'main{color:#0A1E5E}' }],
			size: 'A4' as const,
		};
		const data = [{ title: 'Portable studio', size: '100x50' }];
		const code = 'return { html: base.html.replace("{{title}}", item.title), styles: base.styles };';
		const browserJob = resolveBrowserProjection('browser-ts', {
			data,
			code,
			baseDocument: editedBase,
		});
		const serverResult = await executeServerProjection({
			runtime: 'server-ts',
			data,
			code,
			assets: {},
			baseDocument: editedBase,
		});
		expect(serverResult.job).toEqual(browserJob);
		expect(serverResult.job.documents[0]).toMatchObject({
			html: '<main><h1>Portable studio</h1></main>',
			styles: editedBase.styles,
			size: ['100mm', '50mm'],
		});
	}, 30_000);

	test('server TS, JS, Python and PHP runtimes match the browser base snapshot and normalized job', async () => {
		const cases: Array<[ServerProjectionRequest['runtime'], string]> = [
			['server-ts', 'return { html: base.html.replace("{{title}}", item.name), styles: base.styles };'],
			['server-js', 'return { html: base.html.replace("{{title}}", item.name), styles: base.styles };'],
			['server-python', "return {'html': base['html'].replace('{{title}}', item['name']), 'styles': base['styles']}"],
			['server-php', "return ['html' => str_replace('{{title}}', $item['name'], $base['html']), 'styles' => $base['styles']];"],
		];
		const sharedBase = {
			html: '<main><h1>{{title}}</h1></main>',
			styles: [{ type: 'css', content: 'main{font:12pt sans-serif}' }],
			size: 'A4',
		};
		const data = [{ name: 'Same document', size: '100x50' }];
		const browser = resolveBrowserProjection('browser-ts', {
			data,
			code: cases[0]![1],
			baseDocument: sharedBase,
		});
		for (const [runtime, code] of cases) {
			const result = await executeServerProjection({ runtime, code, data, assets: {}, baseDocument: sharedBase }, { timeoutMs: 30_000 });
			expect(result.runtime).toBe(runtime);
			expect(result.job).toEqual(browser);
			expect(result.job.documents[0]).toMatchObject({
				html: '<main><h1>Same document</h1></main>',
				styles: sharedBase.styles,
				size: ['100mm', '50mm'],
				operation: 'render',
			});
			expect(result.pdfBase64.startsWith('JVBERi')).toBe(true);
		}
		expect(sharedBase.html).toContain('{{title}}');
	}, 60_000);

	test('projection base snapshots stay immutable and equivalent across runtimes', async () => {
		const sharedBase = {
			html: '<main>base</main>',
			styles: [{ type: 'css', content: 'main{font:12pt sans-serif}' }],
			size: 'Letter',
		};
		const data = [
			{ value: '1', size: 'javascript:' },
			{ value: '2', size: ['0mm', '52mm'] },
			{ value: '3', size: '100x50' },
			{ value: '4' },
		];
		const browser = resolveBrowserProjection('browser-ts', {
			data,
			code: 'base.html += item.value; return { html: base.html, size: item.size };',
			baseDocument: sharedBase,
		});
		expect(browser.documents.map(({ html }) => html)).toEqual(data.map(() => sharedBase.html));
		expect(browser.documents.map(({ size }) => size)).toEqual([
			'Letter',
			'Letter',
			['100mm', '50mm'],
			'Letter',
		]);
		const serverCases: Array<[ServerProjectionRequest['runtime'], string]> = [
			['server-ts', 'base.html += item.value; return { html: base.html, size: item.size };'],
			['server-js', 'base.html += item.value; return { html: base.html, size: item.size };'],
			['server-python', "base['html'] += item['value']\nreturn {'html': base['html'], 'size': item.get('size')}"],
			['server-php', "$base['html'] .= $item['value']; return ['html' => $base['html'], 'size' => $item['size'] ?? null];"],
		];
		for (const [runtime, code] of serverCases) {
			const result = await executeServerProjection({ runtime, code, data, assets: {}, baseDocument: sharedBase }, { timeoutMs: 30_000 });
			expect(result.job).toEqual(browser);
		}
		expect(sharedBase.html).toBe('<main>base</main>');
	}, 90_000);

	test('server projections preserve interleaved multi-page physical order in the real PDF', async () => {
		const result = await executeServerProjection({
			runtime: 'server-ts',
			code: 'return { html: `<style>@page{margin:0}.page{break-after:page}.page:last-child{break-after:auto}</style><section class="page">${item.label}1</section><section class="page">${item.label}2</section>`, size: item.size };',
			data: [
				{ label: 'A', size: ['100mm', '50mm'] },
				{ label: 'B', size: ['150mm', '50mm'] },
			],
			baseDocument: { styles: [{ type: 'css', content: '*{box-sizing:border-box}' }] },
			repeatOrder: 'interleaved',
		}, { timeoutMs: 30_000 });
		const dir = mkdtempSync(join(import.meta.dir, '../../../.cache/yampdf/interleaved-projection-'));
		try {
			const path = join(dir, 'projection.pdf');
			writeFileSync(path, Buffer.from(result.pdfBase64, 'base64'));
			const info = nativeInspect(path);
			expect(info.pages).toBe(4);
			const widths = info.boxesMm.map((box) => box.w);
			expect(Math.round(widths[0]!)).toBe(100);
			expect(Math.round(widths[1]!)).toBe(150);
			expect(Math.round(widths[2]!)).toBe(100);
			expect(Math.round(widths[3]!)).toBe(150);
			expect(result.job.repeatOrder).toBe('interleaved');
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	}, 45_000);

	test('server syntax validation uses the same fourth base argument in Bun, Python and PHP', async () => {
		await validateServerProjectionSource('server-ts', 'return { html: base.html, size: item.size };');
		await validateServerProjectionSource('server-js', 'return { html: base.html, size: item.size };');
		await validateServerProjectionSource('server-python', "return {'html': base['html'], 'size': item['size']}");
		await validateServerProjectionSource('server-php', "return ['html' => $base['html'], 'size' => $item['size']];");
		await expect(validateServerProjectionSource('server-ts', 'return { html: ;')).rejects.toThrow();
		await expect(validateServerProjectionSource('server-js', 'return { html: ;')).rejects.toThrow();
		await expect(validateServerProjectionSource('server-python', 'if')).rejects.toThrow();
		await expect(validateServerProjectionSource('server-php', "return ['html' => ;];")).rejects.toThrow();
	}, 30_000);

	test('server projection deadlines kill the runtime and remove temporary state', async () => {
		await expect(executeServerProjection({
			runtime: 'server-python',
			code: 'while True:\n    pass',
			data: [{}],
			assets: {},
			baseDocument,
		}, { timeoutMs: 250 })).rejects.toMatchObject({ diagnostic: { code: 'RUNTIME_TIMEOUT' } });
		const cache = join(import.meta.dir, '../../../.cache/yampdf');
		const residuals = readdirSync(cache, { withFileTypes: true })
			.filter((entry) => entry.isDirectory() && entry.name.startsWith('projection-'));
		expect(residuals).toEqual([]);
	});

	test('loopback projection endpoint validates origin and keeps draft execution separate from the final session', async () => {
		const validation = await fetch(`${projectionServer.url}/api/projection/validate`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: projectionServer.url },
			body: JSON.stringify({ runtime: 'server-ts', code: 'return { html: `<main>${item.name}</main>` };' }),
		});
		expect(validation.status).toBe(200);
		const foreignOrigin = await fetch(`${projectionServer.url}/api/projection/validate`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: ['https:', '//example.invalid'].join('') },
			body: JSON.stringify({ runtime: 'server-ts', code: 'return { html: item.name };' }),
		});
		expect(foreignOrigin.status).toBe(403);

		const request: ServerProjectionRequest & { final: boolean } = {
			runtime: 'server-ts',
			code: 'return { html: `<main>${item.name}</main>` };',
			data: [{ name: 'Loopback', size: ['100mm', '50mm'] }],
			assets: {},
			baseDocument,
			final: false,
		};
		const draft = await fetch(`${projectionServer.url}/api/projection`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: projectionServer.url },
			body: JSON.stringify(request),
		});
		expect(draft.status).toBe(200);
		const draftResult = await draft.json() as { ok: boolean; final: boolean; job: { operation: string }; pdfBase64: string };
		expect(draftResult).toMatchObject({ ok: true, final: false, job: { operation: 'renderBatch' } });
		expect(draftResult.pdfBase64.startsWith('JVBERi')).toBe(true);
		const afterDraft = await fetch(`${projectionServer.url}/api/session`).then((response) => response.json());
		expect(afterDraft.hasPdf).toBe(false);

		request.final = true;
		const final = await fetch(`${projectionServer.url}/api/projection`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: projectionServer.url },
			body: JSON.stringify(request),
		});
		expect(final.status).toBe(200);
		const finalResult = await final.json() as { final: boolean; revision: number; info: { pages: number } };
		expect(finalResult.final).toBe(true);
		expect(finalResult.revision).toBe(1);
		expect(finalResult.info.pages).toBe(1);
		const afterFinal = await fetch(`${projectionServer.url}/api/session`).then((response) => response.json());
		expect(afterFinal).toMatchObject({ ok: true, revision: 1, hasPdf: true });
	}, 30_000);
});
