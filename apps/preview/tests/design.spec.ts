import { inspectExportControls } from './export-controls.helper.ts';
import { FORMATTER_CHUNK, LESS_CHUNK } from './preview-chunks.helper.ts';
import { BUILTIN_TEMPLATE_IDS, BUILTIN_TEMPLATE_REGISTRY } from '../src/client/template-gallery.registry.ts';
// S3 — design system audit: token-based themes (brand PRIMARY keeps the five
// policy hexes), custom animated dropdowns, themed scrollbars, real app logo,
// owner footer with copyright + profile links. Static audits + pure-module
// tests (no browser needed; the bundle is exercised by preview.spec.ts).
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { h } from 'preact';
import { render } from 'preact-render-to-string';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';
import { PROFILE_LINKS, OWNER_NAME, copyrightLine, footerHtml } from '../src/client/footer.ui.ts';
import { profileIcon } from '../src/client/icons.ui.ts';
import { readPreviewStyleSource, readPreviewViewSource } from './view-source.helper.ts';
import { findDevToolsPage } from './devtools-target.helper.ts';
import { openOwnedPreviewBrowser, spawnOwnedPreviewBrowserProcess, type OwnedPreviewBrowser } from './devtools-browser.helper.ts';
import type { OwnedNavigation } from './navigation-ownership.helper.ts';
import { capturePreviewStylesheet, previewStylesheetRevision } from './preview-stylesheet.fixture.ts';
import { BRAND_ASSET_DIRECTORY, BRAND_ASSETS, brandAssetHref } from '../../../libs/app-shell/brand-assets.constant.ts';
import { nativeEngineStatus, preparePreviewTestBrowser, verifyPinnedPreviewTestBrowser } from '../../../libs/native/native.helper.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { repositoryRootsFrom } from '../../../libs/native/repository-root.helper.ts';
import { provisionPackagedWorker } from '../../../product/yampdf/bindings/ts/src/client.service.ts';
import { PreviewChrome } from '../../../libs/app-shell/preview-chrome.component.tsx';
import { DataWorkspaceComponent } from '../src/client/components/data-workspace.component.tsx';
import { STRINGS } from '../src/client/i18n.ui.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../../..');
const BROWSER_FIXTURE_ROOT = repositoryRootsFrom(ROOT).sharedRoot;
const css = readPreviewStyleSource();
const html = readPreviewViewSource();
const chromeMarkup = render(h(PreviewChrome, { translateInPlace: true }));
const app = readFileSync(join(HERE, '../src/application/studio-controller.service.ts'), 'utf8');
const dd = readFileSync(join(HERE, '../../../libs/app-shell/dropdown.ui.ts'), 'utf8');
const templateFeature = readFileSync(join(HERE, '../src/features/templates/template-feature.service.ts'), 'utf8');
// The HTML load event can precede the deferred controller and its draft restoration.
const previewControlsReady = `document.readyState === 'complete'
	&& document.getElementById('lang')?.classList.contains('dd-native')`;
let enginePath: string;

