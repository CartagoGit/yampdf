import { afterAll, beforeAll, expect, test } from 'bun:test';
import { statSync, utimesSync } from 'node:fs';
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
		utimesSync(stylePath, before.atime, new Date(before.mtimeMs + 1000));
		expect(await reload).toContain('data: reload');
		const [css, appJs] = await Promise.all([
			fetch(`${server.url}/style.css`).then((result) => result.text()),
			fetch(`${server.url}/app.js`).then((result) => result.text()),
		]);
		expect(css.length).toBeGreaterThan(1000);
		expect(appJs).toContain('EventSource');
		expect(appJs).toContain('yampdf-hot-reload-snapshot');
		expect(server.port).toBe(initialPort);
	} finally {
		utimesSync(stylePath, before.atime, before.mtime);
		await reader.cancel();
		controller.abort();
	}
}, 25_000);
