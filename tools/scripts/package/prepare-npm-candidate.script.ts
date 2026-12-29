#!/usr/bin/env bun
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { productPaths } from '../../../libs/native/product-path.helper.ts';

interface PreparationResult { readonly status: number | null; readonly error?: Error }
type PreparationRunner = (command: string, args: readonly string[]) => PreparationResult;

/** A candidate receipt can only be prepared after native activation verification succeeds. */
export function prepareNpmCandidate(
	execute: PreparationRunner = (command, args) => spawnSync(command, args, { stdio: 'inherit' }),
	stagedEngineSha256?: string,
	root = process.cwd(),
): number {
	if (!process.env.YAMPDF_RELEASE_WORKER_DIR) {
		throw new Error('Set YAMPDF_RELEASE_WORKER_DIR to the verified worker assets for the exact GitHub project release');
	}
	if (stagedEngineSha256 !== undefined) {
		const filename = process.platform === 'win32' ? 'yampdf-engine.exe' : 'yampdf-engine';
		const binary = join(productPaths(root).core, 'target', 'release', filename);
		const staged = lstatSync(binary, { throwIfNoEntry: false });
		if (!/^[a-f0-9]{64}$/u.test(stagedEngineSha256) || !staged?.isFile() || staged.size === 0 || staged.size > 64 * 1024 * 1024
			|| createHash('sha256').update(readFileSync(binary)).digest('hex') !== stagedEngineSha256) {
			throw new Error('The staged engine manager does not match the verified build');
		}
	}
	const commands = [
		['bun', 'install', '--frozen-lockfile'],
		...(stagedEngineSha256 === undefined
			? [['cargo', 'build', '--locked', '--release', '--manifest-path', 'product/yampdf/core/Cargo.toml', '--bin', 'yampdf-engine']]
			: []),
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

if (import.meta.main) {
	const options = process.argv.slice(2);
	const prefix = '--staged-engine-sha256=';
	if (options.length > 1 || (options[0] !== undefined && !options[0].startsWith(prefix))) {
		throw new Error('Expected only the optional staged Preview engine digest');
	}
	process.exitCode = prepareNpmCandidate(undefined, options[0]?.slice(prefix.length));
}
