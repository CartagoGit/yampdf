import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { cacheLockPath, cacheRoot, isOwnedRepositoryCache, openRepositoryFixture, pruneRepositoryCaches } from '../cache/repository-cache.service.ts';
import { rustTargetIdentity } from '../ci/rust-all-targets.script.ts';

export type LocalCargoAction = 'build' | 'test';
export type LocalCargoProfile = 'debug' | 'release';
type Output = 'inherit' | 'pipe';
const BUILD_ENV = ['RUSTFLAGS', 'CARGO_ENCODED_RUSTFLAGS', 'CARGO_BUILD_TARGET', 'RUSTUP_TOOLCHAIN', 'RUSTC', 'RUSTC_WRAPPER', 'RUSTC_WORKSPACE_WRAPPER'] as const;
const OUTPUT_LIMIT = 64 * 1024 * 1024;

function fingerprint(data: unknown): string {
	return createHash('sha256').update(JSON.stringify(data)).digest('hex');
}

export function cargoTargetKey(
	source: string, profile: LocalCargoProfile, toolchain: readonly string[], environment = process.env,
): string {
	return fingerprint(['local-cargo-v1', source, process.platform, process.arch, profile, toolchain,
		BUILD_ENV.map((key) => environment[key] ?? null)]);
}

function sharedCheckout(root: string): string | null {
	const git = Bun.spawnSync(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root });
	return git.exitCode === 0 ? dirname(git.stdout.toString().trim()) : null;
}

function toolchainIdentity(crate: string): string[] | null {
	const commands = ['cargo', 'rustc'];
	const versions = commands.map(command => Bun.spawnSync([command, '-vV'], { cwd: crate }));
	return versions.every(version => version.exitCode === 0)
		? versions.map(version => version.stdout.toString().trim()) : null;
}

function crossTarget(target: string, profile: LocalCargoProfile): string {
	const triple = process.env.CARGO_BUILD_TARGET;
	return triple ? join(target, basename(triple, '.json'), profile) : join(target, profile);
}

export function cargoLibraryName(): string {
	return process.platform === 'win32' ? 'yampdf.dll' : process.platform === 'darwin' ? 'libyampdf.dylib' : 'libyampdf.so';
}

/** Check every declared output before replacing any canonical binary. */
export function publishCargoArtifacts(target: string, destination: string, required: readonly string[], optional: readonly string[]): void {
	const names = [...required, ...optional.filter((name) => existsSync(join(target, name)))];
	for (const name of names) {
		if (basename(name) !== name || !lstatSync(join(target, name)).isFile()) throw new Error(`Invalid Cargo artifact ${name}`);
	}
	mkdirSync(destination, { recursive: true });
	const staging = mkdtempSync(join(destination, '.yampdf-artifacts-'));
	try {
		for (const name of names) copyFileSync(join(target, name), join(staging, name));
		for (const name of names) renameSync(join(staging, name), join(destination, name));
	} finally {
		rmSync(staging, { recursive: true, force: true });
	}
}

function publishBuild(crate: string, target: string, profile: LocalCargoProfile): void {
	const executable = process.platform === 'win32' ? '.exe' : '';
	const binaries = ['yampdf', 'yampdf-worker', 'yampdf-engine'].map(name => name + executable);
	publishCargoArtifacts(crossTarget(target, profile), join(crate, 'target', profile),
		[cargoLibraryName(), ...binaries], ['libyampdf.a', 'libyampdf.rlib', 'yampdf.lib', 'yampdf.dll.lib', 'libyampdf.dll.a']);
}

