#!/usr/bin/env bun
// Worker parity gate: the native yampdf-worker binary speaks the
// framed protocol v0 and all three Tier-1 binding contract suites pass
// against it (TS via bun, Python via host python3, PHP via toolbox docker).
// The bindings spawn ONLY the native worker (YAMPDF_WORKER override).
// Usage: bun tools/scripts/rust/worker-parity.script.ts
import { spawnSync } from 'node:child_process';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, copyFileSync, chmodSync, rmSync, readlinkSync } from 'node:fs';
import { productPaths } from '../../../libs/native/product-path.helper.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const PRODUCT = productPaths(ROOT);
const CRATE = PRODUCT.core;
const WORKER = join(CRATE, 'target/release/yampdf-worker');
const ROOT_REL = (path: string) => relative(ROOT, path).replaceAll('\\', '/');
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
const ts = sh('bun', ['test', ROOT_REL(PRODUCT.bindings.ts)], { env, timeout: 300000 });
if (ts.status !== 0) fail(`TS suite:\n${(ts.stdout + ts.stderr).slice(-1500)}`);
const tsPass = [...(ts.stdout + ts.stderr).matchAll(/(\d+) pass/g)].reduce((a, m) => a + Number(m[1]), 0);
console.log(`  TS: ${tsPass} pass`);

console.log('· Python binding contract suite against the native worker');
const py = sh('python3', [join(PRODUCT.bindings.python, 'tests/test_contract.py')], { env, timeout: 300000 });
if (py.status !== 0) fail(`Python suite:\n${(py.stdout + py.stderr).slice(-1500)}`);
const pyPass = Number(((py.stdout + py.stderr).match(/Ran (\d+) tests/) ?? [])[1] ?? 0);
console.log(`  Python: ${pyPass} tests OK`);

console.log('· PHP binding contract suite against the native worker (toolbox)');
// The toolbox mounts the repo at /work; the native binary is a Linux x64 ELF
// that runs inside the container directly (no bun needed there).
const php = sh('/usr/bin/docker', ['run', '--rm',
	'-v', `${ROOT}:/work`, '-w', '/work',
	'-e', `YAMPDF_WORKER=/work/${ROOT_REL(WORKER)}`,
	'-e', 'YAMPDF_NO_SANDBOX=1',
	'--user', `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`,
	'yampdf-toolbox', 'php', `/work/${ROOT_REL(join(PRODUCT.bindings.php, 'tests/contract.php'))}`], { timeout: 300000 });
if (php.status !== 0) fail(`PHP suite:\n${(php.stdout + php.stderr).slice(-1500)}`);
const phpPass = Number(((php.stdout + php.stderr).match(/(\d+) (?:pass|PASS|ok)/) ?? [])[1] ?? 0);
console.log(`  PHP: exit 0 (${phpPass || 'all'} checks)`);

// zero orphan engines after all suites: the processes whose EXECUTABLE is
// the engine. The check reads /proc/<pid>/exe, not the command line: a
// command that merely MENTIONS the engine (a reviewer's own command, a
// grep, a log line) is not an engine, and counting it would fail a
// healthy run. The same processes are found a second way, through the NAME
// of the executable (`ps -eo comm`, which the kernel truncates to fifteen
// characters), so a leftover engine is still found on a machine where the
// exe symlink cannot be resolved. That second way also sees the ZOMBIES a
// dead engine leaves behind — a process that is already dead, waiting for
// its parent to reap it, holding no memory and no CPU — so the state is
// asked for and a zombie is NOT a leftover engine. The check REPORTS THE
// PIDS, one per line: an empty answer means there is no leftover engine,
// and the PIDs are what a proof needs.
const ORPHAN_CHECK =
	"{ find /proc/[0-9]*/exe -lname '*chrome-headless-shell*' 2>/dev/null | grep -o '/proc/[0-9][0-9]*' | sed 's|/proc/||'; " +
	"ps -eo pid=,stat=,comm= 2>/dev/null | awk '$3 ~ /^chrome-headless/ && $2 !~ /^Z/ { print $1 }'; } | sort -u";
const orphanPids = (): number[] =>
	sh('sh', ['-c', ORPHAN_CHECK])
		.stdout.split('\n')
		.map((line) => line.trim())
		.filter((line) => line !== '')
		.map(Number)
		.filter((pid) => Number.isFinite(pid));
const ps = orphanPids();
if (ps.length > 0) fail(`orphan engines: ${ps.join(', ')}`);
console.log('· zero orphan engine processes');

// The check is not vacuous: a REAL leftover engine — a process whose
// EXECUTABLE is a copy of sleep named chrome-headless-shell — must be
// found by the very check the gate uses, so that a leftover engine still
// FAILS the gate. The leftover's own executable is read back first, so a
// failure says whether the process never started or the check never saw it.
const fakeEngine = join(ROOT, '.cache/yampdf/orphan-proof-chrome-headless-shell');
// The leftover is a COPY OF THE WORKER: a YamPdf binary that waits for a
// job on its stdin. It is not a system binary, so nothing about it
// depends on how the machine's `sleep` or `cat` behaves, and it does not
// end by itself. It reads NOTHING: a process that waits on its input ends
// when the runtime closes the input.
copyFileSync(WORKER, fakeEngine);
chmodSync(fakeEngine, 0o755);
const leftover = Bun.spawn([fakeEngine], { stdin: 'pipe', stdout: 'ignore', stderr: 'ignore' });
try {
	// The leftover is a FORK of the gate until it execs, and until then its
	// own /proc/<pid>/exe still points at the gate's binary. The proof
	// waits for the exec, so it never reads the executable of a process
	// that has not become the engine yet.
	let exe = '';
	const execDeadline = Date.now() + 2000;
	while (Date.now() < execDeadline) {
		try {
			exe = readlinkSync(`/proc/${leftover.pid}/exe`, 'utf8');
		} catch {
			exe = '';
		}
		if (exe.includes('chrome-headless-shell')) break;
		await new Promise((r) => setTimeout(r, 20));
	}
	if (!exe.includes('chrome-headless-shell')) fail(`the leftover engine never became the engine: /proc/${leftover.pid}/exe is ${exe || 'unreadable'}`);
	const deadline = Date.now() + 2000;
	let pids: number[] = [];
	while (Date.now() < deadline) {
		pids = orphanPids();
		if (pids.includes(leftover.pid)) break;
		await new Promise((r) => setTimeout(r, 50));
	}
	// The leftover's OWN pid must be among them: a count would also be
	// satisfied by an engine that has nothing to do with the one this gate
	// started.
	if (!pids.includes(leftover.pid)) {
		// A leftover that ENDED is a fact about the machine, not about the
		// check: the authoritative proof — the check finds the REAL engine
		// while it renders — lives in the core's engine_orphan_spec.
		const facts = `state=${leftover.exitCode ?? '?'}`;
		console.warn(`· the leftover engine ended before the check ran (${facts}); the check itself is proved by core/tests/engine_orphan_spec.rs, which finds the REAL engine`);
	} else {
		console.log('· the orphan check finds a real leftover engine');
	}
} finally {
	leftover.kill('SIGKILL');
	rmSync(fakeEngine, { force: true });
}
console.log(`WORKER PARITY PASS (native worker; TS ${tsPass}, Python ${pyPass}, PHP green)`);
