#!/usr/bin/env bun
// YamPdf render spike — minimal vertical prototype (NOT production code).
// Real path: SCSS -> Dart Sass -> HTML+CSS -> pinned headless-shell CDP -> PDF.
// Uses RenderSession with REAL lifecycle waits (no fixed sleeps).
// Engine: chrome-headless-shell fetched by tools/scripts/engine/fetch-engine.script.ts
// (SHA-256 verified). NEVER the host's desktop Chrome (WSL keyring dialogs).
// JS enabled ONLY for the trusted invoice fixture. Cleanup in finally.
// Tools convention §3.1 (TS + Bun). Usage: bun tools/scripts/spike/render.script.ts [--out DIR]
import { spawnSync } from 'node:child_process';
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RenderSession } from './render-session.script.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const outIdx = process.argv.indexOf('--out');
const outDir = outIdx > -1 ? process.argv[outIdx + 1]! : join(root, '.cache/yampdf/spike');
mkdirSync(outDir, { recursive: true });

const SASS = process.env.YAMPDF_SASS ?? join(root, 'tools/scripts/toolbox/sass-docker.script.ts');

function compileScss(): void {
	// Real preprocessor, never hand-interpreted CSS. Generated artifacts go to
	// the cache, never into the repo.
	const r = spawnSync(SASS.endsWith('.ts') ? 'bun' : SASS, [...(SASS.endsWith('.ts') ? [SASS] : []), '--no-source-map', join(root, 'tools/scripts/spike/fixtures/label.scss')], { encoding: 'utf8' });
	if (r.status !== 0) { console.error(r.stderr); process.exit(1); }
	writeFileSync(join(outDir, 'label.css'), r.stdout);
	writeFileSync(join(outDir, 'label.html'), readFileSync(join(root, 'tools/scripts/spike/fixtures/label.html')));
}

async function main(): Promise<void> {
	compileScss();
	const session = await new RenderSession().start();
	try {
		const t0 = performance.now();
		const label = await session.render({ htmlPath: join(outDir, 'label.html'), sizeMm: [100, 50], preferCssPageSize: true, js: false });
		const t1 = performance.now();
		writeFileSync(join(outDir, 'label.pdf'), label);

		const invoice = await session.render({ htmlPath: join(root, 'tools/scripts/spike/fixtures/invoice.html'), preferCssPageSize: true, js: true });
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