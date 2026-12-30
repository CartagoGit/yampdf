import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readSync, realpathSync, renameSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { cacheLockPath, cacheRoot, isOwnedRepositoryCache, openRepositoryFixture, pruneRepositoryCaches } from '../cache/repository-cache.service.ts';
import { rustTargetIdentity } from '../ci/rust-all-targets.script.ts';
import { cargoToolboxImage, runToolboxCargo, verifyToolboxOutputs } from './cargo-route.service.ts';

type BuildAction = 'build' | 'engine' | 'worker' | 'library';
export type LocalCargoAction = BuildAction | 'test' | 'image-corpus';
export type LocalCargoProfile = 'debug' | 'release';
type Output = 'inherit' | 'pipe';
const BUILD_ENV = ['RUSTFLAGS', 'CARGO_ENCODED_RUSTFLAGS', 'CARGO_BUILD_TARGET', 'RUSTUP_TOOLCHAIN', 'RUSTC', 'RUSTC_WRAPPER', 'RUSTC_WORKSPACE_WRAPPER'] as const;
const CARGO_OVERRIDE = /^(?:CARGO_PROFILE_.+|CARGO_TARGET_.+_(?:LINKER|RUSTFLAGS))$/u;
// cc-rs accepts plain, target-suffixed and HOST_/TARGET_ compiler settings.
const NATIVE_OVERRIDE = /^(?:(?:HOST|TARGET)_)?(?:CC_MASM_ASM|CC|CXXSTDLIB_STATIC|CXXSTDLIB|CXX|AR|RANLIB|NVCC|CFLAGS|CPPFLAGS|CXXFLAGS|ARFLAGS|RANLIBFLAGS|LDFLAGS)(?:_[a-z0-9][a-z0-9_.-]*)?$/u;
const OUTPUT_LIMIT = 64 * 1024 * 1024;

function fingerprint(data: unknown): string {
	return createHash('sha256').update(JSON.stringify(data)).digest('hex');
}

export function cargoTargetKey(
	source: string, profile: LocalCargoProfile, toolchain: readonly string[], environment = process.env,
): string {
	const overrides = Object.keys(environment).sort()
		.filter(key => CARGO_OVERRIDE.test(key) || NATIVE_OVERRIDE.test(key))
		.flatMap(key => environment[key] === undefined ? [] : [[key, environment[key]]]);
	return fingerprint(['local-cargo-v1', source, process.platform, process.arch, profile, toolchain,
		BUILD_ENV.map((key) => environment[key] ?? null), ...overrides]);
}

function sharedCheckout(root: string): string | null {
	const git = Bun.spawnSync(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root });
	return git.exitCode === 0 ? dirname(git.stdout.toString().trim()) : null;
}

function toolchainIdentity(crate: string, env: NodeJS.ProcessEnv): string[] | null {
	const commands = ['cargo', 'rustc'];
	const versions = commands.map(command => Bun.spawnSync([command, '-vV'], { cwd: crate, env }));
	return versions.every(version => version.exitCode === 0)
		? versions.map(version => version.stdout.toString().trim()) : null;
}

function crossTarget(target: string, profile: LocalCargoProfile): string {
	const triple = process.env.CARGO_BUILD_TARGET;
	return triple ? join(target, basename(triple, '.json'), profile) : join(target, profile);
}

function hostTargetError(action: BuildAction, crate: string, env: NodeJS.ProcessEnv): string | undefined {
	const target = env.CARGO_BUILD_TARGET;
	if (!target) return undefined;
	const compiler = spawnSync(env.RUSTC || 'rustc', ['-vV'], { cwd: crate, env, encoding: 'utf8' });
	const host = /^host: (\S+)$/mu.exec(compiler.stdout ?? '')?.[1];
	if (compiler.status === 0 && target === host) return undefined;
	return `The local ${action} must use the host target${host ? ` (${host})` : ''}. Unset CARGO_BUILD_TARGET=${target} before building it.`;
}

export function cargoLibraryName(): string {
	return process.platform === 'win32' ? 'yampdf.dll' : process.platform === 'darwin' ? 'libyampdf.dylib' : 'libyampdf.so';
}

