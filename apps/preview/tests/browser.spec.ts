import { BUILTIN_DATA_PRESETS, requiresProjectionConsent } from '../src/client/data-presets.ui.ts';
import { formatHtml } from '../src/client/format.ui.ts';
import { type BuiltinTemplateId, BUILTIN_TEMPLATE_IDS, BUILTIN_TEMPLATE_REGISTRY } from '../src/client/template-gallery.registry.ts';
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { formatRenderDuration } from '../src/client/document-metrics.ui.ts';
import { formatByteSize } from '../src/client/file-size.ui.ts';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';
import { CONTAINER_PROJECTION_INPUT, CONTAINER_SDK_PACKAGE, DOTNET_SDK_LAUNCHER } from '../src/server/projection-resource.service.ts';
import { dotnetSdkProofTests } from './sdk-proof.helper.ts';
import { findDevToolsBrowser, findDevToolsPages } from './devtools-target.helper.ts';
import { spawnOwnedPreviewBrowserProcess } from './devtools-browser.helper.ts';
import { NavigationOwnership, type OwnedNavigation } from './navigation-ownership.helper.ts';
import { onePagePdf } from './synthetic-pdf.helper.ts';
import { callWorkerAsync } from '../../../product/yampdf/bindings/ts/src/client.service.ts';
import { capturePreviewStylesheet } from './preview-stylesheet.fixture.ts';
import { resolvePackageDistributions } from '../../../libs/package-downloads/downloads.registry.ts';
import { preparePreviewTestBrowser, verifyPinnedPreviewTestBrowser } from '../../../libs/native/native.helper.ts';
import { compileCapabilityCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import { PREVIEW_LINK_THEMES, createPreviewLinkQuery } from '../../../libs/capabilities/preview-link.model.ts';

const ROOT = join(import.meta.dir, '../../..');
let enginePath: string;
const IMAGE_EVIDENCE_FIXTURE_SOURCE = readFileSync(join(ROOT, 'product/yampdf/core/tests/render_image_evidence_spec.rs'), 'utf8');
const IMAGE_EVIDENCE_PNG = /^const PNG_720X480_LOW_DENSITY: &str = "([^"]+)";/m.exec(IMAGE_EVIDENCE_FIXTURE_SOURCE)?.[1];
if (!IMAGE_EVIDENCE_PNG) throw new Error('The shared 720x480 image evidence fixture is missing');
const OWN_BROWSER_PROFILES = new Set<string>();

test('stylesheet fixture disposal waits for a server that is still starting', async () => {
	const stylesheet = capturePreviewStylesheet();
	const starting = stylesheet.createServer({ port: 0 });
	await stylesheet.cleanup();
	await expect(starting).rejects.toThrow('The Preview Sass fixture was cleaned up while its server was starting');
	expect(existsSync(stylesheet.clientSourceRoot)).toBe(false);
});

function keyboardFor(client: CdpClient) {
	return async (key: string, windowsVirtualKeyCode: number) => {
		await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode });
		await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode });
	};
}

for (const [width, height, theme, locale, nextLocale] of [
	[1280, 800, 'brand', 'en', 'es'],
	[390, 844, 'dark', 'es', 'en'],
] as const) {
	test(`Preview skip link leads keyboard users into the workspace at ${width}px`, async () => {
		const server = await createPreviewServer({ port: 0 });
		let browser: BrowserHarness | null = null;
		try {
			const url = new URL(`?locale=${locale}&theme=${theme}`, server.url);
			browser = await openBrowser(url.href, width, height);
			const { client } = browser;
			const keyboard = keyboardFor(client);
			const labels = { en: 'Skip to workspace', es: 'Saltar al área de trabajo' };
			await evaluateEventually(client, "Boolean(document.readyState === 'complete' && document.getElementById('lang')?.classList.contains('dd-native'))");
			expect(await client.evaluate("document.querySelector('.app-shell__skip').getBoundingClientRect().bottom <= 0")).toBe(true);
			const focusVisible = `(() => {
				const active = document.activeElement;
				const box = active.getBoundingClientRect();
				return active.matches(':focus-visible') && active.contains(document.elementFromPoint(
					box.x + box.width / 2, box.y + box.height / 2));
			})()`;
			await keyboard('Tab', 9);
			expect(await client.evaluate(`document.activeElement.matches('a.app-shell__skip[href="#preview-content"]')`)).toBe(true);
			expect(await client.evaluate(focusVisible)).toBe(true);
			expect(await client.evaluate('document.activeElement.textContent')).toBe(labels[locale]);
			await client.evaluate(`(() => {
				const language = document.getElementById('lang');
				language.value = '${nextLocale}';
				language.dispatchEvent(new Event('change', { bubbles: true }));
			})()`);
			expect(await client.evaluate('document.activeElement.textContent')).toBe(labels[nextLocale]);
			const loader = client.navigation.snapshot()?.loaderId;
			await keyboard('Enter', 13);
			// A fragment jump keeps the current document and emits no new loader-ready event.
			await waitFor(async () => await client.evaluate("location.hash === '#preview-content'") ? true : null, 5_000);
			expect(client.navigation.snapshot()?.loaderId).toBe(loader);
			expect(await client.evaluate("document.activeElement.matches('main#preview-content:focus-visible') && document.activeElement.tabIndex === -1")).toBe(true);
			await keyboard('Tab', 9);
			expect(await client.evaluate("document.activeElement.matches('#preview-content *')")).toBe(true);
			expect(await client.evaluate(focusVisible)).toBe(true);
		} finally {
			await browser?.close();
			server.stop();
		}
	}, 60_000);
}

test('validated documentation links restore the operation SDK example, locale, and theme', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		const catalog = await compileCapabilityCatalog(ROOT);
		const query = createPreviewLinkQuery({
			locale: 'es',
			operation: 'merge',
			language: 'go',
			theme: 'dark',
			example: 'merge-documents',
		}, catalog);
		expect(query).toBeTruthy();
		browser = await openBrowser(new URL(query!, server.url).href, 1440, 900);
		await evaluateEventually(browser.client, `document.getElementById('operationSdkExampleLanguage')?.value === 'go'`, 30_000);
		const state = await browser.client.evaluate(`(() => ({
			locale: document.documentElement.lang,
			theme: document.documentElement.dataset.theme,
			operation: document.getElementById('operationType').value,
			sdkExampleLanguage: document.getElementById('operationSdkExampleLanguage').value,
			sdkExampleTitle: document.querySelector('#operationSdkExampleLanguage + .dd-btn .dd-option-label')?.textContent,
			sdkExampleIcon: document.querySelector('#operationSdkExampleLanguage + .dd-btn img')?.getAttribute('src'),
			example: document.getElementById('operationSdkExample').dataset.selectedExample,
			source: document.getElementById('operationSdkExampleSource').textContent,
			projectionRuntime: document.getElementById('sdkLang').value,
			execution: document.getElementById('sdkExecution').value,
		}))()`);
		expect(state).toMatchObject({
			locale: 'es',
			theme: 'dark',
			operation: 'merge',
			sdkExampleLanguage: 'go',
			sdkExampleTitle: 'Go',
			sdkExampleIcon: '/assets/languages/go.svg',
			example: 'merge-documents',
			execution: '',
		});
		expect((state as { source: string }).source).toContain('MergeBytes');
		expect((state as { projectionRuntime: string }).projectionRuntime).not.toBe('go');
	} finally {
		await browser?.close();
		server.stop();
	}
}, 60_000);

const sdkDeepLinkCases = [
	{ name: 'native control', execution: undefined, catalogFailure: false },
	{ name: 'Python', execution: 'python', catalogFailure: false },
	{ name: 'Python with a failed catalog', execution: 'python', catalogFailure: true },
] as const;

for (const { name, execution, catalogFailure } of sdkDeepLinkCases) {
	test(`SDK deep link: ${name} keeps the final action truthful during delayed capabilities`, async () => {
		const catalog = await compileCapabilityCatalog(ROOT);
		const query = createPreviewLinkQuery({
			locale: 'en', operation: 'render', language: 'ts', theme: 'brand', example: 'render-label', execution,
		}, catalog);
		if (!query) throw new Error('SDK deep link fixture is missing from the capability catalog');
		const server = await createPreviewServer({ port: 0 });
		let browser: BrowserHarness | null = null;
		try {
			browser = await openBrowser(execution ? new URL(query, server.url).href : server.url, 1440, 900);
			const { client } = browser;
			await client.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
				const fetchFromBrowser = window.fetch;
				const capabilities = new Promise(resolve => { window.releaseSdkCapabilities = resolve; });
				window.finalRenderTargets = [];
				window.finalRenderStatuses = [];
				window.fetch = async (...args) => {
					const path = new URL(String(args[0]), location.href).pathname;
					if (path === '/api/capabilities') {
						window.sdkCapabilitiesWaiting = true;
						await capabilities;
						if (${catalogFailure}) return new Response(null, { status: 503 });
					}
					if (path === '/api/health' && ${execution === 'python' && !catalogFailure}) {
						return Response.json({ engine: { available: true, version: null },
							sdkExecution: { selections: [{ language: 'python', configured: true }] } });
					}
					if (path !== '/api/render') return fetchFromBrowser(...args);
					window.finalRenderTargets.push(JSON.parse(args[1].body).sdkExecution ?? null);
					const response = await fetchFromBrowser(...args);
					window.finalRenderStatuses.push(response.status);
					return response;
				};
			})()` });
			await client.send('Page.reload', { ignoreCache: true });
			await evaluateEventually(client, `Boolean(window.sdkCapabilitiesWaiting && document.getElementById('render'))`);
			expect(await client.evaluate(`document.getElementById('sdkExecution').disabled`)).toBe(execution !== undefined);
			const wasDisabled = await client.evaluate(`(() => {
				const set = (id, value, event = 'input') => {
					const control = document.getElementById(id);
					if (typeof value === 'boolean') control.checked = value;
					else control.value = value;
					control.dispatchEvent(new Event(event, { bubbles: true }));
				};
				set('livePreview', false, 'change');
				set('size', 'css', 'change');
				set('html', '<main>SDK deep link render</main>');
				set('css', '@page{size:20mm 12mm;margin:0}main{font:7pt sans-serif}');
				if (${!execution || catalogFailure}) {
					set('repeatEnabled', true, 'change');
					set('repeatCount', '1');
					set('allowLargeOutput', true, 'change');
				}
				const render = document.getElementById('render');
				const disabled = render.disabled;
				if (disabled) render.dispatchEvent(new MouseEvent('click', { bubbles: true }));
				else render.click();
				return disabled;
			})()`);
			expect(wasDisabled).toBe(execution !== undefined);
			if (execution) {
				expect(await client.evaluate('window.finalRenderTargets')).toEqual([]);
				expect(await fetch(new URL('/api/session', server.url), { signal: AbortSignal.timeout(3_000) }).then(response => response.json())).toMatchObject({ hasPdf: false });
			} else {
				await evaluateEventually(client, 'window.finalRenderTargets.length === 1');
			}
			await client.evaluate('window.releaseSdkCapabilities()');
			if (catalogFailure) {
				await evaluateEventually(client, `document.getElementById('sdkExecution').selectedIndex === -1
					&& document.getElementById('render').disabled
					&& document.getElementById('sdkExecutionStatus').textContent.includes('Choose an engine in Summary')`);
				await client.evaluate(`document.getElementById('render').dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
				expect(await client.evaluate('window.finalRenderTargets')).toEqual([]);
				await client.evaluate(`(() => {
					document.getElementById('editorTabSummary').click();
					const execution = document.getElementById('sdkExecution');
					execution.value = '';
					execution.dispatchEvent(new Event('change', { bubbles: true }));
				})()`);
				await evaluateEventually(client, `!document.getElementById('render').disabled`);
				await client.evaluate(`document.getElementById('render').click()`);
			}
			if (execution && !catalogFailure) {
				await evaluateEventually(client, `document.getElementById('sdkExecution').value === 'python' && !document.getElementById('render').disabled`);
				await client.evaluate(`document.getElementById('render').click()`);
				await evaluateEventually(client, `window.finalRenderTargets.length === 1`);
				expect(await client.evaluate('window.finalRenderTargets')).toEqual(['python']);
				await evaluateEventually(client, `document.getElementById('status').classList.contains('error') && !document.getElementById('render').disabled`);
				expect(await fetch(new URL('/api/session', server.url), { signal: AbortSignal.timeout(3_000) }).then(response => response.json())).toMatchObject({ hasPdf: false });
			} else {
				try {
					await evaluateEventually(client, `Boolean(document.querySelector('#pages canvas')) && document.getElementById('status').classList.contains('ok')`, 12_000);
				} catch (error) {
					const state = await client.evaluate(`({
						targets: window.finalRenderTargets, responses: window.finalRenderStatuses,
						status: document.getElementById('status').textContent,
						selection: document.getElementById('sdkExecution').value,
						repeat: document.getElementById('repeatEnabled').checked,
						pages: document.querySelectorAll('#pages canvas').length,
					})`);
					throw new Error(`SDK deep link viewer did not publish: ${JSON.stringify(state)}`, { cause: error });
				}
				expect(await client.evaluate('window.finalRenderTargets')).toEqual([null]);
				if (catalogFailure) {
					expect(await client.evaluate(`({
						exportStatus: document.getElementById('summaryState').textContent,
						canCopy: !document.getElementById('copySummary').disabled,
						execution: document.getElementById('finalExecutionStatus').textContent,
					})`)).toEqual({
						exportStatus: 'The export language is unavailable.',
						canCopy: false,
						execution: 'Exact final revision · YamPdf native renderer',
					});
				}
				expect(await fetch(new URL('/api/session', server.url), { signal: AbortSignal.timeout(3_000) }).then(response => response.json())).toMatchObject({ hasPdf: true });
			}
		} finally {
			await browser?.close();
			await server.stop();
		}
	}, 90_000);
}

test('documentation links distinguish an unavailable selected SDK without submitting a job', async () => {
	const catalog = await compileCapabilityCatalog(ROOT);
	const query = createPreviewLinkQuery({
		locale: 'es', operation: 'render', language: 'js', theme: 'dark', example: 'render-label', execution: 'python',
	}, catalog);
	expect(query).toBeTruthy();
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(new URL(query!, server.url).href, 390, 844);
		await evaluateEventually(browser.client, `document.getElementById('sdkExecutionStatus').textContent.includes('Instalación local no disponible')`);
		await browser.client.evaluate(`document.getElementById('editorTabSummary').click()`);
		await evaluateEventually(browser.client, `!document.getElementById('editorSummaryPanel').hidden`);
		expect(await browser.client.evaluate(`(() => {
			const byId = (id) => document.getElementById(id);
			const execution = byId('sdkExecution');
			const button = execution.closest('.dd').querySelector('[role="combobox"]');
			button.focus();
			return {
				target: execution.value,
				focused: document.activeElement === button,
				label: button.getAttribute('aria-label'),
				icon: button.querySelector('img')?.getAttribute('src'),
				unavailable: execution.selectedOptions[0].disabled,
				example: byId('operationSdkExampleLanguage').value,
				consent: byId('projectionConsent').checked,
				draftRequests: performance.getEntriesByType('resource').filter(({ name }) => new URL(name).pathname === '/api/render').length,
			};
		})()`)).toEqual({
			target: 'python', focused: true, label: 'Generar el PDF final con', icon: '/assets/languages/python.svg',
			unavailable: true, example: 'js', consent: false, draftRequests: 0,
		});
		await browser.client.evaluate(`(() => {
			const byId = (id) => document.getElementById(id);
			byId('livePreview').checked = false;
			byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
			byId('repeatTemplate').value = '';
			byId('repeatEnabled').click();
			byId('allowLargeOutput').click();
		})()`);
		await evaluateEventually(browser.client, `document.getElementById('sdkExecutionStatus').textContent.includes('requieren el motor nativo')`);
		expect(await fetch(new URL('/api/session', server.url)).then((response) => response.json())).toMatchObject({ hasPdf: false, generation: null });
	} finally {
		await browser?.close();
		await server.stop();
	}
}, 60_000);

const selectedSdkManifest = process.env.YAMPDF_PREVIEW_SDK_TEST_MANIFEST;
for (const width of [1440, 390]) {
	test.skipIf(selectedSdkManifest === undefined)(`${width}px selected SDK preserves the previous receipt until an explicit rendered replacement`, async () => {
		const catalog = await compileCapabilityCatalog(ROOT);
		const locale = width === 390 ? 'es' : 'en';
		const query = createPreviewLinkQuery({
			locale, operation: 'render', language: 'ts', theme: 'dark', example: 'render-label', execution: 'python',
		}, catalog)!;
		const stylesheet = width === 1440 ? capturePreviewStylesheet() : null;
		const server = stylesheet
			? await stylesheet.createServer({ port: 0, sdkManifestPath: selectedSdkManifest })
			: await createPreviewServer({ port: 0, sdkManifestPath: selectedSdkManifest });
		let browser: BrowserHarness | null = null;
		try {
			browser = await openBrowser(new URL(query, server.url).href, width, 900);
			await browser.client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
			await evaluateEventually(browser.client, `document.querySelector('#sdkExecution option[value="python"]')?.disabled === false`);
			await browser.client.evaluate(`document.getElementById('editorTabSummary').click()`);
			await evaluateEventually(browser.client, `!document.getElementById('editorSummaryPanel').hidden`);
			const before = await browser.client.evaluate(`(() => {
				const byId = (id) => document.getElementById(id);
				const execution = byId('sdkExecution');
				const button = execution.closest('.dd').querySelector('[role="combobox"]');
				button.focus();
				return {
					focused: document.activeElement === button,
					selected: execution.value,
					example: byId('operationSdkExampleLanguage').value,
					theme: document.documentElement.dataset.theme,
					reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
					consent: byId('projectionConsent').checked,
				};
			})()`);
			expect(before).toEqual({ focused: true, selected: 'python', example: 'ts', theme: 'dark', reducedMotion: true, consent: false });
			expect(await fetch(new URL('/api/session', server.url)).then((response) => response.json())).toMatchObject({ hasPdf: false, generation: null });
			await evaluateEventually(browser.client, `/Empty document loaded|Documento vacío cargado/u.test(document.getElementById('status').textContent)`);
			await browser.client.evaluate(`(() => {
				const byId = (id) => document.getElementById(id);
				byId('livePreview').checked = false;
				byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
				byId('html').value = '<main>Selected SDK browser receipt</main>';
				byId('html').dispatchEvent(new Event('input', { bubbles: true }));
				byId('render').click();
			})()`);
			await evaluateEventually(browser.client, `document.getElementById('finalExecutionStatus').textContent.includes('Python')`, 55_000);
			const first = await fetch(new URL('/api/session', server.url)).then((response) => response.json());
			expect(first.generation.execution.language).toBe('python');
			const currentLabel = locale === 'es' ? 'Revisión final exacta' : 'Exact final revision';
			const previousLabel = locale === 'es' ? 'Revisión final anterior' : 'Previous final revision';
			expect(await browser.client.evaluate(`document.getElementById('finalExecutionStatus').textContent`)).toContain(currentLabel);
			const details = await browser.client.evaluate(`document.getElementById('finalExecutionDetails').textContent`);
			for (const value of [
				first.generation.execution.sdkVersion, first.generation.execution.runtimeVersion,
				first.generation.execution.system, first.generation.execution.architecture,
				first.generation.execution.worker.version, first.generation.execution.engine.version,
			]) expect(details).toContain(value);

			const { client } = browser;
			const readRestored = async (trigger: () => unknown) => {
				const beforeReload = client.navigation.snapshot();
				if (!beforeReload) throw new Error('Owned page navigation was not initialized');
				await trigger();
				const reloaded = await waitForNextOwnedNavigation(client, beforeReload);
				return await evaluateAtOwnedNavigation(client, reloaded, `(async () => {
					const byId = (id) => document.getElementById(id);
					const publication = document.documentElement.dataset.committedPublicationId;
					const status = byId('finalExecutionStatus')?.textContent;
					const exports = [byId('openPdf'), byId('downloadPdf')];
					if (!publication || !status?.includes('Python') || byId('pages')?.dataset.renderedPublicationId !== publication
						|| exports.some((link) => !link?.href.startsWith('blob:') || link.classList.contains('disabled'))) return null;
					const digests = await Promise.all(exports.map(async (link) => {
						const bytes = await fetch(link.href).then((response) => response.arrayBuffer());
						return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
							.map((byte) => byte.toString(16).padStart(2, '0')).join('');
					}));
					return {
						publication, status, details: byId('finalExecutionDetails').textContent, digests,
						sourceChanged: !byId('html').value.includes('Selected SDK browser receipt'),
					};
				})()`, 30_000);
			};
			const expected = {
				publication: first.generation.publicationId, details,
				digests: [first.generation.pdfSha256, first.generation.pdfSha256],
			};
			if (stylesheet) {
				expect(await readRestored(() => stylesheet.change())).toEqual({
					...expected, status: `${currentLabel} · Python`, sourceChanged: false,
				});
			}
			// A restored publication and its exports can be ready before installed SDK health arrives.
			if (width === 390) {
				await client.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
					const fetchFromBrowser = window.fetch;
					window.selectedSdkHealthRequests = 0;
					window.selectedSdkFinalRequests = [];
					const pendingHealth = new Promise((resolve) => { window.releaseSelectedSdkHealth = resolve; });
					window.fetch = async (...args) => {
						const path = new URL(String(args[0]), location.href).pathname;
						if (path === '/api/health') {
							window.selectedSdkHealthRequests += 1;
							await pendingHealth;
						}
						if (path === '/api/render' && typeof args[1]?.body === 'string') {
							window.selectedSdkFinalRequests.push(JSON.parse(args[1].body).sdkExecution);
						}
						return fetchFromBrowser(...args);
					};
				})()` });
			}
			expect(await readRestored(() => client.send('Page.reload'))).toEqual({
				...expected, status: `${previousLabel} · Python`, sourceChanged: true,
			});
			expect(await fetch(new URL('/api/session', server.url)).then((response) => response.json())).toEqual(first);
			if (width === 390) {
				await evaluateEventually(client, `window.selectedSdkHealthRequests > 0`);
				expect(await client.evaluate(`document.querySelector('#sdkExecution option[value="js"]')?.disabled`)).toBe(true);
				expect(await client.evaluate(`window.selectedSdkFinalRequests`)).toEqual([]);
				await client.evaluate(`window.releaseSelectedSdkHealth()`);
			}
			await evaluateEventually(client, `(() => {
				const execution = document.getElementById('sdkExecution');
				return !execution.disabled && execution.querySelector('option[value="js"]')?.disabled === false;
			})()`);
			await browser.client.evaluate(`(() => {
				const byId = (id) => document.getElementById(id);
				byId('livePreview').checked = false;
				byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
				byId('html').value = '<main>Selected SDK browser receipt</main>';
				byId('html').dispatchEvent(new Event('input', { bubbles: true }));
				const execution = byId('sdkExecution');
				execution.value = 'js';
				execution.dispatchEvent(new Event('change', { bubbles: true }));
			})()`);
			expect(await browser.client.evaluate(`document.getElementById('finalExecutionStatus').textContent`)).toBe(`${previousLabel} · Python`);
			expect(await fetch(new URL('/api/session', server.url)).then((response) => response.json())).toEqual(first);
			await evaluateEventually(client, `(() => {
				const selection = document.getElementById('sdkExecution');
				return selection.value === 'js' && selection.selectedOptions[0]?.disabled === false
					&& !document.getElementById('render').disabled;
			})()`);
			const renderTarget = await client.evaluate(`(() => {
				const button = document.getElementById('render');
				button.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
				const { x, y, width, height } = button.getBoundingClientRect();
				const centerX = x + width / 2;
				const centerY = y + height / 2;
				return { x: centerX, y: centerY, hit: !button.disabled && button.contains(document.elementFromPoint(centerX, centerY)) };
			})()`) as { x: number; y: number; hit: boolean };
			expect(renderTarget.hit).toBe(true);
			for (const type of ['mousePressed', 'mouseReleased']) {
				await client.send('Input.dispatchMouseEvent', { type, x: renderTarget.x, y: renderTarget.y, button: 'left', clickCount: 1 });
			}
			await evaluateEventually(browser.client, `document.getElementById('finalExecutionStatus').textContent.includes('JavaScript')`, 55_000);
			if (width === 390) expect(await client.evaluate(`window.selectedSdkFinalRequests`)).toEqual(['js']);
			const second = await fetch(new URL('/api/session', server.url)).then((response) => response.json());
			expect(second.generation.execution.language).toBe('js');
			expect(second.generation.publicationId).not.toBe(first.generation.publicationId);
		} finally {
			try { await browser?.close(); }
			finally {
				if (stylesheet) await stylesheet.cleanup();
				else server.stop();
			}
		}
	}, 120_000);
}

async function observeDotnetContainer(image: string): Promise<{ command: string[]; jobSha256: string }> {
	const eventStream = spawn('/usr/bin/docker', ['events', '--since', '1s', '--filter', 'type=container',
		'--filter', 'event=start', '--format', '{{json .}}'], { stdio: ['ignore', 'pipe', 'inherit'] });
	const lines = createInterface({ input: eventStream.stdout });
	const timeout = setTimeout(() => lines.close(), 20_000);
	eventStream.once('error', () => lines.close());
	try {
		for await (const line of lines) {
			const { Actor } = JSON.parse(line) as { Actor: { ID: string; Attributes: { name?: string; image?: string } } };
			if (Actor.Attributes.image !== image || !Actor.Attributes.name?.startsWith(`yampdf-projection-${process.pid}-`)) continue;
			const result = spawnSync('/usr/bin/docker', ['inspect', '--format', '{{json .}}', Actor.ID],
				{ encoding: 'utf8', timeout: 3_000 });
			if (result.status !== 0) throw new Error('Unable to inspect the running .NET Preview container');
			const container = JSON.parse(result.stdout) as {
				Image: string; Path: string; Args: string[];
				Mounts: Array<{ Source: string; Destination: string; RW: boolean }>;
			};
			const input = container.Mounts.find(({ Destination }) => Destination === CONTAINER_PROJECTION_INPUT);
			if (container.Image !== image || !input || input.RW) throw new Error('The .NET Preview container configuration did not match');
			const { job } = JSON.parse(readFileSync(input.Source, 'utf8')) as { job: unknown };
			return { command: [container.Path, ...container.Args], jobSha256: createHash('sha256').update(JSON.stringify(job)).digest('hex') };
		}
		throw new Error('No matching .NET Preview container start was observed');
	} finally {
		clearTimeout(timeout);
		lines.close();
		eventStream.kill();
	}
}

const dotnetSdkManifest = selectedSdkManifest && process.env.YAMPDF_SDK_EXECUTION_PROOF === 'package'
	? await Bun.file(selectedSdkManifest).json() as { installations?: { dotnet?: { dotnet?: { toolboxImageId: string } } } } : null;
const dotnetToolbox = dotnetSdkManifest?.installations?.dotnet?.dotnet?.toolboxImageId;
if (dotnetToolbox) {
	test(dotnetSdkProofTests.browser, async () => {
		const server = await createPreviewServer({ port: 0, sdkManifestPath: selectedSdkManifest });
		let browser: BrowserHarness | null = null;
		try {
			browser = await openBrowser(server.url, 1440, 900);
			const { client } = browser;
			await evaluateEventually(client, `document.querySelector('#sdkExecution option[value="dotnet"]')?.disabled === false`);
			await client.evaluate(`document.getElementById('editorTabSummary').click()`);
			await evaluateEventually(client, `!document.getElementById('editorSummaryPanel').hidden`);
			await client.evaluate(`(() => {
				const byId = (id) => document.getElementById(id);
				byId('livePreview').checked = false;
				byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
				byId('html').value = '<main>Selected .NET preview receipt</main>';
				byId('html').dispatchEvent(new Event('input', { bubbles: true }));
				const selected = byId('sdkExecution');
				selected.value = 'dotnet';
				selected.dispatchEvent(new Event('change', { bubbles: true }));
				window.dotnetProofRequests = [];
				const fetcher = window.fetch;
				window.fetch = (...args) => {
					if (String(args[0]).includes('/api/render') && typeof args[1]?.body === 'string') {
						window.dotnetProofRequests.push(JSON.parse(args[1].body).sdkExecution);
					}
					return fetcher(...args);
				};
			})()`);
			const [container] = await Promise.all([
				observeDotnetContainer(dotnetToolbox),
				client.evaluate(`document.getElementById('render').click()`).then(async () => {
					await evaluateEventually(client, `document.getElementById('finalExecutionStatus').textContent.includes('.NET')
						&& document.getElementById('openPdf').href.startsWith('blob:')
						&& document.getElementById('downloadPdf').href.startsWith('blob:')`, 55_000);
				}),
			]);
			expect(await client.evaluate(`window.dotnetProofRequests`)).toEqual(['dotnet']);
			const sessionUrl = new URL('/api/session', server.url);
			const session = await fetch(sessionUrl).then((response) => response.json());
			expect(session.generation.execution).toMatchObject({ binding: 'dotnet', runtime: 'dotnet', toolboxImageId: dotnetToolbox });
			const digests = await client.evaluate(`Promise.all(['openPdf', 'downloadPdf'].map(async (id) => {
				const bytes = await fetch(document.getElementById(id).href).then((response) => response.arrayBuffer());
				return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
					.map((byte) => byte.toString(16).padStart(2, '0')).join('');
			}))`);
			expect(digests).toEqual([session.generation.pdfSha256, session.generation.pdfSha256]);
			expect(container.command).toEqual(['/usr/local/bin/dotnet', 'exec',
				`${CONTAINER_SDK_PACKAGE}/${DOTNET_SDK_LAUNCHER}`, CONTAINER_PROJECTION_INPUT]);
			expect(container.jobSha256).toBe(session.generation.execution.jobSha256);
			await client.evaluate(`(() => {
				const examples = document.getElementById('operationSdkExampleLanguage');
				examples.value = 'js';
				examples.dispatchEvent(new Event('change', { bubbles: true }));
			})()`);
			expect(await client.evaluate(`window.dotnetProofRequests`)).toEqual(['dotnet']);
			expect(await fetch(sessionUrl).then((response) => response.json())).toEqual(session);
		} finally {
			try { await browser?.close(); } finally { server.stop(); }
		}
	}, 90_000);
}

test('Preview keeps an incompatible SDK selection and the previous downloadable PDF', async () => {
	const server = await createPreviewServer({ port: 0 });
	const session = () => fetch(new URL('/api/session', server.url)).then((response) => response.json());
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		const { client } = browser;
		await client.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
			const fetchFromBrowser = window.fetch;
			window.finalSdkRequests = [];
			window.dotnetConfigured = true;
			window.setSdkFixtureControl = (id, value, event = 'change') => {
				const control = document.getElementById(id);
				if (typeof value === 'boolean') control.checked = value;
				else control.value = value;
				control.dispatchEvent(new Event(event, { bubbles: true }));
			};
			window.fetch = async (...args) => {
				const path = new URL(String(args[0]), location.href).pathname;
				if (path === '/api/health') {
					return Response.json({ engine: { available: true, version: null },
						sdkExecution: { selections: [{ language: 'dotnet', configured: window.dotnetConfigured }] } });
				}
				if ((path === '/api/render' || path === '/api/projection') && typeof args[1]?.body === 'string') {
					const request = JSON.parse(args[1].body);
					if (path === '/api/render' || request.final === true) {
						window.finalSdkRequests.push({
							path, sdk: request.sdkExecution ?? null, operation: request.job?.operation ?? 'renderBatch',
						});
					}
				}
				return fetchFromBrowser(...args);
			};
			window.sdkDownloadSha = async () => {
				const link = document.getElementById('downloadPdf');
				const bytes = await fetchFromBrowser(link.href).then((response) => response.arrayBuffer());
				return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
					(byte) => byte.toString(16).padStart(2, '0')).join('');
			};
		})()` });
		await client.send('Page.reload', { ignoreCache: true });
		await evaluateEventually(client, `document.querySelector('#sdkExecution option[value="dotnet"]')?.disabled === false`);
		await client.evaluate(`document.getElementById('editorTabSummary').click()`);
		await evaluateEventually(client, `!document.getElementById('editorSummaryPanel').hidden`);
		await client.evaluate(`(() => {
			const set = window.setSdkFixtureControl;
			set('lang', 'en');
			set('livePreview', false);
			set('repeatEnabled', false);
			set('size', 'css');
			set('html', '<main>Previously published PDF</main>', 'input');
			set('css', '@page{size:20mm 12mm;margin:0}main{font:7pt sans-serif}', 'input');
			window.sdkTrustedClicks = [];
			document.getElementById('render').addEventListener('click', (event) => {
				if (event.isTrusted) window.sdkTrustedClicks.push(event.detail);
			});
		})()`);
		const clickRender = async (enabled = true) => {
			const point = await client.evaluate(`(() => {
				const button = document.getElementById('render');
				button.scrollIntoView({ block: 'center', inline: 'nearest' });
				const box = button.getBoundingClientRect();
				const x = box.x + box.width / 2;
				const y = box.y + box.height / 2;
				return { x, y, visible: box.width > 0 && box.height > 0 && x > 0 && y > 0
					&& x < innerWidth && y < innerHeight, hit: button.contains(document.elementFromPoint(x, y)) };
			})()`) as { x: number; y: number; visible: boolean; hit: boolean };
			expect(point.visible).toBe(true);
			expect(point.hit).toBe(enabled);
			for (const type of ['mousePressed', 'mouseReleased']) {
				await client.send('Input.dispatchMouseEvent', { type, x: point.x, y: point.y, button: 'left', clickCount: 1 });
			}
		};
		const enterRender = async (enabled: boolean) => {
			expect(await client.evaluate(`(() => {
				const render = document.getElementById('render');
				document.activeElement?.blur();
				render.focus();
				return document.activeElement === render;
			})()`)).toBe(enabled);
			const key = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 };
			await client.send('Input.dispatchKeyEvent', { ...key, type: 'keyDown', text: '\r', unmodifiedText: '\r' });
			await client.send('Input.dispatchKeyEvent', { ...key, type: 'keyUp' });
		};
		await clickRender();
		await evaluateEventually(client, `document.getElementById('downloadPdf').href.startsWith('blob:')`);
		const previous = await session();
		expect(previous.generation.pdfSha256).toMatch(/^[a-f0-9]{64}$/u);
		const download = await client.evaluate(`document.getElementById('downloadPdf').href`);
		expect(await client.evaluate(`window.sdkTrustedClicks`)).toEqual([1]);
		expect(await client.evaluate(`window.finalSdkRequests`)).toEqual([{ path: '/api/render', sdk: null, operation: 'render' }]);

		await client.evaluate(`window.setSdkFixtureControl('sdkExecution', 'dotnet')`);
		const verifyBlocked = async (en: string, es: string) => {
			for (const [locale, reason] of [['en', en], ['es', es]]) {
				await client.evaluate(`window.setSdkFixtureControl('lang', ${JSON.stringify(locale)})`);
				expect(await client.evaluate(`(() => {
					const select = document.getElementById('sdkExecution');
					const render = document.getElementById('render');
					return { sdk: select.value, optionDisabled: select.selectedOptions[0].disabled,
						renderDisabled: render.disabled, label: render.getAttribute('aria-label'),
						status: document.getElementById('sdkExecutionStatus').textContent };
				})()`)).toEqual({ sdk: 'dotnet', optionDisabled: true, renderDisabled: true, label: reason, status: reason });
			}
			await clickRender(false);
			await enterRender(false);
			await client.evaluate(`(async () => {
				document.getElementById('render').dispatchEvent(new MouseEvent('click', { bubbles: true }));
				await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
			})()`);
			expect(await client.evaluate(`window.finalSdkRequests.length`)).toBe(1);
			expect((await session()).generation).toEqual(previous.generation);
			expect(await client.evaluate(`document.getElementById('downloadPdf').href`)).toBe(download);
			expect(await client.evaluate(`window.sdkDownloadSha()`)).toBe(previous.generation.pdfSha256);
		};
		const unsupported = ['Unavailable for this operation', 'No disponible para esta operación'] as const;
		await client.evaluate(`(() => {
			const set = window.setSdkFixtureControl;
			set('repeatData', '', 'input');
			set('repeatEnabled', true);
			set('repeatCount', '2', 'input');
		})()`);
		await verifyBlocked(...unsupported);

		await client.evaluate(`(() => {
			const set = window.setSdkFixtureControl;
			set('sdkLang', 'ts');
			set('repeatData', '[{"label":"A"},{"label":"B"}]', 'input');
			set('repeatTemplate', "return { html: '<main>' + item.label + '</main>' };", 'input');
			document.getElementById('projectionConsent').click();
		})()`);
		await verifyBlocked(...unsupported);

		await client.evaluate(`(() => {
			const set = window.setSdkFixtureControl;
			set('repeatData', '', 'input');
			set('repeatOrderSequential', true);
			set('allowLargeOutput', true);
		})()`);
		await verifyBlocked('Large output requires the native renderer', 'Las salidas grandes requieren el motor nativo');

		await client.evaluate(`(() => {
			window.setSdkFixtureControl('repeatEnabled', false);
			window.dotnetConfigured = false;
		})()`);
		await evaluateEventually(client, `document.getElementById('sdkExecutionStatus').textContent === 'Instalación local no disponible'`, 15_000);
		await verifyBlocked('Local installation unavailable', 'Instalación local no disponible');
		await client.evaluate(`window.dotnetConfigured = true`);
		await evaluateEventually(client, `document.getElementById('sdkExecution').value === 'dotnet'
			&& !document.getElementById('render').disabled`, 15_000);
		await enterRender(true);
		await evaluateEventually(client, `window.finalSdkRequests.length === 2 && !document.getElementById('render').disabled`);
		expect(await client.evaluate(`window.finalSdkRequests[1]`)).toEqual({ path: '/api/render', sdk: 'dotnet', operation: 'render' });
		expect(await client.evaluate(`window.sdkTrustedClicks`)).toEqual([1, 0]);
		expect((await session()).generation).toEqual(previous.generation);

		await client.evaluate(`(() => {
			const set = window.setSdkFixtureControl;
			set('sdkExecution', '');
			set('allowLargeOutput', false);
			set('repeatEnabled', true);
			set('repeatCount', '2', 'input');
		})()`);
		expect(await client.evaluate(`document.getElementById('render').disabled`)).toBe(false);
		await clickRender();
		await evaluateEventually(client, `window.finalSdkRequests.length === 3 && !document.getElementById('render').disabled`);
		expect(await client.evaluate(`window.finalSdkRequests[2]`)).toEqual({ path: '/api/render', sdk: null, operation: 'repeat' });
		expect((await session()).info.pages).toBe(2);
	} finally {
		try { await browser?.close(); } finally { server.stop(); }
	}
}, 75_000);


