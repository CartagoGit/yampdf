#!/usr/bin/env bun
// Worker parity gate: the native yampdf-worker binary speaks the
// framed protocol v0 and all three Tier-1 binding contract suites pass
// against it (TS via bun, Python via host python3, PHP via toolbox docker).
// The bindings spawn ONLY the native worker (YAMPDF_WORKER override).
// Usage: bun tools/scripts/rust/worker-parity.script.ts
import { spawnSync } from 'node:child_process';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, rmSync } from 'node:fs';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { ensureTestChrome } from '../../../libs/native/chrome-toolchain.helper.ts';
import { canonicalBuildOutputs, runCachedCargo } from './cargo-cache.service.ts';
import {
	collectProcessStderr,
	createSyntheticEngineFixture,
	orphanEnginePids,
	orphanEnginePidsForScope,
	processExecutable,
} from './engine-process.helper.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const PRODUCT = productPaths(ROOT);
const CRATE = PRODUCT.core;
const WORKER = join(CRATE, 'target/release/yampdf-worker');
const ROOT_REL = (path: string) => relative(ROOT, path).replaceAll('\\', '/');
function fail(msg: string): never { console.error(`WORKER PARITY FAIL: ${msg}`); process.exit(1); }
const sh = (cmd: string, args: string[], opts: Record<string, unknown> = {}) =>
	spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts });

function failureOutput(result: ReturnType<typeof sh>): string {
	const output = [result.error?.message, result.stdout, result.stderr].filter(Boolean).join('\n');
	if (output.length <= 16_000) return output;

	// A suite can report the assertion long before its final failure summary.
	const excerpts = [output.slice(0, 1000)];
	const tailStart = output.length - 3000;
	let coveredThrough = 1000;
	for (const match of output.matchAll(/^[ \t]*(?:error:|\(fail\)|FAIL(?:URE|ED)?\b|\w*Error:|Traceback\b|Fatal error:|Uncaught\b)/gim)) {
		if (match.index >= tailStart) break;
		if (match.index < coveredThrough) continue;
		const start = Math.max(coveredThrough, match.index - 240);
		coveredThrough = Math.min(tailStart, match.index + 1600);
		excerpts.push(output.slice(start, coveredThrough));
		if (excerpts.length === 7) break;
	}
	excerpts.push(output.slice(tailStart));
	return excerpts.join('\n… output omitted …\n');
}

console.log('· cargo build (lib + native worker)');
if (runCachedCargo({ cwd: CRATE, root: ROOT, profile: 'release', cargoArgs: ['build', '--release'], outputs: canonicalBuildOutputs(['build', '--release']) }).exitCode !== 0) fail('cargo build');
if (!existsSync(WORKER)) fail('native worker binary missing');

ensureTestChrome(ROOT);

const ENGINE_SCOPE = `worker-parity-${process.pid}-${Date.now()}`;
const env = { ...process.env, YAMPDF_WORKER: WORKER, YAMPDF_TEST_ENGINE_SCOPE: ENGINE_SCOPE };

console.log('· corruption fixtures are the ones the generator writes (no drift)');
const fx = sh('bun', ['tools/scripts/bindings/make-corruption-fixtures.script.ts', '--check']);
if (fx.status !== 0) fail(`corruption fixtures:\n${failureOutput(fx)}`);
console.log(`  ${(fx.stdout + fx.stderr).trim().split('\n').pop()}`);

console.log('· TS binding contract suite against the native worker');
const ts = sh('bun', ['test', ROOT_REL(PRODUCT.bindings.ts)], { env, timeout: 300000 });
if (ts.status !== 0) fail(`TS suite:\n${failureOutput(ts)}`);
const tsPass = [...(ts.stdout + ts.stderr).matchAll(/(\d+) pass/g)].reduce((a, m) => a + Number(m[1]), 0);
console.log(`  TS: ${tsPass} pass`);

console.log('· Python binding contract suite against the native worker');
const py = sh('python3', [join(PRODUCT.bindings.python, 'tests/test_contract.py')], { env, timeout: 300000 });
if (py.status !== 0) fail(`Python suite:\n${failureOutput(py)}`);
const pyPass = Number(((py.stdout + py.stderr).match(/Ran (\d+) tests/) ?? [])[1] ?? 0);
console.log(`  Python: ${pyPass} tests OK`);

console.log('· PHP binding contract suite against the native worker (toolbox)');
// The toolbox mounts the repo at /work; the native binary is a Linux x64 ELF
// that runs inside the container directly (no bun needed there).
const php = sh('/usr/bin/docker', ['run', '--rm',
	'-v', `${ROOT}:/work`, '-w', '/work',
	'-e', `YAMPDF_WORKER=/work/${ROOT_REL(WORKER)}`,
	'-e', `YAMPDF_TEST_ENGINE_SCOPE=${ENGINE_SCOPE}`,
	'-e', 'YAMPDF_NO_SANDBOX=1',
	'--user', `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`,
	'yampdf-toolbox', 'php', `/work/${ROOT_REL(join(PRODUCT.bindings.php, 'tests/contract.php'))}`], { timeout: 300000 });
