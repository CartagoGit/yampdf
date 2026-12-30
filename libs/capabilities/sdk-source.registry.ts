import { SDK_RENDER_OPERATIONS, sdkLanguageTitle, type CompiledCapabilityCatalog } from './capability.model.ts';
import type { PackageInstallation } from '../package-downloads/downloads.model.ts';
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
import { buildCSource, type CSourceFileSlot } from './sdk-c-source.service.ts';

export const SDK_LANGUAGES = ['ts', 'js', 'web-ts', 'web-js', 'php', 'python', 'c'] as const;
export type SdkLanguage = typeof SDK_LANGUAGES[number];
export const SDK_EXAMPLE_ONLY_LANGUAGES = ['go', 'dotnet', 'java'] as const;
export type SdkMergeBytesLanguage = typeof SDK_EXAMPLE_ONLY_LANGUAGES[number];
export type SdkSourceMode = 'inline' | 'files';
export type SdkFileLanguage = SdkLanguage | 'json' | 'html' | 'css' | 'less' | 'scss' | 'sass';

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

/** Optional authored style provenance paired with the exact compiled style in the neutral job. */
export interface SdkAuthorStyleSource {
	readonly documentIndex?: number;
	readonly styleIndex?: number;
	readonly type: 'less' | 'scss' | 'sass' | 'css';
	readonly content: string;
}

export interface SdkSourceInput {
	readonly job: NeutralJob;
	readonly authorStyles?: readonly SdkAuthorStyleSource[];
}

/** Associate selected authored source only with one exact neutral style slot; otherwise keep it as a standalone companion. */
export function associateAuthorStyleSource(
	job: NeutralJob,
	source: Pick<SdkAuthorStyleSource, 'type' | 'content'>,
): SdkAuthorStyleSource {
	if (source.type === 'less') return { ...source };
	const documents = renderDocuments(job);
	const matches: { documentIndex: number; styleIndex: number }[] = [];
	for (const [documentIndex, document] of documents.entries()) {
		if (!Array.isArray(document.styles)) continue;
		for (const [styleIndex, style] of document.styles.entries()) {
			if (style && typeof style === 'object'
				&& (style as { type?: unknown }).type === source.type
				&& (style as { content?: unknown }).content === source.content) {
				matches.push({ documentIndex, styleIndex });
			}
		}
	}
	return matches.length === 1 ? { ...source, ...matches[0]! } : { ...source };
}

export interface SdkExampleSetup {
	readonly installation: PackageInstallation | null;
	readonly prerequisites: readonly string[];
	readonly needsWorker: boolean;
	readonly needsBrowser: boolean;
}

export type SdkSetupLabels = Readonly<Record<PackageInstallation['kind'] | 'worker' | 'browser', string>>;

export interface SdkSetupRow {
	readonly kind: PackageInstallation['kind'] | 'prerequisite' | 'worker' | 'browser';
	readonly label: string;
	readonly code?: string;
	readonly url?: string;
}

export function sdkExampleSetup(catalog: CompiledCapabilityCatalog | null, language: string, operation: string): SdkExampleSetup {
	const capability = catalog?.languages.find(({ id }) => id === language);
	const metadata = registryByLanguage.get(language);
	const transport = capability?.transport ?? metadata?.kind;
	const installation = capability?.installation
		?? (transport === 'server' || transport === 'local-worker' ? { kind: 'local', version: null } : null);
	return {
		installation,
		prerequisites: capability?.setup ?? metadata?.setup ?? [],
		needsWorker: transport === 'local-worker',
		needsBrowser: SDK_RENDER_OPERATIONS.some((candidate) => candidate === operation),
	};
}

