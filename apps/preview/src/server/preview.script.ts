#!/usr/bin/env bun
// YamPdf preview inspector server — explicitly launched local tool,
// localhost ONLY, no resident process by default. Renders through the Rust
// core via bun:ffi, measurements from the core inspect (lopdf, no Docker), saves
// explicitly (no overwrite by default). Business data (HTML/PDF) stays in
// memory only — never persisted automatically (product doc).
// Tools convention §3.1 (TS + Bun). Launch: bun run preview
// (builds the native core on demand — single deployable command).
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync, existsSync, renameSync, mkdirSync, watch, type FSWatcher } from 'node:fs';
import { compileAsync } from 'sass';
import { nativeExecute, nativeInspect, NativeError, ensureNative } from '../../../../tools/scripts/rust/native.helper.ts';
// Engine status comes from the native engine-manager bin.
import { nativeEngineStatus } from '../../../../tools/scripts/rust/native.helper.ts';
// The core's save, through the public binding: the preview demonstrates the
// same API a consumer uses, and keeps no second save implementation.
import { save as coreSave } from '../../../../bindings/ts/src/index.ts';
import {
	executeServerProjection,
	ProjectionRuntimeError,
	validateServerProjectionSource,
	type ServerProjectionRequest,
} from './projection-runtime.service.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const SERVER_PROJECTION_RUNTIMES = new Set<ServerProjectionRequest['runtime']>(['server-ts', 'server-js', 'server-php', 'server-python']);

function serverProjectionRuntime(value: unknown): ServerProjectionRequest['runtime'] | null {
	return typeof value === 'string' && SERVER_PROJECTION_RUNTIMES.has(value as ServerProjectionRequest['runtime'])
		? value as ServerProjectionRequest['runtime']
		: null;
}

/**
 * The routes that CHANGE state: they render a document, run a projection or
 * write a file. They are declared ONCE, with the operation each one reports,
 * so the guard is a single decision and a route added later is in the set, or
 * visibly not in it.
 */
const STATE_CHANGING_ROUTES = new Map<string, string>([
	['/api/render', 'render'],
	['/api/preview', 'preview'],
	['/api/session/commit', 'session.commit'],
	['/api/templates/export', 'templates.export'],
	['/api/save', 'save'],
	['/api/projection', 'projection'],
	['/api/projection/validate', 'projection'],
]);

/**
 * A request the preview refuses. The shape is the one the caller already
 * knows: a code, an operation and a message, with no sensitive data.
 */
class PreviewRequestError extends Error {
	constructor(readonly diagnostic: { code: string; operation: string; message: string }) {
		super(`[${diagnostic.code}] ${diagnostic.operation}: ${diagnostic.message}`);
	}
}

/**
 * The authorities the preview answers to. The server binds 127.0.0.1, but
 * the user may type `localhost` or `[::1]` in the browser, and those name
 * the SAME address — the Host header then carries the loopback name the
 * user typed, and the check must accept it.
 */
function ownHosts(port: number): string[] {
	return ['127.0.0.1', 'localhost', '[::1]'].map((host) => `${host}:${port}`);
}

/**
 * The guard.
 *
 * The Host header is checked against the address the server actually bound
 * to, and the check applies to EVERY route. In Bun.serve the request URL is
 * rebuilt FROM the Host header, so a check against `url.origin` compares the
 * caller against ITSELF: a rebound name (`Host: attacker.test`) agrees with
 * its own Origin and passes by construction. The Host check is what closes
 * that hole, and it closes the read side too — a rebound GET must not be
 * able to take the rendered PDF either.
 *
 * The Origin header is checked against the same address when it is present,
 * and a state-changing route REFUSES a request that carries none: every
 * browser sends Origin on a POST, so a missing Origin is not the preview's
 * own request.
 */
