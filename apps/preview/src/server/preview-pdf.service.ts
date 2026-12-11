import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { nativeInspect } from '../../../../tools/scripts/rust/native.helper.ts';

/** Use the native inspector with a file owned by this request. */
export function inspectPreviewPdf(pdf: Uint8Array): ReturnType<typeof nativeInspect> {
	const cache = join(import.meta.dir, '../../../../.cache/yampdf');
	mkdirSync(cache, { recursive: true });
	const dir = mkdtempSync(join(cache, 'preview-inspect-'));
	try {
		const path = join(dir, 'session.pdf');
		writeFileSync(path, pdf);
		return nativeInspect(path);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}
