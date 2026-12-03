#!/usr/bin/env node
// YamPdf S0 spike — minimal vertical render prototype (NOT production code).
// Real path: SCSS -> Dart Sass -> HTML+CSS -> Chrome CDP Page.printToPDF -> PDF bytes.
// Engine: pinned chrome-headless-shell (Chrome for Testing) fetched by
// scripts/fetch-engine.sh with SHA-256 verification — NEVER the host's desktop
// Chrome, which pops keyring/password dialogs under WSL. Headless shell has no
// UI and no keyring integration. JS enabled ONLY for the trusted invoice fixture.
// Cleanup guaranteed: browser process tree killed on success/error/timeout.
//
// Usage: node spike/render.mjs [--out DIR]
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outIdx = process.argv.indexOf('--out');
const outDir = outIdx > -1 ? process.argv[outIdx + 1] : join(root, '.cache/yampdf/spike');
mkdirSync(outDir, { recursive: true });

const DEFAULT_ENGINE = join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');
const CHROME = process.env.YAMPDF_CHROME ?? DEFAULT_ENGINE;
const SASS = process.env.YAMPDF_SASS ?? join(root, 'scripts/sass-docker.sh');
if (!existsSync(CHROME)) {
  console.error(`engine not found: ${CHROME}\nrun: ./scripts/fetch-engine.sh`);
  process.exit(2);
}

function compileScss() {
  // Real preprocessor, never hand-interpreted CSS. The compiled CSS is a
  // generated artifact: it goes to the cache, never into the repo.
  const css = execFileSync(SASS, ['--no-source-map', join(root, 'spike/fixtures/label.scss')], { encoding: 'utf8' });
  const cssPath = join(outDir, 'label.css');
  writeFileSync(cssPath, css);
  // Stage HTML next to the compiled CSS so the relative link resolves.
  const html = readFileSync(join(root, 'spike/fixtures/label.html'), 'utf8');
  writeFileSync(join(outDir, 'label.html'), html);
  return cssPath;
}

async function getJson(url) {
  const res = await fetch(url);
  return res.json();
}

class Cdp {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); } }, 30000);
    });
  }
}

async function launchChrome(profileDir) {
  const args = [
    '--headless', '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,
    '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update',
    '--disable-sync', '--metrics-recording-only',
    '--password-store=basic', '--use-mock-keychain',
    '--disable-features=Translate,OptimizationHints',
    'about:blank',
  ];
  const proc = spawn(CHROME, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const t = setTimeout(() => reject(new Error('chrome devtools url timeout')), 20000);
    proc.stderr.on('data', (d) => {
      buf += d.toString();
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(t); resolve(m[1]); }
    });
    proc.on('exit', (c) => { clearTimeout(t); reject(new Error(`chrome exited early: ${c}`)); });
  });
  return { proc, wsUrl };
}

async function renderOne(cdp, { htmlPath, sizeMm, preferCssPageSize, js }) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  // Session-scoped send: reuse Cdp with sessionId injection.
  const send = (method, params = {}) => {
    const id = ++cdp.id;
    return new Promise((resolve, reject) => {
      cdp.pending.set(id, { resolve, reject });
      cdp.ws.send(JSON.stringify({ id, method, params, sessionId }));
      setTimeout(() => { if (cdp.pending.has(id)) { cdp.pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); } }, 30000);
    });
  };
  await send('Page.enable');
  if (!js) await send('Emulation.setScriptExecutionDisabled', { value: true });
  await send('Page.navigate', { url: `file://${htmlPath}` });
  await new Promise((r) => setTimeout(r, 350)); // load+fonts settle (spike-grade; production waits on lifecycle events)
  await send('Emulation.setEmulatedMedia', { media: 'print' });
  const params = { printBackground: true, transferMode: 'ReturnAsBase64' };
  if (preferCssPageSize) params.preferCSSPageSize = true;
  else { params.paperWidth = sizeMm[0] / 25.4; params.paperHeight = sizeMm[1] / 25.4; params.marginTop = 0; params.marginBottom = 0; params.marginLeft = 0; params.marginRight = 0; }
  const { data } = await send('Page.printToPDF', params);
  await cdp.send('Target.closeTarget', { targetId });
  return Buffer.from(data, 'base64');
}

async function main() {
  compileScss();
  const profileDir = mkdtempSync(join(tmpdir(), 'yampdf-s0-'));
  let chrome;
  try {
    chrome = await launchChrome(profileDir);
    const targets = await getJson(`http://127.0.0.1:${new URL(chrome.wsUrl).port}/json/version`);
    const ws = new WebSocket(targets.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
    const cdp = new Cdp(ws);

    const t0 = performance.now();
    const label = await renderOne(cdp, { htmlPath: join(outDir, 'label.html'), sizeMm: [100, 50], preferCssPageSize: true, js: false });
    const t1 = performance.now();
    writeFileSync(join(outDir, 'label.pdf'), label);

    const invoice = await renderOne(cdp, { htmlPath: join(root, 'spike/fixtures/invoice.html'), preferCssPageSize: true, js: true });
    const t2 = performance.now();
    writeFileSync(join(outDir, 'invoice.pdf'), invoice);

    ws.close();
    console.log(JSON.stringify({
      outDir,
      label: { bytes: label.length, ms: Math.round(t1 - t0) },
      invoice: { bytes: invoice.length, ms: Math.round(t2 - t1) },
    }, null, 2));
  } finally {
    if (chrome?.proc) { chrome.proc.kill('SIGKILL'); }
    rmSync(profileDir, { recursive: true, force: true });
  }
}

main().catch((e) => { console.error(e); process.exit(1); });