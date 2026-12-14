#!/usr/bin/env bun
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');

if (!process.env.YAMPDF_RELEASE_WORKER_DIR) {
	throw new Error('Set YAMPDF_RELEASE_WORKER_DIR to the verified worker assets for the exact GitHub project release');
}

const commands = [
	['bun', 'install', '--frozen-lockfile'],
	['cargo', 'build', '--locked', '--release', '--manifest-path', 'product/yampdf/core/Cargo.toml', '--bin', 'yampdf-engine'],
	['bun', 'run', 'fetch-engine'],
	['bun', 'tools/scripts/package/registry-candidate.script.ts', '--prepare-component=ts'],
] as const;

for (const [command, ...args] of commands) {
	const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
	if (result.error) throw result.error;
	if (result.status !== 0) process.exit(result.status ?? 1);
}
