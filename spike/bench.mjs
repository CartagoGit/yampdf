#!/usr/bin/env node
// YamPdf S1 benchmark — batch economics with REAL lifecycle waits (no sleeps).
// One RenderSession per job (engine reuse), measuring wall time and peak RSS
// of the engine process tree; optional direct-CLI cold baseline; cleanup assert.
// Usage: node spike/bench.mjs [--counts 1,100,1000] [--direct N]
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RenderSession, DEFAULT_ENGINE } from './render-session.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, '.cache/yampdf/bench');
mkdirSync(outDir, { recursive: true });
const CHROME = process.env.YAMPDF_CHROME ?? DEFAULT_ENGINE;

const countsArg = process.argv.indexOf('--counts');
const counts = (countsArg > -1 ? process.argv[countsArg + 1] : '1,100').split(',').map(Number);
const directArg = process.argv.indexOf('--direct');
const directCount = directArg > -1 ? Number(process.argv[directArg + 1]) : 3;

function treeRssKb(pid) {
  const out = spawnSync('bash', ['-c', `
    pids=${pid}
    frontier=${pid}
    while [ -n "$frontier" ]; do
      kids=$(pgrep -P "$(echo $frontier | tr ' ' ',')" 2>/dev/null | tr '\\n' ' ')
      frontier="$kids"
      [ -n "$kids" ] && pids="$pids $kids"
    done
    ps -o rss= -p $(echo $pids | tr ' ' ',') 2>/dev/null | awk '{s+=$1} END {print s+0}'
  `], { encoding: 'utf8' });
  return Number(out.stdout.trim()) || 0;
}

async function batch(count, htmlPath) {
  const session = await new RenderSession({ chrome: CHROME }).start();
  let peakRss = 0, bytes = 0;
  const t0 = performance.now();
  let ms;
  try {
    for (let i = 0; i < count; i++) {
      bytes += (await session.render({ htmlPath, js: false })).length;
      if (i % 10 === 0 || i === count - 1) peakRss = Math.max(peakRss, treeRssKb(session.proc.pid));
    }
    ms = performance.now() - t0;
  } finally {
    await session.close();
  }
  return { count, ms: Math.round(ms), perLabelMs: +(ms / count).toFixed(1), peakRssKb: peakRss, totalBytes: bytes };
}

async function directCli(count, htmlPath) {
  const results = [];
  for (let i = 0; i < count; i++) {
    const profileDir = mkdtempSync(join(tmpdir(), 'yampdf-direct-'));
    const out = join(outDir, `direct-${i}.pdf`);
    const t0 = performance.now();
    const r = spawnSync(CHROME, ['--headless', `--user-data-dir=${profileDir}`, '--no-first-run',
      '--disable-background-networking', '--disable-component-update', '--disable-sync',
      '--password-store=basic', '--use-mock-keychain',
      `--print-to-pdf=${out}`, '--no-pdf-header-footer', `file://${htmlPath}`], { timeout: 30000 });
    results.push(Math.round(performance.now() - t0));
    rmSync(profileDir, { recursive: true, force: true });
    if (r.status !== 0) throw new Error(`direct chrome failed: ${r.status}`);
  }
  return { count, perLabelMsSamples: results, medianMs: results.slice().sort((a, b) => a - b)[Math.floor(results.length / 2)] };
}

function orphanCheck() {
  const out = spawnSync('bash', ['-c', `pgrep -af 'chrome-headless-shell.*yampdf-' | grep -v pgrep || true`], { encoding: 'utf8' });
  return out.stdout.trim();
}

async function main() {
  const css = execFileSync(join(root, 'scripts/sass-docker.sh'), ['--no-source-map', join(root, 'spike/fixtures/label.scss')], { encoding: 'utf8' });
  writeFileSync(join(outDir, 'label.css'), css);
  writeFileSync(join(outDir, 'label.html'), readFileSync(join(root, 'spike/fixtures/label.html')));
  const htmlPath = join(outDir, 'label.html');

  const report = { engine: 'chrome-headless-shell (pinned)', waits: 'lifecycle load+networkIdle (S1, no page-JS)', chromeVersion: execFileSync(CHROME, ['--version'], { encoding: 'utf8' }).trim(), date: new Date().toISOString(), batches: [], direct: null };
  for (const c of counts) report.batches.push(await batch(c, htmlPath));
  if (directCount > 0) report.direct = await directCli(directCount, htmlPath);
  await new Promise((r) => setTimeout(r, 500));
  report.orphans = orphanCheck();
  report.cleanupPass = report.orphans === '';
  writeFileSync(join(outDir, 'bench-report-s1.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (!report.cleanupPass) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });