#!/usr/bin/env node
// YamPdf private worker transport candidate (NOT production).
// One job per process invocation: JSON job on stdin, raw PDF bytes on stdout,
// diagnostics on stderr ONLY. No daemon, no service, no CLI install.
// S1: delegates to RenderSession (real lifecycle waits, pinned headless-shell).
// Job: { "htmlPath": "/abs/path.html", "preferCssPageSize": true, "js": false }
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RenderSession } from './render-session.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const job = JSON.parse(Buffer.concat(chunks).toString('utf8'));
if (!job.htmlPath || !existsSync(job.htmlPath)) { console.error('RESOURCE_MISSING: htmlPath'); process.exit(3); }

let session;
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
  console.error(String(e.message ?? e));
  process.exitCode = 1;
} finally {
  await session?.close();
}