import { readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const APP_ROOT = join(import.meta.dir, '..');
const COMPONENT_ROOT = join(APP_ROOT, 'src/client/components');
const STYLE_ROOT = join(APP_ROOT, 'src/client/styles');
const SHARED_SHELL = ['app-header.component.tsx', 'preferences.component.tsx', 'app-panel.component.tsx', 'app-action.component.tsx'];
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
	return [readFileSync(join(APP_ROOT, 'public/index.html'), 'utf8'), ...components, ...SHARED_SHELL.map((name) => readFileSync(join(APP_ROOT, '../../libs/app-shell', name), 'utf8'))].join('\n');
}

export function readPreviewStyleEntry(): string {
	return readFileSync(join(STYLE_ROOT, 'style.scss'), 'utf8');
}

export function readPreviewStyleSource(): string {
	const seen = new Set<string>();
	const sources: string[] = [];
	function readModule(path: string): void {
		if (seen.has(path)) return;
		seen.add(path);
		const source = readFileSync(path, 'utf8');
		for (const match of source.matchAll(/@use '([^']+)'(?: as [\w-]+)?;/gu)) {
			const module = match[1]!;
			readModule(join(dirname(path), dirname(module), `_${basename(module)}.scss`));
		}
		sources.push(source);
	}
	readModule(join(STYLE_ROOT, 'style.scss'));
	return sources.join('\n');
}
