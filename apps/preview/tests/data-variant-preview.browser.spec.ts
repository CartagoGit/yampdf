import { beforeAll, expect, test } from 'bun:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPreviewServer } from '../src/server/preview.script.ts';
import { BUILTIN_DATA_PRESETS } from '../src/client/data-presets.ui.ts';
import { projectTrustedDataVariantRow, TRUSTED_DATA_VARIANT_PROJECTION } from '../src/client/data-variant-preview.ui.ts';
import { BUILTIN_EXAMPLES } from '../src/client/examples.ui.ts';
import { nativeEngineStatus, prepareNativeWorker, preparePreviewTestBrowser } from '../../../libs/native/native.helper.ts';
import { repositoryRootsFrom } from '../../../libs/native/repository-root.helper.ts';
import { openOwnedPreviewBrowser, withPreviewBrowserSession, type OwnedPreviewBrowser } from './devtools-browser.helper.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../../..');
const BROWSER_FIXTURE_ROOT = repositoryRootsFrom(ROOT).sharedRoot;
const INVOICE_PRESET_ID = 'invoice-research';
const INVOICE_VARIANT = BUILTIN_DATA_PRESETS.find(({ id }) => id === INVOICE_PRESET_ID);
if (!INVOICE_VARIANT) throw new Error('The invoice data variant is missing from the bundled registry');
const INVOICE_ROWS = INVOICE_VARIANT.data;
const INVOICE_TEMPLATE = BUILTIN_EXAMPLES.find(({ id }) => id === 'invoice');
if (!INVOICE_TEMPLATE) throw new Error('The invoice template is missing from the bundled registry');
const EDITED_INVOICE = { ...(INVOICE_ROWS[0] as Record<string, unknown>), copy: 'Edited invoice from local row preview', invoiceNumber: 'INV-ROW-701' };
const EXPECTED_PROJECTED_HTML = projectTrustedDataVariantRow(EDITED_INVOICE, { html: INVOICE_TEMPLATE.html }).html;

async function waitFor<T>(read: () => Promise<T | null>, timeoutMs = 45_000): Promise<T> {
	const deadline = performance.now() + timeoutMs;
	while (performance.now() < deadline) {
		const value = await read().catch(() => null);
		if (value !== null) return value;
		await Bun.sleep(50);
	}
	throw new Error(`Timed out waiting for the data variant browser scenario after ${timeoutMs} ms`);
}

// Keep a cold native build out of the browser's interactive deadlines.
beforeAll(() => {
	prepareNativeWorker();
	nativeEngineStatus();
}, 330_000);

test('trusted invoice row reaches draft, final PDF and exported source without running custom callback text', async () => {
	const enginePath = preparePreviewTestBrowser();
	const server = await createPreviewServer({ port: 0 });
	await withPreviewBrowserSession(server, () => openOwnedPreviewBrowser({
		root: BROWSER_FIXTURE_ROOT,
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
		readyExpression: "document.readyState === 'complete' && document.getElementById('lang')?.classList.contains('dd-native') && document.getElementById('dataVariantRow') !== null",
	}), exerciseDataVariant);
}, 240_000);

