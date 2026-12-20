#!/usr/bin/env bun
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cacheRoot, createRepositoryFixture, isOwnedRepositoryCache, pruneRepositoryCaches } from '../cache/repository-cache.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { cargoTargetIdentity, needsCargoCheck } from '../rust/rust-target-identity.service.ts';
export { cargoTargetIdentity, needsCargoCheck, rustTargetIdentity } from '../rust/rust-target-identity.service.ts';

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

function cargoCheck(root: string, coreManifest: string, target: string): number {
	return Bun.spawnSync([
		'cargo', 'check', '--locked', '--all-targets', '--manifest-path', coreManifest, '--target-dir', target,
	], { cwd: root, stdout: 'inherit', stderr: 'inherit' }).exitCode;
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
	const identity = sharedRoot ? cargoTargetIdentity(root, core, 'debug') : null;
	if (sharedRoot && identity && process.platform === 'linux'
        && Bun.spawnSync(['flock', '--version']).exitCode === 0
        && (!existsSync(join(cacheRoot(sharedRoot, 'all-targets'), identity)) || isOwnedRepositoryCache(sharedRoot, 'all-targets', identity))) {
        const lifecycle = join(root, 'tools/scripts/cache/repository-cache.script.ts');
        const target = join(cacheRoot(sharedRoot, 'all-targets'), identity);
        try {
            return Bun.spawnSync([process.execPath, lifecycle, '--run-target', sharedRoot, identity, '--',
                'cargo', 'check', '--locked', '--all-targets', '--manifest-path', coreManifest, '--target-dir', target],
                { cwd: root, stdout: 'inherit', stderr: 'inherit' }).exitCode;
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
