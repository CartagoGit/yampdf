import { afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { unzipSync } from 'fflate';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';
import type { PublishedImageEvidence } from '../src/domain/image-evidence.model.ts';
import { parseTemplateArchive } from '../src/client/examples.ui.ts';
import { parseMediaArchive, resolveMediaSourceReferences } from '../src/client/media.ui.ts';
import {
	BUILTIN_TEMPLATE_IDS,
	BUILTIN_TEMPLATE_REGISTRY,
	resolveBuiltinTemplateId,
} from '../src/client/template-gallery.registry.ts';
import {
	MAX_PDF_RASTER_PIXELS_PER_PAGE,
	MAX_PDF_RASTER_PIXELS_TOTAL,
	NATIVE_PDF_CSS_SCALE,
	PDF_ZOOM_MIN,
	boundPdfRasterScales,
	calculatePdfScaleAtZoom,
} from '../src/client/pdfview.ui.ts';
import { openOwnedPreviewBrowser, PreviewCdpClient, type CdpReply, type OwnedPreviewBrowser } from './devtools-browser.helper.ts';
import { findDevToolsBrowser } from './devtools-target.helper.ts';
import { markedPagesPdf } from './synthetic-pdf.helper.ts';
import { draftCancellationMode, DraftRenderService, DraftRenderUnavailable } from '../src/server/draft-render.service.ts';
import { inspectPreviewPdf } from '../src/server/preview-pdf.service.ts';
import { BRAND_ASSET_DIRECTORY, BRAND_ASSETS, BRAND_LOGO_MAX_BYTES, BRAND_LOGO_VARIANTS, BRAND_LOGO_WIDTH } from '../../../libs/app-shell/brand-assets.constant.ts';
import { nativeEngineStatus, NativeError, prepareNativeWorker, preparePreviewTestBrowser, type NativeEngineStatus } from '../../../libs/native/native.helper.ts';

let server: PreviewServer | null = null;
afterEach(() => {
	server?.stop();
	server = null;
});

test('cold Preview fetches one size-appropriate logo resource', async () => {
	const started = performance.now();
	server = await createPreviewServer({ port: 0 });
	const serverReadyMs = Math.round(performance.now() - started);
	const browser = await openPerformanceBrowser(server.url);
	const logoPaths = [BRAND_ASSETS.logo, ...BRAND_LOGO_VARIANTS].map(({ filename }) => `/${BRAND_ASSET_DIRECTORY}/${filename}`);
	try {
		const receipt = await browser.client.evaluate(`(async () => {
			const logo = document.querySelector('header .app-shell__logo');
			await logo.decode();
			const resources = performance.getEntriesByType('resource');
			const logoPaths = ${JSON.stringify(logoPaths)};
			const logoResources = resources.filter(({ name }) => logoPaths.includes(new URL(name).pathname));
			const chosen = logoResources.find(({ name }) => name === logo.currentSrc);
			const navigation = performance.getEntriesByType('navigation')[0];
			return {
				density: devicePixelRatio,
				filename: new URL(logo.currentSrc).pathname.split('/').at(-1),
				width: logo.getBoundingClientRect().width,
				logoRequests: logoResources.length,
				logoEncodedBytes: chosen?.encodedBodySize ?? 0,
				logoTransferBytes: chosen?.transferSize ?? 0,
				shellTransferBytes: navigation.transferSize + resources.reduce((sum, resource) => sum + resource.transferSize, 0),
			};
		})()`) as { density: number; filename: string; width: number; logoRequests: number; logoEncodedBytes: number; logoTransferBytes: number; shellTransferBytes: number };
		const variant = BRAND_LOGO_VARIANTS.find(({ density }) => density >= receipt.density) ?? BRAND_LOGO_VARIANTS.at(-1);
		if (!variant) throw new Error('No responsive logo variant is configured.');
		expect(receipt.filename).toBe(variant.filename);
		expect(receipt.width).toBe(BRAND_LOGO_WIDTH);
		expect(receipt.logoRequests).toBe(1);
		expect(receipt.logoEncodedBytes).toBeGreaterThan(0);
		expect(receipt.logoTransferBytes).toBeGreaterThan(0);
		expect(receipt.logoEncodedBytes).toBeLessThan(BRAND_LOGO_MAX_BYTES);
		console.info('Preview branding transfer receipt', JSON.stringify({ serverReadyMs, ...receipt }));
	} finally {
		await browser.close();
	}
}, 30_000);

test('late capability startup preserves an accepted file-backed render', async () => {
	server = await createPreviewServer({ port: 0 });
	const browser = await openPerformanceBrowser(server.url, 1440, 900);
	try {
		await browser.client.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
			const originalFetch = window.fetch;
			let releaseCapabilities;
			const capabilitiesGate = new Promise(resolve => { releaseCapabilities = resolve; });
			window.releaseStartupCapabilities = releaseCapabilities;
			window.fetch = async (...args) => {
				if (new URL(String(args[0]), location.href).pathname === '/api/capabilities') {
					window.capabilitiesWaiting = true;
					await capabilitiesGate;
				}
				return originalFetch(...args);
			};
		})()` });
		await browser.client.send('Page.reload', { ignoreCache: true });
		await waitFor(async () => await browser.client.evaluate('window.capabilitiesWaiting === true', 2_000) ? true : null, 15_000);
		const result = await browser.client.evaluate(`(async () => {
			const byId = (id) => document.getElementById(id);
			const probe = { started: false, aborted: false, finished: false, status: null };
			window.startupRenderProbe = probe;
			const originalFetch = window.fetch;
			window.fetch = async (...args) => {
				if (new URL(String(args[0]), location.href).pathname === '/api/render') {
					probe.started = true;
					args[1]?.signal?.addEventListener('abort', () => { probe.aborted = true; }, { once: true });
				}
				try {
					const response = await originalFetch(...args);
					if (new URL(String(args[0]), location.href).pathname === '/api/render') {
						probe.finished = true;
						probe.status = response.status;
					}
					return response;
				} catch (error) {
					if (new URL(String(args[0]), location.href).pathname === '/api/render') probe.finished = true;
					throw error;
				}
			};
			const set = (id, value, event = 'input') => {
				const element = byId(id);
				if (typeof value === 'boolean') element.checked = value;
				else element.value = value;
				element.dispatchEvent(new Event(event, { bubbles: true }));
			};
			set('lang', 'en', 'change');
			set('livePreview', false, 'change');
			set('size', 'css', 'change');
			set('html', '<main>Startup race page</main>');
			set('css', '@page{size:20mm 12mm;margin:0}main{font:7pt sans-serif}');
			set('repeatData', '[]');
			set('repeatTemplate', '');
			set('repeatEnabled', true, 'change');
			set('repeatCount', '1');
			set('allowLargeOutput', true, 'change');
			byId('render').click();
			const requestDeadline = Date.now() + 15_000;
			while (Date.now() < requestDeadline && !probe.started && !probe.aborted) await new Promise(resolve => setTimeout(resolve, 10));
			if (!probe.started) throw new Error('Final render did not start while capability initialization was held');
			window.releaseStartupCapabilities();
			const deadline = Date.now() + 30_000;
			while (Date.now() < deadline && !probe.finished && !probe.aborted) await new Promise(resolve => setTimeout(resolve, 25));
			while (Date.now() < deadline && !document.querySelector('#pages canvas') && !probe.aborted) await new Promise(resolve => setTimeout(resolve, 25));
			return {
				probe,
				repeatCount: byId('repeatCount').value,
				repeatData: byId('repeatData').value,
				repeatTemplate: byId('repeatTemplate').value,
				allowLargeOutput: byId('allowLargeOutput').checked,
				canvas: Boolean(document.querySelector('#pages canvas')),
				open: byId('openPdf').href,
				download: byId('downloadPdf').href,
				generation: await fetch('/api/session').then(response => response.json()).then(session => session.generation ?? null),
			};
		})()`) as {
			probe: { started: boolean; aborted: boolean; finished: boolean; status: number | null };
			repeatCount: string;
			repeatData: string;
			repeatTemplate: string;
			allowLargeOutput: boolean;
			canvas: boolean;
			open: string;
			download: string;
			generation: { finalPageCount?: number; byteLength?: number; publicationId?: string; pdfSha256?: string } | null;
		};
		expect(result.probe.started).toBe(true);
		expect(result.probe.aborted).toBe(false);
		expect(result.probe.finished).toBe(true);
		expect(result.probe.status).toBe(200);
		expect(result.repeatCount).toBe('1');
		expect(result.repeatData).toBe('[]');
		expect(result.repeatTemplate).toBe('');
		expect(result.allowLargeOutput).toBe(true);
		expect(result.generation?.finalPageCount).toBe(1);
		expect(result.generation?.byteLength).toBeGreaterThan(0);
		expect(result.canvas).toBe(true);
		const generation = result.generation;
		if (!generation?.publicationId || !generation.pdfSha256 || !generation.byteLength) {
			throw new Error('Final session is missing immutable export metadata');
		}
		expect(result.open).toContain(encodeURIComponent(generation.publicationId));
		expect(result.download).toContain(encodeURIComponent(generation.publicationId));
		expect(await browser.client.evaluate("document.getElementById('summaryState').textContent")).toBe('Exact final revision');
		const summary = await captureProjectSummary(browser);
		expect(Object.values(summary.files).some((source) => source.includes('Startup race page'))).toBe(true);
		const exportDigests = await Promise.all([result.open, result.download].map(async (path) => {
			const response = await fetch(new URL(path, server!.url));
			expect(response.ok).toBe(true);
			const digest = createHash('sha256');
			const bytes = Buffer.from(await response.arrayBuffer());
			digest.update(bytes);
			return { byteLength: bytes.byteLength, sha256: digest.digest('hex') };
		}));
		expect(exportDigests).toEqual([
			{ byteLength: generation.byteLength, sha256: generation.pdfSha256 },
			{ byteLength: generation.byteLength, sha256: generation.pdfSha256 },
		]);
	} finally {
		await browser.close();
	}
}, 60_000);

test('400000-page file-backed preview', async () => {
	server = await createPreviewServer({ port: 0 });
	const { url } = server;
	const browser = await openPerformanceBrowser(url, 1440, 900);
	try {
		// The HTML can finish loading before the initial template enables rendering.
		await waitFor(async () => await browser.client.evaluate(
			"document.querySelector('#render:enabled') !== null",
		) ? true : null, 15_000);
		const controls = await browser.client.evaluate(`(async () => {
			const count = document.getElementById('repeatCount');
			const optIn = document.getElementById('allowLargeOutput');
			const status = document.getElementById('status');
			const render = document.getElementById('render');
			const set = (id, value, event = 'input') => {
				const element = document.getElementById(id);
				if (typeof value === 'boolean') element.checked = value;
				else element.value = value;
				element.dispatchEvent(new Event(event, { bubbles: true }));
			};
			set('lang', 'en', 'change');
			set('livePreview', false, 'change');
			set('repeatData', '[]');
			set('repeatTemplate', '');
			set('repeatEnabled', true, 'change');
			set('repeatCount', '200000');
			const defaultOverflow = count.validity.rangeOverflow;
			render.click();
			const defaultRejected = status.classList.contains('error');
			set('allowLargeOutput', true, 'change');
			const optedInValid = count.checkValidity();
			set('repeatTemplate', 'data => data', 'input');
			const dataProjectionDefault = optIn.disabled && count.validity.rangeOverflow;
			set('repeatTemplate', '', 'input');
			set('repeatOrderInterleaved', true, 'change');
			const interleavedDefault = optIn.disabled && count.validity.rangeOverflow;
			set('repeatOrderSequential', true, 'change');
			set('repeatCount', '0');
			render.click();
			const invalidLargeRejected = status.classList.contains('error')
				&& status.textContent.includes('positive whole number');
			const help = document.getElementById(optIn.getAttribute('aria-describedby'));
			const englishHelp = help.textContent.includes('disk space');
			set('lang', 'es', 'change');
			const spanishHelp = help.textContent.includes('espacio en disco');
			set('lang', 'en', 'change');
			return {
				defaultOverflow,
				defaultRejected,
				optedInValid,
				dataProjectionDefault,
				interleavedDefault,
				invalidLargeRejected,
				englishHelp,
				spanishHelp,
			};
		})()`);
		expect(controls).toEqual({
			defaultOverflow: true,
			defaultRejected: true,
			optedInValid: true,
			dataProjectionDefault: true,
			interleavedDefault: true,
			invalidLargeRejected: true,
			englishHelp: true,
			spanishHelp: true,
		});
		const result = await browser.client.evaluate(`(async () => {
			const byId = (id) => document.getElementById(id);
			const set = (id, value, event = 'input') => {
				const field = byId(id);
				if (typeof value === 'boolean') field.checked = value;
				else field.value = value;
				field.dispatchEvent(new Event(event, { bubbles: true }));
			};
			const seen = [];
			const originalFetch = window.fetch;
			window.fetch = async (...args) => {
				const response = await originalFetch(...args);
				seen.push({ status: response.status, range: response.headers.get('content-range') });
				return response;
			};
			set('livePreview', false, 'change');
			set('size', 'css', 'change');
			set('html', '<main>First source page</main><main>Second source page</main>');
			set('css', '@page{size:20mm 12mm;margin:0}body{margin:0}'
				+ 'main{position:relative;font:7pt sans-serif}'
				+ 'main::after{content:"";position:absolute;left:3mm;top:3mm;width:5mm;height:4mm;'
				+ 'background:#d02020;print-color-adjust:exact}'
				+ 'main+main{break-before:page}main+main::after{background:#2030d0}');
			set('repeatData', '[]');
			set('repeatTemplate', '');
			set('repeatEnabled', true, 'change');
			set('repeatCount', '200000');
			set('allowLargeOutput', true, 'change');
			byId('render').click();
			const deadline = Date.now() + 180000;
			while (Date.now() < deadline && byId('status').textContent.includes('positive whole number')) {
				await new Promise(resolve => setTimeout(resolve, 50));
			}
			while (Date.now() < deadline
				&& !document.querySelector('#pages canvas')
				&& !byId('status').classList.contains('is-error')
				&& !byId('status').classList.contains('error')) {
				await new Promise(resolve => setTimeout(resolve, 50));
			}
			const session = await fetch('/api/session').then(response => response.json());
			const generation = session.generation;
			if (!generation) {
				return {
					pages: 0,
					byteLength: 0,
					canvases: 0,
					ranges: [],
					open: '',
					download: '',
					publicationId: '',
					expected: '',
					measurementRows: [],
					sourceGeometry: null,
					status: byId('status').textContent + ' [' + byId('status').className + ']',
				};
			}
			return {
				pages: generation.finalPageCount,
				byteLength: generation.byteLength,
				canvases: document.querySelectorAll('#pages canvas').length,
				ranges: seen.filter(item => item.status === 206).map(item => item.range),
				open: byId('openPdf').href,
				download: byId('downloadPdf').href,
				publicationId: generation.publicationId,
				expected: generation.pdfSha256,
				measurementRows: [...document.querySelectorAll('#measures tr')].map(row => row.textContent || ''),
				sourceGeometry: session.info.repeatGeometry ?? null,
				status: byId('status').textContent,
			};
		})()`) as {
			pages: number;
			byteLength: number;
			canvases: number;
			ranges: string[];
			open: string;
			download: string;
			publicationId: string;
			expected: string;
			measurementRows: string[];
			sourceGeometry: { sourceBoxesComplete?: boolean; sourceBoxesMm?: { w: number; h: number; pages: number }[] } | null;
			status: string;
		};
		const jumpPages = [1, 2, 200000, 200001, 400000];
		const paintedPages = await browser.client.evaluate(`(async () => {
			const pageJump = document.getElementById('pageJump');
			const countCanvases = () => document.querySelectorAll('#pages canvas').length;
			const painted = [];
			for (const page of ${JSON.stringify(jumpPages)}) {
				pageJump.value = String(page);
				pageJump.dispatchEvent(new Event('input', { bubbles: true }));
				pageJump.dispatchEvent(new Event('change', { bubbles: true }));
				const sheetCanvas = '.pdf-sheet[data-page="' + page + '"] canvas';
				const deadline = Date.now() + 30000;
				let canvas = document.querySelector(sheetCanvas);
				let peakCanvases = countCanvases();
				while (Date.now() < deadline && !canvas) {
					await new Promise(resolve => setTimeout(resolve, 50));
					canvas = document.querySelector(sheetCanvas);
					peakCanvases = Math.max(peakCanvases, countCanvases());
				}
				// Sample inside the 3–8 mm by 3–7 mm marker on the 20 × 12 mm sheet.
				const pixels = canvas?.getContext('2d')?.getImageData(
					Math.floor(canvas.width * 5.5 / 20), Math.floor(canvas.height * 5 / 12), 1, 1,
				).data;
				painted.push({ page, rgba: pixels ? [...pixels] : null, peakCanvases });
			}
			return painted;
		})()`) as Array<{ page: number; rgba: number[] | null; peakCanvases: number }>;
		expect(result.pages, result.status).toBe(400000);
		expect(result.sourceGeometry).toMatchObject({
			sourceBoxesComplete: true,
			sourceBoxesMm: [{ pages: 2 }],
		});
		expect(result.measurementRows.some(row => row.includes('Source pages 1-2 of 2, repeated 200,000 times')
			&& row.includes('20.07 × 12.02 mm') && row.includes('400,000 output pages'))).toBe(true);
		expect(result.canvases, result.status).toBeGreaterThan(0);
		expect(result.canvases).toBeLessThanOrEqual(9);
		expect(paintedPages.map(({ page }) => page)).toEqual(jumpPages);
		for (const { page, rgba, peakCanvases } of paintedPages) {
			expect(peakCanvases, `page ${page}`).toBeLessThanOrEqual(9);
			const marker = page % 2 === 1 ? [208, 32, 32] : [32, 48, 208];
			expect(rgba?.[3], `page ${page} opacity`).toBe(255);
			expect(rgba?.slice(0, 3).every((channel, index) => Math.abs(channel - marker[index]!) <= 8),
				`page ${page} marker: expected ${marker.join(',')}; sampled ${rgba?.join(',') ?? 'no canvas'}`).toBe(true);
		}
		expect(result.ranges.length).toBeGreaterThan(0);
		expect(result.open).toContain('/api/pdf?publicationId=');
		expect(result.download).toContain('download=1');
		expect(result.open).toContain(encodeURIComponent(result.publicationId));
		expect(result.download).toContain(encodeURIComponent(result.publicationId));
		const rangeBytes = result.ranges.reduce((total, value) => {
			const match = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(value ?? '');
			if (!match) throw new Error(`Unexpected Content-Range: ${value}`);
			return total + Number(match[2]) - Number(match[1]) + 1;
		}, 0);
		expect(result.ranges.length).toBeLessThanOrEqual(25);
		expect(rangeBytes).toBeLessThan(result.byteLength * 0.25);
		const digestResponse = async (url: string) => {
			const response = await fetch(url);
			expect(response.ok).toBe(true);
			const hash = createHash('sha256');
			let bytes = 0;
			for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
				hash.update(chunk);
				bytes += chunk.byteLength;
			}
			return { bytes, digest: hash.digest('hex') };
		};
		const open = await digestResponse(new URL(result.open, server.url).href);
		const download = await digestResponse(new URL(result.download, server.url).href);
		expect(open.bytes).toBe(result.byteLength);
		expect(download.bytes).toBe(result.byteLength);
		expect(open.digest).toBe(result.expected);
		expect(download.digest).toBe(result.expected);
		console.log('File-backed Preview fidelity:', JSON.stringify({
			pages: result.pages,
			paintedPages,
			startupRanges: { count: result.ranges.length, bytes: rangeBytes },
			open,
			download,
		}));
		const originalSummary = await captureProjectSummary(browser);
		expect(await browser.client.evaluate("document.getElementById('summaryState').textContent")).toBe('Exact final revision');
		expect(Object.keys(originalSummary.files).length).toBeGreaterThan(1);
		await browser.client.send('Page.addScriptToEvaluateOnNewDocument', { source: `{
			window.restoredPdfResponses = [];
			const originalFetch = window.fetch;
			window.fetch = async (...args) => {
				const response = await originalFetch(...args);
				if (response.url && new URL(response.url).pathname === '/api/pdf') {
					window.restoredPdfResponses.push(response.status);
				}
				return response;
			};
		}` });
		const { navigation: restoredNavigation, state: restoredMeasurements } = await readAfterNavigation<{ rows: string[]; canvases: number }>(
			browser.client, () => browser.client.send('Page.navigate', { url }), `(() => {
			const rows = [...document.querySelectorAll('#measures tr')].map(row => row.textContent || '');
			const pageCount = document.getElementById('pageJumpTotal')?.textContent;
			const canvases = document.querySelectorAll('#pages canvas').length;
			return rows.some(row => row.includes('Source pages 1-2 of 2, repeated 200,000 times')
				&& row.includes('400,000 output pages')) && pageCount === '400000' && canvases > 0
				? { rows, canvases } : null;
		})()`, 60_000);
		expect(restoredMeasurements.rows.some((row: string) => row.includes('Source pages 1-2 of 2, repeated 200,000 times'))).toBe(true);
		expect(restoredMeasurements.canvases).toBeLessThanOrEqual(9);
		expect(await captureProjectSummary(browser)).toEqual(originalSummary);
		expect(await browser.client.evaluate("document.getElementById('summaryState').textContent")).toBe('Previous final revision');
		expect(await browser.client.evaluate("[document.getElementById('openPdf').href, document.getElementById('downloadPdf').href]"))
			.toEqual([result.open, result.download]);
		const restoredPdfResponses = await browser.client.evaluate('window.restoredPdfResponses') as number[];
		expect(restoredPdfResponses.length).toBeGreaterThan(0);
		expect(restoredPdfResponses.every((status) => status === 206)).toBe(true);
		expect(browser.client.navigation.isReady(restoredNavigation)).toBe(true);
	} finally {
		await browser.close();
	}
}, 240_000);

const root = join(import.meta.dir, '../../..');
let enginePath: string;

beforeAll(() => {
	prepareNativeWorker();
	enginePath = preparePreviewTestBrowser();
	nativeEngineStatus();
}, 660_000);
const REPORT_BASELINE_BYTE_LENGTH = 2_500_000;
const REPORT_MAX_BYTE_LENGTH = REPORT_BASELINE_BYTE_LENGTH * 0.25;
const MIN_VIEWER_IMAGE_PSNR = 32;
const INTEGRATED_REGRESSION_CASES = [
	{ id: 'archive-alias-portability', name: 'archive alias portability' },
	{ id: 'recipe-semantic-publication', name: 'recipe semantic publication' },
	{ id: 'rail-1280-no-overlap-width-recovery', name: '1280 rail no-overlap and width recovery' },
	{ id: 'studio-390-progress-nonblank', name: '390 studio progress and nonblank viewer' },
	{ id: 'viewer-exact-width-scroll-retention', name: 'exact viewer width and scroll retention' },
] as const;

async function waitFor<T>(
	read: () => Promise<T | null>,
	timeout = 30_000,
	check?: () => void,
): Promise<T> {
	const deadline = Date.now() + timeout;
	let last: unknown;
	while (Date.now() < deadline) {
		check?.();
		try {
			const value = await read();
			if (value !== null) return value;
		} catch (error) { last = error; }
		await new Promise((resolve) => setTimeout(resolve, 25));
	}
	throw new Error(`Browser condition timed out: ${String(last ?? '')}`);
}

async function readAfterNavigation<T>(
	client: PreviewCdpClient,
	navigate: () => Promise<unknown>,
	expression: string,
	timeout: number,
) {
	const previous = client.navigation.snapshot();
	if (!previous) throw new Error('Owned page navigation was not initialized');
	await navigate();
	return waitFor(async () => {
		// The outgoing document can still satisfy the restoration predicate until the new loader commits.
		const navigation = client.navigation.snapshot();
		if (!navigation || navigation.generation <= previous.generation || navigation.loaderId === previous.loaderId) return null;
		const state = await client.evaluateAtCurrentReadyDocument(expression, 2_000) as T | null;
		return state != null && client.navigation.isReady(navigation) ? { navigation, state } : null;
	}, timeout, () => {
		if (!client.navigation.isAttached) throw new Error('Owned page detached while restoring the Preview');
	});
}

async function openPerformanceBrowser(
	url: string,
	width = 1440,
	height = 900,
): Promise<PerformanceBrowser> {
	return await openOwnedPreviewBrowser({
		root,
		enginePath,
		url,
		profilePrefix: 'performance-browser-',
		width,
		height,
		defaultEvaluateTimeoutMs: 180_000,
		evaluateTimeoutMessage: (_expression, timeoutMs) => `CDP evaluation timed out after ${timeoutMs} ms`,
		readyExpression: "document.readyState === 'complete' && Boolean(document.getElementById('render'))",
		readyEvaluationTimeoutMs: 1_000,
		readyTimeoutMs: 15_000,
		startupStderr: 'capture',
		startupError: (error, browserWidth, browserHeight, diagnostic) => `Preview browser startup failed for ${browserWidth}×${browserHeight}: ${error}\n${diagnostic}`,
	});
}

type PerformanceBrowser = OwnedPreviewBrowser;

test('Summary export waits for a delayed final publication', async () => {
	server = await createPreviewServer({ port: 0 });
	const browser = await openPerformanceBrowser(server.url);
	try {
		await waitFor(async () => await browser.client.evaluate(`
			document.getElementById('status').textContent.includes('Empty document loaded') ? true : null
		`));
		expect(await browser.client.evaluate(`(() => {
			const live = document.getElementById('livePreview');
			live.checked = false;
			live.dispatchEvent(new Event('change', { bubbles: true }));
			const html = document.getElementById('html');
			html.value = '<main>Delayed Summary publication</main>';
			html.dispatchEvent(new Event('input', { bubbles: true }));
			setTimeout(() => document.getElementById('render').click(), 250);
			return document.getElementById('copySummary').disabled;
		})()`)).toBe(true);
		const summary = await captureProjectSummary(browser);
		expect(Object.values(summary.files)).toContain(summary.copied);
		expect(Object.values(summary.files).some((source) => source.includes('Delayed Summary publication'))).toBe(true);
	} finally {
		await browser.close();
	}
}, 120_000);

async function captureProjectSummary(browser: PerformanceBrowser) {
	await browser.client.evaluate(`(() => {
		const tab = document.getElementById('editorTabSummary');
		tab.click();
		const mode = document.getElementById('summaryMode');
		mode.value = 'files';
		mode.dispatchEvent(new Event('change', { bubbles: true }));
	})()`);
	await waitFor(async () => await browser.client.evaluate(`(() => {
		const copy = document.getElementById('copySummary');
		const project = document.getElementById('downloadSummaryProject');
		return !copy.disabled && !project.hidden && !project.disabled && document.getElementById('summarySource').textContent.length > 0;
	})()`) === true ? true : null);
	const result = await browser.client.evaluate(`(async () => {
		const byId = (id) => document.getElementById(id);
		const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
		const originalCreateUrl = URL.createObjectURL;
		const clipboard = Promise.withResolvers();
		const zip = Promise.withResolvers();
		const timeout = setTimeout(() => {
			clipboard.reject(new Error('Summary clipboard was not called'));
			zip.reject(new Error('Summary ZIP was not downloaded'));
		}, 5_000);
		Object.defineProperty(navigator, 'clipboard', {
			configurable: true,
			value: { writeText: async (text) => clipboard.resolve(text) },
		});
		URL.createObjectURL = (blob) => {
			if (blob.type === 'application/zip') zip.resolve(blob);
			return originalCreateUrl.call(URL, blob);
		};
		try {
			const shown = byId('summarySource').textContent;
			const pending = Promise.all([clipboard.promise, zip.promise]);
			byId('copySummary').click();
			byId('downloadSummaryProject').click();
			const [copied, archive] = await pending;
			return { shown, copied, archive: [...new Uint8Array(await archive.arrayBuffer())] };
		} finally {
			clearTimeout(timeout);
			URL.createObjectURL = originalCreateUrl;
			if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard);
			else delete navigator.clipboard;
		}
	})()`) as { shown: string; copied: string; archive: number[] };
	expect(result.shown.length).toBeGreaterThan(0);
	expect(result.copied).toBe(result.shown);
	const entries = unzipSync(Uint8Array.from(result.archive));
	const decoder = new TextDecoder();
	return { copied: result.copied, files: Object.fromEntries(Object.entries(entries).map(([name, data]) => [name, decoder.decode(data)])) };
}

async function clickPublishedPdfDownload(browser: PerformanceBrowser): Promise<Buffer> {
	const socket = await findDevToolsBrowser(browser.profile);
	if (!socket) throw new Error('Owned profile has no browser-level CDP socket');
	const directory = mkdtempSync(join(browser.profile, 'pdf-download-'));
	const control = new PreviewCdpClient(new WebSocket(socket), 'browser', {
		defaultEvaluateTimeoutMs: 5_000,
		evaluateTimeoutMessage: (_expression, timeoutMs) => `Download CDP evaluation timed out after ${timeoutMs} ms`,
	});
	try {
		await control.ready();
		const link = await waitFor(async () => await browser.client.evaluate(`(() => {
			const link = document.getElementById('downloadPdf');
			if (!link?.href || link.getAttribute('aria-disabled') !== 'false') return null;
			const bounds = link.getBoundingClientRect();
			const x = bounds.left + bounds.width / 2;
			const y = bounds.top + bounds.height / 2;
			return document.elementFromPoint(x, y)?.closest('#downloadPdf') ? { x, y, href: link.href } : null;
		})()`) as { x: number; y: number; href: string } | null, 15_000);
		const downloads = new Map<string, { filename: unknown; state?: string }>();
		control.socket.addEventListener('message', ({ data }) => {
			const { method, params } = JSON.parse(String(data)) as CdpReply;
			if (!params || typeof params.guid !== 'string') return;
			if (method === 'Browser.downloadWillBegin' && params.url === link.href) {
				downloads.set(params.guid, { filename: params.suggestedFilename });
			} else if (method === 'Browser.downloadProgress' && typeof params.state === 'string') {
				const download = downloads.get(params.guid);
				if (download) download.state = params.state;
			}
		});
		await control.send('Browser.setDownloadBehavior', { behavior: 'allowAndName', downloadPath: directory, eventsEnabled: true });
		const mouse = { x: link.x, y: link.y, button: 'left', clickCount: 1 };
		await browser.client.send('Input.dispatchMouseEvent', { ...mouse, type: 'mousePressed', buttons: 1 });
		await browser.client.send('Input.dispatchMouseEvent', { ...mouse, type: 'mouseReleased', buttons: 0 });
		const completed = await waitFor(async () => {
			for (const [guid, { filename, state }] of downloads) {
				if (state === 'completed' || state === 'canceled') return { guid, filename, state };
			}
			return null;
		}, 15_000);
		expect(completed.state).toBe('completed');
		expect(completed.filename).toBe('yampdf-preview.pdf');
		const path = join(directory, completed.guid);
		return await waitFor(async () => existsSync(path) ? readFileSync(path) : null, 5_000);
	} finally {
		control.close();
		rmSync(directory, { recursive: true, force: true });
	}
}

async function closePerformanceBrowser(browser: PerformanceBrowser): Promise<void> {
	await browser.close();
}

const SEMANTIC_BROWSER_HELPERS = `
  const byId = (id) => document.getElementById(id);
  const browserWait = async (read, description, timeout = 60000) => {
    const deadline = Date.now() + timeout;
    let lastError = null;
    while (Date.now() < deadline) {
      try {
        const value = await read();
        if (value !== null && value !== false) return value;
      } catch (error) {
        lastError = error;
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error('S4 browser condition timed out: ' + description + ' ' + String(lastError || '') + ' '
      + JSON.stringify({ publication: window.__s4PublicationDiagnostic || null, geometry: window.__s4GeometryDiagnostic || null }));
  };
  const digestHex = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((byte) => byte.toString(16).padStart(2, '0')).join('');
  const canvasEvidence = () => [...document.querySelectorAll('#pages .pdf-sheet canvas')].map((canvas) => {
    const sample = document.createElement('canvas');
    sample.width = 96;
    sample.height = 96;
    const sampleContext = sample.getContext('2d');
    if (!sampleContext || canvas.width <= 0 || canvas.height <= 0) {
      return { page: Number(canvas.closest('.pdf-sheet')?.dataset.page), width: canvas.width, height: canvas.height, nonBlank: false };
    }
    sampleContext.drawImage(canvas, 0, 0, sample.width, sample.height);
    const pixels = sampleContext.getImageData(0, 0, sample.width, sample.height).data;
    let nonBlank = false;
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index + 3] > 0 && (pixels[index] < 248 || pixels[index + 1] < 248 || pixels[index + 2] < 248)) {
        nonBlank = true;
        break;
      }
    }
    return { page: Number(canvas.closest('.pdf-sheet')?.dataset.page), width: canvas.width, height: canvas.height, nonBlank };
  });
  let sessionReads = 0;
  const readExactPublication = async (expectedTemplateId, previousPublicationId = '') => {
    const root = document.documentElement;
    const pages = byId('pages');
    // A previous or partially painted PDF cannot satisfy the server checks below.
    // Recheck identity after the fetch as a newer publication can win during I/O.
    const committed = root.dataset.committedPublicationId;
    if (!committed || committed === previousPublicationId
      || root.dataset.committedTemplateId !== expectedTemplateId
      || pages?.dataset.pdfPublicationId !== committed
      || pages.dataset.renderedPublicationId !== committed) {
      window.__s4PublicationDiagnostic = {
        expectedTemplateId, previousPublicationId, committed,
        committedTemplateId: root.dataset.committedTemplateId,
        viewerPublicationId: pages?.dataset.pdfPublicationId,
        renderedPublicationId: pages?.dataset.renderedPublicationId,
      };
      return null;
    }
    sessionReads++;
    const sessionResponse = await fetch('/api/session', { cache: 'no-store' });
    if (!sessionResponse.ok) return null;
    const session = await sessionResponse.json();
    const generation = session.generation;
    const expectedToken = root.dataset.expectedPublicationToken || '';
    const expectedApplicationId = root.dataset.expectedTemplateApplicationId || '';
    const jobDocuments = Array.isArray(session.job?.documents) ? session.job.documents : [];
    const state = {
      expectedTemplateId,
      expectedApplicationId,
      committedPublicationId: root.dataset.committedPublicationId || '',
      job: {
        operation: session.job?.operation || null,
        size: session.job?.size ?? null,
        htmlLength: typeof session.job?.html === 'string' ? session.job.html.length : null,
        htmlStart: typeof session.job?.html === 'string' ? session.job.html.slice(0, 120) : null,
        styleLengths: Array.isArray(session.job?.styles)
          ? session.job.styles.map((style) => typeof style?.content === 'string' ? style.content.length : null)
          : [],
        documentCount: jobDocuments.length,
        documents: jobDocuments.map((document) => ({
          operation: document?.operation || null,
          size: document?.size ?? null,
          htmlLength: typeof document?.html === 'string' ? document.html.length : null,
          htmlStart: typeof document?.html === 'string' ? document.html.slice(0, 120) : null,
        })),
      },
      committedTemplateId: root.dataset.committedTemplateId || '',
      committedApplicationId: root.dataset.committedTemplateApplicationId || '',
      viewerPublicationId: pages?.dataset.pdfPublicationId || '',
      renderedPublicationId: pages?.dataset.renderedPublicationId || '',
      generation,
    };
    window.__s4PublicationDiagnostic = state;
    if (!generation || !pages || session.hasPdf !== true
      || session.revision !== generation.generationRevision
      || expectedTemplateId !== generation.templateId
      || expectedTemplateId !== root.dataset.expectedTemplateId
      || expectedTemplateId !== root.dataset.committedTemplateId
      || generation.templateId !== root.dataset.committedTemplateId
      || expectedToken.length === 0
      || generation.publicationIndependentToken !== expectedToken
      || generation.publicationIndependentToken !== root.dataset.committedPublicationToken
      || expectedApplicationId !== 'template-application:' + expectedToken + ':' + expectedTemplateId
      || generation.applicationIntentId !== expectedApplicationId
      || generation.applicationIntentId !== root.dataset.committedTemplateApplicationId
      || generation.publicationId !== root.dataset.committedPublicationId
      || generation.publicationId !== pages.dataset.pdfPublicationId
      || generation.publicationId !== pages.dataset.renderedPublicationId
      || generation.publicationId === previousPublicationId
      || generation.byteLength !== Number(root.dataset.committedPdfByteLength)
      || generation.finalPageCount !== Number(root.dataset.committedPdfPageCount)
      || generation.finalPageCount !== session.info?.pages
      || session.info?.boxesMm?.length !== session.info?.pages
      || !session.info.boxesMm.every((box) => Number.isFinite(box.w) && box.w > 0 && Number.isFinite(box.h) && box.h > 0)) return null;
    const canvasState = canvasEvidence();
    state.canvases = canvasState;
    if (canvasState.length === 0 || canvasState.some((canvas) => !canvas.nonBlank)) return null;
    const viewer = byId('viewer');
    const rail = byId('measurementRail');
    const viewerRect = viewer?.getBoundingClientRect();
    const railRect = rail?.getBoundingClientRect();
    const railVisible = rail?.getAttribute('aria-hidden') === 'false';
    const railDisjoint = !railVisible || !viewerRect || !railRect
      || (innerWidth > 640 ? viewerRect.right <= railRect.left + 0.5 : viewerRect.bottom <= railRect.top + 0.5);
    const canvasDisjoint = !railVisible || !railRect || [...document.querySelectorAll('#pages .pdf-sheet canvas')].every((canvas) => {
      const canvasRect = canvas.getBoundingClientRect();
      return canvasRect.right <= railRect.left + 0.5
        || canvasRect.left >= railRect.right - 0.5
        || canvasRect.bottom <= railRect.top + 0.5
        || canvasRect.top >= railRect.bottom - 0.5;
    });
    const horizontalOverflowPx = Math.max(0,
      document.documentElement.scrollWidth - innerWidth,
      document.body.scrollWidth - innerWidth);
    const layoutNoOverlap = railDisjoint && canvasDisjoint && horizontalOverflowPx <= 0.5;
    state.layout = { layoutNoOverlap, horizontalOverflowPx, railVisible };
    if (!layoutNoOverlap) return null;
    const [inlineResponse, downloadResponse] = await Promise.all([
      fetch('/api/pdf', { cache: 'no-store' }),
      fetch('/api/pdf?download=1', { cache: 'no-store' }),
    ]);
    if (!inlineResponse.ok || !downloadResponse.ok) return null;
    const [inlineBytes, downloadBytes] = await Promise.all([inlineResponse.arrayBuffer(), downloadResponse.arrayBuffer()]);
    const inline = new Uint8Array(inlineBytes);
    const download = new Uint8Array(downloadBytes);
    const pdfSha256 = await digestHex(inlineBytes);
    const sourceByteLength = new TextEncoder().encode(JSON.stringify(session.job)).byteLength;
    const exactDownload = inline.length === download.length && inline.every((byte, index) => byte === download[index]);
    const exactHeaders = inlineResponse.headers.get('x-yampdf-publication-id') === generation.publicationId
      && inlineResponse.headers.get('x-yampdf-template-id') === generation.templateId
      && inlineResponse.headers.get('x-yampdf-application-intent-id') === generation.applicationIntentId
      && inlineResponse.headers.get('x-yampdf-generation-revision') === String(generation.generationRevision)
      && inlineResponse.headers.get('x-yampdf-byte-length') === String(generation.byteLength)
      && inlineResponse.headers.get('x-yampdf-page-count') === String(generation.finalPageCount)
      && inlineResponse.headers.get('x-yampdf-render-duration-ms') === String(generation.renderDurationMs)
      && inlineResponse.headers.get('x-yampdf-pdf-sha256') === generation.pdfSha256
      && downloadResponse.headers.get('content-disposition')?.includes('attachment') === true
      && downloadResponse.headers.get('x-yampdf-publication-id') === generation.publicationId
      && downloadResponse.headers.get('x-yampdf-pdf-sha256') === generation.pdfSha256;
    const exactSession = generation.byteLength === inline.byteLength
      && generation.pdfSha256 === pdfSha256
      && generation.sourceByteLength === sourceByteLength
      && generation.sourceRenderCount >= 1
      && generation.renderDurationMs >= 0
      && Number.isInteger(generation.generationRevision)
      && generation.generationRevision > 0;
    const exactPdfMagic = inline.length >= 4
      && String.fromCharCode(inline[0], inline[1], inline[2], inline[3]) === '%PDF';
    if (!exactDownload || !exactHeaders || !exactSession || !exactPdfMagic) return null;
    return {
      templateId: expectedTemplateId,
      sessionReads,
      viewport: [innerWidth, innerHeight],
      revision: session.revision,
      publicationId: generation.publicationId,
      applicationIntentId: generation.applicationIntentId,
      publicationIndependentToken: generation.publicationIndependentToken,
      generationRevision: generation.generationRevision,
      pdfSha256: generation.pdfSha256,
      byteLength: generation.byteLength,
      sourceByteLength: generation.sourceByteLength,
      renderDurationMs: generation.renderDurationMs,
      sourceRenderCount: generation.sourceRenderCount,
      pageCount: generation.finalPageCount,
      viewerPublicationId: pages.dataset.pdfPublicationId,
      renderedPublicationId: pages.dataset.renderedPublicationId,
      identityExact: true,
      bytesExact: true,
      nonBlank: true,
      layoutNoOverlap: true,
      horizontalOverflowPx,
      railVisible,
      canvases: canvasState,
    };
  };
  const publishBuiltin = async (templateId, timeout = 60000) => {
    const select = await browserWait(() => {
      const selector = byId('examples');
      if (document.readyState !== 'complete' || !byId('pages') || !selector) return null;
      return Array.from(selector.options).some(option => option.value === templateId) ? selector : null;
    }, 'template option ' + templateId, 30000);
    const previousPublicationId = document.documentElement.dataset.committedPublicationId || '';
    select.value = templateId;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return browserWait(() => readExactPublication(templateId, previousPublicationId), 'publication ' + templateId, timeout);
  };
