// YamPdf qpdf ORACLE helper (r-6d636c78-S3) — test-time measurement ONLY.
// The product's PDF operations live in the Rust core (lopdf); this helper is
// the independent judge for parity gates: real qpdf in the ONE toolbox image.
// It is NOT product code and is never imported by bindings or the preview.
// Same staging/mount/retry semantics the retired TS backend proved (S3).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
// Worktree repos live under another checkout's .cache; mount that top root at
// the same absolute path so external input paths stay visible in-container.
const TOP = ROOT.includes('/.cache/') ? ROOT.slice(0, ROOT.indexOf('/.cache/')) : ROOT;
const TOP_MOUNT = TOP !== ROOT ? ['-v', `${TOP}:${TOP}`] : [];
const DOCKER = '/usr/bin/docker';
const IMAGE = 'yampdf-toolbox';
const PT_PER_MM = 72 / 25.4;

const user = (): string => `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`;

interface Staged { dir: string; mount: string[]; map: (p: string) => string }
function stage(): Staged {
	const dir = mkdtempSync(join(ROOT, '.cache/yampdf/qpdf-oracle-'));
	return {
		dir,
		mount: ['-v', `${dir}:/pdf`],
		map: (p: string) => p.startsWith(dir) ? p.replace(dir, '/pdf') : p.startsWith(ROOT) ? p.replace(ROOT, '/work') : p.startsWith(TOP) ? p : p,
	};
}

function stageExternal(st: Staged, p: string, name: string): string {
	if (!existsSync(p)) throw new Error(`oracle input not found: ${p}`);
	if (p.startsWith(st.dir)) return p;
	const target = join(st.dir, name);
	writeFileSync(target, readFileSync(p));
	return target;
}

function run(st: Staged, args: string[]): string {
	// status 0 = clean; 3 = qpdf WARNING but valid output. Transient daemon
	// failures get a bounded retry; real qpdf errors are final.
	let lastDetail = '';
	for (let attempt = 0; attempt < 3; attempt++) {
		const r = spawnSync(DOCKER, ['run', '--rm', '--user', user(), '-v', `${ROOT}:/work`, ...TOP_MOUNT, ...st.mount, '-w', '/work', IMAGE, 'qpdf', ...args.map((a) => st.map(a))], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
		if (r.status === 0 || r.status === 3) return r.stdout ?? '';
		lastDetail = (r.stderr || r.stdout || (r.error ? String(r.error) : '') || (r.signal ? `killed by ${r.signal}` : '') || `qpdf failed (status=${r.status})`).split('\n').slice(0, 3).join(' ').slice(0, 300);
		const transient = r.status === 125 || r.signal != null || /daemon|connection|cannot connect|error during connect|killed by/i.test(lastDetail);
		if (!transient) break;
	}
	throw new Error(`qpdf oracle failed: ${lastDetail}`);
}

export interface InspectResult {
	pages: number;
	boxesMm: { w: number; h: number }[];
	encrypted: boolean;
}

/** Independent qpdf measurement: page count, mm boxes, encryption. */
export function qpdfInspect(pdf: Buffer | string): InspectResult {
	const st = stage();
	try {
		const input = Buffer.isBuffer(pdf) ? (() => { const p = join(st.dir, 'in.pdf'); writeFileSync(p, pdf); return p; })() : stageExternal(st, pdf, 'in.pdf');
		const out = run(st, ['--json', st.map(input)]);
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

/** qpdf merge of the same inputs — the oracle the Rust merge is judged by. */
export function qpdfMerge(inputs: (Buffer | string)[]): Buffer {
	if (inputs.length === 0) throw new Error('qpdf oracle merge requires at least one input');
	const st = stage();
	try {
		const paths = inputs.map((b, i) => {
			if (Buffer.isBuffer(b)) { const p = join(st.dir, `in-${i}.pdf`); writeFileSync(p, b); return p; }
			return stageExternal(st, b, `in-${i}.pdf`);
		});
		const out = join(st.dir, 'merged.pdf');
		run(st, ['--empty', '--pages', ...paths, '--', out]);
		return readFileSync(out);
	} finally { rmSync(st.dir, { recursive: true, force: true }); }
}
