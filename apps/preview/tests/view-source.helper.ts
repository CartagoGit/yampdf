import { readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const APP_ROOT = join(import.meta.dir, '..');
const COMPONENT_ROOT = join(APP_ROOT, 'src/client/components');
const STYLE_ROOT = join(APP_ROOT, 'src/client/styles');
const COMPONENT_ORDER = [
	'app-shell.component.tsx',
	'editor.component.tsx',
	'data-workspace.component.tsx',
	'pdf-viewer.component.tsx',
	'template-workspace.component.tsx',
	'summary-workspace.component.tsx',
	'modal-actions.component.tsx',
	'footer-status.component.tsx',
	'viewer-progress.component.tsx',
];

export function readPreviewViewSource(): string {
	const components = COMPONENT_ORDER.map((name) => readFileSync(join(COMPONENT_ROOT, name), 'utf8'));
	return [readFileSync(join(APP_ROOT, 'public/index.html'), 'utf8'), ...components].join('\n');
}

export function readPreviewStyleEntry(): string {
	return readFileSync(join(STYLE_ROOT, 'style.scss'), 'utf8');
}

export function readPreviewStyleSource(): string {
	const modules = [...readPreviewStyleEntry().matchAll(/@use '([^']+)';/gu)].map((match) => match[1]!);
	return modules.map((modulePath) => {
		const moduleDirectory = dirname(modulePath);
		const moduleFile = `_${basename(modulePath)}.scss`;
		return readFileSync(join(STYLE_ROOT, moduleDirectory, moduleFile), 'utf8');
	}).join('\n');
}
