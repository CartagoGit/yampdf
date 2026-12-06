export const SDK_LANGUAGES = ['ts', 'js', 'web-ts', 'php', 'python', 'c'] as const;
export type SdkLanguage = typeof SDK_LANGUAGES[number];
export type PreviewOperation = 'off' | 'count' | 'data';

export interface SdkExampleInput {
	html: string;
	css: string;
	styleType?: 'css' | 'scss' | 'sass';
	size: string | [string, string];
	count: number;
	dataJson: string;
}

function source(input: SdkExampleInput): Record<string, unknown> {
	return {
		html: input.html,
		styles: [{ type: input.styleType ?? 'css', content: input.css }],
		size: input.size,
	};
}

export function dataValue(dataJson: string): unknown[] {
	try {
		const parsed = JSON.parse(dataJson);
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
}

function tsExample(operation: PreviewOperation, input: SdkExampleInput): string {
	const job = JSON.stringify(source(input), null, 2);
	if (operation === 'count') {
		return `import { repeat, save } from 'yampdf';\n\nconst source = ${job};\nconst pdf = repeat({ repeat: { count: ${input.count}, ...source } });\nsave(pdf, './output.pdf');`;
	}
	if (operation === 'data') {
		return `import { repeat, save } from 'yampdf';\n\nconst data = ${JSON.stringify(dataValue(input.dataJson), null, 2)};\nconst pdf = await repeat({\n  repeat: {\n    data,\n    template: (item, index) => {\n      const name = item && typeof item === 'object' && 'name' in item ? String(item.name) : String(index);\n      return {\n        html: \`<main>\${name}</main>\`,\n        styles: [{ type: ${JSON.stringify(input.styleType ?? 'css')}, content: ${JSON.stringify(input.css)} }],\n        size: ${JSON.stringify(input.size)},\n      };\n    },\n  },\n});\nsave(pdf, './output.pdf');`;
	}
	return `import { render, save } from 'yampdf';\n\nconst pdf = render(${job});\nsave(pdf, './output.pdf');`;
}

export function phpArray(value: unknown, depth = 0): string {
	const indent = '  '.repeat(depth);
	const child = '  '.repeat(depth + 1);
	if (Array.isArray(value)) {
		return `[\n${value.map((item) => `${child}${phpArray(item, depth + 1)}`).join(',\n')}\n${indent}]`;
	}
	if (value && typeof value === 'object') {
		return `[\n${Object.entries(value).map(([key, item]) => `${child}${JSON.stringify(key)} => ${phpArray(item, depth + 1)}`).join(',\n')}\n${indent}]`;
	}
	return JSON.stringify(value);
}

function phpExample(operation: PreviewOperation, input: SdkExampleInput): string {
	const job = phpArray(source(input));
	if (operation === 'count') {
		return `<?php\nrequire __DIR__ . '/vendor/autoload.php';\n\nuse function YamPdf\\repeat;\nuse function YamPdf\\save;\n\n$source = ${job};\n$pdf = repeat(['count' => ${input.count}, 'source' => $source]);\nsave($pdf, __DIR__ . '/output.pdf');`;
	}
	if (operation === 'data') {
		return `<?php\nrequire __DIR__ . '/vendor/autoload.php';\n\nuse function YamPdf\\repeat;\nuse function YamPdf\\save;\n\n$data = ${phpArray(dataValue(input.dataJson))};\n$pdf = repeat([\n  'data' => $data,\n  'template' => static fn ($item, $index) => [\n    'html' => '<main>' . ($item['name'] ?? $index) . '</main>',\n    'styles' => [['type' => ${JSON.stringify(input.styleType ?? 'css')}, 'content' => ${JSON.stringify(input.css)}]],\n    'size' => ${phpArray(input.size)},\n  ],\n]);\nsave($pdf, __DIR__ . '/output.pdf');`;
	}
	return `<?php\nrequire __DIR__ . '/vendor/autoload.php';\n\nuse function YamPdf\\render;\nuse function YamPdf\\save;\n\n$pdf = render(${job});\nsave($pdf, __DIR__ . '/output.pdf');`;
}

function pythonValue(value: unknown, depth = 0): string {
	const indent = '    '.repeat(depth);
	const child = '    '.repeat(depth + 1);
	if (Array.isArray(value)) {
		return `[\n${value.map((item) => `${child}${pythonValue(item, depth + 1)}`).join(',\n')}\n${indent}]`;
	}
	if (value && typeof value === 'object') {
		return `{\n${Object.entries(value).map(([key, item]) => `${child}${JSON.stringify(key)}: ${pythonValue(item, depth + 1)}`).join(',\n')}\n${indent}}`;
	}
	if (value === true) return 'True';
	if (value === false) return 'False';
	if (value === null) return 'None';
	return JSON.stringify(value);
}

function pythonExample(operation: PreviewOperation, input: SdkExampleInput): string {
	const job = pythonValue(source(input));
	if (operation === 'count') {
		return `from yampdf import repeat, save\n\nsource = ${job}\npdf = repeat(count=${input.count}, source=source)\nsave(pdf, 'output.pdf')`;
	}
	if (operation === 'data') {
		return `from yampdf import repeat, save\n\ndata = ${pythonValue(dataValue(input.dataJson))}\npdf = repeat(\n    data=data,\n    template=lambda item, index: {\n        'html': f'<main>{item.get("name", index)}</main>',\n        'styles': [{'type': ${JSON.stringify(input.styleType ?? 'css')}, 'content': ${JSON.stringify(input.css)}}],\n        'size': ${JSON.stringify(input.size)},\n    },\n)\nsave(pdf, 'output.pdf')`;
	}
	return `from yampdf import render, save\n\npdf = render(${job})\nsave(pdf, 'output.pdf')`;
}

function cString(value: string): string {
	return JSON.stringify(value);
}

export function browserJob(operation: PreviewOperation, input: SdkExampleInput): Record<string, unknown> {
	if (operation === 'count') {
		return { contractVersion: 0, operation: 'repeat', ...source(input), repeat: { count: input.count } };
	}
	if (operation === 'data') {
		const documents = dataValue(input.dataJson).map((item, index) => ({
			contractVersion: 0,
			operation: 'render',
			html: `<main>${typeof item === 'object' && item && 'name' in item ? String((item as { name: unknown }).name) : index}</main>`,
			styles: [{ type: input.styleType ?? 'css', content: input.css }],
			size: input.size,
		}));
		return { contractVersion: 0, operation: 'renderBatch', documents };
	}
	return { contractVersion: 0, operation: 'render', ...source(input) };
}

function browserExample(operation: PreviewOperation, input: SdkExampleInput): string {
	const job = JSON.stringify(browserJob(operation, input), null, 2);
	return `const job = ${job};
const response = await fetch('/api/render', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(job),
});
if (!response.ok) throw new Error(await response.text());
const pdfUrl = URL.createObjectURL(await response.blob());
window.open(pdfUrl, '_blank', 'noopener');`;
}

function cJob(operation: PreviewOperation, input: SdkExampleInput): string {
	if (operation === 'count') {
		return JSON.stringify({ contractVersion: 0, operation: 'repeat', ...source(input), repeat: { count: input.count } });
	}
	if (operation === 'data') {
		const docs = dataValue(input.dataJson).map((item, index) => ({
			contractVersion: 0,
			operation: 'render',
			html: `<main>${typeof item === 'object' && item && 'name' in item ? String((item as { name: unknown }).name) : index}</main>`,
			styles: [{ type: input.styleType ?? 'css', content: input.css }],
			size: input.size,
		}));
		return JSON.stringify({ contractVersion: 0, operation: 'renderBatch', documents: docs });
	}
	return JSON.stringify({ contractVersion: 0, operation: 'render', ...source(input) });
}

export function cExampleFromJson(job: string): string {
	return `#include <stdio.h>\n#include "yampdf.h"\n\nint main(void) {\n  const char *job = ${cString(job)};\n  uint8_t *pdf = NULL;\n  size_t pdf_len = 0;\n  char *diagnostic = NULL;\n\n  int32_t result = yampdf_render_json(job, NULL, &pdf, &pdf_len, &diagnostic);\n  if (result != YAMPDF_OK) {\n    fprintf(stderr, "%s\\n", diagnostic);\n    yampdf_free((uint8_t *)diagnostic, 0);\n    return 1;\n  }\n\n  FILE *out = fopen("output.pdf", "wb");\n  fwrite(pdf, 1, pdf_len, out);\n  fclose(out);\n  yampdf_free(pdf, pdf_len);\n  return 0;\n}`;
}

function cExample(operation: PreviewOperation, input: SdkExampleInput): string {
	return cExampleFromJson(cJob(operation, input));
}

export function sdkExample(language: SdkLanguage, operation: PreviewOperation, input: SdkExampleInput): string {
	switch (language) {
		case 'php': return phpExample(operation, input);
		case 'python': return pythonExample(operation, input);
		case 'c': return cExample(operation, input);
		case 'web-ts': return browserExample(operation, input);
		case 'js': case 'ts': return tsExample(operation, input);
	}
}