`;

interface CanvasEvidence {
	readonly page: number;
	readonly width: number;
	readonly height: number;
	readonly nonBlank: boolean;
}

interface BrowserPublicationEvidence {
	readonly sessionReads: number;
	readonly templateId: string;
	readonly viewport: readonly [number, number];
	readonly revision: number;
	readonly publicationId: string;
	readonly applicationIntentId: string;
	readonly publicationIndependentToken: string;
	readonly generationRevision: number;
	readonly pdfSha256: string;
	readonly byteLength: number;
	readonly sourceByteLength: number;
	readonly renderDurationMs: number;
	readonly sourceRenderCount: number;
	readonly pageCount: number;
	readonly viewerPublicationId: string;
	readonly renderedPublicationId: string;
	readonly identityExact: boolean;
	readonly bytesExact: boolean;
	readonly nonBlank: boolean;
	readonly layoutNoOverlap: boolean;
	readonly horizontalOverflowPx: number;
	readonly railVisible: boolean;
	readonly canvases: readonly CanvasEvidence[];
}

async function publishBuiltinTemplate(
	browser: PerformanceBrowser,
	templateId: string,
	timeout = 60_000,
): Promise<BrowserPublicationEvidence> {
	return await browser.client.evaluate(`(async () => {
		${SEMANTIC_BROWSER_HELPERS}
		return await publishBuiltin(${JSON.stringify(templateId)}, ${timeout});
	})()`, timeout + 35_000) as BrowserPublicationEvidence;
}

function expectExactPublication(
	evidence: BrowserPublicationEvidence,
	templateId: string,
	viewport: readonly [number, number],
): void {
	expect(evidence).toMatchObject({
		templateId,
		viewport: [...viewport],
		identityExact: true,
		bytesExact: true,
		nonBlank: true,
		layoutNoOverlap: true,
		railVisible: false,
	});
	expect(evidence.horizontalOverflowPx).toBeLessThanOrEqual(0.5);
	expect(evidence.revision).toBeGreaterThan(0);
	expect(evidence.generationRevision).toBe(evidence.revision);
	expect(evidence.publicationId).toMatch(/^session-/u);
	expect(evidence.applicationIntentId).toBe(`template-application:${evidence.publicationIndependentToken}:${templateId}`);
	expect(evidence.viewerPublicationId).toBe(evidence.publicationId);
	expect(evidence.renderedPublicationId).toBe(evidence.publicationId);
	expect(evidence.pdfSha256).toMatch(/^[0-9a-f]{64}$/u);
	expect(evidence.byteLength).toBeGreaterThan(0);
	expect(evidence.sourceByteLength).toBeGreaterThan(0);
	expect(evidence.renderDurationMs).toBeGreaterThanOrEqual(0);
	expect(evidence.sourceRenderCount).toBeGreaterThan(0);
	expect(evidence.pageCount).toBeGreaterThan(0);
	expect(evidence.canvases.length).toBeGreaterThan(0);
	for (const canvas of evidence.canvases) {
		expect(canvas.page).toBeGreaterThan(0);
		expect(canvas.width).toBeGreaterThan(0);
		expect(canvas.height).toBeGreaterThan(0);
		expect(canvas.nonBlank).toBe(true);
	}
}

async function readCurrentPublication(
	browser: PerformanceBrowser,
	templateId: string,
	timeout = 60_000,
): Promise<BrowserPublicationEvidence> {
	return await browser.client.evaluate(`(async () => {
		${SEMANTIC_BROWSER_HELPERS}
		return await browserWait(() => readExactPublication(${JSON.stringify(templateId)}), 'current publication ${templateId}', ${timeout});
	})()`, timeout + 5_000) as BrowserPublicationEvidence;
}

interface StudioProgressEvidence {
	readonly templateLibraryCount: number;
	readonly templatesPanelSelected: boolean;
	readonly dataPanelSelected: boolean;
	readonly dataControlCount: number;
	readonly repeatEnabled: boolean;
	readonly publication: BrowserPublicationEvidence;
}

async function exerciseStudioProgress(
	browser: PerformanceBrowser,
	templateId: string,
	timeout = 90_000,
): Promise<StudioProgressEvidence> {
	return await browser.client.evaluate(`(async () => {
		${SEMANTIC_BROWSER_HELPERS}
		const previousPublicationId = document.documentElement.dataset.committedPublicationId || '';
		byId('editorTabTemplates').click();
		await browserWait(() => {
			const count = document.querySelectorAll('#templateQuickList [data-example-id]').length;
			return !byId('editorTemplatesPanel').hidden && count === ${BUILTIN_TEMPLATE_IDS.length} ? count : null;
		}, 'template studio progress', 10000);
		const templateLibraryCount = document.querySelectorAll('#templateQuickList [data-example-id]').length;
		const templatesPanelSelected = byId('editorTabTemplates').getAttribute('aria-selected') === 'true';
		byId('editorTabData').click();
		await browserWait(() => !byId('editorDataPanel').hidden
			&& byId('editorTabData').getAttribute('aria-selected') === 'true', 'data studio progress', 10000);
		const preset = [...byId('repeatPreset').options].find((option) => option.value !== 'custom');
		if (!preset) throw new Error('Compatible studio data preset unavailable');
		byId('repeatPreset').value = preset.value;
		byId('repeatPreset').dispatchEvent(new Event('change', { bubbles: true }));
		await browserWait(() => byId('dataItemControls').children.length > 0, 'studio data controls', 10000);
		byId('repeatEnabled').checked = true;
		byId('repeatEnabled').dispatchEvent(new Event('change', { bubbles: true }));
		byId('render').click();
		const publication = await browserWait(async () => {
			const evidence = await readExactPublication(${JSON.stringify(templateId)}, previousPublicationId);
			return evidence && !byId('render').disabled ? evidence : null;
		}, 'studio publication ' + ${JSON.stringify(templateId)}, ${timeout});
		return {
			templateLibraryCount,
			templatesPanelSelected,
			dataPanelSelected: byId('editorTabData').getAttribute('aria-selected') === 'true',
			dataControlCount: byId('dataItemControls').children.length,
			repeatEnabled: byId('repeatEnabled').checked,
			publication,
		};
	})()`, timeout + 15_000) as StudioProgressEvidence;
}

interface RailGeometryEvidence {
	readonly viewport: readonly [number, number];
	readonly baselineWorkspaceWidth: number;
	readonly expandedWorkspaceWidth: number;
	readonly restoredWorkspaceWidth: number;
	readonly baselineFrameWidth: number;
	readonly restoredFrameWidth: number;
	readonly baselineScrollTop: number;
	readonly restoredScrollTop: number;
	readonly baselineDocumentScrollY: number;
	readonly restoredDocumentScrollY: number;
	readonly page: string;
	readonly restoredPage: string;
	readonly noOverlap: boolean;
	readonly reachable: boolean;
	readonly scrollable: boolean;
	readonly controlsWithinRail: boolean;
	readonly focusRetained: boolean;
	readonly exactWidthRestored: boolean;
	readonly exactScrollRestored: boolean;
	readonly documentScrollRestored: boolean;
}

async function measureRailRecovery(browser: PerformanceBrowser): Promise<RailGeometryEvidence> {
	return await browser.client.evaluate(`(async () => {
		${SEMANTIC_BROWSER_HELPERS}
		const resultBody = document.querySelector('.result-body');
		const workspace = document.querySelector('.viewer-workspace');
		const rail = byId('measurementRail');
		const command = byId('measurementRailToggle');
		const frame = byId('viewer');
		if (!resultBody || !workspace || !rail || !command || !frame) throw new Error('Measurement rail controls are unavailable');
		if (resultBody.dataset.measurementRail !== 'collapsed') {
			command.click();
			await browserWait(() => resultBody.dataset.measurementRail === 'collapsed', 'measurement rail baseline collapse', 5000);
		}
		await browserWait(() => document.querySelector('#pages canvas'), 'measurement canvas readiness', 10000);
		const rect = (element) => {
			const box = element.getBoundingClientRect();
			return { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height };
		};
		const baselineWorkspace = rect(workspace);
		const baselineFrame = rect(frame);
		const baselineScrollTop = frame.scrollTop;
		const baselineDocumentScrollY = scrollY;
		const page = byId('pageJump').value;
		command.focus({ preventScroll: true });
		command.click();
		const expanded = await browserWait(() => {
			const viewerRect = rect(workspace);
			const frameRect = rect(frame);
			const railRect = rect(rail);
			const visiblePages = [...document.querySelectorAll('#pages .pdf-sheet canvas')].map((canvas) => rect(canvas)).map((pageRect) => ({
				left: Math.max(pageRect.left, frameRect.left),
				top: Math.max(pageRect.top, frameRect.top),
				right: Math.min(pageRect.right, frameRect.right),
				bottom: Math.min(pageRect.bottom, frameRect.bottom),
			})).filter((pageRect) => pageRect.right > pageRect.left && pageRect.bottom > pageRect.top);
			const disjoint = innerWidth > 640
				? viewerRect.right <= railRect.left + 0.5
					&& visiblePages.every((pageRect) => pageRect.right <= railRect.left + 0.5)
				: viewerRect.bottom <= railRect.top + 0.5
					&& visiblePages.every((pageRect) => pageRect.bottom <= railRect.top + 0.5);
			const geometryCommitted = innerWidth > 640
				? Math.abs(viewerRect.width - baselineWorkspace.width) > 0.5
				: Math.abs(railRect.height) > 0.5;
			if (resultBody.dataset.measurementRail !== 'expanded'
				|| command.getAttribute('aria-expanded') !== 'true'
				|| rail.getAttribute('aria-hidden') !== 'false'
				|| !disjoint || !geometryCommitted) return null;
			return { viewerRect, frameRect, railRect, visiblePages, disjoint };
		}, 'expanded measurement geometry', 10000);
		rail.scrollIntoView({ block: 'nearest' });
		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
		const reachableRect = rect(rail);
		const controls = [...rail.querySelectorAll('button, input, select, a[href], [tabindex]')];
		const controlsWithinRail = controls.every((control) => {
			const controlRect = rect(control);
			return controlRect.left >= reachableRect.left - 0.5 && controlRect.right <= reachableRect.right + 0.5;
		});
		const reachable = reachableRect.left >= -0.5 && reachableRect.right <= innerWidth + 0.5
			&& reachableRect.top < innerHeight && reachableRect.bottom > 0;
		const scrollable = ['auto', 'scroll'].includes(getComputedStyle(rail).overflowY);
		const focusRetained = document.activeElement === command;
		command.click();
		const restored = await browserWait(() => {
			const workspaceRect = rect(workspace);
			const frameRect = rect(frame);
			const stateRestored = resultBody.dataset.measurementRail === 'collapsed'
				&& command.getAttribute('aria-expanded') === 'false'
				&& rail.getAttribute('aria-hidden') === 'true'
				&& rail.tabIndex === -1;
			const widthRestored = workspaceRect.width === baselineWorkspace.width
				&& frameRect.width === baselineFrame.width;
			const scrollRestored = frame.scrollTop === baselineScrollTop
				&& byId('pageJump').value === page;
			window.__s4GeometryDiagnostic = {
				state: resultBody.dataset.measurementRail,
				workspaceWidthDelta: workspaceRect.width - baselineWorkspace.width,
				frameWidthDelta: frameRect.width - baselineFrame.width,
				scrollTopDelta: frame.scrollTop - baselineScrollTop,
				page,
				currentPage: byId('pageJump').value,
				stateRestored,
				widthRestored,
				scrollRestored,
			};
			if (!stateRestored || !widthRestored || !scrollRestored) return null;
			return { workspaceRect, frameRect, scrollTop: frame.scrollTop, page: byId('pageJump').value };
		}, 'exact measurement rail restoration', 10000);
		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
		return {
			viewport: [innerWidth, innerHeight],
			baselineWorkspaceWidth: baselineWorkspace.width,
			expandedWorkspaceWidth: expanded.viewerRect.width,
			restoredWorkspaceWidth: restored.workspaceRect.width,
			baselineFrameWidth: baselineFrame.width,
			restoredFrameWidth: restored.frameRect.width,
			baselineScrollTop,
			restoredScrollTop: restored.scrollTop,
			baselineDocumentScrollY,
			restoredDocumentScrollY: scrollY,
			page,
			restoredPage: restored.page,
			noOverlap: expanded.disjoint,
			reachable,
			scrollable,
			controlsWithinRail,
			focusRetained,
			exactWidthRestored: restored.workspaceRect.width === baselineWorkspace.width
				&& restored.frameRect.width === baselineFrame.width,
			exactScrollRestored: restored.scrollTop === baselineScrollTop,
			documentScrollRestored: scrollY === baselineDocumentScrollY,
		};
	})()`, 20_000) as RailGeometryEvidence;
}

function expectExactRailRecovery(evidence: RailGeometryEvidence, viewport: readonly [number, number]): void {
	expect(evidence.viewport).toEqual([...viewport]);
	expect(evidence).toMatchObject({
		noOverlap: true,
		reachable: true,
		scrollable: true,
		controlsWithinRail: true,
		focusRetained: true,
		exactWidthRestored: true,
		exactScrollRestored: true,
		documentScrollRestored: true,
	});
	expect(evidence.restoredWorkspaceWidth - evidence.baselineWorkspaceWidth).toBe(0);
	expect(evidence.restoredFrameWidth - evidence.baselineFrameWidth).toBe(0);
	expect(evidence.restoredScrollTop - evidence.baselineScrollTop).toBe(0);
	expect(evidence.restoredDocumentScrollY - evidence.baselineDocumentScrollY).toBe(0);
	expect(evidence.restoredPage).toBe(evidence.page);
}

interface ViewerPageFocusEvidence {
	readonly viewport: readonly [number, number];
	readonly page: string;
	readonly scrollTop: number;
	readonly overflowY: string;
}

async function focusViewerPage(browser: PerformanceBrowser, page: number): Promise<ViewerPageFocusEvidence> {
	return await browser.client.evaluate(`(async () => {
		${SEMANTIC_BROWSER_HELPERS}
		const frame = byId('viewer');
		const pageJump = byId('pageJump');
		if (!frame || !pageJump) throw new Error('Viewer page controls are unavailable');
		let lastScrollTop = null;
		let stableReads = 0;
		pageJump.value = ${JSON.stringify(String(page))};
		pageJump.dispatchEvent(new Event('input', { bubbles: true }));
		pageJump.dispatchEvent(new Event('change', { bubbles: true }));
		return browserWait(() => {
			const sheet = document.querySelector('.pdf-sheet[data-page="${page}"]');
			if (!sheet || pageJump.value !== ${JSON.stringify(String(page))} || frame.scrollTop <= 0) return null;
			const viewerRect = frame.getBoundingClientRect();
			const sheetRect = sheet.getBoundingClientRect();
			const center = viewerRect.top + viewerRect.height / 2;
			if (center < sheetRect.top || center > sheetRect.bottom) {
				lastScrollTop = null;
				stableReads = 0;
				return null;
			}
			if (frame.scrollTop === lastScrollTop) stableReads += 1;
			else {
				lastScrollTop = frame.scrollTop;
				stableReads = 0;
				return null;
			}
			if (stableReads < 3) return null;
			return {
				viewport: [innerWidth, innerHeight],
				page: pageJump.value,
				scrollTop: frame.scrollTop,
				overflowY: getComputedStyle(frame).overflowY,
			};
		}, 'viewer page ' + ${JSON.stringify(String(page))}, 10000);
	})()`, 20_000) as ViewerPageFocusEvidence;
}

async function capturePdfPages<T>(url: string, pageCount: number, sampler: string, expectedPublicationId?: string): Promise<T[]> {
	const browser = await openPerformanceBrowser(url);
	try {
		await waitFor(async () => await browser.client.evaluate("document.readyState === 'complete' && Boolean(document.getElementById('render'))") === true ? true : null, 30_000);
		await browser.client.evaluate(`window.__pdfImageFidelity = { state: 'running' };
		(async () => {
			${SEMANTIC_BROWSER_HELPERS}
			const samplePage = ${sampler};
			const { generation } = await fetch('/api/session').then((response) => response.json());
			const expectedPublication = ${JSON.stringify(expectedPublicationId)};
			if (expectedPublication && generation?.publicationId !== expectedPublication) {
				throw new Error('Expected PDF publication ' + expectedPublication);
			}
			const pages = byId('pages');
			const pageJump = byId('pageJump');
			const output = [];
			await browserWait(() => pages.dataset.renderedPublicationId === generation.publicationId, 'report image publication', 10_000);
			// Compare pixels at the reference scale, independent of the opening fit.
			if (Number(pages.dataset.zoomRatio) !== 1) {
				const zoom = byId('zoomLevel');
				zoom.value = '100%';
				zoom.dispatchEvent(new Event('change', { bubbles: true }));
			}
			for (let index = 0; index < ${pageCount}; index++) {
				const page = index + 1;
				pageJump.value = String(page);
				pageJump.dispatchEvent(new Event('input', { bubbles: true }));
				pageJump.dispatchEvent(new Event('change', { bubbles: true }));
				const rendered = await browserWait(() => {
					if (pages.dataset.renderedPublicationId !== generation.publicationId || pageJump.value !== String(page)) return null;
					if (Number(pages.dataset.zoomRatio) !== 1) return null;
					// The viewer retains the previous bitmap while rerasterizing in place.
					const surface = pages.querySelector('.pdf-sheet[data-page="' + page + '"] canvas');
					if (!surface || Math.abs(surface.width - surface.clientWidth) > 1 || Math.abs(surface.height - surface.clientHeight) > 1) return null;
					return canvasEvidence().some((canvas) => canvas.page === page && canvas.nonBlank) ? surface : null;
				}, 'report image raster for page ' + page, 8_000);
				output.push(await samplePage(page, rendered, index));
			}
			return output;
		})().then(
			(result) => { window.__pdfImageFidelity = { state: 'done', output: JSON.stringify(result) }; },
			(error) => { window.__pdfImageFidelity = { state: 'error', message: String(error?.message ?? error) }; },
		);
		true;`);
		const serialized = await waitFor(async () => {
			const state = await browser.client.evaluate('window.__pdfImageFidelity') as { state?: string; output?: string; message?: string } | undefined;
			if (state?.state === 'error') throw new Error(state.message ?? 'PDF fidelity scenario failed');
			return state?.state === 'done' ? state.output ?? null : null;
		}, 40_000);
		return JSON.parse(serialized) as T[];
	} finally {
		await browser.close();
	}
}

function measurePdfImageFidelity(url: string, sources: readonly string[]) {
	return capturePdfPages<{ page: number; width: number; height: number; sourceWidth: number; sourceHeight: number; psnr: number }>(
		url, sources.length, `async (page, rendered, index) => {
		const source = new Image();
		source.src = ${JSON.stringify(sources)}[index];
		await source.decode();
		const original = document.createElement('canvas');
		original.width = rendered.width;
		original.height = rendered.height;
		original.getContext('2d').drawImage(source, 0, 0, original.width, original.height);
		const left = original.getContext('2d').getImageData(0, 0, original.width, original.height).data;
		const right = rendered.getContext('2d').getImageData(0, 0, rendered.width, rendered.height).data;
		let squaredError = 0;
		for (let pixel = 0; pixel < left.length; pixel++) {
			if (pixel % 4 === 3) continue;
			const difference = left[pixel] - right[pixel];
			squaredError += difference * difference;
		}
		const sampleCount = rendered.width * rendered.height * 3;
		const meanSquaredError = squaredError / sampleCount;
		return {
			page: index + 1,
			width: rendered.width,
			height: rendered.height,
			sourceWidth: source.naturalWidth,
			sourceHeight: source.naturalHeight,
			psnr: meanSquaredError === 0 ? 1000 : 10 * Math.log10(255 * 255 / meanSquaredError),
		};
	}`);
}

describe('integrated preview regression corpus', () => {
	for (const regression of INTEGRATED_REGRESSION_CASES) {
		test(`${regression.name} is independently reported`, async () => {
			expect(regression.id).toMatch(/^[a-z0-9-]+$/u);
			expect(regression.name).not.toHaveLength(0);
			server = await createPreviewServer({ port: 0 });
			let browser: PerformanceBrowser | null = null;
			try {
				if (regression.id === 'archive-alias-portability') {
					const canonical = resolveBuiltinTemplateId('grid', 3);
					expect(BUILTIN_TEMPLATE_IDS.length).toBeGreaterThanOrEqual(23);
					expect(canonical).toBe('catalog');
					expect(resolveBuiltinTemplateId('grid', 2)).toBeNull();
					expect(resolveBuiltinTemplateId('architecture', 3)).toBeNull();
					expect(BUILTIN_TEMPLATE_REGISTRY.get(canonical!)?.archiveVersion).toBe(3);
					browser = await openPerformanceBrowser(server.url, 1440, 900);
					const evidence = await publishBuiltinTemplate(browser, canonical!);
					expectExactPublication(evidence, canonical!, [1440, 900]);
					return;
				}
				if (regression.id === 'recipe-semantic-publication') {
					browser = await openPerformanceBrowser(server.url, 1440, 900);
					const evidence = await publishBuiltinTemplate(browser, 'recipe');
					expectExactPublication(evidence, 'recipe', [1440, 900]);
					return;
				}
				if (regression.id === 'rail-1280-no-overlap-width-recovery') {
					browser = await openPerformanceBrowser(server.url, 1280, 640);
					const evidence = await publishBuiltinTemplate(browser, 'report');
					expectExactPublication(evidence, 'report', [1280, 640]);
					const geometry = await measureRailRecovery(browser);
					expectExactRailRecovery(geometry, [1280, 640]);
					return;
				}
				if (regression.id === 'studio-390-progress-nonblank') {
					browser = await openPerformanceBrowser(server.url, 390, 844);
					const initial = await publishBuiltinTemplate(browser, 'report');
					expectExactPublication(initial, 'report', [390, 844]);
					const progress = await exerciseStudioProgress(browser, 'report');
					expect(progress).toMatchObject({
						templateLibraryCount: BUILTIN_TEMPLATE_IDS.length,
						templatesPanelSelected: true,
						dataPanelSelected: true,
						repeatEnabled: true,
					});
					expect(progress.dataControlCount).toBeGreaterThan(0);
					expectExactPublication(progress.publication, 'report', [390, 844]);
					expect(progress.publication.publicationId).not.toBe(initial.publicationId);
					return;
				}
				if (regression.id === 'viewer-exact-width-scroll-retention') {
					browser = await openPerformanceBrowser(server.url, 1440, 900);
					const before = await publishBuiltinTemplate(browser, 'report');
					expectExactPublication(before, 'report', [1440, 900]);
					const focus = await focusViewerPage(browser, 3);
					expect(focus).toMatchObject({ viewport: [1440, 900], page: '3' });
					expect(focus.scrollTop).toBeGreaterThan(0);
					expect(['auto', 'scroll']).toContain(focus.overflowY);
					const geometry = await measureRailRecovery(browser);
					expectExactRailRecovery(geometry, [1440, 900]);
					expect(geometry.page).toBe('3');
					expect(geometry.baselineScrollTop).toBe(focus.scrollTop);
					const after = await readCurrentPublication(browser, 'report');
					expectExactPublication(after, 'report', [1440, 900]);
					expect(after.publicationId).toBe(before.publicationId);
					expect(after.applicationIntentId).toBe(before.applicationIntentId);
					expect(after.revision).toBe(before.revision);
					expect(after.generationRevision).toBe(before.generationRevision);
					expect(after.pdfSha256).toBe(before.pdfSha256);
					expect(after.byteLength).toBe(before.byteLength);
					return;
				}
				throw new Error(`Unhandled integrated regression: ${JSON.stringify(regression)}`);
			} finally {
				if (browser) await closePerformanceBrowser(browser);
			}
		}, 180_000);
	}
});

describe('integrated built-in viewport matrix', () => {
	for (const [width, height] of [[1440, 900], [1280, 640], [390, 844]] as const) {
		test(`all built-ins publish at ${width}x${height} with exact identity and no overlap`, async () => {
			expect(BUILTIN_TEMPLATE_IDS.length).toBeGreaterThanOrEqual(23);
			server = await createPreviewServer({ port: 0 });
			let browser: PerformanceBrowser | null = null;
			const publications: BrowserPublicationEvidence[] = [];
			try {
				browser = await openPerformanceBrowser(server.url, width, height);
				for (const templateId of BUILTIN_TEMPLATE_IDS) {
					const evidence = await publishBuiltinTemplate(browser, templateId);
					expectExactPublication(evidence, templateId, [width, height]);
					publications.push(evidence);
				}
				// Re-reading the current publication as the previous one must stay local.
				const staleReads = await browser.client.evaluate(`(async () => {
					${SEMANTIC_BROWSER_HELPERS}
					const { committedTemplateId, committedPublicationId } = document.documentElement.dataset;
					await readExactPublication(committedTemplateId, committedPublicationId);
					return sessionReads;
				})()`);
				expect(staleReads).toBe(0);
				const reads = publications.reduce((sum, item) => sum + item.sessionReads, 0);
				console.info('Preview matrix', { width, height, sessionReads: reads });
				expect(new Set(publications.map((evidence) => evidence.templateId))).toEqual(new Set(BUILTIN_TEMPLATE_IDS));
				expect(new Set(publications.map((evidence) => evidence.publicationId))).toHaveLength(BUILTIN_TEMPLATE_IDS.length);
				expect(new Set(publications.map((evidence) => evidence.applicationIntentId))).toHaveLength(BUILTIN_TEMPLATE_IDS.length);
				expect(publications.every((evidence) => evidence.layoutNoOverlap && evidence.nonBlank)).toBe(true);
			} finally {
				if (browser) await closePerformanceBrowser(browser);
			}
		}, 1_200_000);
	}
});

const lifetimeStressTest = process.env.YAMPDF_PREVIEW_LONG_RUN === '1' ? test : test.skip;
lifetimeStressTest('100 real publications release prior viewer resources and preserve the current PDF', async () => {
	server = await createPreviewServer({ port: 0 });
	let browser: PerformanceBrowser | null = null;
	const publications: BrowserPublicationEvidence[] = [];
	const lifetimeSamples: Array<{ publication: number; heapUsedBytes: number | null; domNodes: number | null; canvases: number; canvasPixels: number; livePdfUrls: number }> = [];
	try {
		browser = await openPerformanceBrowser(server.url, 1280, 800);
		await browser.client.send('Performance.enable');
		await browser.client.send('HeapProfiler.enable');
		await browser.client.evaluate(`(() => {
			const live = new Set();
			const originalCreate = URL.createObjectURL.bind(URL);
			const originalRevoke = URL.revokeObjectURL.bind(URL);
			URL.createObjectURL = (value) => { const url = originalCreate(value); live.add(url); return url; };
			URL.revokeObjectURL = (url) => { live.delete(url); originalRevoke(url); };
			window.__publicationLifetime = { live };
		})()`);
		for (let index = 0; index < 100; index++) {
			const templateId = index % 2 === 0 ? 'report' : 'recipe';
			const publication = await publishBuiltinTemplate(browser, templateId);
			expectExactPublication(publication, templateId, [1280, 800]);
			publications.push(publication);
			if ((index + 1) % 10 !== 0) continue;
			await browser.client.send('HeapProfiler.collectGarbage');
			const metrics = await browser.client.send('Performance.getMetrics') as { metrics?: Array<{ name: string; value: number }> };
			const metric = (name: string) => metrics.metrics?.find((entry) => entry.name === name)?.value ?? null;
			const viewer = await browser.client.evaluate(`(() => {
				const canvases = [...document.querySelectorAll('#pages canvas')];
				return {
					canvases: canvases.length,
					canvasPixels: canvases.reduce((total, canvas) => total + canvas.width * canvas.height, 0),
					livePdfUrls: window.__publicationLifetime.live.size,
				};
			})()`) as { canvases: number; canvasPixels: number; livePdfUrls: number };
			expect(viewer.canvases).toBeLessThanOrEqual(9);
			expect(viewer.livePdfUrls).toBe(1);
			expect(viewer.canvasPixels).toBeLessThanOrEqual(MAX_PDF_RASTER_PIXELS_TOTAL);
			lifetimeSamples.push({
				publication: index + 1,
				heapUsedBytes: metric('JSHeapUsedSize'),
				domNodes: metric('Nodes'),
				...viewer,
			});
		}
		expect(new Set(publications.map((publication) => publication.publicationId)).size).toBe(100);
		expect(new Set(publications.map((publication) => publication.applicationIntentId)).size).toBe(100);
		const lastPublication = publications[publications.length - 1]!;
		const finalPublication = await readCurrentPublication(browser, 'recipe');
		expect(finalPublication.publicationId).toBe(lastPublication.publicationId);
		expect(finalPublication.pdfSha256).toBe(lastPublication.pdfSha256);
		expect(finalPublication.canvases.length).toBeGreaterThan(0);
		console.info(`100-publication lifetime evidence: ${JSON.stringify({
			publications: publications.length,
			uniquePublicationIds: new Set(publications.map((publication) => publication.publicationId)).size,
			uniqueApplicationIntentIds: new Set(publications.map((publication) => publication.applicationIntentId)).size,
			pdfBytes: { minimum: Math.min(...publications.map((publication) => publication.byteLength)), maximum: Math.max(...publications.map((publication) => publication.byteLength)) },
			checkpoints: lifetimeSamples,
			finalPdfReadable: true,
		})}`);
	} finally {
		if (browser) await closePerformanceBrowser(browser);
	}
}, 1_200_000);

test('engine health verification leaves the current session responsive', async () => {
	const started = Promise.withResolvers<AbortSignal>();
	const pendingStatus = Promise.withResolvers<NativeEngineStatus>();
	const verified: NativeEngineStatus = {
		available: true, version: '1.2.3', path: null, policy: 'pinned', state: 'verified',
	};
	let reads = 0;
	server = await createPreviewServer({
		port: 0,
		readEngineStatus: async (signal) => {
			reads++;
			started.resolve(signal);
			if (reads === 3) throw new NativeError({
				ok: false, code: 'RENDER_TIMEOUT', operation: 'engine.status', message: 'status probe expired',
			});
			return pendingStatus.promise;
		},
	});
	const health = fetch(`${server.url}/api/health`, { signal: AbortSignal.timeout(10_000) });
	void health.catch(() => undefined);
	try {
		const signal = await started.promise;
		const session = await fetch(`${server.url}/api/session`, { signal: AbortSignal.timeout(5_000) });
		expect(session.status).toBe(200);
		expect(await session.json()).toMatchObject({ revision: 0, hasPdf: false, generation: null });
		pendingStatus.resolve(verified);
		expect(await (await health).json()).toMatchObject({ engine: { available: true, state: 'verified' } });

		const fresh = await fetch(`${server.url}/api/health`);
		expect(fresh.status).toBe(200);
		await fresh.arrayBuffer();
		expect(reads).toBe(2);
		const unavailable = await fetch(`${server.url}/api/health`);
		expect(unavailable.status).toBe(400);
		expect(await unavailable.json()).toMatchObject({
			ok: false, code: 'ENGINE_UNAVAILABLE', operation: 'engine.status', message: 'status probe expired',
		});
		server.stop();
		expect(signal.aborted).toBe(true);
	} finally {
		pendingStatus.resolve(verified);
		await health.catch(() => undefined);
	}
}, 30_000);

test('a report draft leaves session requests responsive and never publishes a final PDF', async () => {
	server = await createPreviewServer({ port: 0 });
	const template = parseTemplateArchive(readFileSync(join(root, 'apps/preview/templates/report.template.json'), 'utf8'))
		.find((entry) => entry.id === 'report');
	if (!template || template.imageOptimization?.mode !== 'lossy') throw new Error('Missing canonical report policy');
	const assets = await parseMediaArchive(template.mediaArchive ?? '');
	const body = JSON.stringify({
		operation: 'render',
		html: resolveMediaSourceReferences(template.html, assets),
		styles: [{ type: template.styleType, content: resolveMediaSourceReferences(template.css, assets) }],
		size: template.size,
		imageOptimization: template.imageOptimization,
	});
	const headers = { origin: server.url, 'content-type': 'application/json' };
	const started = performance.now();
	let draftFinished = false;
	const draft = fetch(`${server.url}/api/preview`, { method: 'POST', headers, body })
		.finally(() => { draftFinished = true; });
	try {
		await Bun.sleep(20);
		const session = await fetch(`${server.url}/api/session`).then((response) => response.json());
		expect(session).toMatchObject({ revision: 0, hasPdf: false });
		expect(performance.now() - started).toBeLessThan(1_000);
		expect(draftFinished).toBe(false);
		const result = await draft;
		expect(result.ok).toBe(true);
		expect(result.headers.get('x-yampdf-pages')).toBe('3');
		expect(new Uint8Array(await result.arrayBuffer()).byteLength).toBeGreaterThan(0);
		expect(await fetch(`${server.url}/api/session`).then((response) => response.json()))
			.toMatchObject({ revision: 0, hasPdf: false });
	} finally {
		await draft.catch(() => undefined);
	}
}, 60_000);

test('draft queue rejects excess work and frees cancelled requests', async () => {
	const drafts = new DraftRenderService();
	const signaled = new AbortController();
	const job = { contractVersion: 0, operation: 'render', html: '<main>Draft queue</main>' };
	const active = drafts.render(job, new AbortController().signal);
	const cancelled = drafts.render(job, signaled.signal);
	const waiting = drafts.render(job, new AbortController().signal);
	try {
		await expect(drafts.render(job, new AbortController().signal)).rejects.toBeInstanceOf(DraftRenderUnavailable);
		signaled.abort(new DOMException('Draft superseded', 'AbortError'));
		await expect(cancelled).rejects.toHaveProperty('name', 'AbortError');
		const replacement = drafts.render(job, new AbortController().signal);
		const results = await Promise.all([active, waiting, replacement]);
		expect(results.map(({ pages }) => pages)).toEqual([1, 1, 1]);
	} finally {
		drafts.close();
		await Promise.allSettled([active, cancelled, waiting]);
	}
}, 60_000);

test('draft cancellation only selects the owned process-group path on Linux', () => {
	expect(draftCancellationMode('linux')).toBe('linux-process-group');
	expect(draftCancellationMode('win32')).toBe('worker-thread');
	expect(draftCancellationMode('darwin')).toBe('worker-thread');
});

test.each(['disconnect', 'supersede', 'final', 'stageFinal'] as const)('final render intent handles %s while health and the previous PDF stay available', async (mode) => {
	server = await createPreviewServer({ port: 0 });
	const baseUrl = server.url;
	const timeout = AbortSignal.timeout(45_000);
	const bodyHeaders = { origin: baseUrl, 'content-type': 'application/json' };
	const job = (html: string) => ({ contractVersion: 0, operation: 'render', html, size: ['100mm', '60mm'] });
	const render = (source: ReturnType<typeof job> & { network?: boolean; waitForNetwork?: boolean }, path = '/api/render', signal = timeout) => fetch(baseUrl + path, {
		method: 'POST', headers: bodyHeaders, body: JSON.stringify(source), signal,
	});
	const commit = (token: string | null) => fetch(baseUrl + '/api/session/commit', {
		method: 'POST', headers: bodyHeaders, body: JSON.stringify({ token }), signal: timeout,
	});
	const download = async () => {
		const response = await fetch(baseUrl + '/api/pdf?download=1', { signal: timeout });
		expect(response.status).toBe(200);
		expect(response.headers.get('content-disposition')).toContain('attachment');
		return Buffer.from(await response.arrayBuffer());
	};

	const baseline = await render(job('<main>Previously published PDF</main>'));
	expect(baseline.status, baseline.ok ? '' : await baseline.text()).toBe(200);
	const previousPdf = Buffer.from(await baseline.arrayBuffer());
	const firstStage = await render(job('<main>Prepared before the latest intent</main>'), '/api/render?staged=1');
	expect(firstStage.status, firstStage.ok ? '' : await firstStage.text()).toBe(200);
	const oldToken = firstStage.headers.get('x-yampdf-staged-token');
	expect(oldToken).toBeTruthy();
	await firstStage.arrayBuffer();

	const connected = Promise.withResolvers<void>();
	const disconnected = Promise.withResolvers<void>();
	// Chromium cannot finish loading the document until this response ends.
	const assets = Bun.serve({
		hostname: '127.0.0.1',
		port: 0,
		idleTimeout: 0,
		fetch: () => new Response(new ReadableStream({
			start() { connected.resolve(); },
			cancel() { disconnected.resolve(); },
		}), { headers: { 'content-type': 'image/svg+xml' } }),
	});
	const controller = new AbortController();
	const slow = render({
		...job(`<main>Superseded document<img src="${assets.url}held.svg"></main>`),
		network: true,
		waitForNetwork: true,
	}, '/api/render', AbortSignal.any([controller.signal, timeout]));
	const slowResult = slow.then((response) => response, (error: unknown) => error);
	const expectSuperseded = async () => {
		const stale = await slowResult;
		if (!(stale instanceof Response)) throw new Error('Superseded final render did not return an HTTP response', { cause: stale });
		expect(stale.status).toBe(409);
		expect(await stale.json()).toMatchObject({ code: 'STALE_RENDER' });
	};
	try {
		await Promise.race([
			connected.promise,
			slowResult.then((result) => { throw new Error(`The final render settled before requesting its resource: ${String(result)}`); }),
		]);
		const health = await fetch(baseUrl + '/api/health', { signal: timeout });
		expect(health.status).toBe(200);
		expect(await health.json()).toMatchObject({ ok: true, engine: { available: true } });
		expect((await download()).equals(previousPdf)).toBe(true);

		const previousStage = await fetch(baseUrl + `/api/session/stage?token=${oldToken}`, { signal: timeout });
		expect(await previousStage.json()).toMatchObject({ ok: true, info: { pages: 1 } });
		const staleCommit = await commit(oldToken);
		expect(staleCommit.status).toBe(409);
		expect(await staleCommit.json()).toMatchObject({ code: 'STALE_RENDER' });

		if (mode === 'disconnect') {
			controller.abort();
			expect(await slowResult).toMatchObject({ name: 'AbortError' });
			timeout.throwIfAborted();
			await Promise.race([
				disconnected.promise,
				new Promise<never>((_, reject) => timeout.addEventListener('abort', () => reject(timeout.reason), { once: true })),
			]);
			expect((await download()).equals(previousPdf)).toBe(true);
		}
		if (mode === 'final' || mode === 'stageFinal') {
			// A failure after the projection takes ownership must not revive the older render.
			const rejectedProjection = await fetch(baseUrl + '/api/projection', {
				method: 'POST',
				headers: bodyHeaders,
				body: JSON.stringify({ runtime: 'server-ts', code: ' ', data: [], baseDocument: { size: 'A4' }, [mode]: true }),
				signal: timeout,
			});
			expect(rejectedProjection.status).toBe(400);
			expect(await rejectedProjection.json()).toMatchObject({ code: 'INVALID_INPUT', operation: 'projection' });
			await expectSuperseded();
			expect((await download()).equals(previousPdf)).toBe(true);
		}
		const latest = await render(job('<main>Latest final PDF</main>'), '/api/render?staged=1&imageEvidence=1');
		expect(latest.status, latest.ok ? '' : await latest.text()).toBe(200);
		const publication = await commit(latest.headers.get('x-yampdf-staged-token'));
		expect(publication.status).toBe(200);
		expect(await publication.json()).toMatchObject({ info: { pages: 1 } });
		if (mode === 'supersede') await expectSuperseded();
		expect((await download()).equals(Buffer.from(await latest.arrayBuffer()))).toBe(true);
	} finally {
		controller.abort();
		assets.stop(true);
		await slowResult;
	}
}, 60_000);

test('the non-Linux compatibility mode continues through the reusable worker thread', async () => {
	const drafts = new DraftRenderService(tmpdir(), 'win32');
	const job = { contractVersion: 0, operation: 'render', html: '<main>Legacy worker thread</main>', size: ['100mm', '60mm'] };
	try {
		const result = await drafts.render(job, new AbortController().signal);
		expect(result.pages).toBe(1);
		const boxes = inspectPreviewPdf(Buffer.from(result.pdf)).boxesMm;
		expect(boxes).toHaveLength(1);
		expect(boxes[0]?.w).toBeGreaterThan(0);
		expect(boxes[0]?.h).toBeGreaterThan(0);
	} finally {
		drafts.close();
	}
}, 60_000);

test.skipIf(process.platform !== 'linux')('cancelling an active draft reaps its owned render and preserves the published PDF', async () => {
	const scratchRoot = mkdtempSync(join(tmpdir(), 'yampdf-draft-cancel-proof-'));
	server = await createPreviewServer({ port: 0, draftScratchRoot: scratchRoot });
	const simpleJob = {
		contractVersion: 0,
		operation: 'render',
		html: '<main><h1>Replacement draft</h1><p>Stable geometry</p></main>',
		size: ['100mm', '60mm'],
	};
	try {
		const published = await fetch(`${server.url}/api/render`, {
			method: 'POST', headers: { origin: server.url, 'content-type': 'application/json' },
			body: JSON.stringify(simpleJob),
		});
		if (!published.ok) throw new Error(`baseline publication failed: ${published.status} ${await published.text()}`);
		const originalPdf = Buffer.from(await published.arrayBuffer());
		const originalSession = await fetch(`${server.url}/api/session`).then((response) => response.json()) as {
			revision: number; generation: { publicationId: string; pdfSha256: string };
		};

		const report = parseTemplateArchive(readFileSync(join(root, 'apps/preview/templates/report.template.json'), 'utf8'))
			.find((entry) => entry.id === 'report');
		if (!report) throw new Error('Missing report template');
		const reportAssets = await parseMediaArchive(report.mediaArchive ?? '');
		const slowJob = {
			contractVersion: 0, operation: 'render',
			html: resolveMediaSourceReferences(report.html, reportAssets),
			styles: [{ type: report.styleType, content: resolveMediaSourceReferences(report.css, reportAssets) }],
			size: report.size, imageOptimization: report.imageOptimization,
		};
		const controller = new AbortController();
		const cancelledDraft = fetch(`${server.url}/api/preview`, {
			method: 'POST', headers: { origin: server.url, 'content-type': 'application/json' },
			body: JSON.stringify(slowJob), signal: controller.signal,
		}).then((response) => response, (error) => error);
		const profileDeadline = Date.now() + 30_000;
		let profileReady = false;
		let browserOwned = process.platform !== 'linux';
		while (Date.now() < profileDeadline) {
			for (const name of readdirSync(scratchRoot)) {
				try {
					if (readdirSync(join(scratchRoot, name)).some((entry) => entry.startsWith('yampdf-rs-session-'))) {
						profileReady = true;
						break;
					}
				} catch {}
			}
			if (profileReady && process.platform === 'linux') {
				browserOwned = readdirSync('/proc').filter((name) => /^\d+$/u.test(name)).some((pid) => {
					try {
						const command = readFileSync(`/proc/${pid}/cmdline`, 'utf8');
						return command.includes(scratchRoot) && command.includes('--user-data-dir=');
					} catch { return false; }
				});
			}
			if (profileReady && browserOwned) break;
			await Bun.sleep(20);
		}
		expect(profileReady).toBe(true);
		expect(browserOwned).toBe(true);
		controller.abort(new DOMException('Superseded by a newer draft', 'AbortError'));
		const cancelledResult = await cancelledDraft;
		expect(cancelledResult).toBeInstanceOf(Error);
		const cleanupDeadline = Date.now() + 10_000;
		while (readdirSync(scratchRoot).length > 0 && Date.now() < cleanupDeadline) await Bun.sleep(20);
		expect(readdirSync(scratchRoot)).toEqual([]);
		if (process.platform === 'linux') {
			const procEntries = readdirSync('/proc').filter((name) => /^\d+$/u.test(name));
			const stillOwned = procEntries.filter((pid) => {
				try { return readFileSync(`/proc/${pid}/cmdline`).includes(scratchRoot); }
				catch { return false; }
			});
			expect(stillOwned).toEqual([]);
		}

		const replacementResponse = await fetch(`${server.url}/api/preview`, {
			method: 'POST', headers: { origin: server.url, 'content-type': 'application/json' },
			body: JSON.stringify(simpleJob),
		});
		expect(replacementResponse.ok).toBe(true);
		const replacementPdf = Buffer.from(await replacementResponse.arrayBuffer());
		expect(inspectPreviewPdf(replacementPdf)).toEqual(inspectPreviewPdf(originalPdf));
		const finalSession = await fetch(`${server.url}/api/session`).then((response) => response.json()) as typeof originalSession;
		expect(finalSession.revision).toBe(originalSession.revision);
		expect(finalSession.generation).toEqual(originalSession.generation);
		const preservedPdfResponse = await fetch(`${server.url}/api/pdf`);
		expect(Buffer.from(await preservedPdfResponse.arrayBuffer())).toEqual(originalPdf);
		expect(readdirSync(scratchRoot)).toEqual([]);
	} finally {
		rmSync(scratchRoot, { recursive: true, force: true });
	}
}, 90_000);

async function loadReportRenderFixture() {
	const archive = parseTemplateArchive(readFileSync(join(root, 'apps/preview/templates/report.template.json'), 'utf8'));
	const template = archive.find((candidate) => candidate.id === 'report');
	if (!template || template.imageOptimization?.mode !== 'lossy') {
		throw new Error('The report template must declare its image optimization policy');
	}
	const assets = await parseMediaArchive(template.mediaArchive ?? '');
	return {
		assets,
		imageOptimization: template.imageOptimization,
		job: {
			contractVersion: 0,
			operation: 'render',
			html: resolveMediaSourceReferences(template.html, assets),
			styles: [{ type: template.styleType, content: resolveMediaSourceReferences(template.css, assets) }],
			size: template.size,
		},
	};
}

describe('2000-page preview performance truth', () => {
	test('native lossless report matches every untreated PDF page pixel', async () => {
		const preview = await createPreviewServer({ port: 0 });
		server = preview;
		const { job } = await loadReportRenderFixture();
		const render = async (mode: 'none' | 'lossless') => {
			const imageOptimization = { mode };
			const response = await fetch(`${preview.url}/api/render`, {
				method: 'POST',
				headers: { 'content-type': 'application/json', origin: preview.url },
				body: JSON.stringify({ ...job, imageOptimization }),
			});
			expect(response.status).toBe(200);
			const pdf = Buffer.from(await response.arrayBuffer());
			const session = await fetch(`${preview.url}/api/session`).then((result) => result.json()) as {
				job: { imageOptimization: { mode: string } };
				generation: { publicationId: string; byteLength: number; pdfSha256: string };
				info: { pages: number; boxesMm: { w: number; h: number }[] };
			};
			expect(session.job.imageOptimization).toEqual(imageOptimization);
			expect(pdf.byteLength).toBeGreaterThan(0);
			expect(session.generation).toMatchObject({
				byteLength: pdf.byteLength,
				pdfSha256: createHash('sha256').update(pdf).digest('hex'),
			});
			expect(session.info.pages).toBe(3);
			expect(session.info.boxesMm).toEqual(Array.from({ length: 3 }, () => expect.objectContaining({
				w: expect.closeTo(210, 0), h: expect.closeTo(297, 0),
			})));
			const pages = await capturePdfPages<{ page: number; width: number; height: number; rgbaSha256: string }>(
				preview.url, session.info.pages, `async (page, canvas) => ({
					page,
					width: canvas.width,
					height: canvas.height,
					rgbaSha256: await digestHex(canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data),
				})`, session.generation.publicationId,
			);
			expect(pages.map(({ page }) => page)).toEqual([1, 2, 3]);
			return { mode, byteLength: pdf.byteLength, boxesMm: session.info.boxesMm, pages };
		};
		const untreated = await render('none');
		const lossless = await render('lossless');
		console.info(`preview-report-native-lossless ${JSON.stringify({ untreated, lossless })}`);
		expect(lossless.byteLength).toBeLessThanOrEqual(untreated.byteLength);
		expect(lossless.boxesMm).toEqual(untreated.boxesMm);
		expect(lossless.pages).toEqual(untreated.pages);
	}, 200_000);

	test('the report template policy preserves fidelity within its PDF byte budget', async () => {
		server = await createPreviewServer({ port: 0 });
		const { assets, imageOptimization, job } = await loadReportRenderFixture();
		expect(imageOptimization).toEqual({ mode: 'lossy', qualityPercent: 98 });
		expect(assets).toHaveLength(1);
		expect(assets[0]).toMatchObject({ name: 'report-view-01.webp', mimeType: 'image/webp' });
		expect(assets[0]!.size).toBeLessThanOrEqual(128 * 1024);
		const headers = { 'content-type': 'application/json', origin: server.url };
		const originalResponse = await fetch(`${server.url}/api/render`, {
			method: 'POST', headers, body: JSON.stringify({ ...job, imageOptimization: { mode: 'none' } }),
		});
		expect(originalResponse.status).toBe(200);
		const original = await originalResponse.arrayBuffer();
		const optimizedJob = { ...job, imageOptimization };
		const finalResponse = await fetch(`${server.url}/api/render`, { method: 'POST', headers, body: JSON.stringify(optimizedJob) });
		expect(finalResponse.status).toBe(200);
		const optimized = Buffer.from(await finalResponse.arrayBuffer());
		const session = await fetch(`${server.url}/api/session`).then((response) => response.json()) as {
			generation?: { byteLength: number; sourceByteLength: number; renderDurationMs: number };
			info?: { pages: number; boxesMm: { w: number; h: number }[] };
		};
		expect(optimized.byteLength).toBeLessThanOrEqual(REPORT_MAX_BYTE_LENGTH);
		expect(optimized.byteLength).toBeLessThan(original.byteLength);
		expect(session.info?.pages).toBe(3);
		expect(session.info?.boxesMm).toEqual(Array.from({ length: 3 }, () => expect.objectContaining({
			w: expect.closeTo(210, 0),
			h: expect.closeTo(297, 0),
		})));
		expect(session.generation).toMatchObject({
			byteLength: optimized.byteLength,
			sourceByteLength: Buffer.byteLength(JSON.stringify(optimizedJob), 'utf8'),
		});
		expect(session.generation?.renderDurationMs).toBeGreaterThanOrEqual(0);

		// The native policy suite verifies exact fallback bytes using one fixed input.
		// Preview renders can vary in generated PDF metadata, so check each published revision's identity.
		const requestedQualities = [1, 50, 100] as const;
		const qualityReports = [];
		for (const qualityPercent of requestedQualities) {
			const policy = { mode: 'lossy', qualityPercent } as const;
			const response = await fetch(`${server.url}/api/render`, {
				method: 'POST', headers, body: JSON.stringify({ ...job, imageOptimization: policy }),
			});
			expect(response.status).toBe(200);
			const pdf = Buffer.from(await response.arrayBuffer());
			const sha256 = createHash('sha256').update(pdf).digest('hex');
			const [published, sessionResponse] = await Promise.all([
				fetch(`${server.url}/api/pdf`),
				fetch(`${server.url}/api/session`),
			]);
			expect(published.status).toBe(200);
			expect(published.headers.get('x-yampdf-pdf-sha256')).toBe(sha256);
			expect(Buffer.from(await published.arrayBuffer()).equals(pdf)).toBe(true);
			expect(await sessionResponse.json()).toMatchObject({
				job: { imageOptimization: policy },
				info: session.info,
				generation: { byteLength: pdf.byteLength, pdfSha256: sha256 },
			});
			expect(pdf.byteLength).toBeLessThanOrEqual(original.byteLength);
			qualityReports.push({ qualityPercent, byteLength: pdf.byteLength, sha256 });
		}
		console.info(`preview-image-quality-boundaries ${JSON.stringify({ originalByteLength: original.byteLength, samples: qualityReports })}`);

		const fidelityJob = {
			contractVersion: 0,
			operation: 'renderBatch',
			documents: assets.map((asset) => ({
				html: `<main><img src="${asset.dataUrl}" alt="${asset.alias}"></main>`,
				styles: [{ type: 'css', content: '@page{size:720pt 240pt;margin:0}html,body,main,img{width:720pt;height:240pt;margin:0;display:block}img{object-fit:fill}' }],
				size: ['720pt', '240pt'],
				imageOptimization,
			})),
			repeatOrder: 'sequential',
		};
		const fidelityResponse = await fetch(`${server.url}/api/render`, { method: 'POST', headers, body: JSON.stringify(fidelityJob) });
		expect(fidelityResponse.status).toBe(200);
		expect((await fidelityResponse.arrayBuffer()).byteLength).toBeGreaterThan(2_000);
		const samples = await measurePdfImageFidelity(server.url, assets.map((asset) => asset.dataUrl));
		expect(samples).toHaveLength(assets.length);
		expect(samples.map(({ sourceWidth, sourceHeight }) => [sourceWidth, sourceHeight]))
			.toEqual(assets.map(() => [1440, 480]));
		expect(samples.map(({ width, height }) => [width, height]))
			.toEqual(assets.map(() => [960, 320]));
		for (const sample of samples) {
			expect(sample.psnr).toBeGreaterThanOrEqual(MIN_VIEWER_IMAGE_PSNR);
		}
		console.info(`preview-image-report ${JSON.stringify({
			policy: imageOptimization,
			originalPdfBytes: original.byteLength,
			optimizedPdfBytes: optimized.byteLength,
			budgetBytes: REPORT_MAX_BYTE_LENGTH,
			pages: session.info?.pages,
			pageBoxesMm: session.info?.boxesMm,
			sources: assets.map((asset, index) => ({
				name: asset.name,
				mimeType: asset.mimeType,
				encodedBytes: asset.size,
				canvas: samples[index],
			})),
		})}`);
	}, 200_000);

	test('a sparse repeated image is interned once and grows by page dictionaries only', async () => {
		server = await createPreviewServer({ port: 0 });
		const archive = JSON.parse(readFileSync(join(root, 'apps/preview/templates/report.template.json'), 'utf8')) as {
			templates: { id: string; mediaArchive: string }[];
		};
		const template = archive.templates.find((candidate) => candidate.id === 'report')!;
		const image = (await parseMediaArchive(template.mediaArchive))[0]!;
		const encodedImage = Buffer.from(image.dataUrl.slice(image.dataUrl.indexOf(',') + 1), 'base64');
		const imageSha256 = createHash('sha256').update(encodedImage).digest('hex');
		const render = async (count: number) => {
			const job = {
				contractVersion: 0,
				operation: 'repeat',
				html: `<main><img src="${image.dataUrl}" alt="shared left"><img src="${image.dataUrl}" alt="shared right"></main>`,
				styles: [{ type: 'css', content: '@page{size:72mm 48mm;margin:0}body,main{margin:0}main{display:flex}img{width:36mm;height:48mm;object-fit:cover}' }],
				size: ['72mm', '48mm'],
				repeat: { count },
			};
			expect(job.html.split(image.dataUrl)).toHaveLength(3);
			const response = await fetch(`${server!.url}/api/render?imageEvidence=1`, {
				method: 'POST',
				headers: { 'content-type': 'application/json', origin: server!.url },
				body: JSON.stringify(job),
			});
			expect(response.status).toBe(200);
			const pdf = Buffer.from(await response.arrayBuffer());
			const session = await fetch(`${server!.url}/api/session`).then((result) => result.json()) as {
				imageEvidence: PublishedImageEvidence | null;
			};
			const { documents, sourceDescriptors } = session.imageEvidence ?? {};
			expect(documents).toHaveLength(1);
			expect(sourceDescriptors).toHaveLength(1);
			const descriptor = sourceDescriptors?.[0];
			const placements = documents?.[0]?.evidence?.placements;
			if (!descriptor || !placements) throw new Error('Missing published source descriptor or placements');
			expect(descriptor).toMatchObject({ sha256: imageSha256, byteLength: encodedImage.byteLength });
			expect(placements.map((placement) => placement.sourceDescriptorId)).toEqual([descriptor.id, descriptor.id]);
			expect(new Set(placements.map((placement) => placement.placementId)).size).toBe(2);
			return pdf;
		};
		const once = await render(1);
		const repeated = await render(64);
		expect(repeated.byteLength).toBeLessThan(once.byteLength * 1.75);
		for (const pdf of [once, repeated]) {
			expect(pdf.toString('latin1').match(/\/Subtype\s*\/Image\b/g) ?? []).toHaveLength(1);
		}
	}, 200_000);

	test('template archives preserve requested copies above the former cap and invalid counts', () => {
		const archive = (repeatCount: number) => JSON.stringify({ templates: [{
			name: { en: 'Large repeat', es: 'Repetición grande' },
			html: '<main>large</main>',
			css: '@page{size:20mm 12mm}',
			size: 'css',
			repeatCount,
		}] });
		expect(parseTemplateArchive(archive(2000))[0]!.repeatCount).toBe(2000);
		for (const count of [2001, 100_000, 200_000, 12.9, 0]) {
			expect(parseTemplateArchive(archive(count))[0]!.repeatCount).toBe(count);
		}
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
				sourceByteLength?: number;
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
			sourceByteLength: Buffer.byteLength(JSON.stringify(job), 'utf8'),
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
		const committed = await commit.json() as {
			generation?: { sourceRenderCount: number; sourceByteLength: number; finalPageCount: number; byteLength: number };
		};
		expect(committed.generation).toMatchObject({
			sourceRenderCount: 1,
			sourceByteLength: Buffer.byteLength(JSON.stringify(job), 'utf8'),
			finalPageCount: 2000,
			byteLength: rendered.byteLength,
		});
		const downloadedBytes = await fetch(`${server.url}/api/pdf?download=1`).then((response) => response.arrayBuffer());
		const downloaded = Buffer.from(new Uint8Array(downloadedBytes));
		expect(downloaded.equals(rendered)).toBe(true);
	}, 200_000);

	test('browser publishes exact copies of a two-page source and preserves that PDF when a count is refused', async () => {
		server = await createPreviewServer({ port: 0 });
		const browser = await openPerformanceBrowser(server.url);
		const session = async () => {
			const response = await fetch(`${server!.url}/api/session`, { cache: 'no-store' });
			expect(response.ok).toBe(true);
			return await response.json() as { revision: number; job: unknown; generation: {
				finalPageCount: number;
				sourceRenderCount: number;
				publicationId: string;
			} | null };
		};
		const readPdf = async (suffix = '') => {
			const response = await fetch(`${server!.url}/api/pdf${suffix}`, { cache: 'no-store' });
			expect(response.ok).toBe(true);
			return { headers: response.headers, bytes: Buffer.from(await response.arrayBuffer()) };
		};
		try {
			const before = await session();
			const displayedCountLimit = await browser.client.evaluate(`(() => {
				const set = (id, value, event = 'input') => {
					const field = document.getElementById(id);
					if (typeof value === 'boolean') field.checked = value;
					else field.value = value;
					field.dispatchEvent(new Event(event, { bubbles: true }));
				};
				set('livePreview', false, 'change');
				set('lang', 'en', 'change');
				set('html', '<main>First source page</main><main>Second source page</main>');
				set('css', '@page{size:20mm 12mm;margin:0}main{font:7pt sans-serif}main+main{break-before:page}');
				set('size', 'css', 'change');
				set('repeatData', '[]');
				set('repeatTemplate', '');
				set('repeatEnabled', true, 'change');
				set('repeatCount', '2001');
				document.getElementById('render').click();
				return document.getElementById('repeatCount').max;
			})()`);
			expect(displayedCountLimit).toBe('100000');
			const published = await waitFor(async () => {
				const current = await session();
				return current.revision > before.revision && current.generation ? current : null;
			}, 60000).catch(async (cause: unknown) => {
				const ui = await browser.client.evaluate(`({
					status: document.getElementById('status')?.textContent,
					renderDisabled: document.getElementById('render')?.disabled,
					count: document.getElementById('repeatCount')?.value,
					pages: document.querySelectorAll('#pages .pdf-sheet').length,
				})`, 1000);
				throw new Error(`Repeat publication timed out after revision ${before.revision}: ${JSON.stringify(ui)}`, { cause });
			});
			expect(published.job).toMatchObject({ operation: 'repeat', repeat: { count: 2001 } });
			expect(published.generation).toMatchObject({ sourceRenderCount: 1, finalPageCount: 4002 });
			const publicationId = published.generation!.publicationId;
			const [inline, download] = await Promise.all([readPdf(), readPdf('?download=1')]);
			expect(inline.headers.get('x-yampdf-publication-id')).toBe(publicationId);
			expect(download.headers.get('x-yampdf-publication-id')).toBe(publicationId);
			expect(download.headers.get('content-disposition')).toContain('attachment');
			expect(download.bytes.equals(inline.bytes)).toBe(true);
			expect(inspectPreviewPdf(download.bytes).pages).toBe(4002);
			const browserDownload = await clickPublishedPdfDownload(browser);
			const browserDownloadSha256 = createHash('sha256').update(browserDownload).digest('hex');
			expect(browserDownload.byteLength).toBe(download.bytes.byteLength);
			expect(download.headers.get('x-yampdf-pdf-sha256')).toBe(browserDownloadSha256);
			const browserDownloadPages = inspectPreviewPdf(browserDownload).pages;
			expect(browserDownloadPages).toBe(4002);
			console.info(`preview-browser-pdf-download ${JSON.stringify({ pages: browserDownloadPages, byteLength: browserDownload.byteLength, sha256: browserDownloadSha256 })}`);

			// A count outside the neutral bound must never reach the worker.
			// A count inside it can still exceed the bound when expanded by the source.
			await browser.client.evaluate(`(() => {
				const originalFetch = window.fetch;
				window.__repeatRenderRequests = [];
				window.fetch = (...args) => {
					if (typeof args[0] === 'string' && args[0].startsWith('/api/render?')) {
						window.__repeatRenderRequests.push(JSON.parse(args[1].body).job.repeat.count);
					}
					return originalFetch(...args);
				};
			})()`);
			for (const rejection of [
				{ count: '200000', lang: 'en', status: 'Enter a whole number of copies from 1 to 100,000', requests: [] },
				{ count: '200000', lang: 'es', status: 'Introduce un número entero de copias del 1 al 100.000', requests: [] },
				{ count: '50001', lang: 'es', status: 'El PDF repetido supera el límite de páginas de 100.000', requests: [50001] },
			]) {
				await browser.client.evaluate(`(() => {
					const language = document.getElementById('lang');
					language.value = ${JSON.stringify(rejection.lang)};
					language.dispatchEvent(new Event('change', { bubbles: true }));
					const count = document.getElementById('repeatCount');
					count.value = ${JSON.stringify(rejection.count)};
					count.dispatchEvent(new Event('input', { bubbles: true }));
					document.getElementById('render').click();
				})()`);
				await waitFor(async () => await browser.client.evaluate(`(() => {
					const status = document.getElementById('status');
					return status.classList.contains('error') && status.textContent === ${JSON.stringify(rejection.status)};
				})()`) === true ? true : null);
				expect(await browser.client.evaluate('window.__repeatRenderRequests')).toEqual(rejection.requests);
				expect(await session()).toEqual(published);
				const preserved = await readPdf('?download=1');
				expect(preserved.headers.get('x-yampdf-publication-id')).toBe(publicationId);
				expect(preserved.bytes.equals(download.bytes)).toBe(true);
			}
		} finally {
			await closePerformanceBrowser(browser);
		}
	}, 120_000);

	test('Fit Document shows every mixed-format sheet and leaves manual zoom and scroll available', async () => {
		server = await createPreviewServer({ port: 0 });
		let browser: Awaited<ReturnType<typeof openPerformanceBrowser>> | null = null;
		try {
			browser = await openPerformanceBrowser(server.url);
			await waitFor(async () => await browser!.client.evaluate(`Array.from(document.getElementById('examples')?.options ?? [])
				.some((option) => option.value === 'mixed')`) === true ? true : null, 15_000);
			const previousPublication = await browser.client.evaluate(`(() => {
				const select = document.getElementById('examples');
				const previous = document.documentElement.dataset.committedPublicationId ?? '';
				select.value = 'mixed';
				select.dispatchEvent(new Event('change', { bubbles: true }));
				return previous;
			})()`);
			const publication = await waitFor(async () => {
				const result = await browser!.client.evaluate(`(() => {
					const root = document.documentElement;
					const pages = document.getElementById('pages');
					const id = pages.dataset.renderedPublicationId;
					return root.dataset.committedTemplateId === 'mixed' && id && id !== ${JSON.stringify(previousPublication)}
						&& id === root.dataset.committedPublicationId && pages.querySelector('canvas')
						? { id, pageCount: Number(document.getElementById('pageJumpTotal').textContent) }
						: null;
				})()`);
				return result as { id: string; pageCount: number } | null;
			}, 45_000);
			expect(publication.pageCount).toBeGreaterThanOrEqual(3);
			const fitted = await browser.client.evaluate(`(() => {
				const byId = (id) => document.getElementById(id);
				const viewer = byId('viewer');
				const pages = byId('pages');
				const zoom = byId('zoomLevel');
				zoom.value = '125%';
				zoom.dispatchEvent(new Event('change', { bubbles: true }));
				const initialOverflow = viewer.scrollHeight - viewer.clientHeight;
				byId('fitAllPages').click();
				const style = getComputedStyle(viewer);
				const bounds = viewer.getBoundingClientRect();
				const top = bounds.top + viewer.clientTop + parseFloat(style.paddingTop);
				const bottom = bounds.top + viewer.clientTop + viewer.clientHeight - parseFloat(style.paddingBottom);
				const sheets = [...pages.querySelectorAll('.pdf-sheet')];
				return {
					initialOverflow,
					fitZoom: Number(pages.dataset.zoomRatio),
					verticalOverflow: viewer.scrollHeight - viewer.clientHeight,
					horizontalOverflow: viewer.scrollWidth - viewer.clientWidth,
					sheetNumbers: sheets.map((sheet) => sheet.dataset.page),
					sheetWidths: sheets.map((sheet) => sheet.querySelector('.pdf-page').getBoundingClientRect().width),
					sheetsInside: sheets.every((sheet) => {
						const bounds = sheet.getBoundingClientRect();
						return bounds.top >= top - 1 && bounds.bottom <= bottom + 1;
					}),
				};
			})()`) as { initialOverflow: number; fitZoom: number; verticalOverflow: number; horizontalOverflow: number;
				sheetNumbers: string[]; sheetWidths: number[]; sheetsInside: boolean };
			expect(fitted.initialOverflow).toBeGreaterThan(0);
			expect(fitted.verticalOverflow).toBeLessThanOrEqual(1);
			expect(fitted.horizontalOverflow).toBeLessThanOrEqual(1);
			expect(fitted.sheetNumbers).toEqual(Array.from({ length: publication.pageCount }, (_, index) => String(index + 1)));
			expect(new Set(fitted.sheetWidths).size).toBe(3);
			expect(fitted.sheetsInside).toBe(true);

			await browser.client.evaluate(`(() => {
				document.getElementById('zoomIn').click();
				const viewer = document.getElementById('viewer');
				viewer.scrollTop = viewer.scrollHeight;
			})()`);
			const manualZoom = await waitFor(async () => {
				const result = await browser!.client.evaluate(`(() => {
					const viewer = document.getElementById('viewer');
					const pages = document.getElementById('pages');
					const zoom = Number(pages.dataset.zoomRatio);
					return viewer.scrollTop > 1
						&& pages.querySelector('.pdf-sheet[data-page="${publication.pageCount}"] canvas')
						&& pages.dataset.renderedPublicationId === ${JSON.stringify(publication.id)} && zoom;
				})()`);
				return typeof result === 'number' ? result : null;
			}, 15_000);
			expect(manualZoom).toBeCloseTo(fitted.fitZoom * 1.25, 10);
		} finally {
			if (browser) await closePerformanceBrowser(browser);
		}
	}, 90_000);

	test('Fit Document paints every sheet of a twelve-page local PDF and releases overview rasters after zoom', async () => {
		server = await createPreviewServer({ port: 0 });
		const browser = await openPerformanceBrowser(server.url);
		try {
			const encodedPdf = markedPagesPdf(612, 12);
			const result = await browser.client.evaluate(`(async () => {
				${SEMANTIC_BROWSER_HELPERS}
				const live = byId('livePreview');
				live.checked = false;
				live.dispatchEvent(new Event('change', { bubbles: true }));
				const input = byId('localPdfFile');
				const transfer = new DataTransfer();
				const bytes = Uint8Array.from(atob(${JSON.stringify(encodedPdf)}), (value) => value.charCodeAt(0));
				transfer.items.add(new File([bytes], 'overview.pdf', { type: 'application/pdf' }));
				await browserWait(() => {
					if (!byId('localPdfStatus').hidden) return true;
					input.files = transfer.files;
					input.dispatchEvent(new Event('change', { bubbles: true }));
					return byId('localPdfStatus').hidden ? null : true;
				}, 'local PDF reader startup', 15000);
				const pages = byId('pages');
				const viewer = byId('viewer');
				const firstCanvas = () => pages.querySelector('.pdf-sheet[data-page="1"] canvas');
				const originalWidth = await browserWait(() => pages.dataset.renderedPublicationId?.startsWith('local:')
					? firstCanvas()?.width : null, 'original local PDF raster', 15000);
				byId('fitAllPages').click();
				await browserWait(() => [...pages.querySelectorAll('canvas')].some((canvas) => canvas.width < originalWidth / 2),
					'fitted local PDF raster', 15000);
				const fitted = {
					mounted: pages.querySelectorAll('.pdf-sheet').length,
					painted: canvasEvidence().filter(({ nonBlank }) => nonBlank).map(({ page }) => page),
					pixels: [...pages.querySelectorAll('canvas')].reduce((total, canvas) => total + canvas.width * canvas.height, 0),
					overflow: viewer.scrollHeight - viewer.clientHeight,
				};
				const zoom = byId('zoomLevel');
				zoom.value = '100%';
				zoom.dispatchEvent(new Event('change', { bubbles: true }));
				await browserWait(() => [...pages.querySelectorAll('canvas')].some((canvas) => canvas.width > originalWidth / 2),
					'regular zoom raster', 15000);
				return { ...fitted, zoomedCanvasCount: pages.querySelectorAll('canvas').length };
			})()`, 40_000) as { mounted: number; painted: number[]; pixels: number; overflow: number; zoomedCanvasCount: number };
			expect(result.mounted).toBe(12);
			expect(result.overflow).toBeLessThanOrEqual(1);
			expect(result.painted).toEqual(Array.from({ length: 12 }, (_, index) => index + 1));
			expect(result.pixels).toBeLessThanOrEqual(MAX_PDF_RASTER_PIXELS_TOTAL);
			expect(result.zoomedCanvasCount).toBeLessThanOrEqual(9);
		} finally {
			await closePerformanceBrowser(browser);
		}
	}, 90_000);

	test('reverse scroll keeps a painted PDF page visible before the next raster', async () => {
		server = await createPreviewServer({ port: 0 });
		const browser = await openPerformanceBrowser(server.url);
		try {
			const encodedPdf = markedPagesPdf(612, 3);
			const result = await browser.client.evaluate(`(async () => {
				${SEMANTIC_BROWSER_HELPERS}
				const live = byId('livePreview');
				live.checked = false;
				live.dispatchEvent(new Event('change', { bubbles: true }));
				const input = byId('localPdfFile');
				const transfer = new DataTransfer();
				const bytes = Uint8Array.from(atob(${JSON.stringify(encodedPdf)}), (value) => value.charCodeAt(0));
				transfer.items.add(new File([bytes], 'scroll.pdf', { type: 'application/pdf' }));
				const status = byId('localPdfStatus');
				await browserWait(() => {
					if (!status.hidden) return true;
					input.files = transfer.files;
					input.dispatchEvent(new Event('change', { bubbles: true }));
					return status.hidden ? null : true;
				}, 'local PDF reader startup', 15000);
				const viewer = byId('viewer');
				const pages = byId('pages');
				const sheet = (page) => pages.querySelector('.pdf-sheet[data-page="' + page + '"]');
				const first = await browserWait(() => pages.dataset.renderedPublicationId?.startsWith('local:')
					? sheet(1)?.querySelector('canvas')
					: null, 'first local PDF canvas', 15000);
				const top = () => viewer.getBoundingClientRect().top + viewer.clientTop;
				await new Promise(resolve => setTimeout(resolve, 250));
				const nextPageWasUnpainted = !sheet(2)?.querySelector('canvas');
				viewer.scrollTop += sheet(1).getBoundingClientRect().bottom - top() + 30;
				let paintedWhileScrolling = false;
				for (let frame = 0; frame < 36; frame++) {
					viewer.scrollTop += 2;
					await new Promise(requestAnimationFrame);
					if (sheet(2)?.querySelector('canvas')) {
						paintedWhileScrolling = canvasEvidence().some(({ page, nonBlank }) => page === 2 && nonBlank);
						if (paintedWhileScrolling) break;
					}
				}
				const sample = () => {
					const box = sheet(1)?.getBoundingClientRect();
					if (!box || box.bottom <= top() || box.top >= top() + viewer.clientHeight) return null;
					const canvas = sheet(1).querySelector('canvas');
					return {
						painted: canvasEvidence().some(({ page, nonBlank }) => page === 1 && nonBlank),
						sameCanvas: canvas === first,
						opaque: !!canvas && Number(getComputedStyle(canvas).opacity) === 1,
					};
				};
				const frames = [];
				for (let pass = 0; pass < 3; pass++) {
					viewer.scrollTop += sheet(1).getBoundingClientRect().bottom - top() + 30;
					await browserWait(() => sheet(2)?.querySelector('canvas'), 'second PDF canvas', 10000);
					await new Promise(resolve => setTimeout(resolve, 320));
					if (!sheet(1)) throw new Error('The previous page left the mounted overscan');
					viewer.scrollTop += sheet(1).getBoundingClientRect().bottom - top() - 34;
					for (let frame = 0; frame < 8; frame++) {
						await new Promise(requestAnimationFrame);
						const state = sample();
						if (state) frames.push(state);
					}
				}
				return { frames, nextPageWasUnpainted, paintedWhileScrolling, publicationId: pages.dataset.renderedPublicationId };
			})()`, 25_000) as {
				frames: Array<{ painted: boolean; sameCanvas: boolean; opaque: boolean }>;
				nextPageWasUnpainted: boolean;
				paintedWhileScrolling: boolean;
				publicationId: string;
			};
			expect(result.publicationId).toStartWith('local:');
			expect(result.nextPageWasUnpainted).toBe(true);
			expect(result.paintedWhileScrolling).toBe(true);
			expect(result.frames.length).toBeGreaterThanOrEqual(12);
			expect(result.frames.every(({ painted }) => painted)).toBe(true);
			expect(result.frames.every(({ sameCanvas }) => sameCanvas)).toBe(true);
			expect(result.frames.every(({ opaque }) => opaque)).toBe(true);
		} finally {
			await closePerformanceBrowser(browser);
		}
	}, 90_000);

	test('2000-page viewer mounts a bounded scroll window and rasterizes at most nine canvases', async () => {
		server = await createPreviewServer({ port: 0 });
		let browser: Awaited<ReturnType<typeof openPerformanceBrowser>> | null = null;
		try {
			browser = await openPerformanceBrowser(server.url);
			await waitFor(async () => await browser!.client.evaluate("document.readyState === 'complete' && Boolean(document.getElementById('render'))") === true ? true : null);
			const cdpProbe = await browser.client.evaluate(`window.__performanceScenario = { state: 'running' }; 42`);
			expect(cdpProbe).toBe(42);
			await browser.client.evaluate(`(async () => {
				const byId = (id) => document.getElementById(id);
				const wait = async (predicate, description, timeout = 30000) => {
					const deadline = Date.now() + timeout;
					while (Date.now() < deadline) {
						const value = await predicate();
						if (value) return value;
						await new Promise((resolve) => setTimeout(resolve, 25));
					}
					throw new Error('2000-page browser condition timed out: ' + description + ' ' + JSON.stringify({
						status: byId('status')?.textContent,
						publication: document.documentElement.dataset.committedPublicationId,
						page: byId('pageJump')?.value,
						sheets: document.querySelectorAll('#pages .pdf-sheet').length,
						canvases: document.querySelectorAll('#pages canvas').length,
					}));
				};
				await wait(() => document.readyState === 'complete' && byId('render'), 'editor ready');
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
						&& byId('pageJumpTotal').textContent === '2000'
						&& document.querySelectorAll('#pages canvas').length > 0;
				}, 'final PDF and viewer ready', 60000);
				const initialCanvasCount = document.querySelectorAll('#pages canvas').length;
				const deepPageInitiallyMounted = Boolean(document.querySelector('.pdf-sheet[data-page="1500"]'));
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
				}, 'page 1500 centered and rasterized', 15000);
				const renderedPages = [...document.querySelectorAll('#pages canvas')]
					.map((canvas) => Number(canvas.closest('.pdf-sheet')?.dataset.page));
				const jumpedPage = byId('pageJump').value;
				byId('fitAllPages').click();
				const fitRatio = Number(byId('pages').dataset.zoomRatio);
				const fitScrollRange = byId('viewer').scrollHeight - byId('viewer').clientHeight;
				const fitPage = byId('pageJump').value;
				const atZoomFloor = byId('zoomOut').disabled;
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
					mountedSheets: document.querySelectorAll('#pages .pdf-sheet').length,
					deepPageInitiallyMounted,
					initialCanvasCount,
					finalCanvasCount: document.querySelectorAll('#pages canvas').length,
					renderedPages,
					jumpedPage,
						fitPage,
						fitScrollRange,
						atZoomFloor,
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
			expect(resolved).toMatchObject({
				deepPageInitiallyMounted: false, jumpedPage: '1500', fitPage: '1500', atZoomFloor: true, percent: '100%',
			});
			expect(Number(resolved.fitRatio)).toBe(PDF_ZOOM_MIN);
			expect(Number(resolved.fitScrollRange)).toBeGreaterThan(0);
			expect(Number(resolved.mountedSheets)).toBeLessThan(128);
			expect(Number(resolved.initialCanvasCount)).toBeLessThanOrEqual(9);
			expect(Number(resolved.finalCanvasCount)).toBeLessThanOrEqual(9);
			expect((resolved.renderedPages as number[])).toContain(1500);
			expect(Number(resolved.zoomRatio)).toBeGreaterThan(Number(resolved.fitRatio));
			expect(Number(resolved.zoom800Ratio)).toBeCloseTo(8, 12);
			expect(Number(resolved.rasterPixels)).toBeLessThanOrEqual(MAX_PDF_RASTER_PIXELS_TOTAL);
			expect(resolved.generation).toMatchObject({ sourceRenderCount: 1, finalPageCount: 2000 });
			const originalSummary = await captureProjectSummary(browser);
			const { client } = browser;
			const { navigation: restoredNavigation, state: restored } = await readAfterNavigation<Record<string, unknown>>(
				client, () => client.send('Page.reload'), `(async () => {
					if (document.readyState !== 'complete' || document.getElementById('pageJumpTotal')?.textContent !== '2000'
						|| document.querySelectorAll('#pages canvas').length === 0
						|| document.getElementById('summaryFiles')?.children.length !== 4
						|| !document.getElementById('status')?.textContent.includes(' · ')) return null;
					const session = await fetch('/api/session').then((response) => response.json());
					return {
						pages: document.getElementById('pageJumpTotal').textContent,
						canvases: document.querySelectorAll('#pages canvas').length,
						files: document.getElementById('summaryFiles').children.length,
						status: document.getElementById('status').textContent,
						generation: session.generation,
						transport: session.pdfTransport,
					};
				})()`, 30_000);
			expect(restored).toMatchObject({ pages: '2000', files: 4, transport: 'bytes' });
			expect(Number(restored.canvases)).toBeLessThanOrEqual(9);
			expect(String(restored.status)).toMatch(/\s·\s/);
			expect(restored.generation).toEqual(resolved.generation);
			expect(await captureProjectSummary(browser)).toEqual(originalSummary);
			expect(client.navigation.isReady(restoredNavigation)).toBe(true);
		} finally {
			await browser?.close();
		}
	}, 200_000);
});
