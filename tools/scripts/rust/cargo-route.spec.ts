import { expect, test } from 'bun:test';
import { dlopen, FFIType } from 'bun:ffi';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cargoTargetKey, runLocalCargo } from './cargo-cache.service.ts';
import { chooseCargoRoute, localToolboxTag, toolboxCargoArgs, verifyToolboxOutputs } from './cargo-route.service.ts';

const platform = 'linux-x64-glibc';
const image = 'sha256:' + 'b'.repeat(64);

test('local qualification can select only a tag of the shared toolbox', () => {
	expect(localToolboxTag({})).toBe('yampdf-toolbox');
	expect(localToolboxTag({ YAMPDF_TOOLBOX_IMAGE: 'yampdf-toolbox:qualification' })).toBe('yampdf-toolbox:qualification');
	for (const tag of ['remote/image', 'yampdf-toolbox:', '--format', 'yampdf-toolbox:bad/tag']) {
		expect(() => localToolboxTag({ YAMPDF_TOOLBOX_IMAGE: tag })).toThrow('local yampdf-toolbox');
	}
});

test('only missing Cargo or an explicit developer request selects the toolbox', () => {
	expect(chooseCargoRoute({}, true, 'windows-x64')).toBe('host');
	expect(chooseCargoRoute({}, false, platform)).toBe('toolbox');
	expect(chooseCargoRoute({ YAMPDF_TOOLCHAIN: 'toolbox' }, true, platform)).toBe('toolbox');
	expect(chooseCargoRoute({ YAMPDF_TOOLCHAIN: 'host' }, true, platform)).toBe('host');
	expect(() => chooseCargoRoute({ YAMPDF_TOOLCHAIN: 'host' }, false, platform)).toThrow('Host Cargo');
	expect(() => chooseCargoRoute({ CI: 'true' }, false, platform)).toThrow('Host Cargo');
	expect(() => chooseCargoRoute({ YAMPDF_TOOLCHAIN: 'typo' }, true, platform)).toThrow('YAMPDF_TOOLCHAIN');
	for (const target of ['macos-x64', 'windows-x64', 'linux-arm64-glibc', 'linux-x64-musl', undefined]) {
		expect(() => chooseCargoRoute({}, false, target)).toThrow('Linux x64 glibc');
		expect(() => chooseCargoRoute({ YAMPDF_TOOLCHAIN: 'toolbox' }, true, target)).toThrow('Linux x64 glibc');
	}
	expect(() => chooseCargoRoute({ CARGO_BUILD_TARGET: 'x86_64-pc-windows-gnu' }, false, platform)).toThrow('Unset CARGO_BUILD_TARGET');
});

test.skipIf(process.platform !== 'linux')('toolbox inputs isolate compiler writes and pin the cache to the inspected image', () => {
	const args = toolboxCargoArgs(image, '/checkout/core', '/cache/private', {
		CARGO_NET_OFFLINE: 'true', RUSTFLAGS: '-C debuginfo=1', CARGO_REGISTRY_TOKEN: 'unrelated-secret',
	}, 'test-cargo');
	expect(args).toContain('--pull=never');
	expect(args[args.indexOf('--network') + 1]).toBe('none');
	expect(args[args.indexOf('--user') + 1]).toBe(`${process.getuid!()}:${process.getgid!()}`);
	expect(args).toContain('type=bind,src=/checkout/core,dst=/work,readonly');
	expect(args).toContain('type=bind,src=/cache/private,dst=/build');
	expect(args).toContain('CARGO_HOME=/build/cargo');
	expect(args).toContain('RUSTFLAGS=-C debuginfo=1');
	expect(args.join(' ')).not.toContain('unrelated-secret');
	expect(args.slice(-3)).toEqual([image, 'cargo', '--offline']);
	expect(() => toolboxCargoArgs('mutable:tag', '/core', '/cache', {}, 'test-cargo')).toThrow('Invalid');
	expect(() => toolboxCargoArgs(image, '/core,readonly', '/cache', {}, 'test-cargo')).toThrow('Invalid');
	const key = (identity: string[]) => cargoTargetKey('same-tree', 'debug', identity, {});
	expect(key(['toolbox', image])).not.toBe(key(['host', image]));
	expect(key(['toolbox', image])).not.toBe(key(['toolbox', 'different']));
	expect(() => verifyToolboxOutputs(import.meta.dir, ['cargo-route.spec.ts'])).toThrow('Cannot load toolbox output');
});

test.skipIf(process.platform !== 'linux')('the signing smoke exposes just the installed worker in an offline read-only mount', () => {
	const signingWorker = import.meta.path;
	const args = toolboxCargoArgs(image, '/source', '/cache', { CARGO_NET_OFFLINE: 'true', YAMPDF_SIGNER_CONFIG: '/private' },
		'test-cargo', { signingWorker });
	expect(args).toContain(`type=bind,src=${signingWorker},dst=/installed/yampdf-worker,readonly`);
	expect(args).toContain('YAMPDF_SIGNING_TEST_WORKER=/installed/yampdf-worker');
	expect(args.join(' ')).not.toContain('/private');
	expect(() => toolboxCargoArgs(image, '/source', '/cache', {}, 'test-cargo', { signingWorker })).toThrow('offline');
});

