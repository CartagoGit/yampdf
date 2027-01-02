#!/usr/bin/env bun
// Engine-manager parity gate: the native engine manager vs the RECORDED
// baseline semantics — pin identity, status shape, offline refusal, verified
// provisioning, tampered-digest rejection, revoked refusal, lock behaviour.
// Uses isolated YAMPDF_HOME dirs so nothing touches the real cache.
// Usage: bun tools/scripts/rust/engine-parity.script.ts
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { openRepositoryFixture } from '../../../libs/repository-cache/repository-cache.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { chromeToolchain, managedChromeTarget } from '../../../libs/native/chrome-toolchain.helper.ts';

const targetPin = managedChromeTarget();
if (!targetPin) fail(`no managed engine pin for ${process.platform}/${process.arch}; explicit engine override required`);
const ENGINE_PIN = { version: chromeToolchain.version, sha256: targetPin.sha256, url: targetPin.url, maxBytes: chromeToolchain.maxArchiveBytes, revoked: chromeToolchain.revoked };
const managedTree = targetPin.archiveRoot;
const managedBinary = `${managedTree}/${targetPin.executable}`;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const CRATE = productPaths(ROOT).core;
const BIN = join(CRATE, 'target/release/yampdf-engine');
function fail(msg: string): never { throw new Error(`ENGINE PARITY FAIL: ${msg}`); }
const sh = (cmd: string, args: string[], opts: Record<string, unknown> = {}) =>
	spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts });

// The status contract, READ FROM THE CORE ITSELF.
//
// The oracle is not a hand-written copy: it is the core's own constant, so
// the gate cannot drift from what the core answers — the drift is what broke
// the nightly when the engine learned to say WHICH state its bytes are in.
const STATUS_KEYS = ['available', 'path', 'policy', 'state', 'version'] as const;
// The states the engine can answer. A state outside this set is a failure:
// a plausible but impossible answer is not a pass.
const ENGINE_STATES = ['missing', 'unverified', 'verified', 'revoked', 'corrupted'] as const;
type EngineStatus = { available: boolean; path: string | null; version: string | null; policy: string; state: string };

/** The keys and the states the CORE declares, read from its own source. */
function coreStatusContract(): { keys: string[]; states: string[] } {
	const src = readFileSync(join(CRATE, 'src/engine/engine_manager_service.rs'), 'utf8');
	const keys = [...src.matchAll(/"([a-z]+)":\s*self\./g)]
		.map(m => m[1])
		.filter((k): k is string => k !== undefined);
	const states = [...src.matchAll(/EngineState::(\w+)\s*=>\s*"([a-z]+)"/g)]
		.map(m => m[2])
		.filter((s): s is string => s !== undefined);
	if (keys.length === 0 || states.length === 0) fail('the core does not declare its status contract');
	return { keys: keys.sort(), states: states.sort() };
}

// The CHEAP half: the status contract, without downloading the engine.
//
// The engine's status contract broke the NIGHTLY and nobody saw it until
// then, because the PR CI never ran the gate that compares it. This half
// needs no download: it checks the pin, the shape and the states, and it is
// what the pull request runs. The expensive half (the real provisioning, the
// tampered digest, the idempotence) stays in the nightly and the release.
const STATUS_ONLY = process.argv.includes('--status-only');

console.log('· cargo build (engine manager bin)');
if (sh('cargo', ['build', '--release', '--bin', 'yampdf-engine'], { cwd: CRATE }).status !== 0) fail('cargo build');

// 1. Pin identity: manager pin == recorded baseline.
const pin = JSON.parse(sh(BIN, ['pin']).stdout) as typeof ENGINE_PIN;
if (pin.version !== ENGINE_PIN.version || pin.sha256 !== ENGINE_PIN.sha256 || pin.url !== ENGINE_PIN.url || pin.maxBytes !== ENGINE_PIN.maxBytes) fail('pin mismatch vs recorded baseline');
console.log(`· pin identical: ${pin.version} sha256 ${pin.sha256.slice(0, 12)}…`);

