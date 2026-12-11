import cDescriptor from '../../product/yampdf/bindings/c/capability.json';
import dotnetDescriptor from '../../product/yampdf/bindings/dotnet/capability.json';
import javaDescriptor from '../../product/yampdf/bindings/java/capability.json';
import goDescriptor from '../../product/yampdf/bindings/go/capability.json';
import phpDescriptor from '../../product/yampdf/bindings/php/capability.json';
import pythonDescriptor from '../../product/yampdf/bindings/python/capability.json';
import tsDescriptor from '../../product/yampdf/bindings/ts/capability.json';
import jobSchema from '../../product/yampdf/core/contract/job.schema.json';
import type { ImageOptimization } from '../../product/yampdf/bindings/ts/src/index.ts';
import type { BindingLanguageCapability } from './capability.model.ts';

export const SDK_LANGUAGES = ['ts', 'js', 'web-ts', 'web-js', 'php', 'python', 'c'] as const;
export type SdkLanguage = typeof SDK_LANGUAGES[number];
export const SDK_EXAMPLE_ONLY_LANGUAGES = ['go', 'dotnet', 'java'] as const;
export type SdkMergeBytesLanguage = typeof SDK_EXAMPLE_ONLY_LANGUAGES[number];
export type SdkSourceMode = 'inline' | 'files';
export type SdkFileLanguage = SdkLanguage | 'json' | 'html' | 'css';

export interface NeutralJob {
	contractVersion: 0;
	operation: 'render' | 'renderBatch' | 'repeat';
	html?: string;
	htmlFile?: string;
	baseDir?: string;
	styles?: readonly unknown[];
	size?: string | [string, string];
	network?: boolean;
	imageOptimization?: ImageOptimization;
	documents?: readonly unknown[];
	repeat?: Record<string, unknown>;
	repeatOrder?: 'sequential' | 'interleaved';
}

export interface SdkSourceFile {
	path: string;
	language: SdkFileLanguage;
	content: string;
}

export interface SdkSourceSet {
	language: SdkLanguage;
	mode: SdkSourceMode;
	entrypoint: string;
	setup: string[];
	files: SdkSourceFile[];
	job: NeutralJob;
}

export interface SdkMergeBytesExample {
	language: SdkMergeBytesLanguage;
	entrypoint: string;
	setup: string[];
	source: string;
}

interface SdkRegistryEntry {
	title: string;
	kind: BindingLanguageCapability['transport'];
	entrypoint: string;
	setup: readonly string[];
	packageRef?: string;
	operations: Readonly<Record<string, string>>;
}

const descriptors = [cDescriptor, dotnetDescriptor, goDescriptor, javaDescriptor, phpDescriptor, pythonDescriptor, tsDescriptor];
const supportedTransport = (id: string, value: string): BindingLanguageCapability['transport'] => {
	if (value !== 'server' && value !== 'local-http' && value !== 'c-abi' && value !== 'local-worker') {
		throw new Error(`Unknown SDK transport for ${id}: ${value}`);
	}
	return value;
};
const registryByLanguage = new Map<string, SdkRegistryEntry>();
for (const descriptor of descriptors) {
	for (const language of descriptor.languages) {
		registryByLanguage.set(language.id, {
			title: language.title,
			kind: supportedTransport(language.id, language.transport),
			entrypoint: language.entrypoint,
			setup: language.setup,
			...('packageRef' in language ? { packageRef: language.packageRef } : {}),
			operations: descriptor.operations,
		});
	}
}

const sdkSourceRegistry = {} as Record<SdkLanguage | SdkMergeBytesLanguage, SdkRegistryEntry>;
for (const id of [...SDK_LANGUAGES, ...SDK_EXAMPLE_ONLY_LANGUAGES]) {
	const metadata = registryByLanguage.get(id);
	if (!metadata) throw new Error(`Missing SDK source descriptor for ${id}`);
	sdkSourceRegistry[id] = metadata;
}
export const SDK_SOURCE_REGISTRY = sdkSourceRegistry;

const MAX_MERGE_INPUTS = jobSchema.properties.inputsBase64.maxItems;

function quotedPaths(paths: readonly string[]): string {
	if (paths.length === 0 || paths.length > MAX_MERGE_INPUTS
		|| paths.some((path) => typeof path !== 'string' || path.length === 0 || /[\0\uD800-\uDFFF]/u.test(path))) {
		throw new Error(`MergeBytes examples need 1 to ${MAX_MERGE_INPUTS} valid Unicode PDF paths`);
	}
	// Regular C# literals forbid Unicode line separators, and Go source may reject a bare BOM.
	return paths.map((path) => JSON.stringify(path).replace(/[\u0085\u2028\u2029\uFEFF]/gu, (character) =>
		`\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`)).join(', ');
}

