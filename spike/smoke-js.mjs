// YamPdf S0 spike — TS/JS consumption smoke (Node and Bun) via private worker.
// NOT production: no npm package. Demonstrates import + call + real PDF bytes.
// Run: node spike/smoke-js.mjs   |   bun spike/smoke-js.mjs
import { spawnSync } from 'node:child_process';
import { writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = join(root, '.cache/yampdf/spike/label.html');
if (!existsSync(html)) { console.error('run node spike/render.mjs first'); process.exit(2); }

const runtime = typeof Bun !== 'undefined' ? `bun ${Bun.version}` : `node ${process.version}`;
const t0 = performance.now();
const r = spawnSync(process.execPath, [join(root, 'spike/worker.mjs')], {
  input: JSON.stringify({ htmlPath: html, preferCssPageSize: true, js: false }),
  timeout: 60000,
});
const ms = Math.round(performance.now() - t0);
if (r.status !== 0 || !r.stdout?.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
  console.error(`worker failed (${r.status}): ${r.stderr}`);
  process.exit(1);
}
const out = join(root, `.cache/yampdf/spike/${typeof Bun !== 'undefined' ? 'bun' : 'node'}-smoke.pdf`);
writeFileSync(out, r.stdout);
console.log(JSON.stringify({ ok: true, bytes: r.stdout.length, ms, out, runtime }));