#!/usr/bin/env bun
// YamPdf engine provisioning tool — native path. Thin Bun
// wrapper over the Rust engine manager binary (yampdf-engine): the pin,
// verification, lock and activation logic live in core. Builds the
// binary on demand so this stays a single command. Tools convention §3.1.
// Usage: bun tools/scripts/engine/fetch-engine.script.ts [status|pin|verify]
//   status — what the cache holds, without touching it
//   pin    — the pin (version + SHA-256 + URL) the manager enforces
//   verify — re-check an ALREADY installed engine against the pin (exit 1 with
//            the stable diagnostic when it does not match)
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { runCachedCargo } from '../rust/cargo-cache.service.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const CRATE = productPaths(ROOT).core;
const BIN = join(CRATE, 'target', 'release', process.platform === 'win32' ? 'yampdf-engine.exe' : 'yampdf-engine');

if (!existsSync(BIN)) {
	const r = runCachedCargo({ cwd: CRATE, root: ROOT, profile: 'release', cargoArgs: ['build', '--release', '--bin', 'yampdf-engine'], outputs: [process.platform === 'win32' ? 'yampdf-engine.exe' : 'yampdf-engine'], timeoutMs: 600000 });
	if (r.exitCode !== 0) process.exit(r.exitCode);
}
const cmd = ['status', 'pin', 'verify'].includes(process.argv[2] ?? '') ? (process.argv[2] as string) : 'ensure';
const policy = process.env.YAMPDF_ENGINE_POLICY === 'offline' ? 'offline' : 'pinned';
const r = spawnSync(BIN, [cmd, policy], { cwd: ROOT, encoding: 'utf8' });
if (cmd === 'ensure') {
	if (r.status !== 0) { console.error(r.stderr || r.stdout); process.exit(r.status ?? 1); }
	const j = JSON.parse(r.stdout) as { path: string };
	const st = spawnSync(BIN, ['status', policy], { cwd: ROOT, encoding: 'utf8' });
	const s = JSON.parse(st.stdout) as { version: string | null };
	console.log(`engine ready: ${s.version ?? 'unknown'}`);
	console.log(j.path);
} else {
	process.stdout.write(r.stdout ?? '');
	if (r.status !== 0 && r.stderr) process.stderr.write(r.stderr);
	process.exit(r.status ?? 0);
}