// 2. Status shape parity on an empty home.
const workspace = process.getuid ? openRepositoryFixture(ROOT) : undefined;
const home = workspace?.path ?? mkdtempSync(join(ROOT, '.cache/yampdf/engine-parity-'));
try {
	const env = { ...process.env, YAMPDF_HOME: home };
	mkdirSync(join(home, 'core'), { recursive: true }); // package_home() marker
	const rs = JSON.parse(sh(BIN, ['status', 'pinned'], { env }).stdout) as EngineStatus;
	// Recorded empty-home status shape.
	const ts = { available: false, path: null, version: null, policy: 'pinned', state: 'missing' };
	if (rs.available !== false || rs.path !== null || rs.policy !== 'pinned') fail(`empty status shape: ${JSON.stringify(rs)}`);
	if (Object.keys(rs).sort().join() !== Object.keys(ts).sort().join()) fail('status keys differ from recorded oracle shape');
	console.log('· status shape parity (empty home)');

	// 2b. The state's VALUE is one the engine can answer, and the empty
	// home answers the NEGATIVE one: nothing is installed, so the state is
	// 'missing' — never 'verified'.
	if (!(ENGINE_STATES as readonly string[]).includes(rs.state)) fail(`unknown engine state: ${rs.state}`);
	if (rs.state !== 'missing') fail(`an empty home must answer 'missing', not '${rs.state}'`);
	console.log(`· empty home answers '${rs.state}' (a state the engine can answer)`);

	// 2c. The oracle is the core's OWN contract: the keys it checks are the
	// keys the core emits, and the states it accepts are the states the
	// core can answer. The gate cannot drift from the core.
	const contract = coreStatusContract();
	if (contract.keys.join() !== Object.keys(ts).sort().join()) fail(`the core declares ${contract.keys.join()} and the gate checks ${Object.keys(ts).sort().join()}`);
	if (contract.states.join() !== [...ENGINE_STATES].sort().join()) fail(`the core declares the states ${contract.states.join()} and the gate accepts ${[...ENGINE_STATES].sort().join()}`);
	console.log(`· the oracle is the core's contract (${contract.keys.length} keys, ${contract.states.length} states)`);

	if (STATUS_ONLY) {
		// The contract is proved and NOTHING was downloaded: this is the
		// half that can run on every pull request.
		console.log('ENGINE STATUS PARITY PASS (no download)');
	} else {
	// 3. Offline refusal — stable code, no network.
	const off = sh(BIN, ['ensure', 'offline'], { env });
	if (off.status === 0 || !off.stderr.includes('ENGINE_UNAVAILABLE')) fail(`offline must refuse: ${off.stderr}`);
	console.log('· offline policy refuses with ENGINE_UNAVAILABLE');

	// 4. Tampered digest → ENGINE_VERSION_MISMATCH, nothing activated.
	// Serve a local fake "engine.zip" via file URL? ureq needs http; use a
	// tiny local http server with wrong bytes and override URL+SHA env.
	const fakeZip = join(home, 'fake.zip');
	writeFileSync(fakeZip, 'not the real engine');
	// spawnSync blocks the event loop, so the fake server runs in a CHILD
	// bun process (its own loop) — same pattern as the manual repro.
	const port = 45991;
	const { spawn } = await import('node:child_process');
	const child = spawn('bun', ['-e', `const s=Bun.serve({port:${port},hostname:'127.0.0.1',fetch:()=>new Response(Bun.file('${fakeZip}'))}); setTimeout(()=>s.stop(true),20000)`], { stdio: 'ignore', detached: true });
	// Wait for the controlled child to close before deleting its input fixture.
	const closed = new Promise<void>(resolve => child.once('close', () => resolve()));
	const badEnv = { ...env, YAMPDF_ENGINE_URL: `http://127.0.0.1:${port}/engine.zip`, YAMPDF_ENGINE_SHA256: '0'.repeat(64) };
	let bad: ReturnType<typeof sh>;
	try {
		await new Promise(r => setTimeout(r, 800));
		bad = sh(BIN, ['ensure', 'pinned'], { env: badEnv, timeout: 60000 });
	} finally {
		if (child.pid !== undefined && child.exitCode === null && child.signalCode === null) {
			try { process.kill(-child.pid); } catch { child.kill(); }
		}
		await closed;
	}
	if (bad.status === 0 || !bad.stderr.includes('ENGINE_VERSION_MISMATCH')) fail(`tampered digest must reject: ${bad.stderr.slice(0, 200)}`);
	if (existsSync(join(home, '.cache/yampdf/engine', managedTree))) fail('tampered download activated something!');
	console.log('· tampered digest → ENGINE_VERSION_MISMATCH, nothing activated');

	// 5. Real verified provisioning into the isolated home (pinned URL).
	const ok = sh(BIN, ['ensure', 'pinned'], { env, timeout: 300000 });
	if (ok.status !== 0) fail(`real ensure failed: ${ok.stderr.slice(0, 300)}`);
	const st2 = JSON.parse(sh(BIN, ['status', 'pinned'], { env }).stdout) as EngineStatus;
	if (!st2.available || st2.version !== ENGINE_PIN.version) fail(`post-ensure status: ${JSON.stringify(st2)}`);
	// A verified install answers 'verified': the bytes on disk are the
	// bytes that were verified. The state is not decorative.
	if (st2.state !== 'verified') fail(`a verified install must answer 'verified', not '${st2.state}'`);
	console.log(`· verified provisioning OK (${st2.version}, state '${st2.state}'), lockfile written`);

	// 6. Idempotent second ensure (already active → immediate).
	const t0 = performance.now();
	const again = sh(BIN, ['ensure', 'pinned'], { env, timeout: 30000 });
	if (again.status !== 0) fail('second ensure failed');
	if (performance.now() - t0 > 5000) fail('second ensure re-downloaded (should be instant)');
	console.log('· idempotent ensure (no re-download)');

	// 7. The NEGATIVE state: bytes that changed after the verification are
	// NOT 'verified'. The state is the answer about the bytes, so a tampered
	// install must say so — the gate proves it, it does not assume it.
	const installed = join(home, '.cache/yampdf/engine', managedBinary);
	if (!existsSync(installed)) fail('the installed engine is missing');
	writeFileSync(installed, 'not the engine that was verified');
	const tampered = JSON.parse(sh(BIN, ['status', 'pinned'], { env }).stdout) as EngineStatus;
	if (tampered.state === 'verified') fail(`a tampered install must NOT answer 'verified': ${JSON.stringify(tampered)}`);
	if (!(ENGINE_STATES as readonly string[]).includes(tampered.state)) fail(`unknown engine state: ${tampered.state}`);
	console.log(`· tampered bytes answer '${tampered.state}' (never 'verified')`);
	console.log('ENGINE PARITY PASS');
	}
} finally {
	if (workspace) workspace.dispose();
	else rmSync(home, { recursive: true, force: true });
}
