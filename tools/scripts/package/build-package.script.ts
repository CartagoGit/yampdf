#!/usr/bin/env bun
// YamPdf package builder (roadmap S6) — Linux x64 SDK TAR, slim variant.
// Tools convention §3.1. Produces dist/yampdf-linux-x64-<version>-slim.tar.gz
// with a compiled standalone worker (no bun needed at install), core sources
// for the TS binding, Python/PHP binding packages, LICENSE, THIRD-PARTY.md,
// SHA256SUMS and a README. Slim ships WITHOUT the HTML runtime: the engine is
// provisioned explicitly (YAMPDF_ENGINE) — honest ENGINE_UNAVAILABLE otherwise.
// Full variant (bundled engine) is deferred pending Chrome-for-Testing
// redistribution license review (docs/packaging.md).
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, copyFileSync, existsSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string };
const VERSION = pkg.version;
const TARGET = 'linux-x64';
const NAME = `yampdf-${TARGET}-${VERSION}-slim`;
const DIST = join(ROOT, 'dist');
const STAGE = join(DIST, NAME);

function run(cmd: string, args: string[], cwd = ROOT): void {
	const r = spawnSync(cmd, args, { cwd, stdio: 'inherit' });
	if (r.status !== 0) { console.error(`${cmd} ${args.join(' ')} failed (${r.status})`); process.exit(r.status ?? 1); }
}

function copyDir(src: string, dest: string, filter?: (p: string) => boolean): void {
	mkdirSync(dest, { recursive: true });
	for (const e of readdirSync(src)) {
		const s = join(src, e); const d = join(dest, e);
		if (filter && !filter(s)) continue;
		if (statSync(s).isDirectory()) copyDir(s, d, filter);
		else copyFileSync(s, d);
	}
}

rmSync(STAGE, { recursive: true, force: true });
mkdirSync(STAGE, { recursive: true });

// 1. Compiled standalone worker (self-contained; no bun runtime at install).
console.log('compiling standalone worker…');
run('bun', ['build', '--compile', join(ROOT, 'core/worker/standalone.script.ts'), '--outfile', join(STAGE, 'yampdf-worker')]);

// 2. Core sources (TS binding consumes them; also the contract of record).
copyDir(join(ROOT, 'core'), join(STAGE, 'core'), (p) => !p.endsWith('.spec.ts'));
// PDF backend shells out to qpdf/pypdf via the toolbox image; ship the helper.
mkdirSync(join(STAGE, 'tools/scripts/pdf'), { recursive: true });
copyFileSync(join(ROOT, 'tools/scripts/pdf/impose.script.py'), join(STAGE, 'tools/scripts/pdf/impose.script.py'));

// 3. Bindings (python/php packages are runtime-agnostic; ts sources included).
copyDir(join(ROOT, 'bindings/python'), join(STAGE, 'bindings/python'), (p) => !p.includes('__pycache__'));
copyDir(join(ROOT, 'bindings/php'), join(STAGE, 'bindings/php'));
copyDir(join(ROOT, 'bindings/ts'), join(STAGE, 'bindings/ts'), (p) => !p.includes('node_modules') && !p.includes('/test'));
copyFileSync(join(ROOT, 'bindings/README.md'), join(STAGE, 'bindings/README.md'));

// 4. License + third-party inventory + checksums + README.
copyFileSync(join(ROOT, 'LICENSE'), join(STAGE, 'LICENSE'));
const THIRD_PARTY = `# Third-party components (slim package)

This slim distribution contains NO bundled third-party binaries. It declares:

| Component | Role | License | How obtained |
|---|---|---|---|
| chrome-headless-shell (Chrome for Testing) | HTML engine, NOT bundled | Google Chrome for Testing terms — redistribution under review | explicit provisioning: YAMPDF_ENGINE or tools/scripts/engine/fetch-engine.script.ts (pinned 158.0.8127.107, SHA-256 verified) |
| qpdf | PDF merge/split/inspect, NOT bundled | Apache-2.0 | host install or the yampdf-toolbox Docker image (qpdf 11.3.0) |
| pypdf | compose imposition, NOT bundled | BSD-3-Clause | yampdf-toolbox image (pypdf 5.1.0) |
| Dart Sass | scss/sass compilation, NOT bundled | MIT | yampdf-toolbox image (1.83.4) |
| Bun runtime | compile-time only (worker is self-contained) | MIT | build machine |
| Prettier (standalone) | preview editor Format button, bundled in UI | MIT | npm devDependency, bundled by Bun.build |
| pdf.js (pdfjs-dist) | preview PDF page rendering, bundled in UI + worker served locally | Apache-2.0 | npm dependency, bundled/served same-origin |

The compiled yampdf-worker embeds the Bun runtime (MIT) and YamPdf's own
BSD-3-Clause code. No GPL components. Engine/license review for a FULL
package (bundled runtime) is tracked in docs/packaging.md.
`;
writeFileSync(join(STAGE, 'THIRD-PARTY.md'), THIRD_PARTY);
const README = `# YamPdf ${VERSION} — ${TARGET} slim SDK (PROVISIONAL, pre-alpha)

Contract v0 may change before v1. No registry publication yet.

## Layout
- yampdf-worker      compiled contract worker (stdin JSON jobs -> framed PDF)
- core/              neutral contract + planner + PDF backend (TS sources)
- bindings/ts|python|php   functional wrappers over the worker
- LICENSE, THIRD-PARTY.md, SHA256SUMS

## Requirements (slim = no bundled HTML runtime)
- Engine: provision chrome-headless-shell explicitly and point YAMPDF_ENGINE
  at it (or place it at <pkg>/.cache/yampdf/engine/chrome-headless-shell-linux64/
  chrome-headless-shell). Without it, render jobs fail honestly with
  ENGINE_UNAVAILABLE. Never a PATH search, never a download on import.
- Pure PDF ops (merge/split/inspect/compose) use qpdf + pypdf through the
  yampdf-toolbox Docker image (see THIRD-PARTY.md); docker CLI required.
- TS binding: bun. Python: >=3.9 stdlib. PHP: >=8.1.

## Smoke
  YAMPDF_ENGINE=/path/to/chrome-headless-shell ./yampdf-worker <<< '{"contractVersion":0,"operation":"render","html":"<p>hi</p>","size":"A5"}' > frame.bin
`;
writeFileSync(join(STAGE, 'README.md'), README);

// Checksums over every shipped file (relative paths).
const files: string[] = [];
(function walk(d: string) {
	for (const e of readdirSync(d)) {
		const p = join(d, e);
		if (statSync(p).isDirectory()) walk(p); else files.push(relative(STAGE, p));
	}
})(STAGE);
files.sort();
const sums = spawnSync('sha256sum', files, { cwd: STAGE, encoding: 'utf8' });
if (sums.status !== 0) { console.error('sha256sum failed'); process.exit(1); }
writeFileSync(join(STAGE, 'SHA256SUMS'), sums.stdout);

// 5. TAR.
const tarPath = join(DIST, `${NAME}.tar.gz`);
rmSync(tarPath, { force: true });
run('tar', ['-czf', tarPath, '-C', DIST, NAME]);
const size = (statSync(tarPath).size / 1024 / 1024).toFixed(1);
console.log(`built ${tarPath} (${size} MB)`);
console.log('slim: engine NOT bundled (license review pending for full).');