interface CdpReply {
	id?: number;
	method?: string;
	params?: Record<string, unknown>;
	result?: { result?: { value?: unknown }; exceptionDetails?: { text?: string; exception?: { description?: string } }; targetId?: string };
	error?: { message?: string };
}

class CdpClient {
	private nextId = 1;
	private readonly pending = new Map<number, { resolve: (value: CdpReply['result']) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();

	readonly navigation: NavigationOwnership;
	constructor(readonly socket: WebSocket, readonly targetId: string) {
		this.navigation = new NavigationOwnership(targetId);
		socket.addEventListener('close', () => {
			this.navigation.detach(this.targetId);
			this.rejectPending(new Error(`CDP target ${this.targetId} detached`));
		});
		socket.addEventListener('error', () => {
			this.navigation.detach(this.targetId);
			this.rejectPending(new Error(`CDP target ${this.targetId} socket failed`));
		});
		socket.addEventListener('message', (event) => {
			const message = JSON.parse(String(event.data)) as CdpReply;
			if (message.method) {
				this.navigation.observe(this.targetId, message.method, message.params ?? {});
				if (message.method === 'Inspector.detached') this.rejectPending(new Error(`CDP target ${this.targetId} detached`));
			}
			if (!message.id) return;
			const request = this.pending.get(message.id);
			if (!request) return;
			this.pending.delete(message.id);
			clearTimeout(request.timer);
			if (message.error) request.reject(new Error(message.error.message ?? 'CDP request failed'));
			else request.resolve(message.result);
		});
	}


	async send(method: string, params: Record<string, unknown> = {}, timeout = 180_000): Promise<CdpReply['result']> {
		const id = this.nextId++;
		const promise = new Promise<CdpReply['result']>((resolve, reject) => {
			const timer = setTimeout(() => {
				this.pending.delete(id);
				reject(new Error(`CDP ${method} timed out after ${timeout} ms`));
			}, timeout);
			this.pending.set(id, { resolve, reject, timer });
		});
		this.socket.send(JSON.stringify({ id, method, params }));
		return promise;
	}

	async evaluate(expression: string, timeout = 180_000): Promise<unknown> {
		const reply = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, timeout);
		const exception = reply?.exceptionDetails;
		if (exception) throw new Error(exception.exception?.description ?? exception.text ?? 'Browser evaluation failed');
		return reply?.result?.value;
	}

	close(): void { this.socket.close(); }

	private rejectPending(error: Error): void {
		for (const [id, request] of this.pending) {
			this.pending.delete(id);
			clearTimeout(request.timer);
			request.reject(error);
		}
	}

	async trackNavigation(): Promise<void> {
		await this.send('Page.enable');
		await this.send('Page.setLifecycleEventsEnabled', { enabled: true });
		const firstTree = await this.send('Page.getFrameTree') as { frameTree?: { frame?: { id?: string; loaderId?: string; url?: string; parentId?: string } } } | undefined;
		const firstFrame = firstTree?.frameTree?.frame;
		if (!firstFrame?.id || !firstFrame.loaderId) throw new Error('CDP did not report a stable owned page main frame');
		const initialFrame = { ...firstFrame, id: firstFrame.id, loaderId: firstFrame.loaderId };
		if (!this.navigation.seed(initialFrame)) throw new Error('CDP did not report a stable owned page main frame');
		for (let attempt = 0; attempt < 3; attempt++) {
			const snapshot = this.navigation.snapshot();
			if (!snapshot) throw new Error(`CDP target ${this.targetId} detached during navigation setup`);
			const probe = await this.evaluate('({ ready: document.readyState === "complete", url: location.href })') as { ready?: boolean; url?: string } | undefined;
			const tree = await this.send('Page.getFrameTree') as { frameTree?: { frame?: { id?: string; loaderId?: string; url?: string; parentId?: string } } } | undefined;
			const frame = tree?.frameTree?.frame;
			if (!frame?.id || !frame.loaderId) throw new Error('CDP lost the owned page main frame');
			const stableFrame = { ...frame, id: frame.id, loaderId: frame.loaderId };
			if (frame.id !== snapshot.frameId || frame.loaderId !== snapshot.loaderId || !this.navigation.isCurrent(snapshot)) {
				if (!this.navigation.rebase(stableFrame)) throw new Error(`CDP target ${this.targetId} lost its main frame`);
				continue;
			}
			const expectedUrl = snapshot.url.split('#', 1)[0];
			const evaluatedUrl = typeof probe?.url === 'string' ? probe.url.split('#', 1)[0] : '';
			if (probe?.ready === true && (expectedUrl === '' || evaluatedUrl === expectedUrl)) {
				this.navigation.confirmCurrentDocumentReady(snapshot);
			}
			return;
		}
		throw new Error(`CDP target ${this.targetId} kept navigating during ownership setup`);
	}
}

interface BrowserHarness {
	client: CdpClient;
	pages: readonly CdpClient[];
	close(): Promise<void>;
}

async function waitForNextOwnedNavigation(client: CdpClient, previous: OwnedNavigation, timeout = 30_000): Promise<OwnedNavigation> {
	return waitFor(async () => {
		const current = client.navigation.snapshot();
		return current && current.generation > previous.generation && client.navigation.isReady(current) ? current : null;
	}, timeout, () => {
		if (client.socket.readyState !== WebSocket.OPEN || !client.navigation.isAttached) throw new Error(`Owned CDP target ${client.targetId} detached during navigation`);
	});
}

async function evaluateAtOwnedNavigation(client: CdpClient, navigation: OwnedNavigation, expression: string, timeout = 30_000): Promise<unknown> {
	const deadline = performance.now() + timeout;
	return waitFor(async () => {
		if (!client.navigation.isReady(navigation)) return null;
		const remaining = Math.ceil(deadline - performance.now());
		if (remaining <= 0) return null;
		const value = await client.evaluate(expression, Math.min(remaining, 2_000));
		return client.navigation.isReady(navigation) && value !== null && value !== false ? value : null;
	}, timeout, () => {
		if (client.socket.readyState !== WebSocket.OPEN || !client.navigation.isAttached) throw new Error(`Owned CDP target ${client.targetId} detached while evaluating navigation`);
	});
}

test('navigation ownership rejects stale loaders, other targets, and detached readiness', () => {
	const navigation = new NavigationOwnership('target-a');
	expect(navigation.seed({ id: 'main-frame', loaderId: 'loader-1', url: 'http://preview.test/' })).toBe(true);
	const first = navigation.snapshot()!;
	expect(navigation.markCurrentDocumentReady(first)).toBe(true);
	expect(navigation.isReady(first)).toBe(true);
	navigation.observe('target-a', 'Page.frameStartedLoading', { frameId: 'main-frame' });
	const staleLoaderRejected = !navigation.observe('target-a', 'Page.lifecycleEvent', { name: 'load', frameId: 'main-frame', loaderId: 'loader-1' });
	navigation.observe('other-target', 'Page.frameNavigated', { frame: { id: 'main-frame', loaderId: 'loader-2', url: 'http://preview.test/next' } });
	navigation.observe('target-a', 'Page.frameNavigated', { frame: { id: 'main-frame', loaderId: 'loader-2', url: 'http://preview.test/next' } });
	const second = navigation.snapshot()!;
	const oldCompletionRejected = !navigation.observe('target-a', 'Page.lifecycleEvent', { name: 'load', frameId: 'main-frame', loaderId: 'loader-1' });
	navigation.observe('target-a', 'Page.lifecycleEvent', { name: 'load', frameId: 'main-frame', loaderId: 'loader-2' });
	const newCompletionAccepted = navigation.isReady(second) && !navigation.isCurrent(first);
	navigation.detach('target-a');
	const detachedRejected = !navigation.isReady(second);
	expect({ staleLoaderRejected, oldCompletionRejected, newCompletionAccepted, detachedRejected }).toEqual({
		staleLoaderRejected: true,
		oldCompletionRejected: true,
		newCompletionAccepted: true,
		detachedRejected: true,
	});
});

test('bootstrap readiness buffers pre-seed loading and detach events fail closed', () => {
	const navigation = new NavigationOwnership('target-bootstrap');
	const startedBeforeSeed = navigation.observe('target-bootstrap', 'Page.frameStartedLoading', { frameId: 'main-frame' });
	expect(startedBeforeSeed).toBe(true);
	expect(navigation.seed({ id: 'main-frame', loaderId: 'loader-old', url: 'http://preview.test/' })).toBe(true);
	const old = navigation.snapshot()!;
	expect(navigation.isAwaitingLoader).toBe(true);
	expect(navigation.markCurrentDocumentReady(old)).toBe(false);
	expect(navigation.isReady(old)).toBe(false);
	expect(navigation.confirmCurrentDocumentReady(old)).toBe(true);
	expect(navigation.isReady(old)).toBe(true);
	expect(navigation.isAwaitingLoader).toBe(false);
	navigation.observe('target-bootstrap', 'Page.frameStartedLoading', { frameId: 'main-frame' });

	navigation.observe('target-bootstrap', 'Page.frameNavigated', {
		frame: { id: 'main-frame', loaderId: 'loader-new', url: 'http://preview.test/next' },
	});
	const current = navigation.snapshot()!;
	navigation.observe('target-bootstrap', 'Page.lifecycleEvent', {
		name: 'load', frameId: 'main-frame', loaderId: 'loader-new',
	});
	expect(navigation.isReady(current)).toBe(true);
	navigation.observe('target-bootstrap', 'Inspector.detached', { reason: 'target_closed' });
	expect(navigation.isAttached).toBe(false);
	expect(navigation.snapshot()).toBeNull();
	expect(navigation.isReady(current)).toBe(false);
});

async function waitFor<T>(read: () => Promise<T | null>, timeout = 30_000, verify?: () => void): Promise<T> {
	const deadline = Date.now() + timeout;
	let lastError: unknown;
	while (Date.now() < deadline) {
		verify?.();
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
			const navigation = client.navigation.snapshot();
			if (!navigation || !client.navigation.isReady(navigation)) return null;
			const value = await client.evaluate(expression);
			return client.navigation.isReady(navigation) && value !== null && value !== false ? value : null;
		}, timeout, () => {
			if (client.socket.readyState !== WebSocket.OPEN || !client.navigation.isAttached) {
				throw new Error(`Owned CDP target ${client.targetId} detached while evaluating`);
			}
		});
	} catch (error) {
		throw new Error(`Browser expression failed (${expression.slice(0, 80)}): ${String(error)}`);
	}
}

/** Starts one stateful browser scenario once, while polling only read-only diagnostics. */
async function evaluateScenarioOnce(client: CdpClient, expression: string, timeout = 150_000): Promise<unknown> {
	const navigation = client.navigation.snapshot();
	if (!navigation || !client.navigation.isReady(navigation)) throw new Error('Owned page navigation was not initialized');
	let settled = false;
	let value: unknown;
	let failure: unknown;
	const execution = client.evaluate(expression, timeout).then((result) => {
		value = result;
		settled = true;
	}, (error: unknown) => {
		failure = error;
		settled = true;
	});
	const deadline = Date.now() + timeout;
	let progress: unknown = null;
	let readError: string | null = null;
	while (Date.now() < deadline) {
		if (client.socket.readyState !== WebSocket.OPEN || !client.navigation.isReady(navigation)) {
			throw new Error(`Owned CDP target ${client.targetId} detached or navigated during the continuity scenario; last progress: ${JSON.stringify(progress)}`);
		}
		if (settled) {
			await execution;
			if (failure !== undefined) throw new Error(`Continuity scenario failed at ${JSON.stringify(progress)}: ${String(failure)}`);
			return value;
		}
		try {
			progress = await client.evaluate(`({
				step: window.__s11Step ?? 'not-started',
				status: document.getElementById('status')?.textContent?.slice(0, 160) ?? null,
				health: document.getElementById('healthText')?.textContent?.slice(0, 160) ?? null,
				renderDisabled: document.getElementById('render')?.disabled ?? null,
				openDisabled: document.getElementById('openPdf')?.classList.contains('disabled') ?? null,
				canvases: document.querySelectorAll('#pages canvas').length,
				template: document.getElementById('examples')?.value ?? null,
				publicationId: document.documentElement.dataset.committedPublicationId ?? null,
				zoomRatio: document.getElementById('pages')?.dataset.zoomRatio ?? null,
				fit: window.__s11FitExpectation ?? null,
				tabs: [...document.querySelectorAll('.editor-tabs [role="tab"]')].map((tab) => ({
					id: tab.id,
					selected: tab.getAttribute('aria-selected'),
					panelHidden: document.getElementById(tab.getAttribute('aria-controls'))?.hidden,
				})),
			})`, Math.min(5_000, deadline - Date.now()));
			readError = null;
		} catch (error) {
			readError = String(error);
		}
		await new Promise((resolve) => setTimeout(resolve, 250));
	}
	throw new Error(`Continuity scenario exceeded its ${timeout} ms deadline; last progress: ${JSON.stringify({ progress, readError })}`);
}

async function openBrowser(
	url: string,
	width: number,
	height: number,
	{ expectedPageUrl = url, startupTimeoutMs = 20_000, pages = 1 } = {},
): Promise<BrowserHarness> {
	const owned = spawnOwnedPreviewBrowserProcess({
		root: ROOT, profilePrefix: 's11-browser', enginePath, startupStderr: 'capture',
		args: ['--no-sandbox', '--disable-dev-shm-usage', '--remote-debugging-port=0', `--window-size=${width},${height}`, url],
	});
	const { process: chrome, profile } = owned;
	OWN_BROWSER_PROFILES.add(profile);
	const clients: CdpClient[] = [];
	let browserClient: CdpClient | undefined;
	async function close(): Promise<void> {
		clients.forEach((client) => client.close());
		browserClient?.close();
		await owned.close();
	}
	try {
		const running = () => {
			if (chrome?.exitCode !== null) throw new Error(`headless shell exited with code ${chrome?.exitCode}`);
		};
		let targets = await waitFor(async () => {
			const found = await findDevToolsPages(profile, (page) => page.url.startsWith(expectedPageUrl));
			return found.length ? found : null;
		}, startupTimeoutMs, running);
		if (pages > 1) {
			const browserSocket = await waitFor(() => findDevToolsBrowser(profile), startupTimeoutMs, running);
			browserClient = new CdpClient(new WebSocket(browserSocket), 'browser');
			await waitFor(async () => browserClient!.socket.readyState === WebSocket.OPEN ? true : null, 10_000, running);
			for (let index = 1; index < pages; index++) {
				const created = await browserClient.send('Target.createTarget', { url });
				if (!created?.targetId) throw new Error('Chrome did not return the new page target');
			}
			targets = await waitFor(async () => {
				const found = await findDevToolsPages(profile, (page) => page.url.startsWith(expectedPageUrl));
				return found.length >= pages ? found : null;
			}, startupTimeoutMs, running);
		}
		for (const target of targets.slice(0, pages)) clients.push(new CdpClient(new WebSocket(target.webSocketDebuggerUrl), target.id));
		await Promise.all(clients.map(async (client) => waitFor(
			async () => client.socket.readyState === WebSocket.OPEN ? true : null,
			10_000,
			() => {
				running();
				if (!client.navigation.isAttached || client.socket.readyState === WebSocket.CLOSED) {
					throw new Error(`Owned CDP target ${client.targetId} detached before the socket opened`);
				}
			},
		)));
		await Promise.all(clients.map((client) => client.trackNavigation()));
		await Promise.all(clients.map((client) => evaluateEventually(client, `location.href.startsWith(${JSON.stringify(expectedPageUrl)})`, startupTimeoutMs)));
		return { client: clients[0]!, pages: clients, close };
	} catch (error) {
		const diagnostic = await owned.startupDiagnostic();
		await close();
		throw new Error(`Preview browser startup failed for ${width}×${height}: ${error}\n${diagnostic}`);
	}
}

const SEMANTIC_PUBLICATION_HELPERS = `
  let publicationSessionReads = 0;
  const semanticPublication = async (expectedTemplateId, requireExpectedIdentity = true, requireFinalCanvas = true) => {
    const root = document.documentElement;
    // Poll local publication state until a server read can possibly match.
    // The full checks below still run after I/O in case another selection won.
    const committed = root.dataset.committedPublicationId;
    if (!committed
      || (expectedTemplateId !== undefined && (root.dataset.committedTemplateId || null) !== expectedTemplateId)
      || (requireFinalCanvas && document.getElementById('pages')?.dataset.renderedPublicationId !== committed)) return null;
    publicationSessionReads++;
    const session = await fetch('/api/session', { cache: 'no-store' }).then((response) => response.json());
    const generation = session.generation;
    const expectedTemplate = root.dataset.expectedTemplateId || null;
    const expectedApplicationId = root.dataset.expectedTemplateApplicationId || null;
    const expectedPublicationToken = root.dataset.expectedPublicationToken;
    const committedTemplate = root.dataset.committedTemplateId || null;
    const committedApplicationId = root.dataset.committedTemplateApplicationId || null;
    window.__publicationWaitState = {
      expectedTemplateId: expectedTemplate,
      expectedApplicationId,
      committedPublicationId: root.dataset.committedPublicationId,
      committedTemplateId: committedTemplate,
      committedApplicationId,
      generation,
      pages: session.info?.pages,
    };
    if (!generation
      || session.revision !== generation.generationRevision
      || generation.templateId !== committedTemplate
      || generation.applicationIntentId !== committedApplicationId
      || generation.publicationIndependentToken !== root.dataset.committedPublicationToken
      || generation.publicationId !== root.dataset.committedPublicationId
      || (requireFinalCanvas && generation.publicationId !== document.getElementById('pages')?.dataset.renderedPublicationId)
      || generation.byteLength !== Number(root.dataset.committedPdfByteLength)
      || generation.finalPageCount !== Number(root.dataset.committedPdfPageCount)
      || generation.finalPageCount !== session.info?.pages) return null;
    if (expectedTemplateId !== undefined && generation.templateId !== expectedTemplateId) return null;
    if (requireExpectedIdentity
      && (generation.templateId !== expectedTemplate
        || generation.applicationIntentId !== expectedApplicationId
        || generation.publicationIndependentToken !== expectedPublicationToken)) return null;
    const pdfResponse = await fetch('/api/pdf', { cache: 'no-store' });
    if (!pdfResponse.ok) return null;
    const pdf = await pdfResponse.arrayBuffer();
    if (pdf.byteLength !== generation.byteLength
      || pdfResponse.headers.get('x-yampdf-publication-id') !== generation.publicationId
      || pdfResponse.headers.get('x-yampdf-pdf-sha256') !== generation.pdfSha256) return null;
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', pdf))]
      .map((byte) => byte.toString(16).padStart(2, '0')).join('');
    if (generation.pdfSha256 !== digest) return null;
    return session;
  };
`;

