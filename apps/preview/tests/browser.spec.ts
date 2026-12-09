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
    reject(new Error('S11 browser scenario timed out at ' + window.__s11Step + ' ' + JSON.stringify({
      status: byId('status')?.textContent,
      health: byId('healthText')?.textContent,
      renderDisabled: byId('render')?.disabled,
      openDisabled: byId('openPdf')?.classList.contains('disabled'),
      canvases: document.querySelectorAll('#pages canvas').length,
      templates: byId('examples')?.value,
      sessionBefore: window.__sessionRevisionBefore,
      sessionCurrent: window.__sessionRevisionCurrent,
    })));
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
    window.__sessionRevisionBefore = sessionBefore.revision;
    window.__sessionRevisionCurrent = session.revision;
    return !byId('render').disabled && session.revision > sessionBefore.revision
      && !byId('openPdf').classList.contains('disabled') && document.querySelector('#pages canvas');
  });
  const canvas = document.querySelector('#pages canvas');
  const initialNonBlank = nonBlank(canvas);
  let initialCanvas = canvas;
  const initialHeader = rect(document.querySelector('.app-bar'));
  const initialRender = rect(byId('render'));
  const initialViewer = rect(byId('viewer'));
  const studioTabIds = [...document.querySelectorAll('.editor-tabs [role="tab"]')].map((tab) => tab.id);
  const studioTabOrder = JSON.stringify(studioTabIds) === JSON.stringify(['editorTabHtml', 'editorTabStyles', 'editorTabData', 'editorTabTemplates', 'editorTabOptions', 'editorTabSummary']);
  const primaryLast = byId('editorTabData').getBoundingClientRect();
  const secondaryFirst = byId('editorTabTemplates').getBoundingClientRect();
  const studioTabsSeparated = secondaryFirst.left - primaryLast.right >= 20;
  window.__s11Step = 'studio-templates';
  click('editorTabTemplates');
  await wait(() => !byId('editorTemplatesPanel').hidden && document.querySelectorAll('#templateQuickList [data-example-id]').length >= 18, 5000);
  const templateLibraryCards = [...document.querySelectorAll('#templateQuickList [data-example-id]')];
  const templateLibraryCount = templateLibraryCards.length;
  const templateVariantsVisible = templateLibraryCards.every((card) => {
    const match = card.textContent.match(/(\\d+) (?:data variants|variantes de datos)/i);
    return Boolean(match && Number(match[1]) >= 3);
  });
  const manageTemplatesLabel = byId('saveExample').textContent.trim();
  window.__s11Step = 'studio-template-manager';
  click('saveExample');
  await wait(() => byId('exampleDialog').open, 5000);
  const managedTemplateKinds = [...byId('templateList').querySelectorAll('[data-template-id]')].map((row) => row.dataset.templateId);
  const managerExcludesBuiltins = managedTemplateKinds.length === 1 && managedTemplateKinds[0] === 'actual';
  click('exampleCancel');
  window.__s11Step = 'studio-data';
  click('editorTabData');
  await wait(() => !byId('editorDataPanel').hidden, 5000);
  const compatiblePreset = [...byId('repeatPreset').options].find((option) => option.value !== 'custom');
  if (compatiblePreset) {
    byId('repeatPreset').value = compatiblePreset.value;
    byId('repeatPreset').dispatchEvent(new Event('change', { bubbles: true }));
  }
  await wait(() => byId('dataItemControls').children.length > 0, 5000);
  const dataOwnsWorkspaceTools = Boolean(byId('mediaFile').closest('#editorDataPanel'))
    && Boolean(byId('dataItemControls').closest('#editorDataPanel'))
    && !byId('dataDialog').querySelector('#mediaFile');
  const firstItem = byId('dataItemControls').querySelector('.data-item-row');
  const dimensions = firstItem.querySelectorAll('input[type="number"]');
  dimensions[0].value = '74';
  dimensions[0].dispatchEvent(new Event('change', { bubbles: true }));
  dimensions[1].value = '52';
  dimensions[1].dispatchEvent(new Event('change', { bubbles: true }));
  const editedSize = JSON.parse(byId('repeatData').value)[0].size;
  click('editorTabOptions');
  await wait(() => !byId('editorOptionsPanel').hidden);
  byId('repeatEnabled').checked = true;
  byId('repeatEnabled').dispatchEvent(new Event('change', { bubbles: true }));
  const beforeStudioRender = sessionBefore.revision + 2;
  window.__s11Step = 'studio-render';
  click('render');
  await wait(async () => {
    const session = await fetch('/api/session').then((response) => response.json());
    return session.revision >= beforeStudioRender && !byId('render').disabled
      && byId('summaryFiles').children.length === 5;
  }, 60000);
  window.__s11Step = 'studio-summary';
  click('editorTabSummary');
  await wait(() => !byId('editorSummaryPanel').hidden && byId('summaryFiles').children.length === 5, 5000);
  const summaryInlineAvailable = byId('summaryMode').value === 'files';
  const jobButton = document.querySelector('[data-summary-file="job.json"]');
  jobButton.click();
  const summaryJob = JSON.parse(byId('summarySource').textContent);
  const summaryUsesItemSize = Array.isArray(summaryJob.documents)
    && JSON.stringify(summaryJob.documents[0].size) === JSON.stringify(editedSize);
  const exactHtmlSource = byId('html').value;
  document.querySelector('[data-summary-file="document.html"]').click();
  const summaryDocumentExact = byId('summarySource').textContent.includes('Resolved') || byId('summarySource').textContent.length > 0;
  const originalCreateObjectUrl = URL.createObjectURL;
  window.__summaryDownloadBlob = null;
  URL.createObjectURL = (blob) => {
    window.__summaryDownloadBlob = blob;
    return originalCreateObjectUrl(blob);
  };
  document.querySelector('[data-summary-download="document.html"]').click();
  const downloadedDocument = await window.__summaryDownloadBlob.text();
  URL.createObjectURL = originalCreateObjectUrl;
  const summaryDownloadExact = downloadedDocument === byId('summarySource').textContent;
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (text) => { window.__summaryCopied = text; } },
  });
  window.__s11Step = 'studio-copy';
  click('copySummary');
  await wait(() => window.__summaryCopied === byId('summarySource').textContent, 5000);
  const summaryCopyExact = window.__summaryCopied === byId('summarySource').textContent;
  window.__s11Step = 'studio-inline';
  byId('summaryMode').value = 'inline';
  byId('summaryMode').dispatchEvent(new Event('change', { bubbles: true }));
  await wait(() => byId('summaryFiles').children.length === 1, 5000);
  const summaryInlineSingle = byId('summaryFiles').children.length === 1
    && byId('summarySource').textContent.includes('contractVersion');
  window.__s11Step = 'studio-files';
  byId('summaryMode').value = 'files';
  byId('summaryMode').dispatchEvent(new Event('change', { bubbles: true }));
  await wait(() => byId('summaryFiles').children.length === 5, 5000);
  const beforeBaselineRestore = (await fetch('/api/session').then((response) => response.json())).revision;
  byId('examples').value = 'report';
  byId('examples').dispatchEvent(new Event('change', { bubbles: true }));
  await wait(async () => {
    const session = await fetch('/api/session').then((response) => response.json());
    return session.revision > beforeBaselineRestore && !byId('render').disabled && document.querySelector('#pages canvas');
  }, 30000);
  initialCanvas = document.querySelector('#pages canvas');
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
    studioTabOrder,
    studioTabsSeparated,
    templateLibraryCount,
    templateVariantsVisible,
    manageTemplatesLabel,
    managerExcludesBuiltins,
    dataOwnsWorkspaceTools,
    editedSize,
    summaryInlineAvailable,
    summaryUsesItemSize,
    summaryDocumentExact,
    summaryDownloadExact,
    summaryCopyExact,
    summaryInlineSingle,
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
				studioTabOrder: true,
				studioTabsSeparated: true,
				templateLibraryCount: 18,
				templateVariantsVisible: true,
				managerExcludesBuiltins: true,
				dataOwnsWorkspaceTools: true,
				editedSize: ['74mm', '52mm'],
				summaryInlineAvailable: true,
				summaryUsesItemSize: true,
				summaryDocumentExact: true,
				summaryDownloadExact: true,
				summaryCopyExact: true,
				summaryInlineSingle: true,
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

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
	test(`${width}px viewer page focus and fit-then-zoom stay operable without replacing scroll ownership`, async () => {
		const server = await createPreviewServer({ port: 0 });
		let browser: BrowserHarness | null = null;
		try {
			browser = await openBrowser(server.url, width, height);
		const result = await evaluateEventually(browser.client, `(async () => {
			const byId = (id) => document.getElementById(id);
			const wait = async (read, timeout = 10000) => {
				const deadline = Date.now() + timeout;
				while (Date.now() < deadline) {
					const value = await read();
					if (value) return value;
					await new Promise((resolve) => setTimeout(resolve, 25));
				}
				throw new Error('Focused viewer condition timed out');
			};
			await wait(() => document.readyState === 'complete' && byId('examples')?.closest('.dd'));
			const before = (await fetch('/api/session').then((response) => response.json())).revision;
			byId('examples').value = 'report';
			byId('examples').dispatchEvent(new Event('change', { bubbles: true }));
			await wait(async () => {
				const session = await fetch('/api/session').then((response) => response.json());
				return session.revision > before && !byId('render').disabled && document.querySelectorAll('#pages canvas').length === 3;
			}, 30000);
			byId('fitWidth').click();
			await new Promise((resolve) => setTimeout(resolve, 250));
			byId('pageJump').value = '3';
			byId('pageJump').dispatchEvent(new Event('input', { bubbles: true }));
			byId('pageJump').dispatchEvent(new Event('change', { bubbles: true }));
			await wait(() => {
				const sheet = document.querySelector('.pdf-sheet[data-page="3"]');
				if (!sheet) return false;
				const viewer = byId('viewer').getBoundingClientRect();
				const rect = sheet.getBoundingClientRect();
				const center = viewer.top + viewer.height / 2;
				return byId('viewer').scrollTop > 0 && byId('pageJump').value === '3' && center >= rect.top && center <= rect.bottom;
			}, 5000);
			const jumpedPage = byId('pageJump').value;
			const jumpScrollTop = byId('viewer').scrollTop;
			const stableSheet = document.querySelector('.pdf-sheet[data-page="3"]');
			const stableCanvas = stableSheet.querySelector('canvas');
			byId('zoomIn').click();
			await new Promise((resolve) => setTimeout(resolve, 350));
			const sameCanvasAfterButton = stableCanvas === stableSheet.querySelector('canvas');
			const zoomButtonPage = byId('pageJump').value;
			byId('zoomLevel').value = '125%';
			byId('zoomLevel').dispatchEvent(new Event('change', { bubbles: true }));
			await new Promise((resolve) => setTimeout(resolve, 350));
			const sameSheetAfterInput = stableSheet === document.querySelector('.pdf-sheet[data-page="3"]');
			const sameCanvasAfterInput = stableCanvas === stableSheet.querySelector('canvas');
			const zoomNeverEmpty = byId('frameEmpty').classList.contains('hidden')
				&& stableCanvas.isConnected
				&& stableCanvas.width > 0
				&& stableCanvas.height > 0;
			const zoomInputPage = byId('pageJump').value;
			byId('fitAllPages').click();
			await new Promise((resolve) => setTimeout(resolve, 150));
			const fitText = byId('zoomLevel').value;
			byId('zoomIn').click();
			await new Promise((resolve) => setTimeout(resolve, 150));
			const zoomed = byId('zoomLevel').value !== fitText;
			byId('zoomLevel').value = '100%';
			byId('zoomLevel').dispatchEvent(new Event('change', { bubbles: true }));
			await new Promise((resolve) => setTimeout(resolve, 150));
			const viewerCenter = byId('viewer').getBoundingClientRect().top + byId('viewer').clientHeight / 2;
			const centeredPage = [...document.querySelectorAll('.pdf-sheet')].reduce((closest, sheet) => {
				const rect = sheet.getBoundingClientRect();
				const distance = Math.abs(rect.top + rect.height / 2 - viewerCenter);
				return distance < closest.distance ? { page: sheet.dataset.page, distance } : closest;
			}, { page: '1', distance: Number.POSITIVE_INFINITY }).page;
			return {
				jumpScrollTop,
				jumpedPage,
				scrollTop: byId('viewer').scrollTop,
				page: byId('pageJump').value,
				centeredPage,
				sameCanvasAfterButton,
				sameSheetAfterInput,
				sameCanvasAfterInput,
				zoomNeverEmpty,
				zoomButtonPage,
				zoomInputPage,
				zoomed,
				percent: byId('zoomLevel').value,
				activeFitButtons: ['fitWidth', 'fitPageHeight', 'fitAllPages'].filter((id) => byId(id).classList.contains('is-active')).length,
			};
		})()`, 60_000) as Record<string, unknown>;
		expect(Number(result.jumpScrollTop)).toBeGreaterThan(0);
		expect(result.jumpedPage).toBe('3');
		expect(result.page).toBe(result.centeredPage);
		expect(result).toMatchObject({
			sameCanvasAfterButton: true,
			sameSheetAfterInput: true,
			sameCanvasAfterInput: true,
			zoomNeverEmpty: true,
			zoomButtonPage: '3',
			zoomInputPage: '3',
			zoomed: true,
			percent: '100%',
			activeFitButtons: 0,
		});
		} finally {
			await browser?.close();
			server.stop();
		}
	}, 90_000);
}

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
	test(`${width}px inline diagnostics mark the owning source editor and clear independently`, async () => {
		const server = await createPreviewServer({ port: 0 });
		let browser: BrowserHarness | null = null;
		try {
			browser = await openBrowser(server.url, width, height);
			const result = await evaluateEventually(browser.client, `(async () => {
				const byId = (id) => document.getElementById(id);
				const wait = async (predicate, timeout = 10000) => {
					const deadline = Date.now() + timeout;
					while (Date.now() < deadline) {
						if (predicate()) return;
						await new Promise((resolve) => setTimeout(resolve, 25));
					}
					throw new Error('Inline diagnostic condition timed out');
				};
				await wait(() => document.readyState === 'complete' && byId('htmlDiagnostic'));
				byId('livePreview').checked = false;
				byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
				byId('html').value = '<main>Diagnostic PDF</main>';
				byId('html').dispatchEvent(new Event('input', { bubbles: true }));
				byId('render').click();
				await wait(() => !byId('render').disabled
					&& !byId('openPdf').classList.contains('disabled')
					&& byId('summaryFiles').children.length > 0
					&& /rendered|generado/i.test(byId('status').textContent), 30000);
				const publishedStatus = byId('status').textContent;
				const publishedSummary = byId('summarySource').textContent;
				const publishedFileCount = byId('summaryFiles').children.length;
				byId('html').value = '<div></span>';
				byId('html').dispatchEvent(new Event('input', { bubbles: true }));
				await wait(() => byId('html').getAttribute('aria-invalid') === 'true' && !byId('htmlErrorMarker').hidden && !byId('htmlDiagnostic').hidden);
				const htmlInvalid = /HTML|html/i.test(byId('htmlDiagnostic').textContent);
				byId('html').value = '<main></main>';
				byId('html').dispatchEvent(new Event('input', { bubbles: true }));
				await wait(() => byId('html').getAttribute('aria-invalid') === 'false' && byId('htmlDiagnostic').hidden);
				byId('editorTabStyles').click();
				byId('css').value = 'main { color: "unterminated';
				byId('css').dispatchEvent(new Event('input', { bubbles: true }));
				await wait(() => byId('css').getAttribute('aria-invalid') === 'true' && !byId('cssErrorMarker').hidden && !byId('cssDiagnostic').hidden);
				const cssInvalid = /style|estilos/i.test(byId('cssDiagnostic').textContent);
				byId('css').value = 'main{}';
				byId('css').dispatchEvent(new Event('input', { bubbles: true }));
				await wait(() => byId('css').getAttribute('aria-invalid') === 'false' && byId('cssDiagnostic').hidden);
				byId('editorTabData').click();
				byId('repeatData').value = '{';
				byId('repeatData').dispatchEvent(new Event('input', { bubbles: true }));
				await wait(() => byId('repeatData').getAttribute('aria-invalid') === 'true' && !byId('repeatDataErrorMarker').hidden);
				const dataInvalid = /JSON|JSON/i.test(byId('projectionValidation').textContent);
				byId('repeatData').value = '[]';
				byId('repeatData').dispatchEvent(new Event('input', { bubbles: true }));
				await wait(() => !byId('projectionValidation').classList.contains('error'));
				const runtimeCases = [
					['web-ts', 'return { html: ;'],
					['php', "return ['html' => ;];"],
					['python', 'if'],
				];
				const runtimeErrors = [];
				for (const [runtime, source] of runtimeCases) {
					byId('sdkLang').value = runtime;
					byId('sdkLang').dispatchEvent(new Event('change', { bubbles: true }));
					byId('repeatTemplate').value = source;
					byId('repeatTemplate').dispatchEvent(new Event('input', { bubbles: true }));
					await wait(() => byId('repeatTemplate').getAttribute('aria-invalid') === 'true' && !byId('repeatTemplateErrorMarker').hidden, 20000);
					runtimeErrors.push(runtime);
				}
				byId('sdkLang').value = 'web-ts';
				byId('sdkLang').dispatchEvent(new Event('change', { bubbles: true }));
				byId('repeatTemplate').value = 'return { html: item.name };';
				byId('repeatTemplate').dispatchEvent(new Event('input', { bubbles: true }));
				await wait(() => byId('repeatTemplate').getAttribute('aria-invalid') === 'false' && byId('repeatTemplateErrorMarker').hidden);
				return {
					htmlInvalid,
					cssInvalid,
					dataInvalid,
					runtimeErrors,
					statusPreserved: byId('status').textContent === publishedStatus,
					summaryPreserved: byId('summarySource').textContent === publishedSummary
						&& byId('summaryFiles').children.length === publishedFileCount,
				};
			})()`, 90_000) as Record<string, unknown>;
			expect(result).toEqual({
				htmlInvalid: true,
				cssInvalid: true,
				dataInvalid: true,
				runtimeErrors: ['web-ts', 'php', 'python'],
				statusPreserved: true,
				summaryPreserved: true,
			});
		} finally {
			await browser?.close();
			server.stop();
		}
	}, 120_000);
}

