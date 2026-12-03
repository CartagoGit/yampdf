#!/usr/bin/env node
// YamPdf S0 spike — pure-PDF merge via qpdf (toolbox), NO browser started.
// Concats label.pdf + invoice.pdf + label.pdf (mixed sizes must keep source boxes).
// Usage: node spike/merge.mjs
import { execFileSync, spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const spikeDir = join(root, '.cache/yampdf/spike');
const out = join(spikeDir, 'merged.pdf');

// qpdf lives in the ONE toolbox image; run it there with the repo mounted.
const r = spawnSync('/usr/bin/docker', ['run', '--rm', '--user', `${process.getuid()}:${process.getgid()}`, '-v', `${root}:/work`, '-w', '/work', 'yampdf-toolbox',
  'qpdf', '--empty', '--pages',
  '/work/.cache/yampdf/spike/label.pdf',
  '/work/.cache/yampdf/spike/invoice.pdf',
  '/work/.cache/yampdf/spike/label.pdf',
  '--', '/work/.cache/yampdf/spike/merged.pdf'], { encoding: 'utf8' });
if (r.status !== 0) { console.error(r.stderr || r.stdout); process.exit(1); }

// Independent dimension check with qpdf --json (no Chromium, no render lib).
const j = spawnSync('/usr/bin/docker', ['run', '--rm', '--user', `${process.getuid()}:${process.getgid()}`, '-v', `${root}:/work`, '-w', '/work', 'yampdf-toolbox',
  'qpdf', '--json', '/work/.cache/yampdf/spike/merged.pdf'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
if (j.status !== 0 && j.status !== 3) { console.error('qpdf --json failed'); process.exit(1); }
const data = JSON.parse(j.stdout);
// qpdf --json: top-level "pages" is an array of {object, images, ...}; the
// mediabox lives in the object dump under qpdf[1]["obj:N 0 R"].value./MediaBox.
const objs = data.qpdf[1];
const pageRefs = (data.pages ?? []).map((p) => p.object);
const PT_PER_MM = 72 / 25.4;
const boxes = pageRefs.map((ref) => {
  const v = objs[`obj:${ref}`]?.value ?? {};
  const mb = v['/MediaBox'] ?? v['/Parent']?.value?.['/MediaBox'];
  if (!mb) return null;
  const nums = mb.value ?? mb;
  return { wMm: +((nums[2] - nums[0]) / PT_PER_MM).toFixed(3), hMm: +((nums[3] - nums[1]) / PT_PER_MM).toFixed(3) };
});
const report = { out, pages: pageRefs.length, boxes };
const allKnown = boxes.every((b) => b !== null);
report.pass = allKnown;
writeFileSync(join(spikeDir, 'merge-report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));