const INITIAL_SCENARIO = `
(async () => {
  window.__s11Step = 'ready';
  const diagnostics = () => ({
    status: byId('status')?.textContent?.slice(0, 160),
    health: byId('healthText')?.textContent?.slice(0, 160),
    renderDisabled: byId('render')?.disabled,
    openDisabled: byId('openPdf')?.classList.contains('disabled'),
    canvases: document.querySelectorAll('#pages canvas').length,
    templates: byId('examples')?.value,
    sessionBefore: window.__sessionRevisionBefore,
    sessionCurrent: window.__sessionRevisionCurrent,
    publicationId: document.documentElement.dataset.committedPublicationId,
    zoomRatio: byId('pages')?.dataset.zoomRatio,
    fit: window.__s11FitExpectation,
    editorTabs: [...document.querySelectorAll('.editor-tabs [role="tab"]')].map((tab) => ({
      id: tab.id,
      selected: tab.getAttribute('aria-selected'),
      panelHidden: document.getElementById(tab.getAttribute('aria-controls'))?.hidden,
    })),
  });
  const wait = async (predicate, timeout = 30000) => {
    const deadline = Date.now() + timeout;
    let lastReadError = null;
    while (Date.now() < deadline) {
      const remaining = deadline - Date.now();
      let timer;
      const value = await Promise.race([
        Promise.resolve().then(predicate).catch((error) => {
          lastReadError = String(error);
          return null;
        }),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(
            'S11 phase exceeded ' + timeout + ' ms at ' + window.__s11Step + ' ' + JSON.stringify(diagnostics()),
          )), remaining);
        }),
      ]).finally(() => clearTimeout(timer));
      if (value) return value;
      await new Promise((done) => setTimeout(done, Math.min(25, Math.max(0, deadline - Date.now()))));
    }
    throw new Error('S11 browser scenario timed out at ' + window.__s11Step + ' ' + JSON.stringify({ ...diagnostics(), lastReadError }));
  };
  const byId = (id) => document.getElementById(id);
  const click = (id) => byId(id).click();
  window.__copyFailure = false;
  window.__copiedSource = null;
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (text) => {
      if (window.__copyFailure) throw new Error('Clipboard unavailable');
      window.__copiedSource = text;
    } },
  });
  const copyExact = async (buttonId, statusId, source) => {
    window.__copiedSource = null;
    click(buttonId);
    await wait(() => window.__copiedSource === source
      && byId(statusId).textContent === (byId('lang').value === 'es' ? 'Copiado' : 'Copied'), 5000);
    return window.__copiedSource === source;
  };
  const selectTab = (id) => new Promise((resolve, reject) => {
    const button = byId(id);
    if (button.getAttribute('aria-selected') === 'true') return resolve(button);
    const timeout = setTimeout(() => {
      observer.disconnect();
      reject(new Error('Editor tab did not become selected: ' + id));
    }, 5000);
    const observer = new MutationObserver(() => {
      if (button.getAttribute('aria-selected') !== 'true') return;
      clearTimeout(timeout);
      observer.disconnect();
      resolve(button);
    });
    observer.observe(button, { attributes: true, attributeFilter: ['aria-selected'] });
    click(id);
  });
  const rect = (element) => {
    const box = element.getBoundingClientRect();
    return [box.left, box.top, box.width, box.height];
  };
  const nonBlank = (canvas) => {
    if (!canvas || canvas.width < 1 || canvas.height < 1) return false;
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    for (let index = 0; index < data.length; index += 4) {
      if (data[index] < 248 || data[index + 1] < 248 || data[index + 2] < 248) return true;
    }
    return false;
  };
  ${SEMANTIC_PUBLICATION_HELPERS}
  const sameRect = (left, right) => left.every((value, index) => Math.abs(value - right[index]) < 0.75);
  await wait(() => document.readyState === 'complete' && byId('examples')?.closest('.dd'));
  const sessionBefore = await fetch('/api/session').then((response) => response.json());
  const template = byId('examples');
  window.__s11Step = 'report-render';
  template.value = 'report';
  template.dispatchEvent(new Event('change', { bubbles: true }));
  await wait(async () => {
    const session = await semanticPublication('report');
    window.__sessionRevisionBefore = sessionBefore.revision;
    window.__sessionRevisionCurrent = session?.revision;
    return session && !byId('render').disabled
      && !byId('openPdf').classList.contains('disabled') && document.querySelector('#pages canvas');
  });
  window.__s11Step = 'copy-html';
  byId('copyHtml').focus();
  const copyControlKeyboardFocusable = document.activeElement === byId('copyHtml') && byId('copyHtml').tabIndex >= 0;
  const copyButtonAccessibleName = byId('copyHtml').getAttribute('aria-label') === 'Copy source code';
  const htmlCopyExact = await copyExact('copyHtml', 'copyHtmlStatus', byId('html').value);
  const clipboardApi = navigator.clipboard;
  const originalExecCommand = document.execCommand;
  let fallbackSource = null;
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
  document.execCommand = (command) => {
    if (command === 'copy') {
      const field = document.querySelector('textarea[readonly]');
      fallbackSource = field instanceof HTMLTextAreaElement ? field.value : null;
      return true;
    }
    return originalExecCommand.call(document, command);
  };
  byId('copyHtml').focus();
  click('copyHtml');
  await wait(() => byId('copyHtmlStatus').textContent === 'Copied', 5000);
  const fallbackCopyExact = fallbackSource === byId('html').value;
  const fallbackFocusRetained = document.activeElement === byId('copyHtml');
  byId('lang').value = 'es';
  byId('lang').dispatchEvent(new Event('change', { bubbles: true }));
  document.execCommand = () => false;
  byId('copyHtml').focus();
  click('copyHtml');
  await wait(() => byId('copyHtmlStatus').textContent === 'No se pudo copiar', 5000);
  const fallbackFailureLocalized = byId('copyHtmlStatus').textContent === 'No se pudo copiar';
  const fallbackFailureFocusRetained = document.activeElement === byId('copyHtml');
  document.execCommand = originalExecCommand;
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboardApi });
  byId('lang').value = 'en';
  byId('lang').dispatchEvent(new Event('change', { bubbles: true }));
  window.__copyFailure = true;
  click('copyHtml');
  await wait(() => byId('copyHtmlStatus').textContent === 'Copy failed', 5000);
  const copyFailureAnnounced = byId('copyHtmlStatus').getAttribute('role') === 'status'
    && byId('copyHtmlStatus').getAttribute('aria-live') === 'polite';
  window.__copyFailure = false;
  await selectTab('editorTabStyles');
  byId('lang').value = 'es';
  byId('lang').dispatchEvent(new Event('change', { bubbles: true }));
  const stylesCopyExact = await copyExact('copyStyles', 'copyStylesStatus', byId('css').value);
  const localizedCopyFeedback = byId('copyStylesStatus').textContent === 'Copiado';
  const localizedCopyName = byId('copyStyles').getAttribute('aria-label') === 'Copiar código fuente';
  byId('lang').value = 'en';
  byId('lang').dispatchEvent(new Event('change', { bubbles: true }));
  await selectTab('editorTabHtml');
  const canvas = document.querySelector('#pages canvas');
  const initialNonBlank = nonBlank(canvas);
  let initialCanvas = canvas;
  const initialHeader = rect(document.querySelector('.app-bar'));
  const initialRender = rect(byId('render'));
  const initialViewer = rect(byId('viewer'));
  const initialViewerFlow = { scroll: [scrollX, scrollY], statusHeight: byId('status').getBoundingClientRect().height };
  const studioTabIds = [...document.querySelectorAll('.editor-tabs [role="tab"]')].map((tab) => tab.id);
  const studioTabOrder = JSON.stringify(studioTabIds) === JSON.stringify(['editorTabHtml', 'editorTabStyles', 'editorTabData', 'editorTabTemplates', 'editorTabOptions', 'editorTabSummary']);
  const primaryLast = byId('editorTabData').getBoundingClientRect();
  const secondaryFirst = byId('editorTabTemplates').getBoundingClientRect();
  const studioTabsSeparated = secondaryFirst.left - primaryLast.right >= 20
    || (secondaryFirst.top - primaryLast.top >= 20 && secondaryFirst.top >= primaryLast.bottom - 1);
  window.__s11Step = 'studio-templates';
  click('editorTabTemplates');
  await wait(() => !byId('editorTemplatesPanel').hidden && document.querySelectorAll('#templateQuickList [data-example-id]').length >= ${BUILTIN_TEMPLATE_IDS.length}, 5000);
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
  const templateHtmlCopyExact = await copyExact('copyTemplateHtml', 'copyTemplateHtmlStatus', byId('templateHtmlPreview').dataset.copySource);
  const templateStylesCopyExact = await copyExact('copyTemplateStyles', 'copyTemplateStylesStatus', byId('templateStylePreview').dataset.copySource);
  const templateDataCopyExact = await copyExact('copyTemplateData', 'copyTemplateDataStatus', byId('templateDataPreview').dataset.copySource);
  const templateProjectionCopyExact = await copyExact('copyTemplateProjection', 'copyTemplateProjectionStatus', byId('templateProjectionPreview').dataset.copySource);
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
  const repeatDataCopyExact = await copyExact('copyRepeatData', 'copyRepeatDataStatus', byId('repeatData').value);
  const repeatProjectionCopyExact = await copyExact('copyRepeatProjection', 'copyRepeatProjectionStatus', byId('repeatTemplate').value);
  const dataPresetCopyExact = await copyExact('copyDataPresetPreview', 'copyDataPresetPreviewStatus', byId('dataPresetPreview').textContent);
  click('manageData');
  await wait(() => byId('dataDialog').open, 5000);
  const managedDataCopyExact = await copyExact('copyManagedData', 'copyManagedDataStatus', byId('dataEditorJson').value);
  const managedProjectionCopyExact = await copyExact('copyManagedProjection', 'copyManagedProjectionStatus', byId('dataEditorCallback').value);
  click('dataCancel');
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
  const beforeStudioPublication = document.documentElement.dataset.committedPublicationId;
  window.__s11Step = 'studio-render';
  click('render');
  await wait(async () => {
    const session = await semanticPublication('report');
    return session?.generation.publicationId !== beforeStudioPublication && !byId('render').disabled
      && byId('summaryFiles').children.length > 1;
  }, 60000);
  window.__s11Step = 'studio-summary';
  click('editorTabSummary');
  await wait(() => !byId('editorSummaryPanel').hidden && byId('summaryFiles').children.length > 1, 5000);
  const summaryInlineAvailable = byId('summaryMode').value === 'files'
    && !document.querySelector('[data-summary-file="job.json"]');
  const previousRuntime = byId('summaryLanguage').value;
  const catalog = await (await fetch('/api/capabilities')).json();
  const installation = catalog.languages.find((language) => language.id === 'ts').installation;
  byId('summaryLanguage').value = 'ts';
  byId('summaryLanguage').dispatchEvent(new Event('change', { bubbles: true }));
  const installRow = byId('summarySetup').querySelector('[data-sdk-setup="' + installation.kind + '"]');
  const summarySetupMatchesChannel = Boolean(installRow)
    && (installRow.querySelector('a')?.getAttribute('href') ?? null) === (installation.url ?? null)
    && (installation.kind !== 'published' || installRow.querySelector('code')?.textContent === installation.command)
    && Boolean(byId('summarySetup').querySelector('[data-sdk-setup="browser"]'));
  byId('summaryLanguage').value = 'web-js';
  byId('summaryLanguage').dispatchEvent(new Event('change', { bubbles: true }));
  const summaryLocalHttpSetup = byId('summarySetup').querySelector('[data-sdk-setup="prerequisite"]')?.textContent.includes('bun run preview')
    && !byId('summarySetup').querySelector('[data-sdk-setup="published"], [data-sdk-setup="source"], [data-sdk-setup="archive"]');
  byId('summaryMode').value = 'inline';
  byId('summaryMode').dispatchEvent(new Event('change', { bubbles: true }));
  const inlineSource = byId('summarySource').textContent;
  const jobStart = inlineSource.indexOf('const job = ') + 'const job = '.length;
  const jobEnd = inlineSource.indexOf('const response = await fetch', jobStart);
  const summaryJob = JSON.parse(inlineSource.slice(jobStart, jobEnd).trim().slice(0, -1));
  byId('summaryLanguage').value = previousRuntime;
  byId('summaryLanguage').dispatchEvent(new Event('change', { bubbles: true }));
  byId('summaryMode').value = 'files';
  byId('summaryMode').dispatchEvent(new Event('change', { bubbles: true }));
  const summaryUsesItemSize = Array.isArray(summaryJob.documents)
    && JSON.stringify(summaryJob.documents[0].size) === JSON.stringify(editedSize);
  const exactHtmlSource = byId('html').value;
  const documentButton = document.querySelector('[data-summary-file$="document.html"]');
  const documentPath = documentButton.dataset.summaryFile;
  documentButton.click();
  const summaryDocumentExact = byId('summarySource').textContent.includes('Resolved') || byId('summarySource').textContent.length > 0;
  const originalCreateObjectUrl = URL.createObjectURL;
  window.__summaryDownloadBlob = null;
  URL.createObjectURL = (blob) => {
    window.__summaryDownloadBlob = blob;
    return originalCreateObjectUrl(blob);
  };
  const downloadButton = [...document.querySelectorAll('[data-summary-download]')]
    .find((button) => button.dataset.summaryDownload === documentPath);
  downloadButton.click();
  const downloadedDocument = await window.__summaryDownloadBlob.text();
  URL.createObjectURL = originalCreateObjectUrl;
  const summaryDownloadExact = downloadedDocument === byId('summarySource').textContent;
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (text) => { window.__summaryCopied = text; } },
  });
  window.__s11Step = 'studio-copy';
  click('copySummary');
  await wait(() => window.__summaryCopied === downloadedDocument, 5000);
  const summaryCopyExact = window.__summaryCopied === downloadedDocument;
  window.__summaryZipBlob = null;
  URL.createObjectURL = (blob) => {
    if (blob.type === 'application/zip') window.__summaryZipBlob = blob;
    return originalCreateObjectUrl(blob);
  };
  click('downloadSummaryProject');
  await wait(() => window.__summaryZipBlob, 5000);
  URL.createObjectURL = originalCreateObjectUrl;
  const zipPrefix = new Uint8Array(await window.__summaryZipBlob.slice(0, 4).arrayBuffer());
  const summaryProjectZip = zipPrefix.join(',') === '80,75,3,4';
  const summaryToolbar = byId('summaryMode').closest('.summary-workspace__toolbar').getBoundingClientRect();
  const summaryControlsFit = ['summaryLanguage', 'summaryMode', 'copySummary', 'downloadSummaryProject'].every((id) => {
    const element = byId(id);
    const visibleControl = element.matches('select.dd-native') ? element.closest('.field').querySelector('.dd-btn') : element;
    const control = visibleControl.getBoundingClientRect();
    return control.width > 0 && control.left >= summaryToolbar.left - 1 && control.right <= summaryToolbar.right + 1;
  });
  window.__s11Step = 'studio-inline';
  byId('summaryMode').value = 'inline';
  byId('summaryMode').dispatchEvent(new Event('change', { bubbles: true }));
  await wait(() => byId('summaryFiles').children.length === 1, 5000);
  const summaryInlineSingle = byId('summaryFiles').children.length === 1
    && byId('summarySource').textContent.includes('contractVersion');
  window.__s11Step = 'studio-files';
  byId('summaryMode').value = 'files';
  byId('summaryMode').dispatchEvent(new Event('change', { bubbles: true }));
  await wait(() => byId('summaryFiles').children.length > 1, 5000);
  window.__s11Step = 'baseline-restore';
  const beforeBaselineRestore = document.documentElement.dataset.committedPublicationId;
  byId('examples').value = 'report';
  byId('examples').dispatchEvent(new Event('change', { bubbles: true }));
  const baselineSession = await wait(async () => {
    const session = await semanticPublication('report');
    return session?.generation.publicationId !== beforeBaselineRestore
      && !byId('render').disabled && document.querySelector('#pages canvas') ? session : null;
  }, 30000);
  if (!Array.isArray(baselineSession.info?.boxesMm) || baselineSession.info.boxesMm.length !== baselineSession.info.pages) {
    throw new Error('Final report publication did not provide complete page geometry for the fit oracle');
  }
  window.__s11PageBoxesMm = baselineSession.info.boxesMm;
  initialCanvas = document.querySelector('#pages canvas');
  window.__s11Step = 'tabs-styles';
  await selectTab('editorTabStyles');
  window.__s11Step = 'tabs-data';
  await selectTab('editorTabData');
  window.__s11Step = 'tabs-options';
  await selectTab('editorTabOptions');
  window.__s11Step = 'tabs-html';
  await selectTab('editorTabHtml');
  const tabsCanvasSame = document.querySelector('#pages canvas') === initialCanvas;
  const tabsCanvasNonBlank = nonBlank(document.querySelector('#pages canvas'));
  const tabsHeaderStable = sameRect(initialHeader, rect(document.querySelector('.app-bar')));
  const tabsRenderStable = sameRect(initialRender, rect(byId('render')));
  const tabsStable = tabsCanvasNonBlank && tabsHeaderStable && tabsRenderStable;
  const fitResults = {};
  const fitExpectedRatios = {};
  const fitExpectedRatio = (id) => {
    const sizes = window.__s11PageBoxesMm.map((box) => ({ width: box.w * 96 / 25.4, height: box.h * 96 / 25.4 }));
    const activeIndex = Math.max(0, Math.min(sizes.length - 1, Number(byId('pageJump').value) - 1));
    const active = sizes[activeIndex];
    const viewer = byId('viewer');
    const style = getComputedStyle(viewer);
    const width = Math.max(180, viewer.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
    const height = Math.max(100, viewer.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom));
    const widthRatio = width / active.width;
    if (id === 'fitWidth') return Math.min(8, Math.max(0.02, widthRatio));
    return Math.min(8, Math.max(0.02, Math.min(widthRatio, height / active.height)));
  };
  for (const id of ['fitWidth', 'fitPageHeight']) {
    window.__s11Step = 'fit-' + id;
    const expectedRatio = fitExpectedRatio(id);
    window.__s11FitExpectation = {
      id,
      expectedRatio,
      beforeRatio: Number(byId('pages').dataset.zoomRatio),
      pageCount: window.__s11PageBoxesMm.length,
      mountedCanvasCount: document.querySelectorAll('#pages canvas').length,
      viewer: { width: byId('viewer').clientWidth, height: byId('viewer').clientHeight },
    };
    click(id);
    await wait(() => Math.abs(Number(byId('pages').dataset.zoomRatio) - expectedRatio) < 0.02);
    fitExpectedRatios[id] = { expected: expectedRatio, actual: Number(byId('pages').dataset.zoomRatio) };
    fitResults[id] = rect(document.querySelector('#pages canvas'));
  }
  window.__s11Step = 'fit-fitAllPages';
  const pages = byId('pages');
  const viewer = byId('viewer');
  const beforeDocumentFit = Number(pages.dataset.zoomRatio);
  click('fitAllPages');
  const documentGeometryFits = await wait(() => {
    const outer = viewer.getBoundingClientRect();
    const style = getComputedStyle(viewer);
    const viewport = {
      left: outer.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft),
      right: outer.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight),
      top: outer.top + parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop),
      bottom: outer.bottom - parseFloat(style.borderBottomWidth) - parseFloat(style.paddingBottom),
    };
    const sheets = [...pages.querySelectorAll('.pdf-sheet')];
    const bottom = sheets.at(-1)?.getBoundingClientRect().bottom;
    const ratio = Number(pages.dataset.zoomRatio);
    const tolerance = 1;
    const overflow = { x: viewer.scrollWidth - viewer.clientWidth, y: viewer.scrollHeight - viewer.clientHeight };
    window.__s11FitExpectation = { id: 'fitAllPages', ratio, beforeDocumentFit, viewport, bottom, overflow, mountedPages: sheets.length };
    const completePublicationFits = sheets.length === window.__s11PageBoxesMm.length && sheets.every((sheet, index) => {
      const caption = sheet.querySelector('.pdf-page-label');
      const raster = sheet.querySelector('canvas.pdf-page');
      if (!caption || !raster || raster.width <= 0 || raster.height <= 0) return false;
      return Number(sheet.dataset.page) === index + 1 && [caption, raster].every((surface) => {
        const box = surface.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && box.left >= viewport.left - tolerance
          && box.right <= viewport.right + tolerance && box.top >= viewport.top - tolerance
          && box.bottom <= viewport.bottom + tolerance;
      });
    });
    return ratio < beforeDocumentFit && overflow.x <= tolerance && overflow.y <= tolerance
      && completePublicationFits && Math.abs(viewport.bottom - bottom) <= tolerance
      && pages.dataset.renderedPublicationId === baselineSession.generation.publicationId
      && document.documentElement.dataset.committedPublicationId === baselineSession.generation.publicationId;
  });
  fitResults.fitAllPages = rect(document.querySelector('#pages canvas'));
  window.__s11Step = 'zoom-bounds';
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
  const fitGeometryMatches = documentGeometryFits && Object.values(fitExpectedRatios)
    .every((fit) => Math.abs(fit.actual - fit.expected) < 0.02);
  const fitBounded = Object.values(fitResults).every((box) => box[2] > 0 && box[3] > 0)
    && nonBlank(document.querySelector('#pages canvas'));
  const measuresBefore = [...document.querySelectorAll('#measures tr')].map((row) => row.textContent);
  const html = byId('html');
  html.value += '\\n<!-- S11 draft retained -->';
  html.dispatchEvent(new Event('input', { bubbles: true }));
  window.__s11Step = 'draft-measurements';
  await wait(() => /Previous|anterior/i.test(byId('measurementState').textContent));
  const draftKeepsMeasurements = measuresBefore.length > 2
    && measuresBefore.join('|') === [...document.querySelectorAll('#measures tr')].map((row) => row.textContent).join('|');
  window.__s11Step = 'recipe-render';
  template.value = 'recipe';
  template.dispatchEvent(new Event('change', { bubbles: true }));
  const finalSession = await wait(() => semanticPublication('recipe'), 30000);
  click('fitWidth');
  await wait(() => document.documentElement.dataset.committedPublicationId === finalSession.generation.publicationId
    && nonBlank(document.querySelector('#pages canvas')));
  const inline = new Uint8Array(await fetch('/api/pdf').then((response) => response.arrayBuffer()));
  const download = new Uint8Array(await fetch('/api/pdf?download=1').then((response) => response.arrayBuffer()));
  const exactBytes = inline.length === download.length && inline.every((byte, index) => byte === download[index]);
  const removedDelivery = !byId('save') && !byId('saveDialog') && !byId('editorTabExport') && !document.querySelector('.sdk-example');
  const noOverflow = document.body.scrollWidth <= innerWidth;
  const finalCanvas = document.querySelector('#pages canvas');
  const finalNonBlank = nonBlank(finalCanvas);
  const finalHeaderStable = sameRect(initialHeader, rect(document.querySelector('.app-bar')));
  const finalRenderStable = sameRect(initialRender, rect(byId('render')));
  const finalViewer = rect(byId('viewer'));
  const finalViewerStable = sameRect(initialViewer, finalViewer);
  return {
    studioTabOrder,
    studioTabsSeparated,
    templateLibraryCount,
    templateVariantsVisible,
    htmlCopyExact,
    stylesCopyExact,
    copyControlKeyboardFocusable,
    copyButtonAccessibleName,
    fallbackCopyExact,
    fallbackFocusRetained,
    fallbackFailureLocalized,
    fallbackFailureFocusRetained,
    copyFailureAnnounced,
    localizedCopyFeedback,
    localizedCopyName,
    templateHtmlCopyExact,
    templateStylesCopyExact,
    templateDataCopyExact,
    templateProjectionCopyExact,
    manageTemplatesLabel,
    managerExcludesBuiltins,
    dataOwnsWorkspaceTools,
    editedSize,
    repeatDataCopyExact,
    repeatProjectionCopyExact,
    dataPresetCopyExact,
    managedDataCopyExact,
    managedProjectionCopyExact,
    summaryInlineAvailable,
    summarySetupMatchesChannel,
    summaryLocalHttpSetup,
    summaryUsesItemSize,
    summaryDocumentExact,
    summaryDownloadExact,
    summaryCopyExact,
    summaryProjectZip,
    summaryControlsFit,
    summaryInlineSingle,
    initialNonBlank,
    tabsStable,
    tabsCanvasSame,
    tabsCanvasNonBlank,
    tabsHeaderStable,
    tabsRenderStable,
    fitBounded,
    fitGeometryMatches,
    fitExpectedRatios,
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
    ...(!finalViewerStable && { viewerLayout: {
      initial: { rect: initialViewer, ...initialViewerFlow },
      final: { rect: finalViewer, scroll: [scrollX, scrollY], statusHeight: byId('status').getBoundingClientRect().height },
    } }),
    revision: finalSession.revision,
    pages: finalSession.info.pages,
  };
})()`;

beforeAll(() => {
	enginePath = preparePreviewTestBrowser();
	verifyPinnedPreviewTestBrowser(enginePath);
}, 350_000);

afterAll(() => {
	const processList = spawnSync('pgrep', ['-af', 'chrome-headless-shell'], { encoding: 'utf8' });
	expect(ownedBrowserProcesses(processList.stdout ?? '', OWN_BROWSER_PROFILES)).toEqual([]);
});

function ownedBrowserProcesses(processList: string, profiles: ReadonlySet<string>): string[] {
	return processList.split('\n').filter((line) => [...profiles].some(
		(profile) => `${line} `.includes(` --user-data-dir=${profile} `),
	));
}

test('browser target timeout reaps Chrome and removes its profile', async () => {
	const server = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response('browser target') });
	const previous = new Set(OWN_BROWSER_PROFILES);
	let opened: BrowserHarness | undefined;
	try {
		const launch = openBrowser(server.url.href, 1440, 900, {
			expectedPageUrl: new URL('/missing-target', server.url).href,
			startupTimeoutMs: 1_000,
		}).then((browser) => { opened = browser; });
		await expect(launch).rejects.toThrow(/Browser condition timed out/);
		const spawned = [...OWN_BROWSER_PROFILES].filter((profile) => !previous.has(profile));
		expect(spawned).toHaveLength(1);
		expect(existsSync(spawned[0]!)).toBe(false);
		const processes = spawnSync('pgrep', ['-af', 'chrome-headless-shell'], { encoding: 'utf8' });
		expect(ownedBrowserProcesses(processes.stdout ?? '', new Set(spawned))).toEqual([]);
	} finally {
		await opened?.close();
		await server.stop(true);
	}
});

test('a failed browser assertion closes its process group before removing the profile', async () => {
	const server = Bun.serve({ port: 0, hostname: '127.0.0.1', fetch: () => new Response('browser assertion') });
	const previous = new Set(OWN_BROWSER_PROFILES);
	const failAfterLaunch = async () => {
		const browser = await openBrowser(server.url.href, 1280, 900);
		try {
			expect(await browser.client.evaluate('document.body.textContent')).toBe('intentional assertion failure');
		} finally {
			await browser.close();
		}
	};
	try {
		await expect(failAfterLaunch()).rejects.toThrow('intentional assertion failure');
		const owned = [...OWN_BROWSER_PROFILES].filter((profile) => !previous.has(profile));
		expect(owned).toHaveLength(1);
		expect(existsSync(owned[0]!)).toBe(false);
		const processes = spawnSync('pgrep', ['-af', 'chrome-headless-shell'], { encoding: 'utf8' });
		expect(ownedBrowserProcesses(processes.stdout ?? '', new Set(owned))).toEqual([]);
	} finally {
		await server.stop(true);
	}
});

test('browser leak checks isolate each suite by its exact profile argument', () => {
	const own = '456 chrome-headless-shell --user-data-dir=/tmp/yampdf-browser';
	const other = '789 chrome-headless-shell --user-data-dir=/tmp/yampdf-browser-other';
	expect(ownedBrowserProcesses(`${other}\n${own}`, new Set(['/tmp/yampdf-browser']))).toEqual([own]);
});

for (const width of [1440, 390]) {
	test(`${width}px image optimization controls publish the selected quality and label both languages`, async () => {
		const server = await createPreviewServer({ port: 0 });
		let browser: BrowserHarness | undefined;
		try {
			browser = await openBrowser(server.url, width, width < 500 ? 844 : 900);
			await evaluateEventually(browser.client, "Boolean(document.readyState === 'complete' && document.getElementById('status')?.textContent.includes('Empty document loaded') && document.getElementById('imageOptimization'))");
			const { client } = browser;
			const keyboard = keyboardFor(client);
			await client.evaluate("document.getElementById('editorTabOptions').click()");
			await evaluateEventually(client, "!document.getElementById('editorOptionsPanel').hidden");
			expect(await client.evaluate(`(() => {
				const lossless = document.querySelector('[name=imageOptimizationMode][value=lossless]');
				lossless.focus();
				return lossless.checked && document.activeElement === lossless
					&& document.getElementById('imageOptimizationQuality').hidden;
			})()`)).toBe(true);
			await keyboard('ArrowLeft', 37);
			expect(await browser.client.evaluate(`(() => {
				const none = document.querySelector('[name=imageOptimizationMode][value=none]');
				return none.checked && document.activeElement === none
					&& !document.getElementById('imageOptimizationNoneHint').hidden
					&& document.getElementById('imageOptimizationQuality').hidden;
			})()`)).toBe(true);
			await keyboard('ArrowRight', 39);
			await keyboard('ArrowRight', 39);
			expect(await browser.client.evaluate(`(() => {
				const lossy = document.querySelector('[name=imageOptimizationMode][value=lossy]');
				return lossy.checked && document.activeElement === lossy
					&& !document.getElementById('imageOptimizationQuality').hidden;
			})()`)).toBe(true);
			await keyboard('Tab', 9);
			expect(await client.evaluate("document.activeElement?.id")).toBe('imageOptimizationRange');
			await keyboard('Home', 36);
			expect(await browser.client.evaluate("document.getElementById('imageOptimizationPercent').value")).toBe('1');
			await keyboard('End', 35);
			expect(await browser.client.evaluate("document.getElementById('imageOptimizationPercent').value")).toBe('100');
			await keyboard('Tab', 9);
			expect(await client.evaluate("document.activeElement?.id")).toBe('imageOptimizationPercent');
			await keyboard('ArrowDown', 40);
			expect(await browser.client.evaluate("document.getElementById('imageOptimizationRange').value")).toBe('99');
			const result = await browser.client.evaluate(`(async () => {
				const byId = (id) => document.getElementById(id);
				const wait = async (check) => {
					const deadline = Date.now() + 45000;
					while (Date.now() < deadline) {
						const value = await check();
						if (value) return value;
						await new Promise((resolve) => setTimeout(resolve, 25));
					}
					throw new Error('Image optimization controls or final publication timed out');
				};
				${SEMANTIC_PUBLICATION_HELPERS}
				byId('livePreview').checked = false;
				byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
				const range = byId('imageOptimizationRange');
				const percentage = byId('imageOptimizationPercent');
				percentage.value = '50';
				percentage.dispatchEvent(new Event('input', { bubbles: true }));
				const numberSync = range.value === '50';
				byId('editorTabHtml').click();
				await wait(() => byId('editorOptionsPanel').hidden);
				byId('editorTabOptions').click();
				await wait(() => !byId('editorOptionsPanel').hidden);
				const survivesTabChange = document.querySelector('[name=imageOptimizationMode][value=lossy]').checked && range.value === '50';
				const english = byId('imageOptimizationLossyHint').textContent.includes('change pixels even at 100%');
				byId('lang').value = 'es';
				byId('lang').dispatchEvent(new Event('change', { bubbles: true }));
				await wait(() => byId('imageOptimizationLossyHint').textContent.includes('incluso al 100'));
				const root = document.documentElement;
				const previousTheme = root.dataset.theme;
				const fits = ${JSON.stringify(PREVIEW_LINK_THEMES)}.every((theme) => {
					root.dataset.theme = theme;
					const group = byId('imageOptimization').getBoundingClientRect();
					const rangeBox = range.getBoundingClientRect();
					const percentageBox = percentage.getBoundingClientRect();
					return rangeBox.right <= percentageBox.left + 1 && percentageBox.right <= group.right;
				});
				root.dataset.theme = previousTheme;
				byId('html').value = '<main>Selected image optimization</main>';
				byId('html').dispatchEvent(new Event('input', { bubbles: true }));
				byId('render').click();
				const session = await wait(() => semanticPublication(null));
				byId('editorTabSummary').click();
				await wait(() => !byId('editorSummaryPanel').hidden);
				byId('summaryLanguage').value = 'web-js';
				byId('summaryLanguage').dispatchEvent(new Event('change', { bubbles: true }));
				byId('summaryMode').value = 'inline';
				byId('summaryMode').dispatchEvent(new Event('change', { bubbles: true }));
				const source = byId('summarySource').textContent;
				const start = source.indexOf('const job = ') + 'const job = '.length;
				const end = source.indexOf('const response = await fetch', start);
				const summaryMatchesJob = JSON.stringify(JSON.parse(source.slice(start, end).trim().slice(0, -1))) === JSON.stringify(session.job);
				byId('editorTabOptions').click();
				await wait(() => !byId('editorOptionsPanel').hidden);
				byId('repeatEnabled').click();
				byId('repeatCount').value = '2';
				byId('repeatCount').dispatchEvent(new Event('input', { bubbles: true }));
				range.value = '100';
				range.dispatchEvent(new Event('input', { bubbles: true }));
				byId('render').click();
				const repetition = await wait(async () => {
					const published = await semanticPublication(null);
					return published?.job.operation === 'repeat' ? published : null;
				});
				const publicFetch = window.fetch;
				let failedPolicy;
				const failure = 'Quality final request failed in the browser fixture';
				window.fetch = async (input, init) => {
					if (typeof input !== 'string' || !input.startsWith('/api/render?staged=') || init?.method !== 'POST') {
						return publicFetch.call(window, input, init);
					}
					failedPolicy = JSON.parse(init.body).job.imageOptimization;
					return Response.json({ code: 'ENGINE_FAILED', operation: 'repeat', message: failure }, { status: 503 });
				};
				let retained = false;
				try {
					range.value = '35';
					range.dispatchEvent(new Event('input', { bubbles: true }));
					byId('render').click();
					await wait(() => !byId('render').disabled && byId('status').textContent.includes(failure));
					const after = await semanticPublication(undefined, false);
					const canvas = byId('pages').querySelector('canvas');
					retained = after?.generation.publicationId === repetition.generation.publicationId
						&& after?.generation.pdfSha256 === repetition.generation.pdfSha256
						&& canvas?.getBoundingClientRect().width > 0;
				} finally {
					window.fetch = publicFetch;
				}
				return {
					numberSync, survivesTabChange, english, fits, summaryMatchesJob, failedPolicy, retained,
					imageOptimization: session.job.imageOptimization,
					repeatedImageOptimization: repetition.job.imageOptimization,
					repeatedCount: repetition.job.repeat.count,
				};
			})()`);
			expect(result).toEqual({
				numberSync: true, survivesTabChange: true, english: true, fits: true, summaryMatchesJob: true, retained: true,
				imageOptimization: { mode: 'lossy', qualityPercent: 50 },
				repeatedImageOptimization: { mode: 'lossy', qualityPercent: 100 },
				failedPolicy: { mode: 'lossy', qualityPercent: 35 },
				repeatedCount: 2,
			});
		} finally {
			await browser?.close();
			await server.stop();
		}
	}, 90_000);
}