/** Generate worker-backed MergeBytes samples for SDKs that are not Preview projection runtimes. */
export function buildMergeBytesExample(language: SdkMergeBytesLanguage, inputPaths: readonly string[] = ['first.pdf', 'second.pdf']): SdkMergeBytesExample {
	const metadata = SDK_SOURCE_REGISTRY[language];
	const method = metadata.operations.merge;
	if (!method || !metadata.packageRef) throw new Error(`The ${language} descriptor has no MergeBytes package export`);
	const paths = quotedPaths(inputPaths);
	const source = language === 'go'
		? `package main\n\nimport (\n\t"context"\n\t"fmt"\n\t"os"\n\tyampdf ${JSON.stringify(metadata.packageRef)}\n)\n\nfunc main() {\n\tclient, err := yampdf.New(yampdf.Config{})\n\tif err != nil { panic(err) }\n\tpaths := []string{${paths}}\n\tinputs := make([][]byte, 0, len(paths))\n\tfor _, path := range paths {\n\t\tpdf, readErr := os.ReadFile(path)\n\t\tif readErr != nil { panic(readErr) }\n\t\tinputs = append(inputs, pdf)\n\t}\n\tmerged, err := client.${method}(context.Background(), inputs)\n\tif err != nil { panic(err) }\n\tif err := os.WriteFile("merged.pdf", merged, 0o600); err != nil { panic(fmt.Errorf("write merged.pdf: %w", err)) }\n}\n`
		: language === 'dotnet'
			? `using System;\nusing System.Collections.Generic;\nusing System.IO;\nusing System.Threading.Tasks;\nusing ${metadata.packageRef};\n\nvar client = new YamPdfClient();\nvar paths = new[] { ${paths} };\nvar inputs = new List<ReadOnlyMemory<byte>>();\nforeach (var path in paths)\n{\n    inputs.Add(new ReadOnlyMemory<byte>(await File.ReadAllBytesAsync(path)));\n}\nvar merged = await client.${method}(inputs);\nawait File.WriteAllBytesAsync("merged.pdf", merged.ToArray());\n`
			: `import io.yampdf.YamPdfClient;\nimport java.nio.file.Files;\nimport java.nio.file.Path;\nimport java.util.ArrayList;\nimport java.util.List;\n\npublic final class Example {\n    public static void main(String[] args) throws Exception {\n        String configuredWorker = System.getenv("YAMPDF_WORKER");\n        YamPdfClient client = configuredWorker == null || configuredWorker.isBlank()\n            ? new YamPdfClient() : new YamPdfClient(Path.of(configuredWorker));\n        String[] paths = new String[] { ${paths} };\n        List<byte[]> inputs = new ArrayList<>(paths.length);\n        for (String path : paths) inputs.add(Files.readAllBytes(Path.of(path)));\n        byte[] merged = client.${method}(inputs);\n        Files.write(Path.of("merged.pdf"), merged);\n    }\n}\n`;
	return { language, entrypoint: metadata.entrypoint, setup: [...metadata.setup], source };
}

function cloneJob(job: NeutralJob): NeutralJob {
	return JSON.parse(JSON.stringify(job)) as NeutralJob;
}

function jobSource(job: NeutralJob): string {
	return `${JSON.stringify(job, null, 2)}\n`;
}

function phpValue(value: unknown, depth = 0): string {
	const indent = '  '.repeat(depth);
	const child = '  '.repeat(depth + 1);
	if (Array.isArray(value)) return `[\n${value.map((item) => `${child}${phpValue(item, depth + 1)}`).join(',\n')}\n${indent}]`;
	if (value && typeof value === 'object') return `[\n${Object.entries(value).map(([key, item]) => `${child}${JSON.stringify(key)} => ${phpValue(item, depth + 1)}`).join(',\n')}\n${indent}]`;
	return JSON.stringify(value);
}

