import type { CompiledCapabilityCatalog } from './capability.model.ts';
import { buildMergeBytesExample, buildSdkSourceSet, portableSdkStringLiteral, SDK_EXAMPLE_ONLY_LANGUAGES, SDK_LANGUAGES, SDK_SOURCE_REGISTRY, sdkExampleSetup, type NeutralJob, type SdkExampleSetup, type SdkLanguage } from './sdk-source.registry.ts';
import { selectSdkExecution } from './sdk-execution.model.ts';

export interface SdkOperationExample {
	language: string;
	operationId: string;
	entrypoint: string;
	setup: SdkExampleSetup;
	resultKind: 'pdf' | 'pdf-list' | 'json';
	source: string;
}

const operationExampleLanguages = new Set(['ts', 'js', 'python', 'php', ...SDK_EXAMPLE_ONLY_LANGUAGES]);
const parcelStyles = `
@page { margin: 0 }
body { margin: 0; color: #142944; font: 11pt/1.45 sans-serif; print-color-adjust: exact }
main { padding: 8mm; border-top: 3mm solid #16766b }
header, footer { display: flex; justify-content: space-between; font-size: 9pt }
h1 { margin: 9mm 0 4mm; font-size: 23pt; letter-spacing: -1px }
section { padding: 5mm; background: #e4f3ee }
strong { display: block; font-size: 15pt }
p { margin: 6mm 0 }
footer { border-top: 1pt solid; padding-top: 3mm }
`.trim();

function parcelDocument(title: string, details: string): NeutralJob {
	return {
		contractVersion: 0,
		operation: 'render',
		size: ['105mm', '148mm'],
		styles: [{ type: 'css', content: parcelStyles }],
		html: `<main>
<header><b>NORTH / PRESS</b>Order NP-2048</header>
<h1>${title}</h1>
${details}
<footer><b>Parcel 01 of 01</b>1.4 kg</footer>
</main>`,
	};
}

const sampleDocument = parcelDocument('Shipping label', `<section>DELIVER TO
<strong>Studio Juniper</strong>18 Paper Lane<br>Portland, OR 97205<br>United States</section>
<p>GROUND / PDX 04<br>Tracking code NP-2048-01</p>`);
const packingSlip = parcelDocument('Packing slip', `<section>STUDIO JUNIPER
<strong>3 items</strong>2 × Field notebook / A5<br>1 × Print folio / Linen</section>
<p>Pack flat in a rigid mailer.<br>Enclose the return form.</p>`);

const renderExamples: Record<NeutralJob['operation'], NeutralJob> = {
	render: sampleDocument,
	repeat: { ...sampleDocument, operation: 'repeat', repeat: { count: 3 } },
	renderBatch: {
		contractVersion: 0,
		operation: 'renderBatch',
		documents: [sampleDocument, packingSlip],
	},
};

export function sdkRenderExampleJob(operationId: string): NeutralJob | undefined {
	return Object.hasOwn(renderExamples, operationId) ? renderExamples[operationId as NeutralJob['operation']] : undefined;
}

function renderExample(catalog: CompiledCapabilityCatalog, language: string, operationId: string, job: NeutralJob): SdkOperationExample | null {
	if (!selectSdkExecution(catalog, language, operationId).ok
		|| !SDK_LANGUAGES.includes(language as SdkLanguage)
		|| !Object.hasOwn(renderExamples, operationId)) return null;
	const example = buildSdkSourceSet(language as SdkLanguage, 'inline', job);
	return { language, operationId, entrypoint: example.entrypoint, setup: sdkExampleSetup(catalog, language, operationId), resultKind: 'pdf', source: example.files[0]!.content };
}
export const pageSelection = [
	{ sourceIndex: 0, from: 1 },
	{ sourceIndex: 1, from: 1, reverse: true, rotation: 90 },
] as const;
export const selectionOrder = 'interleaved';
const jsonSelection = pageSelection.map((selection) => JSON.stringify(selection)).join(', ');
const pythonSelection = pageSelection.map((selection) =>
	`{${Object.entries(selection).map(([field, value]) => `${JSON.stringify(field)}: ${value === true ? 'True' : value}`).join(', ')}}`,
).join(', ');
const phpSelection = pageSelection.map((selection) =>
	`[${Object.entries(selection).map(([field, value]) => `'${field}' => ${value}`).join(', ')}]`,
).join(', ');