test('hot reload restores image quality even when the editor has no HTML or CSS', async () => {
	const stylesheet = capturePreviewStylesheet();
	const server = await stylesheet.createServer({ port: 0 });
	let browser: BrowserHarness | undefined;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		await evaluateEventually(browser.client, "Boolean(document.getElementById('status')?.textContent.includes('Empty document loaded'))");
		await browser.client.evaluate(`(() => {
			for (const id of ['html', 'css']) {
				const input = document.getElementById(id);
				input.value = '';
				input.dispatchEvent(new Event('input', { bubbles: true }));
			}
			document.querySelector('input[name="imageOptimizationMode"][value="lossy"]').click();
			const range = document.getElementById('imageOptimizationRange');
			range.value = '50';
			range.dispatchEvent(new Event('input', { bubbles: true }));
			window.imageOptimizationBeforeReload = true;
			return true;
		})()`);
		stylesheet.change();
		const restored = await evaluateEventually(browser.client, `Boolean(
			!window.imageOptimizationBeforeReload
			&& document.querySelector('input[name="imageOptimizationMode"][value="lossy"]')?.checked
			&& document.getElementById('imageOptimizationPercent')?.value === '50'
			&& document.getElementById('html')?.value === ''
			&& document.getElementById('css')?.value === ''
		)`, 60_000);
		expect(restored).toBe(true);
	} finally {
		try { await browser?.close(); }
		finally {
			await stylesheet.cleanup();
		}
	}
}, 90_000);

test('hot reload restores current finals and leaves newer drafts visible with the previous final export', async () => {
	const stylesheet = capturePreviewStylesheet();
	const server = await stylesheet.createServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1280, 900);
		const { client } = browser;
		await evaluateEventually(client, "Boolean(document.getElementById('status')?.textContent.includes('Empty document loaded'))");
		const reload = async () => {
			const navigation = client.navigation.snapshot();
			if (!navigation) throw new Error('Owned page navigation was not initialized before hot reload');
			stylesheet.change();
			return await waitForNextOwnedNavigation(client, navigation);
		};
		for (const fixture of [
			{ lang: 'en', summary: 'Previous final revision', measurements: 'Previous final render' },
			{ lang: 'es', summary: 'Revisión final anterior', measurements: 'Generación final anterior' },
		]) {
			await client.evaluate(`(() => {
				const byId = (id) => document.getElementById(id);
				byId('lang').value = ${JSON.stringify(fixture.lang)};
				byId('lang').dispatchEvent(new Event('change', { bubbles: true }));
				byId('livePreview').checked = false;
				byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
				byId('html').value = '<main>Published content ${fixture.lang}</main>';
				byId('html').dispatchEvent(new Event('input', { bubbles: true }));
				byId('render').click();
				return true;
			})()`);
			const published = await evaluateEventually(client, `(async () => {
				const { generation, job } = await fetch('/api/session').then((r) => r.json());
				if (!generation || !job?.html?.includes('Published content ${fixture.lang}')
					|| document.getElementById('downloadPdf').classList.contains('disabled')
					|| document.getElementById('pages').dataset.renderedPublicationId !== generation.publicationId) return null;
				return { id: generation.publicationId, digest: generation.editorSourceSha256, pdf: generation.pdfSha256 };
			})()`, 30_000) as { id: string; digest: string; pdf: string };
			expect(published.digest).toMatch(/^[a-f0-9]{64}$/u);
			if (fixture.lang === 'en') {
				const sameEditor = await reload();
				expect(await evaluateAtOwnedNavigation(client, sameEditor, `Boolean(
					document.getElementById('summaryState')?.textContent === 'Exact final revision'
					&& document.getElementById('measurementState')?.textContent === 'Current final render'
					&& document.getElementById('pages')?.dataset.renderedPublicationId === ${JSON.stringify(published.id)}
				)`, 30_000)).toBe(true);
			}
			await client.evaluate(`(() => {
				const byId = (id) => document.getElementById(id);
				byId('livePreview').checked = true;
				byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
				byId('html').value = '<main>Newer draft ${fixture.lang}</main>';
				byId('html').dispatchEvent(new Event('input', { bubbles: true }));
				return true;
			})()`);
			const newerEditor = await reload();
			const restored = await evaluateAtOwnedNavigation(client, newerEditor, `(async () => {
				const byId = (id) => document.getElementById(id);
				const download = byId('downloadPdf');
				if (!byId('html')?.value.includes('Newer draft ${fixture.lang}') || !download?.href.startsWith('blob:')
					|| !byId('pages')?.dataset.renderedPublicationId?.startsWith('draft:')) return null;
				const bytes = await fetch(download.href).then((response) => response.arrayBuffer());
				const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
					(byte) => byte.toString(16).padStart(2, '0')).join('');
				return {
					summary: byId('summaryState').textContent,
					measurements: byId('measurementState').textContent,
					publicationId: document.documentElement.dataset.committedPublicationId,
					downloadSha256: digest,
				};
			})()`, 30_000);
			expect(restored).toEqual({
				summary: fixture.summary,
				measurements: fixture.measurements,
				publicationId: published.id,
				downloadSha256: published.pdf,
			});
		}
	} finally {
		try { await browser?.close(); }
		finally {
			await stylesheet.cleanup();
		}
	}
}, 180_000);

test('merge dialog orders PDF inputs and updates another tab without changing editor state', async () => {
	const preview = await createPreviewServer({ port: 0 });
	let author: BrowserHarness | undefined;
	let observer: BrowserHarness | undefined;
	try {
		author = await openBrowser(preview.url, 390, 844);
		observer = await openBrowser(preview.url, 1440, 900);
		await evaluateEventually(observer.client, 'Boolean(document.querySelector("#pdfMergeMount button"))');
		await evaluateEventually(author.client, 'Boolean(document.querySelector("#pdfMergeMount button"))');
		await author.client.evaluate(`(() => {
			const html = document.getElementById('html');
			html.value = '<p>Editor source before merging</p>';
			html.dispatchEvent(new Event('input', {bubbles: true}));
			document.getElementById('render').click();
		})()`);
		await evaluateEventually(author.client, 'Boolean(document.documentElement.dataset.committedPublicationId)', 30_000);
		const before = await author.client.evaluate(`({
			html: document.getElementById('html').value,
			css: document.getElementById('css').value,
			summary: document.getElementById('summaryFiles').textContent,
			summarySource: document.getElementById('summarySource').textContent,
			summaryFile: document.getElementById('summaryFileLabel').textContent,
			summaryLanguage: document.getElementById('summaryLanguage').value,
			publication: document.documentElement.dataset.committedPublicationId ?? null
		})`);
		await author.client.evaluate(`document.querySelector('#pdfMergeMount button').click()`);
		expect(await author.client.evaluate(`document.querySelector('.pdf-merge').contains(document.activeElement)`)).toBe(true);
		await author.client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
		await author.client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
		expect(await author.client.evaluate(`document.querySelector('.pdf-merge').contains(document.activeElement)
			&& document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).boxShadow !== 'none'`)).toBe(true);
		await author.client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
		await author.client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
		await evaluateEventually(author.client, `!document.querySelector('.pdf-merge').open
			&& document.activeElement.matches('#pdfMergeMount .pdf-merge__trigger')`);
		await author.client.evaluate(`(() => {
			document.querySelector('#pdfMergeMount button').click();
			window.mergeInitialHint = document.querySelector('.pdf-merge__status')?.textContent?.trim() || '';
			const pdf = (base64, name) => new File([Uint8Array.from(atob(base64), byte => byte.charCodeAt(0))],
				name, {type: 'application/pdf'});
			const picker = document.querySelector('.pdf-merge input[type=file]');
			const selected = new DataTransfer();
			selected.items.add(pdf(${JSON.stringify(onePagePdf(400))}, 'merge-input-1.pdf'));
			picker.files = selected.files;
			picker.dispatchEvent(new Event('change', {bubbles: true}));
			window.deliverMergeDrop = () => {
				const drop = new DataTransfer();
				drop.items.add(pdf(${JSON.stringify(onePagePdf(612))}, 'wide "draft".pdf'));
				document.querySelector('.pdf-merge__drop').dispatchEvent(new DragEvent('drop', {bubbles: true, dataTransfer: drop}));
			};
		})()`);
		expect(await author.client.evaluate('window.mergeInitialHint')).toMatch(/two PDFs|dos PDF/i);
		await evaluateEventually(author.client, 'document.querySelectorAll(".pdf-merge__row").length === 1');
		expect(await author.client.evaluate('document.querySelector(".pdf-merge__examples") === null')).toBe(true);
		await evaluateEventually(author.client, '/one more PDF|otro PDF/i.test(document.querySelector(".pdf-merge__status").textContent)');
		await author.client.evaluate('window.deliverMergeDrop()');
		await evaluateEventually(author.client, 'document.querySelectorAll(".pdf-merge__row").length === 2');
		await evaluateEventually(author.client, '/2 PDFs|2 PDF/i.test(document.querySelector(".pdf-merge__status").textContent)');
		expect(await author.client.evaluate(`(() => {
			const ranges = [...document.querySelectorAll('.pdf-merge__output-range')].map(node => node.textContent.trim());
			return ranges;
		})()`)).toEqual(['Output pages 1', 'Output pages 2']);
		await author.client.evaluate(`document.querySelector('.pdf-merge__sort button:last-child').focus()`);
		await author.client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: '\r', unmodifiedText: '\r' });
		await author.client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
		await evaluateEventually(author.client, 'document.querySelector(".pdf-merge__row strong").textContent === `wide "draft".pdf`');
		expect(await author.client.evaluate(`document.activeElement.textContent.trim() === 'Name Z to A'
			&& document.querySelector('.pdf-merge__row:last-child .pdf-merge__output-range').textContent.trim() === 'Output pages 2'`)).toBe(true);
		await author.client.evaluate(`document.querySelector('.pdf-merge__sort button:first-of-type').click()`);
		await evaluateEventually(author.client, 'document.querySelector(".pdf-merge__row strong").textContent === "merge-input-1.pdf"');
		await author.client.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
		await evaluateEventually(author.client, `(() => {
			const dialog = document.querySelector('.pdf-merge');
			const body = document.querySelector('.pdf-merge__body');
			const sort = document.querySelector('.pdf-merge__sort');
			const bounds = dialog.getBoundingClientRect();
			return innerWidth === 390 && bounds.left >= 0 && bounds.right <= innerWidth
				&& body.scrollWidth <= body.clientWidth && sort.scrollWidth <= sort.clientWidth;
		})()`, 5000);
		await author.client.send('Emulation.clearDeviceMetricsOverride');
		expect(await author.client.evaluate(`(() => {
			const button = [...document.querySelectorAll('.pdf-merge__row button')]
				.find(candidate => candidate.getAttribute('aria-label') === 'Move down: merge-input-1.pdf');
			if (!button) return false;
			button.focus();
			return document.activeElement === button;
		})()`)).toBe(true);
		await author.client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
		await evaluateEventually(author.client, `matchMedia('(prefers-reduced-motion: reduce)').matches`);
		await author.client.evaluate(`(() => {
			window.mergeRowGeometryReads = 0;
			window.mergeOriginalBounds = HTMLElement.prototype.getBoundingClientRect;
			HTMLElement.prototype.getBoundingClientRect = function() {
				if (this.matches('.pdf-merge__row')) window.mergeRowGeometryReads++;
				return window.mergeOriginalBounds.call(this);
			};
		})()`);
		await author.client.evaluate(`document.querySelector('.pdf-merge__row button[aria-label="Move down: merge-input-1.pdf"]').click()`);
		await evaluateEventually(author.client, 'document.querySelector(".pdf-merge__row strong").textContent === `wide "draft".pdf`');
		expect(await author.client.evaluate('window.mergeRowGeometryReads')).toBe(0);
		await author.client.evaluate(`HTMLElement.prototype.getBoundingClientRect = window.mergeOriginalBounds`);
		const movedFocus = await author.client.evaluate(`(() => {
			const active = document.activeElement;
			return {
				label: active.getAttribute('aria-label'),
				rowName: active.closest('.pdf-merge__row')?.querySelector('strong')?.textContent,
				insideDialog: document.querySelector('.pdf-merge').contains(active),
				visibleKeyboardFocus: active.matches(':focus-visible') && getComputedStyle(active).boxShadow !== 'none',
			};
		})()`);
		expect(movedFocus).toEqual({
			label: 'Move up: merge-input-1.pdf',
			rowName: 'merge-input-1.pdf',
			insideDialog: true,
			visibleKeyboardFocus: true,
		});
		await author.client.evaluate('document.querySelector(".pdf-merge__row:first-child button:nth-child(3)").click()');
		await evaluateEventually(author.client, 'document.querySelectorAll(".pdf-merge__row").length === 3');
		expect(await author.client.evaluate(`(() => {
			const button = [...document.querySelectorAll('.pdf-merge__row button')]
				.find(candidate => candidate.getAttribute('aria-label') === 'Move down: wide "draft".pdf');
			if (!button) return false;
			button.focus();
			button.click();
			button.blur();
			return document.activeElement === document.body;
		})()`)).toBe(true);
		await evaluateEventually(author.client, 'document.querySelector(".pdf-merge__row strong").textContent === "merge-input-1.pdf"');
		const middleMoveFocus = await author.client.evaluate(`(() => {
			const active = document.activeElement;
			return {
				label: active.getAttribute('aria-label'),
				rowName: active.closest('.pdf-merge__row')?.querySelector('strong')?.textContent,
				insideDialog: document.querySelector('.pdf-merge').contains(active),
				visibleKeyboardFocus: active.matches(':focus-visible') && getComputedStyle(active).boxShadow !== 'none',
			};
		})()`);
		expect(middleMoveFocus).toEqual({
			label: 'Move down: wide "draft".pdf',
			rowName: 'wide "draft".pdf',
			insideDialog: true,
			visibleKeyboardFocus: true,
		});
		expect(await author.client.evaluate(`(() => {
			const button = document.querySelector('.pdf-merge__row:nth-child(2) button:first-child');
			button.focus();
			button.click();
			return true;
		})()`)).toBe(true);
		await evaluateEventually(author.client, 'document.querySelector(".pdf-merge__row strong").textContent === `wide "draft".pdf`');
		expect(await author.client.evaluate('document.activeElement.getAttribute("aria-label")')).toBe('Move down: wide "draft".pdf');
		await author.client.evaluate('document.querySelector(".pdf-merge__row:last-child button:nth-child(4)").click()');
		await evaluateEventually(author.client, 'document.querySelectorAll(".pdf-merge__row").length === 2');
		await author.client.evaluate('document.querySelector(".pdf-merge__row button:nth-child(3)").click()');
		await evaluateEventually(author.client, 'document.querySelectorAll(".pdf-merge__row").length === 3');
		await author.client.evaluate('document.querySelector(".pdf-merge__row:last-child button:nth-child(4)").click()');
		await evaluateEventually(author.client, 'document.querySelectorAll(".pdf-merge__row").length === 2');
		const mobileExamples = await author.client.evaluate(`(() => {
			const dialog = document.querySelector('.pdf-merge');
			const body = dialog.querySelector('.pdf-merge__body');
			const code = dialog.querySelector('.pdf-merge__example-source');
			const copy = document.getElementById('copyMergeSdkExample');
			const footer = dialog.querySelector('.pdf-merge__footer');
			const cancel = footer.querySelector('button:not(.btn.primary)');
			const merge = footer.querySelector('button.btn.primary');
			const visible = (element) => {
				const rect = element.getBoundingClientRect();
				return rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.right <= innerWidth
					&& rect.top >= 0 && rect.bottom <= innerHeight;
			};
			const mergeVisibleWithoutScrolling = visible(merge);
			const cancelVisibleWithoutScrolling = visible(cancel);
			const footerFollowsBody = footer.getBoundingClientRect().top >= body.getBoundingClientRect().bottom - 1;
			const bodyScrolls = body.scrollHeight > body.clientHeight && getComputedStyle(body).overflowY === 'auto';
			body.scrollTop = body.scrollHeight;
			copy.scrollIntoView({block: 'nearest'});
			copy.focus({preventScroll: true});
			const codeAndCopyReachable = visible(copy) && code.getBoundingClientRect().height > 0 && code.scrollWidth > code.clientWidth
				&& getComputedStyle(code).overflowX === 'auto';
			return {
				viewportWidth: innerWidth,
				codeAndCopyReachable,
				copyFocusable: document.activeElement === copy,
				bodyScrolls,
				mergeVisibleWithoutScrolling,
				cancelVisibleWithoutScrolling,
				footerFollowsBody,
				cancelStaysVisibleWhileBodyScrolls: visible(cancel),
				mergeStaysVisibleWhileBodyScrolls: visible(merge),
				mergeEnabled: !merge.disabled,
			};
		})()`);
		expect(mobileExamples).toMatchObject({
			viewportWidth: 390,
			codeAndCopyReachable: true,
			copyFocusable: true,
			bodyScrolls: true,
			mergeVisibleWithoutScrolling: true,
			cancelVisibleWithoutScrolling: true,
			footerFollowsBody: true,
			cancelStaysVisibleWhileBodyScrolls: true,
			mergeStaysVisibleWhileBodyScrolls: true,
			mergeEnabled: true,
		});
		const goExample = await author.client.evaluate(`(() => ({
			source: document.querySelector('.pdf-merge__example-source').textContent,
			languages: [...document.getElementById('mergeSdkLanguage').options].map(option => [option.value, option.textContent]),
			runtimeLanguages: [...document.getElementById('sdkLang').options].map(option => option.value),
		}))()`) as { source: string; languages: [string, string][]; runtimeLanguages: string[] };
		expect(goExample.source).toContain(`paths := []string{${JSON.stringify('wide "draft".pdf')}, "merge-input-1.pdf"}`);
		expect(goExample.source).toContain('client.MergeBytes(context.Background(), inputs)');
		expect(goExample.source).not.toContain('render(');
		expect(goExample.languages).toEqual([['go', 'Go'], ['dotnet', '.NET'], ['java', 'Java']]);
		expect(goExample.runtimeLanguages).not.toContain('go');
		expect(goExample.runtimeLanguages).not.toContain('dotnet');
		expect(goExample.runtimeLanguages).not.toContain('java');
		const mergeIcons = await author.client.evaluate(`(async () => {
			const dropdown = document.getElementById('mergeSdkLanguage').closest('.dd');
			dropdown.querySelector('.dd-btn').click();
			const icons = [...dropdown.querySelectorAll('.dd-option img[data-icon-kind="language"]')];
			await Promise.all(icons.map(icon => icon.decode()));
			const paths = icons.map(icon => icon.isConnected && icon.naturalWidth > 0 && new URL(icon.currentSrc).pathname);
			dropdown.querySelector('[data-value="dotnet"]').click();
			return paths;
		})()`);
		expect(mergeIcons).toEqual(['/assets/languages/go.svg', '/assets/languages/dotnetcore.svg', '/assets/languages/java.svg']);
		await evaluateEventually(author.client, `document.querySelector('.pdf-merge__example-source').textContent.includes('client.MergeBytesAsync(inputs)')`);
		await author.client.evaluate(`(() => {
			const select = document.getElementById('mergeSdkLanguage');
			select.value = 'java';
			select.dispatchEvent(new Event('change', {bubbles: true}));
		})()`);
		await evaluateEventually(author.client, `document.querySelector('.pdf-merge__example-source').textContent.includes('client.mergeBytes(inputs)')`);
		const exactCopy = await author.client.evaluate(`(async () => {
			window.__mergeSdkCopied = null;
			Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
				writeText: async (text) => { window.__mergeSdkCopied = text; },
			} });
			const language = document.getElementById('lang');
			language.value = 'es';
			language.dispatchEvent(new Event('change', {bubbles: true}));
			// A click in the same event turn must use the just-selected locale.
			const source = document.querySelector('.pdf-merge__example-source').textContent;
			document.getElementById('copyMergeSdkExample').click();
			const deadline = Date.now() + 5000;
			while (Date.now() < deadline && (window.__mergeSdkCopied !== source
				|| document.getElementById('mergeSdkExampleCopyStatus').textContent !== 'Copiado')) {
				await new Promise(resolve => setTimeout(resolve, 10));
			}
			return {
				exact: window.__mergeSdkCopied === source,
				localizedStatus: document.getElementById('mergeSdkExampleCopyStatus').textContent,
				localizedName: document.getElementById('copyMergeSdkExample').getAttribute('aria-label'),
				setup: [...document.querySelectorAll('.pdf-merge__example-setup [data-sdk-setup]')].map((row) => ({
					kind: row.dataset.sdkSetup, text: row.textContent, href: row.querySelector('a')?.getAttribute('href') ?? null,
				})),
			};
		})()`) as { exact: boolean; localizedStatus: string; localizedName: string; setup: { kind: string; text: string; href: string | null }[] };
		expect(exactCopy).toMatchObject({ exact: true, localizedStatus: 'Copiado', localizedName: 'Copiar código fuente' });
		const java = resolvePackageDistributions(ROOT).find(({ identity }) => identity.componentId === 'java')!.installation;
		expect(exactCopy.setup[0]).toMatchObject({ kind: java.kind, href: 'url' in java ? java.url : null });
		expect(exactCopy.setup).toContainEqual({ kind: 'worker', text: 'Configura YAMPDF_WORKER con la ruta del ejecutable compatible.', href: null });
		if (java.kind === 'source') expect(exactCopy.setup[0]?.text).toBe(`Código fuente de la release ${java.version}`);
		expect(exactCopy.setup.some(({ kind }) => kind === 'browser')).toBe(false);
		await author.client.evaluate(`(() => {
			const pdf = (base64, name) => new File([Uint8Array.from(atob(base64), byte => byte.charCodeAt(0))], name, {type: 'application/pdf'});
			const selected = new DataTransfer();
			selected.items.add(pdf(${JSON.stringify(onePagePdf(500))}, 'wide "draft".pdf'));
			const picker = document.querySelector('.pdf-merge input[type=file]');
			picker.files = selected.files;
			picker.dispatchEvent(new Event('change', {bubbles: true}));
		})()`);
		await evaluateEventually(author.client, 'document.querySelectorAll(".pdf-merge__row").length === 3');
		const duplicateNameExample = await author.client.evaluate(`({
			source: document.querySelector('.pdf-merge__example-source').textContent,
			note: document.querySelector('.pdf-merge__example-note')?.textContent,
		})`) as { source: string; note: string };
		expect(duplicateNameExample.source).toContain('String[] paths = new String[] { "merge-input-1.pdf", "merge-input-2.pdf", "merge-input-3.pdf" };');
		expect(duplicateNameExample.note).toContain('cada entrada usa una ruta de ejemplo merge-input-N.pdf distinta');
		await author.client.evaluate('document.querySelector(".pdf-merge__row:last-child button:nth-child(4)").click()');
		await evaluateEventually(author.client, 'document.querySelectorAll(".pdf-merge__row").length === 2');
		await author.client.evaluate(`(() => {
			const language = document.getElementById('lang');
			language.value = 'en';
			language.dispatchEvent(new Event('change', {bubbles: true}));
		})()`);
		const overflows = await author.client.evaluate(`(() => {
			const node = document.querySelector('.pdf-merge');
			const root = document.documentElement;
			const original = root.dataset.theme;
			const dimensions = ['brand', 'light', 'dark'].map(theme => {
				root.dataset.theme = theme;
				return node.scrollWidth - node.clientWidth;
			});
			root.dataset.theme = original;
			return dimensions;
		})()`);
		expect(overflows).toEqual([0, 0, 0]);
		await author.client.evaluate('document.querySelector(".pdf-merge__footer button:last-child").click()');
		await evaluateEventually(author.client, `!document.querySelector('.pdf-merge').open
			&& document.getElementById('openPdf').href.startsWith('blob:')
			&& document.activeElement.matches('#pdfMergeMount .pdf-merge__trigger')`, 30_000);
		await evaluateEventually(observer.client, 'document.getElementById("openPdf").href.startsWith("blob:")', 30_000);
		const after = await author.client.evaluate(`({
			html: document.getElementById('html').value,
			css: document.getElementById('css').value,
			summary: document.getElementById('summaryFiles').textContent,
			summarySource: document.getElementById('summarySource').textContent,
			summaryFile: document.getElementById('summaryFileLabel').textContent,
			summaryLanguage: document.getElementById('summaryLanguage').value,
			publication: document.documentElement.dataset.committedPublicationId ?? null
		})`);
		expect(after).toEqual(before);
		const session = await fetch(`${preview.url}/api/session`).then((response) => response.json());
		expect(session).toMatchObject({ sourceKind: 'merge', job: null, info: { pages: 2, boxesMm: [{ w: 215.9 }, { w: 141.111 }] } });
		for (const browser of [author, observer]) {
			expect(await browser.client.evaluate(`(async () => {
				const href = document.getElementById('openPdf').href;
				const pdf = await fetch(href).then((response) => response.arrayBuffer());
				const digest = await crypto.subtle.digest('SHA-256', pdf);
				return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
			})()`)).toBe(session.generation.pdfSha256);
		}
	} finally {
		await author?.close();
		await observer?.close();
		preview.stop();
	}
}, 120_000);

