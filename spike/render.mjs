#!/usr/bin/env node
// YamPdf render spike — minimal vertical prototype (NOT production code).
// Real path: SCSS -> Dart Sass -> HTML+CSS -> pinned headless-shell CDP -> PDF.
// S1: uses RenderSession with REAL lifecycle/font/rAF waits (no fixed sleeps).
// Engine: chrome-headless-shell fetched by scripts/fetch-engine.sh (SHA-256
// verified). NEVER the host's desktop Chrome (WSL keyring dialogs, owner veto).
// JS enabled ONLY for the trusted invoice fixture. Cleanup in finally.
//
// Usage: node spike/render.mjs [--out DIR]
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RenderSession } from './render-session.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outIdx = process.argv.indexOf('--out');
const outDir = outIdx > -1 ? process.argv[outIdx + 1] : join(root, '.cache/yampdf/spike');
mkdirSync(outDir, { recursive: true });

const SASS = process.env.YAMPDF_SASS ?? join(root, 'scripts/sass-docker.sh');

function compileScss() {
  // Real preprocessor, never hand-interpreted CSS. Generated artifacts go to
  // the cache, never into the repo.
  const css = execFileSync(SASS, ['--no-source-map', join(root, 'spike/fixtures/label.scss')], { encoding: 'utf8' });
  writeFileSync(join(outDir, 'label.css'), css);
  const html = readFileSync(join(root, 'spike/fixtures/label.html'), 'utf8');
  writeFileSync(join(outDir, 'label.html'), html);
}

async function main() {
  compileScss();
  const session = await new RenderSession().start();
  try {
    const t0 = performance.now();
    const label = await session.render({ htmlPath: join(outDir, 'label.html'), sizeMm: [100, 50], preferCssPageSize: true, js: false });
    const t1 = performance.now();
    writeFileSync(join(outDir, 'label.pdf'), label);

    const invoice = await session.render({ htmlPath: join(root, 'spike/fixtures/invoice.html'), preferCssPageSize: true, js: true });
    const t2 = performance.now();
    writeFileSync(join(outDir, 'invoice.pdf'), invoice);

    console.log(JSON.stringify({
      outDir,
      waits: 'lifecycle load+networkIdle',
      label: { bytes: label.length, ms: Math.round(t1 - t0) },
      invoice: { bytes: invoice.length, ms: Math.round(t2 - t1) },
    }, null, 2));
  } finally {
    await session.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });