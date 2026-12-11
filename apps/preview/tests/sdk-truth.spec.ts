import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { compileCapabilityCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import { SDK_SOURCE_REGISTRY, buildMergeBytesExample, buildSdkSourceSet, type NeutralJob } from '../src/client/sdk-source.registry.ts';
import { SDK_LANGUAGES } from '../src/client/sdk-examples.ui.ts';

const JOB: NeutralJob = {
	contractVersion: 0,
	operation: 'renderBatch',
	documents: [
		{
			contractVersion: 0,
			operation: 'render',
			html: '<main>Resolved projection</main>',
			styles: [{ type: 'css', content: 'main{color:#0A1E5E}' }],
			size: ['100mm', '50mm'],
		},
	],
};

function inline(language: typeof SDK_LANGUAGES[number]): string {
	return buildSdkSourceSet(language, 'inline', JOB).files[0]!.content;
}

describe('truthful SDK source registry', () => {
	test('exposes separate TS/JS server and local-HTTP client modes', () => {
		expect(SDK_LANGUAGES).toEqual(['ts', 'js', 'web-ts', 'web-js', 'php', 'python', 'c']);
		expect(SDK_SOURCE_REGISTRY.ts.kind).toBe('server');
		expect(SDK_SOURCE_REGISTRY.js.kind).toBe('server');
		expect(SDK_SOURCE_REGISTRY['web-ts']).toMatchObject({ kind: 'local-http' });
		expect(SDK_SOURCE_REGISTRY['web-js']).toMatchObject({ kind: 'local-http' });
		for (const language of ['web-ts', 'web-js'] as const) {
			const source = inline(language);
			expect(source).toContain("fetch('/api/render'");
			expect(source).not.toContain("from 'yampdf'");
			expect(source).toContain('local preview');
		}
	});

	test('server examples use checked-in public binding names', () => {
		const root = join(import.meta.dir, '../../..');
		const { bindings, core } = productPaths(root);
		const tsBinding = readFileSync(join(bindings.ts, 'src/index.ts'), 'utf8');
		const phpBinding = readFileSync(join(bindings.php, 'src/functions.php'), 'utf8');
		const pythonBinding = readFileSync(join(bindings.python, 'src/yampdf/__init__.py'), 'utf8');
		const cHeader = readFileSync(join(core, 'include/yampdf.h'), 'utf8');
		expect(tsBinding).toContain('export function renderBatch');
		expect(phpBinding).toContain('function renderBatch');
		expect(pythonBinding).toContain('render_batch');
		expect(cHeader).toContain('yampdf_render_json');

		expect(inline('ts')).toContain("import { renderBatch, save } from 'yampdf'");
		expect(inline('js')).toContain("import { renderBatch, save } from 'yampdf'");
		expect(inline('php')).toContain('use function YamPdf\\renderBatch;');
		expect(inline('python')).toContain('from yampdf import render_batch, save');
		expect(inline('c')).toContain('yampdf_render_json');
		expect(inline('c')).toContain('#include "yampdf.h"');
	});

	test('inline and files are two views of the same resolved neutral job', () => {
		for (const language of SDK_LANGUAGES) {
			const inlineSet = buildSdkSourceSet(language, 'inline', JOB);
			const filesSet = buildSdkSourceSet(language, 'files', JOB);
			expect(inlineSet.job).toEqual(JOB);
			expect(filesSet.job).toEqual(JOB);
			const jobFile = filesSet.files.find((file) => file.path === 'job.json');
			expect(jobFile, language).toBeDefined();
			expect(JSON.parse(jobFile!.content)).toEqual(JOB);
			const source = filesSet.files.find((file) => file.path === filesSet.entrypoint)!.content;
			if (language === 'web-ts' || language === 'web-js') {
				expect(source).toContain("fetch(new URL('./job.json', import.meta.url))");
				expect(source).toContain("fetch('/api/render'");
			} else {
				expect(source).toContain('job.json');
			}
		}
	});

	test('generated code never invents a browser-native SDK or transports host callbacks', () => {
		for (const language of SDK_LANGUAGES) {
			for (const mode of ['inline', 'files'] as const) {
				const source = buildSdkSourceSet(language, mode, JOB).files.map((file) => file.content).join('\n');
				expect(source).not.toContain('browser YamPdf SDK');
				expect(source).not.toContain('template: (item');
				expect(source).not.toContain('template: static');
			}
		}
	});

	test('Go and .NET worker examples are descriptor-backed and remain separate from projection runtimes', async () => {
		const catalog = await compileCapabilityCatalog(join(import.meta.dir, '../../..'));
		const goCapability = catalog.languages.find(({ id }) => id === 'go');
		const dotnetCapability = catalog.languages.find(({ id }) => id === 'dotnet');
		expect(goCapability).toMatchObject({ purpose: 'code-example', transport: 'local-worker', operations: { merge: 'MergeBytes' } });
		expect(dotnetCapability).toMatchObject({ purpose: 'code-example', transport: 'local-worker', operations: { merge: 'MergeBytesAsync' } });
		expect(catalog.languages.filter(({ purpose }) => purpose !== 'code-example').map(({ id }) => id)).toEqual(['c', 'js', 'php', 'python', 'ts', 'web-js', 'web-ts']);
		expect(SDK_SOURCE_REGISTRY.go.kind).toBe('local-worker');
		expect(SDK_SOURCE_REGISTRY.dotnet.kind).toBe('local-worker');

		const go = buildMergeBytesExample('go', ['first contract fixture.pdf', 'second-contract.pdf']);
		expect(go).toMatchObject({ language: 'go', entrypoint: 'main.go' });
		expect(go.source).toContain('client.MergeBytes(context.Background(), inputs)');
		expect(go.source).toContain('"first contract fixture.pdf", "second-contract.pdf"');
		expect(go.source).toContain('os.ReadFile(path)');
		expect(go.source).toContain('os.WriteFile("merged.pdf", merged, 0o600)');
		expect(go.source).not.toContain('chrom');

		const dotnet = buildMergeBytesExample('dotnet', ['first contract fixture.pdf', 'second-contract.pdf']);
		expect(dotnet).toMatchObject({ language: 'dotnet', entrypoint: 'Program.cs' });
		expect(dotnet.source).toContain('client.MergeBytesAsync(inputs)');
		expect(dotnet.source).toContain('"first contract fixture.pdf", "second-contract.pdf"');
		expect(dotnet.source).toContain('File.ReadAllBytesAsync(path)');
		expect(dotnet.source).toContain('File.WriteAllBytesAsync("merged.pdf", merged.ToArray())');
		expect(dotnet.source).not.toContain('chrom');
		const unicodePath = 'café\u0085draft\u2028page\u2029appendix\ufeff.pdf';
		const portableLiteral = '"café\\u0085draft\\u2028page\\u2029appendix\\ufeff.pdf"';
		expect(buildMergeBytesExample('go', [unicodePath]).source).toContain(portableLiteral);
		expect(buildMergeBytesExample('dotnet', [unicodePath]).source).toContain(portableLiteral);
		expect(() => buildMergeBytesExample('go', ['broken\ud800.pdf'])).toThrow(/valid Unicode/);
		expect(() => buildMergeBytesExample('go', [])).toThrow(/1 to 64/);
		expect(() => buildMergeBytesExample('dotnet', Array.from({ length: 65 }, (_, index) => `${index}.pdf`))).toThrow(/1 to 64/);
	});
});
