#!/usr/bin/env node
// YamPdf S0 spike — private worker transport candidate (NOT production).
// One job per process invocation: reads a JSON job from stdin, renders via
// pinned headless-shell CDP, writes raw PDF bytes to stdout. No daemon, no
// service, no CLI install: the host SDK spawns this file with its runtime.
// Diagnostics go to stderr ONLY — stdout is the binary channel.
// Job: { "htmlPath": "/abs/path.html", "preferCssPageSize": true, "js": false }
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.YAMPDF_CHROME ?? join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');

const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const job = JSON.parse(Buffer.concat(chunks).toString('utf8'));
if (!job.htmlPath || !existsSync(job.htmlPath)) { console.error('RESOURCE_MISSING: htmlPath'); process.exit(3); }

const profileDir = mkdtempSync(join(tmpdir(), 'yampdf-worker-'));
// Inside a container the OS sandbox cannot initialize (no user namespaces);
// the container itself is the isolation boundary. This is a documented,
// conditional exception — NOT a way to hide failures on the host (policy §3).
const inContainer = existsSync('/.dockerenv');
let proc;
try {
  proc = spawn(CHROME, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`,
    '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--disable-component-update', '--disable-sync', '--metrics-recording-only',
    '--password-store=basic', '--use-mock-keychain',
    ...(inContainer ? ['--no-sandbox', '--disable-dev-shm-usage'] : []),
    'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = '';
    const t = setTimeout(() => reject(new Error('RENDER_TIMEOUT: devtools url')), 20000);
    proc.stderr.on('data', (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); resolve(m[1]); } });
    proc.on('exit', (c) => { clearTimeout(t); reject(new Error(`ENGINE_UNAVAILABLE: exit ${c}`)); });
  });
  const version = await (await fetch(`http://127.0.0.1:${new URL(wsUrl).port}/json/version`)).json();
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  let id = 0; const pending = new Map();
  ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const i = ++id; pending.set(i, { resolve, reject });
    ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }));
    setTimeout(() => { if (pending.has(i)) { pending.delete(i); reject(new Error(`RENDER_TIMEOUT: ${method}`)); } }, 30000);
  });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, sessionId);
  if (!job.js) await send('Emulation.setScriptExecutionDisabled', { value: true }, sessionId);
  await send('Page.navigate', { url: `file://${job.htmlPath}` }, sessionId);
  await new Promise((r) => setTimeout(r, 300));
  await send('Emulation.setEmulatedMedia', { media: 'print' }, sessionId);
  const { data } = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: job.preferCssPageSize !== false, transferMode: 'ReturnAsBase64' }, sessionId);
  ws.close();
  process.stdout.write(Buffer.from(data, 'base64'));
} catch (e) {
  console.error(String(e.message ?? e));
  process.exitCode = 1;
} finally {
  proc?.kill('SIGKILL');
  rmSync(profileDir, { recursive: true, force: true });
}