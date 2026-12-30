import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, lstatSync, symlinkSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cacheRoot, CACHE_OWNER_FILE, inventoryRepositoryCaches, markRepositoryCache } from '../cache/repository-cache.service.ts';
import { cargoTargetKey, publishCargoArtifacts, runLocalCargo, toolboxTestBinaries } from './cargo-cache.service.ts';

test('local Cargo target identities distinguish inputs, compilers, profiles and build overrides', () => {
	const key = cargoTargetKey('tree-one', 'release', ['cargo', 'rustc'], {});
	expect(cargoTargetKey('tree-one', 'release', ['cargo', 'rustc'], {})).toBe(key);
	expect(cargoTargetKey('tree-two', 'release', ['cargo', 'rustc'], {})).not.toBe(key);
	expect(cargoTargetKey('tree-one', 'release', ['cargo', 'rustc-next'], {})).not.toBe(key);
	expect(cargoTargetKey('tree-one', 'debug', ['cargo', 'rustc'], {})).not.toBe(key);
	expect(cargoTargetKey('tree-one', 'release', ['cargo', 'rustc'], { RUSTFLAGS: '-C debuginfo=2' })).not.toBe(key);
	expect(cargoTargetKey('tree-one', 'release', ['cargo', 'rustc'], { CARGO_PROFILE_RELEASE_LTO: 'false' })).not.toBe(key);
	expect(cargoTargetKey('tree-one', 'release', ['cargo', 'rustc'], { CARGO_TARGET_AARCH64_UNKNOWN_LINUX_GNU_LINKER: 'aarch64-linux-gnu-gcc' })).not.toBe(key);
});

test('cache identity includes cc-rs target and tool overrides', () => {
	const targetKey = (environment: NodeJS.ProcessEnv) => cargoTargetKey('tree', 'release', ['cargo', 'rustc'], environment);
	const base = targetKey({});
	for (const name of ['CC_aarch64_unknown_linux_musl', 'CFLAGS_aarch64-unknown-linux-musl', 'AR_thumbv8m.main-none-eabi',
		'HOST_CXX', 'TARGET_CPPFLAGS', 'RANLIBFLAGS_x86_64_unknown_linux_gnu']) {
		expect(targetKey({ [name]: 'override' })).not.toBe(base);
	}
	expect(targetKey({ YAMPDF_CARGO_FIXTURE_LOG: '/tmp/run.log' })).toBe(base);
});

test('repeat publication preserves matching outputs and replaces only changed bytes or permissions', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-repeat-'));
	try {
		const source = join(root, 'source'), destination = join(root, 'release');
		mkdirSync(source);
		const worker = join(source, 'worker'), archive = join(source, 'archive');
		const bytes = Buffer.alloc(256 * 1024 + 1, 42);
		writeFileSync(worker, 'executable', { mode: 0o755 });
		writeFileSync(archive, bytes);
		const replaced: string[] = [];
		const publish = () => publishCargoArtifacts(source, destination, ['worker'], ['archive'], (from, to) => {
			replaced.push(to);
			renameSync(from, to);
		});
		publish();
		replaced.length = 0;
		const canonical = join(destination, 'archive');
		const original = lstatSync(canonical);
		publish();
		expect(replaced).toEqual([]);
		expect(lstatSync(canonical).ino).toBe(original.ino);
		bytes[bytes.length - 1] = 77;
		writeFileSync(archive, bytes);
		publish();
		expect(replaced).toEqual([canonical]);
		expect(readFileSync(canonical).equals(bytes)).toBe(true);
		if (process.platform !== 'win32') {
			chmodSync(join(destination, 'worker'), 0o644);
			publish();
			expect(replaced).toEqual([canonical, join(destination, 'worker')]);
			expect(lstatSync(join(destination, 'worker')).mode).toBe(lstatSync(worker).mode);
		}
	} finally { rmSync(root, { recursive: true, force: true }); }
});

test('missing build outputs do not replace any canonical artifacts', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-publish-fixture-'));
	try {
		const source = join(root, 'staged'), destination = join(root, 'canonical');
		mkdirSync(source); mkdirSync(destination);
		writeFileSync(join(source, 'libyampdf.so'), 'new');
		writeFileSync(join(destination, 'libyampdf.so'), 'old');
		expect(() => publishCargoArtifacts(source, destination, ['libyampdf.so', 'yampdf-worker'], [])).toThrow();
		expect(readFileSync(join(destination, 'libyampdf.so'), 'utf8')).toBe('old');
		expect(existsSync(join(destination, 'yampdf-worker'))).toBe(false);
		writeFileSync(join(source, 'yampdf-worker'), 'worker');
		const rejectWorker = (from: string, to: string) => {
			if (to.endsWith('yampdf-worker')) throw new Error('injected rename failure');
			renameSync(from, to);
		};
		expect(() => publishCargoArtifacts(source, destination, ['libyampdf.so', 'yampdf-worker'], [], rejectWorker))
			.toThrow('injected rename failure');
		expect(readFileSync(join(destination, 'libyampdf.so'), 'utf8')).toBe('old');
		expect(existsSync(join(destination, 'yampdf-worker'))).toBe(false);
	} finally { rmSync(root, { recursive: true, force: true }); }
});