async function exerciseDataVariant({ client }: OwnedPreviewBrowser): Promise<void> {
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
	const presetRows = await client.evaluate(`(() => {
		const preset = document.getElementById('repeatPreset');
		preset.value = ${JSON.stringify(INVOICE_PRESET_ID)};
		preset.dispatchEvent(new Event('change', { bubbles: true }));
		const row = document.getElementById('dataVariantRow');
		return { hidden: row.closest('label').hidden, count: row.options.length - 1 };
	})()`);
	expect(presetRows).toEqual({ hidden: false, count: INVOICE_ROWS.length });
	const translated = await client.evaluate(`(() => {
		const language = document.getElementById('lang');
		const original = language.value;
		const row = document.getElementById('dataVariantRow');
		const picker = row.parentElement.querySelector('[role=combobox]');
		picker.click();
		language.value = original === 'es' ? 'fr' : 'es';
		language.dispatchEvent(new Event('change', { bubbles: true }));
		const menu = document.getElementById(picker.getAttribute('aria-controls'));
		const labels = [picker.textContent, menu.querySelector('[role=option]').textContent];
		const target = row.options[0].textContent;
		if (picker.getAttribute('aria-expanded') === 'true') picker.click();
		language.value = original;
		language.dispatchEvent(new Event('change', { bubbles: true }));
		return { labels, target };
	})()`) as { labels: string[]; target: string };
	expect(translated.labels).toEqual([translated.target, translated.target]);
	const initialCallback = TRUSTED_DATA_VARIANT_PROJECTION;
	await client.evaluate(`(() => {
		const data = JSON.parse(document.getElementById('repeatData').value);
		data[0] = { ...data[0], copy: 'Edited invoice from local row preview', invoiceNumber: 'INV-ROW-701' };
		const input = document.getElementById('repeatData');
		input.value = JSON.stringify(data, null, 2);
		input.dispatchEvent(new Event('input', { bubbles: true }));
		const row = document.getElementById('dataVariantRow');
		const picker = row.parentElement.querySelector('[role=combobox]');
		picker.click();
		const menu = document.getElementById(picker.getAttribute('aria-controls'));
		menu.querySelectorAll('[role=option]')[1].click();
	})()`);
	await waitFor(async () => await client.evaluate(`document.getElementById('dataVariantProjectedHtml').textContent.includes('INV-ROW-701')`) ? true : null);
	expect(await client.evaluate(`document.getElementById('dataVariantProjectedHtml').textContent`)).toBe(EXPECTED_PROJECTED_HTML);
	expect(await client.evaluate(`document.getElementById('dataVariantRow').parentElement.querySelector('[role=combobox]').textContent`)).toContain('Edited invoice from local row preview');
	expect(await client.evaluate(`({ copyDisabled: document.getElementById('copyDataVariantHtml').disabled, expandAvailable: document.querySelectorAll('#copyDataVariantHtml ~ button[aria-haspopup="dialog"]').length === 1 })`)).toEqual({ copyDisabled: false, expandAvailable: true });
	const expandedSource = await client.evaluate(`(() => {
		document.querySelector('#copyDataVariantHtml ~ button[aria-haspopup="dialog"]')?.click();
		return document.querySelector('.code-focus__pane pre code')?.textContent ?? '';
	})()`);
	expect(expandedSource).toBe(EXPECTED_PROJECTED_HTML);
	await client.evaluate(`document.querySelector('.code-focus [data-code-action="restore"]')?.click()`);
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
	expect(await client.evaluate(`document.getElementById('copyDataVariantHtml').disabled`)).toBe(true);
	await client.evaluate(`(() => { const input = document.getElementById('repeatTemplate'); input.value = ${JSON.stringify(initialCallback)}; input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
	await waitFor(async () => await client.evaluate(`document.getElementById('dataVariantProjectedHtml').textContent.includes('INV-ROW-701')`) ? true : null);
	const invalidDataPreview = await client.evaluate(`(() => {
		const input = document.getElementById('repeatData');
		input.value = '{';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		return {
			state: document.getElementById('dataVariantRowStatus').dataset.state,
			html: document.getElementById('dataVariantProjectedHtml').textContent,
			rowHidden: document.getElementById('dataVariantRow').closest('label').hidden,
		};
	})()`);
	expect(invalidDataPreview).toEqual({ state: 'warning', html: '', rowHidden: true });
	expect(await client.evaluate('window.__dataVariantUserCallbackRan')).toBe(false);
	const emptyDataPreview = await client.evaluate(`(() => {
		const input = document.getElementById('repeatData');
		input.value = '[]';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		return { rowHidden: document.getElementById('dataVariantRow').closest('label').hidden, status: document.getElementById('dataVariantRowStatus').textContent };
	})()`);
	expect(emptyDataPreview).toEqual({ rowHidden: true, status: 'The current JSON array has no rows.' });
	const largeDatasetPreview = await client.evaluate(`(() => {
		const input = document.getElementById('repeatData');
		input.value = JSON.stringify(Array.from({ length: 250 }, (_, index) => ({ copy: 'Row ' + (index + 1), invoiceNumber: 'INV-LARGE-' + (index + 1) })));
		input.dispatchEvent(new Event('input', { bubbles: true }));
		return {
			selectOptions: document.getElementById('dataVariantRow').options.length,
			selectorHidden: document.getElementById('dataVariantRow').closest('label').hidden,
			jumpHidden: document.getElementById('dataVariantRowJump').hidden,
		};
	})()`);
	expect(largeDatasetPreview).toEqual({ selectOptions: 1, selectorHidden: true, jumpHidden: false });
	await client.evaluate(`(() => {
		const input = document.getElementById('dataVariantRowNumber');
		input.value = '250';
		input.dispatchEvent(new Event('change', { bubbles: true }));
	})()`);
	await waitFor(async () => await client.evaluate(`document.getElementById('dataVariantProjectedHtml').textContent.includes('INV-LARGE-250')`) ? true : null);
	const rejectedRowJump = await client.evaluate(`(() => {
		const input = document.getElementById('dataVariantRowNumber');
		input.value = '251';
		input.dispatchEvent(new Event('change', { bubbles: true }));
		return {
			row: input.value,
			state: document.getElementById('dataVariantRowStatus').dataset.state,
			projected: document.getElementById('dataVariantProjectedHtml').textContent.includes('INV-LARGE-250'),
		};
	})()`);
	expect(rejectedRowJump).toEqual({ row: '250', state: 'warning', projected: true });
	await client.evaluate(`document.getElementById('clearDataVariantRow').click()`);
	expect(await client.evaluate(`({ row: document.getElementById('dataVariantRowNumber').value, clearHidden: document.getElementById('clearDataVariantRow').hidden, html: document.getElementById('dataVariantProjectedHtml').textContent })`)).toEqual({ row: '', clearHidden: true, html: '' });
	await client.evaluate(`(() => {
		const input = document.getElementById('repeatData');
		input.value = JSON.stringify([{ copy: 'Edited invoice from local row preview', invoiceNumber: 'INV-ROW-701' }]);
		input.dispatchEvent(new Event('input', { bubbles: true }));
		const row = document.getElementById('dataVariantRow');
		row.value = '0';
		row.dispatchEvent(new Event('change', { bubbles: true }));
	})()`);
	await waitFor(async () => await client.evaluate(`document.getElementById('dataVariantProjectedHtml').textContent.includes('INV-ROW-701')`) ? true : null);
	const publicationBefore = await client.evaluate('document.documentElement.dataset.committedPublicationId ?? ""');
	await client.evaluate(`document.getElementById('render').click()`);
	const finalJob = await waitFor(async () => await client.evaluate(`window.__dataVariantJobs.find(({ url, job }) => url.startsWith('/api/render') && job.documents?.[0]?.html?.includes('INV-ROW-701'))`) as { job: { documents: Array<{ html?: string }> } } | undefined ?? null, 120_000);
	expect(finalJob.job.documents[0]?.html).toContain('Edited invoice from local row preview');
	await waitFor(async () => {
		const state = await client.evaluate(`({ id: document.documentElement.dataset.committedPublicationId ?? '', openDisabled: document.getElementById('openPdf').classList.contains('disabled'), downloadDisabled: document.getElementById('downloadPdf').classList.contains('disabled') })`) as { id: string; openDisabled: boolean; downloadDisabled: boolean };
		return state.id && state.id !== publicationBefore && !state.openDisabled && !state.downloadDisabled ? true : null;
	}, 120_000);
	const exportedPdf = await client.evaluate(`(async () => {
		const response = await fetch(document.getElementById('downloadPdf').href);
		const bytes = await response.arrayBuffer();
		const session = await fetch('/api/session', { cache: 'no-store' }).then((result) => result.json());
		const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
			.map((byte) => byte.toString(16).padStart(2, '0')).join('');
		return {
			status: response.status,
			contentType: response.headers.get('content-type'),
			prefix: String.fromCharCode(...new Uint8Array(bytes).slice(0, 4)),
			length: bytes.byteLength,
			digest,
			expectedDigest: session.generation.pdfSha256,
			publicationId: document.documentElement.dataset.committedPublicationId ?? '',
			sessionPublicationId: session.generation.publicationId,
		};
	})()`) as {
		status: number;
		contentType: string | null;
		prefix: string;
		length: number;
		digest: string;
		expectedDigest: string;
		publicationId: string;
		sessionPublicationId: string;
	};
	expect(exportedPdf.status).toBe(200);
	expect(exportedPdf.contentType).toContain('application/pdf');
	expect(exportedPdf.prefix).toBe('%PDF');
	expect(exportedPdf.length).toBeGreaterThan(4);
	expect(exportedPdf.digest).toBe(exportedPdf.expectedDigest);
	expect(exportedPdf.publicationId).toBe(exportedPdf.sessionPublicationId);
}