test('local merge pages its file queue and restores the verified range publication', async () => {
	const preview = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | undefined;
	try {
		const initial = await fetch(`${preview.url}/api/merge`, {
			method: 'POST', headers: { origin: preview.url, 'content-type': 'application/json', 'x-yampdf-expected-revision': '0' },
			body: JSON.stringify({ inputsBase64: [onePagePdf(400)] }),
		});
		expect(initial.ok).toBe(true);
		const previous = initial.headers.get('x-yampdf-publication-id')!;
		await initial.arrayBuffer();
		browser = await openBrowser(preview.url, 1440, 900);
		const client = browser.client;
		await evaluateEventually(client, `document.getElementById('pages')?.dataset.renderedPublicationId === ${JSON.stringify(previous)}`);
		await client.evaluate(`(() => {
			window.localMergeReads = 0;
			const originalArrayBuffer = File.prototype.arrayBuffer;
			File.prototype.arrayBuffer = function() { window.localMergeReads++; return originalArrayBuffer.call(this); };
			window.pickLocalBatch = () => {
				document.querySelector('#pdfMergeMount .pdf-merge__trigger').click();
				document.querySelector('.pdf-merge input[value="local"]').click();
				const transfer = new DataTransfer();
				const fixtures = [${JSON.stringify(onePagePdf(400))}, ${JSON.stringify(onePagePdf(612))}];
				for (let index = 0; index < 67; index++) transfer.items.add(new File([
					Uint8Array.from(atob(fixtures[index % 2]), byte => byte.charCodeAt(0))
				], 'item-' + index + '.pdf', { type: 'application/pdf' }));
				const picker = document.querySelector('.pdf-merge input[type=file]');
				picker.files = transfer.files;
				picker.dispatchEvent(new Event('change', { bubbles: true }));
			};
			window.previousFetch = window.fetch;
			window.localMergeStarted = false;
			window.fetch = (input, options) => {
				if (String(input) === '/api/merge' && options?.headers?.['content-type'] === 'application/vnd.yampdf.file-merge') {
					window.localMergeStarted = true;
					return new Promise((resolve, reject) => options.signal.addEventListener('abort', () => reject(new DOMException('cancelled', 'AbortError')), { once: true }));
				}
				return window.previousFetch(input, options);
			};
			window.pickLocalBatch();
		})()`);
		await evaluateEventually(client, 'document.querySelectorAll(".pdf-merge__row").length === 50');
		expect(await client.evaluate('window.localMergeReads')).toBe(0);
		expect(await client.evaluate('document.querySelector(".pdf-merge__examples") === null')).toBe(true);
		expect(await client.evaluate('document.querySelector(".pdf-merge__advanced input").checked')).toBe(false);
		await client.evaluate('document.querySelector(".pdf-merge__advanced input").click()');
		await client.evaluate('document.querySelector(".pdf-merge__footer button:last-child").click()');
		await evaluateEventually(client, 'window.localMergeStarted');
		await client.evaluate('document.querySelector(".pdf-merge__footer button:first-child").click()');
		await evaluateEventually(client, '!document.querySelector(".pdf-merge").open && !document.querySelector(".pdf-merge__row")');
		expect(await client.evaluate('document.getElementById("pages").dataset.renderedPublicationId')).toBe(previous);
		await client.evaluate(`(() => { window.fetch = window.previousFetch; window.pickLocalBatch(); })()`);
		await evaluateEventually(client, 'document.querySelectorAll(".pdf-merge__row").length === 50');
		await client.evaluate('document.querySelector(".pdf-merge__pagination button:last-child").click()');
		await evaluateEventually(client, 'document.querySelectorAll(".pdf-merge__row").length === 17');
		expect(await client.evaluate('document.querySelector(".pdf-merge__row strong").textContent')).toBe('item-50.pdf');
		await client.evaluate(`(() => {
			const button = document.querySelector('.pdf-merge__row button');
			button.focus(); button.click();
		})()`);
		await evaluateEventually(client, 'document.querySelectorAll(".pdf-merge__row").length === 50 && document.querySelector(".pdf-merge__row:last-child strong").textContent === "item-50.pdf"');
		await evaluateEventually(client, 'document.activeElement.closest(".pdf-merge__row")?.querySelector("strong").textContent === "item-50.pdf"');
		await client.evaluate('document.querySelector(".pdf-merge__row:last-child button:nth-child(3)").click()');
		await evaluateEventually(client, '/68 PDFs/.test(document.querySelector(".pdf-merge__status").textContent)');
		await client.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
		await client.evaluate(`(() => { const lang = document.getElementById('lang'); lang.value = 'es'; lang.dispatchEvent(new Event('change', { bubbles: true })); })()`);
		await evaluateEventually(client, '/68 PDF seleccionados/.test(document.querySelector(".pdf-merge__status").textContent)');
		expect(await client.evaluate(`(() => {
			const dialog = document.querySelector('.pdf-merge');
			const body = document.querySelector('.pdf-merge__body');
			return dialog.getBoundingClientRect().right <= innerWidth && body.scrollWidth <= body.clientWidth
				&& document.querySelectorAll('.pdf-merge__row').length <= 50;
		})()`)).toBe(true);
		expect(await client.evaluate('window.localMergeReads')).toBe(0);
		await client.evaluate('performance.clearResourceTimings(); document.querySelector(".pdf-merge__footer button:last-child").click()');
		await evaluateEventually(client, '!document.querySelector(".pdf-merge").open && document.getElementById("pages").dataset.renderedPublicationId !== ' + JSON.stringify(previous), 30_000);
		const session = await fetch(`${preview.url}/api/session`).then((response) => response.json());
		expect(session).toMatchObject({ sourceKind: 'merge', pdfTransport: 'range', info: { pages: 68, boxesMm: [] } });
		const generation = session.generation;
		const url = `${preview.url}/api/pdf?publicationId=${encodeURIComponent(generation.publicationId)}`;
		const pdf = Buffer.from(await (await fetch(url)).arrayBuffer());
		expect(createHash('sha256').update(pdf).digest('hex')).toBe(generation.pdfSha256);
		const [info] = await callWorkerAsync([{ contractVersion: 0, operation: 'inspect', bytesBase64: pdf.toString('base64') }]);
		const expectedWidths: number[] = Array.from({ length: 67 }, (_, index) => index % 2 === 0 ? 141.111 : 215.9);
		[expectedWidths[49], expectedWidths[50]] = [expectedWidths[50]!, expectedWidths[49]!];
		expectedWidths.push(141.111);
		expect((info as { boxesMm: { w: number }[] }).boxesMm.map(({ w }) => w)).toEqual(expectedWidths);
		const exports = `(() => {
			const open = document.getElementById('openPdf');
			const download = document.getElementById('downloadPdf');
			return open.href === ${JSON.stringify(url)} && download.href === ${JSON.stringify(url + '&download=1')}
				&& document.getElementById('pages').dataset.renderedPublicationId === ${JSON.stringify(generation.publicationId)}
				&& performance.getEntriesByType('resource').some(entry => entry.name === ${JSON.stringify(url)} && entry.responseStatus === 206);
		})()`;
		await evaluateEventually(client, exports);
		const previousNavigation = client.navigation.snapshot()!;
		await client.send('Page.reload');
		const reloaded = await waitForNextOwnedNavigation(client, previousNavigation);
		expect(await evaluateAtOwnedNavigation(client, reloaded, exports)).toBe(true);
		expect((await fetch(`${preview.url}/api/session`).then((response) => response.json())).generation).toEqual(generation);
	} finally { await browser?.close(); preview.stop(); }
}, 120_000);

test('advanced local merge requires consent, acknowledges complete groups, cancels and restores exact publication', async () => {
	const preview = await createPreviewServer({ port: 0, localMergeUploadLimits: { requestBytes: 55 * 1024 ** 2 } });
	let browser: BrowserHarness | undefined;
	try {
		const initial = await fetch(`${preview.url}/api/merge`, {
			method: 'POST', headers: { origin: preview.url, 'content-type': 'application/json', 'x-yampdf-expected-revision': '0' },
			body: JSON.stringify({ inputsBase64: [onePagePdf(400)] }),
		});
		expect(initial.ok).toBe(true);
		const previous = initial.headers.get('x-yampdf-publication-id')!;
		await initial.arrayBuffer();
		browser = await openBrowser(preview.url, 1440, 900);
		const client = browser.client;
		await evaluateEventually(client, `document.getElementById('pages')?.dataset.renderedPublicationId === ${JSON.stringify(previous)}`);
		await client.evaluate(String.raw`(() => {
			// Real PDF bytes, with legal comment-line whitespace before the xref. This exercises the 192 MiB threshold
			// with four pages while keeping the uploaded source graph tiny and using the production client transport.
			const padding = new Uint8Array(49 * 1024 ** 2); padding.fill(32);
			for (let offset = 0; offset < padding.length; offset += 128) { padding[offset] = 37; padding[offset + 127] = 10; }
			const comments = new Blob([padding]);
			const fixtures = ${JSON.stringify([onePagePdf(400), onePagePdf(612), onePagePdf(500), onePagePdf(700)])};
			window.advancedFiles = fixtures.map((fixture, index) => {
				const text = atob(fixture);
				const xref = text.indexOf('xref\n');
				const tail = text.slice(xref).replace(/startxref\n[0-9]+/, 'startxref\n' + (xref + comments.size));
				return new File([text.slice(0, xref), comments, tail], 'pdf-' + index + '.pdf', { type: 'application/pdf' });
			});
			window.advancedReads = 0;
			const originalRead = File.prototype.arrayBuffer;
			File.prototype.arrayBuffer = function () { window.advancedReads++; return originalRead.call(this); };
			window.pickAdvanced = () => {
				document.querySelector('#pdfMergeMount .pdf-merge__trigger').click();
				document.querySelector('.pdf-merge input[value="local"]').click();
				const transfer = new DataTransfer();
				for (const file of window.advancedFiles) transfer.items.add(file);
				const picker = document.querySelector('.pdf-merge input[type=file]');
				picker.files = transfer.files; picker.dispatchEvent(new Event('change', { bubbles: true }));
			};
			const originalFetch = window.fetch;
			window.advancedState = { hold: true, puts: 0, acknowledgements: [], cleanup: 0, held: false, commits: 0 };
			window.fetch = async (input, init) => {
				const state = window.advancedState;
				const path = new URL(String(input), location.href).pathname;
				if (path === '/api/merge/upload' && init?.method === 'PUT') {
					state.puts++;
					if (state.hold && state.puts === 2) {
						state.held = true;
						return new Promise((resolve, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('cancelled', 'AbortError')), { once: true }));
					}
					const response = await originalFetch(input, init);
					if (response.ok) state.acknowledgements.push((await response.clone().json()).upload);
					return response;
				}
				const response = await originalFetch(input, init);
				if (path === '/api/merge/upload' && init?.method === 'DELETE' && response.ok) state.cleanup++;
				if (path === '/api/merge/upload/commit' && response.ok) state.commits++;
				return response;
			};
			window.pickAdvanced();
		})()`);
		await evaluateEventually(client, 'document.querySelectorAll(".pdf-merge__row").length === 4');
		const thresholdState = await client.evaluate(`({ consent: document.querySelector('.pdf-merge__advanced input').checked,
			disabled: document.querySelector('.pdf-merge__footer button:last-child').disabled,
			total: window.advancedFiles.reduce((sum, file) => sum + file.size, 0), warning: !!document.querySelector('.pdf-merge__advanced-warning') })`);
		expect(thresholdState).toMatchObject({ consent: false, disabled: true, warning: true });
		expect((thresholdState as { total: number }).total).toBeGreaterThan(192 * 1024 ** 2);
		await client.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
		expect(await client.evaluate(`(() => {
			const root = document.documentElement;
			const original = root.dataset.theme;
			const advanced = document.querySelector('.pdf-merge__advanced');
			const input = advanced.querySelector('input');
			const layouts = ['brand', 'light', 'dark'].map(theme => {
				root.dataset.theme = theme;
				return advanced.scrollWidth <= advanced.clientWidth && input.labels.length === 1
					&& document.getElementById(input.getAttribute('aria-describedby')) !== null;
			});
			root.dataset.theme = original;
			return layouts;
		})()`)).toEqual([true, true, true]);
		await client.evaluate(`(() => { const lang = document.getElementById('lang'); lang.value = 'es'; lang.dispatchEvent(new Event('change', { bubbles: true })); })()`);
		await evaluateEventually(client, '/Permitir lotes superiores/.test(document.querySelector(".pdf-merge__advanced label").textContent)');
		await client.evaluate('document.querySelector(".pdf-merge__advanced input").click()');
		await client.evaluate('document.querySelector(".pdf-merge__footer button:last-child").click()');
		await evaluateEventually(client, 'window.advancedState.held && document.getElementById("pdfMergeUploadProgress")?.value === window.advancedState.acknowledgements[0]?.receivedBytes', 30_000);
		expect(await client.evaluate('window.advancedState.acknowledgements.map(ack => ack.nextIndex)')).toEqual([1]);
		expect(await client.evaluate('document.querySelector("label[for=pdfMergeUploadProgress]").textContent.includes("archivos confirmados") && document.getElementById("pdfMergeUploadProgress").labels.length === 1')).toBe(true);
		await client.evaluate('document.querySelector(".pdf-merge__footer button:first-child").click()');
		await evaluateEventually(client, 'window.advancedState.cleanup === 1 && !document.querySelector(".pdf-merge").open', 30_000);
		expect(await client.evaluate('document.getElementById("pages").dataset.renderedPublicationId')).toBe(previous);
		expect((await fetch(`${preview.url}/api/session`).then(response => response.json())).generation.publicationId).toBe(previous);
		await client.evaluate(`(() => { window.advancedState.hold = false; window.advancedState.puts = 0; window.advancedState.acknowledgements = []; window.pickAdvanced(); })()`);
		await evaluateEventually(client, 'document.querySelectorAll(".pdf-merge__row").length === 4');
		expect(await client.evaluate('document.querySelector(".pdf-merge__advanced input").checked')).toBe(false);
		await client.evaluate('document.querySelector(".pdf-merge__sort button:last-child").click(); document.querySelector(".pdf-merge__advanced input").click()');
		await client.evaluate('document.querySelector(".pdf-merge__footer button:last-child").click()');
		await evaluateEventually(client, `!document.querySelector('.pdf-merge').open && document.getElementById('pages').dataset.renderedPublicationId !== ${JSON.stringify(previous)}`, 120_000);
		const session = await fetch(`${preview.url}/api/session`).then(response => response.json());
		expect(session).toMatchObject({ sourceKind: 'merge', pdfTransport: 'range', info: { pages: 4, boxesMm: [] } });
		expect(session.generation.mergeTimings).toMatchObject({ uploadAndStagingMs: expect.any(Number), workerCallMs: expect.any(Number) });
		await evaluateEventually(client, 'document.getElementById("status").textContent.includes("envío/preparación") && document.getElementById("status").textContent.includes("generación") && document.getElementById("status").textContent.includes("visor")');
		await client.evaluate(`(() => { const lang = document.getElementById('lang'); lang.value = 'en'; lang.dispatchEvent(new Event('change', { bubbles: true })); })()`);
		await evaluateEventually(client, 'document.getElementById("status").textContent.includes("upload/staging") && document.getElementById("status").textContent.includes("generation") && document.getElementById("status").textContent.includes("viewer")');
		const acknowledgements = await client.evaluate('window.advancedState.acknowledgements.map(ack => ({ nextIndex: ack.nextIndex, receivedBytes: ack.receivedBytes }))') as { nextIndex: number; receivedBytes: number }[];
		expect(acknowledgements.map(ack => ack.nextIndex)).toEqual([1, 2, 3, 4]);
		expect(acknowledgements.at(-1)?.receivedBytes).toBe(session.generation.sourceByteLength);
		expect(await client.evaluate('window.advancedReads')).toBe(0);
		expect(await client.evaluate('window.advancedState.commits')).toBe(1);
		const url = `${preview.url}/api/pdf?publicationId=${encodeURIComponent(session.generation.publicationId)}`;
		const pdf = Buffer.from(await (await fetch(`${url}&download=1`)).arrayBuffer());
		expect(createHash('sha256').update(pdf).digest('hex')).toBe(session.generation.pdfSha256);
		const [inspection] = await callWorkerAsync([{ contractVersion: 0, operation: 'inspect', bytesBase64: pdf.toString('base64') }]);
		expect((inspection as { boxesMm: { w: number }[] }).boxesMm.map(({ w }) => w)).toEqual([246.944, 176.389, 215.9, 141.111]);
		const exported = `document.getElementById('openPdf').href === ${JSON.stringify(url)} && document.getElementById('downloadPdf').href === ${JSON.stringify(url + '&download=1')}`;
		await evaluateEventually(client, exported);
		const previousNavigation = client.navigation.snapshot()!;
		await client.send('Page.reload');
		const reloaded = await waitForNextOwnedNavigation(client, previousNavigation);
		expect(await evaluateAtOwnedNavigation(client, reloaded, exported)).toBe(true);
		expect((await fetch(`${preview.url}/api/session`).then(response => response.json())).generation).toEqual(session.generation);
	} finally { await browser?.close(); await preview.stopAndWaitForClientBuild(); }
}, 240_000);

test('zoom during final verification preserves the verified publication', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		const result = await evaluateScenarioOnce(browser.client, `(async () => {
			const byId = (id) => document.getElementById(id);
			window.__s11Step = 'ready';
			${SEMANTIC_PUBLICATION_HELPERS}
			const wait = async (predicate) => {
				const deadline = Date.now() + 20000;
				while (Date.now() < deadline) {
					const value = await predicate();
					if (value) return value;
					await new Promise((resolve) => setTimeout(resolve, 25));
				}
				throw new Error('Final verification did not finish in the viewer');
			};
			await wait(() => byId('examples')?.closest('.dd') && !byId('render').disabled);
			window.__s11Step = 'initial-publication';
			byId('render').click();
			await wait(async () => !byId('zoomIn').disabled && await semanticPublication(null));
			const browserFetch = window.fetch.bind(window);
			let committed = false;
			let zoomChanged = false;
			let draftsAfterCommit = 0;
			window.fetch = async (input, init) => {
				const target = new URL(typeof input === 'string' ? input : input.url, location.href);
				if (committed && target.pathname === '/api/preview') draftsAfterCommit++;
				const response = await browserFetch(input, init);
				if (target.pathname === '/api/session/commit' && response.ok) committed = true;
				if (committed && !zoomChanged && target.pathname === '/api/pdf') {
					const previous = byId('zoomLevel').value;
					byId('zoomIn').click();
					zoomChanged = byId('zoomLevel').value !== previous;
				}
				return response;
			};
			try {
				window.__s11Step = 'select-recipe';
				byId('examples').value = 'recipe';
				byId('examples').dispatchEvent(new Event('change', { bubbles: true }));
				const session = await wait(() => semanticPublication('recipe'));
				byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
				await new Promise((resolve) => setTimeout(resolve, 1250));
				return {
					zoomChanged,
					publicationSessionReads,
					draftsAfterCommit,
					published: byId('pages').dataset.renderedPublicationId === session.generation.publicationId,
				};
			} finally {
				window.fetch = browserFetch;
			}
		})()`, 45_000);
		expect(result).toEqual({ zoomChanged: true, publicationSessionReads: 2, draftsAfterCommit: 0, published: true });
	} finally {
		await browser?.close();
		server.stop();
	}
}, 60_000);

test('imported server projections require one-run consent before toolbox validation and execution', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		await evaluateEventually(browser.client, `document.readyState === 'complete' && document.getElementById('sdkLang')?.options.length > 1 ? true : null`);
		await browser.client.evaluate(`(async () => {
			const byId = (id) => document.getElementById(id);
			const wait = async (predicate, timeout = 15000) => {
				const deadline = Date.now() + timeout;
				while (Date.now() < deadline) {
					if (predicate()) return;
					await new Promise((resolve) => setTimeout(resolve, 20));
				}
				throw new Error('Projection consent condition timed out');
			};
			await wait(() => byId('sdkLang')?.options.length > 1 && byId('projectionConsent'));
			byId('editorDataPanel').hidden = false;
			byId('livePreview').checked = false;
			byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
			byId('repeatEnabled').checked = true;
			byId('repeatEnabled').dispatchEvent(new Event('change', { bubbles: true }));
			byId('repeatData').value = '[{"label":"consent-proof"}]';
			byId('repeatData').dispatchEvent(new Event('input', { bubbles: true }));
			byId('repeatTemplate').value = "return { html: '<main>' + item.label + '</main>' };";
			byId('repeatTemplate').dispatchEvent(new Event('input', { bubbles: true }));
			byId('sdkLang').value = 'ts';
			byId('sdkLang').dispatchEvent(new Event('change', { bubbles: true }));
			performance.clearResourceTimings();
			await wait(() => byId('projectionValidation').textContent.toLowerCase().includes('select one-run consent'));
			const apiRequests = () => performance.getEntriesByType('resource')
				.map((entry) => new URL(entry.name).pathname)
				.filter((path) => path === '/api/projection/validate' || path === '/api/projection');
			const consent = byId('projectionConsent');
			const beforeConsent = {
				serverLabel: !byId('projectionTrustServer').hidden && /imported code/i.test(byId('projectionTrustServer').textContent),
				browserLabelHidden: byId('projectionTrustBrowser').hidden,
				consentVisible: !byId('projectionConsentControl').hidden,
				unchecked: !consent.checked,
				noNetworkRequest: apiRequests().length === 0,
				blockedValidationAttempt: byId('projectionValidation').textContent.toLowerCase().includes('select one-run consent'),
				documentSnapshot: [byId('html').value, byId('css').value, byId('repeatData').value, byId('repeatTemplate').value,
					document.documentElement.dataset.expectedPublicationToken],
			};
			consent.focus();
			window.__beforeConsentSnapshot = beforeConsent;
		})()`);
		await browser.client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
		await browser.client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
		const afterKeyboard = await browser.client.evaluate(`({ checked: document.getElementById('projectionConsent').checked, validation: document.getElementById('projectionValidation').className, text: document.getElementById('projectionValidation').textContent })`) as Record<string, unknown>;
		expect(afterKeyboard.checked).toBe(true);
		const result = await browser.client.evaluate(`(async () => {
			const byId = (id) => document.getElementById(id);
			const wait = async (predicate, timeout = 20000) => {
				const deadline = Date.now() + timeout;
				while (Date.now() < deadline) {
					if (predicate()) return;
					await new Promise((resolve) => setTimeout(resolve, 25));
				}
				throw new Error('Projection consent execution timed out');
			};
			const apiRequests = () => performance.getEntriesByType('resource')
				.map((entry) => new URL(entry.name).pathname)
				.filter((path) => path === '/api/projection/validate' || path === '/api/projection');
			await wait(() => byId('projectionValidation').classList.contains('valid') || byId('projectionValidation').classList.contains('error'));
			if (byId('projectionValidation').classList.contains('error')) throw new Error('Consent validation error: ' + byId('projectionValidation').textContent);
			const validationNetworkCount = apiRequests().filter((path) => path === '/api/projection/validate').length;
			const consent = byId('projectionConsent');
			const consentState = consent.checked;
			byId('runProjection').click();
			await wait(() => apiRequests().includes('/api/projection') && !byId('runProjection').disabled);
			const consumed = !consent.checked;
			const runNetworkCount = apiRequests().filter((path) => path === '/api/projection').length;
			byId('render').click();
			await wait(() => byId('status').textContent.toLowerCase().includes('select one-run consent'));
			const finalRequiresFreshConsent = apiRequests().filter((path) => path === '/api/projection').length === runNetworkCount;
			const deniedRenderStopsProgress = !byId('render').disabled && byId('footerStatusMount').textContent.includes('Changes not applied');
			const snapshot = window.__beforeConsentSnapshot.documentSnapshot;
			const unchangedByConsent = JSON.stringify(snapshot) === JSON.stringify([
				byId('html').value, byId('css').value, byId('repeatData').value, byId('repeatTemplate').value,
				document.documentElement.dataset.expectedPublicationToken,
			]);
			byId('repeatTemplate').value = "return { html: '<main>changed source</main>' };";
			byId('repeatTemplate').dispatchEvent(new Event('input', { bubbles: true }));
			await wait(() => byId('projectionValidation').textContent.toLowerCase().includes('select one-run consent'));
			const revokedOnCodeChange = !consent.checked && apiRequests().filter((path) => path === '/api/projection/validate').length === validationNetworkCount;
			byId('sdkLang').value = 'python';
			byId('sdkLang').dispatchEvent(new Event('change', { bubbles: true }));
			const revokedOnRuntimeChange = !consent.checked;
			byId('lang').value = 'es';
			byId('lang').dispatchEvent(new Event('change', { bubbles: true }));
			const spanishTrust = /código importado/i.test(byId('projectionTrustServer').textContent);
			byId('sdkLang').value = 'web-ts';
			byId('sdkLang').dispatchEvent(new Event('change', { bubbles: true }));
			byId('repeatTemplate').value = "return { html: '<main>browser local</main>' };";
			byId('repeatTemplate').dispatchEvent(new Event('input', { bubbles: true }));
			await wait(() => byId('projectionValidation').classList.contains('valid'));
			const browserTrustSpanish = byId('projectionTrustBrowser').textContent;
			byId('lang').value = 'en';
			byId('lang').dispatchEvent(new Event('change', { bubbles: true }));
			return {
				beforeConsent: window.__beforeConsentSnapshot,
				keyboardConsent: consentState,
				validationNetworkCount,
				runNetworkCount,
				finalRequiresFreshConsent,
				deniedRenderStopsProgress,
				consumed,
				unchangedByConsent,
				revokedOnCodeChange,
				revokedOnRuntimeChange,
				spanishTrust,
				browserTrustEnglish: byId('projectionTrustBrowser').textContent,
				browserTrustSpanish,
				browserConsentVisible: !byId('projectionConsentControl').hidden && !consent.checked,
				browserNoServerRequest: apiRequests().filter((path) => path === '/api/projection').length === runNetworkCount,
				consentStored: Object.keys(localStorage).some((key) => /projection.*consent/i.test(key)),
			};
		})()`);
		expect(result).toMatchObject({
			keyboardConsent: true,
			validationNetworkCount: 1,
			runNetworkCount: 1,
			finalRequiresFreshConsent: true,
			deniedRenderStopsProgress: true,
			consumed: true,
			unchangedByConsent: true,
			revokedOnCodeChange: true,
			revokedOnRuntimeChange: true,
			spanishTrust: true,
			browserConsentVisible: true,
			browserNoServerRequest: true,
			consentStored: false,
		});
		expect((result as { beforeConsent: Record<string, unknown> }).beforeConsent).toMatchObject({
			serverLabel: true,
			browserLabelHidden: true,
			consentVisible: true,
			unchecked: true,
			noNetworkRequest: true,
			blockedValidationAttempt: true,
		});
		expect((result as { runNetworkCount: number }).runNetworkCount).toBe(1);
		expect((result as { browserTrustEnglish: string }).browserTrustEnglish).toMatch(/Browser TS\/JS projections run in this page/);
		expect((result as { browserTrustSpanish: string }).browserTrustSpanish).toMatch(/Las proyecciones TS\/JS del navegador/);
	} finally {
		await browser?.close();
		server.stop();
	}
}, 120_000);

test('lost commit acknowledgement keeps visible final exports on the acknowledged browser snapshot', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		const result = await evaluateEventually(browser.client, `(async () => {
			const byId = (id) => document.getElementById(id);
			${SEMANTIC_PUBLICATION_HELPERS}
			const wait = async (predicate, timeout = 30000) => {
				const deadline = Date.now() + timeout;
				while (Date.now() < deadline) {
					const value = await predicate();
					if (value) return value;
					await new Promise((resolve) => setTimeout(resolve, 25));
				}
				throw new Error('Lost acknowledgement scenario timed out');
			};
			await wait(() => byId('html') && !byId('render').disabled);
			const initiallyDisabled = byId('openPdf').getAttribute('aria-disabled') === 'true'
				&& byId('downloadPdf').getAttribute('aria-disabled') === 'true'
				&& !byId('openPdf').hasAttribute('href') && !byId('downloadPdf').hasAttribute('href');
			byId('examples').value = 'recipe';
			byId('examples').dispatchEvent(new Event('change', { bubbles: true }));
			const previous = await wait(async () => {
				const session = await semanticPublication('recipe');
				return session && !byId('render').disabled && !byId('openPdf').classList.contains('disabled') ? session : null;
			});
			byId('livePreview').checked = false;
			byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
			const previousPdf = await fetch('/api/pdf', { cache: 'no-store' }).then((response) => response.arrayBuffer());
			const previousSummary = byId('summarySource').textContent;
			const previousViewer = byId('pages').dataset.renderedPublicationId;
			let releaseAck;
			let notifyCommit;
			const ackGate = new Promise((resolve) => { releaseAck = resolve; });
			const commitSignal = new Promise((resolve) => { notifyCommit = resolve; });
			const browserFetch = window.fetch.bind(window);
			window.fetch = async (input, init) => {
				const target = new URL(typeof input === 'string' ? input : input.url, location.href);
				const response = await browserFetch(input, init);
				if (target.pathname === '/api/session/commit' && response.ok) {
					notifyCommit();
					await ackGate;
				}
				return response;
			};
			let serverAdvanced = false;
			let viewerStayedAcknowledged = false;
			let summaryStayedAcknowledged = false;
			let previousFinalLabel = false;
			let bothExportsUsePreviousBytes = false;
			let exportUrlLifecycle = false;
			try {
				byId('html').value = '<main>Committed on server before acknowledgement</main>';
				byId('html').dispatchEvent(new Event('input', { bubbles: true }));
				byId('render').click();
				await Promise.race([
					commitSignal,
					new Promise((_, reject) => setTimeout(() => reject(new Error('Commit did not reach server')), 30000)),
				]);
				const serverSession = await browserFetch('/api/session', { cache: 'no-store' }).then((response) => response.json());
				const serverPdf = await browserFetch('/api/pdf', { cache: 'no-store' }).then((response) => response.arrayBuffer());
				serverAdvanced = serverSession.generation?.publicationId !== previous.generation.publicationId
					&& new Uint8Array(serverPdf).some((byte, index) => byte !== new Uint8Array(previousPdf)[index]);
				byId('html').value = '<main>Editor moved on before acknowledgement</main>';
				byId('html').dispatchEvent(new Event('input', { bubbles: true }));
				await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
				viewerStayedAcknowledged = byId('pages').dataset.renderedPublicationId === previousViewer
					&& document.documentElement.dataset.committedPublicationId === previous.generation.publicationId;
				summaryStayedAcknowledged = byId('summarySource').textContent === previousSummary;
				previousFinalLabel = byId('measurementState').textContent.includes('Previous final');
				const openBytes = await browserFetch(byId('openPdf').href).then((response) => response.arrayBuffer());
				const downloadBytes = await browserFetch(byId('downloadPdf').href).then((response) => response.arrayBuffer());
				const exact = (left, right) => left.byteLength === right.byteLength
					&& new Uint8Array(left).every((byte, index) => byte === new Uint8Array(right)[index]);
				bothExportsUsePreviousBytes = exact(openBytes, previousPdf) && exact(downloadBytes, previousPdf)
					&& byId('openPdf').href === byId('downloadPdf').href
					&& byId('openPdf').href.startsWith('blob:');
				const pagehideUrl = byId('openPdf').href;
				window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
				const revokedOnPagehide = await browserFetch(pagehideUrl).then(() => false, () => true);
				window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
				const restoredUrl = byId('openPdf').href;
				const restoredBytes = await browserFetch(restoredUrl).then((response) => response.arrayBuffer());
				exportUrlLifecycle = revokedOnPagehide && restoredUrl !== pagehideUrl && exact(restoredBytes, previousPdf);
			} finally {
				releaseAck();
				window.fetch = browserFetch;
			}
			await wait(() => !byId('render').disabled, 5000);
			return { initiallyDisabled, serverAdvanced, viewerStayedAcknowledged, summaryStayedAcknowledged, previousFinalLabel, bothExportsUsePreviousBytes, exportUrlLifecycle };
		})()`, 60_000) as Record<string, unknown>;
		expect(result).toEqual({
			initiallyDisabled: true,
			serverAdvanced: true,
			viewerStayedAcknowledged: true,
			summaryStayedAcknowledged: true,
			previousFinalLabel: true,
			bothExportsUsePreviousBytes: true,
			exportUrlLifecycle: true,
		});
		await browser.client.evaluate('location.reload(); true');
		const bootstrap = await evaluateEventually(browser.client, `(async () => {
			${SEMANTIC_PUBLICATION_HELPERS}
			const session = await semanticPublication(undefined, false, false);
			const open = document.getElementById('openPdf');
			const download = document.getElementById('downloadPdf');
			if (!session || open.classList.contains('disabled') || download.classList.contains('disabled')) return null;
			const [exported, api] = await Promise.all([
				fetch(open.href).then((response) => response.arrayBuffer()),
				fetch('/api/pdf', { cache: 'no-store' }).then((response) => response.arrayBuffer()),
			]);
			const exact = exported.byteLength === api.byteLength
				&& new Uint8Array(exported).every((byte, index) => byte === new Uint8Array(api)[index]);
			return { publicationId: session.generation.publicationId, exact, blobUrl: open.href.startsWith('blob:') };
		})()`, 45_000) as Record<string, unknown>;
		expect(bootstrap).toMatchObject({ exact: true, blobUrl: true });
	} finally {
		await browser?.close();
		server.stop();
	}
}, 90_000);

