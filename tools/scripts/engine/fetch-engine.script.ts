#!/usr/bin/env bun
// YamPdf engine provisioning tool — NATIVE path (r-6d636c78-S1). Thin Bun
// wrapper over the Rust engine manager binary (yampdf-engine): the pin,
// verification, lock and activation logic live in rust-core. Builds the
// binary on demand so this stays a single command. Tools convention §3.1.
// Usage: bun tools/scripts/engine/fetch-engine.script.ts [status|pin]
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const CRATE = join(ROOT, 'rust-core');
const BIN = join(CRATE, 'target/release/yampdf-engine');

if (!existsSync(BIN)) {
	const r = spawnSync('cargo', ['build', '--release', '--bin', 'yampdf-engine'], { cwd: CRATE, stdio: 'inherit', timeout: 600000 });
	if (r.status !== 0) process.exit(r.status ?? 1);
}
const cmd = process.argv[2] === 'status' ? 'status' : process.argv[2] === 'pin' ? 'pin' : 'ensure';
const r = spawnSync(BIN, [cmd, 'pinned'], { cwd: ROOT, encoding: 'utf8' });
if (cmd === 'ensure') {
	if (r.status !== 0) { console.error(r.stderr || r.stdout); process.exit(r.status ?? 1); }
	const j = JSON.parse(r.stdout) as { path: string };
	const st = spawnSync(BIN, ['status', 'pinned'], { cwd: ROOT, encoding: 'utf8' });
	const s = JSON.parse(st.stdout) as { version: string | null };
	console.log(`engine ready: ${s.version ?? 'unknown'}`);
	console.log(j.path);
} else {
	process.stdout.write(r.stdout ?? '');
	process.exit(r.status ?? 0);
}