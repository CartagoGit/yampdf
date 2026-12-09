import { afterEach, describe, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';
import { parseTemplateArchive } from '../src/client/examples.ui.ts';
import {
	MAX_PDF_RASTER_PIXELS_PER_PAGE,
	MAX_PDF_RASTER_PIXELS_TOTAL,
	NATIVE_PDF_CSS_SCALE,
	boundPdfRasterScales,
	calculatePdfScaleAtZoom,
} from '../src/client/pdfview.ui.ts';

const app = readFileSync(join(import.meta.dir, '../src/client/app.ui.tsx'), 'utf8');
let server: PreviewServer | null = null;
afterEach(() => {
	server?.stop();
	server = null;
});

const root = join(import.meta.dir, '../../..');
const engine = join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');

interface CdpReply {
	id?: number;
	result?: { result?: { value?: unknown }; exceptionDetails?: { text?: string; exception?: { description?: string } } };
}

class PerformanceCdp {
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
			request.resolve(message.result);
		});
	}

	async ready(): Promise<void> {
		if (this.socket.readyState === WebSocket.OPEN) return;
		await new Promise<void>((resolve, reject) => {
			this.socket.addEventListener('open', () => resolve(), { once: true });
			this.socket.addEventListener('error', () => reject(new Error('CDP WebSocket failed')), { once: true });
		});
	}

	async evaluate(expression: string): Promise<unknown> {
		const id = this.nextId++;
		const result = await new Promise<CdpReply['result']>((resolve, reject) => {
			const timer = setTimeout(() => {
				this.pending.delete(id);
				reject(new Error('CDP evaluation timed out'));
			}, 90_000);
			this.pending.set(id, { resolve, reject, timer });
			this.socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
		});
		if (result?.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text ?? 'Browser evaluation failed');
		return result?.result?.value;
	}

	close(): void { this.socket.close(); }
}

async function waitFor<T>(read: () => Promise<T | null>, timeout = 30_000): Promise<T> {
	const deadline = Date.now() + timeout;
	let last: unknown;
	while (Date.now() < deadline) {
		try {
			const value = await read();
			if (value !== null) return value;
		} catch (error) { last = error; }
		await new Promise((resolve) => setTimeout(resolve, 25));
	}
	throw new Error(`Browser condition timed out: ${String(last ?? '')}`);
}

async function openPerformanceBrowser(url: string): Promise<{ client: PerformanceCdp; process: ReturnType<typeof Bun.spawn>; profile: string }> {
	if (!existsSync(engine)) {
		const provision = spawnSync('bun', [join(root, 'tools/scripts/engine/fetch-engine.script.ts')], { cwd: root, stdio: 'inherit', timeout: 180_000 });
		if (provision.status !== 0) throw new Error('engine fetch failed');
	}
	const profile = mkdtempSync(join(root, '.cache/yampdf/performance-browser-'));
	const debugPort = 43000 + Math.floor(Math.random() * 1000);
	const process = Bun.spawn([
		engine,
		'--headless',
		'--no-sandbox',
		'--disable-dev-shm-usage',
		`--remote-debugging-port=${debugPort}`,
		`--window-size=1440,900`,
		`--user-data-dir=${profile}`,
		url,
	], { stdout: 'ignore', stderr: 'ignore' });
	const target = await waitFor(async () => {
		try {
			const pages = await fetch(`http://127.0.0.1:${debugPort}/json/list`).then((response) => response.json()) as { type: string; url: string; webSocketDebuggerUrl: string }[];
			return pages.find((page) => page.type === 'page' && page.url.startsWith(url))?.webSocketDebuggerUrl ?? null;
		} catch { return null; }
	});
	const client = new PerformanceCdp(new WebSocket(target));
	await client.ready();
	return { client, process, profile };
}