type LocalExampleLanguage = typeof SDK_EXAMPLE_ONLY_LANGUAGES[number];

/** Standalone consumers of compiled SDKs; these do not add projection runtimes. */
function localExampleSource(language: LocalExampleLanguage, operation: string, method: string, render?: NeutralJob): string | undefined {
	if (operation === 'merge') return buildMergeBytesExample(language).source;
	const job = render && portableSdkStringLiteral(JSON.stringify(render));
	const metadata = SDK_SOURCE_REGISTRY[language];
	if (language === 'go') {
		const bodies: Record<string, string> = {
			render: `var fields yampdf.Job\n\tif err := json.Unmarshal([]byte(${job}), &fields); err != nil { panic(err) }\n\tpdf, err := client.${method}(context.Background(), fields)\n\tif err != nil { panic(err) }\n\tif err := os.WriteFile("output.pdf", pdf, 0o600); err != nil { panic(err) }`,
			mergeFiles: `path, err := client.${method}(context.Background(), []string{"first.pdf", "second.pdf"}, "merged.pdf", yampdf.FileMergeOptions{})\n\tif err != nil { panic(err) }\n\tfmt.Println(path)`,
			inspect: `details, err := client.${method}(context.Background(), "source.pdf")\n\tif err != nil { panic(err) }\n\tfmt.Println(string(details))`,
			save: `pdf, err := os.ReadFile("source.pdf")\n\tif err != nil { panic(err) }\n\tresult, err := client.${method}(context.Background(), pdf, "saved.pdf", false)\n\tif err != nil { panic(err) }\n\tfmt.Println(string(result))`,
		};
		const body = bodies[operation];
		if (!body) return undefined;
		const imports = operation === 'render' ? '\t"encoding/json"\n\t"os"\n'
			: operation === 'save' ? '\t"fmt"\n\t"os"\n' : '\t"fmt"\n';
		return `package main\n\nimport (\n\t"context"\n${imports}\tyampdf ${JSON.stringify(metadata.packageRef)}\n)\n\nfunc main() {\n\tclient, err := yampdf.New(yampdf.Config{})\n\tif err != nil { panic(err) }\n\t${body}\n}\n`;
	}
	if (language === 'dotnet') {
		const bodies: Record<string, string> = {
			render: `var fields = JsonNode.Parse(${job})!.AsObject();\nvar pdf = await client.${method}(fields);\nawait File.WriteAllBytesAsync("output.pdf", pdf.ToArray());`,
			mergeFiles: `var path = await client.${method}(new[] { "first.pdf", "second.pdf" }, "merged.pdf");\nConsole.WriteLine(path);`,
			inspect: `using var details = await client.${method}("source.pdf");\nConsole.WriteLine(details.RootElement.GetRawText());`,
			save: `var pdf = await File.ReadAllBytesAsync("source.pdf");\nusing var result = await client.${method}(pdf, "saved.pdf");\nConsole.WriteLine(result.RootElement.GetRawText());`,
		};
		return bodies[operation] === undefined ? undefined : `using System;\nusing System.IO;\nusing System.Text.Json.Nodes;\nusing ${metadata.packageRef};\n\nvar client = new YamPdfClient();\n${bodies[operation]}\n`;
	}
	const bodies: Record<string, string> = {
		mergeFiles: `Path path = client.${method}(List.of(Path.of("first.pdf"), Path.of("second.pdf")), Path.of("merged.pdf"));\n        System.out.println(path);`,
		inspect: `String details = client.${method}(Path.of("source.pdf"));\n        System.out.println(details);`,
	};
	const body = job ? `byte[] pdf = client.${method}(${job});\n        Files.write(Path.of("output.pdf"), pdf);` : bodies[operation];
	return body === undefined ? undefined : `import io.yampdf.YamPdfClient;\nimport java.nio.file.Files;\nimport java.nio.file.Path;\nimport java.util.List;\n\npublic final class Example {\n    public static void main(String[] args) throws Exception {\n        YamPdfClient client = new YamPdfClient();\n        ${body}\n    }\n}\n`;
}