function pythonValue(value: unknown, depth = 0): string {
	const indent = '    '.repeat(depth);
	const child = '    '.repeat(depth + 1);
	if (Array.isArray(value)) return `[\n${value.map((item) => `${child}${pythonValue(item, depth + 1)}`).join(',\n')}\n${indent}]`;
	if (value && typeof value === 'object') return `{\n${Object.entries(value).map(([key, item]) => `${child}${JSON.stringify(key)}: ${pythonValue(item, depth + 1)}`).join(',\n')}\n${indent}}`;
	if (value === true) return 'True';
	if (value === false) return 'False';
	if (value === null) return 'None';
	return JSON.stringify(value);
}

function tsCall(operation: NeutralJob['operation']): { imports: string; call: string } {
	if (operation === 'renderBatch') return { imports: 'renderBatch, save', call: 'const pdf = renderBatch(job.documents);' };
	if (operation === 'repeat') return { imports: 'repeat, save', call: 'const { contractVersion, operation, repeat, ...source } = job;\nconst pdf = repeat({ repeat: { ...repeat, ...source } });' };
	return { imports: 'render, save', call: 'const pdf = render(job);' };
}

function tsSource(language: 'ts' | 'js', job: NeutralJob, files: boolean): string {
	const { imports, call } = tsCall(job.operation);
	if (!files) return `import { ${imports} } from 'yampdf';\n\nconst job = ${JSON.stringify(job, null, 2)};\n${call}\nsave(pdf, './output.pdf');`;
	const reader = language === 'ts' ? "import { readFile } from 'node:fs/promises';" : "import { readFile } from 'node:fs/promises';";
	return `${reader}\nimport { ${imports} } from 'yampdf';\n\nconst job = JSON.parse(await readFile(new URL('./job.json', import.meta.url), 'utf8'));\n${call}\nsave(pdf, './output.pdf');`;
}

function webSource(job: NeutralJob, files: boolean): string {
	const load = files
		? "const job = await fetch(new URL('./job.json', import.meta.url)).then((response) => response.json());"
		: `const job = ${JSON.stringify(job, null, 2)};`;
	return `// local preview HTTP client; this is not a browser-native YamPdf SDK\n${load}\nconst response = await fetch('/api/render', {\n  method: 'POST',\n  headers: { 'content-type': 'application/json' },\n  body: JSON.stringify(job),\n});\nif (!response.ok) throw new Error(await response.text());\nconst pdfUrl = URL.createObjectURL(await response.blob());\nwindow.open(pdfUrl, '_blank', 'noopener');`;
}

function phpSource(job: NeutralJob, files: boolean): string {
	const bootstrap = `<?php\nrequire (getenv('YAMPDF_PHP_AUTOLOAD') ?: __DIR__ . '/vendor/autoload.php');\n\n`;
	const load = files
		? "$job = json_decode(file_get_contents(__DIR__ . '/job.json'), true, 512, JSON_THROW_ON_ERROR);"
		: `$job = ${phpValue(job)};`;
	if (job.operation === 'renderBatch') return `${bootstrap}use function YamPdf\\renderBatch;\nuse function YamPdf\\save;\n\n${load}\n$pdf = renderBatch($job['documents']);\nsave($pdf, __DIR__ . '/output.pdf');`;
	if (job.operation === 'repeat') return `${bootstrap}use function YamPdf\\repeat;\nuse function YamPdf\\save;\n\n${load}\n$repeat = $job['repeat'];\nunset($job['contractVersion'], $job['operation'], $job['repeat']);\n$pdf = repeat(['count' => $repeat['count'], 'source' => $job]);\nsave($pdf, __DIR__ . '/output.pdf');`;
	return `${bootstrap}use function YamPdf\\render;\nuse function YamPdf\\save;\n\n${load}\n$pdf = render($job);\nsave($pdf, __DIR__ . '/output.pdf');`;
}

function pythonSource(job: NeutralJob, files: boolean): string {
	const load = files
		? "job = json.loads((Path(__file__).resolve().parent / 'job.json').read_text())"
		: `job = ${pythonValue(job)}`;
	const imports = files ? 'import json\nfrom pathlib import Path\n' : '';
	if (job.operation === 'renderBatch') return `${imports}from yampdf import render_batch, save\n\n${load}\npdf = render_batch(job['documents'])\nsave(pdf, 'output.pdf')`;
	if (job.operation === 'repeat') return `${imports}from yampdf import repeat, save\n\n${load}\nrepeat_spec = job['repeat']\nsource = {key: value for key, value in job.items() if key not in ('contractVersion', 'operation', 'repeat')}\npdf = repeat(count=repeat_spec['count'], source=source)\nsave(pdf, 'output.pdf')`;
	return `${imports}from yampdf import render, save\n\n${load}\npdf = render(job)\nsave(pdf, 'output.pdf')`;
}