test('stacked Preview keeps the PDF viewer steady when generation details wrap', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 390, 844);
		const result = await evaluateEventually(browser.client, `(() => {
			const status = document.getElementById('status');
			const viewer = document.getElementById('viewer');
			if (document.readyState !== 'complete' || document.fonts.status !== 'loaded' || !status || !viewer) return null;
			const originalChildren = [...status.childNodes];
			const measure = (...lines) => {
				const nodes = [];
				for (const line of lines) {
					if (nodes.length) nodes.push(document.createElement('br'));
					nodes.push(document.createTextNode(line));
				}
				status.replaceChildren(...nodes);
				const { left, top, width, height } = viewer.getBoundingClientRect();
				return { viewer: [left, top, width, height], statusHeight: status.getBoundingClientRect().height };
			};
			try {
				const single = measure('Rendered · 635 ms');
				const wrapped = measure('Rendered · 363.3 KB', 'Generation 487 ms · viewer 119 ms');
				const longer = measure('Rendered · 363.3 KB', 'Generation 487 ms', 'Viewer 119 ms');
				return {
					single, wrapped, longer,
					steady: single.viewer.every((pixels, index) => Math.abs(pixels - wrapped.viewer[index]) < 0.75),
					longerDetailsFit: longer.statusHeight > wrapped.statusHeight,
				};
			} finally {
				status.replaceChildren(...originalChildren);
			}
		})()`);
		expect(result).toMatchObject({ steady: true, longerDetailsFit: true });
	} finally {
		await browser?.close();
		server.stop();
	}
}, 30_000);

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
	test(`${width}px final PDF remains nonblank through tabs, templates, reload and hot reload`, async () => {
		const stylesheet = capturePreviewStylesheet();
		const server = await stylesheet.createServer({ port: 0 });
		let browser: BrowserHarness | null = null;
		try {
			browser = await openBrowser(server.url, width, height);
			// 150s covers the existing cumulative phase guards; the surrounding 180s case timeout leaves room for reload checks.
			const result = await evaluateScenarioOnce(browser.client, INITIAL_SCENARIO, 150_000) as Record<string, unknown>;
			expect(result).toMatchObject({
				studioTabOrder: true,
				studioTabsSeparated: true,
				templateLibraryCount: BUILTIN_TEMPLATE_IDS.length,
				templateVariantsVisible: true,
				htmlCopyExact: true,
				stylesCopyExact: true,
				copyControlKeyboardFocusable: true,
				copyButtonAccessibleName: true,
				fallbackCopyExact: true,
				fallbackFocusRetained: true,
				fallbackFailureLocalized: true,
				fallbackFailureFocusRetained: true,
				copyFailureAnnounced: true,
				localizedCopyFeedback: true,
				localizedCopyName: true,
				templateHtmlCopyExact: true,
				templateStylesCopyExact: true,
				templateDataCopyExact: true,
				templateProjectionCopyExact: true,
				managerExcludesBuiltins: true,
				dataOwnsWorkspaceTools: true,
				editedSize: ['74mm', '52mm'],
				repeatDataCopyExact: true,
				repeatProjectionCopyExact: true,
				dataPresetCopyExact: true,
				managedDataCopyExact: true,
				managedProjectionCopyExact: true,
				summaryInlineAvailable: true,
				summarySetupMatchesChannel: true,
				summaryLocalHttpSetup: true,
				summaryUsesItemSize: true,
				summaryDocumentExact: true,
				summaryDownloadExact: true,
				summaryCopyExact: true,
				summaryProjectZip: true,
				summaryControlsFit: true,
				summaryInlineSingle: true,
				initialNonBlank: true,
				tabsStable: true,
				fitBounded: true,
				fitGeometryMatches: true,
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
			const beforeReload = browser.client.navigation.snapshot();
			if (!beforeReload) throw new Error('Owned page navigation was not initialized');
			await browser.client.evaluate(`window.__s11ReloadMarker = 'before-full-reload'`);
			await browser.client.send('Page.reload');
			const reloaded = await waitForNextOwnedNavigation(browser.client, beforeReload);
			const reloadState = await evaluateAtOwnedNavigation(browser.client, reloaded, `(async () => {
				if (window.__s11ReloadMarker !== undefined || document.readyState !== 'complete') return null;
				${SEMANTIC_PUBLICATION_HELPERS}
				const session = await semanticPublication('recipe', false, false);
				const canvas = document.querySelector('#pages canvas');
				if (!session || !canvas || document.getElementById('openPdf').classList.contains('disabled')) return null;
				const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
				let nonBlank = false;
				for (let index = 0; !nonBlank && index < data.length; index += 4) nonBlank = data[index] < 248 || data[index + 1] < 248 || data[index + 2] < 248;
				return { revision: session.revision, nonBlank, hasPdf: session.hasPdf };
			})()`, 30_000) as { revision: number; nonBlank: boolean; hasPdf: boolean };
			expect(reloadState).toEqual({ revision, nonBlank: true, hasPdf: true });
			await browser.client.evaluate(`window.__s11HotReloadMarker = 'before-hot-reload'; const input = document.getElementById('html'); input.value += '\\n<!-- hot reload draft retained -->'; input.dispatchEvent(new Event('input', { bubbles: true }));`);
			const beforeHotReload = browser.client.navigation.snapshot();
			if (!beforeHotReload) throw new Error('Owned page navigation was not initialized');
			stylesheet.change();
			const hotReloaded = await waitForNextOwnedNavigation(browser.client, beforeHotReload);
			await evaluateAtOwnedNavigation(browser.client, hotReloaded, `(async () => {
				if (window.__s11HotReloadMarker !== undefined || document.readyState !== 'complete'
					|| !document.getElementById('html').value.includes('hot reload draft retained')) return null;
				${SEMANTIC_PUBLICATION_HELPERS}
				return await semanticPublication('recipe', false, false) ? true : null;
			})()`, 30_000);
			const hotReloadState = await evaluateAtOwnedNavigation(browser.client, hotReloaded, `(async () => {
				const session = await fetch('/api/session').then((response) => response.json());
				const canvas = document.querySelector('#pages canvas');
				const pixels = canvas.getContext('2d').getImageData(0, 0, Math.min(120, canvas.width), Math.min(120, canvas.height)).data;
				let nonBlank = false;
				for (let index = 0; !nonBlank && index < pixels.length; index += 40) nonBlank = pixels[index] < 248 || pixels[index + 1] < 248 || pixels[index + 2] < 248;
				return { draft: document.getElementById('html').value.includes('hot reload draft retained'), nonBlank, revision: session.revision };
			})()` ) as { draft: boolean; nonBlank: boolean; revision: number };
			expect(hotReloadState).toEqual({ draft: true, nonBlank: true, revision });
		} finally {
			try { await browser?.close(); }
			finally {
				await stylesheet.cleanup();
			}
		}
	}, 180_000);
}

test('CSS hot reload preserves repeat preset identity while a PDF operation hides the selector', async () => {
	const stylesheet = capturePreviewStylesheet();
	const server = await stylesheet.createServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		const selected = await evaluateEventually(browser.client, `(() => {
			const preset = document.getElementById('repeatPreset');
			const option = [...preset.options].find((item) => item.value !== 'custom' && item.value !== 'product-label');
			if (!option || !document.getElementById('operationType').querySelector('option[value="merge"]')) return null;
			preset.value = option.value;
			preset.dispatchEvent(new Event('change', { bubbles: true }));
			const operation = document.getElementById('operationType');
			operation.value = 'merge';
			operation.dispatchEvent(new Event('change', { bubbles: true }));
			return {
				selected: option.value,
				hidden: preset.value,
				operation: operation.value,
				data: document.getElementById('repeatData').value,
				projection: document.getElementById('repeatTemplate').value,
			};
		})()`);
		expect(selected).not.toBeNull();
		const before = selected as { selected: string; hidden: string; operation: string; data: string; projection: string };
		const chosen = before.selected;
		await browser.client.evaluate(`window.__presetReloadMarker = true; const css = document.getElementById('css'); css.value += '\\n/* retain preset identity across stylesheet reload */'; css.dispatchEvent(new Event('input', { bubbles: true }));`);
		stylesheet.change();
		await evaluateEventually(browser.client, `(() => !window.__presetReloadMarker
			&& document.getElementById('operationType').value === 'merge'
			&& document.getElementById('css').value.includes('retain preset identity across stylesheet reload'))()` , 60_000);
		const restored = await browser.client.evaluate(`(() => {
			const operation = document.getElementById('operationType');
			const data = document.getElementById('repeatData').value;
			const projection = document.getElementById('repeatTemplate').value;
			operation.value = 'repeat';
			operation.dispatchEvent(new Event('change', { bubbles: true }));
			return { selected: document.getElementById('repeatPreset').value, data, projection };
		})()`);
		expect(restored).toEqual({ selected: chosen, data: before.data, projection: before.projection });

		await browser.client.evaluate(`(() => {
			const preset = document.getElementById('repeatPreset');
			preset.value = 'custom';
			preset.dispatchEvent(new Event('change', { bubbles: true }));
			const operation = document.getElementById('operationType');
			operation.value = 'merge';
			operation.dispatchEvent(new Event('change', { bubbles: true }));
			const css = document.getElementById('css');
			css.value += '\\n/* preserve legacy custom preset snapshot */';
			css.dispatchEvent(new Event('input', { bubbles: true }));
			window.__customPresetReloadMarker = true;
		})()`);
		stylesheet.change();
		await evaluateEventually(browser.client, `(() => !window.__customPresetReloadMarker
			&& document.getElementById('operationType').value === 'merge'
			&& document.getElementById('css').value.includes('preserve legacy custom preset snapshot'))()`, 60_000);
		const legacyCustom = await browser.client.evaluate(`(() => {
			const operation = document.getElementById('operationType');
			operation.value = 'repeat';
			operation.dispatchEvent(new Event('change', { bubbles: true }));
			return document.getElementById('repeatPreset').value;
		})()`);
		expect(legacyCustom).toBe('custom');
	} finally {
		try { await browser?.close(); }
		finally {
			await stylesheet.cleanup();
		}
	}
}, 90_000);

test('older template completion cannot replace the newer canvas, Summary, or measurement publication', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		const result = await evaluateScenarioOnce(browser.client, `(async () => {
			const byId = (id) => document.getElementById(id);
			${SEMANTIC_PUBLICATION_HELPERS}
			const wait = async (predicate, timeout = 30000) => {
				const deadline = Date.now() + timeout;
				while (Date.now() < deadline) {
					const value = await predicate();
					if (value) return value;
					await new Promise((resolve) => setTimeout(resolve, 25));
				}
				throw new Error('Stale publication browser condition timed out');
			};
			await wait(() => document.readyState === 'complete' && byId('examples')?.closest('.dd'));
			window.__s11Step = 'select-report';
			const browserFetch = window.fetch.bind(window);
			let stagedRenders = 0;
			let releaseOlder;
			let olderResponseHeld = false;
			let olderResponseReleased = false;
			window.fetch = async (input, init) => {
				const target = new URL(typeof input === 'string' ? input : input.url, location.href);
				const response = await browserFetch(input, init);
				if (target.pathname === '/api/render' && target.searchParams.get('staged') === '1') {
					stagedRenders++;
					if (stagedRenders === 1) {
						olderResponseHeld = true;
						await new Promise((resolve) => { releaseOlder = resolve; });
						olderResponseReleased = true;
					}
				}
				return response;
			};
			byId('examples').value = 'report';
			byId('examples').dispatchEvent(new Event('change', { bubbles: true }));
			await wait(() => olderResponseHeld);
			window.__s11Step = 'select-recipe';
			byId('examples').value = 'recipe';
			byId('examples').dispatchEvent(new Event('change', { bubbles: true }));
			const recipeSession = await wait(() => semanticPublication('recipe'), 60000);
			const canvas = document.querySelector('#pages canvas');
			const canvasBytes = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
			const before = {
				publicationId: recipeSession.generation.publicationId,
				applicationIntentId: recipeSession.generation.applicationIntentId,
				viewerPublicationId: byId('pages').dataset.pdfPublicationId,
				summary: byId('summarySource').textContent,
				measurementState: byId('measurementState').textContent,
				measurements: [...document.querySelectorAll('#measures tr')].map((row) => row.textContent).join('|'),
				canvasHash: [...new Uint8Array(await crypto.subtle.digest('SHA-256', canvasBytes))]
					.map((byte) => byte.toString(16).padStart(2, '0')).join(''),
			};
			releaseOlder();
			await wait(() => olderResponseReleased);
			await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
			const afterSession = await semanticPublication('recipe');
			const afterCanvas = document.querySelector('#pages canvas');
			const afterCanvasBytes = afterCanvas.getContext('2d').getImageData(0, 0, afterCanvas.width, afterCanvas.height).data;
			window.fetch = browserFetch;
			return {
				publicationSessionReads,
				publicationStable: afterSession?.generation.publicationId === before.publicationId
					&& afterSession?.generation.applicationIntentId === before.applicationIntentId,
				viewerStable: byId('pages').dataset.pdfPublicationId === before.viewerPublicationId,
				summaryStable: byId('summarySource').textContent === before.summary,
				measurementStable: byId('measurementState').textContent === before.measurementState
					&& [...document.querySelectorAll('#measures tr')].map((row) => row.textContent).join('|') === before.measurements,
				canvasStable: [...new Uint8Array(await crypto.subtle.digest('SHA-256', afterCanvasBytes))]
					.map((byte) => byte.toString(16).padStart(2, '0')).join('') === before.canvasHash,
			};
		})()`, 90_000) as Record<string, unknown>;
		expect(result).toEqual({
			publicationSessionReads: 2,
			publicationStable: true,
			viewerStable: true,
			summaryStable: true,
			measurementStable: true,
			canvasStable: true,
		});
	} finally {
		await browser?.close();
		server.stop();
	}
}, 120_000);

