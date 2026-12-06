import {
	browserJob,
	cExampleFromJson,
	dataValue,
	phpArray,
	sdkExample,
	type PreviewOperation,
	type SdkExampleInput,
	type SdkLanguage,
} from './sdk-examples.ui.ts';

export type SdkSourceMode = 'inline' | 'files';
export type SdkFileLanguage = SdkLanguage | 'html' | 'css' | 'scss' | 'sass' | 'json';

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
}

const ENTRYPOINTS: Record<SdkLanguage, string> = {
	ts: 'index.ts',
	js: 'index.mjs',
	'web-ts': 'browser.ts',
	php: 'index.php',
	python: 'main.py',
	c: 'main.c',
};

const SETUP_COMMANDS: Record<SdkLanguage, string[]> = {
	ts: ['npm install yampdf'],
	js: ['npm install yampdf'],
	'web-ts': ['Your backend exposes POST /api/render and calls YamPdf there.'],
	php: ['composer require yampdf/yampdf'],
	python: ['pip install yampdf'],
	c: ['Make yampdf.h and libyampdf available to the compiler.'],
};

function entrypointFile(language: SdkLanguage, content: string): SdkSourceFile {
	return { path: ENTRYPOINTS[language], language, content };
}

function styleExtension(input: SdkExampleInput): 'css' | 'scss' | 'sass' {
	return input.styleType === 'scss' || input.styleType === 'sass' ? input.styleType : 'css';
}

function externalDocument(
	input: SdkExampleInput,
	baseDir: string,
): { htmlFile: string; styles: { type: 'css' | 'scss' | 'sass'; file: string }[]; baseDir: string; size: string | [string, string] } {
	const extension = styleExtension(input);
	return {
		htmlFile: 'template.html',
		styles: [{ type: extension, file: `styles.${extension}` }],
		baseDir,
		size: input.size,
	};
}

function tsExternalExample(operation: PreviewOperation, input: SdkExampleInput): string {
	const styleType = styleExtension(input);
	const styleFile = `styles.${styleType}`;
	if (operation === 'data') {
		return `import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { repeat, save } from 'yampdf';

const baseDir = fileURLToPath(new URL('.', import.meta.url));
const template = await readFile(new URL('./template.html', import.meta.url), 'utf8');
const data = JSON.parse(await readFile(new URL('./data.json', import.meta.url), 'utf8'));
const pdf = await repeat({
  repeat: {
    data,
    template: (item, index) => {
      const name = item && typeof item === 'object' && 'name' in item ? String(item.name) : String(index);
      return {
        html: template.replaceAll('{{name}}', name).replaceAll('{{index}}', String(index)),
        styles: [{ type: ${JSON.stringify(styleType)}, file: ${JSON.stringify(styleFile)} }],
        baseDir,
        size: ${JSON.stringify(input.size)},
      };
    },
  },
});
save(pdf, './output.pdf');`;
	}
	const action = operation === 'count' ? 'repeat, save' : 'render, save';
	const call = operation === 'count'
		? `repeat({ repeat: { count: ${input.count}, ...source } })`
		: 'render(source)';
	return `import { fileURLToPath } from 'node:url';
import { ${action} } from 'yampdf';

const baseDir = fileURLToPath(new URL('.', import.meta.url));
const source = {
  htmlFile: 'template.html',
  styles: [{ type: ${JSON.stringify(styleType)}, file: ${JSON.stringify(styleFile)} }],
  baseDir,
  size: ${JSON.stringify(input.size)},
};
const pdf = ${call};
save(pdf, './output.pdf');`;
}

function phpExternalExample(operation: PreviewOperation, input: SdkExampleInput): string {
	const styleType = styleExtension(input);
	const styleFile = `styles.${styleType}`;
	if (operation === 'data') {
		return `<?php
require __DIR__ . '/vendor/autoload.php';

use function YamPdf\\repeat;
use function YamPdf\\save;

$data = json_decode(file_get_contents(__DIR__ . '/data.json'), true, 512, JSON_THROW_ON_ERROR);
$template = file_get_contents(__DIR__ . '/template.html');
$pdf = repeat([
  'data' => $data,
  'template' => static function ($item, $index) use ($template): array {
    $name = is_array($item) && array_key_exists('name', $item) ? (string) $item['name'] : (string) $index;
    return [
      'html' => str_replace(['{{name}}', '{{index}}'], [$name, (string) $index], $template),
      'styles' => [['type' => ${JSON.stringify(styleType)}, 'file' => ${JSON.stringify(styleFile)}]],
      'baseDir' => __DIR__,
      'size' => ${phpArray(input.size)},
    ];
  },
]);
save($pdf, __DIR__ . '/output.pdf');`;
	}
	const action = operation === 'count' ? 'repeat' : 'render';
	const call = operation === 'count'
		? `repeat(['count' => ${input.count}, 'source' => $source])`
		: 'render($source)';
	return `<?php
require __DIR__ . '/vendor/autoload.php';

use function YamPdf\\${action};
use function YamPdf\\save;

$source = [
  'htmlFile' => 'template.html',
  'styles' => [['type' => ${JSON.stringify(styleType)}, 'file' => ${JSON.stringify(styleFile)}]],
  'baseDir' => __DIR__,
  'size' => ${phpArray(input.size)},
];
$pdf = ${call};
save($pdf, __DIR__ . '/output.pdf');`;
}

