// YamPdf render session — reusable engine lifecycle with REAL waits (S1).
// Tools convention §3.1: TypeScript + Bun. One engine per job, reused across
// renders (the roadmap batch model). Waits purely on CDP lifecycle events:
//   1. Page.lifecycleEvent "load" (document + blocking subresources)
//   2. Page.lifecycleEvent "networkAlmostIdle"/"networkIdle" (fonts/images settle)
// No fixed per-label sleep, no page-JS dependency. Two dead ends recorded:
// Runtime.evaluate awaitPromise hangs with script execution disabled, and
// requestAnimationFrame never fires in headless-shell (no frames produced).
// Pinned headless-shell only (policy §3) — never the host desktop Chrome.
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
export const DEFAULT_ENGINE = join(root, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell');

type CdpResult = Record<string, unknown>;
interface Pending { resolve: (v: CdpResult) => void; reject: (e: Error) => void }
type EventHandler = (params: Record<string, unknown>, sessionId?: string) => void;

export interface RenderOptions {
	htmlPath: string;
	preferCssPageSize?: boolean;
	js?: boolean;
	sizeMm?: [number, number];
	/** Opt-in network-quiet wait for documents with remote subresources.
	 * MEASURED (S1): networkAlmostIdle/networkIdle add a ~500 ms engine floor
	 * per render; trusted local documents are fully covered by `load`. */
	waitForNetwork?: boolean;
}

export class RenderSession {
	private chrome: string;
	private timeoutMs: number;
	profileDir: string | null = null;
	proc: ChildProcess | null = null;
	private ws: WebSocket | null = null;
	private id = 0;
	private pending = new Map<number, Pending>();
	private handlers = new Map<string, Set<EventHandler>>();
	private reusableTarget: { targetId: string; sessionId: string } | null = null;
	engineVersion = '';

	constructor({ chrome = process.env.YAMPDF_CHROME ?? DEFAULT_ENGINE, timeoutMs = 30000 }: { chrome?: string; timeoutMs?: number } = {}) {
		if (!existsSync(chrome)) throw new Error(`ENGINE_UNAVAILABLE: ${chrome} (run tools/scripts/engine/fetch-engine.script.ts)`);
		this.chrome = chrome;
		this.timeoutMs = timeoutMs;
	}

	async start(): Promise<this> {
		this.profileDir = mkdtempSync(join(tmpdir(), 'yampdf-session-'));
		// The OS sandbox cannot initialize inside a container OR when running
		// as root (GitHub Actions runners); the container/CI job is the
		// isolation boundary (documented exception, never on a normal host
		// user session). YAMPDF_NO_SANDBOX=1 is an explicit operator opt-in.
		const inContainer = existsSync('/.dockerenv');
		const asRoot = process.getuid?.() === 0;
		const noSandbox = inContainer || asRoot || process.env.YAMPDF_NO_SANDBOX === '1';
		this.proc = spawn(this.chrome, [
			'--headless', '--remote-debugging-port=0', `--user-data-dir=${this.profileDir}`,
			'--no-first-run', '--no-default-browser-check', '--disable-background-networking',
			'--disable-component-update', '--disable-sync', '--metrics-recording-only',
			'--password-store=basic', '--use-mock-keychain',
			...(noSandbox ? ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'] : []),
			'about:blank',
		], { stdio: ['ignore', 'pipe', 'pipe'] });
		const proc = this.proc;
		const wsUrl = await new Promise<string>((resolve, reject) => {
			let buf = '';
			const t = setTimeout(() => reject(new Error('RENDER_TIMEOUT: devtools url')), this.timeoutMs);
			proc.stderr?.on('data', (d: Buffer) => {
				buf += d.toString();
				const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
				if (m) { clearTimeout(t); resolve(m[1]!); }
			});
			proc.on('exit', (c, sig) => { clearTimeout(t); reject(new Error(`ENGINE_UNAVAILABLE: exit ${c}${sig ? ` signal ${sig}` : ''}: ${buf.slice(-400)}`)); });
		});
		const version = await (await fetch(`http://127.0.0.1:${new URL(wsUrl).port}/json/version`)).json() as Record<string, string>;
		this.ws = new WebSocket(version.webSocketDebuggerUrl!);
		const ws = this.ws;
		await new Promise<void>((r, j) => { ws.addEventListener('open', () => r()); ws.addEventListener('error', () => j(new Error('ENGINE_UNAVAILABLE: ws'))); });
		ws.addEventListener('message', (ev) => {
			const m = JSON.parse(String(ev.data)) as { id?: number; error?: unknown; result?: CdpResult; method?: string; params?: Record<string, unknown>; sessionId?: string };
			if (m.id && this.pending.has(m.id)) {
				const p = this.pending.get(m.id)!; this.pending.delete(m.id);
				m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result ?? {});
			} else if (m.method) {
				for (const fn of this.handlers.get(m.method) ?? []) fn(m.params ?? {}, m.sessionId);
			}
		});
		this.engineVersion = version.Browser ?? version.Product ?? '';
		return this;
	}

	send(method: string, params: Record<string, unknown> = {}, sessionId?: string): Promise<CdpResult> {
		return new Promise((resolve, reject) => {
			const i = ++this.id;
			this.pending.set(i, { resolve, reject });
			this.ws!.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }));
			setTimeout(() => { if (this.pending.has(i)) { this.pending.delete(i); reject(new Error(`RENDER_TIMEOUT: ${method}`)); } }, this.timeoutMs);
		});
	}

	on(method: string, fn: EventHandler): () => void {
		if (!this.handlers.has(method)) this.handlers.set(method, new Set());
		this.handlers.get(method)!.add(fn);
		return () => { this.handlers.get(method)?.delete(fn); };
	}

	async render({ htmlPath, preferCssPageSize = true, js = false, sizeMm, waitForNetwork = false }: RenderOptions): Promise<Buffer> {
		// Target reuse (v-8c2c694f): one target per session for sequential
		// renders — create/attach/close per label cost ~20-30 ms of the ~50 ms
		// budget. The target is closed in close(); on error it is dropped so
		// the next render starts clean (no state bleed between jobs).
		if (!this.reusableTarget) {
			const { targetId } = await this.send('Target.createTarget', { url: 'about:blank' }) as { targetId: string };
			const { sessionId } = await this.send('Target.attachToTarget', { targetId, flatten: true }) as { sessionId: string };
			this.reusableTarget = { targetId, sessionId };
			await this.send('Page.enable', {}, sessionId);
			await this.send('Page.setLifecycleEventsEnabled', { enabled: true }, sessionId);
		}
		const { targetId, sessionId } = this.reusableTarget;
		const s = (m: string, p: Record<string, unknown> = {}) => this.send(m, p, sessionId);
		try {
			await s('Emulation.setScriptExecutionDisabled', { value: !js });
			const waitFor = (predicate: (p: Record<string, unknown>) => boolean, label: string) => new Promise<void>((resolve, reject) => {
				const off = this.on('Page.lifecycleEvent', (p, sid) => {
					if (sid === sessionId && predicate(p)) { clearTimeout(t); off(); resolve(); }
				});
				const t = setTimeout(() => { off(); reject(new Error(`RENDER_TIMEOUT: ${label}`)); }, this.timeoutMs);
			});
			// MEASURED (S1): networkAlmostIdle/networkIdle add a ~500 ms engine
			// quiet-window floor per render (573 ms/label). For trusted local
			// documents `load` already covers document + CSS + images + fonts;
			// network wait is OPT-IN for remote subresources.
			const loaded = waitFor((p) => p.name === 'load', 'load');
			const idle = waitForNetwork
				? waitFor((p) => p.name === 'networkIdle' || p.name === 'networkAlmostIdle', 'networkIdle')
				: Promise.resolve();
			await s('Page.navigate', { url: `file://${htmlPath}` });
			await loaded;
			await idle;
			await s('Emulation.setEmulatedMedia', { media: 'print' });
			const params: Record<string, unknown> = { printBackground: true, transferMode: 'ReturnAsBase64' };
			if (preferCssPageSize) params.preferCSSPageSize = true;
			else if (sizeMm) {
				params.paperWidth = sizeMm[0] / 25.4; params.paperHeight = sizeMm[1] / 25.4;
				params.marginTop = params.marginBottom = params.marginLeft = params.marginRight = 0;
			}
			const { data } = await s('Page.printToPDF', params) as { data: string };
			return Buffer.from(data, 'base64');
		} catch (e) {
			// Drop the reused target on any failure: the next render starts clean.
			await this.send('Target.closeTarget', { targetId }).catch(() => {});
			this.reusableTarget = null;
			throw e;
		}
	}

	async close(): Promise<void> {
		if (this.reusableTarget) {
			await this.send('Target.closeTarget', { targetId: this.reusableTarget.targetId }).catch(() => {});
			this.reusableTarget = null;
		}
		try { this.ws?.close(); } catch { /* already closed */ }
		this.proc?.kill('SIGKILL');
		if (this.profileDir) rmSync(this.profileDir, { recursive: true, force: true });
		this.proc = null; this.ws = null; this.profileDir = null;
	}
}