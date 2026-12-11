#!/usr/bin/env bun
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { productPaths } from '../../../libs/native/product-path.helper.ts';

const RUST_INPUT = /^(?:core\/|product\/yampdf\/core\/|fixtures\/|\.cargo\/|rust-toolchain(?:\.toml)?$|Cargo\.(?:toml|lock)$)/;
const GATE_INPUTS = new Set([
	'delendai.config.json',
	'.github/workflows/pr.yml',
	'tools/scripts/ci/rust-all-targets.script.ts',
]);

export function needsCargoCheck(changedPaths: readonly string[] | null): boolean {
	return changedPaths === null || changedPaths.length === 0
		|| changedPaths.some((path) => RUST_INPUT.test(path) || GATE_INPUTS.has(path));
}

function git(...args: string[]): string | null {
	const result = Bun.spawnSync(['git', ...args]);
	return result.exitCode === 0 ? result.stdout.toString() : null;
}

function candidateDelta(sharedRoot: string | null): string[] | null {
	const root = git('rev-parse', '--show-toplevel')?.trim();
	if (!root || !sharedRoot || dirname(root) !== join(sharedRoot, '.cache', 'delendai', 'certify')) {
		return null;
	}
	// The shared-checkout merge profile gives the certification commit the
	// integration SHA as its first parent. Other layouts run the full check.
	const parents = git('rev-list', '--parents', '-1', 'HEAD')?.trim().split(' ');
	if (parents?.length !== 3) return null;
	const paths = git('diff', '--no-renames', '--name-only', '-z', 'HEAD^1', 'HEAD');
	return paths?.split('\0').filter(Boolean) ?? null;
}

function run(): number {
	const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
	const coreManifest = join(productPaths(root).core, 'Cargo.toml');
	const commonDir = git('rev-parse', '--path-format=absolute', '--git-common-dir')?.trim();
	const sharedRoot = commonDir ? dirname(commonDir) : null;
	if (!needsCargoCheck(candidateDelta(sharedRoot))) {
		console.log('Rust all-target check: certified merge changes no Rust input');
		return 0;
	}
	const target = sharedRoot ? ['--target-dir', join(sharedRoot, '.cache', 'yampdf', 'all-targets')] : [];
	const check = Bun.spawnSync([
		'cargo', 'check', '--locked', '--all-targets', '--manifest-path', coreManifest, ...target,
	], { stdout: 'inherit', stderr: 'inherit' });
	return check.exitCode;
}

if (import.meta.main) {
	try {
		process.exitCode = run();
	} catch (error) {
		console.error('Rust all-target check could not run:', error);
		process.exitCode = 1;
	}
}
