#!/usr/bin/env bun
// YamPdf private worker transport candidate (NOT production).
// One job per process invocation: JSON job on stdin, raw PDF bytes on stdout,
// diagnostics on stderr ONLY. No daemon, no service, no CLI install.
// Delegates to RenderSession (real lifecycle waits, pinned headless-shell).
// Tools convention §3.1 (TS + Bun).
// Job: { "htmlPath": "/abs/path.html", "preferCssPageSize": true, "js": false }
import { existsSync } from 'node:fs';
import { RenderSession } from './render-session.script.ts';

const chunks: Buffer[] = [];
for await (const c of process.stdin) chunks.push(c as Buffer);
const job = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { htmlPath?: string; preferCssPageSize?: boolean; js?: boolean; sizeMm?: [number, number] };
if (!job.htmlPath || !existsSync(job.htmlPath)) { console.error('RESOURCE_MISSING: htmlPath'); process.exit(3); }

let session: RenderSession | undefined;
try {
	session = await new RenderSession().start();
	const pdf = await session.render({
		htmlPath: job.htmlPath,
		preferCssPageSize: job.preferCssPageSize !== false,
		js: Boolean(job.js),
		sizeMm: job.sizeMm,
	});
	process.stdout.write(pdf);
} catch (e) {
	console.error(String((e as Error).message ?? e));
	process.exitCode = 1;
} finally {
	await session?.close();
}