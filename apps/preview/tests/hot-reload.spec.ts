import { openRepositoryFixture } from '../../../libs/repository-cache/repository-cache.service.ts';
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { mkdirSync, renameSync, watch, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ClientReloadActivity } from '../src/server/client-reload.service.ts';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';

let server: PreviewServer;
let fixture: string;
let workspace: ReturnType<typeof openRepositoryFixture> | undefined;
let stylePath: string;
let palettePath: string;
let applicationPath: string;
let sharedPath: string;
let alternatePath: string;
let dropFilesystemHints = false;
let droppedFilesystemHints = 0;
const activity: ClientReloadActivity[] = [];

function idleSample(subscribed: boolean, start: number, elapsedMs: number, sourceCount: number) {
	const observed = activity.slice(start);
	const durations = observed.filter((event) => event.kind === 'scan')
		.map((event) => event.elapsedMs).sort((a, b) => a - b);
	return {
		subscribed, elapsedMs, sourceCount,
		scanCount: durations.length,
		totalScanMs: durations.reduce((total, duration) => total + duration, 0),
		p95ScanMs: durations[Math.ceil(durations.length * 0.95) - 1] ?? 0,
		buildCount: observed.filter((event) => event.kind === 'build').length,
	};
}

beforeEach(async () => {
	activity.length = 0;
	workspace = openRepositoryFixture(join(import.meta.dir, '../../..'));
	fixture = workspace.path;
	try {
		const client = join(fixture, 'client');
		for (const directory of ['client/styles', 'application', 'libs']) {
			mkdirSync(join(fixture, directory), { recursive: true });
		}
		stylePath = join(client, 'styles/style.scss');
		palettePath = join(fixture, 'libs/_palette.scss');
		applicationPath = join(fixture, 'application/controller.service.ts');
		sharedPath = join(fixture, 'libs/shared.service.ts');
		alternatePath = join(fixture, 'libs/alternate.service.ts');
		writeFileSync(join(client, 'app.ui.tsx'), "import '../application/controller.service.ts';");
		writeFileSync(applicationPath, "import { marker } from '../libs/shared.service.ts'; console.log(marker);");
		writeFileSync(sharedPath, "export const marker = 'initial-shared-input';");
		writeFileSync(alternatePath, "export const marker = 'alternate-shared-input';");
		writeFileSync(palettePath, '$accent: red;');
		writeFileSync(stylePath, "@use '../../libs/palette'; :root { color: palette.$accent; }");
		server = await createPreviewServer({
			port: 0,
			clientSourceRoot: client,
			observeClientReload: (event) => activity.push(event),
			watchClientDirectory: (directory, onChange) => watch(directory, (_event, file) => {
				if (dropFilesystemHints) droppedFilesystemHints++;
				else onChange(file);
			}),
		});
	} catch (error) {
		workspace.dispose();
		throw error;
	}
}, 120_000);
afterEach(async () => {
	await server?.stopAndWaitForClientBuild();
	workspace?.dispose();
});

test('precompiled preview assets rebuild and notify live clients without changing the server port', async () => {
	const [initialCssResponse, initialJsResponse] = await Promise.all([
		fetch(`${server.url}/style.css`),
		fetch(`${server.url}/app.js`),
	]);
	const initialCss = await initialCssResponse.text();
	const initialJs = await initialJsResponse.text();
	const cssEtag = initialCssResponse.headers.get('etag');
	const jsEtag = initialJsResponse.headers.get('etag');
	expect(initialCssResponse.status).toBe(200);
	expect(initialJsResponse.status).toBe(200);
	expect(initialCss).toContain('color:red');
	expect(initialJs).toContain('initial-shared-input');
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
	const sourceCount = activity.find((event) => event.kind === 'scan')?.sourceCount ?? 0;
	expect(sourceCount).toBeGreaterThan(0);
	const idleStart = activity.length;
	const beforeIdle = performance.now();
	await Bun.sleep(600);
	const withoutSse = idleSample(false, idleStart, performance.now() - beforeIdle, sourceCount);
	expect(withoutSse.scanCount).toBe(0);
	expect(withoutSse.buildCount).toBe(0);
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
		const subscribedStart = activity.length;
		const beforeSubscribedIdle = performance.now();
		await Bun.sleep(10_500);
		const withSse = idleSample(true, subscribedStart, performance.now() - beforeSubscribedIdle, sourceCount);
		expect(withSse.scanCount).toBeGreaterThan(0);
		expect(withSse.buildCount).toBe(0);
		if (process.env.YAMPDF_PREVIEW_IDLE_SAMPLE === '1') {
			console.log(JSON.stringify({ bun: Bun.version, previewIdle: [withoutSse, withSse] }));
		}
		const reload = reader.read().then(({ value }) => decoder.decode(value, { stream: true }));
		writeFileSync(palettePath, '$accent: blue;');
		expect(await reload).toContain('data: reload');
		const [css, appJsRevalidated] = await Promise.all([
			fetch(`${server.url}/style.css`, { headers: { 'if-none-match': cssEtag! } }),
			fetch(`${server.url}/app.js`, { headers: { 'if-none-match': jsEtag! } }),
		]);
		expect(css.status).toBe(200);
		expect(css.headers.get('etag')).not.toBe(cssEtag);
		expect(css.headers.get('cache-control')).toBe('no-cache');
		expect(await css.text()).toContain('color:blue');
		expect(appJsRevalidated.status).toBe(304);
		expect((await appJsRevalidated.arrayBuffer()).byteLength).toBe(0);
		expect(server.port).toBe(initialPort);
	} finally {
		await reader.cancel();
		controller.abort();
	}
}, 25_000);


test('hot reload follows bundled workspace inputs and updates its subscriptions when imports change', async () => {
	const controller = new AbortController();
	const response = await fetch(`${server.url}/__preview/events`, { signal: controller.signal });
	const reader = response.body!.getReader();
	const readEvent = async () => new TextDecoder().decode((await reader.read()).value);
	const readBundle = async () => {
		const response = await fetch(`${server.url}/app.js`);
		return { etag: response.headers.get('etag'), body: await response.text() };
	};
	const fileChange = async (path: string, text: string) => {
		const reload = readEvent();
		writeFileSync(path, text);
		expect(await reload).toContain('data: reload');
		return readBundle();
	};
	try {
		expect(await readEvent()).toContain('connected');
		const originalBundle = await readBundle();
		const unrelatedEdit = readEvent();
		writeFileSync(alternatePath, "export const marker = 'updated-alternate';");
		expect(await Promise.race([unrelatedEdit, Bun.sleep(250).then(() => null)])).toBeNull();
		expect(await readBundle()).toEqual(originalBundle);

		writeFileSync(sharedPath, "export const marker = 'updated-shared';");
		expect(await unrelatedEdit).toContain('data: reload');
		const updatedBundle = await readBundle();
		expect(updatedBundle.body).toContain('updated-shared');
		expect(updatedBundle.etag).not.toBe(originalBundle.etag);

		const changedImport = await fileChange(applicationPath, "import { marker } from '../libs/alternate.service.ts'; console.log(marker);");
		expect(changedImport.body).toContain('updated-alternate');
		expect(changedImport.etag).not.toBe(updatedBundle.etag);

		const removedInputEdit = readEvent();
		writeFileSync(sharedPath, "export const marker = 'removed-shared';");
		expect(await Promise.race([removedInputEdit, Bun.sleep(250).then(() => null)])).toBeNull();
		expect(await readBundle()).toEqual(changedImport);
		const replacement = join(fixture, 'libs/alternate.tmp');
		writeFileSync(replacement, "export const marker = 'latest-alternate';");
		renameSync(replacement, alternatePath);
		expect(await removedInputEdit).toContain('data: reload');
		expect((await readBundle()).body).toContain('latest-alternate');
	} finally {
		await reader.cancel();
		controller.abort();
	}
}, 10_000);

async function assertMissingImportRecovery(directory: string): Promise<void> {
	const controller = new AbortController();
	const response = await fetch(`${server.url}/__preview/events`, { signal: controller.signal });
	const reader = response.body!.getReader();
	const decoder = new TextDecoder();
	let buffered = '';
	async function readFrame(): Promise<string> {
		let boundary = buffered.indexOf('\n\n');
		while (boundary === -1) {
			const { value, done } = await reader.read();
			if (done) return '';
			buffered += decoder.decode(value, { stream: true });
			boundary = buffered.indexOf('\n\n');
		}
		const frame = buffered.slice(0, boundary);
		buffered = buffered.slice(boundary + 2);
		return frame;
	}
	const readEvent = async (stage: string) => {
		let timeout: ReturnType<typeof setTimeout> | undefined;
		try {
			return await Promise.race([
				readFrame(),
				new Promise<never>((_, reject) => {
					timeout = setTimeout(() => reject(new Error(`No Preview event for ${stage} within 8 seconds`)), 8_000);
				}),
			]);
		} finally {
			clearTimeout(timeout);
		}
	};
	const readBundle = async () => {
		const asset = await fetch(`${server.url}/app.js`);
		return { etag: asset.headers.get('etag'), body: await asset.text() };
	};
	try {
		expect(await readEvent('SSE connection')).toContain('connected');
		const previous = await readBundle();
		const unresolved = readEvent('missing-directory rebuild error');
		writeFileSync(applicationPath, `import { marker } from '../${directory}/recovered'; console.log(marker);`);
		expect(await unresolved).toContain('data: rebuild-error');
		expect(await readBundle()).toEqual(previous);

		const recovered = readEvent('atomic directory recovery');
		const stagedDirectory = join(fixture, `${directory}-staging`);
		mkdirSync(stagedDirectory);
		writeFileSync(join(stagedDirectory, 'recovered.ts'), "export const marker = 'recovered-import';");
		renameSync(stagedDirectory, join(fixture, directory));
		expect(await recovered).toContain('data: reload');
		const recoveredBundle = await readBundle();
		expect(recoveredBundle.body).toContain('recovered-import');
		expect(recoveredBundle.etag).not.toBe(previous.etag);

		const unresolvedSibling = readEvent('missing sibling rebuild error');
		writeFileSync(applicationPath, `import { marker } from '../${directory}/sibling'; console.log(marker);`);
		expect(await unresolvedSibling).toContain('data: rebuild-error');
		expect(await readBundle()).toEqual(recoveredBundle);
		const siblingRecovered = readEvent('new sibling recovery');
		writeFileSync(join(fixture, directory, 'sibling.ts'), "export const marker = 'recovered-sibling';");
		expect(await siblingRecovered).toContain('data: reload');
		const current = await readBundle();
		expect(current.body).toContain('recovered-sibling');
		expect(current.etag).not.toBe(recoveredBundle.etag);

		const afterRecovery = readEvent('unrelated file notification');
		writeFileSync(join(fixture, directory, 'unrelated.ts'), 'export const unrelated = true;');
		expect(await Promise.race([afterRecovery, Bun.sleep(200).then(() => null)])).toBeNull();
		expect(await readBundle()).toEqual(current);
	} finally {
		await reader.cancel();
		controller.abort();
	}
}

test('hot reload recovers when a missing relative import is created', async () => {
	await assertMissingImportRecovery('recovery');
}, 55_000);

test('hot reload recovers missing relative imports when native hints are intentionally discarded', async () => {
	dropFilesystemHints = true;
	droppedFilesystemHints = 0;
	try {
		await assertMissingImportRecovery('recovery-without-hints');
		expect(droppedFilesystemHints).toBeGreaterThan(0);
	} finally { dropFilesystemHints = false; }
}, 55_000);


test('hot reload retains only the current and previous chunk sets through a failed rebuild', async () => {
	const signal = AbortSignal.timeout(8_000);
	const response = await fetch(`${server.url}/__preview/events`, { signal });
	const reader = response.body!.getReader();
	const readEvent = async () => new TextDecoder().decode((await reader.read()).value);
	const readChunk = async () => {
		const bundled = await fetch(`${server.url}/app.js`).then((asset) => asset.text());
		const path = bundled.match(/\/preview-chunks\/shared\.service-[a-z0-9]+\.js/u)?.[0];
		if (!path) throw new Error('Hot reload fixture did not produce its lazy chunk');
		return path;
	};
	const fetchChunk = (path: string) => fetch(server.url + path);
	const writeGeneration = async (label: string) => {
		const event = readEvent();
		writeFileSync(sharedPath, `export const marker = "${label}";`);
		expect(await event).toContain('data: reload');
		return readChunk();
	};
	try {
		expect(await readEvent()).toContain('connected');
		const firstReload = readEvent();
		writeFileSync(sharedPath, 'export const marker = "first-chunk-set";');
		writeFileSync(applicationPath, "void import('../libs/shared.service.ts').then(({ marker }) => console.log(marker));");
		expect(await firstReload).toContain('data: reload');
		const first = await readChunk();
		expect(await fetchChunk(first).then((asset) => asset.text())).toContain('first-chunk-set');

		const second = await writeGeneration('second-chunk-set');
		expect(second).not.toBe(first);
		expect(await fetchChunk(second).then((asset) => asset.text())).toContain('second-chunk-set');
		expect(await fetchChunk(first).then((asset) => asset.text())).toContain('first-chunk-set');

		const failedReload = readEvent();
		writeFileSync(sharedPath, "import './unlisted-dependency';");
		expect(await failedReload).toContain('data: rebuild-error');
		expect(await readChunk()).toBe(second);
		expect((await fetchChunk(first)).status).toBe(200);
		expect((await fetchChunk(second)).status).toBe(200);

		dropFilesystemHints = true;
		try {
			// Repair the watched source in place while its sibling-import
			// recovery also watches the directory. Recovered bytes can match.
			expect(await writeGeneration('second-chunk-set')).toBe(second);
		} finally { dropFilesystemHints = false; }

		const third = await writeGeneration('third-chunk-set');
		expect(third).not.toBe(second);
		expect(await fetchChunk(third).then((asset) => asset.text())).toContain('third-chunk-set');
		expect((await fetchChunk(second)).status).toBe(200);
		expect((await fetchChunk(first)).status).toBe(404);
	} finally {
		await reader.cancel();
	}
}, 10_000);
