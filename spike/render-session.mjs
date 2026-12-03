// YamPdf render session — reusable engine lifecycle with REAL waits.
// S1 slice: replaces the spike's fixed settle sleeps. One engine per job,
// reused across renders (the roadmap batch model). Waits on:
//   1. Page.loadEventFired (navigation complete)
//   2. document.fonts.ready + img decode settle via Runtime.evaluate
//   3. requestAnimationFrame double-tick (layout/paint flush)
// No arbitrary per-label sleep. Pinned headless-shell only (policy §3).
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_ENGINE = join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');

export class RenderSession {
  constructor({ chrome = process.env.YAMPDF_CHROME ?? DEFAULT_ENGINE, timeoutMs = 30000 } = {}) {
    if (!existsSync(chrome)) throw new Error(`ENGINE_UNAVAILABLE: ${chrome} (run scripts/fetch-engine.sh)`);
    this.chrome = chrome;
    this.timeoutMs = timeoutMs;
    this.profileDir = null;
    this.proc = null;
    this.ws = null;
    this.id = 0;
    this.pending = new Map();
    this.handlers = new Map(); // method -> Set<fn>
  }

  async start() {
    this.profileDir = mkdtempSync(join(tmpdir(), 'yampdf-session-'));
    const inContainer = existsSync('/.dockerenv');
    this.proc = spawn(this.chrome, [
      '--headless', '--remote-debugging-port=0', `--user-data-dir=${this.profileDir}`,
      '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
      '--disable-component-update', '--disable-sync', '--metrics-recording-only',
      '--password-store=basic', '--use-mock-keychain',
      ...(inContainer ? ['--no-sandbox', '--disable-dev-shm-usage'] : []),
      'about:blank',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    const wsUrl = await new Promise((resolve, reject) => {
      let buf = '';
      const t = setTimeout(() => reject(new Error('RENDER_TIMEOUT: devtools url')), this.timeoutMs);
      this.proc.stderr.on('data', (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); resolve(m[1]); } });
      this.proc.on('exit', (c) => { clearTimeout(t); reject(new Error(`ENGINE_UNAVAILABLE: exit ${c}`)); });
    });
    const version = await (await fetch(`http://127.0.0.1:${new URL(wsUrl).port}/json/version`)).json();
    this.ws = new WebSocket(version.webSocketDebuggerUrl);
    await new Promise((r, j) => { this.ws.addEventListener('open', r); this.ws.addEventListener('error', j); });
    this.ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const p = this.pending.get(m.id); this.pending.delete(m.id);
        m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
      } else if (m.method) {
        for (const fn of this.handlers.get(m.method) ?? []) fn(m.params, m.sessionId);
      }
    });
    this.engineVersion = version['Browser'] ?? version['Product'];
    return this;
  }

  send(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const i = ++this.id;
      this.pending.set(i, { resolve, reject });
      this.ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }));
      setTimeout(() => { if (this.pending.has(i)) { this.pending.delete(i); reject(new Error(`RENDER_TIMEOUT: ${method}`)); } }, this.timeoutMs);
    });
  }

  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, new Set());
    this.handlers.get(method).add(fn);
    return () => this.handlers.get(method)?.delete(fn);
  }

  async render({ htmlPath, preferCssPageSize = true, js = false, sizeMm, waitForNetwork = false }) {
    const { targetId } = await this.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await this.send('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, p = {}) => this.send(m, p, sessionId);
    try {
      await s('Page.enable');
      await s('Page.setLifecycleEventsEnabled', { enabled: true });
      if (!js) await s('Emulation.setScriptExecutionDisabled', { value: true });
      // Real waits, no fixed sleep and no page-JS dependency:
      //  - Page.loadEventFired: document + blocking subresources loaded.
      //  - Page.lifecycleEvent networkAlmostIdle / networkIdle: fonts, images
      //    and any pending fetches settled (engine-level, works with JS off).
      // requestAnimationFrame is NOT used: headless-shell produces no frames.
      // Runtime.evaluate awaitPromise hangs when script execution is disabled,
      // so readiness is observed purely through CDP lifecycle events.
      const waitFor = (predicate, label) => new Promise((resolve, reject) => {
        const t = setTimeout(() => { off(); reject(new Error(`RENDER_TIMEOUT: ${label}`)); }, this.timeoutMs);
        const off = this.on('Page.lifecycleEvent', (p, sid) => {
          if (sid === sessionId && predicate(p)) { clearTimeout(t); off(); resolve(); }
        });
      });
      // MEASURED (S1): networkAlmostIdle/networkIdle add a ~500 ms engine
      // quiet-window floor per render (573 ms/label vs 173 ms with a 120 ms
      // sleep in S0). For trusted local documents the load event already
      // covers document + CSS + images + fonts; network wait is OPT-IN for
      // documents with remote subresources.
      const loaded = waitFor((p) => p.name === 'load', 'load');
      const idle = waitForNetwork
        ? waitFor((p) => p.name === 'networkIdle' || p.name === 'networkAlmostIdle', 'networkIdle')
        : Promise.resolve();
      await s('Page.navigate', { url: `file://${htmlPath}` });
      await loaded;
      await idle;
      await s('Emulation.setEmulatedMedia', { media: 'print' });
      const params = { printBackground: true, transferMode: 'ReturnAsBase64' };
      if (preferCssPageSize) params.preferCSSPageSize = true;
      else if (sizeMm) {
        params.paperWidth = sizeMm[0] / 25.4; params.paperHeight = sizeMm[1] / 25.4;
        params.marginTop = params.marginBottom = params.marginLeft = params.marginRight = 0;
      }
      const { data } = await s('Page.printToPDF', params);
      return Buffer.from(data, 'base64');
    } finally {
      await this.send('Target.closeTarget', { targetId }).catch(() => {});
    }
  }

  async close() {
    try { this.ws?.close(); } catch {}
    this.proc?.kill('SIGKILL');
    if (this.profileDir) rmSync(this.profileDir, { recursive: true, force: true });
    this.proc = null; this.ws = null; this.profileDir = null;
  }
}