// Static archives can be large. Compare bytes with bounded memory, even on a warm build.
function sameArtifactBytes(source: string, canonical: string, size: number): boolean {
	const left = Buffer.allocUnsafe(128 * 1024);
	const right = Buffer.allocUnsafe(left.length);
	const input = openSync(source, 'r');
	let output: number | undefined;
	try {
		output = openSync(canonical, 'r');
		for (let offset = 0; offset < size; offset += left.length) {
			const length = Math.min(left.length, size - offset);
			if (readSync(input, left, 0, length, offset) !== length
				|| readSync(output, right, 0, length, offset) !== length
				|| !left.subarray(0, length).equals(right.subarray(0, length))) return false;
		}
		return true;
	} finally {
		closeSync(input);
		if (output !== undefined) closeSync(output);
	}
}

/** Check every declared output before replacing any canonical binary. */
export function publishCargoArtifacts(
	target: string, destination: string, required: readonly string[], optional: readonly string[],
	replace: (from: string, to: string) => void = renameSync,
): void {
	const names = [...required, ...optional.filter((name) => existsSync(join(target, name)))];
	const previous = new Set<string>();
	const changed = names.filter((name) => {
		const source = join(target, name);
		if (basename(name) !== name) throw new Error(`Invalid Cargo artifact ${name}`);
		const artifact = lstatSync(source);
		if (!artifact.isFile()) throw new Error(`Invalid Cargo artifact ${name}`);
		const canonical = join(destination, name);
		const original = lstatSync(canonical, { throwIfNoEntry: false });
		if (!original) return true;
		if (!original.isFile()) throw new Error(`Invalid canonical Cargo artifact ${name}`);
		if (original.size === artifact.size && original.mode === artifact.mode
			&& sameArtifactBytes(source, canonical, artifact.size)) return false;
		previous.add(name);
		return true;
	});
	if (!changed.length) return;
	mkdirSync(destination, { recursive: true });
	const staging = mkdtempSync(join(destination, '.yampdf-artifacts-'));
	const backups = join(staging, 'previous');
	const replacements = join(staging, 'next');
	const replaced: string[] = [];
	let keepBackups = false;
	try {
		mkdirSync(backups);
		mkdirSync(replacements);
		for (const name of changed) {
			if (previous.has(name)) copyFileSync(join(destination, name), join(backups, name));
			copyFileSync(join(target, name), join(replacements, name));
		}
		for (const name of changed) {
			replace(join(replacements, name), join(destination, name));
			replaced.push(name);
		}
	} catch (error) {
		const rollbackErrors: unknown[] = [];
		for (const name of replaced.reverse()) {
			try {
				const canonical = join(destination, name);
				if (previous.has(name)) renameSync(join(backups, name), canonical);
				else rmSync(canonical);
			} catch (rollbackError) {
				rollbackErrors.push(rollbackError);
			}
		}
		if (rollbackErrors.length) {
			keepBackups = true;
			throw new AggregateError([error, ...rollbackErrors], `Cargo artifact rollback incomplete; backups retained at ${backups}`);
		}
		throw error;
	} finally {
		if (!keepBackups) rmSync(staging, { recursive: true, force: true });
	}
}

function isBuildAction(action?: string): action is BuildAction {
	return action === 'build' || action === 'engine' || action === 'worker' || action === 'library';
}

function requiredArtifacts(action: BuildAction): string[] {
	const executable = process.platform === 'win32' ? '.exe' : '';
	const engine = 'yampdf-engine' + executable;
	if (action === 'library') return [cargoLibraryName()];
	if (action !== 'build') return ['yampdf-' + action + executable];
	return [cargoLibraryName(), 'yampdf' + executable, 'yampdf-worker' + executable, engine];
}

function publishBuild(crate: string, target: string, profile: LocalCargoProfile, action: BuildAction): void {
	publishCargoArtifacts(crossTarget(target, profile), join(crate, 'target', profile), requiredArtifacts(action),
		action !== 'build' ? [] : ['libyampdf.a', 'libyampdf.rlib', 'yampdf.lib', 'yampdf.dll.lib', 'libyampdf.dll.a']);
}

/** Test executables need the real checkout, browser, fixtures and host Docker for Sass.
 * Never grant the compiler container access to the Docker socket or the user's home. */
export function toolboxTestBinaries(messages: string, deps: string): Map<string, string> {
	const tests = new Map<string, string>();
	for (const line of messages.split('\n')) {
		if (!line.startsWith('{')) continue;
		const artifact = JSON.parse(line);
		if (artifact.reason !== 'compiler-artifact' || artifact.profile?.test !== true || !artifact.executable) continue;
		const path = artifact.executable;
		if (typeof artifact.target?.name !== 'string' || typeof path !== 'string' || dirname(path) !== deps || realpathSync(path) !== path || !lstatSync(path).isFile()) {
			throw new Error('Unexpected Cargo test executable outside the test target');
		}
		tests.set(path, artifact.target.name);
	}
	if (!tests.size) throw new Error('Cargo produced no runnable test binaries');
	return tests;
}