function executeCargo(root: string, action: LocalCargoAction, profile: LocalCargoProfile, target: string): number {
	const crate = productPaths(root).core;
	const args = [action, '--locked', ...(profile === 'release' ? ['--release'] : []), '--target-dir', target,
		...(action === 'test' ? ['--', '--test-threads=1'] : [])];
	const child = spawnSync('cargo', args, { cwd: crate, stdio: 'inherit' });
	if (child.error) throw child.error;
	if (child.status !== 0 || action === 'test') return child.status ?? 1;
	if (crossTarget(target, profile) === join(crate, 'target', profile)) return 0;

	const shared = process.platform === 'linux' ? sharedCheckout(root) : null;
	if (!shared) {
		publishBuild(crate, target, profile);
		return 0;
	}
	// Different compiler inputs may target the same canonical checkout path.
	// Serialize publishing per checkout/profile while the target lock is held.
	const lock = cacheLockPath(shared, 'all-targets', fingerprint(['local-cargo-publish', crate, profile]));
	const publisher = spawnSync('flock', ['--exclusive', lock, process.execPath, import.meta.path,
		'--publish', root, profile, target], { cwd: root, stdio: 'inherit' });
	if ((publisher.error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT') {
		publishBuild(crate, target, profile);
		return 0;
	}
	if (publisher.error) throw publisher.error;
	return publisher.status ?? 1;
}

export function runLocalCargo(
	root: string, action: LocalCargoAction, profile: LocalCargoProfile, output: Output = 'inherit',
): { status: number; out: string } {
	const checkout = resolve(root);
	const shared = process.platform === 'linux' ? sharedCheckout(checkout) : null;
	const crate = productPaths(checkout).core;
	// Hosted builds already have their own Cargo cache and documented target directory.
	const override = process.env.CARGO_TARGET_DIR || (process.env.CI === 'true' ? join(crate, 'target') : undefined);
	const locked = shared && !override && Bun.spawnSync(['flock', '--version']).exitCode === 0;
	const source = locked ? rustTargetIdentity(checkout, crate) : null;
	const versions = source ? toolchainIdentity(crate) : null;
	const key = source && versions ? cargoTargetKey(source, profile, versions) : null;
	const cachePath = shared && key ? join(cacheRoot(shared, 'all-targets'), key) : null;
	const lifecycle = join(import.meta.dir, '../cache/repository-cache.script.ts');
	let scratch: string | null = null;
	let dispose: (() => void) | null = null;
	const owned = shared && key && cachePath && (!existsSync(cachePath) || isOwnedRepositoryCache(shared, 'all-targets', key));
	if (!owned && !override) {
		if (process.platform === 'linux') {
			const fixture = openRepositoryFixture(shared ?? checkout);
			scratch = fixture.path;
			dispose = fixture.dispose;
		} else {
			const temp = mkdtempSync(join(tmpdir(), 'yampdf-local-cargo-'));
			scratch = temp;
			dispose = () => rmSync(temp, { recursive: true, force: true });
		}
	}
	const target = owned ? cachePath! : override ? resolve(crate, override) : scratch!;
	const invoke = [process.execPath, import.meta.path, '--execute', checkout, action, profile, target];
	try {
		const command = owned ? [process.execPath, lifecycle, '--run-target', shared!, key!, '--', ...invoke] : invoke;
		const [executable, ...args] = command;
		const result = spawnSync(executable!, args, { cwd: checkout, encoding: 'utf8', stdio: output, maxBuffer: OUTPUT_LIMIT });
		if (result.error) throw result.error;
		return { status: result.status ?? 1, out: (result.stdout ?? '') + (result.stderr ?? '') };
	} finally {
		dispose?.();
		if (owned) {
			try { pruneRepositoryCaches(shared!, lifecycle, key!); }
			catch (error) { console.error('Owned cache cleanup deferred:', String(error)); }
		}
	}
}

function isProfile(value: string | undefined): value is LocalCargoProfile {
	return value === 'release' || value === 'debug';
}

if (import.meta.main) {
	const [mode, root, ...options] = process.argv.slice(2);
	if (!root) throw new Error('Missing local Cargo checkout');
	if (mode === '--execute') {
		const [action, profile, target] = options;
		if ((action !== 'build' && action !== 'test') || !isProfile(profile) || !target) throw new Error('Invalid local Cargo command');
		process.exitCode = executeCargo(root, action, profile, target);
	} else if (mode === '--publish') {
		const [profile, target] = options;
		if (!isProfile(profile) || !target) throw new Error('Invalid Cargo artifact publication');
		const crate = productPaths(root).core;
		publishBuild(crate, target, profile);
	} else {
		throw new Error('Invalid local Cargo invocation');
	}
}