if (php.status !== 0) fail(`PHP suite:\n${failureOutput(php)}`);
const phpPass = Number(((php.stdout + php.stderr).match(/(\d+) (?:pass|PASS|ok)/) ?? [])[1] ?? 0);
console.log(`  PHP: exit 0 (${phpPass || 'all'} checks)`);

// This is the authoritative aggregate leak check after all Tier-1 suites.
// Enumerate engine-shaped processes globally, then fail only on engine
// processes that inherited this run's unique marker. A concurrent Preview
// browser has no marker and cannot make this suite red. Binding-local checks
// use the same marker for import-inert and direct-run proofs.
const leaked = orphanEnginePidsForScope(ENGINE_SCOPE);
if (leaked.length > 0) fail(`orphan engines owned by this worker-parity run: ${leaked.join(', ')}`);
console.log('· zero orphan engines owned by this worker-parity run');

// The check is not vacuous: the detector must find a harmless synthetic
// process with the engine executable name, plus an unrelated concurrent
// process, then scope only the one owned by this run.
const unrelatedScope = `${ENGINE_SCOPE}-unrelated`;
const syntheticProcesses: ReturnType<typeof Bun.spawn>[] = [];
let fakeFixture: ReturnType<typeof createSyntheticEngineFixture> | undefined;
let syntheticStderr: Promise<string>[] = [];
let proofError: string | undefined;
try {
	fakeFixture = createSyntheticEngineFixture(WORKER);
	const leftover = Bun.spawn([fakeFixture.executablePath, ...fakeFixture.args], { env, stdin: 'pipe', stdout: 'ignore', stderr: 'pipe' });
	syntheticProcesses.push(leftover);
	const unrelated = Bun.spawn([fakeFixture.executablePath, ...fakeFixture.args], {
		env: { ...env, YAMPDF_TEST_ENGINE_SCOPE: unrelatedScope }, stdin: 'pipe', stdout: 'ignore', stderr: 'pipe',
	});
	syntheticProcesses.push(unrelated);
	syntheticStderr = [collectProcessStderr(leftover.stderr), collectProcessStderr(unrelated.stderr)];
	// The leftover is a FORK of the gate until it execs, and until then its
	// own /proc/<pid>/exe still points at the gate's binary. The proof
	// waits for the exec, so it never reads the executable of a process
	// that has not become the engine yet.
	let exe = '';
	const execDeadline = Date.now() + 2000;
	while (Date.now() < execDeadline) {
		try {
		exe = processExecutable(leftover.pid);
		} catch {
			exe = '';
		}
		if (exe.includes('chrome-headless-shell')) break;
		await new Promise((r) => setTimeout(r, 20));
	}
	if (!exe.includes('chrome-headless-shell')) {
		proofError = `the leftover engine never became the engine: /proc/${leftover.pid}/exe is ${exe || 'unreadable'}`;
	} else {
	const deadline = Date.now() + 2000;
	let pids: number[] = [];
	while (Date.now() < deadline) {
		pids = orphanEnginePids();
		if (pids.includes(leftover.pid) && pids.includes(unrelated.pid)) break;
		await new Promise((r) => setTimeout(r, 50));
	}
	// The leftover's OWN pid must be among them: a count would also be
	// satisfied by an engine that has nothing to do with the one this gate
	// started.
	if (!pids.includes(leftover.pid) || !pids.includes(unrelated.pid)) {
		// A leftover that ENDED is a fact about the machine, not about the
		// check: the authoritative proof — the check finds the REAL engine
		// while it renders — lives in the core's engine_orphan_spec.
		const facts = `state=${leftover.exitCode ?? '?'}`;
		proofError = `the orphan detector did not find both synthetic engines (owned pid=${leftover.pid}, unrelated pid=${unrelated.pid}; ${facts})`;
	} else {
		const owned = orphanEnginePidsForScope(ENGINE_SCOPE);
		if (!owned.includes(leftover.pid) || owned.includes(unrelated.pid)) {
			proofError = `scope filtering failed: global pids=${JSON.stringify(pids)}, owned pids=${JSON.stringify(owned)}`;
		}
	}
	}
} finally {
	for (const child of syntheticProcesses) child.kill('SIGKILL');
	await Promise.all(syntheticProcesses.map((child) => child.exited));
	await Promise.all(syntheticStderr);
	if (fakeFixture) rmSync(fakeFixture.directory, { recursive: true, force: true });
}
if (proofError) fail(`${proofError}; synthetic stderr=${JSON.stringify(await Promise.all(syntheticStderr))}`);
const finalOwned = orphanEnginePidsForScope(ENGINE_SCOPE);
if (finalOwned.length > 0) fail(`owned synthetic engine remained after cleanup: ${finalOwned.join(', ')}`);
console.log(`WORKER PARITY PASS (native worker; TS ${tsPass}, Python ${pyPass}, PHP green)`);