test.skipIf(process.platform !== 'linux')('build, engine and test share an owned target, preserve artifacts, and reclaim obsolete targets', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-cargo-fixture-'));
	try {
		const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
		const crate = join(root, 'core'), bin = join(root, 'bin'), releases = join(root, 'releases');
		mkdirSync(crate); mkdirSync(bin); mkdirSync(releases);
		writeFileSync(join(crate, 'Cargo.toml'), '[package]\nname = "fixture"\n');
		writeFileSync(join(root, '.gitignore'), 'core/target/\n.cache/\n');
		writeFileSync(join(releases, 'components.json'), JSON.stringify({ components: {
			core: { path: 'core' }, ts: { path: 'ts' }, python: { path: 'python' }, php: { path: 'php' },
		} }));
		git('init', '-q'); git('add', '.');
		git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'Fixture');
		const oldest = markRepositoryCache(root, 'all-targets', 'a'.repeat(64), false, 1);
		const active = markRepositoryCache(root, 'all-targets', 'b'.repeat(64), true, 2);
		const foreign = join(cacheRoot(root, 'all-targets'), 'c'.repeat(64));
		mkdirSync(foreign, { mode: 0o700 });
		writeFileSync(join(bin, 'cargo'), `#!/bin/sh
if [ "$1" = "-vV" ]; then echo fixture-cargo; exit 0; fi
action=$1
engine_only=false
while [ "$#" -gt 0 ]; do
  if [ "$1" = "--bin" ] && [ "$2" = "yampdf-engine" ]; then engine_only=true; fi
  if [ "$1" = "--target-dir" ]; then target=$2; break; fi
  shift
done
grep -q '"active":true' "$target/${CACHE_OWNER_FILE}" || exit 30
printf '%s\\n' "$target" >> "$YAMPDF_CARGO_FIXTURE_LOG"
if [ "$YAMPDF_CARGO_FIXTURE_FAIL" = "1" ]; then exit 23; fi
if [ "$action" = "build" ]; then
  output="$target\${CARGO_BUILD_TARGET:+/$CARGO_BUILD_TARGET}/release"
  mkdir -p "$output"
  if [ "$engine_only" = true ]; then
    printf 'engine-only' > "$output/yampdf-engine"
  else
    for name in libyampdf.so yampdf yampdf-worker yampdf-engine; do printf 'fixture' > "$output/$name"; done
  fi
else
  echo '1 passed'
fi
`, { mode: 0o700 });
		const host = 'x86_64-unknown-linux-gnu';
		const foreignTarget = 'aarch64-unknown-linux-gnu';
		writeFileSync(join(bin, 'rustc'), `#!/bin/sh\nprintf 'fixture-rustc\\nhost: ${host}\\n'\n`, { mode: 0o700 });
		const log = join(root, 'cargo.log');
		const invoke = (action: 'test' | 'build' | 'engine', fail = false, target?: string) => Bun.spawnSync([process.execPath, '-e', `
			import { runLocalCargo } from ${JSON.stringify(join(import.meta.dir, 'cargo-cache.service.ts'))};
			const result = runLocalCargo(process.cwd(), ${JSON.stringify(action)}, "release", "pipe");
			console.log(result.out); process.exitCode = result.status;
		`], { cwd: root, env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, CARGO_TARGET_DIR: undefined, CARGO_BUILD_TARGET: target, RUSTC: undefined, CI: undefined,
			YAMPDF_CARGO_FIXTURE_LOG: log, YAMPDF_CARGO_FIXTURE_FAIL: fail ? '1' : '0' } });
		const first = invoke('build');
		expect({ status: first.exitCode, error: first.stderr.toString() }).toEqual({ status: 0, error: '' });
		const canonical = join(crate, 'target', 'release', 'libyampdf.so');
		expect(readFileSync(canonical, 'utf8')).toBe('fixture');
		writeFileSync(canonical, 'existing library');
		expect(invoke('engine').exitCode).toBe(0);
		const engine = join(crate, 'target', 'release', 'yampdf-engine');
		expect(readFileSync(engine, 'utf8')).toBe('engine-only');
		expect(readFileSync(canonical, 'utf8')).toBe('existing library');
		expect(invoke('engine', true).exitCode).toBe(23);
		expect(readFileSync(engine, 'utf8')).toBe('engine-only');
		expect(invoke('test').stdout.toString()).toContain('1 passed');
		expect(invoke('build', true).exitCode).toBe(23);
		expect(readFileSync(canonical, 'utf8')).toBe('existing library');
		const targets = readFileSync(log, 'utf8').trim().split('\n');
		expect(targets).toHaveLength(5);
		expect(new Set(targets).size).toBe(1);
		expect(JSON.parse(readFileSync(join(targets[0]!, CACHE_OWNER_FILE), 'utf8')).active).toBe(false);
		// Host process inspection can fail closed in a restricted environment.
		if (existsSync(oldest)) {
			const retained = inventoryRepositoryCaches(root, targets[0]!.split('/').at(-1)).find(({ path }) => path === oldest);
			expect(retained?.state).toBe('active');
		}
		expect(existsSync(active)).toBe(true);
		expect(existsSync(foreign)).toBe(true);
		const rejected = invoke('engine', false, foreignTarget);
		expect(rejected.exitCode).toBe(1);
		expect(rejected.stdout.toString()).toContain(`Unset CARGO_BUILD_TARGET=${foreignTarget}`);
		expect(readFileSync(engine, 'utf8')).toBe('engine-only');
		expect(readFileSync(log, 'utf8').trim().split('\n')).toEqual(targets);
		expect(invoke('engine', false, host).exitCode).toBe(0);
		expect(readFileSync(engine, 'utf8')).toBe('engine-only');
		expect(invoke('build', false, foreignTarget).exitCode).toBe(0);
		expect(readFileSync(canonical, 'utf8')).toBe('fixture');
	} finally { rmSync(root, { recursive: true, force: true }); }
}, 30_000);

