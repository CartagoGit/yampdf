import { openRepositoryFixture } from '../../../libs/repository-cache/repository-cache.service.ts';
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { compileCapabilityCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import { resolvePackageDistributions } from '../../../libs/package-downloads/downloads.registry.ts';
import { SDK_RENDER_OPERATIONS } from '../../../libs/capabilities/capability.model.ts';
import { PREVIEW_LINK_THEMES } from '../../../libs/capabilities/preview-link.model.ts';
import { selectSdkExecution } from '../../../libs/capabilities/sdk-execution.model.ts';
import bindingSchema from '../../../product/yampdf/bindings/capability.schema.json';
import { operationJob, operationOptionRecords, parseCapabilityCatalog, projectionLanguageRecords } from '../src/client/capability-catalog.model.ts';
import { BUILTIN_TEMPLATE_IDS } from '../src/client/template-gallery.registry.ts';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';
import { openOwnedPreviewBrowser } from './devtools-browser.helper.ts';
import { ensureTestChrome } from '../../../libs/native/chrome-toolchain.helper.ts';
import { prepareNativeWorker } from '../../../libs/native/native.helper.ts';

const ROOT = join(import.meta.dir, '../../..');
let server: PreviewServer | null = null;

// Prepare the native fixture before Bun enters the five-second beforeAll hook.
// A clean worktree can otherwise spend over a minute compiling the worker while
// createPreviewServer is starting, producing a false hook timeout before any
// browser assertion runs. Warm worktrees pay no cost here.
prepareNativeWorker();

// Shared by the diagnostic and the real pointer fixture.
const controlGeometry = String.raw`
	const frame = () => new Promise(requestAnimationFrame);
	const focusAndScrollToControl = async (element) => {
		element.focus({ preventScroll: true });
		element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
		await frame();
		await frame();
	};
	const measureControlClipping = (element) => {
		const rect = element.getBoundingClientRect();
		const target = { id: element.id, rect: rect.toJSON() };
		const viewport = { width: innerWidth, height: innerHeight, devicePixelRatio, scrollX, scrollY };
		const physicalPixelTolerance = 1 / Math.max(1, devicePixelRatio);
		const exceeds = (value, limit) => value - limit > physicalPixelTolerance;
		if (rect.width <= 0 || rect.height <= 0 || rect.left < -physicalPixelTolerance || rect.top < -physicalPixelTolerance
			|| exceeds(rect.right, innerWidth) || exceeds(rect.bottom, innerHeight)) {
			return { kind: 'viewport', target, viewport };
		}
		for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
			const { overflowX, overflowY } = getComputedStyle(ancestor);
			if (![overflowX, overflowY].some((overflow) => ['auto', 'clip', 'hidden', 'scroll'].includes(overflow))) continue;
			const clip = ancestor.getBoundingClientRect();
			const left = clip.left + ancestor.clientLeft;
			const top = clip.top + ancestor.clientTop;
			const right = left + ancestor.clientWidth;
			const bottom = top + ancestor.clientHeight;
			if (rect.left < left - physicalPixelTolerance || rect.top < top - physicalPixelTolerance
				|| exceeds(rect.right, right) || exceeds(rect.bottom, bottom)) {
				const constraint = {
					id: ancestor.id, className: ancestor.className, overflowX, overflowY,
					left, top, right, bottom, scrollLeft: ancestor.scrollLeft, scrollTop: ancestor.scrollTop,
					scrollWidth: ancestor.scrollWidth, scrollHeight: ancestor.scrollHeight,
				};
				return { kind: 'ancestor', target, viewport, constraint };
			}
		}
		return null;
	};
`;

async function evaluateCapabilityUi(
	url: string,
	width: number,
	height: number,
	expected: Awaited<ReturnType<typeof compileCapabilityCatalog>>,
): Promise<Record<string, unknown>> {
	const availableOperations = operationOptionRecords(expected);
	const browser = await openOwnedPreviewBrowser({
		root: ROOT,
		enginePath: ensureTestChrome(ROOT),
		url,
		profilePrefix: 'capability-browser-',
		width,
		height,
		defaultEvaluateTimeoutMs: 30_000,
		evaluateTimeoutMessage: () => 'Capability UI evaluation timed out',
		startupStderr: 'capture',
		startupError: (error, w, h, diagnostic) => `Capability UI at ${w}x${h}: ${String(error)} ${diagnostic}`,
		readyTimeoutMs: 60_000,
		readyEvaluationTimeoutMs: 2_000,
		readyExpression: `(() => {
			const operation = document.getElementById('operationType');
			return Boolean(operation && !operation.disabled
				&& operation.options.length === ${availableOperations.length}
				&& document.getElementById('sdkLang')?.options.length === ${projectionLanguageRecords(expected).length});
		})()`,
	});
	try {
		return await browser.client.evaluate(`(async () => {
			const byId = (id) => document.getElementById(id);
			const rectsDoNotOverlap = (elements) => elements.every((element, index) => {
				const rect = element.getBoundingClientRect();
				return elements.slice(index + 1).every((next) => {
					const other = next.getBoundingClientRect();
					return rect.right <= other.left || other.right <= rect.left || rect.bottom <= other.top || other.bottom <= rect.top;
				});
			});
			const fitsHorizontally = (elements) => elements.every((element) => {
				const rect = element.getBoundingClientRect();
				return rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.right <= innerWidth;
			});
			${controlGeometry}
			const scrollToAndMeasureClipping = async (element) => {
				await focusAndScrollToControl(element);
				return measureControlClipping(element);
			};
		const clippedFixture = document.createElement('div');
		clippedFixture.id = 'capabilities-real-clipping';
		clippedFixture.style.cssText = 'position:fixed;left:8px;top:8px;width:10px;height:10px;overflow:clip;opacity:0';
		const clippedSyntheticControl = document.createElement('button');
		clippedSyntheticControl.id = 'capabilities-clipped-control';
		clippedSyntheticControl.style.cssText = 'display:block;width:24px;height:24px;padding:0';
		clippedFixture.append(clippedSyntheticControl);
		document.body.append(clippedFixture);
		const clippedSyntheticResult = await scrollToAndMeasureClipping(clippedSyntheticControl);
		clippedFixture.remove();
			const themeGeometry = {};
			const mergeActionClipping = {};
			for (const themeName of ${JSON.stringify(PREVIEW_LINK_THEMES)}) {
				const themeSelect = byId('theme');
				themeSelect.value = themeName;
				themeSelect.dispatchEvent(new Event('change', { bubbles: true }));
				await new Promise(requestAnimationFrame);
				await new Promise(requestAnimationFrame);
				const dataTab = byId('editorTabData');
				dataTab.click();
				await new Promise(requestAnimationFrame);
				dataTab.focus();
				dataTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
				await new Promise(requestAnimationFrame);
				await new Promise(requestAnimationFrame);
				const templateTab = byId('editorTabTemplates');
				const keyboardFocusReachedTemplateTab = document.activeElement === templateTab
					&& templateTab.getAttribute('aria-selected') === 'true' && templateTab.tabIndex === 0;
				const tabs = [...document.querySelectorAll('.editor-tabs [role="tab"]')];
				const operation = byId('operationType');
				const template = byId('examples');
				const render = byId('render');
				const header = [operation.closest('.operation-workspace'), template.closest('.template-selector-field'), render, document.querySelector('.editor-tabs')];
				const groupButtons = [...byId('templateOperationGroups').querySelectorAll('[data-operation-id]')];
				const templateControls = [
					byId('templateQuickSearch'), byId('templateQuickSearchClear'),
					...byId('templateQuickList').querySelectorAll('button:not([hidden])'),
				];
				const templateControlsDoNotOverlap = rectsDoNotOverlap(templateControls);
				const templateControlsFitViewport = fitsHorizontally(templateControls);
				const representativeTemplate = byId('templateQuickList').querySelector('button:not([hidden])');
				const templateClipping = representativeTemplate
					? await scrollToAndMeasureClipping(representativeTemplate) : 'missing';
				if (templateClipping) throw Error('Template clipping: ' + JSON.stringify(templateClipping));
				const representativeTemplateReachable = document.activeElement === representativeTemplate;
				const mergeGroup = byId('templateOperationGroups').querySelector('[data-operation-id="merge"]');
				const operationGroupReachable = (await scrollToAndMeasureClipping(mergeGroup)) === null;
				const focusOnOperationGroup = document.activeElement === mergeGroup;
				mergeGroup.click();
				await new Promise(requestAnimationFrame);
				const transport = byId('templateTransportWorkspace');
				const transportControls = [
					transport.querySelector('.template-library__transport-copy'),
					transport.querySelector('.template-library__operation-meta'),
					byId('templateOpenMergeDialog'),
				].filter((element) => element && !element.hidden);
				const mergeAction = byId('templateOpenMergeDialog');
				const mergeActionFailure = await scrollToAndMeasureClipping(mergeAction);
				if (mergeActionFailure) mergeActionClipping[themeName] = { operation: 'merge', ...mergeActionFailure };
				mergeAction.focus();
				const mergeActionFocused = document.activeElement === mergeAction;
				mergeAction.click();
				await new Promise(requestAnimationFrame);
				const mergeDialog = document.querySelector('#pdfMergeMount dialog.pdf-merge');
				const mergeActionOpened = Boolean(mergeDialog?.open);
				mergeDialog?.close();
				themeGeometry[themeName] = {
					themeApplied: document.documentElement.dataset.theme === themeName,
					headerControlsDoNotOverlap: rectsDoNotOverlap(header),
					headerControlsFitViewport: fitsHorizontally(header),
					tabsDoNotOverlap: rectsDoNotOverlap(tabs),
					tabsFitViewport: fitsHorizontally(tabs),
					keyboardFocusReachedTemplateTab,
					operationGroupsDoNotOverlap: rectsDoNotOverlap(groupButtons),
					operationGroupsFitViewport: fitsHorizontally(groupButtons),
					templateControlsDoNotOverlap,
					templateControlsFitViewport,
					representativeTemplateReachable,
					operationGroupReachable,
					operationTransportDoNotOverlap: rectsDoNotOverlap(transportControls),
					operationTransportFitsViewport: fitsHorizontally(transportControls),
					mergeActionReachable: mergeActionFailure === null,
					mergeActionFocused,
					mergeActionOpened,
					operationGroupFocusReachedControl: focusOnOperationGroup,
				};
				byId('templateOperationGroups').querySelector('[data-operation-id="render"]').click();
				byId('editorTabData').click();
			}
			byId('theme').value = 'brand';
			byId('theme').dispatchEvent(new Event('change', { bubbles: true }));
			const operation = byId('operationType');
			const template = byId('examples');
			const render = byId('render');
			const groups = byId('templateOperationGroups');
			const controls = [operation, template, render].map((element) => element.getBoundingClientRect());
			const noOverlap = controls.every((rect, index) => controls.slice(index + 1).every((next) =>
				rect.right <= next.left || next.right <= rect.left || rect.bottom <= next.top || next.bottom <= rect.top));
			byId('editorTabData').click();
			await new Promise(requestAnimationFrame);
			const reference = byId('operationInputReference');
			if (!byId('editorDataPanel').contains(reference)) throw Error('Operation fields escaped the data panel');
			reference.querySelector('summary').click();
			const fieldList = byId('operationInputFields');
			await Promise.all(reference.getAnimations({ subtree: true }).map(animation => animation.finished));
			const referenceArea = fieldList.getBoundingClientRect();
			const referenceVisible = reference.open && referenceArea.width > 0
				&& referenceArea.left >= 0 && referenceArea.right <= innerWidth
				&& fieldList.textContent.includes('imageOptimization') && fieldList.textContent.includes('lossless');

			reference.querySelector('summary').click();

			byId('editorTabData').click();
			await new Promise(requestAnimationFrame);
			const sdk = byId('sdkLang');
			sdk.value = 'web-js';
			sdk.dispatchEvent(new Event('change', { bubbles: true }));
			const editor = byId('repeatTemplate');
			editor.value = 'return it;';
			editor.focus();
			editor.setSelectionRange(9, 9);
			editor.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', ctrlKey: true, bubbles: true }));
			const suggestions = byId('repeatSuggestionList');
			const first = suggestions.querySelector('[data-completion-id="item"]');
			const menuArea = suggestions.getBoundingClientRect();
			const suggestionVisible = !suggestions.hidden && document.activeElement === first
				&& menuArea.width > 0 && menuArea.left >= 0 && menuArea.right <= innerWidth;
			first?.click();
			const completedSource = editor.value;
			const restoredFocus = document.activeElement === editor && suggestions.hidden;
			sdk.value = 'c';
			sdk.dispatchEvent(new Event('change', { bubbles: true }));
			const cSuppressesCallbacks = byId('repeatSuggestion').hidden;
			const initialOperation = operation.value;
			const html = byId('html');
			const initialHtml = html.value;
			const initialPublication = document.documentElement.dataset.committedPublicationId;
			byId('editorTabTemplates').click();
			await new Promise(requestAnimationFrame);
			const sources = byId('templateRenderWorkspace');
			const transport = byId('templateTransportWorkspace');
			const launch = byId('templateOpenMergeDialog');
			const dialog = document.querySelector('#pdfMergeMount dialog.pdf-merge');
			const visibleTemplateIds = () => [...byId('templateQuickList').querySelectorAll('button:not([hidden])')]
				.map((item) => item.dataset.exampleId).sort();
			const initialTemplateIds = visibleTemplateIds();
			groups.querySelector('[data-operation-id="merge"]').click();
			const mergeMode = sources.hidden && !transport.hidden && !launch.hidden && !dialog.open
				&& byId('templateOperationInputs').textContent.includes('inputs');
			const example = byId('operationSdkExample');
			const exampleLanguage = byId('operationSdkExampleLanguage');
			exampleLanguage.value = 'java';
			exampleLanguage.dispatchEvent(new Event('change', { bubbles: true }));
			const expectedExample = byId('operationSdkExampleSource').dataset.copySource;
			if (!byId('operationSdkExampleSource').querySelector('span')) throw Error('Java syntax missing');
			let clipboardSource = '';
			Object.defineProperty(navigator, 'clipboard', {
				configurable: true, value: { writeText: async (source) => { clipboardSource = source; } },
			});
			byId('copyOperationSdkExample').click();
			await new Promise(requestAnimationFrame);
			const copiedJavaExample = !example.hidden && expectedExample?.includes('mergeBytes(')
				&& clipboardSource === expectedExample && byId('copyOperationSdkExampleStatus').textContent.length > 0;

			launch.focus();
			launch.click();
			const mergeOpened = dialog.open;
			const closed = new Promise((resolve) => dialog.addEventListener('close', resolve, { once: true }));
			dialog.close();
			await closed;
			const mergeFocusRestored = document.activeElement === launch;
			groups.querySelector('[data-operation-id="save"]').click();
			const saveMode = sources.hidden && !transport.hidden && launch.hidden && !dialog.open;
			const locale = byId('lang');
			const originalLocale = locale.value;
			locale.value = 'es';
			locale.dispatchEvent(new Event('change'));
			exampleLanguage.value = 'dotnet';
			exampleLanguage.dispatchEvent(new Event('change'));
			const localizedSave = byId('templateOperationTitle').textContent.includes('Guardar')
				&& byId('templateOperationDescription').textContent.startsWith('Escribe')
				&& byId('templateOperationGroup').textContent === 'Guardar'
				&& !!byId('operationSdkExampleSource').querySelector('span');
			locale.value = originalLocale;
			locale.dispatchEvent(new Event('change'));
			const saveUsesSupportedExamples = !example.hidden
				&& [...exampleLanguage.options].every(({ value }) => ['ts', 'js', 'python', 'php', 'go', 'dotnet'].includes(value))
				&& exampleLanguage.options.length === 6;

			groups.querySelector('[data-operation-id="arrangePages"]').click();
			exampleLanguage.value = 'python';
			exampleLanguage.dispatchEvent(new Event('change', { bubbles: true }));
			const arrangementExample = byId('operationSdkExampleSource').dataset.copySource;
			byId('copyOperationSdkExample').click();
			await new Promise(requestAnimationFrame);
			const copiedArrangementExample = !example.hidden && launch.hidden
				&& [...exampleLanguage.options].map(({ value }) => value).sort().join(',') === 'js,php,python,ts'
				&& arrangementExample?.includes('arrange_pages(') && arrangementExample.includes('arranged.pdf')
				&& arrangementExample.includes("selection_order='interleaved'")
				&& clipboardSource === arrangementExample && byId('copyOperationSdkExampleStatus').textContent.length > 0;

			groups.querySelector('[data-operation-id="render"]').click();
			exampleLanguage.value = 'java';
			exampleLanguage.dispatchEvent(new Event('change', { bubbles: true }));
			const javaRenderExample = byId('operationSdkExampleSource').dataset.copySource;
			const templateRoundTrip = !example.hidden && javaRenderExample?.includes('client.render(') && !sources.hidden && transport.hidden;
			const visibleTemplateIdsAfterRoundTrip = visibleTemplateIds();
			const sourcePreserved = html.value === initialHtml
				&& document.documentElement.dataset.committedPublicationId === initialPublication;
			byId('editorTabData').click();
			const chooseOperation = (id) => {
				operation.value = id;
				operation.dispatchEvent(new Event('change', { bubbles: true }));
			};
			const presets = byId('repeatPreset');
			const renderAllowsRepeatAuthoring = !presets.disabled;
			chooseOperation('repeat');
			await new Promise(requestAnimationFrame);
			const variantId = [...presets.options].find(({ value }) => value !== 'custom')?.value;
			const choosePreset = (id) => {
				presets.value = id;
				presets.dispatchEvent(new Event('change', { bubbles: true }));
			};
			if (variantId) choosePreset(variantId);
			const beforeSwitch = byId('repeatData').value;
			chooseOperation('save');
			const otherOperationHasNoPresets = presets.disabled
				&& !byId('dataPresetOperationNotice').hidden && byId('repeatData').value === beforeSwitch;
			chooseOperation('repeat');
			const presetRestored = Boolean(variantId) && !presets.disabled && presets.value === variantId;
			choosePreset('custom');
			chooseOperation('save');
			chooseOperation('repeat');
			const customRemainsCustom = presets.value === 'custom' && byId('repeatData').value === beforeSwitch;
			const clippingFixture = document.createElement('div');
			clippingFixture.id = 'capabilities-clipping-fixture';
			clippingFixture.style.cssText = 'position:fixed;left:8px;top:8px;width:10px;height:10px;overflow:clip;opacity:0';
			const clippedButton = document.createElement('button');
			clippedButton.id = 'capabilities-clipped-control';
			clippedButton.style.cssText = 'display:block;width:24px;height:24px;padding:0';
			clippingFixture.append(clippedButton);
			document.body.append(clippingFixture);
			let clippedControl;
			try {
				clippedControl = await scrollToAndMeasureClipping(clippedButton);
			} finally {
				clippingFixture.remove();
			}
			return {
				operationValues: [...operation.options].map((option) => option.value),
				languageValues: [...byId('sdkLang').options].map((option) => option.value),
				summaryLanguageValues: [...byId('summaryLanguage').options].map((option) => option.value),
				operationChips: groups.querySelectorAll('[data-operation-id]').length,
				referenceVisible,
				suggestionVisible,
				completedSource,
				restoredFocus,
				cSuppressesCallbacks,
				selectedOperation: initialOperation,
				mergeActionClipping, clippedControl, clippedSyntheticResult,
				noOverlap, themeGeometry, mergeMode, mergeOpened, mergeFocusRestored, saveMode, templateRoundTrip, sourcePreserved,
				initialTemplateIds, restoredTemplateIds: visibleTemplateIdsAfterRoundTrip,
				renderAllowsRepeatAuthoring, otherOperationHasNoPresets, presetRestored, customRemainsCustom,
				copiedJavaExample, localizedSave, saveUsesSupportedExamples, copiedArrangementExample,
			};
		})()`) as Record<string, unknown>;
	} finally {
		await browser.close();
	}
}

beforeAll(async () => {
	server = await createPreviewServer({ port: 0 });
	});

afterAll(() => {
	server?.stop();
	server = null;
});

type PreviewBrowser = Awaited<ReturnType<typeof openOwnedPreviewBrowser>>;

interface ControlMeasurement {
	x: number;
	y: number;
	width: number;
	height: number;
	dpr: number;
	overflow: number;
	focused: boolean;
	hit: boolean;
	clipping: unknown;
}

const measureTrustedTarget = String.raw`${controlGeometry}
	const measureTrustedTarget = async (control) => {
		control.addEventListener('pointerdown', (event) => {
			control.dataset.trustedPointer = String(event.isTrusted && event.target === control);
		}, { capture: true, once: true });
		control.addEventListener('click', (event) => {
			control.dataset.trustedClick = String(event.isTrusted && event.target === control);
			control.dataset.focusedAtClick = String(document.activeElement === control);
		}, { capture: true, once: true });
		await focusAndScrollToControl(control);
		const rect = control.getBoundingClientRect();
		const x = rect.left + rect.width / 2;
		const y = rect.top + rect.height / 2;
		return {
			x, y, width: innerWidth, height: innerHeight, dpr: devicePixelRatio,
			overflow: rect.bottom - innerHeight,
			focused: document.activeElement === control,
			hit: document.elementFromPoint(x, y) === control,
			clipping: measureControlClipping(control),
		};
	};
`;

async function clickMeasuredControl(browser: PreviewBrowser, id: string, measurement: ControlMeasurement): Promise<void> {
	expect(measurement.focused).toBe(true);
	expect(measurement.hit).toBe(true);
	const { x, y } = measurement;
	await browser.client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
	await browser.client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
	await browser.client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
	const evidence = await browser.client.evaluate(`(() => {
		const control = document.getElementById(${JSON.stringify(id)});
		return control && {
			pointer: control.dataset.trustedPointer,
			click: control.dataset.trustedClick,
			focus: control.dataset.focusedAtClick,
		};
	})()`);
	expect(evidence).toEqual({ pointer: 'true', click: 'true', focus: 'true' });
}

test('small physical viewport overflow keeps controls within reach and Merge opens in every theme', async () => {
	const runningServer = server;
	if (!runningServer) throw new Error('Preview capability test server did not start');
	const viewport = { width: 390, height: 844 };
	const browser = await openOwnedPreviewBrowser({
		root: ROOT, enginePath: ensureTestChrome(ROOT), url: runningServer.url,
		profilePrefix: 'capability-trusted-', ...viewport, defaultEvaluateTimeoutMs: 30_000,
		evaluateTimeoutMessage: () => 'Capability pointer evaluation timed out',
		startupStderr: 'capture',
		startupError: (error, width, height, diagnostic) => `Capability pointer at ${width}x${height}: ${String(error)} ${diagnostic}`,
		readyTimeoutMs: 60_000, readyEvaluationTimeoutMs: 2_000,
		readyExpression: "Boolean(document.getElementById('operationType'))",
	});
	const setScale = (deviceScaleFactor: number) => browser.client.send('Emulation.setDeviceMetricsOverride', {
		...viewport, deviceScaleFactor, mobile: false,
	});
	try {
		for (const fixture of [{ dpr: 1, overflow: 0.07 }, { dpr: 1.5, overflow: 0.5 }]) {
			await setScale(fixture.dpr);
			const id = `trusted-viewport-edge-${fixture.dpr}`;
			const measurement = await browser.client.evaluate(`(async () => {
				${measureTrustedTarget}
				const button = document.createElement('button');
				button.id = ${JSON.stringify(id)};
				button.type = 'button';
				button.textContent = 'Edge';
				Object.assign(button.style, {
					position: 'fixed', inset: 'auto', top: (innerHeight - 36) + 'px', left: '8px',
					width: '44px', height: '${36 + fixture.overflow}px', minHeight: '0',
					padding: '0', margin: '0', border: '0', boxSizing: 'border-box', zIndex: '2147483647',
					transform: 'none',
				});
				document.body.append(button);
				return await measureTrustedTarget(button);
			})()`) as ControlMeasurement;
			expect(measurement).toMatchObject({ ...viewport, dpr: fixture.dpr, clipping: null });
			expect(Math.abs(measurement.overflow - fixture.overflow)).toBeLessThan(0.02);
			const physicalOverflow = measurement.overflow * measurement.dpr;
			expect(physicalOverflow).toBeGreaterThan(0);
			expect(physicalOverflow).toBeLessThan(1);
			await clickMeasuredControl(browser, id, measurement);
			await browser.client.evaluate(`document.getElementById(${JSON.stringify(id)}).remove()`);
		}
		await setScale(1);
		const id = 'templateOpenMergeDialog';
		for (const theme of PREVIEW_LINK_THEMES) {
			const measurement = await browser.client.evaluate(`(async () => {
				${measureTrustedTarget}
				const theme = document.getElementById('theme');
				theme.value = ${JSON.stringify(theme)};
				theme.dispatchEvent(new Event('change', { bubbles: true }));
				await frame();
				await frame();
				document.getElementById('editorTabTemplates').click();
				await frame();
				const group = document.querySelector('[data-operation-id="merge"]');
				if (!group) throw new Error('Merge group missing');
				await focusAndScrollToControl(group);
				group.click();
				await frame();
				const control = document.getElementById(${JSON.stringify(id)});
				if (!control || control.hidden) throw new Error('Merge control missing');
				return { ...await measureTrustedTarget(control), theme: document.documentElement.dataset.theme };
			})()`) as ControlMeasurement & { theme: string };
			expect(measurement).toMatchObject({ ...viewport, theme, clipping: null });
			await clickMeasuredControl(browser, id, measurement);
			const opened = await browser.client.evaluate(`(async () => {
				const dialog = document.querySelector('#pdfMergeMount dialog.pdf-merge');
				for (let attempt = 0; attempt < 10 && !dialog?.open; attempt++) await new Promise(requestAnimationFrame);
				if (!dialog?.open) return false;
				dialog.close();
				return true;
			})()`);
			expect(opened).toBe(true);
		}
	} finally {
		await browser.close();
	}
});

test('the preview serves the exact compiled library capability catalog without an engine call', async () => {
	const runningServer = server;
	if (!runningServer) throw new Error('Preview capability test server did not start');
	const response = await fetch(`${runningServer.url}/api/capabilities`);
	expect(response.status).toBe(200);
	const received = await response.json();
	const installations = Object.fromEntries(
		resolvePackageDistributions(ROOT).map(({ identity, installation }) => [identity.componentId, installation]),
	);
	const expected = await compileCapabilityCatalog(ROOT, { installations });
	expect(received).toEqual(expected);
	for (const language of ['ts', 'js', 'python', 'php', 'go', 'dotnet', 'java']) {
		const installation = installations[language === 'js' ? 'ts' : language];
		expect(installation).toBeDefined();
		expect(received.languages.find(({ id }: { id: string }) => id === language)?.installation).toEqual(installation);
	}
	for (const language of ['web-ts', 'web-js', 'c']) {
		expect(received.languages.find(({ id }: { id: string }) => id === language)).not.toHaveProperty('installation');
	}
	expect(expected.operations).toContainEqual(expect.objectContaining({ id: 'mergeFiles', resultKind: 'json' }));
	expect(expected.languages.map((language) => language.id)).toEqual(['c', 'dotnet', 'go', 'java', 'js', 'php', 'python', 'ts', 'web-js', 'web-ts']);
	expect(expected.languages.find((language) => language.id === 'go')).toMatchObject({ purpose: 'code-example', transport: 'local-worker', operations: { merge: 'MergeBytes' } });
	expect(expected.languages.find((language) => language.id === 'dotnet')).toMatchObject({ purpose: 'code-example', transport: 'local-worker', operations: { merge: 'MergeBytesAsync' } });
	expect(expected.languages.find((language) => language.id === 'java')).toMatchObject({ purpose: 'code-example', transport: 'local-worker', operations: { merge: 'mergeBytes' } });
});

test('operation and language records are catalog-derived and a synthetic operation needs no Preview edit', () => {
	const catalog = parseCapabilityCatalog({
		format: 'yampdf-capabilities',
		catalogVersion: 1,
		contractVersion: 0,
		sourceSchema: 'job.schema.json',
		operations: [
			{
				id: 'archive', source: 'transport', group: 'pdf', title: 'Archive PDF', description: 'Synthetic operation',
				resultKind: 'pdf', bindingExport: 'archive', requiredFields: ['contractVersion', 'operation', 'inputs'], optionalFields: [],
				examples: [{ id: 'archive-basic', title: 'Archive a PDF' }],
			},
		],
		languages: [],
	});
	const records = operationOptionRecords(catalog);
	expect(records).toHaveLength(1);
	expect(records[0]).toMatchObject({ label: 'pdf / Archive PDF', operation: { id: 'archive' } });
	expect(operationJob(catalog, 'archive', { inputs: ['a.pdf'] })).toEqual({
		contractVersion: 0,
		operation: 'archive',
		inputs: ['a.pdf'],
	});
});

test('installed SDK execution declares its own valid operations independently of examples', async () => {
	const workspace = openRepositoryFixture(ROOT);
	const bindingsDirectory = workspace.path;
	try {
		const binding = join(bindingsDirectory, 'fixture');
		await mkdir(binding);
		await writeFile(join(binding, 'index.ts'), 'export function renderJob() {}\nexport function repeat() {}\nexport function renderBatch() {}\n');
		const writeDescriptor = (operations: unknown) => writeFile(join(binding, 'capability.json'), JSON.stringify({
			format: 'yampdf-binding-capabilities',
			bindingVersion: 1,
			bindingId: 'fixture',
			exportSyntax: 'typescript',
			exportPattern: 'export function {{export}}',
			exportSource: 'index.ts',
			languages: [{ id: 'fixture', title: 'Installed fixture', entrypoint: 'index.ts', fileExtension: 'ts', transport: 'server',
				setup: [], sdkExecution: { runtime: 'node', neutralEntrypoint: 'renderJob', operations } }],
			operations: { repeat: 'repeat', renderBatch: 'renderBatch' },
		}));
		const compile = () => compileCapabilityCatalog(ROOT, { bindingsDirectory });
		await writeDescriptor(['render']);
		const catalog = await compile();
		expect(catalog.languages[0]?.operations).toEqual({ repeat: 'repeat', renderBatch: 'renderBatch' });
		expect(selectSdkExecution(catalog, 'fixture', 'render')).toMatchObject({ ok: true, target: { operations: ['render'] } });
		for (const operation of ['repeat', 'renderBatch']) {
			expect(selectSdkExecution(catalog, 'fixture', operation)).toEqual({ ok: false, code: 'UNSUPPORTED_SDK_OPERATION' });
		}
		const unavailable = { ...catalog, operations: catalog.operations.map((operation) =>
			operation.id === 'render' ? { ...operation, available: false } : operation) };
		expect(selectSdkExecution(unavailable, 'fixture', 'render')).toEqual({ ok: false, code: 'UNSUPPORTED_SDK_OPERATION' });

		for (const operations of [undefined, [], ['render', 'render'], ['merge']]) {
			await writeDescriptor(operations);
			await expect(compile()).rejects.toThrow('fixture.languages[0].sdkExecution.operations');
		}
		expect(bindingSchema.properties.languages.items.properties.sdkExecution.properties.operations.items.enum).toEqual([...SDK_RENDER_OPERATIONS]);
	} finally {
		workspace.dispose();
	}
});

test('SDK-only worker languages stay out of executable projection runtime choices', async () => {
	const catalog = await compileCapabilityCatalog(ROOT);
	expect(projectionLanguageRecords(catalog).map(({ id }) => id).sort()).toEqual(['c', 'js', 'php', 'python', 'ts', 'web-js', 'web-ts']);
	expect(projectionLanguageRecords(catalog).some(({ id }) => id === 'go' || id === 'dotnet' || id === 'java')).toBe(false);
});

const viewportCases = [
	{ width: 1440, height: 900 },
	{ width: 1280, height: 640 },
	{ width: 390, height: 844 },
] as const;

for (const viewport of viewportCases) {
	test(`${viewport.width}x${viewport.height} Preview renders operations and languages from the compiled catalog without overlap across themes`, async () => {
		const runningServer = server;
		if (!runningServer) throw new Error('Preview capability test server did not start');
		const expected = await compileCapabilityCatalog(ROOT);
		const result = await evaluateCapabilityUi(runningServer.url, viewport.width, viewport.height, expected);
		expect([...(result.operationValues as string[])].sort()).toEqual(operationOptionRecords(expected).map(({ operation }) => operation.id).sort());
		expect([...(result.languageValues as string[])].sort()).toEqual(projectionLanguageRecords(expected).map(({ id }) => id).sort());
		expect([...(result.summaryLanguageValues as string[])].sort()).toEqual([...(result.languageValues as string[])].sort());
		expect(result.operationChips).toBe(operationOptionRecords(expected).length);
		expect(result.selectedOperation).toBe('render');
		expect(result.noOverlap).toBe(true);
		const themeGeometry = result.themeGeometry as Record<string, Record<string, boolean>>;
		expect(Object.keys(themeGeometry).sort()).toEqual([...PREVIEW_LINK_THEMES].sort());
		const mergeActionClipping = result.mergeActionClipping as Record<string, unknown>;
		for (const theme of PREVIEW_LINK_THEMES) {
			const layout = `${viewport.width}x${viewport.height} ${theme} layout`;
			const clipping = mergeActionClipping[theme];
			expect(themeGeometry[theme], clipping ? `${layout}: ${JSON.stringify(clipping)}` : layout).toEqual({
				themeApplied: true,
				headerControlsDoNotOverlap: true,
				headerControlsFitViewport: true,
				tabsDoNotOverlap: true,
				tabsFitViewport: true,
				keyboardFocusReachedTemplateTab: true,
				operationGroupsDoNotOverlap: true,
				operationGroupsFitViewport: true,
				templateControlsDoNotOverlap: true,
				templateControlsFitViewport: true,
				representativeTemplateReachable: true,
				operationGroupReachable: true,
				operationTransportDoNotOverlap: true,
				operationTransportFitsViewport: true,
				mergeActionReachable: true,
				mergeActionFocused: true,
				mergeActionOpened: true,
				operationGroupFocusReachedControl: true,
			});
		}
		expect(result.clippedSyntheticResult).toMatchObject({
			kind: 'ancestor',
			target: { id: 'capabilities-clipped-control' },
			constraint: { id: 'capabilities-real-clipping', overflowX: 'clip', overflowY: 'clip' },
		});
		expect(result.clippedControl).toMatchObject({
			kind: 'ancestor',
			target: { id: 'capabilities-clipped-control' },
			constraint: { id: 'capabilities-clipping-fixture', overflowX: 'clip', overflowY: 'clip' },
		});
		expect(result.referenceVisible).toBe(true);
		expect(result.suggestionVisible).toBe(true);
		expect(result.completedSource).toBe('return item;');
		expect(result.restoredFocus).toBe(true);
		expect(result.cSuppressesCallbacks).toBe(true);
		expect({
			mergeMode: result.mergeMode, mergeOpened: result.mergeOpened, mergeFocusRestored: result.mergeFocusRestored,
			saveMode: result.saveMode, templateRoundTrip: result.templateRoundTrip, sourcePreserved: result.sourcePreserved,
		}).toEqual({
			mergeMode: true, mergeOpened: true, mergeFocusRestored: true, saveMode: true, templateRoundTrip: true, sourcePreserved: true,
		});
		const expectedTemplateIds = [...BUILTIN_TEMPLATE_IDS].sort();
		expect(result.initialTemplateIds).toEqual(expectedTemplateIds);
		expect(result.restoredTemplateIds).toEqual(expectedTemplateIds);
		expect(result.renderAllowsRepeatAuthoring).toBe(true);
		expect(result.otherOperationHasNoPresets).toBe(true);
		expect(result.presetRestored).toBe(true);
		expect(result.customRemainsCustom).toBe(true);
		expect(result.copiedJavaExample).toBe(true);
		expect(result.localizedSave).toBe(true);
		expect(result.saveUsesSupportedExamples).toBe(true);
		expect(result.copiedArrangementExample).toBe(true);
	}, 180_000);
}