export function sdkSetupRows(setup: SdkExampleSetup, labels: SdkSetupLabels): SdkSetupRow[] {
	const rows: SdkSetupRow[] = [];
	const { installation } = setup;
	if (installation) {
		const { kind, version } = installation;
		rows.push({
			kind,
			label: version ? `${labels[kind]} ${version}` : labels[kind],
			...('url' in installation && { url: installation.url }),
			...(kind === 'published' ? { code: installation.command }
				: kind === 'archive' ? { code: `SHA-256 ${installation.sha256}` } : {}),
		});
	}
	rows.push(...setup.prerequisites.map((label) => ({ kind: 'prerequisite' as const, label })));
	if (setup.needsWorker) rows.push({ kind: 'worker', label: labels.worker });
	if (setup.needsBrowser) rows.push({ kind: 'browser', label: labels.browser });
	return rows;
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
			title: sdkLanguageTitle(language),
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

/** Portable quoted string literal for the Go, C# and Java example sources. */
export function portableSdkStringLiteral(value: string): string {
	return JSON.stringify(value).replace(/[\u0085\u2028\u2029\uFEFF]/gu, (character) =>
		`\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

function quotedPaths(paths: readonly string[]): string {
	if (paths.length === 0 || paths.length > MAX_MERGE_INPUTS
		|| paths.some((path) => typeof path !== 'string' || path.length === 0 || /[\0\uD800-\uDFFF]/u.test(path))) {
		throw new Error(`MergeBytes examples need 1 to ${MAX_MERGE_INPUTS} valid Unicode PDF paths`);
	}
	return paths.map(portableSdkStringLiteral).join(', ');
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

type SourceSlot = { documentIndex: number; styleIndex: number; type: string; content: string; author?: SdkAuthorStyleSource };
type SourceAssignment = { documentIndex: number; field: 'html' | 'style'; styleIndex?: number; path: string };

function renderDocuments(job: NeutralJob): Record<string, unknown>[] {
	if (Array.isArray(job.documents)) return job.documents.filter((document): document is Record<string, unknown> => Boolean(document) && typeof document === 'object');
	return [job as unknown as Record<string, unknown>];
}

function sourceSlots(job: NeutralJob, authorStyles: readonly SdkAuthorStyleSource[] = []): SourceSlot[] {
	const docs = renderDocuments(job);
	const authors = new Map(authorStyles
		.filter((source): source is SdkAuthorStyleSource & { documentIndex: number; styleIndex: number } => Number.isInteger(source.documentIndex) && Number.isInteger(source.styleIndex))
		.map((source) => [`${source.documentIndex}:${source.styleIndex}`, source]));
	const slots: SourceSlot[] = [];
	for (const [documentIndex, document] of docs.entries()) {
		if (!Array.isArray(document.styles)) continue;
		for (const [styleIndex, style] of document.styles.entries()) {
			if (!style || typeof style !== 'object') continue;
			const source = style as { type?: unknown; content?: unknown };
			if (typeof source.content !== 'string' || source.content.length === 0 || typeof source.type !== 'string') continue;
			const author = authors.get(`${documentIndex}:${styleIndex}`);
			const exactAuthor = author?.type === source.type && author.content === source.content ? author : undefined;
			slots.push({ documentIndex, styleIndex, type: source.type, content: source.content, author: exactAuthor });
		}
	}
	return slots;
}

function plannedSources(job: NeutralJob, authorStyles: readonly SdkAuthorStyleSource[] = []): { files: SdkSourceFile[]; assignments: SourceAssignment[] } {
	const docs = renderDocuments(job);
	const slots = sourceSlots(job, authorStyles);
	const authorSourcesByDocument = docs.map((_, documentIndex) => authorStyles
		.filter((source) => source.documentIndex === documentIndex)
		.map(({ styleIndex, type, content }) => ({ styleIndex, type, content })));
	const heterogeneous = docs.length > 1 && new Set(docs.map((document, documentIndex) => JSON.stringify({
		html: document.html,
		styles: document.styles,
		authorStyles: authorSourcesByDocument[documentIndex],
	}))).size > 1;
	const canonicalIndex = (index: number) => heterogeneous ? index : 0;
	const files: SdkSourceFile[] = [];
	const assignments: SourceAssignment[] = [];
	const seen = new Set<string>();
	for (const [documentIndex, document] of docs.entries()) {
		if (typeof document.html !== 'string' || document.html.length === 0) continue;
		const sourceIndex = canonicalIndex(documentIndex);
		const path = `${heterogeneous ? `documents/${String(sourceIndex).padStart(4, '0')}/` : ''}document.html`;
		if (!seen.has(path)) files.push({ path, language: 'html', content: document.html });
		seen.add(path);
		assignments.push({ documentIndex, field: 'html', path });
	}
	for (const slot of slots) {
		const ext = slot.type === 'scss' || slot.type === 'sass' ? slot.type : 'css';
		const sourceIndex = canonicalIndex(slot.documentIndex);
		const prefix = heterogeneous ? `documents/${String(sourceIndex).padStart(4, '0')}/` : '';
		const authorExtension = slot.author?.type === 'css' ? 'source.css' : slot.author?.type;
		const authoredPath = slot.author ? `${prefix}styles-${String(slot.styleIndex).padStart(2, '0')}.${authorExtension}` : undefined;
		const compiledPath = `${prefix}styles-${String(slot.styleIndex).padStart(2, '0')}.${ext}`;
		if (authoredPath && slot.author && !seen.has(authoredPath)) {
			files.push({ path: authoredPath, language: slot.author.type, content: slot.author.content });
			seen.add(authoredPath);
		}
		if (!seen.has(compiledPath)) files.push({ path: compiledPath, language: ext as 'css' | 'scss' | 'sass', content: slot.content });
		seen.add(compiledPath);
		assignments.push({ documentIndex: slot.documentIndex, field: 'style', styleIndex: slot.styleIndex, path: compiledPath });
	}
	const associated = new Set(slots.filter((slot) => slot.author).map((slot) => `${slot.documentIndex}:${slot.styleIndex}:${slot.author!.type}:${slot.author!.content}`));
	const standalone = authorStyles.filter((source) => !Number.isInteger(source.documentIndex)
		|| !Number.isInteger(source.styleIndex)
		|| !associated.has(`${source.documentIndex}:${source.styleIndex}:${source.type}:${source.content}`));
	for (const [index, source] of standalone.entries()) {
		const hasDocumentIndex = Number.isInteger(source.documentIndex);
		const prefix = heterogeneous && hasDocumentIndex ? `documents/${String(source.documentIndex).padStart(4, '0')}/` : '';
		const filename = hasDocumentIndex
			? `author-style-${String(source.styleIndex ?? index).padStart(2, '0')}.${source.type}`
			: standalone.length === 1 ? `author-style.${source.type}` : `author/styles-${String(index).padStart(2, '0')}.${source.type}`;
		files.push({ path: `${prefix}${filename}`, language: source.type, content: source.content });
	}
	return { files, assignments };
}

function sourceTemplate(job: NeutralJob, assignments: SourceAssignment[]): NeutralJob {
	const template = cloneJob(job) as NeutralJob & { documents?: Record<string, unknown>[] };
	const docs = Array.isArray(template.documents) ? template.documents : [template as unknown as Record<string, unknown>];
	for (const assignment of assignments) {
		if (assignment.field === 'html') docs[assignment.documentIndex]!.html = '';
		else {
			const styles = docs[assignment.documentIndex]?.styles;
			if (Array.isArray(styles) && styles[assignment.styleIndex!] && typeof styles[assignment.styleIndex!] === 'object') {
				(styles[assignment.styleIndex!] as Record<string, unknown>).content = '';
			}
		}
	}
	if (Array.isArray(template.repeat?.data)) template.repeat.data = [];
	return template;
}

function sourceRebuildLines(assignments: SourceAssignment[], job: NeutralJob, language: 'ts' | 'web' | 'php' | 'python'): string {
	const root = job.operation === 'renderBatch' ? 'job.documents' : 'job';
	return assignments.map(({ documentIndex, field, styleIndex, path }, index) => {
		const documentMember = job.operation === 'renderBatch' ? `[${documentIndex}]` : '';
		if (language === 'php') {
			const phpTarget = field === 'html'
				? job.operation === 'renderBatch' ? `$job['documents'][${documentIndex}]->html` : "$job['html']"
				: job.operation === 'renderBatch'
					? `$job['documents'][${documentIndex}]->styles[${styleIndex}]->content`
					: `$job['styles'][${styleIndex}]->content`;
			return `${phpTarget} = read_project_file(${phpString(path)});`;
		}
		if (language === 'python') {
			const pythonMember = field === 'html' ? "['html']" : `['styles'][${styleIndex}]['content']`;
			const pythonTarget = `job${job.operation === 'renderBatch' ? `['documents'][${documentIndex}]` : ''}${pythonMember}`;
			return `${pythonTarget} = (Path(__file__).resolve().parent / ${JSON.stringify(path)}).read_bytes().decode('utf-8')`;
		}
		const target = `${root}${documentMember}${field === 'html' ? '.html' : `.styles[${styleIndex}].content`}`;
		return language === 'ts'
			? `${target} = await readFile(new URL(${JSON.stringify(`./${path}`)}, import.meta.url), 'utf8');`
			: `const source${index} = await fetch(new URL(${JSON.stringify(`./${path}`)}, import.meta.url));\nif (!source${index}.ok) throw new Error(${JSON.stringify(`Could not load ${path}`)});\n${target} = new TextDecoder('utf-8', { ignoreBOM: true }).decode(await source${index}.arrayBuffer());`;
	}).join('\n');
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

function tsSource(language: 'ts' | 'js', job: NeutralJob, files: boolean, template = job, assignments: SourceAssignment[] = []): string {
	const imports = language === 'ts' ? 'renderJob, save, type NeutralRenderJob' : 'renderJob, save';
	const call = 'const pdf = renderJob(job);';
	const satisfies = language === 'ts' ? ' satisfies NeutralRenderJob' : '';
	if (!files) return `import { ${imports} } from 'yampdf';\n\nconst job = ${JSON.stringify(job, null, 2)}${satisfies};\n${call}\nsave(pdf, './output.pdf');`;
	const reader = "import { readFile } from 'node:fs/promises';";
	const dataLine = Array.isArray(job.repeat?.data) ? "job.repeat.data = JSON.parse(await readFile(new URL('./data.json', import.meta.url), 'utf8'));" : '';
	return `${reader}\nimport { ${imports} } from 'yampdf';\n\nconst job = ${JSON.stringify(template, null, 2)}${satisfies};\n${sourceRebuildLines(assignments, job, 'ts')}\n${dataLine}\n${call}\nsave(pdf, './output.pdf');`;
}

function webSource(job: NeutralJob, files: boolean, template = job, assignments: SourceAssignment[] = []): string {
	const dataLine = files && Array.isArray(job.repeat?.data)
		? "const data = await fetch(new URL('./data.json', import.meta.url));\nif (!data.ok) throw new Error('Could not load data.json');\njob.repeat.data = await data.json();"
		: '';
	const load = files
		? `const job = ${JSON.stringify(template, null, 2)};\n${sourceRebuildLines(assignments, job, 'web')}\n${dataLine}`
		: `const job = ${JSON.stringify(job, null, 2)};`;
	return `// local preview HTTP client; this is not a browser-native YamPdf SDK\n${load}\nconst response = await fetch('/api/render', {\n  method: 'POST',\n  headers: { 'content-type': 'application/json' },\n  body: JSON.stringify(job),\n});\nif (!response.ok) throw new Error(await response.text());\nconst pdfUrl = URL.createObjectURL(await response.blob());\nwindow.open(pdfUrl, '_blank', 'noopener');`;
}

function phpString(value: string): string {
	return "'" + value.replaceAll('\\', '\\\\').replaceAll("'", "\\'") + "'";
}

function phpSource(job: NeutralJob, files: boolean, template = job, assignments: SourceAssignment[] = []): string {
	const bootstrap = `<?php\nrequire (getenv('YAMPDF_PHP_AUTOLOAD') ?: __DIR__ . '/vendor/autoload.php');\n\n`;
	const load = `$job = get_object_vars(json_decode(${phpString(JSON.stringify(files ? template : job))}, false, 512, JSON_THROW_ON_ERROR));`;
	const dataLine = files && Array.isArray(job.repeat?.data)
		? "$job['repeat']->data = json_decode(read_project_file('data.json'), false, 512, JSON_THROW_ON_ERROR);"
		: '';
	const rebuild = files ? sourceRebuildLines(assignments, job, 'php') : '';
	const reader = rebuild || dataLine ? `function read_project_file(string $name): string {
  $contents = file_get_contents(__DIR__ . '/' . $name);
  if ($contents === false) throw new RuntimeException('Could not read ' . $name);
  return $contents;
}

` : '';
	return `${bootstrap}${reader}${load}\n${rebuild}\n${dataLine}\n$pdf = \\YamPdf\\renderJob($job);\n\\YamPdf\\save($pdf, __DIR__ . '/output.pdf');`;
}

function pythonSource(job: NeutralJob, files: boolean, template = job, assignments: SourceAssignment[] = []): string {
	const load = `job = ${pythonValue(files ? template : job)}`;
	const imports = files ? 'from pathlib import Path\n' : '';
	const dataLine = files && Array.isArray(job.repeat?.data)
		? "job['repeat']['data'] = json.loads((Path(__file__).resolve().parent / 'data.json').read_bytes().decode('utf-8'))"
		: '';
	const jsonImport = files && Array.isArray(job.repeat?.data) ? 'import json\n' : '';
	const rebuild = files ? sourceRebuildLines(assignments, job, 'python') : '';
	return `${jsonImport}${imports}from yampdf import render_job, save\n\n${load}\n${rebuild}\n${dataLine}\npdf = render_job(job)\nsave(pdf, 'output.pdf')`;
}

function cSource(job: NeutralJob, assignments?: readonly SourceAssignment[]): string {
	if (!assignments) return buildCSource(job);
	const slots: CSourceFileSlot[] = assignments.map(({ documentIndex, field, styleIndex, path }) => {
		const documentPath = job.operation === 'renderBatch' ? ['documents', documentIndex] : [];
		const jobPath = field === 'html' ? [...documentPath, 'html'] : [...documentPath, 'styles', styleIndex!, 'content'];
		return { jobPath, path, format: 'text' };
	});
	if (Array.isArray(job.repeat?.data)) {
		slots.push({ jobPath: ['repeat', 'data'], path: 'data.json', format: 'json' });
	}
	return buildCSource(job, slots);
}

function inlineSource(language: SdkLanguage, job: NeutralJob): string {
	switch (language) {
		case 'ts': return tsSource(language, job, false);
		case 'js': return tsSource(language, job, false);
		case 'web-ts': case 'web-js': return webSource(job, false);
		case 'php': return phpSource(job, false);
		case 'python': return pythonSource(job, false);
		case 'c': return cSource(job);
	}
}

function filesEntrypoint(language: SdkLanguage, job: NeutralJob, template: NeutralJob, assignments: SourceAssignment[]): string {
	switch (language) {
		case 'ts': case 'js': return tsSource(language, job, true, template, assignments);
		case 'web-ts': case 'web-js': return webSource(job, true, template, assignments);
		case 'php': return phpSource(job, true, template, assignments);
		case 'python': return pythonSource(job, true, template, assignments);
		case 'c': return cSource(job, assignments);
	}
}

export function buildSdkSourceSet(language: SdkLanguage, mode: SdkSourceMode, input: NeutralJob | SdkSourceInput): SdkSourceSet {
	const metadata = SDK_SOURCE_REGISTRY[language];
	const isEnvelope = 'job' in input && !('operation' in input);
	const job = cloneJob(isEnvelope ? input.job : input);
	const authorStyles = isEnvelope ? input.authorStyles ?? [] : [];
	const plan = plannedSources(job, authorStyles);
	const template = mode === 'files' ? sourceTemplate(job, plan.assignments) : job;
	const entryContent = mode === 'inline'
		? inlineSource(language, job)
		: filesEntrypoint(language, job, template, plan.assignments);
	const entry = { path: metadata.entrypoint, language, content: entryContent } satisfies SdkSourceFile;
	const files = mode === 'inline'
		? [entry]
		: [
			entry,
			...plan.files,
			...(Array.isArray(job.repeat?.data) ? [{ path: 'data.json', language: 'json' as const, content: `${JSON.stringify(job.repeat.data, null, 2)}\n` }] : []),
		];
	return { language, mode, entrypoint: metadata.entrypoint, setup: [...metadata.setup], files, job };
}
