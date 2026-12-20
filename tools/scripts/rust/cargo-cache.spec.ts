import { expect, test } from 'bun:test';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { markRepositoryCache } from '../cache/repository-cache.service.ts';
import { canonicalBuildOutputs, publishArtifacts, runCachedCargo, runLockedCargo } from './cargo-cache.service.ts';
import { cargoTargetIdentity, configuredCargoTargetDirectory } from './rust-target-identity.service.ts';

test('declares only canonical artifacts for the Cargo command being run', () => {
	const suffix = process.platform === 'win32' ? '.exe' : '';
	const library = process.platform === 'darwin' ? 'libyampdf.dylib' : process.platform === 'win32' ? 'yampdf.dll' : 'libyampdf.so';
	expect(canonicalBuildOutputs(['build', '--release'])).toEqual([library, `yampdf-worker${suffix}`, `yampdf-engine${suffix}`]);
	expect(canonicalBuildOutputs(['build', '--release', '--bin', 'yampdf-engine'])).toEqual([`yampdf-engine${suffix}`]);
	expect(canonicalBuildOutputs(['test', '--release'])).toEqual([]);
	expect(canonicalBuildOutputs(['build', '--release', '--lib'])).toEqual([library]);
	expect(canonicalBuildOutputs(['build', '--release', '--lib', '--bin', 'yampdf-engine'])).toEqual([library, `yampdf-engine${suffix}`]);
	expect(canonicalBuildOutputs(['build', '--release', '--target', 'x86_64-pc-windows-msvc'])).toEqual(['yampdf.dll', 'yampdf-worker.exe', 'yampdf-engine.exe']);
});

test('keys clean Cargo output by source, host toolchain and profile, and rejects dirty/custom targets', () => {
	const root = join(import.meta.dir, '../../..');
	const core = join(root, 'product/yampdf/core');
	const release = cargoTargetIdentity(root, core, 'release');
	expect(release).toMatch(/^[a-f0-9]{64}$/u);
	expect(cargoTargetIdentity(root, core, 'debug')).not.toBe(release);
	expect(cargoTargetIdentity(root, core, '../release')).toBeNull();

	const previousFlags = process.env.CARGO_BUILD_RUSTFLAGS;
	process.env.CARGO_BUILD_RUSTFLAGS = '-C opt-level=1';
	try { expect(cargoTargetIdentity(root, core, 'release')).not.toBe(release); }
	finally { if (previousFlags === undefined) delete process.env.CARGO_BUILD_RUSTFLAGS; else process.env.CARGO_BUILD_RUSTFLAGS = previousFlags; }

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
		writeFileSync(cargo, `#!/bin/sh\nif [ "$1" = "--version" ]; then echo 'cargo 1.90.0'; exit 0; fi\nif [ "${'${FAKE_CARGO_FAIL:-0}'}" = 1 ]; then exit 23; fi\ntarget="${'${CARGO_TARGET_DIR:-}'}"\nwhile [ "$#" -gt 0 ]; do if [ "$1" = '--target-dir' ]; then shift; target="$1"; fi; shift; done\ntest -n "$target" || exit 99\nif [ -n "${'${FAKE_CARGO_TARGET_RECORD:-}'}" ]; then printf '%s' "$target" > "$FAKE_CARGO_TARGET_RECORD"; fi\nmkdir -p "$target/release"\nprintf 'library bytes' > "$target/release/libyampdf.so"\nprintf 'worker bytes' > "$target/release/yampdf-worker"\n`);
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
		delete process.env.FAKE_CARGO_FAIL;
		const targetRecord = join(root, 'target-record');
		process.env.FAKE_CARGO_TARGET_RECORD = targetRecord;
		const previousRustFlags = process.env.RUSTFLAGS;
		process.env.RUSTFLAGS = '-C opt-level=1';
		try {
			const occupiedIdentity = cargoTargetIdentity(root, core, 'release');
			if (!occupiedIdentity) throw new Error('Expected distinct occupied fixture identity');
			const occupied = join(root, '.cache/yampdf/all-targets', occupiedIdentity);
			mkdirSync(occupied);
			writeFileSync(join(occupied, 'foreign'), 'preserve');
			const result = runCachedCargo({ cwd: core, root, profile: 'release', cargoArgs: args, outputs: ['libyampdf.so', 'yampdf-worker'] });
			expect(result.shared).toBe(false);
			expect(result.exitCode).toBe(0);
			expect(readFileSync(join(occupied, 'foreign'), 'utf8')).toBe('preserve');
			expect(readdirSync(occupied)).toEqual(['foreign']);
			expect(existsSync(readFileSync(targetRecord, 'utf8'))).toBe(false);
		} finally {
			if (previousRustFlags === undefined) delete process.env.RUSTFLAGS;
			else process.env.RUSTFLAGS = previousRustFlags;
		}
		writeFileSync(join(core, 'build.rs'), 'fn main() { /* changed */ }\n');
		const dirty = runCachedCargo({ cwd: core, root, profile: 'release', cargoArgs: args, outputs: ['libyampdf.so', 'yampdf-worker'] });
		expect(dirty.exitCode).toBe(0);
		expect(dirty.shared).toBe(false);
		const disposable = readFileSync(targetRecord, 'utf8');
		expect(disposable).toContain('/.cache/yampdf/generated-test-tmp/fixture-');
		expect(existsSync(disposable)).toBe(false);
		expect(readFileSync(canonical, 'utf8')).toBe('worker bytes');
		const custom = join(root, 'caller-owned');
		const previousTarget = process.env.CARGO_TARGET_DIR;
		process.env.CARGO_TARGET_DIR = custom;
		try {
			writeFileSync(canonical, 'existing canonical worker');
			const explicit = runCachedCargo({ cwd: core, root, profile: 'release', cargoArgs: args, outputs: ['libyampdf.so', 'yampdf-worker'] });
			expect(explicit.targetDirectory).toBe(custom);
			expect(readFileSync(join(custom, 'release/yampdf-worker'), 'utf8')).toBe('worker bytes');
			expect(readFileSync(canonical, 'utf8')).toBe('existing canonical worker');
		} finally {
			if (previousTarget === undefined) delete process.env.CARGO_TARGET_DIR;
			else process.env.CARGO_TARGET_DIR = previousTarget;
		}

	} finally {
		if (previousPath === undefined) delete process.env.PATH;
		else process.env.PATH = previousPath;
		delete process.env.FAKE_CARGO_FAIL;
		delete process.env.FAKE_CARGO_TARGET_RECORD;
		rmSync(root, { recursive: true, force: true });
	}
});