function runToolboxTests(image: string, crate: string, target: string, profile: LocalCargoProfile, corpus: boolean): number {
	const workspace = dirname(target);
	const args = ['test', '--locked', ...(profile === 'release' ? ['--release'] : []), '--target-dir', target];
	const deps = join(crossTarget(target, profile), 'deps');
	let messages = '';
	const status = runToolboxCargo(image, crate, workspace, [...args, '--no-run', '--message-format=json-render-diagnostics',
		...(corpus ? ['--test', 'image_corpus_spec'] : [])], {
		hostPaths: true, offline: corpus, messages: text => { messages = text; },
	});
	if (status !== 0) return status;
	const tests = toolboxTestBinaries(messages, deps);
	if (corpus && (tests.size !== 1 || !process.env.YAMPDF_CORPUS_JPEG_OUT || ![...tests.values()].includes('image_corpus_spec'))) {
		throw new Error('Expected one JPEG fixture exporter and an output path');
	}
	const serial = ['--test-threads=1'];
	for (const [binary, name] of tests) {
		// This suite invokes rustc at runtime to build its synthetic engine.
		if (name === 'engine_startup_spec') {
			const code = runToolboxCargo(image, crate, workspace, [...args, '--test', name, '--', ...serial], { hostPaths: true, offline: true });
			if (code !== 0) return code;
			continue;
		}
		const child = spawnSync(binary, corpus ? ['export_deterministic_jpeg_source', '--exact'] : serial,
			{ cwd: crate, stdio: 'inherit', timeout: 600_000 });
		if (child.error) throw child.error;
		if (child.status !== 0) return child.status ?? 1;
	}
	return corpus ? 0 : runToolboxCargo(image, crate, workspace, [...args, '--doc', '--', ...serial], { hostPaths: true, offline: true });
}

