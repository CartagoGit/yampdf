// YamPdf compose (roadmap S4) — imposition of source pages onto physical
// sheets. Pure PDF operation: pypdf inside the ONE toolbox image, NO HTML
// engine. Row-major shelf layout, explicit gap/margin, NO implicit scaling:
// a page larger than the usable sheet area is OVERFLOW, never resized.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { YamPdfError, lengthToMm, formatToMm, type RenderJob } from '../contract/index.ts';
import { packageHome, cacheDir } from '../paths.helper.ts';

const ROOT = packageHome();
const TOP = ROOT.includes('/.cache/') ? ROOT.slice(0, ROOT.indexOf('/.cache/')) : ROOT;
const TOP_MOUNT = TOP !== ROOT ? ['-v', `${TOP}:${TOP}`] : [];
const DOCKER = '/usr/bin/docker';
const IMAGE = 'yampdf-toolbox';
const PT_PER_MM = 72 / 25.4;

export interface ComposeOptions {
	/** Physical sheet: named format ('A4', 'A3', …) or [width, height] lengths. */
	sheet: string | [string, string];
	/** Outer sheet margin (default '0mm'). */
	margin?: string;
	/** Separation between placed pages (default '0mm'). */
	gap?: string;
}

export interface ComposeResult {
	pdf: Buffer;
	sheets: number;
	placements: { input: number; page: number; sheet: number; xPt: number; yPt: number }[];
}

function toPt(v: string | [string, string]): [number, number] | number {
	if (Array.isArray(v)) return [lengthToMm(v[0]) * PT_PER_MM, lengthToMm(v[1]) * PT_PER_MM];
	const mm = formatToMm(v as RenderJob['size']);
	if (mm) return [mm[0] * PT_PER_MM, mm[1] * PT_PER_MM];
	return lengthToMm(v) * PT_PER_MM;
}

/** Impose pages of the input PDFs onto sheets (row-major, top-left origin).
 * Never scales; OVERFLOW when a page exceeds the usable sheet area. */
export function compose(inputs: (Buffer | string)[], opts: ComposeOptions, op = 'compose'): ComposeResult {
	if (inputs.length === 0) throw new YamPdfError('INVALID_INPUT', op, 'compose requires at least one input');
	const sheetPt = toPt(opts.sheet);
	if (!Array.isArray(sheetPt)) throw new YamPdfError('INVALID_INPUT', op, 'compose sheet needs two dimensions (named format or [w,h])');
	const marginPt = toPt(opts.margin ?? '0mm') as number;
	const gapPt = toPt(opts.gap ?? '0mm') as number;
	const dir = mkdtempSync(join(cacheDir(), 'compose-'));
	try {
		// Stage EVERYTHING (inputs + the impose helper) into the mounted dir:
		// absolute host paths are invisible to the daemon, and in nested
		// container setups /work paths must not leak into inner mounts.
		const paths = inputs.map((b, i) => {
			const p = join(dir, `in-${i}.pdf`);
			if (Buffer.isBuffer(b)) { writeFileSync(p, b); return p; }
			if (!existsSync(b)) throw new YamPdfError('RESOURCE_MISSING', op, `pdf not found: ${b}`);
			writeFileSync(p, readFileSync(b));
			return p;
		});
		writeFileSync(join(dir, 'impose.py'), readFileSync(join(ROOT, 'tools/scripts/pdf/impose.script.py')));
		const out = join(dir, 'composed.pdf');
		const args = ['run', '--rm', '--user', `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`,
			'-v', `${dir}:/pdf`, '-w', '/pdf', IMAGE,
			'python3', '/pdf/impose.py',
			String(sheetPt[0]), String(sheetPt[1]), String(marginPt), String(gapPt), '/pdf/composed.pdf',
			...paths.map((p) => p.replace(dir, '/pdf'))];
		let lastDetail = '';
		for (let attempt = 0; attempt < 3; attempt++) {
			const r = spawnSync(DOCKER, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
			if (r.status === 0) {
				const meta = JSON.parse(r.stdout) as { sheets: number; placements: { input: string; page: number; sheet: number; xPt: number; yPt: number }[] };
				return {
					pdf: readFileSync(out),
					sheets: meta.sheets,
					placements: meta.placements.map((p) => ({ ...p, input: paths.indexOf(p.input.startsWith('/pdf') ? p.input.replace('/pdf', dir) : p.input) })),
				};
			}
			lastDetail = (r.stderr || r.stdout || (r.error ? String(r.error) : '') || (r.signal ? `killed by ${r.signal}` : '') || `impose failed (status=${r.status})`).split('\n').slice(0, 3).join(' ').slice(0, 300);
			if (r.status === 3) throw new YamPdfError('OVERFLOW', op, lastDetail);
			if (r.status === 2) throw new YamPdfError('INVALID_INPUT', op, lastDetail);
			if (r.status === 4) throw new YamPdfError('PDF_INVALID', op, lastDetail);
			const transient = r.status === 125 || r.signal != null || /daemon|connection|cannot connect|error during connect|killed by/i.test(lastDetail);
			if (!transient) break;
		}
		throw new YamPdfError('IO_ERROR', op, lastDetail);
	} finally { rmSync(dir, { recursive: true, force: true }); }
}