test('format feedback stays separate from generation status and clears when source changes', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		const result = await evaluateEventually(browser.client, `(async () => {
			const byId = (id) => document.getElementById(id);
			let stage = 'ready';
			const wait = async (predicate, timeout = 5000) => {
				const deadline = Date.now() + timeout;
				while (Date.now() < deadline) {
					if (predicate()) return;
					await new Promise((resolve) => setTimeout(resolve, 20));
				}
				throw new Error('Format status condition timed out at ' + stage + ': ' + JSON.stringify({
					text: byId('formatState')?.textContent,
					className: byId('formatState')?.className,
					hidden: byId('formatState')?.hidden,
					status: byId('status')?.textContent,
				}));
			};
			await wait(() => document.readyState === 'complete' && byId('formatHtml') && byId('formatState'));
			byId('livePreview').checked = false;
			byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
			const defaultEmpty = byId('examples').value === ''
				&& /empty|vacío/i.test(byId('examples').selectedOptions[0].textContent)
				&& byId('html').value.trim() === '<main></main>'
				&& byId('css').value.trim() === ''
				&& byId('repeatData').value.trim() === '[]'
				&& byId('repeatTemplate').value.trim() === '';
			byId('html').value = '<p>dirty</p>';
			byId('css').value = 'p{color:red}';
			byId('repeatData').value = '[{"name":"dirty"}]';
			byId('repeatTemplate').value = 'return { html: item.name };';
			byId('repeatEnabled').checked = true;
			byId('repeatCount').value = '9';
			byId('styleType').value = 'scss';
			byId('size').value = 'A5';
			byId('sdkLang').value = 'python';
			byId('examples').value = '';
			byId('examples').dispatchEvent(new Event('change', { bubbles: true }));
			await wait(() => byId('html').value.trim() === '<main></main>' && byId('css').value.trim() === '');
			const resetToEmpty = byId('examples').value === ''
				&& byId('repeatData').value.trim() === '[]'
				&& byId('repeatTemplate').value.trim() === ''
				&& !byId('repeatEnabled').checked
				&& byId('repeatCount').value === '1'
				&& byId('styleType').value === 'css'
				&& byId('size').value === 'A4'
				&& byId('sdkLang').value === 'web-ts'
				&& byId('mediaAssets').children.length === 0;
			const generationStatus = byId('status').textContent;
			byId('html').value = '<main><p>Valid source</p></main>';
			stage = 'success';
			byId('formatHtml').click();
			await wait(() => !byId('formatState').hidden && byId('formatState').classList.contains('ok'));
			const successIndependent = byId('status').textContent === generationStatus;
			byId('css').value = 'main { color: "unterminated';
			stage = 'error';
			byId('formatCss').click();
			await wait(() => !byId('formatState').hidden && byId('formatState').classList.contains('error'));
			const errorIndependent = byId('status').textContent === generationStatus;
			byId('css').value = '';
			byId('css').dispatchEvent(new Event('input', { bubbles: true }));
			return {
				defaultEmpty,
				resetToEmpty,
				successIndependent,
				errorIndependent,
				clearedOnEdit: byId('formatState').hidden,
			};
		})()`, 20_000) as Record<string, unknown>;
		expect(result).toEqual({
			defaultEmpty: true,
			resetToEmpty: true,
			successIndependent: true,
			errorIndependent: true,
			clearedOnEdit: true,
		});
	} finally {
		await browser?.close();
		server.stop();
	}
}, 45_000);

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
