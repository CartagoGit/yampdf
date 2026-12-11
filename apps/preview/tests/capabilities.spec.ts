import { afterEach, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { compileCapabilityCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import { operationJob, operationOptionRecords, parseCapabilityCatalog, projectionLanguageRecords } from '../src/client/capability-catalog.model.ts';
import { createPreviewServer, type PreviewServer } from '../src/server/preview.script.ts';
import { findDevToolsPage } from './devtools-target.helper.ts';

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
	const profile = mkdtempSync(join(ROOT, '.cache/yampdf/capability-browser-'));
	const process = Bun.spawn([
		ENGINE,
		'--headless',
		'--no-sandbox',
		'--disable-dev-shm-usage',
		'--remote-debugging-port=0',
		`--window-size=${width},${width <= 640 ? 844 : 900}`,
		`--user-data-dir=${profile}`,
		url,
	], { stdout: 'ignore', stderr: 'ignore' });
	let socket: WebSocket | null = null;
	try {
		const deadline = Date.now() + 20_000;
		let target: string | null = null;
		while (Date.now() < deadline) {
			if (process.exitCode !== null) throw new Error(`capability browser exited with code ${process.exitCode}`);
			target = await findDevToolsPage(profile, (page) => page.url.startsWith(url)).catch(() => null);
			if (target) break;
			await new Promise((resolve) => setTimeout(resolve, 25));
		}
		if (!target) throw new Error('capability browser did not expose a page');
		socket = new WebSocket(target);
		await new Promise<void>((resolve, reject) => {
			socket!.addEventListener('open', () => resolve(), { once: true });
			socket!.addEventListener('error', () => reject(new Error('capability CDP socket failed')), { once: true });
		});
		const expression = `(async () => {
			const byId = (id) => document.getElementById(id);
			const deadline = Date.now() + 15000;
			while (Date.now() < deadline) {
				const operation = byId('operationType');
				if (operation && !operation.disabled
					&& operation.options.length === ${expected.operations.length}
				&& byId('sdkLang')?.options.length === ${expected.languages.filter((language) => language.purpose !== 'code-example').length}) break;
				await new Promise((resolve) => setTimeout(resolve, 25));
			}
			const operation = byId('operationType');
			if (!operation) {
				return {
					missingOperation: true,
					readyState: document.readyState,
					bodyClass: document.body.className,
					editorHtml: byId('editorPanel')?.innerHTML.slice(0, 1000) ?? null,
					sdkLangExists: Boolean(byId('sdkLang')),
				};
			}
			const template = byId('examples');
			const render = byId('render');
			const groups = byId('templateOperationGroups');
			const controls = [operation, template, render].map((element) => element.getBoundingClientRect());
			const noOverlap = controls.every((rect, index) => controls.slice(index + 1).every((next) => rect.right <= next.left || next.right <= rect.left || rect.bottom <= next.top || next.bottom <= rect.top));
			return {
				operationValues: [...operation.options].map((option) => option.value),
				languageValues: [...byId('sdkLang').options].map((option) => option.value),
				summaryLanguageValues: [...byId('summaryLanguage').options].map((option) => option.value),
				operationChips: groups.querySelectorAll('[data-operation-id]').length,
				selectedOperation: operation.value,
				noOverlap,
			};
		})()`;
		let result: Record<string, unknown> | undefined;
		for (let attempt = 0; attempt < 5; attempt++) {
			const id = attempt + 1;
			const evaluated = await new Promise<{ value?: unknown; error?: string }>((resolve, reject) => {
				const timer = setTimeout(() => reject(new Error('capability UI evaluation timed out')), 30_000);
				const onMessage = (event: MessageEvent) => {
					const message = JSON.parse(String(event.data)) as { id?: number; result?: { result?: { value?: unknown }; exceptionDetails?: { text?: string } }; error?: { message?: string } };
					if (message.id !== id) return;
					clearTimeout(timer);
					socket!.removeEventListener('message', onMessage);
					resolve({ value: message.result?.result?.value, error: message.error?.message ?? message.result?.exceptionDetails?.text });
				};
				socket!.addEventListener('message', onMessage);
				socket!.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { awaitPromise: true, returnByValue: true, expression } }));
			});
			if (evaluated.error?.includes('Execution context was destroyed')) {
				await new Promise((resolve) => setTimeout(resolve, 100));
				continue;
			}
			if (evaluated.error) throw new Error(evaluated.error);
			if (evaluated.value === undefined) throw new Error('Capability UI returned no value');
			result = evaluated.value as Record<string, unknown>;
			break;
		}
		if (!result) throw new Error('Capability UI could not establish an execution context');
		return result;
	} finally {
		socket?.close();
		let exited = false;
		void process.exited.then(() => { exited = true; }).catch(() => { exited = true; });
		process.kill('SIGTERM');
		await Promise.race([process.exited.catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 3_000))]);
		if (!exited) process.kill('SIGKILL');
		await Promise.race([process.exited.catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 3_000))]);
		rmSync(profile, { recursive: true, force: true });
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
	expect(expected.languages.map((language) => language.id)).toEqual(['c', 'dotnet', 'go', 'js', 'php', 'python', 'ts', 'web-js', 'web-ts']);
	expect(expected.languages.find((language) => language.id === 'go')).toMatchObject({ purpose: 'code-example', transport: 'local-worker', operations: { merge: 'MergeBytes' } });
	expect(expected.languages.find((language) => language.id === 'dotnet')).toMatchObject({ purpose: 'code-example', transport: 'local-worker', operations: { merge: 'MergeBytesAsync' } });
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
	expect(projectionLanguageRecords(catalog).some(({ id }) => id === 'go' || id === 'dotnet')).toBe(false);
});

for (const width of [1440, 390] as const) {
	test(`${width}px Preview renders operations and languages from the compiled catalog without overlap`, async () => {
		server = await createPreviewServer({ port: 0 });
		const expected = await compileCapabilityCatalog(ROOT);
		const result = await evaluateCapabilityUi(server.url, width, expected);
		expect([...(result.operationValues as string[])].sort()).toEqual(expected.operations.map(({ id }) => id).sort());
		expect([...(result.languageValues as string[])].sort()).toEqual(expected.languages.filter(({ purpose }) => purpose !== 'code-example').map(({ id }) => id).sort());
		expect([...(result.summaryLanguageValues as string[])].sort()).toEqual([...(result.languageValues as string[])].sort());
		expect(result.operationChips).toBe(expected.operations.length);
		expect(result.selectedOperation).toBe('render');
		expect(result.noOverlap).toBe(true);
	}, 180_000);
}
