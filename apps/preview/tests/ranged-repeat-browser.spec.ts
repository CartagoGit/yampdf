import { afterEach, expect, test } from 'bun:test';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';
import { openPerformanceBrowser, type PerformanceBrowser } from './performance.spec.ts';

let server: PreviewServer | null = null;
let browser: PerformanceBrowser | null = null;
afterEach(async () => { await browser?.close(); browser = null; server?.stop(); server = null; });

test('400000-page file-backed preview paints bounded ranged pages and exposes exact export links', async () => {
	server = await createPreviewServer({ port: 0 });
	browser = await openPerformanceBrowser(server.url, 1440, 900);
	const result = await browser.client.evaluate(`(async () => {
		const byId = (id) => document.getElementById(id);
		const set = (id, value, event = 'input') => { const field = byId(id); if (typeof value === 'boolean') field.checked = value; else field.value = value; field.dispatchEvent(new Event(event, { bubbles: true })); };
		const seen = []; const originalFetch = window.fetch; window.fetch = async (...args) => { const response = await originalFetch(...args); seen.push({ path: new URL(args[0], location.href).pathname + new URL(args[0], location.href).search, status: response.status, range: response.headers.get('content-range') }); return response; };
		set('livePreview', false, 'change'); set('html', '<main>First source page</main><main>Second source page</main>'); set('css', '@page{size:20mm 12mm;margin:0}main{font:7pt sans-serif}main+main{break-before:page}'); set('repeatData', '[]'); set('repeatTemplate', ''); set('repeatEnabled', true, 'change'); set('repeatCount', '200000'); set('allowLargeOutput', true, 'change');
		byId('render').click(); const deadline = Date.now() + 180000; while (Date.now() < deadline && !document.querySelector('#pages canvas') && !byId('status').classList.contains('is-error')) await new Promise(resolve => setTimeout(resolve, 50));
		const session = await fetch('/api/session').then(response => response.json()); return { status: byId('status').textContent.trim(), pages: session.generation?.finalPageCount ?? 0, canvases: document.querySelectorAll('#pages canvas').length, ranges: seen.filter(item => item.status === 206), open: byId('openPdf').href, download: byId('downloadPdf').href, digest: session.generation?.pdfSha256 };
	})()`) as { pages: number; canvases: number; ranges: Array<unknown>; open: string; download: string; digest: string };
	expect(result.pages).toBe(400000);
	expect(result.canvases).toBeGreaterThan(0);
	expect(result.ranges.length).toBeGreaterThan(0);
	expect(result.open).toContain('/api/pdf?publicationId=');
	expect(result.download).toContain('download=1');
	expect(result.digest).toMatch(/^[0-9a-f]{64}$/u);
}, 240_000);
