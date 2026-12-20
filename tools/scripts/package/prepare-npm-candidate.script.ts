#!/usr/bin/env bun
import { spawnSync } from 'node:child_process';

interface PreparationResult { readonly status: number | null; readonly error?: Error }
type PreparationRunner = (command: string, args: readonly string[]) => PreparationResult;

/** A candidate receipt can only be prepared after native activation verification succeeds. */
export function prepareNpmCandidate(execute: PreparationRunner = (command, args) => spawnSync(command, args, { stdio: 'inherit' })): number {
	if (!process.env.YAMPDF_RELEASE_WORKER_DIR) {
		throw new Error('Set YAMPDF_RELEASE_WORKER_DIR to the verified worker assets for the exact GitHub project release');
	}
	const commands = [
		['bun', 'install', '--frozen-lockfile'],
		['cargo', 'build', '--locked', '--release', '--manifest-path', 'product/yampdf/core/Cargo.toml', '--bin', 'yampdf-engine'],
		['bun', 'run', 'fetch-engine'],
		['bun', 'run', 'fetch-engine', 'verify'],
		['bun', 'tools/scripts/package/registry-candidate.script.ts', '--prepare-component=ts'],
	] as const;
	for (const [command, ...args] of commands) {
		const result = execute(command, args);
		if (result.error) throw result.error;
		if (result.status !== 0) return result.status ?? 1;
	}
	return 0;
}

if (import.meta.main) process.exitCode = prepareNpmCandidate();
