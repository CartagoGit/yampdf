#!/usr/bin/env bun
// YamPdf pure-PDF merge via qpdf (toolbox), NO browser started.
// Concats label.pdf + invoice.pdf + label.pdf; mixed sizes keep source boxes.
// Tools convention §3.1 (TS + Bun).
// Usage: bun tools/scripts/spike/merge.script.ts   (after render.script.ts)
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const spikeDir = join(root, '.cache/yampdf/spike');
const out = join(spikeDir, 'merged.pdf');
const user = `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`;
const docker = ['/usr/bin/docker', ['run', '--rm', '--user', user, '-v', `${root}:/work`, '-w', '/work', 'yampdf-toolbox']] as const;

const r = spawnSync(docker[0], [...docker[1],
	'qpdf', '--empty', '--pages',
	'/work/.cache/yampdf/spike/label.pdf',
	'/work/.cache/yampdf/spike/invoice.pdf',
	'/work/.cache/yampdf/spike/label.pdf',
	'--', '/work/.cache/yampdf/spike/merged.pdf'], { encoding: 'utf8' });
if (r.status !== 0) { console.error(r.stderr || r.stdout); process.exit(1); }

// Independent dimension check with qpdf --json (no Chromium, no render lib).
const j = spawnSync(docker[0], [...docker[1], 'qpdf', '--json', '/work/.cache/yampdf/spike/merged.pdf'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
if (j.status !== 0 && j.status !== 3) { console.error('qpdf --json failed'); process.exit(1); }
const data = JSON.parse(j.stdout) as { pages: { object: string }[]; qpdf: [unknown, Record<string, { value?: Record<string, unknown> }>] };
const objs = data.qpdf[1];
const PT_PER_MM = 72 / 25.4;
const boxes = data.pages.map((p) => {
	const v = objs[`obj:${p.object}`]?.value ?? {};
	// qpdf --json: /MediaBox is a plain array of numbers in the object dump.
	const mb = v['/MediaBox'] as number[] | undefined;
	if (!mb) return null;
	return { wMm: +((mb[2]! - mb[0]!) / PT_PER_MM).toFixed(3), hMm: +((mb[3]! - mb[1]!) / PT_PER_MM).toFixed(3) };
});
const report = { out, pages: data.pages.length, boxes, pass: boxes.every((b) => b !== null) };
writeFileSync(join(spikeDir, 'merge-report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
process.exit(report.pass ? 0 : 1);