function operationExampleSource(language: string, operationId: string, method: string, render?: NeutralJob): string | undefined {
	if (language === 'go' || language === 'dotnet' || language === 'java') {
		return localExampleSource(language, operationId, method, render);
	}
	if (language === 'ts' || language === 'js') {
		const imports = `import { ${method} } from 'yampdf';`;
		switch (operationId) {
			case 'merge': return `${imports}\n\nimport { writeFile } from 'node:fs/promises';\n\nconst pdf = ${method}(['first.pdf', 'second.pdf']);\nawait writeFile('merged.pdf', pdf);\n`;
			case 'mergeFiles': return `${imports}\n\nconst output = ${method}(['first.pdf', 'second.pdf'], 'merged.pdf');\nconsole.log(output);\n`;
			case 'split': return `${imports}\n\nimport { writeFile } from 'node:fs/promises';\n\nconst parts = ${method}('source.pdf', ['1-2', '3']);\nfor (const [index, pdf] of parts.entries()) {\n  await writeFile('part-' + (index + 1) + '.pdf', pdf);\n}\n`;
			case 'arrangePages': return `${imports}\n\nimport { writeFile } from 'node:fs/promises';\n\nconst pdf = ${method}(['first.pdf', 'second.pdf'], [${jsonSelection}], { selectionOrder: '${selectionOrder}' });\nawait writeFile('arranged.pdf', pdf);\n`;
			case 'inspect': return `${imports}\n\nconst details = ${method}('source.pdf');\nconsole.log(JSON.stringify(details, null, 2));\n`;
			case 'compose': return `${imports}\nimport { writeFile } from 'node:fs/promises';\n\nconst imposed = ${method}(['source.pdf'], 'A4');\nawait writeFile('composed.pdf', imposed);\n`;
			case 'save': return `${imports}\n\nimport { readFile } from 'node:fs/promises';\n\nconst pdf = await readFile('source.pdf');\nconst savedPath = ${method}(pdf, 'saved.pdf');\nconsole.log(savedPath);\n`;
			default: return undefined;
		}
	}
	if (language === 'python') {
		const json = operationId === 'inspect' ? 'import json\n' : '';
		const imports = `${json}from pathlib import Path\nfrom yampdf import ${method}\n\nbase = Path(__file__).resolve().parent`;
		const body: Record<string, string> = {
			merge: `pdf = ${method}([str(base / 'first.pdf'), str(base / 'second.pdf')])\n(base / 'merged.pdf').write_bytes(pdf)`,
			mergeFiles: `output = ${method}([str(base / 'first.pdf'), str(base / 'second.pdf')], str(base / 'merged.pdf'))\nprint(output)`,
			split: `parts = ${method}(str(base / 'source.pdf'), ['1-2', '3'])\nfor index, pdf in enumerate(parts, start=1):\n    (base / f'part-{index}.pdf').write_bytes(pdf)`,
			arrangePages: `pdf = ${method}([str(base / 'first.pdf'), str(base / 'second.pdf')], [${pythonSelection}], selection_order='${selectionOrder}')\n(base / 'arranged.pdf').write_bytes(pdf)`,
			inspect: `details = ${method}(str(base / 'source.pdf'))\nprint(json.dumps(details, indent=2))`,
			compose: `pdf = ${method}([str(base / 'source.pdf')], 'A4')\n(base / 'composed.pdf').write_bytes(pdf)`,
			save: `pdf = (base / 'source.pdf').read_bytes()\nsaved_path = ${method}(pdf, str(base / 'saved.pdf'))\nprint(saved_path)`,
		};
		return body[operationId] ? `${imports}\n\n${body[operationId]}\n` : undefined;
	}
	if (language === 'php') {
		const body: Record<string, string> = {
			merge: `$pdf = ${method}([__DIR__ . '/first.pdf', __DIR__ . '/second.pdf']);\nfile_put_contents(__DIR__ . '/merged.pdf', $pdf);`,
			mergeFiles: `$output = ${method}([__DIR__ . '/first.pdf', __DIR__ . '/second.pdf'], __DIR__ . '/merged.pdf');\necho $output . PHP_EOL;`,
			split: `$parts = ${method}(__DIR__ . '/source.pdf', ['1-2', '3']);\nforeach ($parts as $index => $pdf) {\n    file_put_contents(__DIR__ . '/part-' . ($index + 1) . '.pdf', $pdf);\n}`,
			arrangePages: `$pdf = ${method}([__DIR__ . '/first.pdf', __DIR__ . '/second.pdf'], [${phpSelection}], selectionOrder: '${selectionOrder}');\nfile_put_contents(__DIR__ . '/arranged.pdf', $pdf);`,
			inspect: `$details = ${method}(__DIR__ . '/source.pdf');\necho json_encode($details, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR), PHP_EOL;`,
			compose: `$pdf = ${method}([__DIR__ . '/source.pdf'], 'A4');\nfile_put_contents(__DIR__ . '/composed.pdf', $pdf);`,
			save: `$pdf = file_get_contents(__DIR__ . '/source.pdf');\nif ($pdf === false) { throw new RuntimeException('Unable to read source.pdf'); }\n$savedPath = ${method}($pdf, __DIR__ . '/saved.pdf');\necho $savedPath . PHP_EOL;`,
		};
		return body[operationId]
			? `<?php\nrequire getenv('YAMPDF_PHP_AUTOLOAD') ?: __DIR__ . '/vendor/autoload.php';\nuse function YamPdf\\${method};\n\n${body[operationId]}\n`
			: undefined;
	}
	return undefined;
}