function pythonExternalExample(operation: PreviewOperation, input: SdkExampleInput): string {
	const styleType = styleExtension(input);
	const styleFile = `styles.${styleType}`;
	if (operation === 'data') {
		return `import json
from pathlib import Path
from yampdf import repeat, save

base_dir = Path(__file__).resolve().parent
data = json.loads((base_dir / 'data.json').read_text())
template = (base_dir / 'template.html').read_text()

def document(item, index):
    name = str(item.get('name', index)) if isinstance(item, dict) else str(index)
    return {
        'html': template.replace('{{name}}', name).replace('{{index}}', str(index)),
        'styles': [{'type': ${JSON.stringify(styleType)}, 'file': ${JSON.stringify(styleFile)}}],
        'baseDir': str(base_dir),
        'size': ${JSON.stringify(input.size)},
    }

pdf = repeat(data=data, template=document)
save(pdf, 'output.pdf')`;
	}
	const action = operation === 'count' ? 'repeat' : 'render';
	const call = operation === 'count'
		? `repeat(count=${input.count}, source=source)`
		: 'render(source)';
	return `from pathlib import Path
from yampdf import ${action}, save

base_dir = Path(__file__).resolve().parent
source = {
    'htmlFile': 'template.html',
    'styles': [{'type': ${JSON.stringify(styleType)}, 'file': ${JSON.stringify(styleFile)}}],
    'baseDir': str(base_dir),
    'size': ${JSON.stringify(input.size)},
}
pdf = ${call}
save(pdf, 'output.pdf')`;
}

function itemName(item: unknown, index: number): string {
	return typeof item === 'object' && item && 'name' in item
		? String((item as { name: unknown }).name)
		: String(index);
}

function cExternalJob(operation: PreviewOperation, input: SdkExampleInput): { job: string; documents: SdkSourceFile[] } {
	const extension = styleExtension(input);
	const source = externalDocument(input, '.');
	if (operation === 'data') {
		const data = dataValue(input.dataJson);
		const documents = data.map((item, index): SdkSourceFile => ({
			path: `items/item-${index + 1}.html`,
			language: 'html',
			content: input.html
				.replaceAll('{{name}}', itemName(item, index))
				.replaceAll('{{index}}', String(index)),
		}));
		const job = {
			contractVersion: 0,
			operation: 'renderBatch',
			documents: documents.map((document) => ({
				contractVersion: 0,
				operation: 'render',
				htmlFile: document.path,
				styles: [{ type: extension, file: `styles.${extension}` }],
				baseDir: '.',
				size: input.size,
			})),
		};
		return { job: JSON.stringify(job), documents };
	}
	const job = operation === 'count'
		? { contractVersion: 0, operation: 'repeat', ...source, repeat: { count: input.count } }
		: { contractVersion: 0, operation: 'render', ...source };
	return { job: JSON.stringify(job), documents: [] };
}

function externalFiles(
	language: SdkLanguage,
	operation: PreviewOperation,
	input: SdkExampleInput,
): SdkSourceFile[] {
	if (language === 'web-ts') {
		const job = browserJob(operation, input);
		const content = `const jobResponse = await fetch(new URL('./job.json', import.meta.url));
const job = await jobResponse.json();
const response = await fetch('/api/render', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(job),
});
if (!response.ok) throw new Error(await response.text());
const pdfUrl = URL.createObjectURL(await response.blob());
window.open(pdfUrl, '_blank', 'noopener');`;
		return [
			entrypointFile(language, content),
			{ path: 'job.json', language: 'json', content: `${JSON.stringify(job, null, 2)}\n` },
		];
	}
	const extension = styleExtension(input);
	const files: SdkSourceFile[] = [{
		path: 'template.html',
		language: 'html',
		content: input.html,
	}, {
		path: `styles.${extension}`,
		language: extension,
		content: input.css,
	}];
	if (operation === 'data') {
		const data = JSON.stringify(dataValue(input.dataJson), null, 2);
		files.push({ path: 'data.json', language: 'json', content: `${data}\n` });
	}
	let content: string;
	switch (language) {
		case 'php': content = phpExternalExample(operation, input); break;
		case 'python': content = pythonExternalExample(operation, input); break;
		case 'c': {
			const generated = cExternalJob(operation, input);
			files.push(...generated.documents);
			content = cExampleFromJson(generated.job);
			break;
		}
		default: content = tsExternalExample(operation, input);
	}
	return [entrypointFile(language, content), ...files];
}

export function sdkSourceSet(
	language: SdkLanguage,
	operation: PreviewOperation,
	input: SdkExampleInput,
	mode: SdkSourceMode,
): SdkSourceSet {
	if (mode === 'inline') {
		const file = entrypointFile(language, sdkExample(language, operation, input));
		return {
			language,
			mode,
			entrypoint: file.path,
			setup: [...SETUP_COMMANDS[language]],
			files: [file],
		};
	}
	const files = externalFiles(language, operation, input);
	return {
		language,
		mode,
		entrypoint: files[0]!.path,
		setup: [...SETUP_COMMANDS[language]],
		files,
	};
}