function executeCargo(root: string, action: LocalCargoAction, profile: LocalCargoProfile, target: string, image?: string): number {
	const crate = productPaths(root).core;
	const testArgs = action === 'image-corpus'
		? ['--offline', '--test', 'image_corpus_spec', 'export_deterministic_jpeg_source', '--', '--exact']
		: action === 'test' ? ['--', '--test-threads=1'] : [];
	const buildsArtifact = isBuildAction(action);
	const selection = action === 'library' ? ['--lib']
		: action === 'engine' || action === 'worker' ? ['--bin', 'yampdf-' + action] : [];
	const args = [buildsArtifact ? 'build' : 'test', '--locked', ...(profile === 'release' ? ['--release'] : []),
		...selection, '--target-dir', target, ...testArgs];
	if (image) {
		if (!buildsArtifact) return runToolboxTests(image, crate, target, profile, action === 'image-corpus');
		console.error(`Building with the Rust toolbox (${image})`);
		// Keep source and registry paths stable between build, offline fixture generation and tests.
		const status = runToolboxCargo(image, crate, dirname(target), args, { hostPaths: true });
		if (status !== 0) return status;
		verifyToolboxOutputs(crossTarget(target, profile), requiredArtifacts(action));
	} else {
		if (action === 'build') console.error('Building with host Cargo');
		const child = spawnSync('cargo', args, { cwd: crate, stdio: 'inherit', ...(action === 'engine' ? { timeout: 600_000 } : {}) });
		if (child.error) throw child.error;
		if (child.status !== 0 || !buildsArtifact) return child.status ?? 1;
	}
	if (crossTarget(target, profile) === join(crate, 'target', profile)) return 0;

	const shared = process.platform === 'linux' ? sharedCheckout(root) : null;
	if (!shared) {
		publishBuild(crate, target, profile, action);
		return 0;
	}
	// Different compiler inputs may target the same canonical checkout path.
	// Serialize publishing per checkout/profile while the target lock is held.
	const lock = cacheLockPath(shared, 'all-targets', fingerprint(['local-cargo-publish', crate, profile]));
	const publisher = spawnSync('flock', ['--exclusive', lock, process.execPath, import.meta.path,
		'--publish', root, profile, target, action], { cwd: root, stdio: 'inherit' });
	if ((publisher.error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT') {
		publishBuild(crate, target, profile, action);
		return 0;
	}
	if (publisher.error) throw publisher.error;
	return publisher.status ?? 1;
}

export function runLocalCargo(
	root: string, action: LocalCargoAction, profile: LocalCargoProfile, output: Output = 'inherit', env = process.env,
): { status: number; out: string } {
	const checkout = resolve(root);
	const crate = productPaths(checkout).core;
	let image: string | undefined;
	try {
		image = cargoToolboxImage(crate, env);
		if (image) {
			const unsupported = Object.keys(env).find(key => env[key] && (NATIVE_OVERRIDE.test(key)
				|| /^(?:RUSTC|RUSTC_WRAPPER|RUSTC_WORKSPACE_WRAPPER|RUSTUP_TOOLCHAIN|CARGO_TARGET_.+_LINKER)$/u.test(key)));
			if (unsupported) throw new Error(`The toolbox cannot use host compiler override ${unsupported}. Unset it or use host Cargo.`);
		}
	} catch (error) {
		if (output === 'inherit') console.error(String(error));
		return { status: 1, out: `${String(error)}\n` };
	}
	const targetError = isBuildAction(action) && action !== 'build' && !image ? hostTargetError(action, crate, env) : undefined;
	if (targetError !== undefined) {
		if (output === 'inherit') console.error(targetError);
		return { status: 1, out: `${targetError}\n` };
	}
	const shared = process.platform === 'linux' ? sharedCheckout(checkout) : null;
	// Hosted builds already have their own Cargo cache and documented target directory.
	const lockAvailable = shared !== null && Bun.which('flock', { PATH: env.PATH }) !== null
		&& Bun.spawnSync(['flock', '--version'], { env }).exitCode === 0;
	const override = env.CARGO_TARGET_DIR || (env.CI === 'true' || !lockAvailable ? join(crate, 'target') : undefined);
	const source = lockAvailable && !override ? rustTargetIdentity(checkout, crate) : null;
	const versions = image ? ['toolbox', image, crate] : source ? toolchainIdentity(crate, env) : null;
	const key = source && versions ? cargoTargetKey(source, profile, versions, env) : null;
	const cachePath = shared && key ? join(cacheRoot(shared, 'all-targets'), key) : null;
	const lifecycle = join(import.meta.dir, '../cache/repository-cache.script.ts');
	const owned = shared && key && cachePath && (!existsSync(cachePath) || isOwnedRepositoryCache(shared, 'all-targets', key));
	const fixture = !owned && !override ? openRepositoryFixture(shared ?? checkout) : undefined;
	const base = owned ? cachePath! : override ? resolve(crate, override) : fixture!.path;
	// Mount only the compiler's subdirectory. Cache lifecycle markers and the canonical target stay outside it.
	const target = image ? join(base, `toolbox-${image.slice(7)}`, 'target') : base;
	const invoke = [process.execPath, import.meta.path, '--execute', checkout, action, profile, target, ...(image ? [image] : [])];
	try {
		const command = owned ? [process.execPath, lifecycle, '--run-target', shared!, key!, '--', ...invoke] : invoke;
		const [executable, ...args] = command;
		const result = spawnSync(executable!, args, { cwd: checkout, encoding: 'utf8', env, stdio: output, maxBuffer: OUTPUT_LIMIT });
		if (result.error) throw result.error;
		return { status: result.status ?? 1, out: (result.stdout ?? '') + (result.stderr ?? '') };
	} finally {
		fixture?.dispose();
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
	if (mode === '--preview-build') {
		const [action] = options;
		if (!isBuildAction(action) || action === 'build') throw new Error('Invalid Preview artifact');
		process.exitCode = runLocalCargo(root, action, 'release').status;
	} else if (mode === '--execute') {
		const [action, profile, target, image] = options;
		if ((!isBuildAction(action) && action !== 'test' && action !== 'image-corpus') || !isProfile(profile) || !target) throw new Error('Invalid local Cargo command');
		process.exitCode = executeCargo(root, action, profile, target, image);
	} else if (mode === '--publish') {
		const [profile, target, action] = options;
		if (!isProfile(profile) || !target || !isBuildAction(action)) throw new Error('Invalid Cargo artifact publication');
		const crate = productPaths(root).core;
		publishBuild(crate, target, profile, action);
	} else {
		throw new Error('Invalid local Cargo invocation');
	}
}