test('partial publication rollback restores the original artifact set and removes private staging', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-cargo-rollback-'));
	const core = join(root, 'core');
	const canonical = join(core, 'target/release');
	const target = join(root, 'cache');
	try {
		mkdirSync(canonical, { recursive: true });
		mkdirSync(join(target, 'release'), { recursive: true });
		for (const name of ['libyampdf.so', 'yampdf-worker']) {
			writeFileSync(join(canonical, name), `old ${name}`);
			writeFileSync(join(target, 'release', name), `new ${name}`);
		}
		let replacements = 0;
		expect(() => publishArtifacts(core, target, 'release', ['libyampdf.so', 'yampdf-worker'], (from, to) => {
			if (++replacements === 2) throw new Error('injected rename failure');
			renameSync(from, to);
		})).toThrow('injected rename failure');
		expect(readFileSync(join(canonical, 'libyampdf.so'), 'utf8')).toBe('old libyampdf.so');
		expect(readFileSync(join(canonical, 'yampdf-worker'), 'utf8')).toBe('old yampdf-worker');
		expect(readdirSync(canonical).sort()).toEqual(['libyampdf.so', 'yampdf-worker']);
	} finally { rmSync(root, { recursive: true, force: true }); }
});


test('honors config-relative and inline caller-owned target directories', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-cargo-config-'));
	const core = join(root, 'core');
	try {
		mkdirSync(join(root, '.cargo'), { recursive: true });
		mkdirSync(core);
		writeFileSync(join(root, '.cargo/config.toml'), '[build]\ntarget-dir = "caller-target"\n');
		expect(configuredCargoTargetDirectory(core, [])).toBe(join(root, 'caller-target'));
		expect(configuredCargoTargetDirectory(core, ['build.target-dir="inline"'])).toBe(join(core, 'inline'));
	} finally { rmSync(root, { recursive: true, force: true }); }
});

test('concurrent different cached builds publish one coherent canonical output set', async () => {
	if (process.platform !== 'linux' || !Bun.which('flock')) return;
	const root = mkdtempSync(join(tmpdir(), 'yampdf-cargo-concurrent-'));
	const core = join(root, 'core');
	const service = join(import.meta.dir, 'cargo-cache.service.ts');
	try {
		mkdirSync(core);
		const targets = ['first', 'second'].map(name => {
			const target = join(root, name);
			mkdirSync(join(target, 'release'), { recursive: true });
			for (const artifact of ['libyampdf.so', 'yampdf-worker']) writeFileSync(join(target, 'release', artifact), name);
			return target;
		});
		const processes = targets.map(target => Bun.spawn([process.execPath, '-e',
			`import { publishCanonicalArtifacts } from ${JSON.stringify(service)}; publishCanonicalArtifacts(...process.argv.slice(1,4), 'release', ['libyampdf.so','yampdf-worker']);`, root, core, target],
		{ stdout: 'pipe', stderr: 'pipe' }));
		const results = await Promise.all(processes.map(async child => ({ code: await child.exited, stderr: await new Response(child.stderr).text() })));
		for (const result of results) expect(result, result.stderr).toMatchObject({ code: 0 });
		const canonical = join(core, 'target/release');
		const library = readFileSync(join(canonical, 'libyampdf.so'), 'utf8');
		expect(['first', 'second']).toContain(library);
		expect(readFileSync(join(canonical, 'yampdf-worker'), 'utf8')).toBe(library);
		expect(readdirSync(canonical).sort()).toEqual(['libyampdf.so', 'yampdf-worker']);
		expect(readdirSync(join(root, '.cache/yampdf/repository-cache-locks'))).toHaveLength(1);
	} finally { rmSync(root, { recursive: true, force: true }); }
});
