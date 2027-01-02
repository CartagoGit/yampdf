#!/usr/bin/env bun
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cacheRoot, createRepositoryFixture, isOwnedRepositoryCache, pruneRepositoryCaches } from '../cache/repository-cache.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';

const RUST_INPUT = /^(?:core\/|product\/yampdf\/core\/|fixtures\/|\.cargo\/|rust-toolchain(?:\.toml)?$|Cargo\.(?:toml|lock)$)/;
const GATE_INPUTS = new Set([
	'delendai.config.json',
	'.github/workflows/pr.yml',
	'tools/scripts/ci/rust-all-targets.script.ts',
	'tools/scripts/cache/repository-cache.service.ts',
	'tools/scripts/cache/repository-cache.script.ts',
]);

export function needsCargoCheck(changedPaths: readonly string[] | null): boolean {
	return changedPaths === null || changedPaths.length === 0
		|| changedPaths.some((path) => RUST_INPUT.test(path) || GATE_INPUTS.has(path));
}

function git(cwd: string, ...args: string[]): string | null {
	const result = Bun.spawnSync(['git', ...args], { cwd });
	return result.exitCode === 0 ? result.stdout.toString() : null;
}

function candidateDelta(checkout: string, sharedRoot: string | null): string[] | null {
	const root = git(checkout, 'rev-parse', '--show-toplevel')?.trim();
	if (!root || !sharedRoot || dirname(root) !== join(sharedRoot, '.cache', 'delendai', 'certify')) {
		return null;
	}
	// The shared-checkout merge profile gives the certification commit the
	// integration SHA as its first parent. Other layouts run the full check.
	const parents = git(checkout, 'rev-list', '--parents', '-1', 'HEAD')?.trim().split(' ');
	if (parents?.length !== 3) return null;
	const paths = git(checkout, 'diff', '--no-renames', '--name-only', '-z', 'HEAD^1', 'HEAD');
	return paths?.split('\0').filter(Boolean) ?? null;
}

/** Share Cargo build output only when the tracked build inputs are identical. */
export function rustTargetIdentity(checkout: string, coreDirectory: string): string | null {
	const core = relative(checkout, coreDirectory).split(sep).join('/');
	if (!core || core === '..' || core.startsWith('../') || isAbsolute(core)) return null;
	const inputs = [core, 'fixtures', '.cargo', '.gitattributes', 'Cargo.toml', 'Cargo.lock', 'rust-toolchain', 'rust-toolchain.toml'];
	const status = git(checkout, 'status', '--porcelain', '-z', '--untracked-files=normal', '--ignored=matching', '--', ...inputs);
	if (status === null || status.split('\0').some((entry) => entry && !entry.startsWith(`!! ${core}/target/`))) return null;
	const objects = git(checkout, 'ls-tree', '-z', 'HEAD', '--', ...inputs);
	if (!objects?.split('\0').some((entry) => entry.endsWith(`\t${core}`))) return null;
	return createHash('sha256').update(objects).digest('hex');
}

function cargoCheck(root: string, coreManifest: string, target: string): number {
	return Bun.spawnSync([
		'cargo', 'check', '--locked', '--all-targets', '--manifest-path', coreManifest, '--target-dir', target,
	], { cwd: root, stdout: 'inherit', stderr: 'inherit' }).exitCode ?? 1;
}

function run(): number {
	const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
	const core = productPaths(root).core;
	const coreManifest = join(core, 'Cargo.toml');
	const commonDir = git(root, 'rev-parse', '--path-format=absolute', '--git-common-dir')?.trim();
	const sharedRoot = commonDir ? dirname(commonDir) : null;
	if (!needsCargoCheck(candidateDelta(root, sharedRoot))) {
		console.log('Rust all-target check: certified merge changes no Rust input');
		return 0;
	}
	const identity = sharedRoot ? rustTargetIdentity(root, core) : null;
	if (sharedRoot && identity && process.platform === 'linux'
        && Bun.spawnSync(['flock', '--version']).exitCode === 0
        && (!existsSync(join(cacheRoot(sharedRoot, 'all-targets'), identity)) || isOwnedRepositoryCache(sharedRoot, 'all-targets', identity))) {
        const lifecycle = join(root, 'tools/scripts/cache/repository-cache.script.ts');
        const target = join(cacheRoot(sharedRoot, 'all-targets'), identity);
        try {
            return Bun.spawnSync([process.execPath, lifecycle, '--run-target', sharedRoot, identity, '--',
                'cargo', 'check', '--locked', '--all-targets', '--manifest-path', coreManifest, '--target-dir', target],
                { cwd: root, stdout: 'inherit', stderr: 'inherit' }).exitCode ?? 1;
        } finally {
            // Failures to reclaim space must never invalidate a successful compiler check.
            try { pruneRepositoryCaches(sharedRoot, lifecycle, identity); }
            catch (error) { console.error('Owned cache cleanup deferred:', String(error)); }
        }
    }
	const target = process.platform === 'linux'
        ? createRepositoryFixture(sharedRoot ?? root)
        : mkdtempSync(join(tmpdir(), 'yampdf-all-targets-'));
	try {
		return cargoCheck(root, coreManifest, target);
	} finally {
		rmSync(target, { recursive: true, force: true });
	}
}

if (import.meta.main) {
	try {
		process.exitCode = run();
	} catch (error) {
		console.error('Rust all-target check could not run:', error);
		process.exitCode = 1;
	}
}