function fixture(): string {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-rust-route-'));
	mkdirSync(join(root, 'releases'));
	mkdirSync(join(root, 'core/src/bin'), { recursive: true });
	writeFileSync(join(root, 'releases/components.json'), JSON.stringify({ components: {
		core: { path: 'core' }, ts: { path: 'ts' }, python: { path: 'python' }, php: { path: 'php' },
	} }));
	writeFileSync(join(root, 'core/Cargo.toml'), '[package]\nname = "yampdf"\nversion = "1.0.0"\nedition = "2021"\n[lib]\ncrate-type = ["cdylib"]\n');
	writeFileSync(join(root, 'core/Cargo.lock'), 'version = 4\n\n[[package]]\nname = "yampdf"\nversion = "1.0.0"\n');
	writeFileSync(join(root, 'core/src/lib.rs'), '#[no_mangle] pub extern "C" fn fixture() -> u32 { 42 }\n');
	for (const name of ['yampdf', 'yampdf-worker', 'yampdf-engine']) {
		writeFileSync(join(root, `core/src/bin/${name}.rs`), `fn main() { println!("${name}"); }\n`);
	}
	return root;
}

test.skipIf(process.platform !== 'linux')('a host compilation error is returned without trying Docker', () => {
	const root = fixture();
	try {
		writeFileSync(join(root, 'cargo'), '#!/bin/sh\nexit 37\n', { mode: 0o700 });
		const result = runLocalCargo(root, 'build', 'debug', 'pipe', { PATH: `${root}:/usr/bin:/bin` });
		expect(result.status).toBe(37);
		expect(result.out).toContain('host Cargo');
		expect(result.out).not.toContain('toolbox');
	} finally { rmSync(root, { recursive: true, force: true }); }
});

test.skipIf(process.platform !== 'linux' || process.arch !== 'x64')('an unavailable local daemon reports both routes without a build or pull', () => {
	const root = fixture();
	try {
		const result = runLocalCargo(root, 'build', 'debug', 'pipe', { PATH: root, DOCKER_HOST: `unix://${root}/missing.sock` });
		expect(result.status).toBe(1);
		expect(result.out).toContain('toolbox');
		expect(result.out).toContain('host Cargo');
		expect(existsSync(join(root, 'core/target'))).toBe(false);
	} finally { rmSync(root, { recursive: true, force: true }); }
});

test.skipIf(process.env.YAMPDF_TEST_CARGO_TOOLBOX !== '1')('offline toolbox builds loadable artifacts and updates only the engine when requested', () => {
	const root = fixture();
	try {
		// Exercise the real cache lifecycle without sharing a repository with the caller.
		const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
		writeFileSync(join(root, '.gitignore'), 'core/target/\n.cache/\n');
		git('init', '-q');
		git('add', '.');
		git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'Fixture');
		symlinkSync(Bun.which('git')!, join(root, 'git'));
		symlinkSync(Bun.which('flock')!, join(root, 'flock'));
		const env = { PATH: root, CARGO_NET_OFFLINE: 'true' };
		const bin = join(root, 'core/target/debug');
		const build = runLocalCargo(root, 'build', 'debug', 'pipe', env);
		if (build.status !== 0) throw new Error(build.out);
		expect(build.out).toContain('Rust toolbox');
		for (const name of ['yampdf', 'yampdf-engine', 'yampdf-worker', 'libyampdf.so']) {
			const file = join(bin, name);
			expect(statSync(file).uid).toBe(process.getuid!());
			if (name !== 'libyampdf.so') expect(spawnSync(file, [], { encoding: 'utf8' }).stdout.trim()).toBe(name);
		}
		const library = dlopen(join(bin, 'libyampdf.so'), { fixture: { args: [], returns: FFIType.u32 } });
		try { expect(library.symbols.fixture()).toBe(42); }
		finally { library.close(); }
		const worker = join(bin, 'yampdf-worker');
		writeFileSync(worker, 'untouched');
		rmSync(join(bin, 'yampdf-engine'));
		const engine = runLocalCargo(root, 'engine', 'debug', 'pipe', { ...env, YAMPDF_TOOLCHAIN: 'toolbox' });
		if (engine.status !== 0) throw new Error(engine.out);
		expect(existsSync(join(bin, 'yampdf-engine'))).toBe(true);
		expect(readFileSync(worker, 'utf8')).toBe('untouched');
		writeFileSync(join(root, 'core/Cargo.lock'), 'version = 4\n');
		const failed = runLocalCargo(root, 'build', 'debug', 'pipe', env);
		expect(failed.status).not.toBe(0);
		expect(failed.out).toContain('--locked');
		expect(readFileSync(worker, 'utf8')).toBe('untouched');
	} finally { rmSync(root, { recursive: true, force: true }); }
}, 90_000);
