import { describe, expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { compileCapabilityCatalog } from './capability-compiler.service.ts';
import { buildSdkOperationExample } from './sdk-operation-examples.service.ts';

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

	test('uses exact descriptor exports and idiomatic binding signatures', () => {
		expect(buildSdkOperationExample(catalog, 'php', 'split')?.source).toContain("use function YamPdf\\split;");
		expect(buildSdkOperationExample(catalog, 'php', 'split')?.source).toContain("split(__DIR__ . '/source.pdf', ['1-2', '3'])");
		expect(buildSdkOperationExample(catalog, 'python', 'compose')?.source).toContain("compose([str(base / 'source.pdf')], 'A4')");
		expect(buildSdkOperationExample(catalog, 'ts', 'save')?.source).toContain("save(pdf, 'saved.pdf')");
		expect(buildSdkOperationExample(catalog, 'php', 'save')?.source).toContain("save($pdf, __DIR__ . '/saved.pdf')");
		expect(buildSdkOperationExample(catalog, 'ts', 'inspect')?.resultKind).toBe('json');
		expect(buildSdkOperationExample(catalog, 'python', 'split')?.resultKind).toBe('pdf-list');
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
