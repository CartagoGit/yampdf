#!/usr/bin/env bun
// Worker parity gate: the native yampdf-worker binary speaks the
// framed protocol v0 and all three Tier-1 binding contract suites pass
// against it (TS via bun, Python via host python3, PHP via toolbox docker).
// The bindings spawn ONLY the native worker (YAMPDF_WORKER override).
// Usage: bun tools/scripts/rust/worker-parity.script.ts
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const CRATE = join(ROOT, 'core');
const WORKER = join(CRATE, 'target/release/yampdf-worker');
function fail(msg: string): never { console.error(`WORKER PARITY FAIL: ${msg}`); process.exit(1); }
const sh = (cmd: string, args: string[], opts: Record<string, unknown> = {}) =>
	spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts });

console.log('· cargo build (lib + native worker)');
if (sh('cargo', ['build', '--release'], { cwd: CRATE }).status !== 0) fail('cargo build');
if (!existsSync(WORKER)) fail('native worker binary missing');

// engine must be provisioned for render paths
if (!existsSync(join(ROOT, '.cache/yampdf/engine/chrome-headless-shell-linux64/chrome-headless-shell'))) {
	const fe = sh('bun', ['run', 'fetch-engine']);
	if (fe.status !== 0) fail('fetch-engine');
}

const env = { ...process.env, YAMPDF_WORKER: WORKER };

console.log('· corruption fixtures are the ones the generator writes (no drift)');
const fx = sh('bun', ['tools/scripts/bindings/make-corruption-fixtures.script.ts', '--check']);
if (fx.status !== 0) fail(`corruption fixtures:\n${(fx.stdout + fx.stderr).slice(-1500)}`);
console.log(`  ${(fx.stdout + fx.stderr).trim().split('\n').pop()}`);

console.log('· TS binding contract suite against the native worker');
const ts = sh('bun', ['test', 'bindings/ts'], { env, timeout: 300000 });
if (ts.status !== 0) fail(`TS suite:\n${(ts.stdout + ts.stderr).slice(-1500)}`);
const tsPass = [...(ts.stdout + ts.stderr).matchAll(/(\d+) pass/g)].reduce((a, m) => a + Number(m[1]), 0);
console.log(`  TS: ${tsPass} pass`);

console.log('· Python binding contract suite against the native worker');
const py = sh('python3', ['bindings/python/tests/test_contract.py'], { env, timeout: 300000 });
if (py.status !== 0) fail(`Python suite:\n${(py.stdout + py.stderr).slice(-1500)}`);
const pyPass = Number(((py.stdout + py.stderr).match(/Ran (\d+) tests/) ?? [])[1] ?? 0);
console.log(`  Python: ${pyPass} tests OK`);

console.log('· PHP binding contract suite against the native worker (toolbox)');
// The toolbox mounts the repo at /work; the native binary is a Linux x64 ELF
// that runs inside the container directly (no bun needed there).
const php = sh('/usr/bin/docker', ['run', '--rm',
	'-v', `${ROOT}:/work`, '-w', '/work',
	'-e', `YAMPDF_WORKER=/work/core/target/release/yampdf-worker`,
	'-e', 'YAMPDF_NO_SANDBOX=1',
	'--user', `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`,
	'yampdf-toolbox', 'php', 'bindings/php/tests/contract.php'], { timeout: 300000 });
if (php.status !== 0) fail(`PHP suite:\n${(php.stdout + php.stderr).slice(-1500)}`);
const phpPass = Number(((php.stdout + php.stderr).match(/(\d+) (?:pass|PASS|ok)/) ?? [])[1] ?? 0);
console.log(`  PHP: exit 0 (${phpPass || 'all'} checks)`);

// zero orphan engines after all suites: the processes whose EXECUTABLE is
// the engine. The check reads /proc/<pid>/exe, not the command line: a
// command that merely MENTIONS the engine (a reviewer's own command, a
// grep, a log line) is not an engine, and counting it would fail a
// healthy run.
const ps = sh('sh', ['-c', "for d in /proc/[0-9]*; do readlink \"$d/exe\" 2>/dev/null; done | grep -c 'chrome-headless-shell' || true"]);
if (Number(ps.stdout.trim()) > 0) fail(`orphan engines: ${ps.stdout.trim()}`);
console.log('· zero orphan engine processes');
console.log(`WORKER PARITY PASS (native worker; TS ${tsPass}, Python ${pyPass}, PHP green)`);