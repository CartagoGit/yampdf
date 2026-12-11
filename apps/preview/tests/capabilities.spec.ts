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
			return {
				operationValues: [...operation.options].map((option) => option.value),
				languageValues: [...byId('sdkLang').options].map((option) => option.value),
				summaryLanguageValues: [...byId('summaryLanguage').options].map((option) => option.value),
				operationChips: groups.querySelectorAll('[data-operation-id]').length,
				selectedOperation: operation.value,
				noOverlap,
				referenceVisible,
				suggestionVisible,
				completedSource,
				restoredFocus,
				cSuppressesCallbacks,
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
	}, 180_000);
}
