import { afterEach, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { compileCapabilityCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import { operationJob, operationOptionRecords, parseCapabilityCatalog, projectionLanguageRecords } from '../src/client/capability-catalog.model.ts';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';
import { openOwnedPreviewBrowser } from './devtools-browser.helper.ts';

const ROOT = join(import.meta.dir, '../../..');
const ENGINE = join(ROOT, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
let server: PreviewServer | null = null;

async function evaluateCapabilityUi(
	url: string,
	width: number,
	expected: Awaited<ReturnType<typeof compileCapabilityCatalog>>,
): Promise<Record<string, unknown>> {
	if (!existsSync(ENGINE)) {
		const provision = spawnSync('bun', [join(ROOT, 'tools/scripts/engine/fetch-engine.script.ts')], { cwd: ROOT, stdio: 'inherit', timeout: 180_000 });
		if (provision.status !== 0) throw new Error('engine fetch failed');
	}
	const availableOperations = operationOptionRecords(expected);
	const browser = await openOwnedPreviewBrowser({
		root: ROOT,
		enginePath: ENGINE,
		url,
		profilePrefix: 'capability-browser-',
		width,
		height: width <= 640 ? 844 : 900,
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
			const operation = byId('operationType');
			const template = byId('examples');
			const render = byId('render');
			const groups = byId('templateOperationGroups');
			const controls = [operation, template, render].map((element) => element.getBoundingClientRect());
			const noOverlap = controls.every((rect, index) => controls.slice(index + 1).every((next) =>
				rect.right <= next.left || next.right <= rect.left || rect.bottom <= next.top || next.bottom <= rect.top));
			const reference = byId('operationInputReference');
			reference.querySelector('summary').click();
			const fieldList = byId('operationInputFields');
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
			const initialTemplates = byId('templateQuickList').querySelectorAll('button:not([hidden])').length;
			groups.querySelector('[data-operation-id="merge"]').click();
			const mergeMode = sources.hidden && !transport.hidden && !launch.hidden && !dialog.open
				&& byId('templateOperationInputs').textContent.includes('inputs');
			const example = byId('operationSdkExample');
			const exampleLanguage = byId('operationSdkExampleLanguage');
			exampleLanguage.value = 'java';
			exampleLanguage.dispatchEvent(new Event('change', { bubbles: true }));
			const expectedExample = byId('operationSdkExampleSource').dataset.copySource;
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
			const saveUsesSupportedExamples = !example.hidden
				&& [...exampleLanguage.options].every(({ value }) => ['ts', 'js', 'python', 'php'].includes(value))
				&& exampleLanguage.options.length === 4;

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
			const templateRoundTrip = !sources.hidden && transport.hidden
				&& byId('templateQuickList').querySelectorAll('button:not([hidden])').length === initialTemplates
				&& initialTemplates === 18;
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
				noOverlap, mergeMode, mergeOpened, mergeFocusRestored, saveMode, templateRoundTrip, sourcePreserved,
				renderAllowsRepeatAuthoring, otherOperationHasNoPresets, presetRestored, customRemainsCustom,
				copiedJavaExample, saveUsesSupportedExamples, copiedArrangementExample,
			};
		})()`) as Record<string, unknown>;
	} finally {
		await browser.close();
	}
}

afterEach(() => {
	server?.stop();
	server = null;
});

test('the preview serves the exact compiled library capability catalog without an engine call', async () => {
	server = await createPreviewServer({ port: 0 });
	const response = await fetch(`${server.url}/api/capabilities`);
	expect(response.status).toBe(200);
	const received = await response.json();
	const expected = await compileCapabilityCatalog(ROOT);
	expect(received).toEqual(expected);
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

test('SDK-only worker languages stay out of executable projection runtime choices', async () => {
	const catalog = await compileCapabilityCatalog(ROOT);
	expect(projectionLanguageRecords(catalog).map(({ id }) => id).sort()).toEqual(['c', 'js', 'php', 'python', 'ts', 'web-js', 'web-ts']);
	expect(projectionLanguageRecords(catalog).some(({ id }) => id === 'go' || id === 'dotnet' || id === 'java')).toBe(false);
});

for (const width of [1440, 390] as const) {
	test(`${width}px Preview renders operations and languages from the compiled catalog without overlap`, async () => {
		server = await createPreviewServer({ port: 0 });
		const expected = await compileCapabilityCatalog(ROOT);
		const result = await evaluateCapabilityUi(server.url, width, expected);
		expect([...(result.operationValues as string[])].sort()).toEqual(operationOptionRecords(expected).map(({ operation }) => operation.id).sort());
		expect([...(result.languageValues as string[])].sort()).toEqual(projectionLanguageRecords(expected).map(({ id }) => id).sort());
		expect([...(result.summaryLanguageValues as string[])].sort()).toEqual([...(result.languageValues as string[])].sort());
		expect(result.operationChips).toBe(operationOptionRecords(expected).length);
		expect(result.selectedOperation).toBe('render');
		expect(result.noOverlap).toBe(true);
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
		expect(result.renderAllowsRepeatAuthoring).toBe(true);
		expect(result.otherOperationHasNoPresets).toBe(true);
		expect(result.presetRestored).toBe(true);
		expect(result.customRemainsCustom).toBe(true);
		expect(result.copiedJavaExample).toBe(true);
		expect(result.saveUsesSupportedExamples).toBe(true);
		expect(result.copiedArrangementExample).toBe(true);
	}, 180_000);
}
