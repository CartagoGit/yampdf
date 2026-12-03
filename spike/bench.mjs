#!/usr/bin/env node
// YamPdf S0 spike — batch benchmark: 1 / 100 / 1000 labels with ONE reused
// engine per job (the roadmap's batch economics hypothesis), measuring wall
// time and peak RSS of the whole process tree. Also compares a cold direct
// Chromium CLI print per label (the "call Chromium yourself" baseline).
// Cleanup assertion: zero orphan chrome processes afterwards.
// Usage: node spike/bench.mjs [--counts 1,100] [--direct N]
import { spawn, execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, '.cache/yampdf/bench');
mkdirSync(outDir, { recursive: true });
// Pinned CfT headless-shell — NEVER the host desktop Chrome (WSL keyring dialogs).
const CHROME = process.env.YAMPDF_CHROME ?? join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');

const countsArg = process.argv.indexOf('--counts');
const counts = (countsArg > -1 ? process.argv[countsArg + 1] : '1,100').split(',').map(Number);
const directArg = process.argv.indexOf('--direct');
const directCount = directArg > -1 ? Number(process.argv[directArg + 1]) : 3;

function treeRssKb(pid) {
  // Sum RSS of the engine process tree only (children via pgrep -P, recursive).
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

async function launch(profileDir) {
  const proc = spawn(CHROME, [
    '--headless', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`,
    '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--disable-component-update', '--disable-sync', '--metrics-recording-only',
    '--password-store=basic', '--use-mock-keychain', 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const t = setTimeout(() => reject(new Error('devtools url timeout')), 20000);
    proc.stderr.on('data', (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); resolve(m[1]); } });
    proc.on('exit', (c) => { clearTimeout(t); reject(new Error(`chrome exit ${c}`)); });
  });
  const version = await (await fetch(`http://127.0.0.1:${new URL(wsUrl).port}/json/version`)).json();
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  let id = 0; const pending = new Map();
  ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const i = ++id; pending.set(i, { resolve, reject });
    ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }));
    setTimeout(() => { if (pending.has(i)) { pending.delete(i); reject(new Error(`timeout ${method}`)); } }, 30000);
  });
  return { proc, ws, send };
}

async function renderLabel(send, htmlPath) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, sessionId);
  await send('Emulation.setScriptExecutionDisabled', { value: true }, sessionId);
  await send('Page.navigate', { url: `file://${htmlPath}` }, sessionId);
  await new Promise((r) => setTimeout(r, 120)); // spike settle; production waits lifecycle
  await send('Emulation.setEmulatedMedia', { media: 'print' }, sessionId);
  const { data } = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, transferMode: 'ReturnAsBase64' }, sessionId);
  await send('Target.closeTarget', { targetId });
  return Buffer.from(data, 'base64').length;
}

async function batch(count, htmlPath) {
  const profileDir = mkdtempSync(join(tmpdir(), 'yampdf-bench-'));
  const engine = await launch(profileDir);
  let peakRss = 0, bytes = 0;
  const t0 = performance.now();
  try {
    for (let i = 0; i < count; i++) {
      bytes += await renderLabel(engine.send, htmlPath);
      if (i % 10 === 0 || i === count - 1) peakRss = Math.max(peakRss, treeRssKb(engine.proc.pid));
    }
  } finally {
    const ms = performance.now() - t0;
    engine.ws.close(); engine.proc.kill('SIGKILL');
    rmSync(profileDir, { recursive: true, force: true });
    return { count, ms: Math.round(ms), perLabelMs: +(ms / count).toFixed(1), peakRssKb: peakRss, totalBytes: bytes };
  }
}

async function directCli(count, htmlPath) {
  // Baseline: what a consumer does today — one full Chromium CLI per PDF.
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
  return { count, perLabelMsSamples: results, medianMs: results.sort((a, b) => a - b)[Math.floor(results.length / 2)] };
}

function orphanCheck() {
  const out = spawnSync('bash', ['-c', `pgrep -af 'chrome.*yampdf-(bench|direct|s0)' | grep -v pgrep || true`], { encoding: 'utf8' });
  return out.stdout.trim();
}

async function main() {
  const css = execFileSync(join(root, 'scripts/sass-docker.sh'), ['--no-source-map', join(root, 'spike/fixtures/label.scss')], { encoding: 'utf8' });
  writeFileSync(join(outDir, 'label.css'), css);
  writeFileSync(join(outDir, 'label.html'), readFileSync(join(root, 'spike/fixtures/label.html')));
  const htmlPath = join(outDir, 'label.html');

  const report = { chrome: execFileSync(CHROME, ['--version'], { encoding: 'utf8' }).trim(), date: new Date().toISOString(), batches: [], direct: null };
  for (const c of counts) report.batches.push(await batch(c, htmlPath));
  report.direct = await directCli(directCount, htmlPath);
  await new Promise((r) => setTimeout(r, 500));
  report.orphans = orphanCheck();
  report.cleanupPass = report.orphans === '';
  writeFileSync(join(outDir, 'bench-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (!report.cleanupPass) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });