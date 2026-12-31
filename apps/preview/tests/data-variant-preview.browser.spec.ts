import { afterAll, beforeAll, expect, test } from 'bun:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';
import { preparePreviewTestBrowser } from '../../../libs/native/native.helper.ts';
import { openOwnedPreviewBrowser, type OwnedPreviewBrowser } from './devtools-browser.helper.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../../..');
let enginePath = '';
let server: PreviewServer | null = null;
let owned: OwnedPreviewBrowser | null = null;

beforeAll(() => {
	enginePath = preparePreviewTestBrowser();
});

afterAll(async () => {
	const browser = owned;
	owned = null;
	try { await browser?.close(); }
	finally {
		const activeServer = server;
		server = null;
		await activeServer?.stopAndWaitForClientBuild();
	}
});

async function waitFor<T>(read: () => Promise<T | null>, timeoutMs = 45_000): Promise<T> {
	const deadline = performance.now() + timeoutMs;
	while (performance.now() < deadline) {
		const value = await read().catch(() => null);
		if (value !== null) return value;
		await Bun.sleep(50);
	}
	throw new Error(`Timed out waiting for the data variant browser scenario after ${timeoutMs} ms`);
}

test('trusted invoice row reaches draft, final PDF and exported source without running custom callback text', async () => {
	server = await createPreviewServer({ port: 0 });
	owned = await openOwnedPreviewBrowser({
		root: ROOT,
		enginePath,
		url: server.url,
		profilePrefix: 'data-variant-preview-',
		width: 1024,
		height: 768,
		noSandbox: process.platform === 'linux' && (process.getuid?.() === 0 || process.env.YAMPDF_NO_SANDBOX === '1'),
		gracefulClose: true,
		startupStderr: 'capture',
		startupError: (error, width, height, diagnostic) => `Data variant browser ${width}x${height}: ${String(error)}\n${diagnostic}`,
		defaultEvaluateTimeoutMs: 5_000,
		evaluateTimeoutMessage: (_expression, ms) => `Data variant browser evaluation exceeded ${ms} ms`,
		readyExpression: "document.getElementById('dataVariantRow') !== null",
	});
	const { client } = owned;
	await client.evaluate(`(() => {
		window.__dataVariantJobs = [];
		window.__dataVariantFetch = window.fetch.bind(window);
		window.fetch = async (input, init) => {
			const url = typeof input === 'string' ? input : input.url;
			if ((url.startsWith('/api/preview') || url.startsWith('/api/render')) && init?.body) {
				const request = JSON.parse(init.body);
				window.__dataVariantJobs.push({ url, job: request.job ?? request });
			}
			return window.__dataVariantFetch(input, init);
		};
	})()`);
	await client.evaluate(`(() => { const select = document.getElementById('examples'); select.value = 'invoice'; select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
	await waitFor(async () => await client.evaluate(`document.getElementById('html').value.includes('data-print-field="invoiceNumber"')`) ? true : null);
	await waitFor(async () => await client.evaluate(`Array.from(document.getElementById('repeatPreset').options).some(option => option.value === 'invoice-research')`) ? true : null);
	await client.evaluate(`(() => { const select = document.getElementById('repeatPreset'); select.value = 'invoice-research'; select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
	const initialCallback = await client.evaluate(`document.getElementById('repeatTemplate').value`);
	await client.evaluate(`(() => {
		const data = JSON.parse(document.getElementById('repeatData').value);
		data[0] = { ...data[0], copy: 'Edited invoice from local row preview', invoiceNumber: 'INV-ROW-701' };
		const input = document.getElementById('repeatData');
		input.value = JSON.stringify(data, null, 2);
		input.dispatchEvent(new Event('input', { bubbles: true }));
		const row = document.getElementById('dataVariantRow');
		row.value = '0';
		row.dispatchEvent(new Event('change', { bubbles: true }));
	})()`);
	await waitFor(async () => await client.evaluate(`document.getElementById('dataVariantProjectedHtml').textContent.includes('INV-ROW-701')`) ? true : null);
	const previewJob = await waitFor(async () => await client.evaluate(`window.__dataVariantJobs.find(({ url, job }) => url.startsWith('/api/preview') && job.documents?.[0]?.html?.includes('INV-ROW-701'))`) as { job: { documents: Array<{ html?: string }> } } | undefined ?? null);
	expect(previewJob.job.documents[0]?.html).toContain('Edited invoice from local row preview');

	await client.evaluate(`(() => {
		window.__dataVariantUserCallbackRan = false;
		const input = document.getElementById('repeatTemplate');
		input.value = "globalThis.__dataVariantUserCallbackRan = true; return { html: '<main>unsafe</main>' };";
		input.dispatchEvent(new Event('input', { bubbles: true }));
	})()`);
	await waitFor(async () => await client.evaluate(`document.getElementById('dataVariantRowStatus').dataset.state === 'warning'`) ? true : null);
	expect(await client.evaluate('window.__dataVariantUserCallbackRan')).toBe(false);
	expect(await client.evaluate(`document.getElementById('dataVariantProjectedHtml').textContent`)).toBe('');
	await client.evaluate(`(() => { const input = document.getElementById('repeatTemplate'); input.value = ${JSON.stringify(initialCallback)}; input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
	await waitFor(async () => await client.evaluate(`document.getElementById('dataVariantProjectedHtml').textContent.includes('INV-ROW-701')`) ? true : null);
	await client.evaluate(`(() => { const input = document.getElementById('repeatData'); input.value = '{'; input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
	await waitFor(async () => await client.evaluate(`document.getElementById('dataVariantRowStatus').dataset.state === 'warning' && document.getElementById('dataVariantProjectedHtml').textContent === ''`) ? true : null);
	expect(await client.evaluate('window.__dataVariantUserCallbackRan')).toBe(false);
	await client.evaluate(`(() => {
		const input = document.getElementById('repeatData');
		input.value = JSON.stringify([{ copy: 'Edited invoice from local row preview', invoiceNumber: 'INV-ROW-701' }]);
		input.dispatchEvent(new Event('input', { bubbles: true }));
		const runtime = document.getElementById('sdkLang');
		runtime.value = 'php';
		runtime.dispatchEvent(new Event('change', { bubbles: true }));
	})()`);
	await waitFor(async () => await client.evaluate(`document.getElementById('dataVariantRowStatus').dataset.state === 'warning'`) ? true : null);
	expect(await client.evaluate(`document.getElementById('dataVariantProjectedHtml').textContent`)).toBe('');
	expect(await client.evaluate('window.__dataVariantUserCallbackRan')).toBe(false);
	await client.evaluate(`(() => { const runtime = document.getElementById('sdkLang'); runtime.value = 'web-ts'; runtime.dispatchEvent(new Event('change', { bubbles: true })); })()`);
	await waitFor(async () => await client.evaluate(`document.getElementById('dataVariantProjectedHtml').textContent.includes('INV-ROW-701')`) ? true : null);
	const publicationBefore = await client.evaluate('document.documentElement.dataset.committedPublicationId ?? ""');
	await client.evaluate(`document.getElementById('render').click()`);
	const finalJob = await waitFor(async () => await client.evaluate(`window.__dataVariantJobs.find(({ url, job }) => url.startsWith('/api/render') && job.documents?.[0]?.html?.includes('INV-ROW-701'))`) as { job: { documents: Array<{ html?: string }> } } | undefined ?? null, 120_000);
	expect(finalJob.job.documents[0]?.html).toContain('Edited invoice from local row preview');
	await waitFor(async () => {
		const state = await client.evaluate(`({ id: document.documentElement.dataset.committedPublicationId ?? '', openDisabled: document.getElementById('openPdf').classList.contains('disabled'), downloadDisabled: document.getElementById('downloadPdf').classList.contains('disabled') })`) as { id: string; openDisabled: boolean; downloadDisabled: boolean };
		return state.id && state.id !== publicationBefore && !state.openDisabled && !state.downloadDisabled ? true : null;
	}, 120_000);
	await client.evaluate(`document.getElementById('editorTabSummary').click()`);
	const exportedSource = await waitFor(async () => {
		const source = await client.evaluate(`document.getElementById('summarySource').textContent`);
		return typeof source === 'string' && source.includes('Edited invoice from local row preview') ? source : null;
	}, 45_000);
	expect(exportedSource).toContain('INV-ROW-701');
}, 240_000);
