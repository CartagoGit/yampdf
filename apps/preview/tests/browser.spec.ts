import { afterAll, beforeAll, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, rmSync, statSync, utimesSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';

const ROOT = join(import.meta.dir, '../../..');
const ENGINE = join(ROOT, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
const STYLE_PATH = join(import.meta.dir, '../src/client/styles/style.scss');

interface CdpReply {
	id?: number;
	result?: { result?: { value?: unknown }; exceptionDetails?: { text?: string; exception?: { description?: string } } };
	error?: { message?: string };
}

class CdpClient {
	private nextId = 1;
	private readonly pending = new Map<number, { resolve: (value: CdpReply['result']) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();

	constructor(readonly socket: WebSocket) {
		socket.addEventListener('message', (event) => {
			const message = JSON.parse(String(event.data)) as CdpReply;
			if (!message.id) return;
			const request = this.pending.get(message.id);
			if (!request) return;
			this.pending.delete(message.id);
			clearTimeout(request.timer);
			if (message.error) request.reject(new Error(message.error.message ?? 'CDP request failed'));
			else request.resolve(message.result);
		});
	}

	async ready(): Promise<void> {
		if (this.socket.readyState === WebSocket.OPEN) return;
		await new Promise<void>((resolve, reject) => {
			this.socket.addEventListener('open', () => resolve(), { once: true });
			this.socket.addEventListener('error', () => reject(new Error('CDP WebSocket failed')), { once: true });
		});
	}

	async send(method: string, params: Record<string, unknown> = {}): Promise<CdpReply['result']> {
		const id = this.nextId++;
		const promise = new Promise<CdpReply['result']>((resolve, reject) => {
			const timer = setTimeout(() => {
				this.pending.delete(id);
				reject(new Error(`CDP ${method} timed out`));
			}, 180_000);
			this.pending.set(id, { resolve, reject, timer });
		});
		this.socket.send(JSON.stringify({ id, method, params }));
		return promise;
	}

	async evaluate(expression: string): Promise<unknown> {
		const reply = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
		const exception = reply?.exceptionDetails;
		if (exception) throw new Error(exception.exception?.description ?? exception.text ?? 'Browser evaluation failed');
		return reply?.result?.value;
	}

	close(): void { this.socket.close(); }
}

interface BrowserHarness {
	client: CdpClient;
	process: ReturnType<typeof Bun.spawn>;
	profile: string;
	close(): Promise<void>;
}

async function waitFor<T>(read: () => Promise<T | null>, timeout = 30_000): Promise<T> {
	const deadline = Date.now() + timeout;
	let lastError: unknown;
	while (Date.now() < deadline) {
		try {
			const value = await read();
			if (value !== null) return value;
		} catch (error) {
			lastError = error;
			if (/SyntaxError/.test(String(error))) throw error;
		}
		await new Promise((resolve) => setTimeout(resolve, 25));
	}
	throw new Error(`Browser condition timed out: ${String(lastError ?? '')}`);
}

async function evaluateEventually(client: CdpClient, expression: string, timeout = 30_000): Promise<unknown> {
	try {
		return await waitFor(async () => {
			const value = await client.evaluate(expression);
			return value === null || value === false ? null : value;
		}, timeout);
	} catch (error) {
		throw new Error(`Browser expression failed (${expression.slice(0, 80)}): ${String(error)}`);
	}
}

async function openBrowser(url: string, width: number, height: number): Promise<BrowserHarness> {
	const profile = mkdtempSync(join(ROOT, '.cache/yampdf/s11-browser-'));
	const debugPort = 42000 + Math.floor(Math.random() * 1000);
	const process = Bun.spawn([
		ENGINE,
		'--headless',
		'--no-sandbox',
		'--disable-dev-shm-usage',
		`--remote-debugging-port=${debugPort}`,
		`--window-size=${width},${height}`,
		`--user-data-dir=${profile}`,
		url,
	], { stdout: 'ignore', stderr: 'ignore' });
	const target = await waitFor(async () => {
		try {
			const response = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
			const pages = await response.json() as { type: string; url: string; webSocketDebuggerUrl: string }[];
			return pages.find((page) => page.type === 'page' && page.url.startsWith(url))?.webSocketDebuggerUrl ?? null;
		} catch {
			return null;
		}
	}, 20_000);
	const client = new CdpClient(new WebSocket(target));
	await client.ready();
	return {
		client,
		process,
		profile,
		async close() {
			client.close();
			process.kill();
			await process.exited.catch(() => undefined);
			rmSync(profile, { recursive: true, force: true });
		},
	};
}

const INITIAL_SCENARIO = `
(async () => {
  window.__s11Step = 'ready';
  const wait = (predicate, timeout = 30000) => new Promise(async (resolve, reject) => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const value = await predicate();
      if (value) return resolve(value);
      await new Promise((done) => setTimeout(done, 25));
    }
    reject(new Error('S11 browser scenario timed out at ' + window.__s11Step));
  });
  const byId = (id) => document.getElementById(id);
  const click = (id) => byId(id).click();
  const rect = (element) => {
    const box = element.getBoundingClientRect();
    return [box.left, box.top, box.width, box.height];
  };
  const nonBlank = (canvas) => {
    if (!canvas || canvas.width < 1 || canvas.height < 1) return false;
    const data = canvas.getContext('2d').getImageData(0, 0, Math.min(240, canvas.width), Math.min(240, canvas.height)).data;
    for (let index = 0; index < data.length; index += 40) {
      if (data[index] < 248 || data[index + 1] < 248 || data[index + 2] < 248) return true;
    }
    return false;
  };
  const sameRect = (left, right) => left.every((value, index) => Math.abs(value - right[index]) < 0.75);
  await wait(() => document.readyState === 'complete' && byId('examples')?.closest('.dd'));
  const sessionBefore = await fetch('/api/session').then((response) => response.json());
  const template = byId('examples');
  window.__s11Step = 'report-render';
  template.value = 'report';
  template.dispatchEvent(new Event('change', { bubbles: true }));
  await wait(async () => {
    const session = await fetch('/api/session').then((response) => response.json());
    return !byId('render').disabled && session.revision > sessionBefore.revision
      && !byId('openPdf').classList.contains('disabled') && document.querySelector('#pages canvas');
  });
  const canvas = document.querySelector('#pages canvas');
  const initialNonBlank = nonBlank(canvas);
  const initialCanvas = canvas;
  const initialHeader = rect(document.querySelector('.app-bar'));
  const initialRender = rect(byId('render'));
  const initialViewer = rect(byId('viewer'));
  click('editorTabStyles');
  await new Promise((done) => setTimeout(done, 80));
  click('editorTabData');
  await new Promise((done) => setTimeout(done, 80));
  click('editorTabOptions');
  await new Promise((done) => setTimeout(done, 80));
  click('editorTabHtml');
  await new Promise((done) => setTimeout(done, 80));
  const tabsCanvasSame = document.querySelector('#pages canvas') === initialCanvas;
  const tabsCanvasNonBlank = nonBlank(document.querySelector('#pages canvas'));
  const tabsHeaderStable = sameRect(initialHeader, rect(document.querySelector('.app-bar')));
  const tabsRenderStable = sameRect(initialRender, rect(byId('render')));
  const tabsStable = tabsCanvasNonBlank && tabsHeaderStable && tabsRenderStable;
  const fitResults = {};
  for (const id of ['fitWidth', 'fitPageHeight', 'fitAllPages']) {
    const started = performance.now();
    click(id);
    await wait(() => performance.now() - started < 250 || document.querySelector('#pages canvas'));
    fitResults[id] = rect(document.querySelector('#pages canvas'));
  }
  let zoomIn = 0;
  while (!byId('zoomIn').disabled && zoomIn < 30) {
    click('zoomIn');
    zoomIn++;
  }
  const zoomMaxBounded = byId('zoomIn').disabled;
  let zoomOut = 0;
  while (!byId('zoomOut').disabled && zoomOut < 40) {
    click('zoomOut');
    zoomOut++;
  }
  const zoomMinBounded = byId('fitAllPages').disabled === false && zoomOut > 0;
  const fitBounded = Object.values(fitResults).every((box) => box[2] > 0 && box[3] > 0)
    && new Set(Object.values(fitResults).map((box) => Math.round(box[2]) + ':' + Math.round(box[3]))).size > 1
    && nonBlank(document.querySelector('#pages canvas'));
  const measuresBefore = [...document.querySelectorAll('#measures tr')].map((row) => row.textContent);
  const html = byId('html');
  html.value += '\\n<!-- S11 draft retained -->';
  html.dispatchEvent(new Event('input', { bubbles: true }));
  window.__s11Step = 'draft-measurements';
  await wait(() => /Previous|anterior/i.test(byId('measurementState').textContent));
  const draftKeepsMeasurements = measuresBefore.length > 2
    && measuresBefore.join('|') === [...document.querySelectorAll('#measures tr')].map((row) => row.textContent).join('|');
  const templateRevision = (await fetch('/api/session').then((response) => response.json())).revision;
  window.__s11Step = 'recipe-render';
  template.value = 'recipe';
  template.dispatchEvent(new Event('change', { bubbles: true }));
  await wait(async () => {
    const session = await fetch('/api/session').then((response) => response.json());
    return session.revision > templateRevision && !byId('render').disabled
      && byId('html').value.includes('class="recipe"') && nonBlank(document.querySelector('#pages canvas'));
  });
  const finalSession = await fetch('/api/session').then((response) => response.json());
  const inline = new Uint8Array(await fetch('/api/pdf').then((response) => response.arrayBuffer()));
  const download = new Uint8Array(await fetch('/api/pdf?download=1').then((response) => response.arrayBuffer()));
  const exactBytes = inline.length === download.length && inline.every((byte, index) => byte === download[index]);
  const removedDelivery = !byId('save') && !byId('saveDialog') && !byId('editorTabExport') && !document.querySelector('.sdk-example');
  const noOverflow = document.body.scrollWidth <= innerWidth;
  const finalCanvas = document.querySelector('#pages canvas');
  const finalNonBlank = nonBlank(finalCanvas);
  const finalHeaderStable = sameRect(initialHeader, rect(document.querySelector('.app-bar')));
  const finalRenderStable = sameRect(initialRender, rect(byId('render')));
  const finalViewerStable = sameRect(initialViewer, rect(byId('viewer')));
  return {
    initialNonBlank,
    tabsStable,
    tabsCanvasSame,
    tabsCanvasNonBlank,
    tabsHeaderStable,
    tabsRenderStable,
    fitBounded,
    zoomMaxBounded,
    zoomMinBounded,
    draftKeepsMeasurements,
    exactBytes,
    removedDelivery,
    noOverflow,
    finalNonBlank,
    finalHeaderStable,
    finalRenderStable,
    finalViewerStable,
    revision: finalSession.revision,
    pages: finalSession.info.pages,
  };
})()`;

beforeAll(async () => {
	if (!existsSync(ENGINE)) {
		const provision = spawnSync('bun', [join(ROOT, 'tools/scripts/engine/fetch-engine.script.ts')], { cwd: ROOT, stdio: 'inherit', timeout: 180_000 });
		if (provision.status !== 0) throw new Error('engine fetch failed');
	}
}, 200_000);

afterAll(() => {
	const processList = spawnSync('pgrep', ['-af', 'chrome-headless-shell'], { encoding: 'utf8' });
	const ownRoot = join(ROOT, '.cache/yampdf/engine/chrome-headless-shell');
	const ownProcesses = (processList.stdout ?? '').split('\n').filter((line) => line.includes(ownRoot));
	expect(ownProcesses).toEqual([]);
});

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
	test(`${width}px final PDF remains nonblank through tabs, templates, reload and hot reload`, async () => {
		const server = await createPreviewServer({ port: 0 });
		let browser: BrowserHarness | null = null;
		const originalStyle = statSync(STYLE_PATH);
		try {
			browser = await openBrowser(server.url, width, height);
			const result = await evaluateEventually(browser.client, INITIAL_SCENARIO, 60_000) as Record<string, unknown>;
			expect(result).toMatchObject({
				initialNonBlank: true,
				tabsStable: true,
				fitBounded: true,
				zoomMaxBounded: true,
				zoomMinBounded: true,
				draftKeepsMeasurements: true,
				exactBytes: true,
				removedDelivery: true,
				noOverflow: true,
				finalNonBlank: true,
				finalHeaderStable: true,
				finalRenderStable: true,
				finalViewerStable: true,
			});
			expect(Number(result.pages)).toBeGreaterThan(0);
			const revision = Number(result.revision);
			await evaluateEventually(browser.client, `location.reload(); true`, 5_000);
			const reloaded = await evaluateEventually(browser.client, `(() => {
				const canvas = document.querySelector('#pages canvas');
				return document.readyState === 'complete' && canvas && !document.getElementById('openPdf').classList.contains('disabled') ? true : null;
			})()`, 30_000);
			expect(reloaded).toBe(true);
			const reloadState = await browser.client.evaluate(`(async () => {
				const session = await fetch('/api/session').then((response) => response.json());
				const canvas = document.querySelector('#pages canvas');
				const data = canvas.getContext('2d').getImageData(0, 0, Math.min(120, canvas.width), Math.min(120, canvas.height)).data;
				let nonBlank = false;
				for (let index = 0; !nonBlank && index < data.length; index += 40) nonBlank = data[index] < 248 || data[index + 1] < 248 || data[index + 2] < 248;
				return { revision: session.revision, nonBlank, hasPdf: session.hasPdf };
			})()` ) as { revision: number; nonBlank: boolean; hasPdf: boolean };
			expect(reloadState).toEqual({ revision, nonBlank: true, hasPdf: true });
			await browser.client.evaluate(`window.__s11HotReloadMarker = 'before-hot-reload'; const input = document.getElementById('html'); input.value += '\\n<!-- hot reload draft retained -->'; input.dispatchEvent(new Event('input', { bubbles: true }));`);
			utimesSync(STYLE_PATH, originalStyle.atime, new Date(originalStyle.mtimeMs + 1000));
			await evaluateEventually(browser.client, `window.__s11HotReloadMarker === undefined && document.readyState === 'complete'
				&& document.getElementById('html').value.includes('hot reload draft retained')
				&& document.querySelector('#pages canvas')
				&& !document.getElementById('openPdf').classList.contains('disabled') ? true : null`, 30_000);
			const hotReloadState = await browser.client.evaluate(`(async () => {
				const session = await fetch('/api/session').then((response) => response.json());
				const canvas = document.querySelector('#pages canvas');
				const pixels = canvas.getContext('2d').getImageData(0, 0, Math.min(120, canvas.width), Math.min(120, canvas.height)).data;
				let nonBlank = false;
				for (let index = 0; !nonBlank && index < pixels.length; index += 40) nonBlank = pixels[index] < 248 || pixels[index + 1] < 248 || pixels[index + 2] < 248;
				return { draft: document.getElementById('html').value.includes('hot reload draft retained'), nonBlank, revision: session.revision };
			})()` ) as { draft: boolean; nonBlank: boolean; revision: number };
			expect(hotReloadState).toEqual({ draft: true, nonBlank: true, revision });
		} finally {
			utimesSync(STYLE_PATH, originalStyle.atime, originalStyle.mtime);
			await browser?.close();
			server.stop();
		}
	}, 180_000);
}

test('server-down state remains an optional preview-host error and recovers without a reload', async () => {
	let server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	const port = server.port;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		await evaluateEventually(browser.client, `document.readyState === 'complete' && document.getElementById('examples') ? true : null`);
		await evaluateEventually(browser.client, `(() => {
			const selector = document.getElementById('examples');
			selector.value = 'invoice';
			selector.dispatchEvent(new Event('change', { bubbles: true }));
			return true;
		})()`, 5_000);
		await evaluateEventually(browser.client, `!document.getElementById('render').disabled && !document.getElementById('openPdf').classList.contains('disabled') ? true : null`, 30_000);
		await browser.client.evaluate(`window.__s11RecoveryToken = 'same-document'; const html = document.getElementById('html'); html.value = '<main>Recovered draft</main>'; html.dispatchEvent(new Event('input', { bubbles: true }));`);
		server.stop();
		await evaluateEventually(browser.client, `document.getElementById('health').classList.contains('down') && /preview server|servidor/i.test(document.getElementById('healthText').textContent) ? true : null`, 20_000);
		const downState = await browser.client.evaluate(`({ token: window.__s11RecoveryToken, draft: document.getElementById('html').value, exports: !document.getElementById('openPdf').classList.contains('disabled') })`);
		expect(downState).toEqual({ token: 'same-document', draft: '<main>Recovered draft</main>', exports: true });
		server = await createPreviewServer({ port });
		await browser.client.evaluate(`document.getElementById('render').click()`);
		await evaluateEventually(browser.client, `!document.getElementById('render').disabled && !document.getElementById('openPdf').classList.contains('disabled') ? true : null`, 30_000);
		const recovered = await browser.client.evaluate(`(async () => {
			const session = await fetch('/api/session').then((response) => response.json());
			const canvas = document.querySelector('#pages canvas');
			const data = canvas.getContext('2d').getImageData(0, 0, Math.min(120, canvas.width), Math.min(120, canvas.height)).data;
			let nonBlank = false;
			for (let index = 0; !nonBlank && index < data.length; index += 40) nonBlank = data[index] < 248 || data[index + 1] < 248 || data[index + 2] < 248;
			return { token: window.__s11RecoveryToken, draft: document.getElementById('html').value, revision: session.revision, hasPdf: session.hasPdf, nonBlank };
		})()` ) as { token: string; draft: string; revision: number; hasPdf: boolean; nonBlank: boolean };
		expect(recovered).toMatchObject({ token: 'same-document', draft: '<main>Recovered draft</main>', hasPdf: true, nonBlank: true });
		expect(recovered.revision).toBeGreaterThan(0);
	} finally {
		await browser?.close();
		server.stop();
	}
}, 120_000);
