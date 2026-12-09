#!/usr/bin/env bun
// YamPdf package builder — Linux x64 SDK TAR, slim variant.
// Tools convention §3.1. Produces dist/yampdf-linux-x64-<version>-slim.tar.gz
// with the NATIVE Rust worker + C ABI library (no bun needed at install), the
// neutral contract schema, Python/PHP/TS binding packages, LICENSE, THIRD-PARTY.md,
// SHA256SUMS and a README. Slim ships WITHOUT the HTML runtime: the engine is
// provisioned explicitly (YAMPDF_ENGINE) — honest ENGINE_UNAVAILABLE otherwise.
// Full variant (bundled engine) is deferred pending Chrome-for-Testing
// redistribution license review (docs/packaging.md).
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, copyFileSync, existsSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildWith, resolveToolchain } from '../rust/native-toolchain.helper.ts';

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

// 1. Native Rust core: worker binary + engine manager + C ABI library + header.
// Nothing is compiled with bun here — the core is Rust. The compiler is the
// one the machine has: the host cargo, or the SAME build inside the ONE
// toolbox image when the host has none.
console.log('building native Rust core (cargo --release)…');
const toolchain = resolveToolchain();
const coreStatus = buildWith(toolchain, ['build', '--release']);
if (coreStatus !== 0) { console.error('the native Rust core build failed'); process.exit(coreStatus); }
const REL = join(ROOT, 'core/target/release');
copyFileSync(join(REL, 'yampdf-worker'), join(STAGE, 'yampdf-worker'));
copyFileSync(join(REL, 'yampdf-engine'), join(STAGE, 'yampdf-engine'));
copyFileSync(join(REL, 'libyampdf.so'), join(STAGE, 'libyampdf.so'));
mkdirSync(join(STAGE, 'include'), { recursive: true });
copyFileSync(join(ROOT, 'core/include/yampdf.h'), join(STAGE, 'include/yampdf.h'));

// 2. Contract of record (the neutral schema); the implementation is Rust.
mkdirSync(join(STAGE, 'core/contract'), { recursive: true });
copyFileSync(join(ROOT, 'core/contract/job.schema.json'), join(STAGE, 'core/contract/job.schema.json'));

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
| Rust toolchain | compile-time only (native worker + libyampdf.so) | MIT/Apache-2.0 | build machine |
| Prettier (standalone) | preview editor Format button, bundled in UI | MIT | npm devDependency, bundled by Bun.build |
| pdf.js (pdfjs-dist) | preview PDF page rendering, bundled in UI + worker served locally | Apache-2.0 | npm dependency, bundled/served same-origin |

The native yampdf-worker and libyampdf.so are compiled from YamPdf's
BSD-3-Clause Rust core (statically linked Rust deps: serde MIT/Apache-2.0,
lopdf MIT, tungstenite MIT, ureq MIT/Apache-2.0, sha2 MIT/Apache-2.0, zip
MIT, base64 MIT/Apache-2.0). No GPL components. No Bun runtime embedded. Engine/license review for a FULL
package (bundled runtime) is tracked in docs/packaging.md.
`;
writeFileSync(join(STAGE, 'THIRD-PARTY.md'), THIRD_PARTY);
const README = `# YamPdf ${VERSION} — ${TARGET} slim SDK (pre-alpha, contract v0)

Contract v0 may change before v1. No registry publication yet.

## Layout
- yampdf-worker      NATIVE Rust contract worker (stdin JSON jobs -> framed PDF)
- yampdf-engine      native engine manager (status/ensure/pin)
- libyampdf.so       Rust core C ABI (set YAMPDF_NATIVE for the TS native client)
- include/yampdf.h   C header for the ABI
- core/contract/     neutral contract schema (implementation is Rust)
- bindings/ts|python|php   functional wrappers over the worker
- LICENSE, THIRD-PARTY.md, SHA256SUMS

## Requirements (slim = no bundled HTML runtime)
- Engine: provision chrome-headless-shell explicitly and point YAMPDF_ENGINE
  at it (or place it at <pkg>/.cache/yampdf/engine/chrome-headless-shell-linux64/
  chrome-headless-shell). Without it, render jobs fail honestly with
  ENGINE_UNAVAILABLE. Never a PATH search, never a download on import.
- Pure PDF ops (merge/split/inspect) run in-process via lopdf — no Docker.
  scss/sass compilation needs the yampdf-toolbox image (Dart Sass); compose
  imposition uses pypdf through the toolbox. docker CLI required for those.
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