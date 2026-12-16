import type { CompiledCapabilityCatalog } from './capability.model.ts';
import { buildMergeBytesExample, buildSdkSourceSet, SDK_EXAMPLE_ONLY_LANGUAGES, SDK_LANGUAGES, SDK_SOURCE_REGISTRY, sdkExampleSetup, type NeutralJob, type SdkExampleSetup, type SdkLanguage } from './sdk-source.registry.ts';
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
const sampleDocument = { contractVersion: 0, operation: 'render', html: '<main><h1>Shipping label</h1><p>Parcel 01</p></main>', size: 'A6' } as const;
const renderExamples: Record<NeutralJob['operation'], NeutralJob> = {
	render: sampleDocument,
	repeat: { ...sampleDocument, operation: 'repeat', repeat: { count: 3 } },
	renderBatch: {
		contractVersion: 0,
		operation: 'renderBatch',
		documents: [sampleDocument, { ...sampleDocument, html: '<main><h1>Packing slip</h1><p>Parcel 01</p></main>' }],
	},
};

function renderExample(catalog: CompiledCapabilityCatalog, language: string, operationId: string): SdkOperationExample | null {
	if (!selectSdkExecution(catalog, language, operationId).ok
		|| !SDK_LANGUAGES.includes(language as SdkLanguage)
		|| !Object.hasOwn(renderExamples, operationId)) return null;
	const operation = operationId as NeutralJob['operation'];
	const example = buildSdkSourceSet(language as SdkLanguage, 'inline', renderExamples[operation]);
	return { language, operationId, entrypoint: example.entrypoint, setup: sdkExampleSetup(catalog, language, operationId), resultKind: 'pdf', source: example.files[0]!.content };
}
const pageSelection = [
	{ sourceIndex: 0, from: 1 },
	{ sourceIndex: 1, from: 1, reverse: true, rotation: 90 },
] as const;
const selectionOrder = 'interleaved';
const jsonSelection = pageSelection.map((selection) => JSON.stringify(selection)).join(', ');
const pythonSelection = pageSelection.map((selection) =>
	`{${Object.entries(selection).map(([field, value]) => `${JSON.stringify(field)}: ${value === true ? 'True' : value}`).join(', ')}}`,
).join(', ');
const phpSelection = pageSelection.map((selection) =>
	`[${Object.entries(selection).map(([field, value]) => `'${field}' => ${value}`).join(', ')}]`,
).join(', ');

function operationExampleSource(language: string, operationId: string, method: string): string | undefined {
	if (language === 'go' || language === 'dotnet' || language === 'java') {
		if (operationId !== 'merge') return undefined;
		return buildMergeBytesExample(language, ['first.pdf', 'second.pdf']).source;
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
): SdkOperationExample | null {
	if (!operationExampleLanguages.has(language)) return null;
	const operation = catalog.operations.find((candidate) => candidate.id === operationId);
	const capability = catalog.languages.find((candidate) => candidate.id === language);
	const descriptor = SDK_SOURCE_REGISTRY[language as keyof typeof SDK_SOURCE_REGISTRY];
	const method = descriptor?.operations[operationId];
	if (!operation || operation.available === false || !descriptor || !method
		|| capability?.operations[operationId] !== method) return null;
	if (operation.resultKind === 'pdf' && Object.hasOwn(renderExamples, operationId)) return renderExample(catalog, language, operationId);
	const expectedKinds: Record<string, SdkOperationExample['resultKind']> = {
		merge: 'pdf', mergeFiles: 'json', split: 'pdf-list', arrangePages: 'pdf', inspect: 'json', compose: 'pdf', save: 'json',
	};
	if (expectedKinds[operationId] !== operation.resultKind) return null;
	const source = operationExampleSource(language, operationId, method);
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
