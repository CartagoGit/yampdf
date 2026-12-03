#!/usr/bin/env bun
// YamPdf TS/JS consumption smoke (Bun and Node) via the private worker.
// NOT production: no npm package. Demonstrates import + call + real PDF bytes.
// Tools convention §3.1 (TS + Bun).
// Run: bun tools/scripts/spike/smoke-js.script.ts  |  node --experimental-strip-types …
import { spawnSync } from 'node:child_process';
import { writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const html = join(root, '.cache/yampdf/spike/label.html');
if (!existsSync(html)) { console.error('run render.script.ts first'); process.exit(2); }

const isBun = typeof (globalThis as { Bun?: unknown }).Bun !== 'undefined';
const runtime = isBun ? `bun ${(globalThis as { Bun: { version: string } }).Bun.version}` : `node ${process.version}`;
const worker = join(root, 'tools/scripts/spike/worker.script.ts');
// Bun runs TS natively; Node >=22.6 needs --experimental-strip-types.
const [exe, args] = isBun || process.execPath.endsWith('bun')
	? ['bun', [worker]]
	: [process.execPath, ['--experimental-strip-types', worker]];
const t0 = performance.now();
const r = spawnSync(exe, args, {
	input: JSON.stringify({ htmlPath: html, preferCssPageSize: true, js: false }),
	timeout: 60000,
});
const ms = Math.round(performance.now() - t0);
if (r.status !== 0 || !r.stdout?.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
	console.error(`worker failed (${r.status}): ${r.stderr}`);
	process.exit(1);
}
const out = join(root, `.cache/yampdf/spike/${isBun ? 'bun' : 'node'}-smoke.pdf`);
writeFileSync(out, r.stdout);
console.log(JSON.stringify({ ok: true, bytes: r.stdout.length, ms, out, runtime }));