describe('2000-page preview performance truth', () => {
	test('template archives preserve 2000 and clamp values above the canonical limit', () => {
		const archive = (repeatCount: number) => JSON.stringify({ templates: [{
			name: { en: 'Large repeat', es: 'Repetición grande' },
			html: '<main>large</main>',
			css: '@page{size:20mm 12mm}',
			size: 'css',
			repeatCount,
		}] });
		expect(parseTemplateArchive(archive(2000))[0]!.repeatCount).toBe(2000);
		expect(parseTemplateArchive(archive(2001))[0]!.repeatCount).toBe(2000);
	});

	test('the viewer renders a bounded page window instead of every PDF page', () => {
		expect(app).toContain('renderPdfPageWindow');
		expect(app).toContain('visiblePageNumbers');
		expect(app).not.toContain('renderPdfToCanvases(');
	});

	test('800 percent zoom keeps CSS scale truthful inside the intrinsic pixel budget', () => {
		const bounds = Array.from({ length: 9 }, () => ({ width: 612, height: 792 }));
		const layoutScale = calculatePdfScaleAtZoom(bounds[0]!, 8);
		const raster = boundPdfRasterScales(bounds, bounds.map(() => layoutScale));
		const pixels = raster.map((scale, index) => bounds[index]!.width * bounds[index]!.height * scale * scale);
		expect(layoutScale).toBeCloseTo(NATIVE_PDF_CSS_SCALE * 8, 12);
		expect(pixels.every((count) => count <= MAX_PDF_RASTER_PIXELS_PER_PAGE)).toBe(true);
		expect(pixels.reduce((sum, count) => sum + count, 0)).toBeLessThanOrEqual(MAX_PDF_RASTER_PIXELS_TOTAL + 1);
	});

	test('the committed session stores the exact job and optimized generation metadata', async () => {
		server = await createPreviewServer({ port: 0 });
		const job = {
			contractVersion: 0,
			operation: 'repeat',
			html: '<main>one source render</main>',
			styles: [{ type: 'css', content: '@page{size:40mm 30mm;margin:0}main{font:8pt sans-serif}' }],
			size: ['40mm', '30mm'],
			repeat: { count: 3 },
			repeatOrder: 'sequential',
		};
		const staged = await fetch(`${server.url}/api/render?staged=1`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify(job),
		});
		const stagedError = staged.status === 200 ? '' : await staged.clone().text();
		expect(staged.status, stagedError).toBe(200);
		const token = staged.headers.get('x-yampdf-staged-token');
		expect(token).toBeTruthy();
		const pdf = Buffer.from(await staged.arrayBuffer());
		const committed = await fetch(`${server.url}/api/session/commit`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ token }),
		});
		expect(committed.status).toBe(200);
		const session = await fetch(`${server.url}/api/session`).then((response) => response.json()) as {
			job?: unknown;
			generation?: {
				byteLength?: number;
				renderDurationMs?: number;
				sourceRenderCount?: number;
				finalPageCount?: number;
				publicationId?: string;
			};
			info?: { pages: number };
		};
		expect(session.job).toEqual(job);
		expect(session.info?.pages).toBe(3);
		expect(session.generation).toMatchObject({
			byteLength: pdf.byteLength,
			sourceRenderCount: 1,
			finalPageCount: 3,
		});
		expect(session.generation?.renderDurationMs).toBeGreaterThanOrEqual(0);
		expect(session.generation?.publicationId).toMatch(/^session-/);
	}, 200_000);

	test('an older staged final render cannot supersede a newer staged render', async () => {
		server = await createPreviewServer({ port: 0 });
		const job = (count: number) => ({
			contractVersion: 0,
			operation: 'repeat',
			html: `<main>${count}</main>`,
			styles: [{ type: 'css', content: '@page{size:20mm 12mm;margin:0}' }],
			size: ['20mm', '12mm'],
			repeat: { count },
			repeatOrder: 'sequential',
		});
		const stage = async (count: number) => {
			const response = await fetch(`${server!.url}/api/render?staged=1`, {
				method: 'POST',
				headers: { 'content-type': 'application/json', origin: server!.url },
				body: JSON.stringify(job(count)),
			});
			return { status: response.status, token: response.headers.get('x-yampdf-staged-token') };
		};
		const older = await stage(2);
		const newer = await stage(4);
		const stale = await fetch(`${server.url}/api/session/commit`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ token: older.token }),
		});
		expect(stale.status).toBe(409);
		expect(await stale.json()).toMatchObject({ code: 'STALE_RENDER' });
		const current = await fetch(`${server.url}/api/session/commit`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ token: newer.token }),
		});
		expect(current.status).toBe(200);
		expect(await current.json()).toMatchObject({ info: { pages: 4 } });
	}, 60_000);

	test('2000 copies keep one source render and publish byte-identical PDF bytes', async () => {
		server = await createPreviewServer({ port: 0 });
		const job = {
			contractVersion: 0,
			operation: 'repeat',
			html: '<main>2000 optimized copies</main>',
			styles: [{ type: 'css', content: '@page{size:20mm 12mm;margin:0}main{font:7pt sans-serif}' }],
			size: ['20mm', '12mm'],
			repeat: { count: 2000 },
			repeatOrder: 'sequential',
		};
		const staged = await fetch(`${server.url}/api/render?staged=1`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify(job),
		});
		expect(staged.status).toBe(200);
		expect(staged.headers.get('x-yampdf-pages')).toBe('2000');
		const token = staged.headers.get('x-yampdf-staged-token');
		const rendered = Buffer.from(new Uint8Array(await staged.arrayBuffer()));
		const stagedInfo = await fetch(`${server.url}/api/session/stage?token=${encodeURIComponent(token!)}`)
			.then((response) => response.json()) as { ok: boolean; info?: { pages: number } };
		expect(stagedInfo).toMatchObject({ ok: true, info: { pages: 2000 } });
		const commit = await fetch(`${server.url}/api/session/commit`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', origin: server.url },
			body: JSON.stringify({ token }),
		});
		const committed = await commit.json() as { generation?: { sourceRenderCount: number; finalPageCount: number; byteLength: number } };
		expect(committed.generation).toMatchObject({ sourceRenderCount: 1, finalPageCount: 2000, byteLength: rendered.byteLength });
		const downloadedBytes = await fetch(`${server.url}/api/pdf?download=1`).then((response) => response.arrayBuffer());
		const downloaded = Buffer.from(new Uint8Array(downloadedBytes));
		expect(downloaded.equals(rendered)).toBe(true);
	}, 200_000);

	test('2000-page viewer mounts the full scroll model but rasterizes at most nine canvases', async () => {
		server = await createPreviewServer({ port: 0 });
		let browser: Awaited<ReturnType<typeof openPerformanceBrowser>> | null = null;
		try {
			browser = await openPerformanceBrowser(server.url);
			await waitFor(async () => await browser!.client.evaluate("document.readyState === 'complete' && Boolean(document.getElementById('render'))") === true ? true : null);
			const cdpProbe = await browser.client.evaluate(`window.__performanceScenario = { state: 'running' }; 42`);
			expect(cdpProbe).toBe(42);
			await browser.client.evaluate(`(async () => {
				const byId = (id) => document.getElementById(id);
				const wait = async (predicate, timeout = 30000) => {
					const deadline = Date.now() + timeout;
					while (Date.now() < deadline) {
						const value = await predicate();
						if (value) return value;
						await new Promise((resolve) => setTimeout(resolve, 25));
					}
					throw new Error('2000-page browser condition timed out');
				};
				await wait(() => document.readyState === 'complete' && byId('render'));
				byId('livePreview').checked = false;
				byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
				byId('html').value = '<main>2000 copies</main>';
				byId('html').dispatchEvent(new Event('input', { bubbles: true }));
				byId('css').value = '@page{size:20mm 12mm;margin:0}main{font:7pt sans-serif}';
				byId('css').dispatchEvent(new Event('input', { bubbles: true }));
				byId('size').value = 'css';
				byId('size').dispatchEvent(new Event('change', { bubbles: true }));
				byId('repeatData').value = '[]';
				byId('repeatData').dispatchEvent(new Event('input', { bubbles: true }));
				byId('repeatTemplate').value = '';
				byId('repeatTemplate').dispatchEvent(new Event('input', { bubbles: true }));
				byId('repeatEnabled').checked = true;
				byId('repeatEnabled').dispatchEvent(new Event('change', { bubbles: true }));
				byId('repeatCount').value = '2000';
				byId('repeatCount').dispatchEvent(new Event('input', { bubbles: true }));
				const before = (await fetch('/api/session').then((response) => response.json())).revision;
				byId('render').click();
				await wait(async () => {
					const session = await fetch('/api/session').then((response) => response.json());
					return session.revision > before && !byId('render').disabled
						&& document.querySelectorAll('#pages .pdf-sheet').length === 2000
						&& document.querySelectorAll('#pages canvas').length > 0;
				}, 60000);
				const initialCanvasCount = document.querySelectorAll('#pages canvas').length;
				byId('pageJump').value = '1500';
				byId('pageJump').dispatchEvent(new Event('change', { bubbles: true }));
				await wait(() => {
					const sheet = document.querySelector('.pdf-sheet[data-page="1500"]');
					const canvasReady = [...document.querySelectorAll('#pages canvas')]
						.some((canvas) => Number(canvas.closest('.pdf-sheet')?.dataset.page) === 1500);
					if (!sheet || !canvasReady) return false;
					const viewer = byId('viewer').getBoundingClientRect();
					const rect = sheet.getBoundingClientRect();
					const center = viewer.top + viewer.height / 2;
					return center >= rect.top && center <= rect.bottom && byId('pageJump').value === '1500';
				}, 15000);
				const renderedPages = [...document.querySelectorAll('#pages canvas')]
					.map((canvas) => Number(canvas.closest('.pdf-sheet')?.dataset.page));
				const jumpedPage = byId('pageJump').value;
				byId('fitAllPages').click();
				const fitRatio = Number(byId('pages').dataset.zoomRatio);
				byId('zoomIn').click();
				const zoomRatio = Number(byId('pages').dataset.zoomRatio);
				byId('zoomLevel').value = '800%';
				byId('zoomLevel').dispatchEvent(new Event('change', { bubbles: true }));
				await new Promise((resolve) => setTimeout(resolve, 350));
				const rasterPixels = [...document.querySelectorAll('#pages canvas')]
					.reduce((sum, canvas) => sum + canvas.width * canvas.height, 0);
				const zoom800Ratio = Number(byId('pages').dataset.zoomRatio);
				byId('zoomLevel').value = '100%';
				byId('zoomLevel').dispatchEvent(new Event('change', { bubbles: true }));
				const session = await fetch('/api/session').then((response) => response.json());
				const output = {
					placeholders: document.querySelectorAll('#pages .pdf-sheet').length,
					initialCanvasCount,
					finalCanvasCount: document.querySelectorAll('#pages canvas').length,
					renderedPages,
					jumpedPage,
					activePage: byId('pageJump').value,
					fitRatio,
					zoomRatio,
					zoom800Ratio,
					rasterPixels,
					percent: byId('zoomLevel').value,
					generation: session.generation,
				};
				return output;
			})().then(
				(result) => { window.__performanceScenario = { state: 'done', result }; },
				(error) => { window.__performanceScenario = { state: 'error', message: String(error?.message ?? error) }; },
			); true;`);
			const resolved = await waitFor(async () => {
				const scenario = await browser!.client.evaluate('window.__performanceScenario') as { state?: string; result?: Record<string, unknown>; message?: string } | undefined;
				if (scenario?.state === 'error') throw new Error(scenario.message ?? '2000-page browser scenario failed');
				return scenario?.state === 'done' ? scenario.result ?? null : null;
			}, 90_000);
			expect(resolved).toMatchObject({ placeholders: 2000, jumpedPage: '1500', percent: '100%' });
			expect(Number(resolved.initialCanvasCount)).toBeLessThanOrEqual(9);
			expect(Number(resolved.finalCanvasCount)).toBeLessThanOrEqual(9);
			expect((resolved.renderedPages as number[])).toContain(1500);
			expect(Number(resolved.zoomRatio)).toBeGreaterThan(Number(resolved.fitRatio));
			expect(Number(resolved.zoom800Ratio)).toBeCloseTo(8, 12);
			expect(Number(resolved.rasterPixels)).toBeLessThanOrEqual(MAX_PDF_RASTER_PIXELS_TOTAL);
			expect(resolved.generation).toMatchObject({ sourceRenderCount: 1, finalPageCount: 2000 });
			await browser.client.evaluate('location.reload(); true');
			const restored = await waitFor(async () => {
				const state = await browser!.client.evaluate(`(async () => {
					if (document.readyState !== 'complete' || document.querySelectorAll('#pages .pdf-sheet').length !== 2000) return null;
					const session = await fetch('/api/session').then((response) => response.json());
					return {
						pages: document.getElementById('pageJumpTotal').textContent,
						canvases: document.querySelectorAll('#pages canvas').length,
						files: document.getElementById('summaryFiles').children.length,
						status: document.getElementById('status').textContent,
						generation: session.generation,
					};
				})()`);
				return state && typeof state === 'object' ? state : null;
			}, 30_000) as Record<string, unknown>;
			expect(restored).toMatchObject({ pages: '2000', files: 4 });
			expect(Number(restored.canvases)).toBeLessThanOrEqual(9);
			expect(String(restored.status)).toMatch(/\s·\s/);
			expect(restored.generation).toMatchObject({ sourceRenderCount: 1, finalPageCount: 2000 });
		} finally {
			browser?.client.close();
			browser?.process.kill();
			if (browser) await browser.process.exited.catch(() => undefined);
			if (browser?.profile) rmSync(browser.profile, { recursive: true, force: true });
		}
	}, 200_000);
});