function assertTrustedRequest(req: Request, hosts: string[], operation: string, needsOrigin: boolean): void {
	const host = req.headers.get('host');
	if (host === null || !hosts.includes(host)) {
		throw new PreviewRequestError({ code: 'INVALID_ORIGIN', operation, message: 'the request must address the preview itself' });
	}
	const origin = req.headers.get('origin');
	if (needsOrigin && origin === null) {
		throw new PreviewRequestError({ code: 'INVALID_ORIGIN', operation, message: 'a state-changing request must carry its origin' });
	}
	if (origin !== null && !hosts.includes(origin.replace(/^https?:\/\//, ''))) {
		throw new PreviewRequestError({ code: 'INVALID_ORIGIN', operation, message: 'the request must come from the local preview origin' });
	}
}

export interface PreviewServer {
	port: number;
	url: string;
	stop(): void;
}

interface SessionGeneration {
	byteLength: number;
	sourceByteLength: number;
	renderDurationMs: number;
	sourceRenderCount: number;
	finalPageCount: number;
	publicationId: string;
}

/** Last rendered PDF, in memory only (explicit save required to persist). */
interface Session {
	revision: number;
	pdf: Buffer | null;
	info: { pages: number; boxesMm: { w: number; h: number }[]; encrypted: boolean } | null;
	job: Record<string, unknown> | null;
	generation: SessionGeneration | null;
}
interface StagedSession {
	pdf: Buffer;
	info: NonNullable<Session['info']>;
	job: Record<string, unknown>;
	renderDurationMs: number;
	createdAt: number;
}

export async function createPreviewServer(opts: { port?: number } = {}): Promise<PreviewServer> {
	ensureNative(); // build the Rust core on demand (single deployable command)
	const session: Session = { revision: 0, pdf: null, info: null, job: null, generation: null };
	const stagedSessions = new Map<string, StagedSession>();
	let latestStagedToken: string | null = null;
	const ROOT = join(HERE, '../../../..');
	const APP_ROOT = join(HERE, '../..');

	async function buildClientAssets(): Promise<{ appJs: ArrayBuffer; styleCss: string }> {
		const bundle = await Bun.build({
			entrypoints: [join(HERE, '../client/app.ui.tsx')],
			target: 'browser',
			format: 'esm',
			jsx: {
				factory: 'h',
				fragment: 'Fragment',
				runtime: 'automatic',
				importSource: 'preact',
			},
			minify: false,
		});
		if (!bundle.success) throw new Error(`UI build failed: ${bundle.logs.join('; ')}`);
		const style = await compileAsync(join(HERE, '../client/styles/style.scss'), { style: 'expanded' });
		return { appJs: await bundle.outputs[0]!.arrayBuffer(), styleCss: style.css };
	}

	let clientAssets = await buildClientAssets();
	const liveClients = new Set<ReadableStreamDefaultController<Uint8Array>>();
	const liveEncoder = new TextEncoder();
	let reloadTimer: ReturnType<typeof setTimeout> | null = null;
	let rebuildQueue = Promise.resolve();
	const watchers: FSWatcher[] = [];

	function notifyLiveClients(message: 'reload' | 'rebuild-error'): void {
		const frame = liveEncoder.encode(`data: ${message}\n\n`);
		for (const client of liveClients) {
			try { client.enqueue(frame); }
			catch { liveClients.delete(client); }
		}
	}

	function scheduleClientRebuild(): void {
		if (reloadTimer) clearTimeout(reloadTimer);
		reloadTimer = setTimeout(() => {
			reloadTimer = null;
			rebuildQueue = rebuildQueue
				.then(async () => {
					clientAssets = await buildClientAssets();
					notifyLiveClients('reload');
				})
				.catch((error) => {
					console.error(`[preview hot reload] ${String((error as Error).message ?? error)}`);
					notifyLiveClients('rebuild-error');
				});
		}, 50);
	}

	for (const source of [join(HERE, '../client'), join(HERE, '../../public')]) {
		watchers.push(watch(source, { recursive: true }, scheduleClientRebuild));
	}

	function json(body: unknown, status = 200): Response {
		return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
	}
	function errJson(e: unknown): Response {
		if (e instanceof NativeError) return json({ ...e.diagnostic }, 400);
		if (e instanceof PreviewRequestError) {
			// The preview refuses the request: the caller is not the preview.
			return json({ ok: false, ...e.diagnostic }, e.diagnostic.code === 'INVALID_ORIGIN' ? 403 : 400);
		}
		if (e instanceof ProjectionRuntimeError) {
			const status = e.diagnostic.code === 'RUNTIME_TIMEOUT'
				? 504
				: e.diagnostic.code === 'RUNTIME_UNAVAILABLE'
					? 503
					: e.diagnostic.code === 'INVALID_ORIGIN'
						? 403
						: 400;
			return json({ ok: false, ...e.diagnostic }, status);
		}
		return json({ ok: false, code: 'IO_ERROR', operation: 'preview', message: String((e as Error).message ?? e).slice(0, 300) }, 500);
	}
	/** Inspect PDF bytes through the Rust worker (staged under the repo cache so
	 * the path is stable); measurements never leave the machine. */
	function inspectPdf(pdf: Buffer): NonNullable<Session['info']> {
		const cache = join(ROOT, '.cache/yampdf');
		mkdirSync(cache, { recursive: true });
		const dir = mkdtempSync(join(cache, 'preview-inspect-'));
		try {
			const path = join(dir, 'session.pdf');
			writeFileSync(path, pdf);
			return nativeInspect(path);
		} finally { rmSync(dir, { recursive: true, force: true }); }
	}
	function inspectSession(): Session['info'] {
		return session.pdf ? inspectPdf(session.pdf) : null;
	}
	function cloneJob(job: Record<string, unknown>): Record<string, unknown> {
		return JSON.parse(JSON.stringify(job)) as Record<string, unknown>;
	}
	function sourceJobByteLength(job: Record<string, unknown>): number {
		return Buffer.byteLength(JSON.stringify(job), 'utf8');
	}
	function sourceRenderCount(job: Record<string, unknown>): number {
		if (job.operation === 'repeat') return 1;
		if (job.operation === 'renderBatch' && Array.isArray(job.documents)) return job.documents.length;
		return 1;
	}
	function stageSession(pdf: Buffer, job: Record<string, unknown>, renderDurationMs: number): { token: string; info: NonNullable<Session['info']> } {
		const token = randomUUID();
		const info = inspectPdf(pdf);
		stagedSessions.set(token, { pdf, info, job: cloneJob(job), renderDurationMs, createdAt: Date.now() });
		latestStagedToken = token;
		const oldest = [...stagedSessions.entries()].sort((left, right) => left[1].createdAt - right[1].createdAt);
		while (stagedSessions.size > 4 && oldest.length > 0) {
			const expired = oldest.shift();
			if (expired) stagedSessions.delete(expired[0]);
		}
		return { token, info };
	}
	function commitSession(token: unknown): Response {
		if (typeof token !== 'string') return json({ ok: false, code: 'INVALID_INPUT', operation: 'session.commit', message: 'staged token is required' }, 400);
		const staged = stagedSessions.get(token);
		if (!staged) return json({ ok: false, code: 'INVALID_INPUT', operation: 'session.commit', message: 'staged PDF is no longer available' }, 409);
		if (token !== latestStagedToken) {
			stagedSessions.delete(token);
			return json({ ok: false, code: 'STALE_RENDER', operation: 'session.commit', message: 'a newer final PDF superseded this staged render' }, 409);
		}
		stagedSessions.delete(token);
		latestStagedToken = null;
		session.pdf = staged.pdf;
		session.info = staged.info;
		session.job = cloneJob(staged.job);
		session.revision++;
		session.generation = {
			byteLength: staged.pdf.byteLength,
			sourceByteLength: sourceJobByteLength(staged.job),
			renderDurationMs: staged.renderDurationMs,
			sourceRenderCount: sourceRenderCount(staged.job),
			finalPageCount: staged.info.pages,
			publicationId: `session-${session.revision}-${token.slice(0, 8)}`,
		};
		return json({ ok: true, revision: session.revision, info: session.info, job: session.job, generation: session.generation });
	}

	const server = Bun.serve({
		hostname: '127.0.0.1', // localhost only — never exposed to the network
		port: opts.port ?? 4780,
		idleTimeout: 0,
		async fetch(req) {
			const url = new URL(req.url);
			const hosts = ownHosts(server.port ?? opts.port ?? 4780);
			try {
				// The guard runs BEFORE the route dispatch, so it covers every
				// route — including the ones that only READ (a rebound GET
				// must not take the rendered PDF either) — and every route
				// that CHANGES state is guarded by one decision, not by a
				// call at each route.
				const operation = STATE_CHANGING_ROUTES.get(url.pathname);
				const changesState = operation !== undefined && req.method !== 'GET' && req.method !== 'HEAD';
				assertTrustedRequest(req, hosts, operation ?? 'preview', changesState);
				if (url.pathname === '/' || url.pathname === '/index.html') {
					return new Response(Bun.file(join(HERE, '../../public/index.html')), { headers: { 'content-type': 'text/html; charset=utf-8' } });
				}
				if (url.pathname === '/app.js') {
					return new Response(clientAssets.appJs, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' } });
				}
				if (url.pathname === '/style.css') {
					return new Response(clientAssets.styleCss, { headers: { 'content-type': 'text/css; charset=utf-8', 'cache-control': 'no-store' } });
				}
				if (url.pathname === '/__preview/events') {
					let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;
					const stream = new ReadableStream<Uint8Array>({
						start(controller) {
							streamController = controller;
							liveClients.add(controller);
							controller.enqueue(liveEncoder.encode(': connected\n\n'));
						},
						cancel() {
							if (streamController) liveClients.delete(streamController);
						},
					});
					return new Response(stream, { headers: {
						'content-type': 'text/event-stream; charset=utf-8',
						'cache-control': 'no-cache, no-transform',
						'connection': 'keep-alive',
					} });
				}
				if (url.pathname === '/favicon.svg') {
					// Canonical brand asset, referenced in place (policy §4: never copied).
					return new Response(Bun.file(join(ROOT, 'assets/branding/favicon.svg')), { headers: { 'content-type': 'image/svg+xml' } });
				}
				if (url.pathname === '/branding/cartago.svg' || url.pathname === '/branding/cartago-current.svg') {
					const asset = url.pathname.slice('/branding/'.length);
					return new Response(Bun.file(join(ROOT, 'assets/branding', asset)), { headers: { 'content-type': 'image/svg+xml' } });
				}
				if (url.pathname.startsWith('/assets/preview/')) {
					const asset = url.pathname.slice('/assets/preview/'.length);
					if (!/^(?:flags|icons)\/[a-z0-9-]+\.svg$/i.test(asset)) return new Response('bad path', { status: 400 });
					const file = Bun.file(join(ROOT, 'assets/preview', asset));
					if (!(await file.exists())) return new Response('not found', { status: 404 });
					return new Response(file, { headers: { 'content-type': 'image/svg+xml; charset=utf-8' } });
				}
				if (url.pathname.startsWith('/template-assets/')) {
					const asset = url.pathname.slice('/template-assets/'.length);
					if (!/^[a-z0-9-]+\.webp$/i.test(asset)) return new Response('bad path', { status: 400 });
					const file = Bun.file(join(APP_ROOT, 'public/template-assets', asset));
					if (!(await file.exists())) return new Response('not found', { status: 404 });
					return new Response(file, { headers: { 'content-type': 'image/webp' } });
				}
				if (url.pathname === '/pdf.worker.js') {
					// pdf.js worker (Apache-2.0), served same-origin from the app workspace.
					return new Response(Bun.file(join(APP_ROOT, 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs')), { headers: { 'content-type': 'text/javascript; charset=utf-8' } });
				}
				// pdf.js v6 binary resources (fonts, CMaps, ICC profiles, wasm
				// decoders) — same-origin, no CDN, no runtime downloads.
				if (url.pathname.startsWith('/pdfjs/')) {
					const rel = url.pathname.slice('/pdfjs/'.length);
					if (rel.includes('..')) return new Response('bad path', { status: 400 });
					const base = join(APP_ROOT, 'node_modules/pdfjs-dist');
					const file = Bun.file(join(base, rel));
					if (!(await file.exists())) return new Response('not found', { status: 404 });
					const type = rel.endsWith('.wasm') ? 'application/wasm'
						: rel.endsWith('.bcmap') ? 'application/octet-stream'
						: rel.endsWith('.icc') ? 'application/vnd.iccprofile'
						: 'application/octet-stream';
					return new Response(file, { headers: { 'content-type': type } });
				}
				if (url.pathname === '/api/health') {
					const s = nativeEngineStatus();
					return json({ ok: true, engine: { available: s.available, version: s.version, state: s.state }, version: '0.3.0-preview' });
				}
				if (url.pathname === '/api/projection/validate' && req.method === 'POST') {
					const body = await req.json() as { runtime?: unknown; code?: unknown };
					const runtime = serverProjectionRuntime(body.runtime);
					if (!runtime || typeof body.code !== 'string') {
						throw new ProjectionRuntimeError({ code: 'INVALID_INPUT', operation: 'projection', message: 'A server runtime and projection source are required' });
					}
					await validateServerProjectionSource(runtime, body.code);
					return json({ ok: true, runtime });
				}
				if (url.pathname === '/api/projection' && req.method === 'POST') {
					const body = await req.json() as Record<string, unknown>;
					const runtime = serverProjectionRuntime(body.runtime);
					if (!runtime || typeof body.code !== 'string' || !Array.isArray(body.data) || !body.baseDocument || typeof body.baseDocument !== 'object') {
						throw new ProjectionRuntimeError({ code: 'INVALID_INPUT', operation: 'projection', message: 'Invalid server projection request' });
					}
					if (body.repeatOrder !== undefined && body.repeatOrder !== 'sequential' && body.repeatOrder !== 'interleaved') {
						throw new ProjectionRuntimeError({ code: 'INVALID_INPUT', operation: 'projection', message: 'Invalid repeat order' });
					}
					const generationStartedAt = performance.now();
					const result = await executeServerProjection({
						runtime,
						code: body.code,
						data: body.data,
						assets: body.assets && typeof body.assets === 'object' ? body.assets as Record<string, string> : {},
						baseDocument: body.baseDocument as ServerProjectionRequest['baseDocument'],
						repeatOrder: body.repeatOrder as ServerProjectionRequest['repeatOrder'],
					});
					const renderDurationMs = Math.max(0, Math.round(performance.now() - generationStartedAt));
					const pdf = Buffer.from(result.pdfBase64, 'base64');
					const final = body.final === true;
					let revision: number | undefined;
					let stagedToken: string | undefined;
					let info: Session['info'] = null;
					if (body.stageFinal === true) {
						const staged = stageSession(pdf, result.job as unknown as Record<string, unknown>, renderDurationMs);
						stagedToken = staged.token;
						info = staged.info;
					} else if (final) {
						stagedSessions.clear();
						latestStagedToken = null;
						session.pdf = pdf;
						const publishedInfo = inspectPdf(pdf);
						session.info = publishedInfo;
						session.job = cloneJob(result.job as unknown as Record<string, unknown>);
						session.revision++;
						session.generation = {
							byteLength: pdf.byteLength,
							sourceByteLength: sourceJobByteLength(session.job),
							renderDurationMs,
							sourceRenderCount: sourceRenderCount(session.job),
							finalPageCount: publishedInfo.pages,
							publicationId: `session-${session.revision}-direct`,
						};
						revision = session.revision;
						info = session.info;
					} else {
						info = inspectPdf(pdf);
					}
					return json({ ok: true, ...result, final, revision, stagedToken, info }, 200);
				}
				if (url.pathname === '/api/templates/export' && req.method === 'POST') {
					const form = await req.formData();
					const archive = String(form.get('archive') ?? '');
					if (archive.length === 0 || archive.length > 5_000_000) {
						return json({ ok: false, code: 'INVALID_INPUT', operation: 'templates.export', message: 'invalid template archive' }, 400);
					}
					let parsed: { format?: unknown; templates?: unknown };
					try { parsed = JSON.parse(archive) as typeof parsed; }
					catch { return json({ ok: false, code: 'INVALID_INPUT', operation: 'templates.export', message: 'invalid template archive' }, 400); }
					if (parsed.format !== 'yampdf-templates' || !Array.isArray(parsed.templates)) {
						return json({ ok: false, code: 'INVALID_INPUT', operation: 'templates.export', message: 'invalid template archive' }, 400);
					}
					return new Response(archive, {
						headers: {
							'content-type': 'application/json; charset=utf-8',
							'content-disposition': 'attachment; filename="yampdf-templates.json"',
							'cache-control': 'no-store',
						},
					});
				}
				if (url.pathname === '/api/preview' && req.method === 'POST') {
					const job = await req.json() as Record<string, unknown>;
					const canonicalJob = { ...job, contractVersion: 0, operation: job.operation ?? 'render' };
					const pdf = nativeExecute(canonicalJob);
					const info = inspectPdf(pdf);
					return new Response(new Uint8Array(pdf), {
						headers: {
							'content-type': 'application/pdf',
							'cache-control': 'no-store',
							'x-yampdf-draft': '1',
							'x-yampdf-pages': String(info.pages),
						},
					});
				}
				if (url.pathname === '/api/render' && req.method === 'POST') {
					const job = await req.json() as Record<string, unknown>;
					const canonicalJob = { ...job, contractVersion: 0, operation: job.operation ?? 'render' };
					const generationStartedAt = performance.now();
					const pdf = nativeExecute(canonicalJob);
					const renderDurationMs = Math.max(0, Math.round(performance.now() - generationStartedAt));
					if (url.searchParams.get('staged') === '1') {
						const staged = stageSession(pdf, canonicalJob, renderDurationMs);
						return new Response(new Uint8Array(pdf), { headers: {
							'content-type': 'application/pdf',
							'x-yampdf-pages': String(staged.info.pages),
							'x-yampdf-staged-token': staged.token,
						} });
					}
					stagedSessions.clear();
					latestStagedToken = null;
					session.pdf = pdf;
					const publishedInfo = inspectPdf(pdf);
					session.info = publishedInfo;
					session.job = cloneJob(canonicalJob);
					session.revision++;
					session.generation = {
						byteLength: pdf.byteLength,
						sourceByteLength: sourceJobByteLength(session.job),
						renderDurationMs,
						sourceRenderCount: sourceRenderCount(session.job),
						finalPageCount: publishedInfo.pages,
						publicationId: `session-${session.revision}-direct`,
					};
					return new Response(new Uint8Array(pdf), { headers: {
						'content-type': 'application/pdf',
						'x-yampdf-pages': String(publishedInfo.pages),
						'x-yampdf-revision': String(session.revision),
					} });
				}
				if (url.pathname === '/api/session/stage' && req.method === 'GET') {
					const token = url.searchParams.get('token');
					if (!token) return json({ ok: false, code: 'INVALID_INPUT', operation: 'session.stage', message: 'staged token is required' }, 400);
					const staged = stagedSessions.get(token);
					if (!staged) return json({ ok: false, code: 'INVALID_INPUT', operation: 'session.stage', message: 'staged PDF is no longer available' }, 409);
					return json({ ok: true, info: staged.info, job: staged.job, renderDurationMs: staged.renderDurationMs });
				}
				if (url.pathname === '/api/session/commit' && req.method === 'POST') {
					const body = await req.json() as { token?: unknown };
					return commitSession(body.token);
				}
				if (url.pathname === '/api/session') {
					return json({ ok: true, revision: session.revision, hasPdf: session.pdf !== null, info: session.info, job: session.job, generation: session.generation });
				}
				if (url.pathname === '/api/inspect') {
					if (!session.info) return json({ ok: false, code: 'INVALID_INPUT', operation: 'inspect', message: 'nothing rendered yet' }, 400);
					return json({ ok: true, ...session.info });
				}
				if (url.pathname === '/api/pdf') {
					// The last rendered PDF, served inline so the browser's real PDF
					// viewer can open it in a tab, or download it for any reader.
					if (!session.pdf) return json({ ok: false, code: 'INVALID_INPUT', operation: 'pdf', message: 'nothing rendered yet' }, 400);
					const dl = url.searchParams.get('download') === '1';
					return new Response(new Uint8Array(session.pdf), {
						headers: {
							'content-type': 'application/pdf',
							'content-disposition': `${dl ? 'attachment' : 'inline'}; filename="yampdf-preview.pdf"`,
							'cache-control': 'no-store',
						},
					});
				}
				if (url.pathname === '/api/save' && req.method === 'POST') {
					if (!session.pdf) return json({ ok: false, code: 'INVALID_INPUT', operation: 'save', message: 'nothing rendered yet' }, 400);
     const { path, overwrite } = await req.json() as { path: string; overwrite?: boolean };
     // The write happens in the CORE (the worker calls the core's save),
     // so the guarantee is the core's: an exclusive create that never
     // replaces an existing file. The preview keeps no second save
     // implementation that could drift from it.
     const saved = coreSave(session.pdf, path, { overwrite: overwrite === true });
     return json({ ok: true, path: saved, bytes: session.pdf.length });
				}
				return json({ ok: false, code: 'INVALID_INPUT', operation: 'preview', message: 'unknown route' }, 404);
			} catch (e) { return errJson(e); }
		},
	});

	return {
		port: server.port ?? opts.port ?? 4780,
		url: `http://127.0.0.1:${server.port ?? opts.port ?? 4780}`,
		stop() {
			if (reloadTimer) clearTimeout(reloadTimer);
			for (const watcher of watchers) watcher.close();
			for (const client of liveClients) {
				try { client.close(); } catch {}
			}
			liveClients.clear();
			server.stop(true);
		},
	};
}

if (import.meta.main) {
	const s = await createPreviewServer({ port: Number(process.env.YAMPDF_PREVIEW_PORT ?? 4780) });
	console.log(`YamPdf preview inspector: ${s.url} (localhost only; Ctrl+C to stop)`);
}