/** Generate a binding example only when the compiled catalog and that language's descriptor both expose it. */
export function buildSdkOperationExample(
	catalog: CompiledCapabilityCatalog,
	language: string,
	operationId: string,
	design?: NeutralJob & { operation: 'render' },
): SdkOperationExample | null {
	if (!operationExampleLanguages.has(language)) return null;
	const operation = catalog.operations.find((candidate) => candidate.id === operationId);
	const capability = catalog.languages.find((candidate) => candidate.id === language);
	const descriptor = SDK_SOURCE_REGISTRY[language as keyof typeof SDK_SOURCE_REGISTRY];
	const method = descriptor?.operations[operationId];
	if (!operation || operation.available === false || !descriptor || !method
		|| capability?.operations[operationId] !== method) return null;
	if (design && operationId !== design.operation) return null;
	const render = design ?? sdkRenderExampleJob(operationId);
	if (operation.resultKind === 'pdf' && render
		&& !SDK_EXAMPLE_ONLY_LANGUAGES.some((candidate) => candidate === language)) return renderExample(catalog, language, operationId, render);
	const expectedKinds: Record<string, SdkOperationExample['resultKind']> = {
		render: 'pdf', repeat: 'pdf', renderBatch: 'pdf', merge: 'pdf', mergeFiles: 'json', split: 'pdf-list', arrangePages: 'pdf', inspect: 'json', compose: 'pdf', save: 'json',
	};
	if (expectedKinds[operationId] !== operation.resultKind) return null;
	const source = operationExampleSource(language, operationId, method, render);
	if (source === undefined) return null;
	return {
		language,
		operationId,
		entrypoint: descriptor.entrypoint,
		setup: sdkExampleSetup(catalog, language, operationId),
		resultKind: operation.resultKind,
		source,
	};
}