function cRuntimeSource(jobLiteral: string): string {
	return `#include <stdio.h>\n#include <stdlib.h>\n#include "yampdf.h"\n\nint main(void) {\n  ${jobLiteral}\n  uint8_t *pdf = NULL;\n  size_t pdf_len = 0;\n  char *diagnostic = NULL;\n  int32_t result = yampdf_render_json(job, NULL, &pdf, &pdf_len, &diagnostic);\n  if (result != YAMPDF_OK) {\n    fprintf(stderr, "%s\\n", diagnostic);\n    yampdf_free((uint8_t *)diagnostic, 0);\n    return 1;\n  }\n  FILE *out = fopen("output.pdf", "wb");\n  fwrite(pdf, 1, pdf_len, out);\n  fclose(out);\n  yampdf_free(pdf, pdf_len);\n  return 0;\n}`;
}

function cSource(job: NeutralJob, files: boolean): string {
	if (!files) return cRuntimeSource(`const char *job = ${JSON.stringify(JSON.stringify(job))};`);
	return cRuntimeSource(`FILE *input = fopen("job.json", "rb");\n  if (!input) return 2;\n  fseek(input, 0, SEEK_END);\n  long length = ftell(input);\n  rewind(input);\n  char *job = malloc((size_t)length + 1);\n  fread(job, 1, (size_t)length, input);\n  job[length] = '\\0';\n  fclose(input);`)
		.replace('  return 0;\n}', '  free(job);\n  return 0;\n}');
}

function inlineSource(language: SdkLanguage, job: NeutralJob): string {
	switch (language) {
		case 'ts': return tsSource(language, job, false);
		case 'js': return tsSource(language, job, false);
		case 'web-ts': case 'web-js': return webSource(job, false);
		case 'php': return phpSource(job, false);
		case 'python': return pythonSource(job, false);
		case 'c': return cSource(job, false);
	}
}

function filesEntrypoint(language: SdkLanguage, job: NeutralJob): string {
	switch (language) {
		case 'ts': case 'js': return tsSource(language, job, true);
		case 'web-ts': case 'web-js': return webSource(job, true);
		case 'php': return phpSource(job, true);
		case 'python': return pythonSource(job, true);
		case 'c': return cSource(job, true);
	}
}

function sourceDocuments(job: NeutralJob): Record<string, unknown>[] {
	if (Array.isArray(job.documents)) return job.documents.filter((document): document is Record<string, unknown> => Boolean(document) && typeof document === 'object');
	return [job as unknown as Record<string, unknown>];
}

function htmlFile(job: NeutralJob): string {
	return sourceDocuments(job)
		.map((document) => typeof document.html === 'string' ? document.html : '')
		.filter(Boolean)
		.join('\n\n');
}

function stylesheetFile(job: NeutralJob): string {
	const chunks = new Set<string>();
	for (const document of sourceDocuments(job)) {
		if (!Array.isArray(document.styles)) continue;
		for (const style of document.styles) {
			if (!style || typeof style !== 'object') continue;
			const content = (style as { content?: unknown }).content;
			if (typeof content === 'string') chunks.add(content);
		}
	}
	return [...chunks].join('\n\n');
}

function dataFile(job: NeutralJob): string {
	if (!Array.isArray(job.documents) || job.documents.length === 0) return '';
	return `${JSON.stringify(job.documents, null, 2)}\n`;
}

export function buildSdkSourceSet(language: SdkLanguage, mode: SdkSourceMode, input: NeutralJob): SdkSourceSet {
	const metadata = SDK_SOURCE_REGISTRY[language];
	const job = cloneJob(input);
	const entry = { path: metadata.entrypoint, language, content: mode === 'inline' ? inlineSource(language, job) : filesEntrypoint(language, job) } satisfies SdkSourceFile;
	const files = mode === 'inline'
		? [entry]
		: [
			entry,
			{ path: 'job.json', language: 'json' as const, content: jobSource(job) },
			{ path: 'document.html', language: 'html' as const, content: htmlFile(job) },
			{ path: 'styles.css', language: 'css' as const, content: stylesheetFile(job) },
			{ path: 'data.json', language: 'json' as const, content: dataFile(job) },
		].filter((file, index) => index < 2 || file.content.trim().length > 0);
	return { language, mode, entrypoint: metadata.entrypoint, setup: [...metadata.setup], files, job };
}