test('toolbox test discovery allows only emitted unit and integration test binaries in the exact target', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-test-discovery-'));
	try {
		const deps = join(root, 'deps');
		mkdirSync(deps);
		const path = join(deps, 'example');
		writeFileSync(path, 'fixture');
		const artifact = (executable: string | null, test = true) => JSON.stringify({
			reason: 'compiler-artifact', executable, profile: { test }, target: { name: 'example' },
		});
		const input = [artifact(null), artifact('/outside', false), artifact(path), artifact(path)].join('\n');
		expect([...toolboxTestBinaries(input, deps)]).toEqual([[path, 'example']]);
		expect(() => toolboxTestBinaries(artifact(path, false), deps)).toThrow('no runnable');
		expect(() => toolboxTestBinaries(artifact(join(root, 'outside')), deps)).toThrow('outside');
		if (process.platform !== 'win32') {
			symlinkSync(path, join(deps, 'link'));
			expect(() => toolboxTestBinaries(artifact(join(deps, 'link')), deps)).toThrow('outside');
		}
	} finally { rmSync(root, { recursive: true, force: true }); }
});

test.skipIf(process.env.YAMPDF_TEST_CARGO_TOOLBOX !== '1')('offline toolbox runs fixture and normal tests with the original checkout paths and caller ownership', () => {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-cargo-tests-'));
	try {
		const crate = join(root, 'core');
		for (const directory of ['core/tests', 'core/src', 'releases']) mkdirSync(join(root, directory), { recursive: true });
		writeFileSync(join(root, 'releases/components.json'), JSON.stringify({ components: {
			core: { path: 'core' }, ts: { path: 'ts' }, python: { path: 'python' }, php: { path: 'php' },
		} }));
		writeFileSync(join(crate, 'Cargo.toml'), '[package]\nname = "fixture"\nversion = "1.0.0"\nedition = "2021"\n');
		writeFileSync(join(crate, 'Cargo.lock'), 'version = 4\n\n[[package]]\nname = "fixture"\nversion = "1.0.0"\n');
		writeFileSync(join(crate, 'src/lib.rs'), '/// ```\n/// assert_eq!(fixture::value(), 42);\n/// ```\npub fn value() -> u32 { 42 }\n');
		writeFileSync(join(crate, 'tests/image_corpus_spec.rs'), `
			#[test] fn export_deterministic_jpeg_source() {
				assert_eq!(std::env::current_dir().unwrap(), std::path::Path::new(env!("CARGO_MANIFEST_DIR")));
				if let Some(path) = std::env::var_os("YAMPDF_CORPUS_JPEG_OUT") { std::fs::write(path, "exported").unwrap(); }
			}
			#[test] fn test_failure_is_observable() { assert!(std::env::var_os("FIXTURE_FAIL").is_none()); }
		`);
		const jpeg = join(root, 'export.jpg');
		const env = { ...process.env, CARGO_NET_OFFLINE: 'true', YAMPDF_TOOLCHAIN: 'toolbox', CARGO_TARGET_DIR: join(crate, 'target') };
		const exported = runLocalCargo(root, 'image-corpus', 'debug', 'pipe', { ...env, YAMPDF_CORPUS_JPEG_OUT: jpeg, FIXTURE_FAIL: '1' });
		expect(exported.status, exported.out).toBe(0);
		expect(readFileSync(jpeg, 'utf8')).toBe('exported');
		expect(lstatSync(jpeg).uid).toBe(process.getuid!());
		const normal = runLocalCargo(root, 'test', 'debug', 'pipe', env);
		expect(normal.status, normal.out).toBe(0);
		expect(normal.out).toContain('2 passed');
		expect(normal.out).toContain('1 passed');
		const failed = runLocalCargo(root, 'test', 'debug', 'pipe', { ...env, FIXTURE_FAIL: '1' });
		expect(failed.status).not.toBe(0);
		expect(failed.out).toContain('test_failure_is_observable');
		expect(existsSync(join(crate, 'target/debug'))).toBe(false);
	} finally { rmSync(root, { recursive: true, force: true }); }
}, 120_000);