interface CdpReply { id?: number; result?: { result?: { value?: unknown }; exceptionDetails?: { text?: string; exception?: { description?: string } } }; error?: { message?: string } }
class CdpClient {
	private nextId = 1;
	private readonly pending = new Map<number, { resolve: (value: CdpReply['result']) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
	readonly socket: WebSocket;

	constructor(url: string) {
		this.socket = new WebSocket(url);
		this.socket.addEventListener('message', (event) => {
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

	fire(method: string, params: Record<string, unknown> = {}): void {
		this.socket.send(JSON.stringify({ id: this.nextId++, method, params }));
	}

	async send(method: string, params: Record<string, unknown> = {}): Promise<CdpReply['result']> {
		const id = this.nextId++;
		const promise = new Promise<CdpReply['result']>((resolve, reject) => {
			const timer = setTimeout(() => {
				this.pending.delete(id);
				reject(new Error(`CDP ${method} timed out`));
			}, 15000);
			this.pending.set(id, { resolve, reject, timer });
		});
		this.socket.send(JSON.stringify({ id, method, params }));
		return promise;
	}

	async evaluate(expression: string): Promise<unknown> {
		const reply = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
		const exception = reply?.exceptionDetails;
		if (exception) {
			const source = expression.length > 320 ? `${expression.slice(0, 320)}…` : expression;
			throw new Error(`${exception.exception?.description ?? exception.text ?? 'Browser evaluation failed'}\nSCRIPT: ${source}`);
		}
		return reply?.result?.value;
	}

	close(): void { this.socket.close(); }
}

let browserServer: PreviewServer | null = null;
let browserProcess: ReturnType<typeof spawnOwnedPreviewBrowserProcess> | null = null;
let browser: CdpClient | null = null;
let browserDebuggerUrl = '';
async function freshBrowserEvaluate(expression: string): Promise<unknown> {
	const probe = new CdpClient(browserDebuggerUrl);
	try {
		await probe.ready();
		return await probe.evaluate(expression);
	} finally {
		probe.close();
	}
}

async function waitFor<T>(read: () => Promise<T | null>, timeoutMs = 15000, verify?: () => void): Promise<T> {
	const deadline = performance.now() + timeoutMs;
	let last: unknown;
	while (performance.now() < deadline) {
		verify?.();
		try {
			const value = await read();
			if (value !== null) return value;
		} catch (error) { last = error; }
		await new Promise((resolve) => setTimeout(resolve, 25));
	}
	throw new Error(`Browser condition timed out: ${String(last ?? '')}`);
}

async function waitForOwnedNavigation(client: OwnedPreviewBrowser['client'], previous: OwnedNavigation) {
	return waitFor(async () => {
		const current = client.navigation.snapshot();
		return current && current.generation > previous.generation && client.navigation.isReady(current) ? current : null;
	}, 30_000, () => {
		if (!client.navigation.isAttached || client.socket.readyState !== WebSocket.OPEN) {
			throw new Error(`Owned CDP target ${client.targetId} detached during navigation`);
		}
	});
}

async function evaluateAtOwnedNavigation(
	client: OwnedPreviewBrowser['client'],
	navigation: OwnedNavigation,
	expression: string,
	timeoutMs = 30_000,
): Promise<unknown> {
	return waitFor(async () => {
		if (!client.navigation.isReady(navigation)) return null;
		const value = await client.evaluate(expression, timeoutMs);
		return client.navigation.isReady(navigation) && value !== null && value !== false ? value : null;
	}, timeoutMs, () => {
		if (!client.navigation.isAttached || client.socket.readyState !== WebSocket.OPEN) {
			throw new Error(`Owned CDP target ${client.targetId} detached while evaluating navigation`);
		}
	});
}

beforeAll(() => {
	enginePath = preparePreviewTestBrowser();
}, 320_000);

async function getDesignServer(): Promise<PreviewServer> {
	browserServer ??= await createPreviewServer({ port: 0 });
	return browserServer;
}

async function closeDesignBrowser(): Promise<void> {
	const owned = browserProcess;
	browser?.close();
	browser = null;
	browserProcess = null;
	browserDebuggerUrl = '';
	if (owned) {
		await owned.close();
		expect(() => process.kill(owned.process.pid, 0)).toThrow();
	}
}

async function closeDesignFixture(): Promise<void> {
	const server = browserServer;
	browserServer = null;
	try {
		await closeDesignBrowser();
	} finally {
		await server?.stopAndWaitForClientBuild();
	}
}

// Bun runs afterEach on a failed case even when --bail skips afterAll.
afterEach(closeDesignFixture);
afterAll(closeDesignFixture);

test('Data workspace exposes an accessible trusted registry row preview', () => {
	const markup = render(h(DataWorkspaceComponent, {}));
	expect(markup).toContain('id="dataVariantRow"');
	expect(markup).toContain('aria-describedby="dataVariantRowStatus"');
	expect(markup).toContain('id="dataVariantProjectedHtml"');
	expect(markup).toContain('id="copyDataVariantHtml"');
	expect(markup).toContain('id="copyDataVariantHtmlStatus"');
	expect(markup).toContain('role="status" aria-live="polite"');
	expect(markup).toContain('data-i18n="dataVariantTrustNote"');
	expect(STRINGS.copyCodeTitle).toMatchObject({ en: 'Copy source code', es: 'Copiar código fuente', fr: 'Copier le code source', pt: 'Copiar código-fonte' });
	expect(STRINGS.dataVariantRowLabel).toMatchObject({ fr: 'Prévisualiser une ligne de données', pt: 'Pré-visualizar uma linha de dados' });
	expect(STRINGS.dataVariantRowNumber).toMatchObject({ en: 'Row number', es: 'Número de fila', fr: 'Numéro de ligne', pt: 'Número da linha' });
	expect(STRINGS.dataVariantRowClear).toMatchObject({ en: 'Clear row selection', es: 'Quitar selección de fila', fr: 'Effacer la sélection de ligne', pt: 'Limpar seleção da linha' });
	expect(STRINGS.dataVariantCallbackIncompatible.en).toContain('SDK or CLI');
	expect(STRINGS.dataVariantCallbackIncompatible.es).toContain('SDK o CLI');
});

test('native HTML/CSS Preview publishes the visible PDF', async () => {
	const server = await createPreviewServer({ port: 0 });
	try {
		await exerciseNativePreview(server.url);
	} finally {
		server.stop();
	}
}, 300_000);

async function exerciseNativePreview(url: string): Promise<void> {
	const installed = verifyPinnedPreviewTestBrowser(enginePath);
	const noSandbox = process.platform === 'linux'
		&& (process.env.YAMPDF_NO_SANDBOX === '1' || process.getuid?.() === 0 || existsSync('/.dockerenv'));
	if (process.platform !== 'linux') expect(process.env.YAMPDF_NO_SANDBOX).not.toBe('1');

	const results: Array<{ width: number; height: number; language: string; pdfSha256: string }> = [];
	for (const [width, height] of [[1440, 900], [390, 844]] as const) {
		const owned = await openOwnedPreviewBrowser({
			root: BROWSER_FIXTURE_ROOT, enginePath, url, profilePrefix: 'design-native-browser-', width, height,
			noSandbox, gracefulClose: true, startupStderr: 'capture',
			startupError: (error, w, h, diagnostic) => `Native Preview browser ${w}×${h}: ${error}\n${diagnostic}`,
			defaultEvaluateTimeoutMs: 5_000,
			evaluateTimeoutMessage: (_expression, ms) => `Native Preview evaluation exceeded ${ms} ms`,
			readyExpression: "document.querySelector('#examples option[value=label]') !== null",
		});
		const { client } = owned;
		let phase = 'viewport setup';
		try {
			await client.send('Emulation.setDeviceMetricsOverride', {
				width, height, screenWidth: width, screenHeight: height, deviceScaleFactor: 1, mobile: width <= 640,
			});
			phase = 'load the label preset';
			await client.evaluate(`(() => {
				const select = document.getElementById('examples');
				select.value = 'label';
				select.dispatchEvent(new Event('change', { bubbles: true }));
			})()`);
			let publicationId = await waitFor(async () => {
				const state = await client.evaluate(`(() => {
					const root = document.documentElement;
					return root.dataset.committedTemplateId === 'label'
						&& document.getElementById('html').value.includes('asset:label-symbol')
						&& root.dataset.committedPublicationId;
				})()`);
				return typeof state === 'string' && state ? state : null;
			}, 45_000);

			for (const [language, buttonLabel, presetName] of [
				['en', 'Render final PDF', 'Product passport label'],
				['es', 'Generar PDF final', 'Etiqueta de pasaporte de producto'],
			] as const) {
				phase = `set ${language} and edit the preset`;
				const html = `<main>YamPdf native ${language} ${width}</main>`;
				const css = '@page{size:100mm 50mm;margin:0}body{margin:0}main{box-sizing:border-box;width:60mm;height:24mm;margin:13mm auto;background:#174cb0;color:white;padding:2mm}';
				await client.evaluate(`(() => {
					const set = (id, value) => {
						const input = document.getElementById(id);
						input.value = value;
						input.dispatchEvent(new Event('input', { bubbles: true }));
						input.dispatchEvent(new Event('change', { bubbles: true }));
					};
					set('lang', ${JSON.stringify(language)});
					set('html', ${JSON.stringify(html)});
					set('css', ${JSON.stringify(css)});
				})()`);
				await waitFor(async () => await client.evaluate(`(() => {
					const render = document.getElementById('render');
					const label = document.querySelector('#examples option[value=label]');
					return innerWidth === ${width} && innerHeight === ${height} && !render.disabled
						&& document.documentElement.lang === ${JSON.stringify(language)}
						&& label.textContent === ${JSON.stringify(presetName)}
						&& render.getAttribute('aria-label') === ${JSON.stringify(buttonLabel)};
				})()`) === true ? true : null, 15_000);
				phase = `render the edited ${language} document and display its canvas`;
				await client.evaluate("document.getElementById('render').click()");
				const renderedId = await waitFor(async () => {
					const state = await client.evaluate(`(() => {
						const pages = document.getElementById('pages');
						const id = document.documentElement.dataset.committedPublicationId;
						if (!id || id === ${JSON.stringify(publicationId)} || pages.dataset.pdfPublicationId !== id
							|| pages.dataset.renderedPublicationId !== id || pages.querySelectorAll('canvas').length !== 1) return null;
						const canvas = pages.querySelector('canvas');
						canvas.scrollIntoView({ block: 'center' });
						const rect = canvas.getBoundingClientRect();
						if (rect.bottom <= 0 || rect.top >= innerHeight || rect.right <= 0 || rect.left >= innerWidth) return null;
						const sample = document.createElement('canvas');
						sample.width = 24;
						sample.height = 16;
						const context = sample.getContext('2d');
						context.drawImage(canvas, 0, 0, sample.width, sample.height);
						const pixels = context.getImageData(0, 0, sample.width, sample.height).data;
						let blue = 0;
						for (let i = 0; i < pixels.length; i += 4) {
							if (pixels[i + 3] > 200 && pixels[i] < 90 && pixels[i + 2] > pixels[i + 1] + 45) blue++;
						}
						return blue >= 20 ? id : null;
					})()`);
					return typeof state === 'string' ? state : null;
				}, 45_000);

				phase = `verify the ${language} publication bytes`;
				const [sessionResponse, inline, download] = await Promise.all([
					fetch(`${url}/api/session`), fetch(`${url}/api/pdf`), fetch(`${url}/api/pdf?download=1`),
				]);
				expect(sessionResponse.ok && inline.ok && download.ok).toBe(true);
				const { info, generation, job } = await sessionResponse.json();
				expect(job.html).toContain(`YamPdf native ${language} ${width}`);
				expect(generation).toMatchObject({ publicationId: renderedId, finalPageCount: 1 });
				expect(info.pages).toBe(1);
				expect(info.boxesMm[0].w).toBeCloseTo(100, 0);
				expect(info.boxesMm[0].h).toBeCloseTo(50, 0);
				const bytes = Buffer.from(await inline.arrayBuffer());
				expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
				expect(bytes.equals(Buffer.from(await download.arrayBuffer()))).toBe(true);
				const pdfSha256 = createHash('sha256').update(bytes).digest('hex');
				expect(generation.byteLength).toBe(bytes.length);
				expect(generation.pdfSha256).toBe(pdfSha256);
				expect(download.headers.get('content-disposition')).toContain('attachment');
				for (const response of [inline, download]) {
					expect(response.headers.get('x-yampdf-publication-id')).toBe(renderedId);
					expect(response.headers.get('x-yampdf-pdf-sha256')).toBe(pdfSha256);
				}
				results.push({ width, height, language, pdfSha256 });
				publicationId = renderedId;
			}
		} catch (error) {
			const state = await client.evaluate(`(() => {
				const pages = document.getElementById('pages');
				return {
					status: document.getElementById('status').textContent,
					template: document.getElementById('examples').value,
					publication: document.documentElement.dataset.committedPublicationId,
					viewerPublication: pages.dataset.pdfPublicationId,
					renderedPublication: pages.dataset.renderedPublicationId,
					canvases: pages.querySelectorAll('canvas').length,
					viewport: [innerWidth, innerHeight, document.documentElement.lang],
				};
			})()`).catch(() => null);
			throw new Error(`Native Preview ${width}×${height} could not ${phase}. ${JSON.stringify(state)}`, { cause: error });
		} finally {
			await owned.close();
			expect(existsSync(owned.profile)).toBe(false);
		}
	}
	console.log(JSON.stringify({ kind: 'native-preview', platform: process.platform, arch: process.arch, browser: installed.version, browserSha256: installed.sha256, sandbox: !noSandbox, results }));
}

describe('custom animated dropdowns', () => {
	test('menu opens/closes with opacity+transform transition and caret rotation', () => {
		expect(css).toMatch(/\.dd-menu\s*{[^}]*transition:[^}]*opacity/s);
		expect(css).toMatch(/\.dd\.open \.dd-menu\s*{[^}]*opacity: 1/s);
		expect(css).toMatch(/\.dd\.open \.dd-caret\s*{[^}]*rotate\(180deg\)/s);
	});
	test('dropdown module: ARIA combobox, keyboard, groups, hidden native select', () => {
		expect(dd).toContain("aria-haspopup', 'listbox'");
		expect(dd).toContain("'ArrowDown'");
		expect(dd).toContain("'Escape'");
		expect(dd).toContain('HTMLOptGroupElement');
		expect(dd).toContain("dispatchEvent(new Event('change'");
		expect(css).toContain('select.dd-native { display: none; }');
		expect(app).toContain('enhanceDropdown');
	});
	test('all selects are enhanced and carry local flags, logos, and theme swatches', () => {
		expect(app).toContain('summaryFeature.languageSelect, summaryFeature.modeSelect');
		for (const locale of ['en', 'es']) {
			expect(chromeMarkup).toContain(`data-icon-src="/assets/preview/flags/${locale}.svg"`);
		}
		for (const theme of ['brand', 'light', 'dark']) {
			expect(chromeMarkup).toContain(`data-swatch="${theme}"`);
		}
		expect(chromeMarkup).not.toMatch(/data-swatch="#[0-9a-f]{6}"/i);
		expect(html).toMatch(/<img className="tech-logo"[^>]+previewLanguageIcon\('html'\)/);
		expect(html).toContain("data-icon-src={previewLanguageIcon('css')}");
		expect(dd).toContain("option.iconSrc.includes('/assets/languages/')");
		expect(css).toContain('.dd-option-swatch {');
		expect(app).toContain('populateCapabilityLanguages');
		expect(app).toContain('option.value = language.id');
		expect(html).toContain('id="sdkBackendGroup"');
		expect(html).toContain('id="sdkBrowserGroup"');
		expect(css).toContain("mask: url('/branding/cartago-current.svg') center / 100% 100% no-repeat");
	});
});

describe('real app logo + owner footer', () => {
	test('header shows the canonical app logo served in place', () => {
		expect(html).toContain("brandAssetHref(assetBase, 'logo')");
		expect(html).toContain("brandAssetHref(assetBase, 'banner')");
		expect(html).toContain('className="app-logo app-shell__logo" src={logoSrc}');
		expect(html).toContain('rel="icon" href="/favicon.svg"');
	});
	test('Preview serves the original brand assets with the correct MIME types', async () => {
		const { url } = await getDesignServer();
		const files = await Promise.all(Object.entries(BRAND_ASSETS).map(async ([name, { filename, contentType }]) => {
			const response = await fetch(`${url}/${BRAND_ASSET_DIRECTORY}/${filename}`);
			const body = Buffer.from(await response.arrayBuffer());
			return { name, status: response.status, type: response.headers.get('content-type'), contentType,
				matches: body.equals(readFileSync(join(ROOT, BRAND_ASSET_DIRECTORY, filename))) };
		}));
		for (const { name, status, type, contentType, matches } of files) {
			expect({ status, type, matches }, name).toEqual({ status: 200, type: contentType, matches: true });
		}
		const alias = await fetch(`${url}/favicon.svg`);
		expect(alias.status).toBe(200);
		expect(Buffer.from(await alias.arrayBuffer()).equals(readFileSync(join(ROOT, brandAssetHref('', 'favicon'))))).toBe(true);
	});
	test('section headings use semantic code/eye SVG symbols instead of numeric badges', () => {
		expect(html).toContain('data-ui-icon="code"');
		expect(html).toContain('data-ui-icon="eye"');
		expect(html).toContain('id="templateList"');
		expect(html).toContain('id="dataPresetList"');
		expect(html).toContain('id="dataEditorJson"');
		expect(html).toContain('id="dataEditorCallback"');
		expect(html).toMatch(/class(?:Name)?="record-manager-layout"/);
		expect(html).toContain('id="templateLoad"');
		expect(html).toContain('id="templateDelete"');
		expect(html).toContain('id="templateOverwrite"');
		expect(css).toContain('.record-manager-layout { display: grid; grid-template-columns: 210px minmax(0, 1fr)');
		expect(css).toContain('.data-editor-grid { display: grid; grid-template-columns: 1fr;');
		expect(css).toContain('&__editors {');
		expect(css).toContain('.template-dialog { width: calc(100vw - var(--space-4)); max-height: calc(100dvh - var(--space-4))');
		expect(css).toContain('&__item {');
		expect(html).not.toContain('class="panel-index"');
		expect(html).not.toMatch(/>0[12]<\/span>/);
		expect(css).toContain('.panel-icon');
		expect(css).toContain('.template-library');
		expect(css).toContain('&__list');
		expect(css).toContain('&__preview');
		expect(css).toContain('object-fit: cover');
		expect(templateFeature).toContain('mediaArchivePreviewUrl');
		expect(templateFeature).toContain('template-library__preview');
		expect(css).toContain('.panel-actions #render');
		expect(css).toContain('.template-code-summary');
		expect(css).toContain('.template-transfer-actions');
	});
	test('footer catalog: owner copyright + GitHub/npm/Docker/LinkedIn/portfolio links', () => {
		expect(OWNER_NAME).toBe('Mario Cabrero Volarich');
		const ids = PROFILE_LINKS.map((l) => l.id);
		for (const id of ['github', 'npm', 'docker', 'linkedin', 'portfolio']) expect(ids).toContain(id);
		expect(PROFILE_LINKS.find((l) => l.id === 'github')!.href).toBe('https://github.com/CartagoGit');
		expect(PROFILE_LINKS.find((l) => l.id === 'npm')!.href).toContain('npmjs.com');
		expect(PROFILE_LINKS.find((l) => l.id === 'docker')!.href).toContain('hub.docker.com');
		expect(PROFILE_LINKS.find((l) => l.id === 'linkedin')!.href).toContain('linkedin.com/in/');
		const docker = profileIcon('docker');
		expect(docker).toContain('viewBox="0 0 1252 757.78"');
		expect(docker).toContain('fill="currentColor"');
		expect(docker).toContain('M1077.76,0c-75.81');
		expect(docker).not.toContain('M13.983 11.078');
		expect(css).not.toContain('.f-link--docker');
		expect(css).toMatch(/\.f-link .profile-icon\s*\{[^}]*width:\s*19px;[^}]*height:\s*19px/s);
		const portfolio = profileIcon('portfolio');
		expect(portfolio).toContain('profile-icon--cartago');
		expect(portfolio).toContain('aria-hidden="true"');
		expect(portfolio).not.toContain('<svg');
		expect(css).toContain("mask: url('/branding/cartago-current.svg')");
		expect(css).toContain('background: currentColor');
	});
	test('copyright line is bilingual and footer HTML is safe (noopener, aria)', () => {
		expect(copyrightLine('en')).toContain(`© 2026 ${OWNER_NAME}`);
		expect(copyrightLine('es')).toContain('Todos los derechos reservados');
		const fh = footerHtml('es');
		expect(fh).toContain('rel="noopener noreferrer"');
		expect(fh).toContain('aria-label');
		expect(fh).toContain('<svg');
		expect(fh).toContain('Vista previa local · descarga directa');
		expect(fh).toContain('id="health"');
		expect(fh).toContain('f-session-status');
		expect(fh).not.toContain('<script');
	});
	test('app wires the footer and re-renders it on language change', () => {
		expect(chromeMarkup).toMatch(/<footer\b[^>]*id="appFooter"[^>]*>/);
		expect(app).toContain('footerHtml(lang)');
		expect(css).toContain('.app-footer');
		expect(css).toContain('.f-link:hover');
	});
});

async function navigateBrowser(width: number, height: number): Promise<void> {
	await closeDesignBrowser();
	const { url } = await getDesignServer();
	browserProcess = spawnOwnedPreviewBrowserProcess({
		root: BROWSER_FIXTURE_ROOT, profilePrefix: 'design-browser', enginePath,
		args: ['--no-sandbox', '--disable-dev-shm-usage', '--remote-debugging-port=0', `--window-size=${width},${height}`, url],
	});
	const { process: child, profile } = browserProcess;
	const loadedTarget = await waitFor(async () => {
		if (child.exitCode !== null) throw new Error(`headless shell exited with code ${child.exitCode}`);
		return findDevToolsPage(profile, (page) => page.url.startsWith(url) && page.title.includes('YamPdf'));
	}, 30_000);
	browserDebuggerUrl = loadedTarget;
	const navigator = new CdpClient(loadedTarget);
	browser = navigator;
	await navigator.ready();
	await navigator.send('Runtime.enable');
	await navigator.send('Emulation.setDeviceMetricsOverride', {
		width,
		height,
		deviceScaleFactor: 1,
		mobile: width <= 640,
		screenWidth: width,
		screenHeight: height,
	});
	await waitFor(async () => {
		const ready = await browser!.evaluate(`(async () => {
			if (document.readyState !== 'complete') return false;
			const entry = document.querySelector('script[type="module"][src="/app.js"]');
			if (!entry) return false;
			// Reuse the page's module evaluation, including asynchronous session bootstrap.
			await import(entry.src);
			return ['saveExample', 'footerStatusMount', 'viewerProgressMount'].every((id) => document.getElementById(id) !== null);
		})()`);
		return ready === true ? true : null;
	}, 30000);
}

test('export controls keep matching heights across SDK choices', async () => {
	for (const width of [1440, 960, 390, 320]) {
		await navigateBrowser(width, 900);
		await waitFor(async () => await browser!.evaluate(`document.getElementById('summaryLanguage').options.length > 0`) === true ? true : null, 30_000);
		expect(await browser!.evaluate(inspectExportControls), String(width)).toEqual([]);
	}
}, 120_000);

test('stacked panel shortcuts move keyboard focus without changing the URL', async () => {
	for (const [width, height, reducedMotion] of [[320, 568, true], [390, 844, false], [960, 844, true], [961, 844, true], [1440, 900, false]] as const) {
		await navigateBrowser(width, height);
		await browser!.send('Emulation.setEmulatedMedia', {
			features: [{ name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' }],
		});
		await waitFor(async () => await browser!.evaluate(`Boolean(document.querySelector('#pdfMergeMount .pdf-merge__trigger'))`) ? true : null, 30000);
		const layout = await browser!.evaluate(`(() => {
			const locale = document.getElementById('lang');
			locale.value = 'en';
			locale.dispatchEvent(new Event('change', { bubbles: true }));
			locale.value = 'es';
			locale.dispatchEvent(new Event('change', { bubbles: true }));
			const [result, editor] = document.querySelectorAll('.workspace-jump');
			if (innerWidth > 960) return [innerWidth, result.offsetWidth, editor.offsetWidth];
			const merge = document.querySelector('#pdfMergeMount .pdf-merge__trigger');
			const box = editor.getBoundingClientRect();
			if (document.getElementById('templateOpenMergeDialog').disabled) throw Error('A loaded dialog was disabled on a locale change');
			const mergeBox = merge.getBoundingClientRect();
			history.replaceState(history.state, '', '#existing-anchor');
			const scrollTo = window.scrollTo.bind(window);
			window.scrollTo = options => {
				document.documentElement.dataset.jumpBehavior = options.behavior;
				document.documentElement.dataset.jumpTop = String(options.top);
				scrollTo(options);
			};
			// Reproduce a late layout shift between activating the control and painting the title.
			if (innerWidth === 390) result.addEventListener('click', () => {
				requestAnimationFrame(() => {
					document.getElementById('resultTitle').style.translate = '0 -8px';
				});
			}, { capture: true, once: true });
			result.focus({ preventScroll: true });
			return [innerWidth, result.textContent, editor.textContent, merge.textContent,
				box.width > 0 && box.right <= mergeBox.left && mergeBox.right <= innerWidth,
				document.scrollingElement.scrollWidth <= innerWidth];
		})()`);
		if (width > 960) {
			expect(layout).toEqual([width, 0, 0]);
			continue;
		}
		expect(layout).toEqual([width, 'Resultado', 'Editor', 'Unir PDF', true, true]);

		const keyboardJump = async (target: 'editorTitle' | 'resultTitle') => {
			const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 };
			await browser!.send('Input.dispatchKeyEvent', { ...enter, type: 'keyDown', text: '\r', unmodifiedText: '\r' });
			await browser!.send('Input.dispatchKeyEvent', { ...enter, type: 'keyUp' });
			const arrival = await waitFor(async () => await browser!.evaluate(`(() => {
				const heading = document.getElementById('${target}');
				const position = heading.getBoundingClientRect();
				const stickyBar = document.querySelector('.app-shell__bar--sticky').getBoundingClientRect();
				const root = document.scrollingElement;
				const scrollTarget = Math.max(0, Math.min(Number(document.documentElement.dataset.jumpTop), root.scrollHeight - root.clientHeight));
				if (document.activeElement !== heading || position.top < stickyBar.bottom + 3 || position.bottom > innerHeight
					|| !Number.isFinite(scrollTarget) || Math.abs(scrollY - scrollTarget) > 1) {
					throw Error(JSON.stringify({ width: innerWidth, height: innerHeight, target: heading.id,
						focus: document.activeElement?.outerHTML.slice(0, 150), top: position.top, bottom: position.bottom,
						stickyBottom: stickyBar.bottom, scrollY, scrollTarget, behavior: document.documentElement.dataset.jumpBehavior }));
				}
				return { hash: location.hash, behavior: document.documentElement.dataset.jumpBehavior, scrollY };
			})()`) as { hash: string; behavior: string; scrollY: number } | null);
			expect(arrival.hash).toBe('#existing-anchor');
			expect(arrival.behavior).toBe(reducedMotion ? 'instant' : 'smooth');
			return arrival.scrollY;
		};
		const resultScroll = await keyboardJump('resultTitle');
		await browser!.evaluate(`document.querySelector('[aria-controls="editorPanel"].workspace-jump').focus({ preventScroll: true })`);
		expect(await keyboardJump('editorTitle')).toBeLessThan(resultScroll);

		if (width === 390) {
			await browser!.evaluate(`(() => {
				const merge = document.querySelector('#pdfMergeMount .pdf-merge__trigger');
				merge.scrollIntoView({ block: 'center', behavior: 'instant' });
				merge.focus({ preventScroll: true });
				merge.click();
			})()`);
			expect(await browser!.evaluate(`Boolean(document.querySelector('dialog.pdf-merge:modal'))`)).toBe(true);
			await browser!.evaluate(`document.querySelector('dialog.pdf-merge').close()`);
			await waitFor(async () => await browser!.evaluate(`document.activeElement?.matches('.pdf-merge__trigger')`) ? true : null);
			const fullscreen = await browser!.send('Runtime.evaluate', {
				expression: 'document.getElementById("pdfPanel").requestFullscreen().then(() => true)',
				awaitPromise: true, returnByValue: true, userGesture: true,
			});
			expect(fullscreen?.result?.value).toBe(true);
			expect(await browser!.evaluate(`[document.fullscreenElement.id, ...[...document.querySelectorAll('.workspace-jump')].map(button => button.offsetWidth)]`))
				.toEqual(['pdfPanel', 0, 0]);
			await browser!.evaluate('document.exitFullscreen()');
			expect(await browser!.evaluate(`location.hash`)).toBe('#existing-anchor');
		}
	}
}, 60_000);

for (const [width, height] of [[1440, 900], [390, 844], [320, 568]] as const) {
	test(`${width}px stylesheet menu fits the selected label, icon and checkmark`, async () => {
		await navigateBrowser(width, height);
		const result = await browser!.evaluate(`(async () => {
			document.getElementById('editorTabStyles').click();
			await new Promise(requestAnimationFrame);
			const select = document.getElementById('styleType');
			const panel = select.closest('.editor-code-panel');
			await Promise.all(panel.getAnimations().map(animation => animation.finished));
			const dropdown = select.closest('.dd');
			const trigger = dropdown.querySelector('.dd-btn');
			const menu = dropdown.querySelector('.dd-menu');
			const labelFits = (clip) => {
				const range = document.createRange();
				range.selectNodeContents(clip.querySelector('.dd-option-label'));
				const text = range.getBoundingClientRect();
				const bounds = clip.getBoundingClientRect();
				return text.width > 0 && text.left >= bounds.left - .5 && text.right <= bounds.right + .5;
			};
			const readableArtwork = (image) => {
				const style = getComputedStyle(image);
				return image.naturalWidth > 0 && style.filter === 'none' && style.maskImage === 'none'
					&& style.opacity === '1' && style.backgroundColor === 'rgb(248, 250, 252)'
					&& parseFloat(style.height) - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) >= 24
					&& parseFloat(style.width) - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) >= 24;
			};
			const values = [];
			for (const value of ['css', 'scss', 'sass']) {
				trigger.click();
				if (select.value !== value) {
					menu.querySelector('[data-value="' + value + '"]').click();
					trigger.click();
				}
				await Promise.all(menu.getAnimations().map(animation => animation.finished));
				const selected = menu.querySelector('[aria-selected="true"]');
				const images = [trigger, selected].map(node => node.querySelector('img[data-icon-kind="language"]'));
				await Promise.all(images.map(image => image.decode()));
				const menuBox = menu.getBoundingClientRect();
				const panelBox = panel.getBoundingClientRect();
				const rowBox = selected.getBoundingClientRect();
				const check = getComputedStyle(selected, '::after');
				values.push({
					value: select.value,
					label: selected.querySelector('.dd-option-label').textContent,
					rowFits: labelFits(selected.querySelector('.dd-option-copy')) && menu.scrollWidth === menu.clientWidth,
					triggerFits: labelFits(trigger.querySelector('.dd-value')),
					checked: check.content.includes('✓') && parseFloat(check.width) > 0,
					contained: menuBox.left >= Math.max(0, panelBox.left) - .5
						&& menuBox.right <= Math.min(innerWidth, panelBox.right) + .5
						&& menuBox.top >= Math.max(0, panelBox.top) - .5
						&& menuBox.bottom <= Math.min(innerHeight, panelBox.bottom) + .5
						&& selected.contains(document.elementFromPoint(rowBox.right - 4, rowBox.top + rowBox.height / 2)),
					geometry: { menu: menuBox.toJSON(), panel: panelBox.toJSON(), row: rowBox.toJSON(), viewport: [innerWidth, innerHeight],
						hit: document.elementFromPoint(rowBox.right - 4, rowBox.top + rowBox.height / 2)?.className },
					artwork: images.map(image => readableArtwork(image)
						&& new URL(image.currentSrc).pathname),
				});
				trigger.click();
			}
			return values;
		})()`) as Array<{ geometry: unknown }>;
		const details = result.map(({ geometry, ...state }) => ({ geometry, state }));
		expect(details.map(({ state }) => state), JSON.stringify(details.filter(({ state }) => !Object.values(state).every(Boolean)))).toEqual([
			['css', 'CSS', 'css3'],
			['scss', 'SCSS', 'sass'],
			['sass', 'Sass', 'sass'],
		].map(([value, label, icon]) => ({
			value, label, rowFits: true, triggerFits: true, checked: true, contained: true,
			artwork: [`/assets/languages/${icon}.svg`, `/assets/languages/${icon}.svg`],
		})));
	}, 30_000);
}

async function exerciseBrowserViewport(width: number, height: number, itemSize: [string, string]) {
	await navigateBrowser(width, height);
	const mediaCallback = "return { html: '<main><img src=\"' + asset('logo') + '\" style=\"width:20mm;height:20mm\"></main>', size: item.size };";
	const importedCallback = 'return { html: "<main>" + item.name + "</main>", size: item.size };';
	await browser!.evaluate(`window.__browserScenario = { state: 'running' };
	((async () => {
		const itemSize = ${JSON.stringify(itemSize)};
		const checkpoint = (name) => { window.__browserStep = name; };
		checkpoint('start');
		const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
		const diagnosticCanvasState = () => [...document.querySelectorAll('#pages canvas')].map((canvas) => {
			const sample = document.createElement('canvas');
			sample.width = 24;
			sample.height = 24;
			const sampleContext = sample.getContext('2d');
			sampleContext?.drawImage(canvas, 0, 0, sample.width, sample.height);
			const pixels = sampleContext?.getImageData(0, 0, sample.width, sample.height).data;
			let nonBlank = false;
			if (pixels) {
				for (let index = 0; index < pixels.length; index += 4) {
					if (pixels[index] < 248 || pixels[index + 1] < 248 || pixels[index + 2] < 248) {
						nonBlank = true;
						break;
					}
				}
			}
			return { width: canvas.width, height: canvas.height, nonBlank };
		});
		const scenarioDiagnostic = async (checkpointName) => {
			let session = null;
			let sessionError = null;
			try {
				const response = await fetch('/api/session', { cache: 'no-store' });
				session = await response.json();
			} catch (error) {
				sessionError = String(error?.message ?? error);
			}
			const root = document.documentElement;
			const pages = document.getElementById('pages');
			const render = document.getElementById('render');
			const rail = document.getElementById('measurementRail');
			const railRect = rail?.getBoundingClientRect();
			return {
				checkpoint: checkpointName,
				step: window.__browserStep,
				publication: {
					expectedTemplateId: root.dataset.expectedTemplateId || null,
					expectedApplicationId: root.dataset.expectedTemplateApplicationId || null,
					expectedPublicationToken: root.dataset.expectedPublicationToken || null,
					committedPublicationId: root.dataset.committedPublicationId || null,
					committedTemplateId: root.dataset.committedTemplateId || null,
					committedApplicationId: root.dataset.committedTemplateApplicationId || null,
					viewerPublicationId: pages?.dataset.pdfPublicationId || null,
					renderedPublicationId: pages?.dataset.renderedPublicationId || null,
					verification: window.__designPublicationVerification ?? null,
				},
				controls: {
					templateId: document.getElementById('examples')?.value || null,
					dataPresetOptions: [...(document.getElementById('repeatPreset')?.options ?? [])].map((option) => option.value),
				},
				measurements: {
					state: document.getElementById('measurementState')?.textContent || null,
					rows: [...document.querySelectorAll('#measures tr')].map((row) => row.textContent?.trim() ?? ''),
					final: window.__designFinalMeasurements ?? null,
					draft: window.__designDraftMeasurements ?? null,
				},
				projection: {
					runtime: document.getElementById('sdkLang')?.value || null,
					state: document.getElementById('projectionValidation')?.className || null,
					text: document.getElementById('projectionValidation')?.textContent || null,
					runHidden: document.getElementById('runProjection')?.hidden ?? null,
					runDisabled: document.getElementById('runProjection')?.disabled ?? null,
					data: document.getElementById('repeatData')?.value || null,
					template: document.getElementById('repeatTemplate')?.value || null,
				},
				render: {
					disabled: render?.disabled,
					busy: render?.classList.contains('is-busy') ?? null,
					status: document.getElementById('status')?.textContent || null,
					progressState: document.querySelector('.viewer-progress-border')?.dataset.state || null,
					draftRequest: window.__designDraftRequest ?? null,
				},
				canvases: diagnosticCanvasState(),
				session: {
					revision: session?.revision ?? null,
					generation: session?.generation ?? null,
					error: sessionError,
				},
				rail: {
					state: document.querySelector('.result-body')?.dataset.measurementRail || null,
					ariaHidden: rail?.getAttribute('aria-hidden') || null,
					ariaExpanded: document.getElementById('measurementRailToggle')?.getAttribute('aria-expanded') || null,
					rect: railRect ? { left: railRect.left, top: railRect.top, right: railRect.right, bottom: railRect.bottom, width: railRect.width, height: railRect.height } : null,
				},
			};
		};
		const waitFor = async (predicate, timeout = 15000, checkpointName = 'predicate') => {
			const started = performance.now();
			const deadline = started + timeout;
			let value = null;
			let lastError = null;
			while (performance.now() < deadline) {
				try {
					value = await predicate();
					if (value !== null && value !== false) return value;
				} catch (error) {
					lastError = String(error?.message ?? error);
				}
				await wait(25);
			}
			const elapsedMs = Math.round(performance.now() - started);
			const diagnostic = await scenarioDiagnostic(checkpointName);
			throw new Error('Page condition timed out: ' + JSON.stringify({ diagnostic, elapsedMs, timeout, lastError }, null, 2));
		};
		const byId = (id) => document.getElementById(id);
		const readMeasurementRows = () => [...byId('measures').querySelectorAll('tr')]
			.map((row) => row.textContent?.replace(/\s+/g, ' ').trim() ?? '');
		const readCommittedPublication = async (expectedTemplateId, previousPublicationId = '') => {
			const sessionResponse = await fetch('/api/session', { cache: 'no-store' });
			if (!sessionResponse.ok) {
				window.__designPublicationVerification = { failedChecks: ['session-http-' + sessionResponse.status] };
				return null;
			}
			const session = await sessionResponse.json();
			const generation = session.generation;
			const root = document.documentElement;
			const pages = byId('pages');
			const expectedApplicationId = root.dataset.expectedTemplateApplicationId || '';
			const expectedPublicationToken = root.dataset.expectedPublicationToken || '';
			const checks = {
				hasPdf: session.hasPdf === true,
				hasGeneration: Boolean(generation),
				hasPages: Boolean(pages),
				hasExpectedTemplate: Boolean(expectedTemplateId),
				hasExpectedApplication: Boolean(expectedApplicationId),
				hasExpectedToken: Boolean(expectedPublicationToken),
				publicationChanged: Boolean(generation) && generation.publicationId !== previousPublicationId,
				revision: Boolean(generation) && session.revision === generation.generationRevision,
				expectedTemplate: Boolean(generation) && generation.templateId === expectedTemplateId && root.dataset.expectedTemplateId === expectedTemplateId,
				committedTemplate: Boolean(generation) && generation.templateId === root.dataset.committedTemplateId,
				applicationIntent: Boolean(generation) && generation.applicationIntentId === expectedApplicationId
					&& generation.applicationIntentId === root.dataset.committedTemplateApplicationId,
				publicationToken: Boolean(generation) && generation.publicationIndependentToken === expectedPublicationToken
					&& generation.publicationIndependentToken === root.dataset.committedPublicationToken,
				publicationId: Boolean(generation) && generation.publicationId === root.dataset.committedPublicationId
					&& generation.publicationId === pages?.dataset.pdfPublicationId
					&& generation.publicationId === pages?.dataset.renderedPublicationId,
				byteLength: Boolean(generation) && generation.byteLength === Number(root.dataset.committedPdfByteLength),
				pageCount: Boolean(generation) && generation.finalPageCount === Number(root.dataset.committedPdfPageCount)
					&& generation.finalPageCount === session.info?.pages,
			};
			const failedChecks = Object.entries(checks).filter(([, passed]) => !passed).map(([name]) => name);
			window.__designPublicationVerification = { checks, failedChecks };
			if (failedChecks.length) return null;
			const pdfResponse = await fetch('/api/pdf', { cache: 'no-store' });
			const pdf = pdfResponse.ok ? await pdfResponse.arrayBuffer() : null;
			const pdfPublicationId = pdfResponse.headers.get('x-yampdf-publication-id');
			const pdfSha256 = pdfResponse.headers.get('x-yampdf-pdf-sha256');
			const digest = pdf ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', pdf))]
				.map((byte) => byte.toString(16).padStart(2, '0')).join('') : null;
			const pdfChecks = {
				httpOk: pdfResponse.ok,
				byteLength: pdf?.byteLength === generation.byteLength,
				publicationHeader: pdfPublicationId === generation.publicationId,
				digestHeader: pdfSha256 === generation.pdfSha256,
				digest: digest === generation.pdfSha256,
			};
			const pdfFailedChecks = Object.entries(pdfChecks).filter(([, passed]) => !passed).map(([name]) => 'pdf-' + name);
			window.__designPublicationVerification = { checks, failedChecks: pdfFailedChecks, pdfChecks, pdfPublicationId, pdfSha256, digest };
			if (pdfFailedChecks.length || !pdf) return null;
			return { session, generation, pdfBytes: pdf.byteLength };
		};
		const click = (id) => byId(id).click();
		const setValue = (id, value) => {
			const input = byId(id);
			input.value = value;
			input.dispatchEvent(new Event('input', { bubbles: true }));
			input.dispatchEvent(new Event('change', { bubbles: true }));
		};
		const setSelect = (id, value) => {
			const select = byId(id);
			select.value = value;
			select.dispatchEvent(new Event('change', { bubbles: true }));
		};
		const setChecked = (id, checked) => {
			const input = byId(id);
			input.checked = checked;
			input.dispatchEvent(new Event('change', { bubbles: true }));
		};
		const firstRows = (selector) => [...document.querySelectorAll(selector)].map((button) => button.textContent.trim());
		const dialogFits = (dialog) => {
			const rect = dialog.getBoundingClientRect();
			return rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight
				&& dialog.scrollWidth <= dialog.clientWidth + 1;
		};
		const reachable = (ids) => {
			for (const id of ids) {
				const element = byId(id);
				element.scrollIntoView({ block: 'center' });
				const rect = element.getBoundingClientRect();
				if (rect.left < 0 || rect.top < 0 || rect.right > innerWidth || rect.bottom > innerHeight) return false;
			}
			return true;
		};
		const statusStates = new Set();
		const progressStates = new Set();
		const captureStates = () => {
			const footerState = byId('footerStatus')?.dataset.state;
			const progressState = document.querySelector('.viewer-progress-border')?.dataset.state;
			if (footerState) statusStates.add(footerState);
			if (progressState) progressStates.add(progressState);
		};
		const waitForWorkbenchPanelEntrance = async () => waitFor(() => {
			const panels = [document.querySelector('.editor-panel'), document.querySelector('.result-panel')];
			if (panels.some((panel) => !panel)) throw new Error('Missing workbench panel for entrance check');
			return panels.every((panel) => {
				const riseAnimations = panel.getAnimations({ subtree: false })
					.filter((animation) => animation.animationName === 'rise');
				if (riseAnimations.length === 0) {
					const animationNames = getComputedStyle(panel).animationName.split(',').map((name) => name.trim());
					return matchMedia('(prefers-reduced-motion: reduce)').matches
						|| animationNames.every((name) => name === 'none');
				}
				return riseAnimations.every((animation) => {
					const endTime = animation.effect?.getComputedTiming().endTime;
					return Number.isFinite(endTime) && !animation.pending && animation.playState === 'finished';
				});
			});
		}, 5000, 'workbench-panel-entrance-settled');
		const stateObserver = new MutationObserver(captureStates);
		stateObserver.observe(byId('footerStatusMount'), { attributes: true, childList: true, subtree: true });
		stateObserver.observe(byId('viewerProgressMount'), { attributes: true, childList: true, subtree: true });
		captureStates();
		click('editorTabHtml');
		byId('editorTabHtml').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
		await waitForWorkbenchPanelEntrance();
		const editorTabPersists = localStorage.getItem('yampdf-editor-tab') === 'styles';
		const editorTabsKeyboard = byId('editorTabStyles').getAttribute('aria-selected') === 'true'
			&& !byId('editorStylesPanel').hidden
			&& byId('editorHtmlPanel').hidden;
		const sixTabsPresent = ['editorTabHtml', 'editorTabStyles', 'editorTabData', 'editorTabTemplates', 'editorTabOptions', 'editorTabSummary']
			.every((id) => Boolean(byId(id)));
		const removedDeliverySurfacesAbsent = !byId('editorTabExport')
			&& !byId('editorExportPanel')
			&& !byId('saveDialog')
			&& !byId('save')
			&& !document.querySelector('.sdk-example');
		const editorTabAnimation = getComputedStyle(byId('editorTabStyles'), '::after').transitionDuration;
		const editorPanelAnimation = getComputedStyle(byId('editorStylesPanel')).animationName;
		const statusInFooter = Boolean(byId('footerStatus')?.closest('.f-session-status')?.contains(byId('health')));
		const healthRect = byId('health').getBoundingClientRect();
		const footerStatusRect = byId('footerStatus').getBoundingClientRect();
		const healthCenter = healthRect.top + healthRect.height / 2;
		const footerStatusCenter = footerStatusRect.top + footerStatusRect.height / 2;
		const footerStatusBesideHealth = Math.abs(healthCenter - footerStatusCenter) <= 2
			&& footerStatusRect.left - healthRect.right >= 4
			&& footerStatusRect.left - healthRect.right <= 12;
		const footerBefore = byId('appFooter').getBoundingClientRect();
		const viewerBefore = document.querySelector('.viewer-workspace').getBoundingClientRect();
		const progressMount = document.querySelector('.viewer-progress-mount');
		const progressElement = document.querySelector('.viewer-progress-border');
		const progressStyle = getComputedStyle(progressMount);
		const progressIsOverlay = progressStyle.position === 'absolute' && progressStyle.pointerEvents === 'none';
		const editorHeader = document.querySelector('.editor-panel-head');
		const resultHeader = document.querySelector('.result-panel > .panel-head');
		const editorTitleRect = byId('editorTitle').getBoundingClientRect();
		const resultTitleRect = byId('resultTitle').getBoundingClientRect();
		const editorHeaderRect = editorHeader.getBoundingClientRect();
		const resultHeaderRect = resultHeader.getBoundingClientRect();
		const editorHeaderHeight = editorHeaderRect.height;
		const resultHeaderHeight = resultHeaderRect.height;
		const headerTitleDelta = Math.abs((editorTitleRect.top - editorHeaderRect.top) - (resultTitleRect.top - resultHeaderRect.top));
		const editorTabsRect = document.querySelector('.editor-tabs').getBoundingClientRect();
		const viewerBarRect = document.querySelector('.viewer-bar').getBoundingClientRect();
		const editorPanelRect = document.querySelector('.editor-panel').getBoundingClientRect();
		const resultPanelRect = document.querySelector('.result-panel').getBoundingClientRect();
		const workbenchIsStacked = editorPanelRect.bottom <= resultPanelRect.top + 0.5;
		const headerTitleAligned = headerTitleDelta < 1;
		const editorControlsRect = document.querySelector('.editor-header-actions').getBoundingClientRect();
		const viewerBarDelta = Math.abs(editorControlsRect.top - viewerBarRect.top);
		const alignedWorkbenchHeaders = headerTitleAligned && (workbenchIsStacked || viewerBarDelta <= 1);
		const toolbarFontGeometry = [];
		if (innerWidth > 960) {
			for (const fontStack of ['Arial, sans-serif', 'DejaVu Sans, sans-serif']) {
				const fontStyle = document.createElement('style');
				fontStyle.textContent = ':root { --font-ui: ' + fontStack + '; --font-display: ' + fontStack + '; --font-code: "DejaVu Sans Mono", monospace; }';
				document.head.append(fontStyle);
				await document.fonts.ready;
				await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
				const fallbackEditorControls = document.querySelector('.editor-header-actions').getBoundingClientRect();
				const fallbackViewerBar = document.querySelector('.viewer-bar').getBoundingClientRect();
				const fallbackTools = document.querySelector('.viewer-tools');
				const fallbackToolsRect = fallbackTools.getBoundingClientRect();
				const toolbarItems = [...fallbackTools.children]
					.filter((item) => getComputedStyle(item).display !== 'none');
				const itemCenters = toolbarItems.map((item) => {
					const rect = item.getBoundingClientRect();
					return rect.top + rect.height / 2;
				});
				const previousScrollLeft = fallbackTools.scrollLeft;
				fallbackTools.scrollLeft = fallbackTools.scrollWidth;
				const lastToolbarItem = toolbarItems.at(-1)?.getBoundingClientRect();
				const scrolledToolsRect = fallbackTools.getBoundingClientRect();
				const allControlsReachable = Boolean(lastToolbarItem)
					&& lastToolbarItem.left >= scrolledToolsRect.left - 1
					&& lastToolbarItem.right <= scrolledToolsRect.right + 1;
				fallbackTools.scrollLeft = previousScrollLeft;
				toolbarFontGeometry.push({
					fontStack,
					alignmentDelta: Math.abs(fallbackEditorControls.top - fallbackViewerBar.top),
					viewerBarHeight: fallbackViewerBar.height,
					toolsHeight: fallbackToolsRect.height,
					toolsOverflowMode: getComputedStyle(fallbackTools).overflowX,
					controlsShareOneRow: itemCenters.length > 0 && Math.max(...itemCenters) - Math.min(...itemCenters) <= 1,
					allControlsReachable,
				});
				fontStyle.remove();
				await new Promise((resolve) => requestAnimationFrame(resolve));
			}
		}
		const viewerToolbarStable = workbenchIsStacked || innerWidth <= 960 || (viewerBarRect.height <= 50.5
			&& toolbarFontGeometry.length === 2
			&& toolbarFontGeometry.every((geometry) => geometry.alignmentDelta <= 1
				&& geometry.viewerBarHeight <= 50.5
				&& geometry.toolsHeight <= 32.5
				&& geometry.toolsOverflowMode === 'auto'
				&& geometry.controlsShareOneRow
				&& geometry.allControlsReachable));
		const workbenchHeaderGeometry = {
			headerTitleDelta,
			viewerBarDelta,
			editorControlsTop: editorControlsRect.top,
			viewerBarTop: viewerBarRect.top,
			editorHeaderHeight,
			resultHeaderHeight,
			viewerBarHeight: viewerBarRect.height,
		};
		const measurementResultBody = document.querySelector('.result-body');
		const measurementRail = byId('measurementRail');
		const measurementRailToggle = byId('measurementRailToggle');
		const initialMeasurementRailRect = measurementRail.getBoundingClientRect();
		const measurementRailCollapsed = measurementResultBody.dataset.measurementRail === 'collapsed'
			&& measurementRailToggle.getAttribute('aria-expanded') === 'false'
			&& measurementRail.getAttribute('aria-hidden') === 'true'
			&& measurementRail.tabIndex === -1
			&& getComputedStyle(measurementRail).visibility === 'hidden'
			&& (innerWidth > 640 ? initialMeasurementRailRect.width <= 0.5 : initialMeasurementRailRect.height <= 0.5);
		const measurementControlAccessible = Boolean(measurementRailToggle.title)
			&& measurementRailToggle.getAttribute('aria-label') === measurementRailToggle.title
			&& measurementRailToggle.getAttribute('aria-controls') === measurementRail.id;
		const statusRow = document.querySelector('.status-row');
		const generationState = byId('status');
		const formatState = byId('formatState');
		const rowHeightBefore = statusRow.getBoundingClientRect().height;
		formatState.hidden = false;
		formatState.className = 'format-state ok';
		formatState.textContent = 'Formatted';
		const statusRowRect = statusRow.getBoundingClientRect();
		const generationStateRect = generationState.getBoundingClientRect();
		const formatStateRect = formatState.getBoundingClientRect();
		const formatStatusSeparated = generationStateRect.left >= statusRowRect.left - 0.5
			&& formatStateRect.right <= statusRowRect.right + 0.5
			&& formatStateRect.left > generationStateRect.left
			&& Math.abs(statusRow.getBoundingClientRect().height - rowHeightBefore) < 1;
		formatState.hidden = true;
		const viewerFrameBefore = document.querySelector('.viewer-workspace').getBoundingClientRect();
		const initialProgressState = progressElement.dataset.state;
		progressElement.dataset.state = 'busy';
		const busyProgressStyle = getComputedStyle(progressElement);
		const thickLoadingPerimeter = busyProgressStyle.position === 'absolute' && Number.parseFloat(busyProgressStyle.paddingTop) >= 5
			&& busyProgressStyle.animationName.includes('viewer-border-progress');
		const loadingPerimeterStable = Math.abs(document.querySelector('.viewer-workspace').getBoundingClientRect().height - viewerFrameBefore.height) < 0.5
			&& Math.abs(document.querySelector('.viewer-workspace').getBoundingClientRect().width - viewerFrameBefore.width) < 0.5;
		progressElement.dataset.state = initialProgressState;
		const viewerGuideLinesRemoved = getComputedStyle(byId('viewer')).backgroundImage === 'none';
		const headerDropdowns = [...document.querySelectorAll('.global-controls .dd')].map((dropdown) => dropdown.getBoundingClientRect());
		const headerControlGap = headerDropdowns.length === 2 ? headerDropdowns[1].left - headerDropdowns[0].right : 999;
		const headerControlsUnified = headerControlGap >= 3.5 && headerControlGap <= 8.5;
		const isTransparent = (color) => color === 'transparent' || color === 'rgba(0, 0, 0, 0)';
		const isBorderless = (style) => ['borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth']
			.every((side) => style[side] === '0px');
		const appBar = document.querySelector('.app-bar');
		const globalControls = document.querySelector('.global-controls');
		const workspace = document.querySelector('.workspace');
		const editorPanel = document.querySelector('.editor-panel');
		const resultPanel = document.querySelector('.result-panel');
		const panelsUnframed = [globalControls, workspace, editorPanel, resultPanel].every((element) => {
			const style = getComputedStyle(element);
			return isTransparent(style.backgroundColor)
				&& isBorderless(style)
				&& style.boxShadow === 'none'
				&& style.backdropFilter === 'none';
		});
		const appBarStyle = getComputedStyle(appBar);
		const scrimSample = document.createElement('canvas').getContext('2d');
		scrimSample.fillStyle = appBarStyle.backgroundColor;
		scrimSample.fillRect(0, 0, 1, 1);
		const scrimOpacity = scrimSample.getImageData(0, 0, 1, 1).data[3] / 255;
		const canBlurBackdrop = CSS.supports('backdrop-filter: blur(1px)') || CSS.supports('-webkit-backdrop-filter: blur(1px)');
		const headerScrimLegible = isBorderless(appBarStyle) && appBarStyle.boxShadow === 'none'
			&& (canBlurBackdrop ? scrimOpacity >= 0.85 && appBarStyle.backdropFilter.includes('blur(') : scrimOpacity === 1);
		const preferenceButtons = [...globalControls.querySelectorAll('.dd-btn')];
		const nativePreferenceStyle = getComputedStyle(byId('theme'));
		const preferenceControlsUseSharedSurface = preferenceButtons.length === 2 && preferenceButtons.every((button) => {
			const style = getComputedStyle(button);
			return !isTransparent(style.backgroundColor) && !isBorderless(style)
				&& style.backgroundColor === nativePreferenceStyle.backgroundColor
				&& style.color === nativePreferenceStyle.color
				&& style.borderTopWidth === nativePreferenceStyle.borderTopWidth;
		});
		const editorRect = editorPanel.getBoundingClientRect();
		const resultRect = resultPanel.getBoundingClientRect();
		const panelsDoNotOverlap = editorRect.right <= resultRect.left + .5
			|| editorRect.bottom <= resultRect.top + .5
			|| resultRect.right <= editorRect.left + .5
			|| resultRect.bottom <= editorRect.top + .5;
		const viewerWorkspaceStyle = getComputedStyle(document.querySelector('.viewer-workspace'));
		const viewerBackground = getComputedStyle(byId('viewer')).backgroundColor;
		const proofingSurfaceDistinct = viewerBackground !== getComputedStyle(editorPanel).backgroundColor
			&& (!isTransparent(viewerBackground) || !isTransparent(viewerWorkspaceStyle.backgroundColor) || !isBorderless(viewerWorkspaceStyle));
		click('editorTabData');
		await wait(40);
		const runtimeRect = byId('sdkLang').closest('.dd').getBoundingClientRect();
		const projectionEditorsRect = document.querySelector('.projection-editors').getBoundingClientRect();
		const runtimeControlVisible = runtimeRect.width > 0
			&& runtimeRect.height >= 28
			&& runtimeRect.bottom <= projectionEditorsRect.top + 0.5;
		const originalFetch = window.fetch.bind(window);
		let draftProjectionCalls = 0;
		let serverProjectionCalls = 0;
		let finalRenderCalls = 0;
		window.fetch = async (input, init) => {
			const target = typeof input === 'string' ? input : input.url;
			const path = new URL(String(target), location.href).pathname;
			if (path === '/api/projection') serverProjectionCalls++;
			if (path === '/api/render' || path === '/api/projection') finalRenderCalls++;
			if (path !== '/api/preview') return originalFetch(input, init);
			const draftRequest = { sequence: ++draftProjectionCalls, started: performance.now(), outcome: 'pending' };
			window.__designDraftRequest = draftRequest;
			try {
				const response = await originalFetch(input, init);
				draftRequest.outcome = String(response.status);
				return response;
			} catch (error) {
				draftRequest.outcome = error?.name ?? 'Error';
				throw error;
			} finally {
				draftRequest.durationMs = Math.round(performance.now() - draftRequest.started);
			}
		};
		const inspectLanguageMenu = async (id) => {
			const select = byId(id);
			const dropdown = select.closest('.dd');
			const trigger = dropdown.querySelector('.dd-btn');
			trigger.click();
			const icons = [...dropdown.querySelectorAll('.dd-option img[data-icon-kind="language"]')];
			const selected = trigger.querySelector('img[data-icon-kind="language"]');
			const expected = [...select.options].filter((option) => option.value);
			await Promise.all([...icons, ...(selected ? [selected] : [])].map((icon) => icon.decode()));
			const isOriginalImage = (icon) => {
				if (!icon?.isConnected || icon.naturalWidth === 0 || icon.alt !== '') return false;
				const style = getComputedStyle(icon);
				return style.filter === 'none' && style.maskImage === 'none' && style.opacity === '1'
					&& style.backgroundColor === 'rgb(248, 250, 252)'
					&& parseFloat(style.height) - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) >= 24
					&& parseFloat(style.width) - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) >= 24;
			};
			const ready = icons.length === expected.length && icons.length > 0
				&& (select.value ? isOriginalImage(selected) && selected.getAttribute('src') === select.selectedOptions[0].dataset.iconSrc : !selected)
				&& icons.every((icon, index) => isOriginalImage(icon)
					&& icon.getAttribute('src').startsWith('/assets/languages/')
					&& icon.getAttribute('src') === expected[index].dataset.iconSrc);
			trigger.click();
			return ready;
		};
		const sdkLanguageMenusReady = await inspectLanguageMenu('sdkLang')
			&& await inspectLanguageMenu('summaryLanguage') && await inspectLanguageMenu('sdkExecution');
		const languageDropdown = byId('lang').closest('.dd');
		languageDropdown.querySelector('.dd-btn').click();
		const nativeFlags = [...languageDropdown.querySelectorAll('.dd-option img')];
		const flagIconsNative = nativeFlags.length >= 2 && nativeFlags.every((image) => image.tagName === 'IMG'
			&& image.getAttribute('src').includes('/assets/preview/flags/')
			&& getComputedStyle(image).filter === 'none');
		languageDropdown.querySelector('.dd-btn').click();
		click('editorTabStyles');
		await wait(30);
		const styleLanguageMenuReady = await inspectLanguageMenu('styleType');
		const styleDropdown = byId('styleType').closest('.dd');
		const editorLanguageIcons = [
			document.querySelector('img.tech-logo'),
			styleDropdown.querySelector('.dd-btn img[data-icon-kind="language"]'),
			...styleDropdown.querySelectorAll('.dd-option img[data-icon-kind="language"]'),
		];
		await Promise.all(editorLanguageIcons.map((icon) => icon.decode()));
		const editorLanguagePaths = editorLanguageIcons.map((icon) => new URL(icon.currentSrc).pathname);
		const originalIconTheme = document.documentElement.dataset.theme;
		const editorLanguageImagesUnfiltered = ['brand', 'light', 'dark'].every((theme) => {
			document.documentElement.dataset.theme = theme;
			return editorLanguageIcons.every((icon) => {
				const style = getComputedStyle(icon);
				return icon.isConnected && icon.alt === '' && icon.naturalWidth > 0 && style.maskImage === 'none'
					&& style.filter === 'none' && style.opacity === '1';
			});
		});
		document.documentElement.dataset.theme = originalIconTheme;
		click('editorTabData');
		await wait(30);
		const dataEditorRect = byId('repeatData').getBoundingClientRect();
		const projectionEditorRect = byId('repeatTemplate').getBoundingClientRect();
		const projectionEditorsVisible = dataEditorRect.width > 0 && dataEditorRect.height >= 150
			&& projectionEditorRect.width > 0 && projectionEditorRect.height >= 150
			&& projectionEditorRect.top >= dataEditorRect.bottom - 1;
		const validDataJson = '[{"name":"Viewport"}]';
		const validProjectionSource = "return { html: '<main>Viewport projected</main>' };";
		const draftCallsBeforeInvalidProjection = draftProjectionCalls;
		setValue('repeatData', '{');
		setValue('repeatTemplate', validProjectionSource);
		setSelect('sdkLang', 'web-ts');
		setChecked('repeatEnabled', true);
		await waitFor(() => byId('projectionValidation').classList.contains('error'), 5000, 'invalid-projection-blocked');
		const invalidProjectionBlocksDraft = draftProjectionCalls === draftCallsBeforeInvalidProjection
			&& byId('projectionValidation').classList.contains('error');
		const browserDraftBefore = byId('pages').dataset.pdfPublicationId || '';
		const draftCallsBeforeValidProjection = draftProjectionCalls;
		setValue('repeatData', validDataJson);
		await waitFor(() => byId('projectionValidation').classList.contains('valid')
			&& !byId('projectionConsentControl').hidden, 15000, 'custom-browser-projection-validation');
		const customBrowserDraftBlocked = !byId('projectionConsent').checked
			&& draftProjectionCalls === draftCallsBeforeValidProjection
			&& (byId('pages').dataset.pdfPublicationId || '') === browserDraftBefore;
		setSelect('repeatPreset', 'product-label');
		await waitFor(() => {
			const pages = byId('pages');
			const publicationId = pages.dataset.pdfPublicationId || '';
			return draftProjectionCalls > draftCallsBeforeValidProjection
				&& byId('projectionConsentControl').hidden
				&& byId('projectionValidation').classList.contains('valid')
				&& publicationId.startsWith('draft:')
				&& publicationId !== browserDraftBefore
				&& pages.dataset.renderedPublicationId === publicationId
				&& Boolean(pages.querySelector('canvas'));
		}, 15000, 'browser-draft-publication');
		const bundledBrowserProjectionAutoRuns = draftProjectionCalls > draftCallsBeforeValidProjection;
		setSelect('sdkLang', 'ts');
		setValue('repeatData', validDataJson);
		setValue('repeatTemplate', validProjectionSource);
		click('projectionConsent');
		await waitFor(() => !byId('runProjection').hidden && byId('projectionValidation').classList.contains('valid'), 15000, 'server-projection-validation');
		const serverCallsBefore = serverProjectionCalls;
		const serverDraftBefore = byId('pages').dataset.pdfPublicationId || '';
		click('runProjection');
		await waitFor(() => {
			const pages = byId('pages');
			const publicationId = pages.dataset.pdfPublicationId || '';
			return serverProjectionCalls > serverCallsBefore
				&& !byId('runProjection').disabled
				&& publicationId.startsWith('draft:')
				&& publicationId !== serverDraftBefore
				&& pages.dataset.renderedPublicationId === publicationId
				&& Boolean(pages.querySelector('canvas'));
		}, 15000, 'server-draft-publication');
		const serverProjectionExplicit = serverProjectionCalls > serverCallsBefore;

		const approveServerProjection = async (label) => {
			const consent = byId('projectionConsent');
			if (byId('projectionConsentControl').hidden || consent.checked) {
				throw new Error('Expected fresh server projection consent for ' + label);
			}
			click('projectionConsent');
			await waitFor(() => byId('projectionValidation').classList.contains('valid'), 15000, label + '-validation');
		};
		const approveLoadedTemplateRender = async (previousToken, previousCalls, label) => {
			await waitFor(() => {
				const token = document.documentElement.dataset.expectedPublicationToken;
				return token && token !== previousToken && !byId('render').disabled
					&& /select one-run consent|activa el consentimiento/i.test(byId('status').textContent);
			}, 15000, label + '-awaiting-consent');
			if (serverProjectionCalls !== previousCalls) throw new Error('Template load executed without fresh consent');
			await approveServerProjection(label);
			click('render');
		};

		checkpoint('template');
		click('editorTabTemplates');
		const templateControl = byId('examples');
		const templateToolbar = templateControl.closest('.editor-header-actions');
		const templateGallery = byId('templateQuickList');
		const readTemplateGallery = () => ({
			items: [...templateGallery.querySelectorAll('button')],
			images: [...templateGallery.querySelectorAll('img')],
		});
		const illustratedIds = new Set(${JSON.stringify(BUILTIN_TEMPLATE_IDS.filter((id) =>
			BUILTIN_TEMPLATE_REGISTRY.get(id)!.record.html.includes('<img')))});
		await waitFor(() => readTemplateGallery().items.length === ${BUILTIN_TEMPLATE_IDS.length}, 5000, 'template-gallery-ready');
		// Exercise the real intersection observer instead of expecting hidden rows to fetch photos.
		const galleryPanel = byId('editorTemplatesPanel');
		const initialScroll = galleryPanel.scrollTop;
		for (const item of readTemplateGallery().items) {
			if (!illustratedIds.has(item.dataset.exampleId)) continue;
			item.focus({ preventScroll: true });
			item.scrollIntoView({ block: 'nearest', behavior: 'instant' });
			const rowHeight = item.offsetHeight;
			await waitFor(() => {
				const image = item.querySelector('img');
				return !!image?.complete && image.naturalWidth > 0;
			}, 5000, 'template-thumbnail-' + item.dataset.exampleId);
			if (document.activeElement !== item || item.offsetHeight !== rowHeight) {
				throw Error('Thumbnail changed the focused row: ' + item.dataset.exampleId);
			}
		}
		galleryPanel.scrollTop = initialScroll;
		await waitFor(() => !templateControl.hidden && templateToolbar && document.fonts.status === 'loaded'
			&& templateToolbar.getAnimations({ subtree: true }).every((animation) =>
				animation.effect?.getTiming().iterations === Infinity || (!animation.pending && animation.playState !== 'running')),
		5000, 'template-toolbar-settled');
		const { items: templateGalleryItems, images: templateGalleryImages } = readTemplateGallery();
		const templateControlRect = templateControl.closest('.dd').getBoundingClientRect();
		const renderRect = byId('render').getBoundingClientRect();
		const templateGalleryImageFloor = templateGalleryImages.length >= 12;
		const templateGalleryUniqueVisuals = templateGalleryItems.every((button) => {
			const imageCount = button.querySelectorAll('img').length;
			return imageCount === (illustratedIds.has(button.dataset.exampleId) ? 1 : 0);
		}) && new Set(templateGalleryImages.map((image) => image.src)).size === templateGalleryImages.length;
		const templateGalleryPreservesAspectRatio = templateGalleryImages.every((image) => {
			const { width, height } = image.getBoundingClientRect();
			const { objectFit } = getComputedStyle(image);
			return image.naturalWidth > 0 && image.naturalHeight > 0 && width > 0 && height > 0
				&& (objectFit === 'cover' || objectFit === 'contain');
		});
		const templateGalleryRenderable = templateGalleryItems.every((button) => {
			const rect = button.getBoundingClientRect();
			const preview = button.querySelector('.template-quick-preview').getBoundingClientRect();
			const copy = button.querySelector('.template-quick-copy').getBoundingClientRect();
			return rect.width > 0 && rect.height >= 76 && preview.width >= 88 && copy.right <= rect.right + 0.5;
		});
		const templateLibraryVisible = !templateControl.hidden && Boolean(templateToolbar)
			&& templateGalleryRenderable && templateControlRect.right <= renderRect.left + 0.5;
		const templateLibraryGeometry = {
			controlRight: templateControlRect.right,
			renderLeft: renderRect.left,
			controlHidden: templateControl.hidden,
			toolbarOwnsControl: Boolean(templateToolbar),
		};
		const templatePressureGeometry = (() => {
			const field = templateControl.closest('.template-selector-field');
			const originalStyle = field.getAttribute('style');
			// Use a compact field track regardless of the host font metrics.
			field.style.inlineSize = '160px';
			field.style.maxInlineSize = '160px';
			field.style.flex = '0 0 160px';
			try {
				const select = templateControl.closest('.dd').getBoundingClientRect();
				const render = byId('render').getBoundingClientRect();
				return { selectWidth: select.width, selectRight: select.right, renderLeft: render.left };
			} finally {
				if (originalStyle === null) field.removeAttribute('style');
				else field.setAttribute('style', originalStyle);
			}
		})();
		const templateToolbarUnderPressure = templatePressureGeometry.selectWidth > 0
			&& templatePressureGeometry.selectRight <= templatePressureGeometry.renderLeft + 0.5;
		const templateFrameBefore = byId('render').getBoundingClientRect();
		const templateSnapshot = {
			data: byId('repeatData').value,
			projection: byId('repeatTemplate').value,
			runtime: byId('sdkLang').value,
			repeatEnabled: byId('repeatEnabled').checked,
			repeatOrder: byId('repeatOrderInterleaved').checked ? 'interleaved' : 'sequential',
			count: byId('repeatCount').value,
		};
		setValue('html', '<main>Viewport actual</main>');
		setValue('css', '@page{size:A5;margin:5mm}main{color:#0A1E5E}');
		const templateDirtyVisible = !byId('templateDirtyBadge').hidden
			&& /modified|modific/i.test(byId('templateDirtyBadge').title);
		const templateFrameAfterDirty = byId('render').getBoundingClientRect();
		const templateDirtyNoShift = Math.abs(templateFrameAfterDirty.left - templateFrameBefore.left) < 0.5
			&& Math.abs(templateFrameAfterDirty.top - templateFrameBefore.top) < 0.5
			&& Math.abs(templateFrameAfterDirty.width - templateFrameBefore.width) < 0.5;
		click('saveExample');
		await wait(30);
		const templateActualFirst = byId('templateList').firstElementChild.textContent.trim();
		const templateFits = dialogFits(byId('exampleDialog'));
		setValue('exampleName', 'Viewport template');
		click('exampleConfirm');
		click('saveExample');
		await wait(20);
		const templateSavedRow = [...byId('templateList').querySelectorAll('button')].find((button) => button.textContent.includes('Viewport template'));
		templateSavedRow.click();
		const templateModalSnapshot = {
			data: byId('templateDataPreview').textContent,
			projection: byId('templateProjectionPreview').textContent,
			count: byId('templateDataCount').textContent,
			runtime: byId('templateRuntimeLabel').textContent,
		};
		const templateModalComplete = templateModalSnapshot.data.trim().length > 0
			&& templateModalSnapshot.projection.trim().length > 0
			&& Number(templateModalSnapshot.count) > 0
			&& templateModalSnapshot.runtime.includes(templateSnapshot.runtime);
		const templateActionsReachable = reachable(['exampleConfirm', 'templateLoad', 'templateDelete', 'exportTemplates', 'importTemplates']);
		const publicationBeforeTemplateLoad = document.documentElement.dataset.committedPublicationId || '';
		const tokenBeforeTemplateLoad = document.documentElement.dataset.expectedPublicationToken || '';
		const callsBeforeTemplateLoad = serverProjectionCalls;
		click('templateLoad');
		await approveLoadedTemplateRender(tokenBeforeTemplateLoad, callsBeforeTemplateLoad, 'template-load');
		await waitFor(async () => {
			const root = document.documentElement;
			const expectedTemplateId = root.dataset.expectedTemplateId || '';
			const expectedApplicationId = root.dataset.expectedTemplateApplicationId || '';
			const expectedToken = root.dataset.expectedPublicationToken || '';
			if (!expectedTemplateId || !expectedApplicationId || expectedToken === tokenBeforeTemplateLoad) return null;
			return readCommittedPublication(expectedTemplateId, publicationBeforeTemplateLoad);
		}, 60000, 'template-load-publication');
		const templateRestoredSnapshot = {
			data: byId('repeatData').value,
			projection: byId('repeatTemplate').value,
			runtime: byId('sdkLang').value,
			repeatEnabled: byId('repeatEnabled').checked,
			repeatOrder: byId('repeatOrderInterleaved').checked ? 'interleaved' : 'sequential',
			count: byId('repeatCount').value,
		};
		const templateSnapshotRestored = templateRestoredSnapshot.data === templateSnapshot.data
			&& templateRestoredSnapshot.projection === templateSnapshot.projection
			&& templateRestoredSnapshot.runtime === templateSnapshot.runtime
			&& templateRestoredSnapshot.repeatEnabled === templateSnapshot.repeatEnabled
			&& templateRestoredSnapshot.repeatOrder === templateSnapshot.repeatOrder
			&& templateRestoredSnapshot.count === templateSnapshot.count;
		click('saveExample');
		await wait(20);
		byId('templateList').firstElementChild.click();
		setValue('exampleName', 'viewport template');
		click('exampleConfirm');
		const templateCollision = byId('exampleDialog').open && /already exists|ya existe/i.test(byId('templateTransferStatus').textContent);
		byId('templateOverwrite').checked = true;
		click('exampleConfirm');
		await wait(30);
		click('saveExample');
		const templateArchive = {
			format: 'yampdf-templates',
			version: 1,
			templates: [{ name: { en: 'Imported viewport', es: 'Importada viewport' }, html: '<main>Imported viewport</main>', css: 'main{color:#E63946}', styleType: 'css', size: 'A5' }],
		};
		const templateTransfer = new DataTransfer();
		templateTransfer.items.add(new File([JSON.stringify(templateArchive)], 'template.json', { type: 'application/json' }));
		Object.defineProperty(byId('importTemplatesFile'), 'files', { value: templateTransfer.files, configurable: true });
		byId('importTemplatesFile').dispatchEvent(new Event('change', { bubbles: true }));
		const templateImportApplied = await waitFor(
			() => !byId('exampleDialog').open && byId('html').value.includes('Imported viewport'),
			10000, 'legacy-v1-template-import',
		);
		click('saveExample');
		const importedTemplate = [...byId('templateList').querySelectorAll('button')].find((button) => button.textContent.includes('Imported viewport'));
		importedTemplate.click();
		click('templateDelete');
		const templateDeleteWorked = ![...byId('templateList').querySelectorAll('button')].some((button) => button.textContent.includes('Imported viewport'));
		click('exampleCancel');
		checkpoint('data');
		click('editorTabData');
		await wait(30);
		const activeTemplateId = byId('examples').value;
		const publicationTokenBeforeNeutralTemplate = document.documentElement.dataset.expectedPublicationToken || '';
		setSelect('examples', '');
		await waitFor(() => {
			const root = document.documentElement;
			return byId('examples').value === ''
				&& byId('repeatPreset').options.length >= 6
				&& root.dataset.expectedTemplateId === ''
				&& root.dataset.expectedTemplateApplicationId === ''
				&& Boolean(root.dataset.expectedPublicationToken)
				&& root.dataset.expectedPublicationToken !== publicationTokenBeforeNeutralTemplate;
		}, 15000, 'neutral-template-application');
		const dataAllForUndefined = byId('repeatPreset').options.length >= 6;
		const templatePublicationBefore = document.documentElement.dataset.committedPublicationId || '';
		const templateApplicationTokenBefore = document.documentElement.dataset.expectedPublicationToken || '';
		const callsBeforeTemplateRestore = serverProjectionCalls;
		setSelect('examples', activeTemplateId);
		await approveLoadedTemplateRender(templateApplicationTokenBefore, callsBeforeTemplateRestore, 'template-restore');
		const appliedTemplatePublication = await waitFor(async () => {
			const root = document.documentElement;
			const expectedTemplateId = root.dataset.expectedTemplateId || '';
			const expectedApplicationId = root.dataset.expectedTemplateApplicationId || '';
			const expectedToken = root.dataset.expectedPublicationToken || '';
			if (!expectedTemplateId || !expectedApplicationId || expectedToken === templateApplicationTokenBefore) return null;
			const publication = await readCommittedPublication(expectedTemplateId, templatePublicationBefore);
			return publication && byId('repeatPreset').options.length === 1
				&& !byId('render').classList.contains('is-busy')
				&& !byId('openPdf').classList.contains('disabled')
				&& !byId('downloadPdf').classList.contains('disabled')
				? publication
				: null;
		}, 60000, 'template-application-publication');

		setChecked('repeatEnabled', true);
		const dataSelectorRect = byId('repeatPreset').closest('.dd').getBoundingClientRect();
		const dataManagerRect = byId('manageData').getBoundingClientRect();
		const dataManagerAdjacent = dataManagerRect.left >= dataSelectorRect.right
			&& dataManagerRect.left - dataSelectorRect.right <= 10;
		const dataOptionIds = [...byId('repeatPreset').options].map((option) => option.value);
		const dataFilteredToTemplate = dataOptionIds.length === 1 && dataOptionIds[0] === 'custom';
		const dataPreviewReadable = byId('dataPresetPreview').textContent.trim().length > 20;
		const dataPreviewHasSyntax = Boolean(byId('dataPresetPreview').querySelector('.tk-st, .tk-kw, .tk-pr'));
		click('manageData');
		await wait(30);
		const dataActualFirst = byId('dataPresetList').firstElementChild.textContent.trim();
		const dataUndefinedName = byId('dataPresetName').value === ''
			&& /undefined|sin definir/i.test(byId('dataPresetName').placeholder);
		const dataFits = dialogFits(byId('dataDialog'));
		const dataPresetRows = [...byId('dataPresetList').querySelectorAll('button')];
		const dataLibraryComplete = dataPresetRows.length >= 1
			&& /undefined|sin definir/i.test(dataPresetRows[0].textContent.trim());
		const modalDataRect = byId('dataEditorJson').getBoundingClientRect();
		const modalProjectionRect = byId('dataEditorCallback').getBoundingClientRect();
		const modalSyntaxOverlays = ['dataEditorJsonHl', 'dataEditorCallbackHl'].every((id) => {
			const overlay = byId(id);
			return overlay?.tagName === 'PRE' && overlay.getAttribute('aria-hidden') === 'true';
		});
		const jsonEditor = byId('dataEditorJson');
		const originalJson = jsonEditor.value;
		setValue('dataEditorJson', JSON.stringify([{ name: 'Overlay example', count: 17 }], null, 2));
		const jsonOverlay = byId('dataEditorJsonHl');
		const modalJsonHasSyntax = Boolean([...jsonOverlay.querySelectorAll('.tk-st')]
			.some((token) => token.textContent === '"Overlay example"')
			&& jsonOverlay.querySelector('.tk-nm')?.textContent === '17'
			&& jsonOverlay.textContent === jsonEditor.value + '\\n');
		setValue('dataEditorJson', originalJson);
		const modalProjectionEditorsStacked = modalDataRect.height >= 150
			&& modalProjectionRect.height >= 150
			&& modalProjectionRect.top >= modalDataRect.bottom - 1;
		const checkManagedEditorExpansion = async (editorId, buttonId) => {
			const editor = byId(editorId);
			const button = byId(buttonId);
			const block = editor.closest('.editor-block');
			const initialHeight = editor.getBoundingClientRect().height;
			button.click();
			await waitFor(() => editor.getBoundingClientRect().height > initialHeight * 1.5
				&& document.activeElement === editor, 2000).catch(() => undefined);
			const expanded = button.getAttribute('aria-expanded') === 'true'
				&& editor.getBoundingClientRect().height > initialHeight * 1.5
				&& document.activeElement === editor
				&& block.classList.contains('editor-block--expanded');
			editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
			const restored = byId('dataDialog').open
				&& button.getAttribute('aria-expanded') === 'false'
				&& !block.classList.contains('editor-block--expanded')
				&& document.activeElement === button;
			return { expanded, restored };
		};
		const dataExpansion = await checkManagedEditorExpansion('dataEditorJson', 'expandManagedData');
		const modalRows = [
			{ dialog: 'exampleDialog', cancel: 'exampleCancel', confirm: 'exampleConfirm', transfers: ['exportTemplates', 'importTemplates'] },
			{ dialog: 'dataDialog', cancel: 'dataCancel', confirm: 'dataConfirm', transfers: ['exportDataPresets', 'importDataPresets'] },
		];
		const modalActionsConsistent = modalRows.every(({ dialog, cancel, confirm, transfers }) => {
			const actions = byId(dialog).querySelector('.modal-actions');
			const start = actions?.querySelector('.modal-actions-start');
			const end = actions?.querySelector('.modal-actions-end');
			return Boolean(actions && start && end
				&& byId(cancel).closest('.modal-actions-end')
				&& byId(cancel).classList.contains('modal-action-cancel')
				&& byId(confirm).closest('.modal-actions-end')
				&& byId(confirm).classList.contains('modal-action-confirm')
				&& transfers.every((id) => byId(id).closest('.modal-actions-start')));
		});
		const modalScrollsIsolated = ['exampleDialog', 'dataDialog'].every((id) => {
			const layout = byId(id).querySelector('.record-manager-layout');
			const list = byId(id).querySelector('.record-list');
			const itemControls = byId(id).querySelector('.data-item-controls');
			return getComputedStyle(layout).overflowY === 'auto'
				&& !['auto', 'scroll'].includes(getComputedStyle(list).overflowY)
				&& (!itemControls || !['auto', 'scroll'].includes(getComputedStyle(itemControls).overflowY));
		});
		setValue('dataEditorCallback', ${JSON.stringify(importedCallback)});
		const projectionOverlay = byId('dataEditorCallbackHl');
		const modalProjectionHasSyntax = Boolean(projectionOverlay.querySelector('.tk-kw')
			&& projectionOverlay.querySelector('.tk-st')
			&& projectionOverlay.textContent.trim() === byId('dataEditorCallback').value.trim());
		const projectionExpansion = await checkManagedEditorExpansion('dataEditorCallback', 'expandManagedProjection');
		click('dataCancel');
		click('editorTabData');
		setValue('repeatData', JSON.stringify([{ name: 'Viewport row' }], null, 2));
		await waitFor(() => byId('dataItemControls').querySelector('.data-item-row'), 5000);
		const row = byId('dataItemControls').querySelector('.data-item-row');
		const numbers = row.querySelectorAll('input[type="number"]');
		numbers[0].value = itemSize[0].replace(/[^0-9.]/g, '');
		numbers[0].dispatchEvent(new Event('change', { bubbles: true }));
		numbers[1].value = itemSize[1].replace(/[^0-9.]/g, '');
		numbers[1].dispatchEvent(new Event('change', { bubbles: true }));
		const unit = row.querySelectorAll('select')[1];
		unit.value = itemSize[0].replace(/[0-9.]/g, '');
		unit.dispatchEvent(new Event('change', { bubbles: true }));
		const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M8AAAQBAgDg4uQ0AAAAAElFTkSuQmCC'), (character) => character.charCodeAt(0));
		const mediaTransfer = new DataTransfer();
		mediaTransfer.items.add(new File([png], 'logo.png', { type: 'image/png' }));
		Object.defineProperty(byId('mediaFile'), 'files', { value: mediaTransfer.files, configurable: true });
		byId('mediaFile').dispatchEvent(new Event('change', { bubbles: true }));
		checkpoint('media');
		await waitFor(() => byId('mediaAssets').querySelector('.media-asset'));
		const imageSelect = byId('dataItemControls').querySelector('select');
		imageSelect.value = imageSelect.options[1].value;
		imageSelect.dispatchEvent(new Event('change', { bubbles: true }));
		const mediaAssigned = JSON.parse(byId('repeatData').value)[0].image?.startsWith('media-') || false;
		setValue('repeatTemplate', ${JSON.stringify(mediaCallback)});
		click('manageData');
		await wait(30);
		setValue('dataPresetName', 'Viewport data');
		click('dataConfirm');
		await wait(30);
		click('manageData');
		await wait(20);
		const dataSavedRow = [...byId('dataPresetList').querySelectorAll('button')].find((button) => button.textContent.includes('Viewport data'));
		dataSavedRow.click();
		const dataSavedSelection = byId('dataPresetName').value.includes('Viewport data')
			&& byId('dataEditorJson').value.includes('Viewport row');
		const dataActionsReachable = reachable(['dataConfirm', 'dataLoad', 'dataDelete', 'exportDataPresets', 'importDataPresets']);
		byId('dataPresetList').firstElementChild.click();
		setValue('dataPresetName', 'viewport data');
		click('dataConfirm');
		const dataCollision = byId('dataDialog').open && /already exists|ya existe/i.test(byId('dataTransferStatus').textContent);
		byId('dataOverwrite').checked = true;
		click('dataConfirm');
		await wait(30);
		click('manageData');
		const dataArchive = {
			format: 'yampdf-data-presets',
			version: 1,
			presets: [{ name: { en: 'Imported data', es: 'Datos importados' }, data: [{ name: 'Imported item', size: itemSize }], callback: ${JSON.stringify(importedCallback)} }],
		};
		const dataTransfer = new DataTransfer();
		dataTransfer.items.add(new File([JSON.stringify(dataArchive)], 'data.json', { type: 'application/json' }));
		Object.defineProperty(byId('importDataPresetsFile'), 'files', { value: dataTransfer.files, configurable: true });
		byId('importDataPresetsFile').dispatchEvent(new Event('change', { bubbles: true }));
		await wait(80);
		const dataImportApplied = !byId('dataDialog').open && JSON.parse(byId('repeatData').value)[0].size[0] === itemSize[0];
		click('manageData');
		const importedData = [...byId('dataPresetList').querySelectorAll('button')].find((button) => button.textContent.includes('Imported data'));
		importedData.click();
		click('dataDelete');
		const dataDeleteWorked = ![...byId('dataPresetList').querySelectorAll('button')].some((button) => button.textContent.includes('Imported data'));
		click('dataCancel');
		checkpoint('render');

		const publicationBeforeFinalRender = document.documentElement.dataset.committedPublicationId || '';
		const finalExpectedTemplateId = document.documentElement.dataset.expectedTemplateId || '';
		await approveServerProjection('final-render');
		click('render');
		const finalPublication = await waitFor(async () => {
			const publication = await readCommittedPublication(finalExpectedTemplateId, publicationBeforeFinalRender);
			return publication
				&& !byId('render').classList.contains('is-busy')
				&& !byId('openPdf').classList.contains('disabled')
				&& !byId('downloadPdf').classList.contains('disabled')
				&& !byId('measurementState').hidden
				&& Boolean(byId('pages').querySelector('canvas'))
				? publication
				: null;
		}, 60000, 'final-render-publication');
		const inspect = await fetch('/api/inspect').then((response) => response.json());
		const canvas = document.querySelector('#pages canvas');
		const frameBefore = byId('viewer').getBoundingClientRect();
		const widthBefore = canvas.getBoundingClientRect().width;
		const zoomStart = performance.now();
		click('zoomIn');
		const zoomCanvasStable = document.querySelector('#pages canvas') === canvas;
		const zoomGeometryImmediate = document.querySelector('#pages canvas').getBoundingClientRect().width > widthBefore + 0.5;
		const zoomResponseMs = performance.now() - zoomStart;
		const frameAfter = byId('viewer').getBoundingClientRect();
		const frameStable = Math.abs(frameAfter.left - frameBefore.left) < 0.5
			&& Math.abs(frameAfter.top - frameBefore.top) < 0.5
			&& Math.abs(frameAfter.width - frameBefore.width) < 0.5
			&& Math.abs(frameAfter.height - frameBefore.height) < 0.5;
		click('fitPageHeight');
		click('fitWidth');
		click('fitAllPages');
		click('fitWidth');
		await wait(20);
		const repeatedFitCanvas = document.querySelector('#pages canvas');
		const pixels = repeatedFitCanvas.getContext('2d').getImageData(0, 0, Math.min(120, repeatedFitCanvas.width), Math.min(120, repeatedFitCanvas.height)).data;
		let nonWhite = 0;
		for (let index = 0; index < pixels.length; index += 40) if (pixels[index] < 248 || pixels[index + 1] < 248 || pixels[index + 2] < 248) nonWhite++;
		const repeatedFitNonBlank = nonWhite > 0;
		let zoomSteps = 0;
		while (!byId('zoomIn').disabled && zoomSteps++ < 100) click('zoomIn');
		const zoomMaxBounded = byId('zoomLevel').value === '800%' && byId('zoomIn').disabled;
		zoomSteps = 0;
		while (!byId('zoomOut').disabled && zoomSteps++ < 100) click('zoomOut');
		const zoomMinBounded = byId('zoomLevel').value === '<1%' && byId('zoomOut').disabled;
		const fitCommandIsMomentary = () => ['fitWidth', 'fitPageHeight', 'fitAllPages']
			.every((id) => !byId(id).classList.contains('is-active') && !byId(id).hasAttribute('aria-pressed'));
		click('fitPageHeight');
		const pageHeightMode = fitCommandIsMomentary();
		click('fitAllPages');
		const allPagesMode = fitCommandIsMomentary();
		click('fitWidth');
		const widthMode = fitCommandIsMomentary();
		const boundCanvas = document.querySelector('#pages canvas');
		const zoomBoundsNonBlank = boundCanvas && boundCanvas.getContext('2d').getImageData(0, 0, 1, 1).data[3] === 255;
		const documentRect = (element) => {
			const rect = element.getBoundingClientRect();
			return {
				left: rect.left + scrollX,
				top: rect.top + scrollY,
				right: rect.right + scrollX,
				bottom: rect.bottom + scrollY,
				width: rect.width,
				height: rect.height,
			};
		};
		const measurementViewer = document.querySelector('.viewer-workspace');
		const transitionDurations = getComputedStyle(measurementResultBody).transitionDuration.split(',');
		const measurementRailTransition = transitionDurations.some((duration) => Number.parseFloat(duration) > 0);
		let measurementRailNoOverlap = true;
		let measurementRailInFlow = true;
		let measurementRailReachable = true;
		let measurementRailScrollable = true;
		let measurementRailFocusRetained = true;
		let measurementRailWidthRestored = true;
		let measurementRailRepeatedStable = true;
		const measurementRailGeometry = [];
		const canvasInstances = new WeakMap();
		let nextCanvasInstance = 1;
		const readRailScrollState = () => {
			const frame = byId('viewer');
			const pages = byId('pages');
			const canvases = [...pages.querySelectorAll('canvas')].map((page) => {
				if (!canvasInstances.has(page)) canvasInstances.set(page, nextCanvasInstance++);
				const style = getComputedStyle(page);
				const sheet = page.closest('.pdf-sheet');
				return {
					instance: canvasInstances.get(page),
					page: sheet?.dataset.page,
					top: documentRect(page).top,
					layoutTop: sheet ? documentRect(sheet).top + page.offsetTop : null,
					transform: style.transform,
					animations: page.getAnimations().map(({ playState }) => playState),
				};
			});
			return {
				outerScroll: [scrollX, scrollY],
				innerScroll: [frame.scrollLeft, frame.scrollTop],
				frameSize: [frame.clientWidth, frame.clientHeight, frame.scrollWidth, frame.scrollHeight],
				selectedPage: byId('pageJump').value,
				renderedPublication: pages.dataset.renderedPublicationId,
				canvases,
			};
		};
		const waitForRailGeometry = async (expectedState) => {
			const deadline = performance.now() + 4000;
			let previous = null;
			let stableSince = null;
			while (performance.now() < deadline) {
				const stateMatches = measurementResultBody.dataset.measurementRail === expectedState;
				const railBounds = documentRect(measurementRail);
				const rowLayout = innerWidth <= 640;
				const targetRailSize = Number.parseFloat(getComputedStyle(measurementResultBody)
					.getPropertyValue(rowLayout ? '--measurement-rail-row' : '--measurement-rail-width')) || 0;
				const railSize = rowLayout ? railBounds.height : railBounds.width;
				const targetGeometry = expectedState === 'expanded'
					? Math.abs(railSize - targetRailSize) <= 0.5
					: railSize <= 0.5;
				const canvases = [...document.querySelectorAll('#pages canvas')];
				const geometry = [measurementViewer, measurementRail, byId('viewer'), ...canvases]
					.flatMap((element) => {
						const bounds = documentRect(element);
						return [bounds.left, bounds.top, bounds.width, bounds.height];
					});
				const unchanged = previous !== null && geometry.length === previous.geometry.length
					&& canvases.every((canvas, index) => canvas === previous.canvases[index])
					&& geometry.every((value, index) => Math.abs(value - previous.geometry[index]) <= 0.05);
				// The same publication can replace its canvas during the idle or resize raster.
				// Measure the settled canvas rather than its CSS entry transform.
				const settledRaster = byId('pages').dataset.renderedPublicationId === finalPublication.generation.publicationId
					&& canvases.length > 0 && canvases.every((canvas) =>
						canvas.getAnimations().every((animation) => !animation.pending && animation.playState === 'finished'));
				const now = performance.now();
				stableSince = stateMatches && targetGeometry && settledRaster && unchanged ? stableSince ?? now : null;
				if (stableSince !== null && now - stableSince >= 200) return;
				previous = { geometry, canvases };
				await new Promise((resolve) => requestAnimationFrame(resolve));
			}
			throw new Error('Measurement rail did not reach stable ' + expectedState + ' geometry: ' + JSON.stringify(readRailScrollState()));
		};
		await waitForRailGeometry('collapsed');
		const baselineViewerRect = documentRect(measurementViewer);
		const baselinePageRects = [...document.querySelectorAll('#pages canvas')].map(documentRect);
		measurementRailGeometry.push({ baselineViewer: baselineViewerRect, baselinePages: baselinePageRects, scroll: readRailScrollState() });
		for (let cycle = 0; cycle < 3; cycle++) {
			const beforeFocus = readRailScrollState();
			measurementRailToggle.focus({ preventScroll: true });
			const beforeOpen = readRailScrollState();
			measurementRailToggle.click();
			await waitForRailGeometry('expanded');
			const opened = readRailScrollState();
			measurementRail.scrollIntoView({ block: 'center' });
			const scrolledIntoView = readRailScrollState();
			const railRect = measurementRail.getBoundingClientRect();
			const railPosition = getComputedStyle(measurementRail).position;
			const viewerRect = measurementViewer.getBoundingClientRect();
			const frameRect = byId('viewer').getBoundingClientRect();
			const pageRects = [...document.querySelectorAll('#pages canvas')].map((page) => page.getBoundingClientRect());
			const visiblePageRects = pageRects.map((pageRect) => ({
				left: Math.max(pageRect.left, frameRect.left),
				top: Math.max(pageRect.top, frameRect.top),
				right: Math.min(pageRect.right, frameRect.right),
				bottom: Math.min(pageRect.bottom, frameRect.bottom),
			})).filter((rect) => rect.right > rect.left && rect.bottom > rect.top);
			const serialRect = (rect) => ({ left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height });
			const railRectInViewport = railRect.left >= -0.5 && railRect.right <= innerWidth + 0.5
				&& railRect.top < innerHeight && railRect.bottom > 0;
			const railDisjoint = innerWidth > 640
				? viewerRect.right <= railRect.left + 0.5
				: viewerRect.bottom <= railRect.top + 0.5;
			const canvasesDisjoint = visiblePageRects.every((pageRect) => innerWidth > 640
				? pageRect.right <= railRect.left + 0.5
				: pageRect.bottom <= railRect.top + 0.5);
			measurementRailGeometry.push({
				cycle,
				viewport: [innerWidth, innerHeight],
				viewer: serialRect(viewerRect),
				rail: serialRect(railRect),
				railPosition,
				pages: pageRects.map(serialRect),
				visiblePages: visiblePageRects,
				railDisjoint,
				canvasesDisjoint,
				scroll: { beforeFocus, beforeOpen, opened, scrolledIntoView },
			});
			measurementRailNoOverlap &&= railDisjoint && canvasesDisjoint;
			measurementRailInFlow &&= ['static', 'relative', 'sticky'].includes(railPosition);
			measurementRailReachable &&= railRectInViewport && railRect.width > 0.5 && railRect.height > 0.5;
			measurementRailScrollable &&= ['auto', 'scroll'].includes(getComputedStyle(measurementRail).overflowY);
			measurementRailFocusRetained &&= document.activeElement === measurementRailToggle
				&& measurementRailToggle.getAttribute('aria-expanded') === 'true'
				&& measurementRail.getAttribute('aria-hidden') === 'false'
				&& measurementRail.tabIndex === 0;
			measurementRailToggle.click();
			await waitForRailGeometry('collapsed');
			const restoredViewerRect = documentRect(measurementViewer);
			const restoredPageRects = [...document.querySelectorAll('#pages canvas')].map(documentRect);
			const viewerRestored = Math.abs(restoredViewerRect.width - baselineViewerRect.width) <= 1
				&& Math.abs(restoredViewerRect.left - baselineViewerRect.left) <= 1
				&& Math.abs(restoredViewerRect.top - baselineViewerRect.top) <= 1;
			const pagesRestored = restoredPageRects.length === baselinePageRects.length
				&& restoredPageRects.every((rect, index) => {
					const baseline = baselinePageRects[index];
					return Math.abs(rect.left - baseline.left) <= 1
						&& Math.abs(rect.top - baseline.top) <= 1
						&& Math.abs(rect.width - baseline.width) <= 1
						&& Math.abs(rect.height - baseline.height) <= 1;
				});
			measurementRailGeometry.push({
				cycle,
				restoredViewer: restoredViewerRect,
				restoredPages: restoredPageRects,
				viewerRestored,
				pagesRestored,
				scroll: readRailScrollState(),
				railAria: measurementRail.getAttribute('aria-hidden'),
				toggleAria: measurementRailToggle.getAttribute('aria-expanded'),
			});
			measurementRailWidthRestored &&= viewerRestored;
			measurementRailRepeatedStable &&= viewerRestored && pagesRestored
				&& measurementResultBody.dataset.measurementRail === 'collapsed'
				&& measurementRailToggle.getAttribute('aria-expanded') === 'false'
				&& measurementRail.getAttribute('aria-hidden') === 'true'
				&& measurementRail.tabIndex === -1;
			measurementRailFocusRetained &&= document.activeElement === measurementRailToggle;
		}
		const finalRows = readMeasurementRows();
		const finalGenerationSnapshot = structuredClone(finalPublication.generation);
		const finalSessionInfoSnapshot = structuredClone(finalPublication.session.info);
		const finalCss = byId('css').value;
		const finalMeasurementSnapshot = {
			state: byId('measurementState').textContent,
			rows: finalRows,
			publicationId: finalGenerationSnapshot.publicationId,
			templateId: finalGenerationSnapshot.templateId,
			applicationIntentId: finalGenerationSnapshot.applicationIntentId,
			generationRevision: finalGenerationSnapshot.generationRevision,
			byteLength: finalGenerationSnapshot.byteLength,
			boxesMm: structuredClone(finalSessionInfoSnapshot.boxesMm),
		};
		window.__designFinalMeasurements = finalMeasurementSnapshot;
		setValue('css', 'main{color:#2E6FD8}');
		const draftMeasurementSnapshot = await waitFor(async () => {
			const publication = await readCommittedPublication(finalExpectedTemplateId);
			if (!publication || byId('css').value === finalCss) return null;
			const rows = readMeasurementRows();
			const snapshot = {
				state: byId('measurementState').textContent,
				rows,
				css: byId('css').value,
				viewerPublicationId: byId('pages').dataset.pdfPublicationId || null,
				renderedPublicationId: byId('pages').dataset.renderedPublicationId || null,
				publicationId: publication.generation.publicationId,
				templateId: publication.generation.templateId,
				applicationIntentId: publication.generation.applicationIntentId,
				generationRevision: publication.generation.generationRevision,
				byteLength: publication.generation.byteLength,
				boxesMm: structuredClone(publication.session.info.boxesMm),
			};
			window.__designDraftMeasurements = snapshot;
			if (JSON.stringify(rows) !== JSON.stringify(finalRows)
				|| JSON.stringify(publication.generation) !== JSON.stringify(finalGenerationSnapshot)
				|| JSON.stringify(publication.session.info) !== JSON.stringify(finalSessionInfoSnapshot)
				|| publication.generation.publicationId !== finalMeasurementSnapshot.publicationId
				|| publication.generation.applicationIntentId !== finalMeasurementSnapshot.applicationIntentId) return null;
			return snapshot;
		}, 15000, 'draft-measurement-previous-final');
		const draftLabel = draftMeasurementSnapshot.state;
		const draftRows = draftMeasurementSnapshot.rows;
		const draftMatchesFinal = JSON.stringify(draftRows) === JSON.stringify(finalRows)
			&& JSON.stringify(draftMeasurementSnapshot.boxesMm) === JSON.stringify(finalMeasurementSnapshot.boxesMm)
			&& draftMeasurementSnapshot.publicationId === finalMeasurementSnapshot.publicationId
			&& draftMeasurementSnapshot.applicationIntentId === finalMeasurementSnapshot.applicationIntentId
			&& draftMeasurementSnapshot.generationRevision === finalMeasurementSnapshot.generationRevision
			&& draftMeasurementSnapshot.byteLength === finalMeasurementSnapshot.byteLength;
		const finalExportReady = !byId('openPdf').classList.contains('disabled')
			&& !byId('downloadPdf').classList.contains('disabled');
		const exportControlsMirrorSession = finalExportReady;
		const [inlinePdf, downloadPdf] = await Promise.all([
			fetch('/api/pdf', { cache: 'no-store' }),
			fetch('/api/pdf?download=1', { cache: 'no-store' }),
		]);
		const [inlineBuffer, downloadBuffer] = await Promise.all([inlinePdf.arrayBuffer(), downloadPdf.arrayBuffer()]);
		const inlineBytes = new Uint8Array(inlineBuffer);
		const downloadBytes = new Uint8Array(downloadBuffer);
		let exportBytesIdentical = inlineBytes.length === downloadBytes.length;
		for (let index = 0; exportBytesIdentical && index < inlineBytes.length; index++) {
			exportBytesIdentical = inlineBytes[index] === downloadBytes[index];
		}
		const inlineDigest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', inlineBuffer))]
			.map((byte) => byte.toString(16).padStart(2, '0')).join('');
		const finalExportBytesValid = inlinePdf.status === 200 && downloadPdf.status === 200
			&& inlineBytes.length > 4 && downloadBytes.length > 4
			&& String.fromCharCode(...inlineBytes.slice(0, 4)) === '%PDF'
			&& String.fromCharCode(...downloadBytes.slice(0, 4)) === '%PDF'
			&& inlineBytes.length === finalPublication.pdfBytes
			&& downloadBytes.length === finalPublication.pdfBytes
			&& inlinePdf.headers.get('x-yampdf-publication-id') === finalMeasurementSnapshot.publicationId
			&& downloadPdf.headers.get('x-yampdf-publication-id') === finalMeasurementSnapshot.publicationId
			&& inlineDigest === finalGenerationSnapshot.pdfSha256
			&& exportBytesIdentical
			&& downloadPdf.headers.get('content-disposition')?.includes('attachment') === true;
		const browserFetch = window.fetch.bind(window);
		let simulatedProjectionCalls = 0;
		const projectionResponses = [];
		window.fetch = async (input, init) => {
			const target = typeof input === 'string' ? input : input.url;
			if (String(target).endsWith('/api/projection')) {
				const sequence = ++simulatedProjectionCalls;
				const stale = sequence === 1;
				const status = stale ? 409 : 504;
				const code = stale ? 'STALE_RENDER' : 'RUNTIME_TIMEOUT';
				const response = new Response(JSON.stringify({
					ok: false,
					code,
					operation: 'projection',
					message: stale
						? 'a newer projection superseded this request'
						: 'Projection deadline expired during toolbox image inspection after 13846 ms',
				}), {
					status,
					headers: { 'content-type': 'application/json' },
				});
				projectionResponses.push({ sequence, status: response.status, code });
				return response;
			}
			return browserFetch(input, init);
		};
		await fetch('/api/projection', { method: 'POST', body: '{}'});
		await approveServerProjection('projection-failure');
		click('render');
		await waitFor(() => {
			const request = projectionResponses.find(({ sequence }) => sequence === 2);
			return request?.status === 504 && request.code === 'RUNTIME_TIMEOUT'
				&& !byId('render').classList.contains('is-busy')
				&& byId('status').textContent.includes('[RUNTIME_TIMEOUT]')
				? true : null;
		}, 3000, 'projection-timeout-terminal-response');
		const projectionFailureRequest = projectionResponses.find(({ sequence }) => sequence === 2) ?? null;
		const projectionStaleResponseIgnored = projectionResponses[0]?.sequence === 1
			&& projectionResponses[0]?.status === 409 && projectionResponses[0]?.code === 'STALE_RENDER'
			&& byId('status').textContent.includes('[RUNTIME_TIMEOUT]');
		window.fetch = browserFetch;
		const previousFinalAfterProjectionFailure = await waitFor(async () => {
			const publication = await readCommittedPublication(finalExpectedTemplateId);
			if (!publication) return null;
			return JSON.stringify(publication.generation) === JSON.stringify(finalGenerationSnapshot)
				&& JSON.stringify(publication.session.info) === JSON.stringify(finalSessionInfoSnapshot)
				&& JSON.stringify(readMeasurementRows()) === JSON.stringify(finalRows)
				? publication
				: null;
		}, 15000, 'projection-failure-previous-final');
		const projectionFailureExportReady = !byId('openPdf').classList.contains('disabled')
			&& !byId('downloadPdf').classList.contains('disabled');
		const projectionFailurePreservesFinal = previousFinalAfterProjectionFailure.generation.publicationId === finalMeasurementSnapshot.publicationId
			&& previousFinalAfterProjectionFailure.pdfBytes === finalPublication.pdfBytes;
		captureStates();
		await wait(30);
		captureStates();
		const footerAfter = byId('appFooter').getBoundingClientRect();
		const viewerAfter = document.querySelector('.viewer-workspace').getBoundingClientRect();
		const footerStatusStable = Math.abs(footerBefore.width - footerAfter.width) < 0.5
			&& Math.abs(footerBefore.height - footerAfter.height) < 0.5;
		const viewerStatusStable = Math.abs(viewerBefore.width - viewerAfter.width) < 0.5
			&& Math.abs(viewerBefore.height - viewerAfter.height) < 0.5;
		const interactionTransitions = [
			'.dd-option',
			'.template-quick-item',
			'.data-item-row',
			'.media-asset',
			'.summary-file',
			'.toggle-track',
			'.viewer-progress-border',
		].every((selector) => {
			const element = document.querySelector(selector);
			if (!element) return false;
			return getComputedStyle(element).transitionDuration.split(',').some((duration) => Number.parseFloat(duration) > 0);
		});
		const footerStatus = byId('footerStatus');
		const progress = document.querySelector('.viewer-progress-border');
		const originalTheme = document.documentElement.dataset.theme;
		const originalFooterClass = footerStatus.className;
		const originalProgressState = progress.dataset.state;
		const noTransition = document.createElement('style');
		noTransition.textContent = '* { transition: none !important; }';
		document.head.append(noTransition);
		const themeStateStyles = {};
		for (const theme of ['brand', 'light', 'dark']) {
			document.documentElement.dataset.theme = theme;
			themeStateStyles[theme] = {};
			for (const kind of ['idle', 'busy', 'ok', 'error']) {
				footerStatus.className = 'footer-status-badge ' + kind;
				progress.dataset.state = kind;
				const badgeStyle = getComputedStyle(footerStatus);
				const progressStyle = getComputedStyle(progress);
				themeStateStyles[theme][kind] = {
					badgeColor: badgeStyle.color,
					progressOpacity: progressStyle.opacity,
					progressAnimation: progressStyle.animationName,
				};
			}
		}
		document.documentElement.dataset.theme = originalTheme;
		footerStatus.className = originalFooterClass;
		progress.dataset.state = originalProgressState;
		noTransition.remove();
		stateObserver.disconnect();
		checkpoint('done');
		return {
			viewport: [innerWidth, innerHeight],
			editorTabPersists,
			editorTabsKeyboard,
			sixTabsPresent,
			removedDeliverySurfacesAbsent,
			editorTabAnimation,
			editorPanelAnimation,
			exportControlsMirrorSession,
			statusInFooter,
			footerStatusBesideHealth,
			progressIsOverlay,
			alignedWorkbenchHeaders,
			viewerToolbarStable,
			workbenchHeaderGeometry,
			toolbarFontGeometry,
			editorHeaderHeight,
			resultHeaderHeight,
			headerTitleDelta,
			viewerBarDelta,
			measurementRailCollapsed,
			measurementControlAccessible,
			measurementRailTransition,
			measurementRailNoOverlap,
			measurementRailInFlow,
			measurementRailReachable,
			measurementRailScrollable,
			measurementRailFocusRetained,
			measurementRailWidthRestored,
			measurementRailRepeatedStable,
			measurementRailGeometry,
			formatStatusSeparated,
			thickLoadingPerimeter,
			loadingPerimeterStable,
			viewerGuideLinesRemoved,
			headerControlGap,
			headerControlsUnified,
			panelsUnframed,
			headerScrimLegible,
			preferenceControlsUseSharedSurface,
			panelsDoNotOverlap,
			proofingSurfaceDistinct,
			footerStatusStable,
			viewerStatusStable,
			interactionTransitions,
			themeStateStyles,
			runtimeControlVisible,
			projectionEditorsVisible,
			invalidProjectionBlocksDraft,
			customBrowserDraftBlocked,
			bundledBrowserProjectionAutoRuns,
			serverProjectionExplicit,
			sdkLanguageMenusReady,
			styleLanguageMenuReady,
			editorLanguagePaths,
			editorLanguageImagesUnfiltered,
			flagIconsNative,
			statusStates: [...statusStates].sort(),
			progressStates: [...progressStates].sort(),
			noPageOverflow: document.body.scrollWidth <= innerWidth,
			templateActualFirst,
			templateFits,
			templateGalleryCount: templateGalleryItems.length,
			templateGalleryImageFloor,
			templateGalleryUniqueVisuals,
			templateGalleryPreservesAspectRatio,
			templateGalleryRenderable,
			templateLibraryVisible,
			templateLibraryGeometry,
			templateToolbarUnderPressure,
			templatePressureGeometry,
			templateDirtyVisible,
			templateDirtyNoShift,
			templateModalComplete,
			templateModalSnapshot,
			templateSnapshot,
			templateSnapshotRestored,
			templateRestoredSnapshot,
			templateActionsReachable,
			templateCollision,
			templateImportApplied,
			templateDeleteWorked,
			dataActualFirst,
			dataUndefinedName,
			dataLibraryComplete,
			dataManagerAdjacent,
			dataAllForUndefined,
			dataFilteredToTemplate,
			dataPreviewReadable,
			dataPreviewHasSyntax,
			dataSavedSelection,
			dataFits,
			modalProjectionEditorsStacked,
			modalSyntaxOverlays,
			modalJsonHasSyntax,
			modalProjectionHasSyntax,
			dataExpansion,
			projectionExpansion,
			dataActionsReachable,
			modalActionsConsistent,
			modalScrollsIsolated,
			dataCollision,
			dataImportApplied,
			dataDeleteWorked,
			mediaAssigned,
			inspect,
			finalDocumentDiagnostic: {
				data: byId('repeatData').value,
				projection: byId('repeatTemplate').value,
				runtime: byId('sdkLang').value,
				repeatEnabled: byId('repeatEnabled').checked,
				repeatOrder: byId('repeatOrderInterleaved').checked ? 'interleaved' : 'sequential',
				size: byId('size').value,
				template: byId('examples').value,
				preset: byId('repeatPreset').value,
			},
			nonWhite,
			zoomResponseMs,
			zoomCanvasStable,
			zoomGeometryImmediate,
			frameStable,
			repeatedFitNonBlank,
			zoomMaxBounded,
			zoomMinBounded,
			pageHeightMode,
			allPagesMode,
			widthMode,
			zoomBoundsNonBlank,
			finalRows,
			draftLabel,
			draftRows,
			finalMeasurementSnapshot,
			draftMeasurementSnapshot,
			finalExportReady,
			finalExportBytesValid,
			projectionFailureExportReady,
			projectionFailurePreservesFinal,
			projectionFailureRequest,
			projectionStaleResponseIgnored,
			draftMatchesFinal,
		};
	})()).then(
		(result) => { window.__browserScenario = { state: 'done', result }; },
		(error) => { window.__browserScenario = { state: 'error', message: String(error?.message ?? error), stack: String(error?.stack ?? '') }; },
	);
	true;`);
	const deadline = performance.now() + 90000;
	while (performance.now() < deadline) {
		const scenario = await freshBrowserEvaluate('window.__browserScenario') as { state?: string; result?: unknown; message?: string; stack?: string } | undefined;
		if (scenario?.state === 'done') return scenario.result;
		if (scenario?.state === 'error') throw new Error(`${scenario.message ?? 'Browser scenario failed'}\n${scenario.stack ?? ''}`);
		await new Promise((resolve) => setTimeout(resolve, 50));
	}
	throw new Error('Browser scenario timed out while polling result');
}

interface StartupRequest {
	path: string;
	status?: number;
	encodedBytes?: number;
}


function observePreviewRequests(client: OwnedPreviewBrowser['client'], origin: string): Map<string, StartupRequest> {
	const requests = new Map<string, StartupRequest>();
	client.socket.addEventListener('message', (event) => {
		const { method, params } = JSON.parse(String(event.data)) as {
			method?: string;
			params?: { requestId: string; request?: { url: string }; response?: { status: number }; encodedDataLength?: number };
		};
		if (!params) return;
		if (method === 'Network.requestWillBeSent' && params.request) {
			const url = new URL(params.request.url);
			if (url.origin === origin) requests.set(params.requestId, { path: url.pathname });
		}
		const request = requests.get(params.requestId);
		if (!request) return;
		if (method === 'Network.responseReceived') request.status = params.response?.status;
		if (method === 'Network.loadingFinished') request.encodedBytes = params.encodedDataLength;
	});
	return requests;
}

type StartupMode = 'cold-profile' | 'warm-navigation';
const startupRepetitions = process.env.YAMPDF_PREVIEW_STARTUP_BASELINE === '1' ? 3 : 1;
const synchronousStartupHealth = process.env.YAMPDF_PREVIEW_STARTUP_SYNC_HEALTH === '1';
const startupViewports = [[1440, 900], [390, 844]] as const;
const startupModes: readonly StartupMode[] = ['cold-profile', 'warm-navigation'];
const startupTimings = [
	'navigationHeadersMs', 'bundleCompleteMs', 'draftRequestMs', 'draftHeadersMs', 'draftCompleteMs',
	'pdfWorkerCompleteMs', 'canvasObservedMs',
] as const;

async function observeStartupCanvas(client: OwnedPreviewBrowser['client'], width: number, mode: StartupMode) {
	const sample = await waitFor(async () => await client.evaluate(`(() => {
		const canvas = document.querySelector('#pages canvas');
		if (!canvas?.width || !canvas.height || !canvas.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null;
		const viewer = document.getElementById('viewer');
		// A phone stacks the result after the editor. Reach the viewer only once its canvas exists.
		if (innerWidth <= 640 && viewer.getBoundingClientRect().top >= innerHeight) {
			viewer.scrollIntoView({ block: 'center', behavior: 'instant' });
		}
		const bounds = canvas.getBoundingClientRect();
		const frame = viewer.getBoundingClientRect();
		const frameLeft = frame.left + viewer.clientLeft;
		const frameTop = frame.top + viewer.clientTop;
		const left = Math.max(bounds.left, frameLeft, 0);
		const top = Math.max(bounds.top, frameTop, 0);
		const right = Math.min(bounds.right, frameLeft + viewer.clientWidth, innerWidth);
		const bottom = Math.min(bounds.bottom, frameTop + viewer.clientHeight, innerHeight);
		if (right <= left || bottom <= top) return null;
		const visibleX = (left + right) / 2, visibleY = (top + bottom) / 2;
		if (document.elementFromPoint(visibleX, visibleY) !== canvas) return null;
		const x = Math.floor((visibleX - bounds.left) * canvas.width / bounds.width);
		const y = Math.floor((visibleY - bounds.top) * canvas.height / bounds.height);
		// PDF.js paints an opaque white background even for the empty startup template.
		if (canvas.getContext('2d')?.getImageData(x, y, 1, 1).data[3] !== 255) return null;
		const navigation = performance.getEntriesByType('navigation')[0];
		const resources = performance.getEntriesByType('resource').filter(entry => new URL(entry.name).origin === location.origin);
		const byPath = path => resources.find(entry => new URL(entry.name).pathname === path);
		const app = byPath('/app.js');
		const draft = byPath('/api/preview');
		const worker = byPath('/pdf.worker.js');
		if (!navigation || !app || !draft || !worker) return null;
		return {
			html: document.getElementById('html').value,
			width: innerWidth,
			draftIdentity: document.getElementById('pages').dataset.pdfPublicationId ?? '',
			navigationHeadersMs: navigation.responseStart,
			bundleCompleteMs: app.responseEnd,
			draftRequestMs: draft.requestStart,
			draftHeadersMs: draft.responseStart,
			draftCompleteMs: draft.responseEnd,
			pdfWorkerCompleteMs: worker.responseEnd,
			canvasObservedMs: performance.now(),
			completedRequests: resources.length + 1,
			transferredBytes: navigation.transferSize + resources.reduce((bytes, entry) => bytes + entry.transferSize, 0),
			draftBytes: draft.encodedBodySize,
		};
	})()`) as {
		html: string;
		width: number;
		draftIdentity: string;
		navigationHeadersMs: number;
		bundleCompleteMs: number;
		draftRequestMs: number;
		draftHeadersMs: number;
		draftCompleteMs: number;
		pdfWorkerCompleteMs: number;
		canvasObservedMs: number;
		completedRequests: number;
		transferredBytes: number;
		draftBytes: number;
	} | null).catch(async (error: unknown) => {
		const state = await client.evaluate(`(() => {
			const canvas = document.querySelector('#pages canvas');
			if (!canvas) return { canvas: false };
			const { x, y, width, height } = canvas.getBoundingClientRect();
			return {
				x, y, width, height, viewport: [innerWidth, innerHeight],
				visible: canvas.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
				alpha: canvas.getContext('2d')?.getImageData(0, 0, 1, 1).data[3],
				publication: document.getElementById('pages').dataset.pdfPublicationId,
			};
		})()`).catch(() => null);
		throw new Error(`Preview startup canvas missing at ${width}px (${mode}): ${JSON.stringify(state)}`, { cause: error });
	});
	const { html, draftIdentity, ...metrics } = sample;
	expect(html).toBe('<main></main>\n');
	expect(metrics.width).toBe(width);
	expect(draftIdentity).toStartWith('draft:');
	expect(metrics.draftBytes).toBeGreaterThan(0);
	expect(Object.values(metrics).every((value) => Number.isFinite(value) && value >= 0)).toBe(true);
	expect(metrics.navigationHeadersMs).toBeLessThanOrEqual(metrics.bundleCompleteMs);
	expect(metrics.bundleCompleteMs).toBeLessThanOrEqual(metrics.draftRequestMs);
	expect(metrics.draftRequestMs).toBeLessThanOrEqual(metrics.draftHeadersMs);
	expect(metrics.draftHeadersMs).toBeLessThanOrEqual(metrics.draftCompleteMs);
	expect(Math.max(metrics.bundleCompleteMs, metrics.draftCompleteMs, metrics.pdfWorkerCompleteMs))
		.toBeLessThanOrEqual(metrics.canvasObservedMs);
	return { mode, ...metrics };
}

test('fresh workspaces reach the canvas before downloading editor tools and load them on first use', async () => {
	const browser = verifyPinnedPreviewTestBrowser(enginePath);
	const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
	let pdfJsWorkerSha256: string | undefined;
	const samples: Awaited<ReturnType<typeof observeStartupCanvas>>[] = [];
	const finalGenerations: { width: number; height: number; renderDurationMs: number; pdfSha256: string }[] = [];
	for (let repetition = 0; repetition < startupRepetitions; repetition++) {
		const startupServer = await createPreviewServer({
			port: 0,
			...(synchronousStartupHealth ? { readEngineStatus: async () => nativeEngineStatus() } : {}),
		});
		try {
			for (const [width, height] of startupViewports) {
				const owned = await openOwnedPreviewBrowser({
					root: BROWSER_FIXTURE_ROOT,
					enginePath,
					url: 'about:blank',
					profilePrefix: 'design-startup-browser-',
					width,
					height,
					defaultEvaluateTimeoutMs: 15_000,
					evaluateTimeoutMessage: (_expression, timeoutMs) => `CDP evaluation timed out after ${timeoutMs} ms`,
					startupStderr: 'capture',
					startupError: (error, browserWidth, browserHeight, diagnostic) => `Preview startup failed at ${browserWidth}×${browserHeight}: ${error}\n${diagnostic}`,
				});
				try {
					const { client } = owned;
					const requests = observePreviewRequests(client, new URL(startupServer.url).origin);
					const requested = (pattern: RegExp) => [...requests.values()].some(({ path }) => pattern.test(path));
					await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width <= 640 });
					await client.send('Network.enable');
					await client.send('Page.navigate', { url: startupServer.url });
					samples.push(await observeStartupCanvas(client, width, 'cold-profile'));
					const coldNavigation = client.navigation.snapshot()!;
					await client.send('Page.navigate', { url: startupServer.url });
					await waitForOwnedNavigation(client, coldNavigation);
					samples.push(await observeStartupCanvas(client, width, 'warm-navigation'));
					expect(await fetch(`${startupServer.url}/api/session`).then((response) => response.json()))
						.toMatchObject({ revision: 0, hasPdf: false, generation: null });
					expect(requested(FORMATTER_CHUNK)).toBe(false);
					expect(requested(LESS_CHUNK)).toBe(false);
					if (repetition > 0) continue;

					if (width === 1440) {
						await client.evaluate("document.getElementById('formatHtml').click()");
						await waitFor(async () => await client.evaluate("document.getElementById('formatState').classList.contains('ok')") || null);
						expect(requested(FORMATTER_CHUNK)).toBe(true);
						expect(requested(LESS_CHUNK)).toBe(false);
						continue;
					}

					const previous = client.navigation.snapshot()!;
					await client.evaluate(`sessionStorage.setItem('yampdf-hot-reload-snapshot', JSON.stringify({
						html: '<div></span>', css: '', styleType: 'css'
					}))`);
					await client.send('Page.reload');
					const restored = await waitForOwnedNavigation(client, previous);
					const diagnostic = await evaluateAtOwnedNavigation(client, restored, `(() => {
						const message = document.getElementById('htmlDiagnostic');
						return message && !message.hidden ? message.textContent : null;
					})()`);
					expect(diagnostic).toMatch(/closing tag/i);
					expect(requested(FORMATTER_CHUNK)).toBe(true);
					expect(requested(LESS_CHUNK)).toBe(false);

					const draftCount = () => [...requests.values()].filter((request) =>
						request.path === '/api/preview' && request.status === 200 && request.encodedBytes !== undefined,
					).length;
					const draftBefore = draftCount();
					await client.evaluate(`(() => {
						const html = document.getElementById('html');
						const css = document.getElementById('css');
						const type = document.getElementById('styleType');
						html.value = '<main>Lazy Less export</main>';
						css.value = '@ink: #0a1e5e; main { color: @ink; }';
						type.value = 'less';
						type.dispatchEvent(new Event('change', { bubbles: true }));
						html.dispatchEvent(new Event('input', { bubbles: true }));
						css.dispatchEvent(new Event('input', { bubbles: true }));
					})()`);
					await waitFor(async () => draftCount() > draftBefore ? client.evaluate(`(() => {
						const canvas = document.querySelector('#pages canvas');
						return Boolean(canvas?.width && canvas.height) || null;
					})()`) : null);
					expect(requested(LESS_CHUNK)).toBe(true);
					await client.evaluate("document.getElementById('render').click()");
					const generation = await waitFor(async () => await client.evaluate(`(async () => {
						if (document.getElementById('downloadPdf').classList.contains('disabled')) return null;
						const session = await fetch('/api/session', { cache: 'no-store' }).then((response) => response.json());
						if (!session.generation || session.job.styles[0].type !== 'css' || !session.job.styles[0].content.includes('#0a1e5e')) return null;
						return session.generation;
					})()`) as { renderDurationMs: number; pdfSha256: string } | null);
					expect(Number.isFinite(generation.renderDurationMs)).toBe(true);
					expect(generation.renderDurationMs).toBeGreaterThanOrEqual(0);
					const pdf = await fetch(`${startupServer.url}/api/pdf?download=1`);
					expect(pdf.status).toBe(200);
					expect(pdf.headers.get('content-disposition')).toContain('attachment');
					const bytes = Buffer.from(await pdf.arrayBuffer());
					expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
					expect(createHash('sha256').update(bytes).digest('hex')).toBe(generation.pdfSha256);
					finalGenerations.push({ width, height, renderDurationMs: generation.renderDurationMs, pdfSha256: generation.pdfSha256 });
				} finally {
					await owned.close();
				}
			}
			const workerAsset = await fetch(new URL('/pdf.worker.js', startupServer.url));
			expect(workerAsset.status).toBe(200);
			const assetDigest = createHash('sha256').update(Buffer.from(await workerAsset.arrayBuffer())).digest('hex');
			pdfJsWorkerSha256 ??= assetDigest;
			expect(assetDigest).toBe(pdfJsWorkerSha256);
		} finally {
			startupServer.stop();
		}
	}
	const workerName = process.platform === 'win32' ? 'yampdf-worker.exe' : 'yampdf-worker';
	// Linux draft rendering resolves the worker through the SDK; other hosts
	// use the checkout's native worker to inspect the draft produced by the C ABI.
	const draftWorkerPath = process.platform === 'linux'
		? (await provisionPackagedWorker(45_000)).cmd
		: join(productPaths(ROOT).core, 'target/release', workerName);
	const draftWorkerSha256 = createHash('sha256').update(readFileSync(draftWorkerPath)).digest('hex');
	const medians = startupViewports.flatMap(([width, height]) => startupModes.map((mode) => {
		const entries = samples.filter((entry) => entry.width === width && entry.mode === mode);
		expect(entries).toHaveLength(startupRepetitions);
		const phases = Object.fromEntries(startupTimings.map((phase) => {
			const values = entries.map((entry) => entry[phase]).sort((a, b) => a - b);
			return [phase, values[Math.floor(values.length / 2)]];
		}));
		return { width, height, mode, sampleCount: entries.length, ...phases };
	}));
	console.info('Preview startup receipt', JSON.stringify({
		revision, browser, draftWorkerSha256, pdfJsWorkerSha256,
		workspace: 'default-empty-template',
		healthMode: synchronousStartupHealth ? 'synchronous-control' : 'asynchronous',
		samples, medians, finalGenerations,
	}));
}, startupRepetitions * 90_000);

test('projection trust and one-run consent stay reachable across themes and viewports', async () => {
	for (const [width, height] of [[1280, 640], [390, 844]] as const) {
		let ownedBrowser: OwnedPreviewBrowser | null = null;
		try {
			ownedBrowser = await openOwnedPreviewBrowser({
				root: BROWSER_FIXTURE_ROOT,
				enginePath,
				url: (await getDesignServer()).url,
				profilePrefix: 'design-consent-browser-',
				width,
				height,
				defaultEvaluateTimeoutMs: 30_000,
				evaluateTimeoutMessage: (_expression, timeoutMs) => `CDP evaluation timed out after ${timeoutMs} ms`,
				readyExpression: `(${previewControlsReady}) && Boolean(document.getElementById('projectionConsent'))`,
				readyEvaluationTimeoutMs: 1_000,
				readyTimeoutMs: 15_000,
				startupStderr: 'capture',
				startupError: (error, browserWidth, browserHeight, diagnostic) => `Preview browser startup failed for ${browserWidth}×${browserHeight}: ${error}\n${diagnostic}`,
			});
			ownedBrowser.client.socket.send(JSON.stringify({
				id: 9001,
				method: 'Emulation.setDeviceMetricsOverride',
				params: { width, height, deviceScaleFactor: 1, mobile: width <= 640, screenWidth: width, screenHeight: height },
			}));
			ownedBrowser.client.socket.send(JSON.stringify({
				id: 9002,
				method: 'Emulation.setEmulatedMedia',
				params: { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] },
			}));
			const viewportReady = await ownedBrowser.client.evaluate(`new Promise((resolve) => {
				const deadline = performance.now() + 5000;
				const check = () => {
					if (innerWidth === ${width} && innerHeight === ${height}
						&& matchMedia('(prefers-reduced-motion: reduce)').matches) resolve(true);
					else if (performance.now() >= deadline) resolve(false);
					else setTimeout(check, 10);
				};
				check();
			})`, 7_000);
			expect(viewportReady).toBe(true);
			await ownedBrowser.client.evaluate(`(() => {
			const byId = (id) => document.getElementById(id);
			byId('editorDataPanel').hidden = false;
			byId('sdkLang').value = 'ts';
			byId('sdkLang').dispatchEvent(new Event('change', { bubbles: true }));
		})()`);
			const result = await ownedBrowser.client.evaluate(`(() => {
			const byId = (id) => document.getElementById(id);
			const trust = byId('projectionTrust');
			const consent = byId('projectionConsentControl');
			const checkbox = byId('projectionConsent');
			const track = consent.querySelector('.toggle-track');
			const outcomes = {};
			for (const theme of ['brand', 'light', 'dark']) {
				document.documentElement.dataset.theme = theme;
				checkbox.focus({ preventScroll: true });
				const trustBox = trust.getBoundingClientRect();
				const consentBox = consent.getBoundingClientRect();
				const workspaceBox = byId('dataFoldoutContent').getBoundingClientRect();
				outcomes[theme] = {
					serverMessageVisible: !byId('projectionTrustServer').hidden,
					browserMessageHidden: byId('projectionTrustBrowser').hidden,
					consentVisible: !consent.hidden,
					focusRetained: document.activeElement === checkbox,
					focusRing: getComputedStyle(track).boxShadow !== 'none',
					insideViewport: trustBox.left >= -1 && trustBox.right <= innerWidth + 1
						&& consentBox.left >= trustBox.left - 1 && consentBox.right <= trustBox.right + 1,
					beforeWorkspace: trustBox.bottom <= workspaceBox.top + 1,
					reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
				};
			}
			return outcomes;
			})()`, 30_000);
			expect(result).toEqual({
			brand: { serverMessageVisible: true, browserMessageHidden: true, consentVisible: true, focusRetained: true, focusRing: true, insideViewport: true, beforeWorkspace: true, reducedMotion: true },
			light: { serverMessageVisible: true, browserMessageHidden: true, consentVisible: true, focusRetained: true, focusRing: true, insideViewport: true, beforeWorkspace: true, reducedMotion: true },
			dark: { serverMessageVisible: true, browserMessageHidden: true, consentVisible: true, focusRetained: true, focusRing: true, insideViewport: true, beforeWorkspace: true, reducedMotion: true },
			});
		} finally {
			await ownedBrowser?.close();
		}
	}
}, 90_000);

