import { describe, expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { compileCapabilityCatalog } from './capability-compiler.service.ts';
import { buildSdkOperationExample, sdkRenderExampleJob } from './sdk-operation-examples.service.ts';
import { selectSdkExecution } from './sdk-execution.model.ts';
import { sdkExampleSetup, sdkSetupRows } from './sdk-source.registry.ts';
import type { PackageInstallation } from '../package-downloads/downloads.model.ts';

const catalog = await compileCapabilityCatalog(resolve(import.meta.dir, '../..'));

describe('shared SDK operation examples', () => {
	test('generates only descriptor-backed non-render examples with operation-specific results', () => {
		for (const language of ['ts', 'js', 'python', 'php']) {
			for (const operationId of ['merge', 'mergeFiles', 'split', 'arrangePages', 'inspect', 'compose', 'save']) {
				const example = buildSdkOperationExample(catalog, language, operationId);
				expect(example).not.toBeNull();
				expect(example?.language).toBe(language);
				expect(example?.operationId).toBe(operationId);
				expect(example?.source.length).toBeGreaterThan(0);
			}
		}
		expect(buildSdkOperationExample(catalog, 'go', 'merge')?.source).toContain('.MergeBytes(');
		expect(buildSdkOperationExample(catalog, 'dotnet', 'merge')?.source).toContain('.MergeBytesAsync(');
		expect(buildSdkOperationExample(catalog, 'java', 'merge')?.source).toContain('.mergeBytes(');
	});

	test('exposes actual compiled SDK methods separately from installed execution', () => {
		const methods = {
			go: { render: 'Render', mergeFiles: 'MergeFiles', inspect: 'Inspect', save: 'Save' },
			dotnet: { render: 'RenderAsync', mergeFiles: 'MergeFilesAsync', inspect: 'InspectAsync', save: 'SaveAsync' },
			java: { render: 'render', renderBatch: 'renderBatch', repeat: 'repeat', mergeFiles: 'mergeFiles', inspect: 'inspect' },
		};
		for (const [language, operations] of Object.entries(methods)) {
			for (const [operation, method] of Object.entries(operations)) {
				const example = buildSdkOperationExample(catalog, language, operation);
				expect(example?.source).toContain(`.${method}(`);
				expect(example?.setup.needsWorker).toBe(true);
				expect(example?.setup.needsBrowser).toEqual(['render', 'renderBatch', 'repeat'].includes(operation));
				expect(example?.resultKind).toEqual(['render', 'renderBatch', 'repeat'].includes(operation) ? 'pdf' : 'json');
			}
		}
		expect(selectSdkExecution(catalog, 'go', 'render').ok).toBe(false);
		expect(selectSdkExecution(catalog, 'java', 'render').ok).toBe(false);
		expect(selectSdkExecution(catalog, 'dotnet', 'render').ok).toBe(true);
		expect(buildSdkOperationExample(catalog, 'go', 'repeat')).toBeNull();
		expect(buildSdkOperationExample(catalog, 'dotnet', 'renderBatch')).toBeNull();
		expect(buildSdkOperationExample(catalog, 'java', 'save')).toBeNull();
		const unavailable = structuredClone(catalog);
		unavailable.operations.find(({ id }) => id === 'render')!.available = false;
		expect(buildSdkOperationExample(unavailable, 'go', 'render')).toBeNull();
		const mismatched = structuredClone(catalog);
		mismatched.languages.find(({ id }) => id === 'java')!.operations.mergeFiles = 'mergeBytes';
		expect(buildSdkOperationExample(mismatched, 'java', 'mergeFiles')).toBeNull();
	});

	test('uses exact descriptor exports and idiomatic binding signatures', () => {
		expect(buildSdkOperationExample(catalog, 'php', 'split')?.source).toContain("use function YamPdf\\split;");
		expect(buildSdkOperationExample(catalog, 'php', 'split')?.source).toContain("split(__DIR__ . '/source.pdf', ['1-2', '3'])");
		expect(buildSdkOperationExample(catalog, 'python', 'compose')?.source).toContain("compose([str(base / 'source.pdf')], 'A4')");
		expect(buildSdkOperationExample(catalog, 'ts', 'save')?.source).toContain("save(pdf, 'saved.pdf')");
		expect(buildSdkOperationExample(catalog, 'php', 'save')?.source).toContain("save($pdf, __DIR__ . '/saved.pdf')");
		expect(buildSdkOperationExample(catalog, 'ts', 'inspect')?.resultKind).toBe('json');
		expect(buildSdkOperationExample(catalog, 'python', 'split')?.resultKind).toBe('pdf-list');
	});

	test('reuses the shipping label for copies and pairs it with an itemized slip for the same order', () => {
		const label = sdkRenderExampleJob('render')!;
		expect(label.size).toEqual(['105mm', '148mm']);
		expect(label.html).toContain('Tracking code NP-2048-01');
		expect(sdkRenderExampleJob('repeat')).toEqual({ ...label, operation: 'repeat', repeat: { count: 3 } });
		expect(sdkRenderExampleJob('renderBatch')?.documents).toEqual([
			label,
			{ ...label, html: expect.stringMatching(/Order NP-2048[\s\S]*Packing slip[\s\S]*Field notebook/) },
		]);
	});

	test('builds standalone examples for the same SDK render operations that Preview can execute', () => {
		for (const language of ['ts', 'js', 'python', 'php']) {
			for (const operationId of ['render', 'repeat', 'renderBatch']) {
				const example = buildSdkOperationExample(catalog, language, operationId);
				expect(example).toMatchObject({ language, operationId, resultKind: 'pdf' });
				expect(example?.source).toContain('Shipping label');
			}
		}
	});

	test('projects the same verified installation into render and merge guidance without changing source', async () => {
		const sha256 = 'a'.repeat(64);
		const installations = {
			ts: { kind: 'published', version: '0.14.0', url: 'https://www.npmjs.com/package/yampdf/v/0.14.0', command: 'npm install yampdf@0.14.0' },
			python: { kind: 'source', version: '0.12.2', url: 'https://github.com/CartagoGit/yampdf/releases/tag/python-v0.12.2' },
			php: { kind: 'local', version: '0.11.1' },
			java: { kind: 'archive', version: '0.2.2', url: 'https://github.com/CartagoGit/yampdf/releases/download/java-v0.2.2/yampdf.jar', sha256 },
		} as const satisfies Record<string, PackageInstallation>;
		const labels = { published: 'Published package', source: 'Released source', archive: 'Verified archive', local: 'Local build', worker: 'Worker', browser: 'Chromium' };
		const configured = await compileCapabilityCatalog(resolve(import.meta.dir, '../..'), { installations });
		for (const [language, install] of Object.entries({ ...installations, js: installations.ts })) {
			for (const operation of ['render', 'repeat', 'renderBatch', 'merge']) {
				const setup = sdkExampleSetup(configured, language, operation);
				const example = buildSdkOperationExample(configured, language, operation);
				const original = buildSdkOperationExample(catalog, language, operation);
				expect(setup.installation).toEqual(install);
				expect(setup.needsBrowser).toBe(operation !== 'merge');
				expect(setup.needsWorker).toBe(language === 'java');
				expect(example?.source).toEqual(original?.source);
				if (example) {
					expect(example.setup).toEqual(setup);
				}
			}
		}
		const rowsFor = (language: string) => sdkSetupRows(sdkExampleSetup(configured, language, 'merge'), labels);
		expect(rowsFor('ts')[0]).toEqual({ kind: 'published', label: 'Published package 0.14.0', url: installations.ts.url, code: installations.ts.command });
		expect(rowsFor('python')[0]).toEqual({ kind: 'source', label: 'Released source 0.12.2', url: installations.python.url });
		expect(rowsFor('php')[0]).toEqual({ kind: 'local', label: 'Local build 0.11.1' });
		expect(rowsFor('java')[0]).toEqual({ kind: 'archive', label: 'Verified archive 0.2.2', url: installations.java.url, code: `SHA-256 ${sha256}` });
		expect(sdkExampleSetup(configured, 'web-js', 'render')).toMatchObject({
			installation: null, prerequisites: ['bun run preview (local HTTP host)'], needsWorker: false, needsBrowser: true,
		});
		expect(sdkExampleSetup(configured, 'c', 'inspect').installation).toBeNull();
	});

	test('collates the same front and back scans from each server SDK', () => {
		for (const language of ['ts', 'js', 'python', 'php']) {
			const example = buildSdkOperationExample(catalog, language, 'arrangePages');
			expect(example?.resultKind).toBe('pdf');
			expect(example?.source).toContain(language === 'python' ? 'arrange_pages(' : 'arrangePages(');
			expect(example?.source).toContain('arranged.pdf');
			const source = example!.source;
			const secondInput = language === 'php' ? "'sourceIndex' => 1" :
				language === 'python' ? '"sourceIndex": 1' : '"sourceIndex":1';
			const firstInput = language === 'php' ? "'sourceIndex' => 0" :
				language === 'python' ? '"sourceIndex": 0' : '"sourceIndex":0';
			expect(source.indexOf(firstInput)).toBeGreaterThan(-1);
			expect(source.indexOf(secondInput)).toBeGreaterThan(source.indexOf(firstInput));
			expect(source).toContain("'interleaved'");
			expect(source).toContain(language === 'python' ? '"reverse": True' :
				language === 'php' ? "'reverse' => true" : '"reverse":true');
			expect(source).toContain(language === 'php' ? "'rotation' => 90" : language === 'python' ? '"rotation": 90' : '"rotation":90');
		}
		for (const language of ['web-ts', 'web-js', 'go', 'dotnet', 'java']) {
			expect(buildSdkOperationExample(catalog, language, 'arrangePages')).toBeNull();
		}
	});

	test('fails closed for unavailable, unsupported, or signing operations', () => {
		const unavailable = structuredClone(catalog);
		unavailable.operations.find((operation) => operation.id === 'compose')!.available = false;
		expect(buildSdkOperationExample(unavailable, 'ts', 'compose')).toBeNull();
		expect(buildSdkOperationExample(catalog, 'web-ts', 'merge')).toBeNull();
		expect(buildSdkOperationExample(catalog, 'c', 'inspect')).toBeNull();
		expect(buildSdkOperationExample(catalog, 'ts', 'signPdf')).toBeNull();
		expect(buildSdkOperationExample(catalog, 'python', 'verifySignatures')).toBeNull();
		expect(buildSdkOperationExample(catalog, 'go', 'split')).toBeNull();
	});
});
