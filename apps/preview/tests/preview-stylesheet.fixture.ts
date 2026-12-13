import { readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const previewStylesheetRevision = '--preview-test-stylesheet-revision';

export function capturePreviewStylesheet() {
	const path = join(import.meta.dir, '../src/client/styles/style.scss');
	const { atime, mtime } = statSync(path);
	const original = readFileSync(path);
	return {
		change(): string {
			const revision = `test-${crypto.randomUUID()}`;
			const rule = Buffer.from(`\n:root { ${previewStylesheetRevision}: ${revision}; }\n`);
			writeFileSync(path, Buffer.concat([original, rule]));
			return revision;
		},
		restore(): void {
			writeFileSync(path, original);
			utimesSync(path, atime, mtime);
		},
	};
}