test('owned page reload and stylesheet reload stay attached at desktop and mobile sizes', async () => {
	const workspaceReady = `(${previewControlsReady})
		&& ['saveExample', 'render', 'operationType'].every((id) => document.getElementById(id))`;
	const stylesheet = capturePreviewStylesheet();
	try {
		const server = await stylesheet.createServer({ port: 0 });
		for (const [width, height] of [[1280, 640], [390, 844]] as const) {
			let ownedBrowser: OwnedPreviewBrowser | null = null;
			try {
				ownedBrowser = await openOwnedPreviewBrowser({
					root: BROWSER_FIXTURE_ROOT,
					enginePath,
					url: server.url,
					profilePrefix: 'design-owned-navigation-',
					width,
					height,
					defaultEvaluateTimeoutMs: 15_000,
					evaluateTimeoutMessage: (_expression, timeoutMs) => `CDP evaluation timed out after ${timeoutMs} ms`,
					readyExpression: workspaceReady,
					startupStderr: 'ignore',
					startupError: (error, browserWidth, browserHeight) => `Preview browser startup failed for ${browserWidth}×${browserHeight}: ${error}`,
				});
				const beforeReload = ownedBrowser.client.navigation.snapshot();
				if (!beforeReload) throw new Error('Owned page navigation was not initialized');
				await ownedBrowser.client.send('Page.reload');
				const reloaded = await waitForOwnedNavigation(ownedBrowser.client, beforeReload);
				const afterReload = await evaluateAtOwnedNavigation(ownedBrowser.client, reloaded, `(() => {
					if (!(${workspaceReady})) return null;
					const controls = ['saveExample', 'render', 'operationType'].map((id) => document.getElementById(id));
					return { ready: document.readyState === 'complete', controlsVisible: controls.every((node) => node && !node.hidden),
						viewport: [innerWidth, innerHeight] };
				})()`);
				expect(ownedBrowser.client.navigation.isReady(reloaded)).toBe(true);
				expect(afterReload).toMatchObject({ ready: true, controlsVisible: true, viewport: [width, height] });

				const beforeStyleReload = ownedBrowser.client.navigation.snapshot();
				if (!beforeStyleReload) throw new Error('Owned page navigation disappeared before stylesheet reload');
				await ownedBrowser.client.evaluate(`window.__ownedReloadMarker = 'before-style-reload';
					const input = document.getElementById('html'); input.value += '\\n<!-- owned style reload -->';
					input.dispatchEvent(new Event('input', { bubbles: true }));`);
				const appliedStylesheet = stylesheet.change();
				const styleReloaded = await waitForOwnedNavigation(ownedBrowser.client, beforeStyleReload);
				const afterStyleReload = await evaluateAtOwnedNavigation(ownedBrowser.client, styleReloaded, `(() => (${workspaceReady}) ? ({
					ready: document.readyState === 'complete', markerCleared: window.__ownedReloadMarker === undefined,
					draftRetained: document.getElementById('html').value.includes('owned style reload'),
					appliedStylesheet: getComputedStyle(document.documentElement).getPropertyValue(${JSON.stringify(previewStylesheetRevision)}).trim(),
					viewport: [innerWidth, innerHeight], unreachableControls: [...document.querySelectorAll('button, input, select')]
						.filter((node) => !node.hidden && getComputedStyle(node).display !== 'none' && getComputedStyle(node).visibility !== 'hidden' && node.getBoundingClientRect().width > 0)
						.filter((node) => {
							const box = node.getBoundingClientRect();
							if (box.left >= -1 && box.right <= innerWidth + 1 && box.bottom >= 0) return false;
							for (let parent = node.parentElement; parent; parent = parent.parentElement) {
								const style = getComputedStyle(parent);
								if (parent.scrollWidth > parent.clientWidth && ['auto', 'scroll'].includes(style.overflowX)) return false;
							}
							return true;
						})
						.map((node) => ({ id: node.id, tag: node.tagName, type: node.getAttribute('type'), box: [node.getBoundingClientRect().left, node.getBoundingClientRect().right] })),
				}) : null)()`);
				expect(ownedBrowser.client.navigation.isReady(styleReloaded)).toBe(true);
				expect(afterStyleReload).toEqual({ ready: true, markerCleared: true, draftRetained: true, appliedStylesheet, viewport: [width, height], unreachableControls: [] });
			} finally {
				await ownedBrowser?.close();
			}
		}
	} finally {
		await stylesheet.cleanup();
	}
}, 120_000);