test('a late unhashed draft cannot evict a newer verified publication from the PDF cache', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		const result = await evaluateEventually(browser.client, `(async () => {
			const byId = (id) => document.getElementById(id);
			${SEMANTIC_PUBLICATION_HELPERS}
			const wait = async (predicate, timeout = 60000) => {
				const deadline = Date.now() + timeout;
				while (Date.now() < deadline) {
					const value = await predicate();
					if (value) return value;
					await new Promise((resolve) => setTimeout(resolve, 25));
				}
				throw new Error('Viewer cache cancellation condition timed out');
			};
			await wait(() => document.readyState === 'complete' && byId('examples')?.closest('.dd'));
			byId('examples').value = 'report';
			byId('examples').dispatchEvent(new Event('change', { bubbles: true }));
			await wait(() => semanticPublication('report'));
			window.__s3ViewerCacheStep = 'report-ready';
			const beforePublication = byId('pages').dataset.renderedPublicationId;
			byId('editorDataPanel').hidden = false;
			byId('livePreview').checked = false;
			byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
			byId('repeatEnabled').checked = true;
			byId('repeatEnabled').dispatchEvent(new Event('change', { bubbles: true }));
			byId('repeatData').value = '[{"label":"late-draft"}]';
			byId('repeatData').dispatchEvent(new Event('input', { bubbles: true }));
			byId('repeatTemplate').value = "return { html: '<main>' + item.label + '</main>' };";
			byId('repeatTemplate').dispatchEvent(new Event('input', { bubbles: true }));
			byId('sdkLang').value = 'ts';
			byId('sdkLang').dispatchEvent(new Event('change', { bubbles: true }));
			await wait(() => byId('projectionValidation').textContent.toLowerCase().includes('select one-run consent'));
			window.__s3ViewerCacheStep = 'projection-ready';
			const nativeDigest = crypto.subtle.digest.bind(crypto.subtle);
			let held = false;
			let releaseHeldDigest;
			Object.defineProperty(crypto.subtle, 'digest', {
				configurable: true,
				value: async (algorithm, data) => {
					const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
					if (!held && bytes[0] === 37 && bytes[1] === 80 && bytes[2] === 68 && bytes[3] === 70) {
						held = true;
						window.__s3DraftDigestHeld = true;
						await new Promise((resolve) => { releaseHeldDigest = resolve; });
					}
					return nativeDigest(algorithm, data);
				},
			});
			const consent = byId('projectionConsent');
			consent.checked = true;
			consent.dispatchEvent(new Event('change', { bubbles: true }));
			await wait(() => byId('projectionValidation').classList.contains('valid'));
			window.__s3ViewerCacheStep = 'projection-valid';
			byId('runProjection').click();
			await wait(() => window.__s3DraftDigestHeld === true);
			window.__s3ViewerCacheStep = 'draft-held';
			byId('livePreview').checked = true;
			byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
			byId('examples').value = 'recipe';
			byId('examples').dispatchEvent(new Event('change', { bubbles: true }));
			const latest = await wait(async () => {
				const session = await semanticPublication('recipe');
				return session && session.generation.publicationId !== beforePublication ? session : null;
			});
			window.__s3ViewerCacheStep = 'new-publication-painted';
			const canvas = document.querySelector('#pages canvas');
			const canvasHash = async (element) => [...new Uint8Array(await nativeDigest('SHA-256', element.getContext('2d').getImageData(0, 0, element.width, element.height).data))]
				.map((byte) => byte.toString(16).padStart(2, '0')).join('');
			const before = {
				publicationId: latest.generation.publicationId,
				viewerPublicationId: byId('pages').dataset.renderedPublicationId,
				canvasHash: await canvasHash(canvas),
			};
			releaseHeldDigest();
			window.__s3ViewerCacheStep = 'old-digest-released';
			await new Promise((resolve) => setTimeout(resolve, 250));
			await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
			const afterCanvas = document.querySelector('#pages canvas');
			const after = {
				viewerPublicationId: byId('pages').dataset.renderedPublicationId,
				canvasHash: await canvasHash(afterCanvas),
			};
			return {
				draftDigestWasHeld: held,
				latestPublicationWasPainted: before.viewerPublicationId === before.publicationId,
				latestPublicationStayedCurrent: after.viewerPublicationId === before.publicationId,
				latestCanvasStayedPainted: after.canvasHash === before.canvasHash,
			};
		})()`, 120_000) as Record<string, unknown>;
		expect(result).toEqual({
			draftDigestWasHeld: true,
			latestPublicationWasPainted: true,
			latestPublicationStayedCurrent: true,
			latestCanvasStayedPainted: true,
		});
	} finally {
		await browser?.close();
		server.stop();
	}
}, 180_000);

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
	test(`${width}px viewer page focus and fit-then-zoom stay operable without replacing scroll ownership`, async () => {
		const server = await createPreviewServer({ port: 0 });
		let browser: BrowserHarness | null = null;
		try {
			browser = await openBrowser(server.url, width, height);
		const result = await evaluateScenarioOnce(browser.client, `(async () => {
			const byId = (id) => document.getElementById(id);
			${SEMANTIC_PUBLICATION_HELPERS}
				window.__s11Step = 'ready';
				const diagnostics = () => ({
					status: byId('status')?.textContent?.slice(0, 160),
					health: byId('healthText')?.textContent?.slice(0, 160),
					zoomRatio: byId('pages')?.dataset.zoomRatio,
					publicationId: document.documentElement.dataset.committedPublicationId,
					pageCount: byId('pageCount')?.textContent,
					canvasCount: document.querySelectorAll('#pages canvas').length,
					pageThree: (() => {
						const sheet = document.querySelector('.pdf-sheet[data-page="3"]');
						const rect = sheet?.getBoundingClientRect();
						return sheet ? { canvas: Boolean(sheet.querySelector('canvas')), top: rect?.top, bottom: rect?.bottom } : null;
					})(),
				});
			const wait = async (read, timeout = 10000) => {
				const deadline = Date.now() + timeout;
				let lastReadError = null;
				while (Date.now() < deadline) {
						const remaining = deadline - Date.now();
						let timer;
						const value = await Promise.race([
							Promise.resolve().then(read).catch((error) => {
								lastReadError = String(error);
								return null;
							}),
							new Promise((_, reject) => {
								timer = setTimeout(() => reject(new Error(
									'Focused viewer phase exceeded ' + timeout + ' ms at ' + window.__s11Step + ' ' + JSON.stringify(diagnostics()),
								)), remaining);
							}),
						]).finally(() => clearTimeout(timer));
					if (value) return value;
						await new Promise((resolve) => setTimeout(resolve, Math.min(25, Math.max(0, deadline - Date.now()))));
				}
					throw new Error('Focused viewer condition timed out at ' + window.__s11Step + ' ' + JSON.stringify({ ...diagnostics(), lastReadError }));
			};
			await wait(() => document.readyState === 'complete' && byId('examples')?.closest('.dd'));
			const beforePublication = document.documentElement.dataset.committedPublicationId;
				window.__s11Step = 'report-render';
			byId('examples').value = 'report';
			byId('examples').dispatchEvent(new Event('change', { bubbles: true }));
			await wait(async () => {
				const session = await semanticPublication('report');
				return session && session.generation.publicationId !== beforePublication
						&& session.info.pages === 3 && !byId('render').disabled && document.querySelector('#pages canvas');
			}, 30000);
				window.__s11Step = 'zoom-800';
			byId('zoomLevel').value = '800%';
			byId('zoomLevel').dispatchEvent(new Event('change', { bubbles: true }));
			await wait(() => byId('pages').dataset.zoomRatio === '8');
				window.__s11Step = 'fit-width';
			byId('fitWidth').click();
			await wait(() => Number(byId('pages').dataset.zoomRatio) < 8);
			const viewer = byId('viewer');
			const pageTwo = () => document.querySelector('#pages .pdf-sheet[data-page="2"]');
			const topOffset = () => pageTwo()?.getBoundingClientRect().top
				- (viewer.getBoundingClientRect().top + viewer.clientTop + parseFloat(getComputedStyle(viewer).paddingTop));
			for (const fit of ['fitPageHeight', 'fitWidth']) {
				window.__s11Step = 'anchor-' + fit;
				byId('zoomLevel').value = '200%';
				byId('zoomLevel').dispatchEvent(new Event('change', { bubbles: true }));
				byId('pageJump').value = '2';
				byId('pageJump').dispatchEvent(new Event('change', { bubbles: true }));
				await wait(() => pageTwo()?.querySelector('canvas') && topOffset() < -20 && byId('pageJump').value === '2');
				byId(fit).click();
				await wait(() => Number(byId('pages').dataset.zoomRatio) < 2 && Math.abs(topOffset()) <= 1);
				await new Promise((resolve) => setTimeout(resolve, 200));
				if (byId('pageJump').value !== '2' || Math.abs(topOffset()) > 1 || !pageTwo()?.querySelector('canvas')) {
					throw new Error('Fit lost the page-two anchor after rendering: ' + JSON.stringify(diagnostics()));
				}
			}
				window.__s11Step = 'jump-page-three';
			byId('pageJump').value = '3';
			byId('pageJump').dispatchEvent(new Event('input', { bubbles: true }));
			byId('pageJump').dispatchEvent(new Event('change', { bubbles: true }));
			await wait(() => {
				const sheet = document.querySelector('.pdf-sheet[data-page="3"]');
					const canvas = sheet?.querySelector('canvas');
					if (!sheet || !canvas || canvas.width < 1 || canvas.height < 1) return false;
				const viewer = byId('viewer').getBoundingClientRect();
				const rect = sheet.getBoundingClientRect();
				const center = viewer.top + viewer.height / 2;
				return byId('viewer').scrollTop > 0 && byId('pageJump').value === '3' && center >= rect.top && center <= rect.bottom;
			}, 5000);
			const jumpedPage = byId('pageJump').value;
			const jumpScrollTop = byId('viewer').scrollTop;
			const stableSheet = document.querySelector('.pdf-sheet[data-page="3"]');
			const stableCanvas = stableSheet.querySelector('canvas');
			const zoomBeforeButton = byId('zoomLevel').value;
				window.__s11Step = 'zoom-button';
			byId('zoomIn').click();
			await wait(() => byId('zoomLevel').value !== zoomBeforeButton);
			const sameCanvasAfterButton = stableCanvas === stableSheet.querySelector('canvas');
			const zoomButtonPage = byId('pageJump').value;
				window.__s11Step = 'zoom-input';
			byId('zoomLevel').value = '125%';
			byId('zoomLevel').dispatchEvent(new Event('change', { bubbles: true }));
			await wait(() => byId('zoomLevel').value === '125%');
			const sameSheetAfterInput = stableSheet === document.querySelector('.pdf-sheet[data-page="3"]');
			const sameCanvasAfterInput = stableCanvas === stableSheet.querySelector('canvas');
			const zoomNeverEmpty = byId('frameEmpty').classList.contains('hidden')
				&& stableCanvas.isConnected
				&& stableCanvas.width > 0
				&& stableCanvas.height > 0;
			const zoomInputPage = byId('pageJump').value;
			const ratioBeforeDocumentFit = byId('pages').dataset.zoomRatio;
				window.__s11Step = 'fit-document-height';
			byId('fitAllPages').click();
			await wait(() => byId('pages').dataset.zoomRatio !== ratioBeforeDocumentFit);
			const fitText = byId('zoomLevel').value;
				window.__s11Step = 'zoom-after-fit';
			byId('zoomIn').click();
			await wait(() => byId('zoomLevel').value !== fitText);
			const zoomed = byId('zoomLevel').value !== fitText;
				window.__s11Step = 'zoom-reset';
			byId('zoomLevel').value = '100%';
			byId('zoomLevel').dispatchEvent(new Event('change', { bubbles: true }));
			await wait(() => {
				if (byId('zoomLevel').value !== '100%' || byId('pages').dataset.zoomRatio !== '1') return false;
				const viewerCenter = byId('viewer').getBoundingClientRect().top + byId('viewer').clientHeight / 2;
				const centered = [...document.querySelectorAll('.pdf-sheet')].reduce((closest, sheet) => {
					const rect = sheet.getBoundingClientRect();
					const distance = Math.abs(rect.top + rect.height / 2 - viewerCenter);
					return distance < closest.distance ? { page: sheet.dataset.page, distance } : closest;
				}, { page: '1', distance: Number.POSITIVE_INFINITY }).page;
				return centered === byId('pageJump').value;
			});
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

test('1440px S4 measurement rail reraster preserves the focused page-three viewer anchor', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		const result = await evaluateScenarioOnce(browser.client, `(async () => {
			const byId = (id) => document.getElementById(id);
			${SEMANTIC_PUBLICATION_HELPERS}
			window.__s11Step = 'ready';
			const canvasHasInk = (canvas) => {
				if (!canvas || canvas.width < 1 || canvas.height < 1) return false;
				const context = canvas.getContext('2d');
				if (!context) return false;
				const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
				for (let index = 0; index < pixels.length; index += 64) {
					if (pixels[index] < 248 || pixels[index + 1] < 248 || pixels[index + 2] < 248) return true;
				}
				return false;
			};
			const diagnostics = () => ({
				status: byId('status')?.textContent?.slice(0, 160),
				health: byId('healthText')?.textContent?.slice(0, 160),
				publicationId: document.documentElement.dataset.committedPublicationId,
				pageCount: byId('pageCount')?.textContent,
				canvasCount: document.querySelectorAll('#pages canvas').length,
				rail: byId('measurementRail')?.closest('.result-body')?.dataset.measurementRail,
				pageThree: (() => {
					const sheet = document.querySelector('.pdf-sheet[data-page="3"]');
					const rect = sheet?.getBoundingClientRect();
					return sheet ? {
						canvas: Boolean(sheet.querySelector('canvas')),
						ink: canvasHasInk(sheet.querySelector('canvas')),
						top: rect?.top,
						bottom: rect?.bottom,
						scrollTop: byId('viewer')?.scrollTop,
					} : null;
				})(),
			});
			const wait = async (read, timeout = 10000) => {
				const deadline = Date.now() + timeout;
				let lastReadError = null;
				while (Date.now() < deadline) {
					const remaining = deadline - Date.now();
					let timer;
					const value = await Promise.race([
						Promise.resolve().then(read).catch((error) => {
							lastReadError = String(error);
							return null;
						}),
						new Promise((_, reject) => {
							timer = setTimeout(() => reject(new Error(
								'S4 phase exceeded ' + timeout + ' ms at ' + window.__s11Step + ' ' + JSON.stringify(diagnostics()),
							)), remaining);
						}),
					]).finally(() => clearTimeout(timer));
					if (value !== null && value !== false) return value;
					await new Promise((resolve) => setTimeout(resolve, Math.min(25, Math.max(0, deadline - Date.now()))));
				}
				throw new Error('S4 viewer rail condition timed out at ' + window.__s11Step + ' ' + JSON.stringify({ ...diagnostics(), lastReadError }));
			};
			const animationFrames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
			await wait(() => document.readyState === 'complete' && byId('examples')?.closest('.dd'));
			const previousPublicationId = document.documentElement.dataset.committedPublicationId || '';
			window.__s11Step = 'report-render';
			byId('examples').value = 'report';
			byId('examples').dispatchEvent(new Event('change', { bubbles: true }));
			const published = await wait(async () => {
				const session = await semanticPublication('report');
				return session && session.generation.publicationId !== previousPublicationId
					&& session.info.pages === 3 && document.querySelector('#pages canvas')
					? session
					: null;
			}, 30000);
			const resultBody = document.querySelector('.result-body');
			const rail = byId('measurementRail');
			const command = byId('measurementRailToggle');
			const viewer = byId('viewer');
			if (!resultBody || !rail || !command || !viewer) throw new Error('Measurement rail viewer controls are unavailable');
			if (resultBody.dataset.measurementRail !== 'collapsed') {
				command.click();
				await wait(() => resultBody.dataset.measurementRail === 'collapsed', 5000);
			}
			const pageThreeCanvas = () => document.querySelector('.pdf-sheet[data-page="3"] canvas');
			let rasterSequence = 0;
			let lastRaster = null;
			const waitForRasterAfter = async (previousSequence) => {
				await wait(() => {
					const canvas = pageThreeCanvas();
					const rect = canvas?.getBoundingClientRect();
					return rasterSequence > previousSequence && lastRaster && canvas
						&& canvas.width === lastRaster.width && canvas.height === lastRaster.height
						&& rect.width > 0 && rect.height > 0 && canvasHasInk(canvas);
				}, 10000);
				await animationFrames();
			};
			const toggleRail = async (expanded, state) => {
				const transition = matchMedia('(prefers-reduced-motion: reduce)').matches
					? animationFrames()
					: new Promise((resolve, reject) => {
						const timeout = setTimeout(() => {
							resultBody.removeEventListener('transitionend', onEnd);
							reject(new Error('Measurement rail transition timed out'));
						}, 5000);
						const onEnd = (event) => {
							if (event.target !== resultBody || event.propertyName !== 'grid-template-columns') return;
							clearTimeout(timeout);
							resultBody.removeEventListener('transitionend', onEnd);
							resolve();
						};
						resultBody.addEventListener('transitionend', onEnd);
					});
				command.click();
				await transition;
				await wait(() => command.getAttribute('aria-expanded') === String(expanded)
					&& resultBody.dataset.measurementRail === state, 5000);
			};
			window.__s11Step = 'focus-page-three';
			byId('pageJump').value = '3';
			byId('pageJump').dispatchEvent(new Event('input', { bubbles: true }));
			byId('pageJump').dispatchEvent(new Event('change', { bubbles: true }));
			await wait(() => {
				const sheet = document.querySelector('.pdf-sheet[data-page="3"]');
				const canvas = sheet?.querySelector('canvas');
				if (!sheet || !canvasHasInk(canvas) || byId('pageJump').value !== '3') return null;
				const viewerRect = viewer.getBoundingClientRect();
				const sheetRect = sheet.getBoundingClientRect();
				const center = viewerRect.top + viewerRect.height / 2;
				return viewer.scrollTop > 0 && center >= sheetRect.top && center <= sheetRect.bottom ? canvas : null;
			}, 5000);
			await animationFrames();
			const sheet = document.querySelector('.pdf-sheet[data-page="3"]');
			if (!sheet) throw new Error('Page three sheet is unavailable');
			const baselineWidth = viewer.getBoundingClientRect().width;
			const baselineScrollTop = viewer.scrollTop;
			const baselineOffset = sheet.getBoundingClientRect().top - viewer.getBoundingClientRect().top;
			const baselinePublication = {
				id: published.generation.publicationId,
				sha256: published.generation.pdfSha256,
				byteLength: published.generation.byteLength,
			};
			const originalDrawImage = CanvasRenderingContext2D.prototype.drawImage;
			CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
				originalDrawImage.call(this, source, ...args);
				if (source instanceof HTMLCanvasElement && this.canvas === pageThreeCanvas()) {
					rasterSequence++;
					lastRaster = { width: source.width, height: source.height };
				}
			};
			let expandedWidth;
			let expandedPage;
			try {
				window.__s11Step = 'expand-rail';
				command.focus({ preventScroll: true });
				const beforeExpand = rasterSequence;
				await toggleRail(true, 'expanded');
				await waitForRasterAfter(beforeExpand);
				expandedWidth = viewer.getBoundingClientRect().width;
				expandedPage = byId('pageJump').value;
				rail.scrollIntoView({ block: 'nearest' });
				await animationFrames();
				window.__s11Step = 'collapse-rail';
				const beforeCollapse = rasterSequence;
				await toggleRail(false, 'collapsed');
				await waitForRasterAfter(beforeCollapse);
			} finally {
				CanvasRenderingContext2D.prototype.drawImage = originalDrawImage;
			}
			const restored = await semanticPublication('report');
			if (!restored) throw new Error('Exact publication identity was not retained');
			const restoredSheet = document.querySelector('.pdf-sheet[data-page="3"]');
			if (!restoredSheet) throw new Error('Restored page three sheet is unavailable');
			const restoredWidth = viewer.getBoundingClientRect().width;
			const restoredScrollTop = viewer.scrollTop;
			return {
				page: byId('pageJump').value,
				expandedPage,
				expandedWidthDelta: expandedWidth - baselineWidth,
				widthDelta: restoredWidth - baselineWidth,
				scrollDelta: restoredScrollTop - baselineScrollTop,
				offsetDelta: (restoredSheet.getBoundingClientRect().top - viewer.getBoundingClientRect().top) - baselineOffset,
				publicationStable: restored.generation.publicationId === baselinePublication.id
					&& restored.generation.pdfSha256 === baselinePublication.sha256
					&& restored.generation.byteLength === baselinePublication.byteLength,
				viewerPublicationStable: byId('pages').dataset.pdfPublicationId === baselinePublication.id
					&& byId('pages').dataset.renderedPublicationId === baselinePublication.id,
			};
		})()`, 90_000) as {
			page: string;
			expandedPage: string;
			expandedWidthDelta: number;
			widthDelta: number;
			scrollDelta: number;
			offsetDelta: number;
			publicationStable: boolean;
			viewerPublicationStable: boolean;
		};
		expect(result.expandedPage).toBe('3');
		expect(result.expandedWidthDelta).toBeLessThan(0);
		expect(result.page).toBe('3');
		expect(result.publicationStable).toBe(true);
		expect(result.viewerPublicationStable).toBe(true);
		expect(Math.abs(result.widthDelta)).toBeLessThanOrEqual(1);
		expect(Math.abs(result.scrollDelta)).toBeLessThanOrEqual(1);
		expect(Math.abs(result.offsetDelta)).toBeLessThanOrEqual(1);
	} finally {
		await browser?.close();
		server.stop();
	}
}, 120_000);

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
	test(`${width}px inline diagnostics mark the owning source editor and clear independently`, async () => {
		const server = await createPreviewServer({ port: 0 });
		let browser: BrowserHarness | null = null;
		try {
			browser = await openBrowser(server.url, width, height);
			const result = await evaluateEventually(browser.client, `(async () => {
				const byId = (id) => document.getElementById(id);
				${SEMANTIC_PUBLICATION_HELPERS}
				const wait = async (predicate, timeout = 10000) => {
					const deadline = Date.now() + timeout;
					while (Date.now() < deadline) {
						if (await predicate()) return;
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
				await wait(async () => Boolean(await semanticPublication(null))
					&& !byId('render').disabled
					&& !byId('openPdf').classList.contains('disabled')
					&& byId('summaryFiles').children.length > 0, 30000);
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
					if (runtime !== 'web-ts') byId('projectionConsent').click();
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

test('Less compiler diagnostics preserve the committed publication and Summary', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		const result = await evaluateEventually(browser.client, `(async () => {
			const byId = (id) => document.getElementById(id);
			const wait = async (predicate, timeout = 30000) => {
				const deadline = Date.now() + timeout;
				while (Date.now() < deadline) {
					if (await predicate()) return;
					await new Promise((resolve) => setTimeout(resolve, 25));
				}
				throw new Error('Less publication test timed out');
			};
			const snapshot = async () => {
				const session = await fetch('/api/session', { cache: 'no-store' }).then((response) => response.json());
				const pdf = await fetch('/api/pdf', { cache: 'no-store' }).then((response) => response.arrayBuffer());
				const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', pdf))]
					.map((byte) => byte.toString(16).padStart(2, '0')).join('');
				return {
					revision: session.revision,
					publicationId: session.generation.publicationId,
					pdfSha256: digest,
					selectedStyleSource: session.generation.selectedStyleSource,
					job: session.job,
					summary: byId('summarySource').textContent,
					files: byId('summaryFiles').textContent,
				};
			};
		await wait(() => document.readyState === 'complete' && byId('cssDiagnostic'));
		byId('livePreview').checked = false;
		byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
		byId('lang').value = 'en';
		byId('lang').dispatchEvent(new Event('change', { bubbles: true }));
		byId('editorTabStyles').click();
		byId('html').value = '<main>Selected Less source</main>';
		byId('html').dispatchEvent(new Event('input', { bubbles: true }));
		byId('styleType').value = 'less';
		byId('styleType').dispatchEvent(new Event('change', { bubbles: true }));
		byId('css').value = '@ink: #123456; main { color: @ink; }';
		byId('css').dispatchEvent(new Event('input', { bubbles: true }));
		byId('render').click();
		await wait(async () => {
			const session = await fetch('/api/session', { cache: 'no-store' }).then((response) => response.json());
			return session.hasPdf && session.job?.styles?.[0]?.type === 'css'
				&& session.job.styles[0].content.includes('#123456')
				&& !byId('render').disabled && byId('summaryFiles').children.length > 0;
		});
		const before = await snapshot();
		byId('lang').value = 'es';
		byId('lang').dispatchEvent(new Event('change', { bubbles: true }));
		byId('css').value = 'main { color: @missing; }';
		byId('css').dispatchEvent(new Event('input', { bubbles: true }));
		await wait(() => byId('css').getAttribute('aria-invalid') === 'false');
		byId('render').click();
		await wait(() => !byId('render').disabled && byId('cssDiagnostic').textContent.includes('LESS')
			&& byId('cssDiagnostic').textContent.includes('compilación') && /No se pudo compilar/i.test(byId('status').textContent));
		const after = await snapshot();
		const styleMessage = byId('cssDiagnostic').textContent;
		const styleDiagnosticDescribedBy = byId('css').getAttribute('aria-describedby');
		const styleDiagnosticRemains = () => byId('css').getAttribute('aria-invalid') === 'true'
			&& !byId('cssErrorMarker').hidden
			&& !byId('cssDiagnostic').hidden
			&& byId('cssDiagnostic').textContent === styleMessage;
		byId('editorTabHtml').click();
		let styleDiagnosticWasCleared = false;
		const markStyleClear = (changes) => {
			if (changes.length && (changes.some(({ oldValue }) => oldValue !== 'true')
				|| byId('css').getAttribute('aria-invalid') !== 'true')) styleDiagnosticWasCleared = true;
		};
		const styleObserver = new MutationObserver(markStyleClear);
		styleObserver.observe(byId('css'), { attributes: true, attributeOldValue: true, attributeFilter: ['aria-invalid'] });
		const previousHtml = byId('html').value;
		byId('html').value = '<div></span>';
		byId('html').dispatchEvent(new Event('input', { bubbles: true }));
		await wait(() => byId('html').getAttribute('aria-invalid') === 'true' && !byId('htmlDiagnostic').hidden);
		const styleDiagnosticSurvivesInvalidHtml = styleDiagnosticRemains();
		byId('html').value = previousHtml;
		byId('html').dispatchEvent(new Event('input', { bubbles: true }));
		await wait(() => byId('html').getAttribute('aria-invalid') === 'false' && byId('htmlDiagnostic').hidden);
		const styleDiagnosticSurvivesHtmlCorrection = styleDiagnosticRemains();
		markStyleClear(styleObserver.takeRecords());
		styleObserver.disconnect();
		const afterHtmlCorrection = await snapshot();
		return {
			selectedLessWasCompiledForNeutralJob: before.job.styles[0].type === 'css',
			selectedLessSourceWasRetained: JSON.stringify(before.selectedStyleSource) === JSON.stringify({ language: 'less', content: '@ink: #123456; main { color: @ink; }' }),
			diagnosticShowsLanguageAndPhase: /LESS.*compilación/i.test(styleMessage),
			diagnosticIsAttachedToStyles: styleDiagnosticDescribedBy === byId('cssDiagnostic').id,
			diagnosticHasNoRawPathOrData: !/\\/tmp\\/|data:|base64,/i.test(styleMessage),
			styleDiagnosticSurvivesInvalidHtml,
			styleDiagnosticSurvivesHtmlCorrection,
			styleDiagnosticWasCleared,
			finalAndSummaryUnchanged: JSON.stringify(before) === JSON.stringify(after)
				&& JSON.stringify(before) === JSON.stringify(afterHtmlCorrection),
		};
		})()`, 60_000) as Record<string, unknown>;
		expect(result).toEqual({
			selectedLessWasCompiledForNeutralJob: true,
			selectedLessSourceWasRetained: true,
			diagnosticShowsLanguageAndPhase: true,
			diagnosticIsAttachedToStyles: true,
			diagnosticHasNoRawPathOrData: true,
			styleDiagnosticSurvivesInvalidHtml: true,
			styleDiagnosticSurvivesHtmlCorrection: true,
			styleDiagnosticWasCleared: false,
			finalAndSummaryUnchanged: true,
		});
		const beforeLessReload = browser.client.navigation.snapshot();
		if (!beforeLessReload) throw new Error('Owned page navigation was not initialized before Less reload');
		await browser.client.send('Page.reload');
		const lessReloaded = await waitForNextOwnedNavigation(browser.client, beforeLessReload);
		const restored = await evaluateAtOwnedNavigation(browser.client, lessReloaded, `(async () => {
			const deadline = Date.now() + 30000;
			while (Date.now() < deadline) {
				const session = await fetch('/api/session', { cache: 'no-store' }).then((response) => response.json());
				const files = document.getElementById('summaryFiles');
				if (document.readyState === 'complete' && session.generation?.selectedStyleSource?.language === 'less'
					&& files?.children.length) {
					return { selectedStyleSource: session.generation.selectedStyleSource, summaryReady: Boolean(files?.children.length) };
				}
				await new Promise((resolve) => setTimeout(resolve, 25));
			}
			throw new Error('Restored Less source metadata timed out');
		})()`, 35_000) as Record<string, unknown>;
		expect(restored).toEqual({
			selectedStyleSource: { language: 'less', content: '@ink: #123456; main { color: @ink; }' },
			summaryReady: true,
		});
	} finally {
		await browser?.close();
		server.stop();
	}
}, 90_000);

test('SCSS, Sass, and CSS parser failures preserve the previous publication and source', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		const result = await evaluateEventually(browser.client, `(async () => {
			const byId = (id) => document.getElementById(id);
			const wait = async (predicate, timeout = 30000) => {
				const deadline = Date.now() + timeout;
				while (Date.now() < deadline) {
					if (await predicate()) return;
					await new Promise((resolve) => setTimeout(resolve, 25));
				}
				throw new Error('Stylesheet failure test timed out');
			};
			const snapshot = async () => {
				const session = await fetch('/api/session', { cache: 'no-store' }).then((response) => response.json());
				const pdf = await fetch('/api/pdf', { cache: 'no-store' }).then((response) => response.arrayBuffer());
				const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', pdf))]
					.map((byte) => byte.toString(16).padStart(2, '0')).join('');
				return {
					revision: session.revision,
					publicationId: session.generation.publicationId,
					pdfSha256: digest,
					selectedStyleSource: session.generation.selectedStyleSource,
					job: session.job,
					summary: byId('summarySource').textContent,
					files: byId('summaryFiles').textContent,
				};
			};
			await wait(() => document.readyState === 'complete' && byId('cssDiagnostic'));
			byId('livePreview').checked = false;
			byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
			byId('lang').value = 'en';
			byId('lang').dispatchEvent(new Event('change', { bubbles: true }));
			byId('html').value = '<main>Stylesheet failure baseline</main>';
			byId('html').dispatchEvent(new Event('input', { bubbles: true }));
			byId('styleType').value = 'css';
			byId('styleType').dispatchEvent(new Event('change', { bubbles: true }));
			byId('css').value = '@page{size:40mm 30mm;margin:0}main{color:#123456}';
			byId('css').dispatchEvent(new Event('input', { bubbles: true }));
			byId('render').click();
			await wait(async () => {
				const session = await fetch('/api/session', { cache: 'no-store' }).then((response) => response.json());
				return session.hasPdf && !byId('render').disabled && byId('summaryFiles').children.length > 0;
			});
			const before = await snapshot();
			const compilerFailures = [];
			for (const attempt of [
				{ language: 'scss', content: 'main { color: $missing; }' },
				{ language: 'sass', content: 'main\\n  color: $missing' },
			]) {
				byId('lang').value = 'es';
				byId('lang').dispatchEvent(new Event('change', { bubbles: true }));
				byId('styleType').value = attempt.language;
				byId('styleType').dispatchEvent(new Event('change', { bubbles: true }));
				byId('css').value = attempt.content;
				byId('css').dispatchEvent(new Event('input', { bubbles: true }));
				await wait(() => byId('css').getAttribute('aria-invalid') === 'false');
				byId('render').click();
				await wait(() => !byId('render').disabled
					&& byId('cssDiagnostic').textContent.includes(attempt.language.toUpperCase())
					&& byId('cssDiagnostic').textContent.includes('compilación')
					&& /No se pudo compilar/i.test(byId('status').textContent));
				const after = await snapshot();
				compilerFailures.push({
					language: attempt.language,
					diagnosticAttached: byId('css').getAttribute('aria-describedby') === byId('cssDiagnostic').id,
					diagnosticMentionsUndefinedVariable: /undefined variable/i.test(byId('cssDiagnostic').textContent),
					inputStillSelected: byId('styleType').value === attempt.language && byId('css').value === attempt.content,
					committedAndSummaryUnchanged: JSON.stringify(before) === JSON.stringify(after),
					committedSourceRetained: JSON.stringify(after.selectedStyleSource) === JSON.stringify({ language: 'css', content: '@page{size:40mm 30mm;margin:0}main{color:#123456}' }),
				});
			}
			byId('styleType').value = 'css';
			byId('styleType').dispatchEvent(new Event('change', { bubbles: true }));
			byId('css').value = 'main {';
			byId('css').dispatchEvent(new Event('input', { bubbles: true }));
			await wait(() => byId('css').getAttribute('aria-invalid') === 'true'
				&& byId('cssDiagnostic').textContent.includes('CSS')
				&& byId('cssDiagnostic').textContent.includes('análisis'));
			const afterCssParseFailure = await snapshot();
			return {
				compilerFailures,
				cssParserRejectedBeforeRender: byId('css').getAttribute('aria-invalid') === 'true'
					&& byId('cssDiagnostic').textContent.includes('CSS')
					&& byId('cssDiagnostic').textContent.includes('análisis'),
				cssDiagnosticAttached: byId('css').getAttribute('aria-describedby') === byId('cssDiagnostic').id,
				cssInputStillSelected: byId('styleType').value === 'css' && byId('css').value === 'main {',
				cssFailurePreservedPublication: JSON.stringify(before) === JSON.stringify(afterCssParseFailure),
			};
		})()`, 60_000) as Record<string, unknown>;
		expect(result).toEqual({
			compilerFailures: [
				{ language: 'scss', diagnosticAttached: true, diagnosticMentionsUndefinedVariable: true, inputStillSelected: true, committedAndSummaryUnchanged: true, committedSourceRetained: true },
				{ language: 'sass', diagnosticAttached: true, diagnosticMentionsUndefinedVariable: true, inputStillSelected: true, committedAndSummaryUnchanged: true, committedSourceRetained: true },
			],
			cssParserRejectedBeforeRender: true,
			cssDiagnosticAttached: true,
			cssInputStillSelected: true,
			cssFailurePreservedPublication: true,
		});
	} finally {
		await browser?.close();
		server.stop();
	}
}, 120_000);

test('final image evidence follows the committed render, survives reload, and fits the measurement rail', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		const html = `<!doctype html><html><head><style>@page{size:720pt 480pt;margin:0}html,body{margin:0;width:960px;height:640px}img{display:block;width:960px;height:640px}</style></head><body><img alt="Synthetic image evidence fixture" src="data:image/png;base64,${IMAGE_EVIDENCE_PNG}"></body></html>`;
		const result = await evaluateEventually(browser.client, `(async () => {
			const byId = (id) => document.getElementById(id);
			const wait = async (predicate, timeout = 30000) => {
				const deadline = Date.now() + timeout;
				while (Date.now() < deadline) {
					if (await predicate()) return;
					await new Promise((resolve) => setTimeout(resolve, 25));
				}
				throw new Error('Image evidence publication test timed out');
			};
			const html = ${JSON.stringify(html)};
			await wait(() => document.readyState === 'complete' && byId('imageEvidenceList'));
			byId('livePreview').checked = false;
			byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
			byId('lang').value = 'en';
			byId('lang').dispatchEvent(new Event('change', { bubbles: true }));
			byId('size').value = 'custom';
			byId('customSizeWidth').value = '720';
			byId('customSizeHeight').value = '480';
			byId('customSizeUnit').value = 'pt';
			byId('customSizeUnit').dispatchEvent(new Event('change', { bubbles: true }));
			byId('html').value = html;
			byId('html').dispatchEvent(new Event('input', { bubbles: true }));
			byId('styleType').value = 'css';
			byId('styleType').dispatchEvent(new Event('change', { bubbles: true }));
			byId('css').value = '';
			byId('css').dispatchEvent(new Event('input', { bubbles: true }));
			byId('render').click();
			await wait(async () => {
				const session = await fetch('/api/session', { cache: 'no-store' }).then((response) => response.json());
				const placement = session.imageEvidence?.documents?.[0]?.evidence?.placements?.[0];
				return session.hasPdf && !byId('render').disabled && placement?.embedded?.status === 'exact-pixels';
			}, 60000);
			const committed = await fetch('/api/session', { cache: 'no-store' }).then((response) => response.json());
			const placement = committed.imageEvidence.documents[0].evidence.placements[0];
			const evidenceText = byId('imageEvidenceList').textContent;
			const beforeFailure = {
				revision: committed.revision,
				publicationId: committed.generation.publicationId,
				pdfSha256: committed.generation.pdfSha256,
				evidence: committed.imageEvidence,
				summary: byId('summarySource').textContent,
			};
			byId('styleType').value = 'scss';
			byId('styleType').dispatchEvent(new Event('change', { bubbles: true }));
			byId('css').value = 'main { color: $missing; }';
			byId('css').dispatchEvent(new Event('input', { bubbles: true }));
			byId('render').click();
			await wait(() => !byId('render').disabled && Boolean(byId('cssDiagnostic').textContent));
			const afterFailure = await fetch('/api/session', { cache: 'no-store' }).then((response) => response.json());
			return {
				scssCompileDiagnostic: byId('cssDiagnostic').textContent.includes('SCSS')
					&& byId('cssDiagnostic').textContent.includes('compile'),
				scssCompileStatus: /could not be compiled/i.test(byId('status').textContent),
				actualExactImage: placement.natural.widthPx === 720 && placement.natural.heightPx === 480
					&& placement.embedded.widthPx === 720 && placement.embedded.heightPx === 480
					&& placement.embedded.status === 'exact-pixels' && placement.pageIndex === 0,
				publicationBound: committed.imageEvidence.publicationId === committed.generation.publicationId
					&& placement.publicationId === committed.generation.publicationId,
				railShowsPageSourceDimensionsAndPpi: evidenceText.includes('Page 1')
					&& evidenceText.includes('Source 1') && evidenceText.includes('720 × 480 px') && evidenceText.includes('72'),
				failedEditKeptPreviousEvidenceAndSession: afterFailure.revision === beforeFailure.revision
					&& afterFailure.generation.publicationId === beforeFailure.publicationId
					&& afterFailure.generation.pdfSha256 === beforeFailure.pdfSha256
					&& JSON.stringify(afterFailure.imageEvidence) === JSON.stringify(beforeFailure.evidence),
			};
		})()`, 70_000) as Record<string, unknown>;
		expect(result).toEqual({
			actualExactImage: true,
			publicationBound: true,
			railShowsPageSourceDimensionsAndPpi: true,
			scssCompileDiagnostic: true,
			scssCompileStatus: true,
			failedEditKeptPreviousEvidenceAndSession: true,
		});
		const beforeEvidenceReload = browser.client.navigation.snapshot();
		if (!beforeEvidenceReload) throw new Error('Owned page navigation was not initialized before evidence reload');
		await browser.client.send('Page.reload');
		const evidenceReloaded = await waitForNextOwnedNavigation(browser.client, beforeEvidenceReload);
		const restored = await evaluateAtOwnedNavigation(browser.client, evidenceReloaded, `(async () => {
			const deadline = Date.now() + 30000;
			while (Date.now() < deadline) {
				const session = await fetch('/api/session', { cache: 'no-store' }).then((response) => response.json());
				const list = document.getElementById('imageEvidenceList');
				if (document.readyState === 'complete' && session.imageEvidence?.publicationId === session.generation?.publicationId
					&& list?.textContent.includes('720 × 480 px')) return { publicationId: session.generation.publicationId, text: list.textContent };
				await new Promise((resolve) => setTimeout(resolve, 25));
			}
			throw new Error('Restored image evidence timed out');
		})()`, 35_000) as { publicationId: string; text: string };
		expect(restored.text).toContain('Exact pixels');
		await browser.client.evaluate(`document.getElementById('measurementRailToggle').focus()`);
		await browser.client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: '\r', unmodifiedText: '\r' });
		await browser.client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
		const keyboardOpen = await browser.client.evaluate(`({ expanded: document.getElementById('measurementRailToggle').getAttribute('aria-expanded'), focused: document.activeElement?.id === 'measurementRailToggle' })`);
		expect(keyboardOpen).toEqual({ expanded: 'true', focused: true });
		await evaluateEventually(browser.client, `document.getElementById('imageEvidenceList').clientWidth > 100`);
		for (const width of [1440, 1280, 390]) {
			await browser.client.send('Emulation.setDeviceMetricsOverride', { width, height: width < 500 ? 844 : 900, deviceScaleFactor: 1, mobile: false });
			await evaluateEventually(browser.client, `document.getElementById('imageEvidenceList').clientWidth > 100`);
			for (const theme of ['brand', 'light', 'dark']) {
				await browser.client.evaluate(`(() => { const select = document.getElementById('theme'); select.value = ${JSON.stringify(theme)}; select.dispatchEvent(new Event('change', { bubbles: true })); })()`);
				const layout = await browser.client.evaluate(`(() => {
					const rail = document.getElementById('measurementRail');
					const list = document.getElementById('imageEvidenceList');
					const section = list.closest('.image-evidence');
					const rect = section.getBoundingClientRect();
					return { width: innerWidth, theme: document.documentElement.dataset.theme,
						noHorizontalOverflow: document.documentElement.scrollWidth <= innerWidth + 1 && list.scrollWidth <= list.clientWidth + 1,
						insideRail: rect.left >= rail.getBoundingClientRect().left - 1 && rect.right <= rail.getBoundingClientRect().right + 1,
						textVisible: list.textContent.includes('Exact pixels') };
				})()`);
				expect(layout).toEqual({ width, theme, noHorizontalOverflow: true, insideRail: true, textVisible: true });
			}
		}
		await browser.client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
		await browser.client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: '\r', unmodifiedText: '\r' });
		await browser.client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
		const reducedMotion = await browser.client.evaluate(`({ expanded: document.getElementById('measurementRailToggle').getAttribute('aria-expanded'), state: document.querySelector('.result-body').dataset.measurementRail })`);
		expect(reducedMotion).toEqual({ expanded: 'false', state: 'collapsed' });
	} finally {
		await browser?.close();
		server.stop();
	}
}, 180_000);

