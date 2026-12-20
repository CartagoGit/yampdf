import { expect, test } from 'bun:test';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { markRepositoryCache } from '../cache/repository-cache.service.ts';
import { canonicalBuildOutputs, runLockedCargo } from './cargo-cache.service.ts';
import { cargoTargetIdentity } from './rust-target-identity.service.ts';

test('declares only canonical artifacts for the Cargo command being run', () => {
	const suffix = process.platform === 'win32' ? '.exe' : '';
	const library = process.platform === 'darwin' ? 'libyampdf.dylib' : process.platform === 'win32' ? 'yampdf.dll' : 'libyampdf.so';
	expect(canonicalBuildOutputs(['build', '--release'])).toEqual([library, `yampdf-worker${suffix}`, `yampdf-engine${suffix}`]);
	expect(canonicalBuildOutputs(['build', '--release', '--bin', 'yampdf-engine'])).toEqual([`yampdf-engine${suffix}`]);
	expect(canonicalBuildOutputs(['test', '--release'])).toEqual([]);
});

test('keys clean Cargo output by source, host toolchain and profile, and rejects dirty/custom targets', () => {
	const root = join(import.meta.dir, '../../..');
	const core = join(root, 'product/yampdf/core');
	const release = cargoTargetIdentity(root, core, 'release');
	expect(release).toMatch(/^[a-f0-9]{64}$/u);
	expect(cargoTargetIdentity(root, core, 'debug')).not.toBe(release);
	expect(cargoTargetIdentity(root, core, '../release')).toBeNull();

	const previous = process.env.CARGO_TARGET_DIR;
	process.env.CARGO_TARGET_DIR = join(tmpdir(), 'custom-yampdf-target');
	try { expect(cargoTargetIdentity(root, core, 'release')).toBeNull(); }
	finally {
		if (previous === undefined) delete process.env.CARGO_TARGET_DIR;
		else process.env.CARGO_TARGET_DIR = previous;
	}
});

test('publishes declared artifacts only after Cargo succeeds and preserves them on failure', () => {
	if (process.platform !== 'linux') return;
	const root = mkdtempSync(join(tmpdir(), 'yampdf-cargo-cache-'));
	const core = join(root, 'product/yampdf/core');
	const fakeBin = join(root, 'fake-bin');
	const previousPath = process.env.PATH;
	try {
		mkdirSync(core, { recursive: true });
		mkdirSync(fakeBin);
		writeFileSync(join(core, 'Cargo.toml'), '[package]\nname="fixture"\nversion="0.1.0"\n');
		writeFileSync(join(core, 'build.rs'), 'fn main() {}\n');
		writeFileSync(join(root, '.gitignore'), 'product/yampdf/core/target/\n');
		const git = (...args: string[]) => {
			const result = Bun.spawnSync(['git', '-C', root, ...args]);
			if (result.exitCode !== 0) throw new Error(result.stderr.toString());
		};
		git('init', '-q');
		git('add', '.');
		git('-c', 'user.name=YamPdf test', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture');

		const cargo = join(fakeBin, 'cargo');
		writeFileSync(cargo, `#!/bin/sh\nif [ "$1" = "--version" ]; then echo 'cargo 1.90.0'; exit 0; fi\nif [ "${'${FAKE_CARGO_FAIL:-0}'}" = 1 ]; then exit 23; fi\ntarget=''\nwhile [ "$#" -gt 0 ]; do if [ "$1" = '--target-dir' ]; then shift; target="$1"; fi; shift; done\nmkdir -p "$target/release"\nprintf 'library bytes' > "$target/release/libyampdf.so"\nprintf 'worker bytes' > "$target/release/yampdf-worker"\n`);
		chmodSync(cargo, 0o700);
		process.env.PATH = `${fakeBin}:${previousPath ?? ''}`;
		const identity = cargoTargetIdentity(root, core, 'release');
		if (!identity) throw new Error('fixture Cargo identity unavailable');
		markRepositoryCache(root, 'all-targets', identity, true);
		const cacheRoot = join(root, '.cache/yampdf/all-targets', identity);
		const args = ['build', '--release'];
		expect(runLockedCargo(root, root, identity, 'release', ['libyampdf.so', 'yampdf-worker'], args)).toBe(0);
		const canonical = join(core, 'target/release/yampdf-worker');
		expect(readFileSync(canonical, 'utf8')).toBe('worker bytes');
		writeFileSync(canonical, 'existing canonical worker');
		process.env.FAKE_CARGO_FAIL = '1';
		expect(runLockedCargo(root, root, identity, 'release', ['libyampdf.so', 'yampdf-worker'], args)).toBe(23);
		expect(readFileSync(canonical, 'utf8')).toBe('existing canonical worker');
		expect(readFileSync(join(cacheRoot, '.yampdf-cache-owner.json'), 'utf8')).toContain(identity);
	} finally {
		if (previousPath === undefined) delete process.env.PATH;
		else process.env.PATH = previousPath;
		delete process.env.FAKE_CARGO_FAIL;
		rmSync(root, { recursive: true, force: true });
	}
});
