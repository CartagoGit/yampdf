// YamPdf PDF backend (roadmap S3) — structural operations via qpdf in the ONE
// toolbox image. NO browser is ever started here (contract: pure PDF ops do
// not need an HTML engine). Mixed page sizes keep their source boxes; split
// ranges are 1-based public indexing; inspect reports real dimensions.
// Signatures: modifying a PDF invalidates signatures — documented warning.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { YamPdfError } from '../contract/index.ts';
import { packageHome, cacheDir } from '../paths.helper.ts';

const ROOT = packageHome();
// Worktree repos live under another checkout's .cache; mount that top root at
// the same absolute path so external input paths stay visible in-container.
const TOP = ROOT.includes('/.cache/') ? ROOT.slice(0, ROOT.indexOf('/.cache/')) : ROOT;
const TOP_MOUNT = TOP !== ROOT ? ['-v', `${TOP}:${TOP}`] : [];
const DOCKER = '/usr/bin/docker';
const IMAGE = 'yampdf-toolbox';
const PT_PER_MM = 72 / 25.4;

function user(): string { return `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`; }

interface Staged { dir: string; mount: string[]; map: (p: string) => string }
function stage(): Staged {
	const dir = mkdtempSync(join(cacheDir(), 'pdf-'));
	return {
		dir,
		mount: ['-v', `${dir}:/pdf`],
		// External paths are only visible in the container when they live under
		// the repo root (mounted /work); anything else must be staged first.
		map: (p: string) => p.startsWith(dir) ? p.replace(dir, '/pdf') : p.startsWith(ROOT) ? p.replace(ROOT, '/work') : p.startsWith(TOP) ? p : p,
	};
}

/** Copy an external file into the staging dir so the container can see it at
 * a known mount; only paths already inside the staging dir pass through. */
function stageExternal(st: Staged, p: string, name: string, op: string): string {
	if (!existsSync(p)) throw new YamPdfError('RESOURCE_MISSING', op, `pdf not found: ${p}`);
	if (p.startsWith(st.dir)) return p;
	const target = join(st.dir, name);
	writeFileSync(target, readFileSync(p));
	return target;
}

function run(st: Staged, args: string[], op: string): string {
	// One container per qpdf invocation; transient daemon failures (seen under
	// concurrent test load) get a bounded retry — a real qpdf error does NOT
	// (status 2/3 with a diagnostic is final, never silently retried away).
	let lastDetail = '';
	for (let attempt = 0; attempt < 3; attempt++) {
		const r = spawnSync(DOCKER, ['run', '--rm', '--user', user(), '-v', `${ROOT}:/work`, ...TOP_MOUNT, ...st.mount, '-w', '/work', IMAGE, 'qpdf', ...args.map((a) => st.map(a))], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
		// status 0 = clean; status 3 = qpdf WARNING (e.g. repaired xref) but the
		// operation succeeded — the output is valid. Warnings go to stderr and
		// must not fail the op; status 2 (errors) is final below.
		if (r.status === 0 || r.status === 3) return r.stdout ?? '';
		lastDetail = (r.stderr || r.stdout || (r.error ? String(r.error) : '') || (r.signal ? `killed by ${r.signal}` : '') || `qpdf failed (status=${r.status})`).split('\n').slice(0, 3).join(' ').slice(0, 300);
		const transient = r.status === 125 || r.signal != null || /daemon|connection|cannot connect|error during connect|killed by/i.test(lastDetail);
		if (!transient) break;
	}
	throw new YamPdfError(/not a PDF|invalid/i.test(lastDetail) ? 'PDF_INVALID' : 'IO_ERROR', op, lastDetail);
}

export interface InspectResult {
	pages: number;
	boxesMm: { w: number; h: number }[];
	encrypted: boolean;
}

/** Inspect real page count, dimensions (mm) and encryption — no engine. */
export function inspect(pdf: Buffer | string, op = 'inspect'): InspectResult {
	const st = stage();
	try {
		// External inputs are ALWAYS staged into the mounted dir: an absolute
		// host path outside ROOT is invisible to the daemon (and in nested
		// container setups /work paths must not leak into inner mounts).
		const input = Buffer.isBuffer(pdf) ? (() => { const p = join(st.dir, 'in.pdf'); writeFileSync(p, pdf); return p; })() : stageExternal(st, pdf, 'in.pdf', op);
		const out = run(st, ['--json', st.map(input)], op);
		const data = JSON.parse(out) as { pages: { object: string }[]; qpdf: [unknown, Record<string, { value?: Record<string, unknown> }>]; encrypt?: { encrypted?: boolean } };
		const objs = data.qpdf[1];
		const boxesMm = data.pages.map((p) => {
			const v = objs[`obj:${p.object}`]?.value ?? {};
			const mb = v['/MediaBox'] as number[] | undefined;
			if (!mb) return { w: 0, h: 0 };
			return { w: +((mb[2]! - mb[0]!) / PT_PER_MM).toFixed(3), h: +((mb[3]! - mb[1]!) / PT_PER_MM).toFixed(3) };
		});
		return { pages: data.pages.length, boxesMm, encrypted: data.encrypt?.encrypted === true };
	} finally { rmSync(st.dir, { recursive: true, force: true }); }
}

/** Concatenate PDFs in order; mixed sizes preserve source MediaBoxes. */
export function merge(inputs: (Buffer | string)[], op = 'merge'): Buffer {
	if (inputs.length === 0) throw new YamPdfError('INVALID_INPUT', op, 'merge requires at least one input');
	const st = stage();
	try {
		const paths = inputs.map((b, i) => {
			if (Buffer.isBuffer(b)) { const p = join(st.dir, `in-${i}.pdf`); writeFileSync(p, b); return p; }
			return stageExternal(st, b, `in-${i}.pdf`, op);
		});
		const out = join(st.dir, 'merged.pdf');
		run(st, ['--empty', '--pages', ...paths, '--', out], op);
		return readFileSync(out);
	} finally { rmSync(st.dir, { recursive: true, force: true }); }
}

/** Split by explicit 1-based ranges (e.g. '1-3', '4', '5-'); returns PDFs. */
export function split(pdf: Buffer | string, ranges: string[], op = 'split'): Buffer[] {
	if (ranges.length === 0) throw new YamPdfError('INVALID_INPUT', op, 'split requires at least one range');
	for (const r of ranges) {
		if (!/^\d+(-\d+)?$/u.test(r) && !/^\d+-$/u.test(r)) throw new YamPdfError('INVALID_INPUT', op, `bad 1-based range: ${r}`);
	}
	const st = stage();
	try {
		const input = Buffer.isBuffer(pdf) ? (() => { const p = join(st.dir, 'in.pdf'); writeFileSync(p, pdf); return p; })() : stageExternal(st, pdf, 'in.pdf', op);
		const info = inspect(pdf, op);
		const outs: Buffer[] = [];
		for (let i = 0; i < ranges.length; i++) {
			const r = ranges[i]!;
			const [a, b] = r.split('-');
			const from = Number(a);
			// qpdf treats a bare 'N' as N-to-end; a single page must be 'N-N'.
			const to = b === '' ? info.pages : (b === undefined ? from : Number(b));
			if (from < 1 || to > info.pages || from > to) throw new YamPdfError('INVALID_INPUT', op, `range out of bounds: ${r} (pages=${info.pages})`);
			const out = join(st.dir, `split-${i}.pdf`);
			run(st, ['--empty', '--pages', st.map(input), `${from}-${to}`, '--', out], op);
			outs.push(readFileSync(out));
		}
		return outs;
	} finally { rmSync(st.dir, { recursive: true, force: true }); }
}