import { afterAll, beforeAll, expect, test } from 'bun:test';
import { readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';

let server: PreviewServer;
const stylePath = join(import.meta.dir, '../src/client/styles/style.scss');

beforeAll(async () => {
	server = await createPreviewServer({ port: 0 });
}, 120_000);
afterAll(() => server?.stop());

test('precompiled preview assets rebuild and notify live clients without changing the server port', async () => {
	const before = statSync(stylePath);
	const originalStyle = readFileSync(stylePath, 'utf8');
	const [initialCssResponse, initialJsResponse] = await Promise.all([
		fetch(`${server.url}/style.css`),
		fetch(`${server.url}/app.js`),
	]);
	const initialCss = await initialCssResponse.text();
	const initialJs = await initialJsResponse.arrayBuffer();
	const cssEtag = initialCssResponse.headers.get('etag');
	const jsEtag = initialJsResponse.headers.get('etag');
	expect(initialCssResponse.status).toBe(200);
	expect(initialJsResponse.status).toBe(200);
	expect(initialCss.length).toBeGreaterThan(1000);
	expect(initialJs.byteLength).toBeGreaterThan(100_000);
	expect(cssEtag).toMatch(/^"[0-9a-f]{64}"$/u);
	expect(jsEtag).toMatch(/^"[0-9a-f]{64}"$/u);
	const [unchangedCss, unchangedJsHead] = await Promise.all([
		fetch(`${server.url}/style.css`, { headers: { 'if-none-match': cssEtag! } }),
		fetch(`${server.url}/app.js`, { method: 'HEAD', headers: { 'if-none-match': `W/${jsEtag}` } }),
	]);
	expect(unchangedCss.status).toBe(304);
	expect((await unchangedCss.arrayBuffer()).byteLength).toBe(0);
	expect(unchangedJsHead.status).toBe(304);
	expect((await unchangedJsHead.arrayBuffer()).byteLength).toBe(0);
	expect(unchangedCss.headers.get('etag')).toBe(cssEtag);
	expect(unchangedJsHead.headers.get('etag')).toBe(jsEtag);
	const controller = new AbortController();
	const response = await fetch(`${server.url}/__preview/events`, { signal: controller.signal });
	expect(response.status).toBe(200);
	expect(response.headers.get('content-type')).toContain('text/event-stream');
	const reader = response.body!.getReader();
	const decoder = new TextDecoder();
	const initialPort = server.port;
	try {
		const connected = await reader.read();
		expect(decoder.decode(connected.value, { stream: true })).toContain('connected');
		await new Promise((resolve) => setTimeout(resolve, 10_500));
		const reload = reader.read().then(({ value }) => decoder.decode(value, { stream: true }));
		const marker = `yampdf-etag-${Date.now()}`;
		writeFileSync(stylePath, `${originalStyle}\n/* ${marker} */\n`);
		expect(await reload).toContain('data: reload');
		const [css, appJsRevalidated] = await Promise.all([
			fetch(`${server.url}/style.css`, { headers: { 'if-none-match': cssEtag! } }),
			fetch(`${server.url}/app.js`, { headers: { 'if-none-match': jsEtag! } }),
		]);
		expect(css.status).toBe(200);
		expect(css.headers.get('etag')).not.toBe(cssEtag);
		expect(css.headers.get('cache-control')).toBe('no-cache');
		expect(await css.text()).toContain(marker);
		expect(appJsRevalidated.status).toBe(304);
		expect((await appJsRevalidated.arrayBuffer()).byteLength).toBe(0);
		expect(server.port).toBe(initialPort);
	} finally {
		writeFileSync(stylePath, originalStyle);
		utimesSync(stylePath, before.atime, before.mtime);
		await reader.cancel();
		controller.abort();
	}
}, 25_000);