describe('browser acceptance at 1440px and 390px', () => {
	test('editor heading, controls, tabs, and render stay distinct across widths and locales', async () => {
		const { LANGS, STRINGS } = await import('../src/client/i18n.ui.ts');
		await navigateBrowser(1440, 900);
		await waitFor(async () => await browser!.evaluate(`(() =>
			document.getElementById('operationType')?.options.length > 1
			&& document.getElementById('examples')?.options.length > 1)()`) === true ? true : null, 30000);
		const selectionExpression = `({ operation: document.getElementById('operationType').value, template: document.getElementById('examples').value })`;
		const initialSelection = await browser!.evaluate(selectionExpression);
		expect(initialSelection).toMatchObject({ operation: expect.any(String), template: expect.any(String) });
		const states: Array<{ width: number; language: string; layout: { pairwiseSeparate: boolean; inToolbar: boolean } }> = [];
		const viewports = [[1440, 900], [1280, 800], [390, 844], [320, 740]] as const;
		for (const [width, height] of viewports) {
			await browser!.send('Emulation.setDeviceMetricsOverride', {
				width,
				height,
				deviceScaleFactor: 1,
				mobile: width <= 640,
				screenWidth: width,
				screenHeight: height,
			});
			for (const language of LANGS) {
				const operationLabel = STRINGS.operationLabel[language];
				const templateLabel = STRINGS.templateSelectorLabel[language];
				const libraryText = STRINGS.editorTabTemplates[language];
				const libraryName = STRINGS.templateLibraryTabLabel[language];
				const dataTabText = STRINGS.editorTabData[language];
				const fieldsText = STRINGS.operationInputReference[language];
				const fieldsHelp = STRINGS.operationInputReferenceTitle[language];
				const finalRenderLabel = STRINGS.renderBtn[language];
				await browser!.evaluate(`(() => {
					const language = document.getElementById('lang');
					language.value = ${JSON.stringify(language)};
					language.dispatchEvent(new Event('change', { bubbles: true }));
				})()`);
				const layout = await waitFor(async () => await browser!.evaluate(`(() => {
					const bySelector = (selector) => document.querySelector(selector);
					const operation = bySelector('.operation-workspace');
					const template = bySelector('.template-selector-field');
					const tabs = bySelector('.editor-tabs');
					const libraryTab = bySelector('#editorTabTemplates');
					const dataTab = bySelector('#editorTabData');
					const capabilityFields = bySelector('#operationInputReference summary');
					const finalRender = bySelector('#render');
					const operationControl = operation?.querySelector('.dd');
					const templateControl = template?.querySelector('.dd');
					if (!operation || !template
						|| !tabs
						|| !libraryTab
						|| !dataTab
						|| !capabilityFields
						|| !finalRender
						|| !operationControl
						|| !templateControl
						|| operation.querySelector('.operation-workspace__label')?.textContent.trim() !== ${JSON.stringify(operationLabel)}
						|| template.querySelector('.template-selector-label')?.textContent.trim() !== ${JSON.stringify(templateLabel)}
						|| libraryTab.textContent.trim() !== ${JSON.stringify(libraryText)}
						|| libraryTab.getAttribute('aria-label') !== ${JSON.stringify(libraryName)}
						|| libraryTab.title !== ${JSON.stringify(libraryName)}
						|| dataTab.textContent.trim() !== ${JSON.stringify(dataTabText)}
						|| capabilityFields.textContent.trim() !== ${JSON.stringify(fieldsText)}
						|| capabilityFields.title !== ${JSON.stringify(fieldsHelp)}
						|| finalRender.getAttribute('aria-label') !== ${JSON.stringify(finalRenderLabel)}
						|| finalRender.title !== ${JSON.stringify(finalRenderLabel)}) return null;
					const rect = (element) => {
						const box = element.getBoundingClientRect();
						return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height };
					};
					const boxes = {
						headingIcon: rect(bySelector('.panel-icon')),
						headingTitle: rect(bySelector('#editorTitle')),
						operationLabel: rect(operation.querySelector('.operation-workspace__label')),
						operationControl: rect(operationControl),
						templateLabel: rect(template.querySelector('.template-selector-label')),
						templateControl: rect(templateControl),
						tabs: rect(tabs),
						render: rect(document.getElementById('render')),
					};
					const tabItems = [...tabs.querySelectorAll('[role="tab"]')];
					const tabsFit = tabItems.length === 6 && tabItems.every((tab) => {
						const tabBox = rect(tab);
						return tabBox.left >= boxes.tabs.left - 1 && tabBox.right <= boxes.tabs.right + 1
							&& tabBox.top >= boxes.tabs.top - 1 && tabBox.bottom <= boxes.tabs.bottom + 1;
					});
					const separated = (left, right) => left.right <= right.left + 1 || right.right <= left.left + 1
						|| left.bottom <= right.top + 1 || right.bottom <= left.top + 1;
					const names = Object.keys(boxes);
					const pairwiseSeparate = names.every((name, index) => names.slice(index + 1).every((other) => separated(boxes[name], boxes[other])));
					const toolbar = rect(bySelector('.editor-panel-head'));
					const inToolbar = Object.values(boxes).every((box) => box.width > 0 && box.height > 0
						&& box.left >= toolbar.left - 1 && box.right <= toolbar.right + 1
						&& box.top >= toolbar.top - 1 && box.bottom <= toolbar.bottom + 1);
					const operationValue = operationControl.querySelector('.dd-value');
					const operationControlReadable = operationValue !== null && operationValue.clientWidth > 0
						&& operationValue.scrollWidth <= operationValue.clientWidth + 1;
					const templateValue = templateControl.querySelector('.dd-value');
					const templateControlReadable = templateValue !== null && templateValue.clientWidth > 0
						&& templateValue.scrollWidth <= templateValue.clientWidth + 1;
					return { boxes, pairwiseSeparate, inToolbar, tabsFit, operationControlReadable,
						templateControlReadable,
						labels: { templateLabel: template.querySelector('.template-selector-label').textContent.trim(), libraryText: libraryTab.textContent.trim(), libraryName: libraryTab.getAttribute('aria-label'), dataTabText: dataTab.textContent.trim(), fieldsText: capabilityFields.textContent.trim(), fieldsHelp: capabilityFields.title, finalRenderLabel: finalRender.getAttribute('aria-label') } };
				})()`) as {
					pairwiseSeparate: boolean;
					inToolbar: boolean;
					tabsFit: boolean;
					operationControlReadable: boolean;
					templateControlReadable: boolean;
					labels: { templateLabel: string; libraryText: string; libraryName: string | null; dataTabText: string; fieldsText: string; fieldsHelp: string; finalRenderLabel: string | null };
				} | null, 5000);
				expect(layout).toMatchObject({ pairwiseSeparate: true, inToolbar: true });
				expect(layout?.labels).toEqual({ templateLabel, libraryText, libraryName, dataTabText, fieldsText, fieldsHelp, finalRenderLabel });
				if (width <= 640) expect(layout, `${width} / ${language}`).toMatchObject({ tabsFit: true, operationControlReadable: true, templateControlReadable: true });
				const selection = await browser!.evaluate(selectionExpression);
				expect(selection).toEqual(initialSelection);
				states.push({ width, language, layout: layout! });
			}
		}
		const keyboard = await browser!.evaluate(`new Promise((resolve) => {
			const htmlTab = document.getElementById('editorTabHtml');
			htmlTab.focus();
			const keydown = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true });
			document.querySelector('.editor-tabs').dispatchEvent(keydown);
			requestAnimationFrame(() => resolve({
				focusedTab: document.activeElement?.id,
				selected: document.getElementById('editorTabStyles').getAttribute('aria-selected'),
			}));
		})`) as { focusedTab: string; selected: string };
		expect(keyboard).toEqual({ focusedTab: 'editorTabStyles', selected: 'true' });
		expect(states).toHaveLength(viewports.length * LANGS.length);
		await browser!.evaluate("localStorage.removeItem('yampdf-lang')");
	}, 120_000);

	for (const [width, height, size] of [
		[1440, 900, ['74mm', '52mm']],
		[1280, 640, ['60mm', '40mm']],
		[390, 844, ['50mm', '30mm']],
	] as const) {
		test(`${width}px template/data studio is operable and preserves real measurements and language images`, async () => {
			const result = await exerciseBrowserViewport(width, height, [...size]);
			const requiredState = {
				viewport: [width, height],
				editorTabPersists: true,
				editorTabsKeyboard: true,
				sixTabsPresent: true,
				removedDeliverySurfacesAbsent: true,
				exportControlsMirrorSession: true,
				statusInFooter: true,
				footerStatusBesideHealth: true,
				progressIsOverlay: true,
				alignedWorkbenchHeaders: true,
				viewerToolbarStable: true,
				measurementRailCollapsed: true,
				measurementControlAccessible: true,
				measurementRailTransition: true,
				measurementRailNoOverlap: true,
				measurementRailInFlow: true,
				measurementRailReachable: true,
				measurementRailScrollable: true,
				measurementRailFocusRetained: true,
				measurementRailWidthRestored: true,
				measurementRailRepeatedStable: true,
				formatStatusSeparated: true,
				thickLoadingPerimeter: true,
				loadingPerimeterStable: true,
				viewerGuideLinesRemoved: true,
				headerControlsUnified: true,
				panelsUnframed: true,
				headerScrimLegible: true,
				preferenceControlsUseSharedSurface: true,
				panelsDoNotOverlap: true,
				proofingSurfaceDistinct: true,
				footerStatusStable: true,
				viewerStatusStable: true,
				interactionTransitions: true,
				runtimeControlVisible: true,
				projectionEditorsVisible: true,
				invalidProjectionBlocksDraft: true,
				customBrowserDraftBlocked: true,
				bundledBrowserProjectionAutoRuns: true,
				serverProjectionExplicit: true,
				sdkLanguageMenusReady: true,
				styleLanguageMenuReady: true,
				editorLanguagePaths: ['html5', 'css3', 'css3', 'sass', 'less', 'sass'].map((name) => `/assets/languages/${name}.svg`),
				editorLanguageImagesUnfiltered: true,
				flagIconsNative: true,
				noPageOverflow: true,
				templateActualFirst: 'Actual',
				templateFits: true,
				templateGalleryCount: BUILTIN_TEMPLATE_IDS.length,
				templateGalleryImageFloor: true,
				templateGalleryUniqueVisuals: true,
				templateGalleryPreservesAspectRatio: true,
				templateGalleryRenderable: true,
				templateLibraryVisible: true,
				templateToolbarUnderPressure: true,
				templateDirtyVisible: false,
				templateDirtyNoShift: true,
				templateModalComplete: true,
				templateSnapshotRestored: true,
				templateActionsReachable: true,
				templateCollision: true,
				templateImportApplied: true,
				templateDeleteWorked: true,
				dataActualFirst: 'Undefined',
				dataUndefinedName: true,
				dataLibraryComplete: true,
				dataManagerAdjacent: true,
				dataAllForUndefined: true,
				dataFilteredToTemplate: true,
				dataPreviewReadable: true,
				dataPreviewHasSyntax: true,
				dataSavedSelection: true,
				dataFits: true,
				modalProjectionEditorsStacked: true,
				modalSyntaxOverlays: true,
				modalJsonHasSyntax: true,
				modalProjectionHasSyntax: true,
				dataExpansion: { expanded: true, restored: true },
				projectionExpansion: { expanded: true, restored: true },
				dataActionsReachable: true,
				modalActionsConsistent: true,
				modalScrollsIsolated: true,
				dataCollision: true,
				dataImportApplied: true,
				dataDeleteWorked: true,
				mediaAssigned: true,
				finalExportReady: true,
				finalExportBytesValid: true,
				projectionFailureExportReady: true,
				projectionFailurePreservesFinal: true,
				projectionFailureRequest: { sequence: 2, status: 504, code: 'RUNTIME_TIMEOUT' },
				projectionStaleResponseIgnored: true,
				draftMatchesFinal: true,
			};
			for (const [key, expected] of Object.entries(requiredState)) {
				const message = key.startsWith('measurementRail')
					? `${key}: ${JSON.stringify((result as { measurementRailGeometry: unknown }).measurementRailGeometry)}`
					: key === 'alignedWorkbenchHeaders'
						? `${key}: ${JSON.stringify((result as { workbenchHeaderGeometry: unknown }).workbenchHeaderGeometry)}`
						: key === 'viewerToolbarStable'
							? `${key}: ${JSON.stringify((result as { workbenchHeaderGeometry: unknown; toolbarFontGeometry: unknown }).toolbarFontGeometry)}`
						: key === 'templateLibraryVisible'
							? `${key}: ${JSON.stringify((result as { templateLibraryGeometry: unknown }).templateLibraryGeometry)}`
							: key === 'templateToolbarUnderPressure'
								? `${key}: ${JSON.stringify((result as { templatePressureGeometry: unknown }).templatePressureGeometry)}`
								: key;
				expect((result as Record<string, unknown>)[key], message).toEqual(expected);
			}
			expect((result as { nonWhite: number }).nonWhite).toBeGreaterThan(0);
			expect((result as { zoomResponseMs: number }).zoomResponseMs).toBeLessThan(100);
			expect(result).toMatchObject({
				zoomCanvasStable: true,
				zoomGeometryImmediate: true,
				frameStable: true,
				repeatedFitNonBlank: true,
				zoomMaxBounded: true,
				zoomMinBounded: true,
				pageHeightMode: true,
				allPagesMode: true,
				widthMode: true,
				zoomBoundsNonBlank: true,
			});
			expect((result as { statusStates: string[] }).statusStates).toEqual(expect.arrayContaining(['busy', 'error', 'idle', 'ok']));
			expect((result as { progressStates: string[] }).progressStates).toEqual(expect.arrayContaining(['busy', 'error', 'idle', 'ok']));
			expect((result as { editorTabAnimation: string }).editorTabAnimation).not.toBe('0s');
			expect((result as { editorPanelAnimation: string }).editorPanelAnimation).toContain('editor-view-in');
			await browser!.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
			const reducedMotionSafe = await browser!.evaluate(`(() => ['.editor-tabs button', '.template-operations__chip', '.viewer-progress-border'].every((selector) => {
				const style = getComputedStyle(document.querySelector(selector));
				return Number.parseFloat(style.animationDuration) <= .001 && Number.parseFloat(style.transitionDuration) <= .001
					&& style.animationDelay.split(',').every((delay) => Number.parseFloat(delay) === 0);
			}))()`);
			const reducedMotionMeasurement = await browser!.evaluate(`(async () => {
				const body = document.querySelector('.result-body');
				const rail = document.getElementById('measurementRail');
				const command = document.getElementById('measurementRailToggle');
				const viewer = document.querySelector('.viewer-workspace');
				const baselineWidth = viewer.getBoundingClientRect().width;
				const settleLayout = async (predicate) => {
					let previousWidth = null;
					let stableFrames = 0;
					for (let frame = 0; frame < 60; frame++) {
						await new Promise((resolve) => requestAnimationFrame(resolve));
						const width = viewer.getBoundingClientRect().width;
						if (predicate(width) && previousWidth !== null && Math.abs(width - previousWidth) < 0.1) stableFrames++;
						else stableFrames = 0;
						previousWidth = width;
						if (stableFrames >= 2) return width;
					}
					return viewer.getBoundingClientRect().width;
				};
				command.focus({ preventScroll: true });
				command.click();
				const expandedWidth = await settleLayout((width) => body.dataset.measurementRail === 'expanded'
					&& command.getAttribute('aria-expanded') === 'true'
					&& rail.getAttribute('aria-hidden') === 'false'
					&& (innerWidth <= 640 || width < baselineWidth + 0.1));
				const expandedFocus = document.activeElement === command;
				command.click();
				const restoredWidth = await settleLayout((width) => body.dataset.measurementRail === 'collapsed'
					&& command.getAttribute('aria-expanded') === 'false'
					&& rail.getAttribute('aria-hidden') === 'true'
					&& Math.abs(width - baselineWidth) <= 1);
				return {
					transitionSafe: [body, rail, command].every((element) => {
						const style = getComputedStyle(element);
						return style.transitionDuration.split(',').every((duration) => Number.parseFloat(duration) <= .001)
							&& style.transitionDelay.split(',').every((delay) => Number.parseFloat(delay) === 0);
					}),
					focusRetained: expandedFocus && document.activeElement === command,
					stateRestored: body.dataset.measurementRail === 'collapsed'
						&& command.getAttribute('aria-expanded') === 'false'
						&& rail.getAttribute('aria-hidden') === 'true',
					widthRestored: Math.abs(restoredWidth - baselineWidth) <= 1,
					baselineWidth,
					expandedWidth,
					restoredWidth,
				};
			})()`);
			await browser!.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
			expect(reducedMotionSafe).toBe(true);
			expect(reducedMotionMeasurement).toMatchObject({
				transitionSafe: true,
				focusRetained: true,
				stateRestored: true,
				widthRestored: true,
			});
			const measurementThemeFocus = await browser!.evaluate(`(() => {
				const root = document.documentElement;
				const originalTheme = root.dataset.theme;
				const command = document.getElementById('measurementRailToggle');
				const results = {};
				for (const theme of ['brand', 'light', 'dark']) {
					root.dataset.theme = theme;
					command.focus({ preventScroll: true });
					command.click();
					const expandedFocus = document.activeElement === command;
					command.click();
					results[theme] = expandedFocus && document.activeElement === command
						&& command.getAttribute('aria-expanded') === 'false';
				}
				root.dataset.theme = originalTheme;
				return results;
			})()`);
			expect(measurementThemeFocus).toEqual({ brand: true, light: true, dark: true });
			const themeStateStyles = (result as { themeStateStyles: Record<string, Record<string, { badgeColor: string; progressOpacity: string; progressAnimation: string }>> }).themeStateStyles;
			for (const theme of ['brand', 'light', 'dark']) {
				expect(themeStateStyles[theme]).toHaveProperty('idle');
				for (const kind of ['idle', 'busy', 'ok', 'error']) {
					expect(themeStateStyles[theme]![kind]!.badgeColor).not.toBe('');
				}
			expect(Number(themeStateStyles[theme]!.idle!.progressOpacity)).toBe(0);
			expect(Number(themeStateStyles[theme]!.busy!.progressOpacity)).toBe(1);
			expect(Number(themeStateStyles[theme]!.ok!.progressOpacity)).toBeCloseTo(.42, 2);
			expect(Number(themeStateStyles[theme]!.error!.progressOpacity)).toBeCloseTo(.9, 2);
			expect(themeStateStyles[theme]!.busy!.progressAnimation).toContain('viewer-border-progress');
			}
			const box = (result as { inspect: { boxesMm: { w: number; h: number }[] } }).inspect.boxesMm[0]!;
			const expectedWidth = Number.parseFloat(size[0]);
			const expectedHeight = Number.parseFloat(size[1]);
			expect(Math.abs(box.w - expectedWidth), JSON.stringify((result as { finalDocumentDiagnostic: unknown }).finalDocumentDiagnostic)).toBeLessThan(0.5);
			expect(Math.abs(box.h - expectedHeight)).toBeLessThan(0.5);
			expect((result as { draftLabel: string }).draftLabel).toMatch(/Previous final|Generación final anterior/);
		}, 120000);
	}

	test('short desktop viewport scrolls instead of collapsing the Preact workspace', async () => {
		await navigateBrowser(1024, 180);
		const result = await browser!.evaluate(`(() => {
			const workspace = document.querySelector('.workspace').getBoundingClientRect();
			const shell = document.querySelector('.app-shell').getBoundingClientRect();
			const appBarStyle = getComputedStyle(document.querySelector('.app-bar'));
			const bodyStyle = getComputedStyle(document.body);
			return {
				workspaceHeight: workspace.height,
				scrollHeight: document.documentElement.scrollHeight,
				viewportHeight: innerHeight,
				bodyOverflowY: bodyStyle.overflowY,
				appBarPosition: appBarStyle.position,
				shellHeight: shell.height,
				footerVisible: document.querySelector('.app-footer').getBoundingClientRect().top >= workspace.bottom,
				contentHeight: document.querySelector('.app-bar').offsetHeight + workspace.height + document.querySelector('.app-footer').offsetHeight,
				stylesheetLoaded: [...document.styleSheets].some((sheet) => sheet.href?.endsWith('/style.css') && sheet.cssRules.length > 0),
			};
		})()`);
		expect(result).toMatchObject({
			bodyOverflowY: 'auto',
			appBarPosition: 'relative',
			stylesheetLoaded: true,
		});
		expect((result as { workspaceHeight: number }).workspaceHeight).toBeGreaterThanOrEqual(480);
		expect((result as { workspaceHeight: number }).workspaceHeight).toBeLessThanOrEqual(482);
		expect((result as { scrollHeight: number; viewportHeight: number }).scrollHeight).toBeGreaterThan((result as { viewportHeight: number }).viewportHeight);
		const geometry = result as { footerVisible: boolean; shellHeight: number; contentHeight: number };
		expect(geometry.footerVisible).toBe(true);
		expect(geometry.shellHeight).toBeGreaterThanOrEqual(geometry.contentHeight);
	}, 30000);
});