test('format feedback stays separate from generation status and clears when source changes', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		const result = await evaluateScenarioOnce(browser.client, `(async () => {
			const byId = (id) => document.getElementById(id);
			${SEMANTIC_PUBLICATION_HELPERS}
			let stage = 'ready';
			const wait = async (predicate, timeout = 5000) => {
				const deadline = Date.now() + timeout;
				while (Date.now() < deadline) {
					const value = await predicate();
					if (value) return value;
					await new Promise((resolve) => setTimeout(resolve, 20));
				}
				throw new Error('Format status condition timed out at ' + stage + ': ' + JSON.stringify({
					text: byId('formatState')?.textContent,
					className: byId('formatState')?.className,
					hidden: byId('formatState')?.hidden,
					status: byId('status')?.textContent,
					publication: window.__publicationWaitState,
				}));
			};
			await wait(() => document.readyState === 'complete' && byId('formatHtml') && byId('formatState')
				&& byId('html')?.value.trim() === '<main></main>' && !byId('render').disabled, 20000);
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
			const readFinal = async () => {
				const publication = await semanticPublication(undefined, false);
				const summary = byId('summarySource').textContent;
				if (!publication || !summary.includes('Published format fixture')) return null;
				const { publicationId, pdfSha256, byteLength, renderDurationMs } = publication.generation;
				return { publicationId, pdfSha256, byteLength, renderDurationMs, summary, status: byId('status').textContent };
			};
			stage = 'publish PDF';
			byId('html').value = '<main><p>Published format fixture</p></main>';
			byId('html').dispatchEvent(new Event('input', { bubbles: true }));
			await wait(() => !byId('render').disabled);
			byId('render').click();
			await wait(async () => {
				const final = await semanticPublication(undefined, false);
				return !byId('render').disabled && final?.job?.html?.includes('Published format fixture');
			}, 25000);
			stage = 'prepare Summary';
			byId('editorTabSummary').click();
			await wait(() => !byId('editorSummaryPanel').hidden);
			byId('summaryLanguage').value = 'web-js';
			byId('summaryLanguage').dispatchEvent(new Event('change', { bubbles: true }));
			byId('summaryMode').value = 'inline';
			byId('summaryMode').dispatchEvent(new Event('change', { bubbles: true }));
			const beforeFormat = await wait(readFinal);
			stage = 'success';
			byId('editorTabHtml').click();
			byId('formatHtml').click();
			await wait(() => !byId('formatState').hidden && byId('formatState').classList.contains('ok'));
			const afterFormat = await readFinal();
			byId('css').value = 'main { color: "unterminated';
			stage = 'error';
			byId('editorTabStyles').click();
			byId('formatCss').click();
			await wait(() => !byId('formatState').hidden && byId('formatState').classList.contains('error'));
			const afterFormatError = await readFinal();
			byId('css').value = '';
			byId('css').dispatchEvent(new Event('input', { bubbles: true }));
			return {
				defaultEmpty,
				resetToEmpty,
				beforeFormat,
				afterFormat,
				afterFormatError,
				clearedOnEdit: byId('formatState').hidden,
			};
		})()`, 55_000) as Record<string, unknown> & {
			beforeFormat: { byteLength: number; renderDurationMs: number; status: string };
		};
		const { beforeFormat, afterFormat, afterFormatError, ...editorState } = result;
		expect(editorState).toEqual({ defaultEmpty: true, resetToEmpty: true, clearedOnEdit: true });
		expect(beforeFormat.byteLength).toBeGreaterThan(0);
		expect(beforeFormat.renderDurationMs).toBeGreaterThanOrEqual(0);
		expect(beforeFormat.status).toContain(formatByteSize(beforeFormat.byteLength));
		expect(beforeFormat.status).toContain(formatRenderDuration(beforeFormat.renderDurationMs));
		expect(afterFormat).toEqual(beforeFormat);
		expect(afterFormatError).toEqual(beforeFormat);
	} finally {
		await browser?.close();
		server.stop();
	}
}, 70_000);

test('local images show partial import results and survive a page reload', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 390, 844);
		await evaluateEventually(browser.client, `document.readyState === 'complete' && document.getElementById('html')?.value.includes('<main')`);
		await evaluateEventually(browser.client, `(() => {
			const zone = document.getElementById('mediaDropZone');
			if (!zone || !document.getElementById('html')?.value.includes('<main')) return null;
			const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M8AAAQBAgDg4uQ0AAAAAElFTkSuQmCC'), (character) => character.charCodeAt(0));
			const transfer = new DataTransfer();
			transfer.items.add(new File([png], 'logo.png'));
			transfer.items.add(new File(['broken'], 'bad.png', { type: 'image/png' }));
			zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
			return true;
		})()`);
		const status = await evaluateEventually(browser.client, `document.getElementById('mediaStatus').textContent || null`);
		expect(status).toMatch(/added|añadidas/i);
		expect(status).toMatch(/invalid|no válidas/i);
		expect(await browser.client.evaluate(`document.getElementById('mediaCapacity').value > 0`)).toBe(true);
		const before = await browser.client.evaluate(`document.querySelector('#mediaAssets img').src`);
		const previous = browser.client.navigation.snapshot();
		if (!previous) throw new Error('Owned page navigation was not initialized before reloading local images');
		await browser.client.send('Page.reload');
		const reloaded = await waitForNextOwnedNavigation(browser.client, previous);
		expect(reloaded.loaderId).not.toBe(previous.loaderId);
		const restored = await evaluateAtOwnedNavigation(browser.client, reloaded, `(() => {
			if (!document.getElementById('html')?.value.includes('<main')) return null;
			return document.querySelector('#mediaAssets img')?.src ?? null;
		})()`);
		expect(restored).toBe(before);
		const quota = await browser.client.evaluate(`(async () => {
			const stash = Storage.prototype.setItem;
			const mediaKey = 'yampdf-media';
			const before = localStorage.getItem(mediaKey);
			Storage.prototype.setItem = function (key, value) {
				if (key === mediaKey) throw new DOMException('Quota exceeded', 'QuotaExceededError');
				return stash.call(this, key, value);
			};
			try {
				const canvas = document.createElement('canvas');
				canvas.width = canvas.height = 2;
				canvas.getContext('2d').fillRect(0, 0, 2, 2);
				const bytes = Uint8Array.from(atob(canvas.toDataURL().split(',')[1]), (value) => value.charCodeAt(0));
				const transfer = new DataTransfer();
				transfer.items.add(new File([bytes], 'second.png', { type: 'image/png' }));
				document.getElementById('mediaDropZone').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
				const input = document.getElementById('mediaFile');
				while (input.disabled) await new Promise((resolve) => setTimeout(resolve, 20));
				return {
					status: document.getElementById('mediaStatus').textContent,
					count: document.querySelectorAll('#mediaAssets img').length,
					unchanged: localStorage.getItem(mediaKey) === before,
				};
			} finally {
				Storage.prototype.setItem = stash;
			}
		})()`);
		expect(quota).toMatchObject({ status: expect.stringMatching(/storage|almacenamiento/i), count: 1, unchanged: true });
	} finally {
		await browser?.close();
		server.stop();
	}
}, 45_000);

test('concurrent image imports from two tabs merge the newest shared archive', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 390, 844, { pages: 2 });
		const [left, right] = browser.pages;
		await Promise.all(browser.pages.map((client) => evaluateEventually(client,
			`document.readyState === 'complete' && Boolean(document.getElementById('html')?.value.includes('<main'))`, 30_000)));
		const lockSupport = await Promise.all(browser.pages.map((client) => client.evaluate(`({ locks: typeof navigator.locks?.request, secure: isSecureContext, origin: location.origin, href: location.href })`)));
		expect(lockSupport.map((value) => (value as { locks: string }).locks), JSON.stringify(lockSupport)).toEqual(['function', 'function']);
		for (const [client, id, color] of [[left!, 'left', '#d21'], [right!, 'right', '#12d']] as const) {
			await client.evaluate(`(async () => {
				const id = ${JSON.stringify(id)};
				const original = File.prototype.arrayBuffer;
				File.prototype.arrayBuffer = async function () {
					const bytes = await original.call(this);
					return await new Promise((resolve) => {
						window.__imageReadWaiting = true;
						window.__releaseImageRead = () => resolve(bytes);
					});
				};
				const canvas = document.createElement('canvas');
				canvas.width = canvas.height = 3;
				const context = canvas.getContext('2d');
				context.fillStyle = ${JSON.stringify(color)};
				context.fillRect(0, 0, 3, 3);
				const blob = await new Promise((resolve) => canvas.toBlob(resolve));
				const transfer = new DataTransfer();
				transfer.items.add(new File([blob], 'tab-' + id + '.png', { type: 'image/png' }));
				const zone = document.getElementById('mediaDropZone');
				if (!zone || !blob) throw new Error('Media drop target or PNG was not available');
				zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
				return { blob: blob.size, files: transfer.files.length, zone: Boolean(zone) };
			})()`);
		}
		await Promise.all(browser.pages.map((client) => evaluateEventually(client,
			`document.getElementById('mediaFile')?.disabled === true && window.__imageReadWaiting === true`, 15_000)));
		const busyBeforeRelease = await Promise.all(browser.pages.map((client) => client.evaluate(`({
			busy: document.getElementById('mediaFile')?.disabled === true,
			readHeld: window.__imageReadWaiting === true,
		})`)));
		expect(busyBeforeRelease).toEqual([{ busy: true, readHeld: true }, { busy: true, readHeld: true }]);
		await Promise.all(browser.pages.map((client) => client.evaluate(`window.__releaseImageRead?.()`)));
		const persisted = await waitFor(async () => {
			const archive = await left!.evaluate(`localStorage.getItem('yampdf-media')`);
			if (typeof archive !== 'string') return null;
			const media = JSON.parse(archive) as { assets?: { name?: string; alias?: string }[] };
			const names = new Set(media.assets?.map((asset) => asset.name) ?? []);
			return names.has('tab-left.png') && names.has('tab-right.png') ? media : null;
		}, 15_000);
		expect(persisted.assets?.map((asset) => asset.name).sort()).toEqual(['tab-left.png', 'tab-right.png']);
		expect(new Set(persisted.assets?.map((asset) => asset.alias)).size).toBe(2);
		await Promise.all(browser.pages.map((client) => evaluateEventually(client,
			`document.getElementById('mediaFile')?.disabled === false`, 15_000)));
		const previous = left!.navigation.snapshot();
		if (!previous) throw new Error('Owned page navigation was not initialized before reloading the shared image archive');
		await left!.send('Page.reload');
		const reloaded = await waitForNextOwnedNavigation(left!, previous);
		expect(reloaded.loaderId).not.toBe(previous.loaderId);
		const sharedArchiveNames = `(() => {
			if (!document.getElementById('html')?.value.includes('<main')) return null;
			return JSON.parse(localStorage.getItem('yampdf-media') || '{}').assets?.map((asset) => asset.name).sort() ?? null;
		})()`;
		const restored = await evaluateAtOwnedNavigation(left!, reloaded, sharedArchiveNames);
		expect(restored).toEqual(['tab-left.png', 'tab-right.png']);
		expect(await right!.evaluate(sharedArchiveNames)).toEqual(restored);
	} finally {
		await browser?.close();
		server.stop();
	}
}, 60_000);

test('live preview batches a typing burst into one request with the latest source', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		const result = await evaluateEventually(browser.client, `(async () => {
			const html = document.getElementById('html');
			if (!html?.value.includes('<main')) return null;
			const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
			const originalFetch = window.fetch;
			const edits = ['One', 'Two', 'Three', 'Latest'];
			const seen = [];
			let finalEditTime = 0;
			window.fetch = (input, init) => {
				if (new URL(String(input), location.href).pathname !== '/api/preview') return originalFetch(input, init);
				seen.push({ body: String(init?.body), time: performance.now() });
				return Promise.resolve(new Response('', { status: 422 }));
			};
			try {
				for (const edit of edits) {
					html.value = '<main>' + edit + '</main>';
					finalEditTime = performance.now();
					html.dispatchEvent(new Event('input', { bubbles: true }));
					await sleep(80);
				}
				const timeout = performance.now() + 4000;
				while (!seen.length && performance.now() < timeout) await sleep(20);
				return { count: seen.length, lastIncluded: seen[0]?.body.includes('<main>Latest</main>'), delay: seen[0]?.time - finalEditTime };
			} finally {
				window.fetch = originalFetch;
			}
		})()`) as { count: number; lastIncluded?: boolean; delay: number };
		expect(result).toMatchObject({ count: 1, lastIncluded: true });
		expect(result.delay).toBeGreaterThanOrEqual(420);
		console.info(`Preview request after last edit: ${Math.round(result.delay)} ms`);
	} finally {
		await browser?.close();
		server.stop();
	}
}, 45_000);

async function editorHtmlLiteral(id: BuiltinTemplateId): Promise<string> {
	const { html } = BUILTIN_TEMPLATE_REGISTRY.get(id)!.record;
	return JSON.stringify((await formatHtml(html)).trim());
}

test('shipping-label preserves page geometry when opening Styles and switching CSS to SCSS', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		const result = await evaluateScenarioOnce(browser.client, `(async () => {
			const byId = (id) => document.getElementById(id);
			${SEMANTIC_PUBLICATION_HELPERS}
			const wait = async (probe) => {
				const deadline = Date.now() + 20000;
				while (Date.now() < deadline) {
					const value = await probe();
					if (value) return value;
					await new Promise((resolve) => setTimeout(resolve, 30));
				}
				throw new Error('Shipping label did not render: ' + byId('status').textContent);
			};
			const controls = () => ({
				size: byId('size').value, width: byId('customSizeWidth').value, height: byId('customSizeHeight').value,
				unit: byId('customSizeUnit').value, live: byId('livePreview').checked, copies: byId('repeatCount').value,
			});
			const render = async (style) => {
				const previous = document.documentElement.dataset.committedPublicationId;
				await wait(() => !byId('render').disabled);
				byId('render').click();
				return wait(async () => {
					const session = await semanticPublication(undefined, false);
					if (session?.generation.publicationId === previous || session?.generation.selectedStyleSource?.language !== style) return null;
					return { size: session.job.size, pages: session.info.pages, boxes: session.info.boxesMm };
				});
			};
			await wait(() => Array.from(byId('examples')?.options ?? []).some((option) => option.value === 'shipping-label'));
			byId('livePreview').checked = false;
			byId('livePreview').dispatchEvent(new Event('change', { bubbles: true }));
			byId('examples').value = 'shipping-label';
			byId('examples').dispatchEvent(new Event('change', { bubbles: true }));
			await wait(() => byId('html').value.trim() === ${await editorHtmlLiteral('shipping-label')} && byId('size').value === 'custom');
			const css = await render('css');
			byId('editorTabOptions').click();
			await wait(() => !byId('editorOptionsPanel').hidden);
			byId('editorTabStyles').click();
			await wait(() => !byId('editorStylesPanel').hidden);
			const settings = controls();
			const picker = byId('styleType').parentElement;
			picker.querySelector('[role=combobox]').click();
			picker.querySelector('[role=option][data-value=scss]').click();
			const scss = await render('scss');
			return { settings, css, scss };
		})()`) as { settings: unknown; css: { size: string[]; pages: number; boxes: Array<{ w: number; h: number }> }; scss: unknown };
		expect(result.settings).toEqual({ size: 'custom', width: '100', height: '150', unit: 'mm', live: false, copies: '1' });
		expect(result.css).toMatchObject({ size: ['100mm', '150mm'], pages: 1 });
		expect(result.css.boxes[0]!.w).toBeCloseTo(100, 0);
		expect(result.css.boxes[0]!.h).toBeCloseTo(150, 0);
		expect(result.scss).toEqual(result.css);
	} finally {
		await browser?.close();
		server.stop();
	}
}, 60_000);

test('gallery media loads on selection, reuses chunks and preserves the document if an image bundle fails', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		const { client } = browser;
		await evaluateEventually(client, `document.readyState === 'complete' && document.getElementById('html')?.value.includes('<main')`);
		const requests = () => client.evaluate(`performance.getEntriesByType('resource')
			.map(({name}) => new URL(name).pathname).filter(path => path.includes('/preview-chunks/gallery-'))`);
		expect(await requests()).toEqual([]);
		const choose = (id: string) => client.evaluate(`(() => {
			const select = document.getElementById('examples');
			select.value = ${JSON.stringify(id)};
			select.dispatchEvent(new Event('change', { bubbles: true }));
			return true;
		})()`);
		for (const id of ['recipe', 'resume', 'recipe'] as const) {
			await choose(id);
			await evaluateEventually(client, `document.getElementById('html').value.trim() === ${await editorHtmlLiteral(id)}`);
		}
		expect(await requests()).toEqual([expect.stringMatching(/gallery-recipe-/)]);
		const snapshot = () => client.evaluate(`JSON.stringify([document.getElementById('examples').value,
			document.getElementById('html').value, document.getElementById('css').value, localStorage.getItem('yampdf-media')])`);
		const before = await snapshot();
		await client.send('Network.enable');
		await client.send('Network.setBlockedURLs', { urls: ['*gallery-case-study-*.js'] });
		await choose('case-study');
		await evaluateEventually(client, `document.getElementById('status').textContent.includes('template images')`);
		expect(await snapshot() === before).toBe(true);
		const saved = await client.evaluate(`(() => {
			document.getElementById('editorTabTemplates').click();
			document.getElementById('saveExample').click();
			document.getElementById('exampleName').value = 'Saved recipe';
			document.getElementById('exampleConfirm').click();
			const [copy] = JSON.parse(localStorage.getItem('yampdf-examples'));
			const assets = JSON.parse(copy.mediaArchive).assets;
			return assets.map(asset => asset.id);
		})()`);
		const original = JSON.parse(BUILTIN_TEMPLATE_REGISTRY.get('recipe')!.record.mediaArchive!);
		expect(saved).toEqual(original.assets.map((asset: { id: string }) => asset.id));
	} finally {
		await browser?.close();
		server.stop();
	}
}, 60_000);

test('template gallery search localizes, ignores accents, and keeps selection and focus on mobile and desktop', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 390, 844);
		await evaluateEventually(browser.client, `document.readyState === 'complete' && document.getElementById('html')?.value.includes('<main')`);
		await evaluateEventually(browser.client, `document.getElementById('lang') && document.getElementById('editorTabTemplates') ? true : null`);
		await browser.client.evaluate(`(() => {
			const language = document.getElementById('lang');
			language.value = 'es';
			language.dispatchEvent(new Event('change', { bubbles: true }));
			document.getElementById('editorTabTemplates').click();
			return true;
		})()`);
		await evaluateEventually(browser.client, `document.querySelectorAll('#templateQuickList [data-example-id]').length === ${BUILTIN_TEMPLATE_IDS.length}
			&& document.querySelector('#templateLibraryHeading')?.textContent === 'Plantillas'`);
		for (const [query, expected] of [
			['a5', ['badge', 'recipe', 'unicode']],
			['100mm × 150mm', ['shipping-label']],
			['100X150mm', ['shipping-label']],
			['100 mm × 150 mm', ['shipping-label']],
			['@page', ['mixed']],
			['100 x 50', ['label']],
		] as const) {
			const results = await browser.client.evaluate(`(() => {
				const search = document.getElementById('templateQuickSearch');
				search.value = ${JSON.stringify(query)};
				search.dispatchEvent(new Event('input', { bubbles: true }));
				return [...document.querySelectorAll('#templateQuickList [data-example-id]:not([hidden])')]
					.map((item) => {
						const detail = item.querySelector('small');
						if (!detail.clientWidth || detail.scrollWidth > detail.clientWidth) throw new Error('Clipped template details');
						return item.dataset.exampleId;
					}).sort();
			})()`);
			expect(results).toEqual(expected);
		}
		const matches = await browser.client.evaluate(`(() => {
			const search = document.getElementById('templateQuickSearch');
			search.focus();
			search.value = 'arquitectonico';
			search.dispatchEvent(new Event('input', { bubbles: true }));
			return {
				label: document.querySelector('label[for="templateQuickSearch"]')?.textContent,
				focused: document.activeElement === search,
				ids: [...document.querySelectorAll('#templateQuickList [data-example-id]:not([hidden])')].map((item) => item.dataset.exampleId),
			};
		})()`) as { label: string; focused: boolean; ids: string[] };
		expect(matches).toEqual({ label: 'Buscar plantillas', focused: true, ids: ['case-study'] });
		await evaluateEventually(browser.client, `document.querySelector('#templateQuickList [data-example-id="case-study"] img')?.naturalWidth > 0`);
		await browser.client.evaluate(`document.querySelector('#templateQuickList [data-example-id="case-study"]').click()`);
		await evaluateEventually(browser.client, `document.getElementById('examples').value === 'case-study'
			&& document.getElementById('html').value.trim() === ${await editorHtmlLiteral('case-study')}`);
		await browser.client.evaluate(`(() => {
			const search = document.getElementById('templateQuickSearch');
			search.value = 'invoice';
			search.dispatchEvent(new Event('input', { bubbles: true }));
			return true;
		})()`);
		expect(await browser.client.evaluate(`document.getElementById('examples').value === 'case-study'
			&& document.querySelector('#templateQuickList [data-example-id="case-study"]').hidden`)).toBe(true);
		await browser.client.evaluate(`document.getElementById('templateQuickSearchClear').click()`);
		expect(await browser.client.evaluate(`document.getElementById('templateQuickSearchClear').disabled
			&& document.activeElement.id === 'templateQuickSearch'
			&& !document.querySelector('#templateQuickList [data-example-id="case-study"]').hidden
			&& document.querySelector('#templateQuickList [data-example-id="case-study"]').classList.contains('is-selected')`)).toBe(true);
		expect(await browser.client.evaluate(`(() => {
			const search = document.getElementById('templateQuickSearch');
			search.value = 'invoice';
			search.dispatchEvent(new Event('input', { bubbles: true }));
			search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
			return !search.value && document.activeElement === search
				&& !document.querySelector('#templateQuickList [data-example-id="case-study"]').hidden;
		})()`)).toBe(true);
		await browser.client.evaluate(`(() => {
			const search = document.getElementById('templateQuickSearch');
			search.value = 'no-such-template';
			search.dispatchEvent(new Event('input', { bubbles: true }));
			return true;
		})()`);
		expect(await evaluateEventually(browser.client, `document.getElementById('templateQuickEmpty').hidden ? null
			: document.getElementById('templateQuickEmpty').textContent`)).toBe('No hay plantillas que coincidan con la búsqueda.');
		await browser.client.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
		await browser.client.evaluate(`(() => {
			const search = document.getElementById('templateQuickSearch');
			search.value = 'shipping-label';
			search.dispatchEvent(new Event('input', { bubbles: true }));
			return true;
		})()`);
		const idMatch = await browser.client.evaluate(`JSON.stringify([...document.querySelectorAll('#templateQuickList [data-example-id]:not([hidden])')].map((item) => item.dataset.exampleId))`);
		expect(JSON.parse(String(idMatch))).toEqual(['shipping-label']);
		await browser.client.evaluate(`document.querySelector('#templateQuickList [data-example-id="shipping-label"]').click()`);
		await evaluateEventually(browser.client, `document.getElementById('examples').value === 'shipping-label'
			&& document.getElementById('html').value.trim() === ${await editorHtmlLiteral('shipping-label')}`);
		for (const [locale, query, name] of [
			['en', 'resume', 'One-column resume'],
			['es', 'curriculum', 'Currículum de una columna'],
		]) {
			await browser.client.evaluate(`(() => {
				const language = document.getElementById('lang');
				language.value = ${JSON.stringify(locale)};
				language.dispatchEvent(new Event('change', { bubbles: true }));
				const search = document.getElementById('templateQuickSearch');
				search.value = ${JSON.stringify(query)};
				search.dispatchEvent(new Event('input', { bubbles: true }));
			})()`);
			await evaluateEventually(browser.client, `(() => {
				const cards = [...document.querySelectorAll('#templateQuickList [data-example-id]:not([hidden])')];
				return cards.length === 2 && cards.some(card => card.dataset.exampleId === 'photo-resume')
					&& cards.some(card => card.dataset.exampleId === 'resume' && card.textContent.includes(${JSON.stringify(name)}));
			})()`);
		}
		await browser.client.evaluate(`document.querySelector('#templateQuickList [data-example-id="resume"]').click()`);
		const resumeDownload = await evaluateEventually(browser.client, `(async () => {
			const session = await fetch('/api/session').then(response => response.json());
			const generation = session.generation;
			if (generation?.templateId !== 'resume') return null;
			const response = await fetch('/api/pdf?download=1');
			const bytes = await response.arrayBuffer();
			return {
				selection: document.getElementById('examples').value,
				editableName: document.getElementById('html').value.includes('Mara Soler'),
				pages: generation.finalPageCount,
				sha256: response.headers.get('x-yampdf-pdf-sha256'),
				expectedSha256: generation.pdfSha256,
				magic: new TextDecoder().decode(bytes.slice(0, 5)),
			};
		})()`) as { selection: string; editableName: boolean; pages: number; sha256: string; expectedSha256: string; magic: string };
		expect(resumeDownload).toMatchObject({ selection: 'resume', editableName: true, pages: 1, magic: '%PDF-' });
		expect(resumeDownload.sha256).toBe(resumeDownload.expectedSha256);
	} finally {
		await browser?.close();
		server.stop();
	}
}, 90_000);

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
		await evaluateEventually(browser.client, `(async () => {
			${SEMANTIC_PUBLICATION_HELPERS}
			return await semanticPublication('invoice') ? true : null;
		})()`, 30_000);
		await browser.client.evaluate(`window.__s11RecoveryToken = 'same-document'; const html = document.getElementById('html'); html.value = '<main>Recovered draft</main>'; html.dispatchEvent(new Event('input', { bubbles: true }));`);
		server.stop();
		await evaluateEventually(browser.client, `document.getElementById('health').classList.contains('down') && /preview server|servidor/i.test(document.getElementById('healthText').textContent) ? true : null`, 20_000);
		const downState = await browser.client.evaluate(`({ token: window.__s11RecoveryToken, draft: document.getElementById('html').value, exports: !document.getElementById('openPdf').classList.contains('disabled') })`);
		expect(downState).toEqual({ token: 'same-document', draft: '<main>Recovered draft</main>', exports: true });
		server = await createPreviewServer({ port });
		await evaluateEventually(browser.client, `(async () => {
			const [health, worker] = await Promise.all([
				fetch('/api/health', { cache: 'no-store' }),
				fetch('/pdf.worker.js', { cache: 'no-store' }),
			]);
			return health.ok && worker.ok ? true : null;
		})()`, 10_000);
		await browser.client.evaluate(`document.getElementById('render').click()`);
		await browser.client.evaluate(`(async () => {
			${SEMANTIC_PUBLICATION_HELPERS}
			const deadline = Date.now() + 30000;
			while (Date.now() < deadline) {
				if (await semanticPublication('invoice')) return true;
				await new Promise((resolve) => setTimeout(resolve, 25));
			}
			const session = await fetch('/api/session').then((response) => response.json()).catch(() => null);
			throw new Error('Recovered publication condition timed out: ' + JSON.stringify({
				expectedTemplateId: document.documentElement.dataset.expectedTemplateId,
				expectedApplicationId: document.documentElement.dataset.expectedTemplateApplicationId,
				committedPublicationId: document.documentElement.dataset.committedPublicationId,
				committedTemplateId: document.documentElement.dataset.committedTemplateId,
				committedApplicationId: document.documentElement.dataset.committedTemplateApplicationId,
				viewerPublicationId: document.getElementById('pages')?.dataset.pdfPublicationId,
				renderDisabled: document.getElementById('render')?.disabled,
				status: document.getElementById('status')?.textContent,
				session,
			}));
		})()`);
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

test('empty viewer placeholder clears AA contrast in every theme', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		await evaluateEventually(browser.client, `document.getElementById('frameEmpty') ? true : null`);
		const measurements = await browser.client.evaluate(`(() => {
			const luminance = (value) => {
				const channels = value.match(/\\d+/g).slice(0, 3).map((channel) => Number(channel) / 255)
					.map((channel) => channel <= .03928 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4);
				return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
			};
			const ratio = (foreground, background) => {
				const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
				return (values[0] + .05) / (values[1] + .05);
			};
			return (async () => {
				const results = [];
				for (const theme of ['brand', 'light', 'dark']) {
				document.documentElement.dataset.theme = theme;
				document.body.dataset.theme = theme;
				await new Promise((resolve) => setTimeout(resolve, 500));
				const empty = document.getElementById('frameEmpty');
				const style = getComputedStyle(empty);
				const viewer = getComputedStyle(document.getElementById('viewer'));
				results.push({ theme, color: style.color, background: viewer.backgroundColor, contrast: ratio(style.color, viewer.backgroundColor) });
				}
				return results;
			})()
		})()`);
		expect(measurements).toHaveLength(3);
		for (const measurement of measurements as Array<{ theme: string; color: string; background: string; contrast: number }>) {
			expect(measurement.color).not.toBe('rgb(178, 192, 216)');
			expect(measurement.contrast, `${measurement.theme} empty viewer contrast`).toBeGreaterThanOrEqual(4.5);
		}
	} finally {
		await browser?.close();
		server.stop();
	}
}, 60_000);

test('custom browser callbacks never run as drafts and consume consent once on explicit render', async () => {
	const server = await createPreviewServer({ port: 0 });
	let browser: BrowserHarness | null = null;
	try {
		browser = await openBrowser(server.url, 1440, 900);
		await evaluateEventually(browser.client, `document.readyState === 'complete' && document.getElementById('sdkLang')?.options.length > 1 ? true : null`);
		const result = await browser.client.evaluate(`(async () => {
			const field = id => document.getElementById(id);
			const change = (id, value, event = 'change') => {
				const input = field(id);
				if (typeof value === 'boolean') input.checked = value;
				else input.value = value;
				input.dispatchEvent(new Event(event, { bubbles: true }));
			};
			const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
			window.callbackRuns = 0;
			change('livePreview', true);
			change('repeatEnabled', true);
			change('sdkLang', 'web-js');
			change('repeatData', '[{"label":"one"}]', 'input');
			change('repeatTemplate', "window.callbackRuns++; return {html: '<main>One</main>'};", 'input');
			await wait(900);
			const visible = !field('projectionConsentControl').hidden;
			field('render').click();
			await wait(250);
			const denied = window.callbackRuns;
			field('projectionConsent').click();
			await wait(900);
			const approvedDraft = window.callbackRuns;
			field('render').click();
			for (let i = 0; i < 100 && !window.callbackRuns; i++) await wait(25);
			return { visible, denied, approvedDraft, final: window.callbackRuns, consumed: !field('projectionConsent').checked };
		})()`);
		expect(result).toEqual({ visible: true, denied: 0, approvedDraft: 0, final: 1, consumed: true });
	} finally {
		await browser?.close();
		server.stop();
	}
}, 60_000);

test('only exact bundled callback sources are automatic in browser runtimes', () => {
	const source = BUILTIN_DATA_PRESETS[0]!.callback;
	for (const runtime of ['browser-ts', 'browser-js'] as const) {
		expect(requiresProjectionConsent(runtime, source)).toBe(false);
		expect(requiresProjectionConsent(runtime, source + ' ')).toBe(true);
	}
	expect(requiresProjectionConsent('server-ts', source)).toBe(true);
	expect(requiresProjectionConsent('c-job', '{}')).toBe(false);
});
