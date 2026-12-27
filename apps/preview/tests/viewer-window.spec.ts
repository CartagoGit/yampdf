import { expect, test } from 'bun:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { compileAsync } from 'sass';
import { preparePreviewTestBrowser } from '../../../libs/native/native.helper.ts';
import { openOwnedPreviewBrowser } from './devtools-browser.helper.ts';

const CONTROLS = ['zoomOut', 'zoomIn', 'fitWidth', 'fitPageHeight', 'fitAllPages', 'resetView', 'fullscreen'];

const snapshot = `(() => {
	const viewer = document.getElementById('viewer');
	return {
		total: document.getElementById('pageJumpTotal').textContent,
		active: document.getElementById('pageJump').value,
		mounted: [...document.querySelectorAll('#pages .pdf-sheet')].map((page) => Number(page.dataset.page)),
		track: viewer.scrollHeight,
		scroll: viewer.scrollTop,
		empty: !document.getElementById('frameEmpty').classList.contains('hidden'),
	};
})()`;

test('a 400000-page geometry fixture mounts only the current scroll window', async () => {
	const scratch = await mkdtemp(join(tmpdir(), 'yampdf-viewer-window-'));
	let server: ReturnType<typeof Bun.serve> | undefined;
	let browser: Awaited<ReturnType<typeof openOwnedPreviewBrowser>> | undefined;
	try {
		const entry = join(scratch, 'fixture.ts');
		const controllerPath = resolve(import.meta.dir, '../src/client/components/pdf-viewer.controller.ts');
		await writeFile(entry, `
			import { PdfViewerController } from ${JSON.stringify(controllerPath)};
			class GeometryFixture extends PdfViewerController {
				// Full raster behavior is tested with actual PDF bytes in performance.spec.ts.
				async render() {}
			}
			const viewer = new GeometryFixture({
				language: () => 'en',
				reportFailure: (failure) => { throw failure; },
				setStatus: () => {},
			});
			viewer.setPdf(new ArrayBuffer(0), { pages: 400000 }, 'geometry-fixture');
			viewer.setEnabled(true);
			document.documentElement.dataset.viewerInitialState = JSON.stringify(${snapshot});
			document.getElementById('rangeFixture').addEventListener('click', () => {
				viewer.setRangeSource({
					url: '/geometry-range.pdf',
					byteLength: 1024,
					etag: '"' + '0'.repeat(64) + '"',
					fetchRange: () => { throw new Error('Geometry installation must not fetch ranges'); },
				}, { pages: 3 }, 'range-fixture');
			});
			document.getElementById('emptyFixture').addEventListener('click', () => {
				viewer.setPdf(new ArrayBuffer(0), { pages: 0 }, 'empty-fixture');
			});
			document.documentElement.dataset.viewerLoaded = 'true';
		`);
		const bundle = await Bun.build({ entrypoints: [entry], target: 'browser' });
		if (!bundle.success || !bundle.outputs[0]) throw new Error(bundle.logs.join('\n') || 'No viewer fixture bundle');
		const client = await bundle.outputs[0].text();
		const { css } = await compileAsync(resolve(import.meta.dir, '../src/client/styles/style.scss'));
		server = Bun.serve({
			hostname: '127.0.0.1',
			port: 0,
			fetch(request) {
				if (new URL(request.url).pathname === '/fixture.js') return new Response(client, { headers: { 'content-type': 'text/javascript' } });
				const buttons = CONTROLS.map((id) => `<button id="${id}" type="button">${id}</button>`).join('');
				return new Response(`<!doctype html><html data-theme="brand"><style>${css}</style><body>
					<main class="result-panel"><div class="result-viewer">
					${buttons}
					<button id="rangeFixture" type="button">Small range fixture</button>
					<button id="emptyFixture" type="button">Empty fixture</button>
					<input id="zoomLevel"><input id="pageJump" type="number"><output id="pageJumpTotal"></output>
					<span id="pageCount"></span><span id="viewerSource" hidden></span><button id="returnToPreview" hidden></button><span id="localPdfStatus" hidden></span><a id="openPdf"></a><a id="downloadPdf"></a>
					<div id="viewer" tabindex="0" class="frame-wrap" style="height:600px;min-height:0;width:800px">
						<div id="pages" class="pages"></div><div id="frameEmpty" class="frame-empty hidden"></div>
					</div>
					</div></main><script type="module" src="/fixture.js"></script>
				</body></html>`, { headers: { 'content-type': 'text/html' } });
			},
		});
		browser = await openOwnedPreviewBrowser({
			root: resolve(import.meta.dir, '../../..'), enginePath: preparePreviewTestBrowser(),
			url: server.url.href, profilePrefix: 'viewer-window-', width: 1000, height: 800, startupStderr: 'capture',
			startupError: (error, _width, _height, details) => `${String(error)} ${details}`,
			defaultEvaluateTimeoutMs: 2000, evaluateTimeoutMessage: () => 'Viewer window evaluation timed out',
			readyExpression: "document.documentElement.dataset.viewerLoaded === 'true'",
		});
		const initial = await browser.client.evaluate('JSON.parse(document.documentElement.dataset.viewerInitialState)') as { total: string; active: string; mounted: number[]; track: number };
		expect(initial).toMatchObject({ total: '400000', active: '1' });
		expect(initial.mounted).toContain(1);
		expect(initial.mounted).not.toContain(400000);
		expect(initial.track).toBeLessThan(8_001_000);
		for (const page of [200_000, 400_000, 1]) {
			await browser.client.evaluate(`(() => {
				const jump = document.getElementById('pageJump');
				jump.value = ${JSON.stringify(String(page))};
				jump.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
			})()`);
			const state = await browser.client.evaluate(snapshot) as { active: string; mounted: number[] };
			expect(state.active).toBe(String(page));
			expect(state.mounted).toContain(page);
			expect(state.mounted.length).toBeLessThan(32);
		}
		await browser.client.evaluate("document.getElementById('zoomIn').click();");
		const zoomed = await browser.client.evaluate(snapshot) as { mounted: number[] };
		expect(zoomed.mounted).toContain(1);
		expect(zoomed.mounted.length).toBeLessThan(32);
		await browser.client.evaluate("document.getElementById('viewer').focus();");
		const beforeKeyboard = await browser.client.evaluate(snapshot) as { scroll: number };
		for (const type of ['keyDown', 'keyUp']) {
			await browser.client.send('Input.dispatchKeyEvent', { type, key: 'PageDown', code: 'PageDown', windowsVirtualKeyCode: 34 });
		}
		await browser.client.evaluate('new Promise((resolve) => setTimeout(resolve, 250))');
		const afterKeyboard = await browser.client.evaluate(snapshot) as { scroll: number; mounted: number[] };
		expect(afterKeyboard.scroll).toBeGreaterThan(beforeKeyboard.scroll);
		expect(afterKeyboard.mounted.length).toBeLessThan(32);
		const narrowed = await browser.client.evaluate(`(() => {
			const jump = document.getElementById('pageJump');
			jump.value = '400000';
			jump.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
			const previous = ${snapshot};
			document.getElementById('rangeFixture').click();
			return { previous, current: ${snapshot} };
		})()`) as { previous: { active: string }; current: { mounted: number[] } };
		expect(narrowed.previous.active).toBe('400000');
		expect(narrowed.current).toMatchObject({ total: '3', active: '3' });
		expect(narrowed.current.mounted).toContain(3);
		expect(narrowed.current.mounted.length).toBeLessThan(32);
		const empty = await browser.client.evaluate(`(() => {
			document.getElementById('emptyFixture').click();
			return ${snapshot};
		})()`) as { track: number };
		expect(empty).toMatchObject({ total: '0', mounted: [], scroll: 0, empty: true });
		expect(empty.track).toBeLessThan(800);
	} finally {
		try { await browser?.close(); } finally {
			server?.stop(true);
			await rm(scratch, { recursive: true, force: true });
		}
	}
}, 30_000);
