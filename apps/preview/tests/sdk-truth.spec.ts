import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { compileCapabilityCatalog } from '../../../libs/capabilities/capability-compiler.service.ts';
import { SDK_SOURCE_REGISTRY, associateAuthorStyleSource, buildMergeBytesExample, buildSdkSourceSet, type NeutralJob } from '../src/client/sdk-source.registry.ts';
import { sdkSourceSet } from '../src/client/sdk-files.ui.ts';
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

		expect(inline('ts')).toContain("import { renderJob, save, type NeutralRenderJob } from 'yampdf'");
		expect(inline('js')).toContain("import { renderJob, save } from 'yampdf'");
		expect(inline('php')).toContain('\\YamPdf\\renderJob($job)');
		expect(inline('python')).toContain('from yampdf import render_job, save');
		expect(inline('c')).toContain('yampdf_render_json');
		expect(inline('c')).toContain('#include "yampdf.h"');
	});

	test('inline and files preserve the exact job without a serialized job sidecar', () => {
		for (const language of SDK_LANGUAGES) {
			const inlineSet = buildSdkSourceSet(language, 'inline', JOB);
			const filesSet = buildSdkSourceSet(language, 'files', JOB);
			expect(inlineSet.job).toEqual(JOB);
			expect(filesSet.job).toEqual(JOB);
			expect(filesSet.files.some((file) => file.path === 'job.json')).toBe(false);
			const source = filesSet.files.find((file) => file.path === filesSet.entrypoint)!.content;
			if (language === 'web-ts' || language === 'web-js') {
				expect(source).toContain('fetch(new URL("./document.html", import.meta.url))');
				expect(source).toContain("fetch('/api/render'");
			} else if (language === 'ts' || language === 'js') {
				expect(source).toContain('readFile(new URL("./document.html"');
				expect(source).toContain('renderJob(job)');
			} else if (language === 'php' || language === 'python') {
				expect(source).toContain(language === 'php' ? 'file_get_contents' : "read_bytes().decode('utf-8')");
				expect(source).toContain(language === 'php' ? '\\YamPdf\\renderJob($job)' : 'render_job(job)');
			} else {
				expect(source).toContain(language === 'c' ? 'yampdf_render_json' : 'renderJob(job)');
			}
		}
	});

	test('files reconstruction keeps batch order and every heterogeneous source slot in the Preview consumer', async () => {
		const job: NeutralJob = {
			contractVersion: 0,
			operation: 'renderBatch',
			repeatOrder: 'interleaved',
			documents: [
				{ contractVersion: 0, operation: 'render', html: '\uFEFF<main>A</main>\r\n', styles: [{ type: 'css', content: '.a{color:red}\r\n' }, { type: 'css', content: '.a{margin:0}' }], size: 'A4' },
				{ contractVersion: 0, operation: 'render', html: '<main>B</main>', styles: [{ type: 'css', content: '.b{color:blue}' }], size: 'Letter' },
			],
		};
		const set = sdkSourceSet('web-ts', 'files', job);
		const byPath = new Map(set.files.map((file) => [file.path, file.content]));
		expect([...byPath.keys()]).toContain('documents/0000/styles-00.css');
		expect([...byPath.keys()]).toContain('documents/0000/styles-01.css');
		expect([...byPath.keys()]).toContain('documents/0001/styles-00.css');
		expect([...byPath.keys()]).not.toContain('data.json');
		const source = byPath.get(set.entrypoint)!.replaceAll('import.meta.url', "'http://localhost/bundle/main.ts'");
		const requests: RequestInit[] = [];
		const fakeFetch = async (input: string | URL, init?: RequestInit): Promise<Response> => {
			if (init?.method === 'POST') { requests.push(init); return new Response(new Blob(['%PDF']), { status: 200 }); }
			const url = new URL(input);
			const path = url.pathname.split('/bundle/')[1];
			const content = path ? byPath.get(path) : undefined;
			return new Response(content ?? '', { status: content === undefined ? 404 : 200 });
		};
		const run = new Function('fetch', 'URL', 'window', `return (async () => { ${source} })()`);
		await run(fakeFetch, URL, { open: () => undefined });
		expect(requests).toHaveLength(1);
		expect(JSON.parse(String(requests[0]!.body))).toEqual(job);
	});

	test('authored Less is paired with the committed compiled CSS, and data.json only represents repeat data', () => {
		const lessJob: NeutralJob = { contractVersion: 0, operation: 'render', html: '<p>Less</p>', styles: [{ type: 'css', content: 'p { color: #0A1E5E; }' }] };
		const lessSet = sdkSourceSet('ts', 'files', {
			job: lessJob,
			authorStyles: [{ documentIndex: 0, styleIndex: 0, type: 'less', content: '@ink: #0A1E5E; p { color: @ink; }' }],
		});
		expect(lessSet.files.find((file) => file.path === 'author-style-00.less')?.content).toContain('@ink');
		expect(lessSet.files.find((file) => file.path === 'styles-00.css')?.content).toBe('p { color: #0A1E5E; }');
		expect(lessSet.files.some((file) => file.path === 'data.json')).toBe(false);
		const repeatSet = sdkSourceSet('ts', 'files', { contractVersion: 0, operation: 'repeat', repeat: { data: [{ id: 1 }] }, html: '<p>Item</p>' });
		expect(JSON.parse(repeatSet.files.find((file) => file.path === 'data.json')!.content)).toEqual([{ id: 1 }]);
	});

	test('the static committed label contract input survives files reconstruction byte-for-byte', () => {
		const root = join(import.meta.dir, '../../..');
		const fixtures = JSON.parse(readFileSync(join(root, 'fixtures/contract/cases.json'), 'utf8')) as {
			cases: Array<{ id: string; html: string; styles?: Array<{ type: string; content?: string; file?: string }>; size: string | [string, string] }>;
		};
		const source = fixtures.cases.find(({ id }) => id === 'label-100x50')!;
		const job: NeutralJob = { contractVersion: 0, operation: 'render', html: source.html, styles: source.styles, size: source.size };
		const set = sdkSourceSet('ts', 'files', job);
		expect(set.job).toEqual(job);
		expect(set.files.find((file) => file.path === 'document.html')?.content).toBe(source.html);
		expect(set.files.find((file) => file.path === 'styles-00.css')?.content).toBe(source.styles?.[0]?.content);
		expect(set.files.find((file) => file.path === set.entrypoint)?.content).toContain('renderJob(job)');
	});

	test('PHP and Python files entrypoints rebuild slots and dispatch exact neutral jobs', () => {
		const job: NeutralJob = {
			contractVersion: 0,
			operation: 'renderBatch',
			repeatOrder: 'interleaved',
			documents: [{ contractVersion: 0, operation: 'render', html: '<p>PHP and Python</p>', styles: [{ type: 'css', content: 'p{color:navy}' }] }],
		};
		for (const language of ['php', 'python'] as const) {
			const set = sdkSourceSet(language, 'files', job);
			const entry = set.files.find((file) => file.path === set.entrypoint)!.content;
			expect(set.files.some((file) => file.path === 'job.json')).toBe(false);
			expect(entry).toContain(language === 'php' ? 'YamPdf\\renderJob($job)' : 'render_job(job)');
			expect(entry).toContain(language === 'php' ? "'html' => read_project_file('document.html')" : '"html": (Path(__file__).resolve().parent / "document.html")');
			expect(entry).toContain('interleaved');
		}
	});

	test('different authored source provenance keeps indexed batch paths when compiled CSS is equal', () => {
		const job: NeutralJob = {
			contractVersion: 0,
			operation: 'renderBatch',
			documents: [
				{ contractVersion: 0, operation: 'render', html: '<p>Same</p>', styles: [{ type: 'css', content: 'p{color:red}' }] },
				{ contractVersion: 0, operation: 'render', html: '<p>Same</p>', styles: [{ type: 'css', content: 'p{color:red}' }] },
			],
		};
		const set = sdkSourceSet('ts', 'files', {
			job,
			authorStyles: [
				{ documentIndex: 0, styleIndex: 0, type: 'less', content: '@tone: red; p { color: @tone; }' },
				{ documentIndex: 1, styleIndex: 0, type: 'less', content: '$tone: red; p { color: $tone; }' },
			],
		});
		expect(set.files.find((file) => file.path === 'documents/0000/author-style-00.less')?.content).toContain('@tone');
		expect(set.files.find((file) => file.path === 'documents/0001/author-style-00.less')?.content).toContain('$tone');
		expect(set.files.filter((file) => file.path.endsWith('styles-00.css'))).toHaveLength(2);
	});

	test('files mode leaves empty slots inline and data values only in data.json', () => {
		const emptyJob: NeutralJob = { contractVersion: 0, operation: 'render', html: '', styles: [{ type: 'css', content: '' }] };
		const emptySet = sdkSourceSet('ts', 'files', emptyJob);
		expect(emptySet.files.map((file) => file.path)).toEqual(['index.ts']);
		const repeatSet = sdkSourceSet('ts', 'files', {
			contractVersion: 0,
			operation: 'repeat',
			repeat: { data: [{ id: 'outside-template' }] },
			html: '<p>Repeat</p>',
		});
		const entry = repeatSet.files.find((file) => file.path === repeatSet.entrypoint)!.content;
		expect(entry).not.toContain('outside-template');
		expect(entry).toContain('"data": JSON.parse(await readFile(new URL("./data.json"');
		expect(JSON.parse(repeatSet.files.find((file) => file.path === 'data.json')!.content)).toEqual([{ id: 'outside-template' }]);
	});

	test('file reads initialize only assigned values and preserve unrelated strings and empty fields', async () => {
		const job: NeutralJob = {
			contractVersion: 0, operation: 'render', html: '<p>Hello</p>',
			styles: [{ type: 'css', content: 'p{color:red}' }, { type: 'css', content: '' }],
			baseDir: '"html": ""',
		};
		for (const language of ['ts', 'js'] as const) {
			const set = sdkSourceSet(language, 'files', job);
			const code = set.files[0]!.content;
			expect(code).toContain('"html": await readFile(new URL("./document.html"');
			expect(code).toContain('"content": await readFile(new URL("./styles-00.css"');
			expect(code).not.toContain('job.html =');
			const start = code.indexOf('const job = ');
			const body = code.slice(start, code.indexOf('const pdf =')).replace(' satisfies NeutralRenderJob', '').replaceAll('import.meta.url', '"file:///project/main.js"');
			const run = new Function('readFile', 'return (async () => { ' + body + ' return job; })()');
			const read = async (url: URL) => set.files.find(file => '/project/' + file.path === url.pathname)!.content;
			expect(await run(read)).toEqual(job);
		}
	});

	test('selected style provenance attaches only to one exact native source slot', () => {
		const job: NeutralJob = {
			contractVersion: 0,
			operation: 'renderBatch',
			documents: [
				{ contractVersion: 0, operation: 'render', html: '<p>A</p>', styles: [{ type: 'scss', content: '.a { color: red; }' }] },
				{ contractVersion: 0, operation: 'render', html: '<p>B</p>', styles: [{ type: 'css', content: 'p { color: #0A1E5E; }' }] },
			],
		};
		expect(associateAuthorStyleSource(job, { type: 'less', content: '@ink: #0A1E5E; p { color: @ink; }' })).toEqual({ type: 'less', content: '@ink: #0A1E5E; p { color: @ink; }' });
		expect(associateAuthorStyleSource(job, { type: 'css', content: 'p { color: #0A1E5E; }' })).toEqual({ documentIndex: 1, styleIndex: 0, type: 'css', content: 'p { color: #0A1E5E; }' });
		const ambiguous = { ...job, documents: [...job.documents!, job.documents![1]] };
		expect(associateAuthorStyleSource(ambiguous, { type: 'css', content: 'p { color: #0A1E5E; }' })).toEqual({ type: 'css', content: 'p { color: #0A1E5E; }' });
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
