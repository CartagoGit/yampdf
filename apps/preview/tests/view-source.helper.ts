import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const APP_ROOT = join(import.meta.dir, '..');
const COMPONENT_ROOT = join(APP_ROOT, 'src/client/components');
const COMPONENT_ORDER = [
	'editor.component.tsx',
	'data-workspace.component.tsx',
	'pdf-viewer.component.tsx',
	'template-workspace.component.tsx',
	'modal-actions.component.tsx',
	'footer-status.component.tsx',
	'viewer-progress.component.tsx',
];

export function readPreviewViewSource(): string {
	const components = COMPONENT_ORDER.map((name) => readFileSync(join(COMPONENT_ROOT, name), 'utf8'));
	return [readFileSync(join(APP_ROOT, 'public/index.html'), 'utf8'), ...components].join('\n');
}
