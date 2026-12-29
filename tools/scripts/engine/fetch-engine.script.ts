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
import { runLocalCargo } from '../rust/cargo-cache.service.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const CRATE = productPaths(ROOT).core;
const BIN = join(CRATE, 'target', 'release', process.platform === 'win32' ? 'yampdf-engine.exe' : 'yampdf-engine');

if (!existsSync(BIN)) {
	const build = runLocalCargo(ROOT, 'engine', 'release');
	if (build.status !== 0) process.exit(build.status);
}
const cmd = ['status', 'pin', 'verify'].includes(process.argv[2] ?? '') ? (process.argv[2] as string) : 'ensure';
const policy = process.env.YAMPDF_ENGINE_POLICY === 'offline' ? 'offline' : 'pinned';
function engineOutput(command: string): string {
	const result = spawnSync(BIN, [command, policy], { cwd: ROOT, encoding: 'utf8' });
	if (result.error || result.status === null) {
		console.error(`Engine manager ${command} could not run: ${result.error?.message ?? result.signal ?? 'no exit status'}`);
		process.exit(1);
	}
	if (result.status !== 0) {
		if (cmd === 'ensure') process.stderr.write(result.stderr || result.stdout);
		else {
			process.stdout.write(result.stdout);
			process.stderr.write(result.stderr);
		}
		process.exit(result.status);
	}
	return result.stdout;
}
const output = engineOutput(cmd);
if (cmd === 'ensure') {
	const j = JSON.parse(output) as { path: string };
	const s = JSON.parse(engineOutput('status')) as { version: string | null };
	console.log(`engine ready: ${s.version ?? 'unknown'}`);
	console.log(j.path);
} else {
	process.stdout.write(output);
}
