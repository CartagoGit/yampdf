#!/usr/bin/env bun
// YamPdf preview inspector server (roadmap S9) — explicitly launched local
// tool, localhost ONLY, no resident process by default. Renders through the
// real core (pinned engine), reports real qpdf measurements, saves explicitly
// (no overwrite by default). Business data (HTML/PDF) stays in memory only —
// never persisted automatically (product doc).
// Tools convention §3.1 (TS + Bun). Launch: bun tools/scripts/preview/preview.script.ts
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Planner } from '../../../core/planner/planner.service.ts';
import { inspect } from '../../../core/pdf/backend.service.ts';
import { save } from '../../../core/io/save.service.ts';
import { engineStatus } from '../../../core/engine/manager.service.ts';
import { YamPdfError } from '../../../core/contract/index.ts';

const HERE = dirname(fileURLToPath(import.meta.url));

export interface PreviewServer {
	port: number;
	url: string;
	stop(): void;
}

/** Last rendered PDF, in memory only (explicit save required to persist). */
interface Session { pdf: Buffer | null; info: ReturnType<typeof inspect> | null }

export async function createPreviewServer(opts: { port?: number } = {}): Promise<PreviewServer> {
	const planner = new Planner();
	const session: Session = { pdf: null, info: null };

	// Pre-build the browser bundle from TS sources (tools convention: logic in
	// TS; the served JS is generated, never hand-written).
	const bundle = await Bun.build({
		entrypoints: [join(HERE, 'ui/app.ui.ts')],
		target: 'browser',
		format: 'esm',
		minify: false,
	});
	if (!bundle.success) throw new Error(`UI build failed: ${bundle.logs.join('; ')}`);
	const appJs = bundle.outputs[0]!;

	function json(body: unknown, status = 200): Response {
		return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
	}
	function errJson(e: unknown): Response {
		if (e instanceof YamPdfError) return json({ ok: false, ...e.diagnostic }, 400);
		return json({ ok: false, code: 'IO_ERROR', operation: 'preview', message: String((e as Error).message ?? e).slice(0, 300) }, 500);
	}

	const server = Bun.serve({
		hostname: '127.0.0.1', // localhost only — never exposed to the network
		port: opts.port ?? 4780,
		async fetch(req) {
			const url = new URL(req.url);
			try {
				if (url.pathname === '/' || url.pathname === '/index.html') {
					return new Response(Bun.file(join(HERE, 'ui/index.html')), { headers: { 'content-type': 'text/html; charset=utf-8' } });
				}
				if (url.pathname === '/app.js') {
					return new Response(appJs.stream(), { headers: { 'content-type': 'text/javascript; charset=utf-8' } });
				}
				if (url.pathname === '/style.css') {
					return new Response(Bun.file(join(HERE, 'ui/style.css')), { headers: { 'content-type': 'text/css; charset=utf-8' } });
				}
				if (url.pathname === '/favicon.svg') {
					// Canonical brand asset, referenced in place (policy §4: never copied).
					return new Response(Bun.file(join(HERE, '../../../assets/branding/favicon.svg')), { headers: { 'content-type': 'image/svg+xml' } });
				}
				if (url.pathname === '/pdf.worker.js') {
					// pdf.js worker (Apache-2.0), served same-origin from node_modules.
					return new Response(Bun.file(join(HERE, '../../../node_modules/pdfjs-dist/build/pdf.worker.min.mjs')), { headers: { 'content-type': 'text/javascript; charset=utf-8' } });
				}
				if (url.pathname === '/api/health') {
					const s = engineStatus('pinned');
					return json({ ok: true, engine: { available: s.available, version: s.version }, version: '0.3.0-preview' });
				}
				if (url.pathname === '/api/render' && req.method === 'POST') {
					const job = await req.json() as Record<string, unknown>;
					const pdf = await planner.execute({ ...job, contractVersion: 0, operation: job.operation ?? 'render' });
					session.pdf = pdf;
					session.info = inspect(pdf);
					return new Response(new Uint8Array(pdf), { headers: { 'content-type': 'application/pdf', 'x-yampdf-pages': String(session.info.pages) } });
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
					const written = save(session.pdf, path, { overwrite: overwrite === true });
					return json({ ok: true, path: written, bytes: session.pdf.length });
				}
				return json({ ok: false, code: 'INVALID_INPUT', operation: 'preview', message: 'unknown route' }, 404);
			} catch (e) { return errJson(e); }
		},
	});

	return {
		port: server.port ?? opts.port ?? 4780,
		url: `http://127.0.0.1:${server.port ?? opts.port ?? 4780}`,
		stop() { server.stop(true); },
	};
}

if (import.meta.main) {
	const s = await createPreviewServer({ port: Number(process.env.YAMPDF_PREVIEW_PORT ?? 4780) });
	console.log(`YamPdf preview inspector: ${s.url} (localhost only; Ctrl+C to stop)`);
}