// YamPdf save (roadmap S4) — explicit binary write. Never overwrites by
// default (IO_ERROR); overwrite:true is opt-in. Atomic when possible: write a
// temp file in the SAME directory, then rename over the target.
import { writeFileSync, renameSync, rmSync, existsSync, mkdtempSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { YamPdfError } from '../contract/index.ts';

export interface SaveOptions {
	/** Opt-in replacement of an existing file (default: refuse). */
	overwrite?: boolean;
}

/** Write PDF bytes to an explicit path; returns the resolved path written. */
export function save(pdf: Buffer, path: string, opts: SaveOptions = {}): string {
	if (!Buffer.isBuffer(pdf) || pdf.length === 0) throw new YamPdfError('INVALID_INPUT', 'save', 'save requires non-empty PDF bytes');
	if (typeof path !== 'string' || path.length === 0) throw new YamPdfError('INVALID_INPUT', 'save', 'save requires an explicit path');
	const target = resolve(path);
	if (existsSync(target) && !opts.overwrite) {
		throw new YamPdfError('IO_ERROR', 'save', `refusing to overwrite existing file (pass overwrite:true): ${target}`);
	}
	const dir = dirname(target);
	if (!existsSync(dir)) throw new YamPdfError('RESOURCE_MISSING', 'save', `directory does not exist: ${dir}`);
	let staging: string | null = null;
	try {
		staging = mkdtempSync(join(dir, '.yampdf-save-'));
		const tmp = join(staging, 'out.pdf');
		writeFileSync(tmp, pdf);
		renameSync(tmp, target); // same filesystem -> atomic replace
		return target;
	} catch (e) {
		throw new YamPdfError('IO_ERROR', 'save', `write failed: ${String((e as Error).message ?? e).slice(0, 200)}`);
	} finally {
		if (staging) rmSync(staging, { recursive: true, force: true });
	}
}