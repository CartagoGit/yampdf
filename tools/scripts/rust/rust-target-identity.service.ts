#!/usr/bin/env bun
import { createHash } from 'node:crypto';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { lstatSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';

const RUST_INPUT = /^(?:core\/|product\/yampdf\/core\/|fixtures\/|\.cargo\/|rust-toolchain(?:\.toml)?$|Cargo\.(?:toml|lock)$)/;
const GATE_INPUTS = new Set([
	'delendai.config.json',
	'.github/workflows/pr.yml',
	'tools/scripts/ci/rust-all-targets.script.ts',
	'tools/scripts/rust/cargo-cache.service.ts',
	'tools/scripts/rust/cargo-cache.script.ts',
	'tools/scripts/rust/rust-target-identity.service.ts',
	'tools/scripts/cache/repository-cache.service.ts',
	'tools/scripts/cache/repository-cache.script.ts',
]);

function git(cwd: string, ...args: string[]): string | null {
	const result = Bun.spawnSync(['git', ...args], { cwd });
	return result.exitCode === 0 ? result.stdout.toString() : null;
}

export function needsCargoCheck(changedPaths: readonly string[] | null): boolean {
	return changedPaths === null || changedPaths.length === 0
		|| changedPaths.some((path) => RUST_INPUT.test(path) || GATE_INPUTS.has(path));
}

/** Hash tracked Rust inputs only when the checkout has no relevant edits or untracked files. */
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

function versionOutput(command: string, args: string[], cwd: string): string | null {
	const result = Bun.spawnSync([command, ...args], { cwd, stdout: 'pipe', stderr: 'pipe' });
	if (result.exitCode !== 0) return null;
	return result.stdout.toString().trim();
}

/** Hash tracked source plus the host compiler and output-affecting profile settings. */
export function cargoTargetIdentity(root: string, coreDirectory: string, profile: string): string | null {
	if (!/^[a-zA-Z0-9_-]{1,48}$/u.test(profile)) return null;
	if (Object.keys(process.env).some(name => /^(?:CC|CXX|AR)(?:_[a-zA-Z0-9_-]+)?$/u.test(name) || /^CARGO_TARGET_[A-Z0-9_]+_LINKER$/u.test(name))) return null;
	if (['CARGO_TARGET_DIR', 'CARGO_BUILD_TARGET_DIR', 'CARGO_BUILD_TARGET', 'RUSTC', 'RUSTC_WRAPPER', 'RUSTC_WORKSPACE_WRAPPER',
		'CARGO_BUILD_RUSTC', 'CARGO_BUILD_RUSTC_WRAPPER', 'CARGO_BUILD_RUSTC_WORKSPACE_WRAPPER', 'CARGO_BUILD_BUILD_DIR'].some(name => process.env[name] !== undefined)) return null;
	const source = rustTargetIdentity(root, coreDirectory);
	if (!source) return null;
	const cargo = versionOutput('cargo', ['--version'], coreDirectory);
	const rustc = versionOutput('rustc', ['--version', '--verbose'], coreDirectory);
	if (!cargo || !rustc) return null;
	const configuration = cargoConfigFingerprint(coreDirectory);
	if (!configuration) return null;
	const environment = Object.entries(process.env)
		.filter(([name]) => /^(?:RUSTFLAGS|RUSTDOCFLAGS|CARGO_ENCODED_RUST(?:DOC)?FLAGS|RUSTUP_TOOLCHAIN|CARGO_HOME|RUSTC_BOOTSTRAP|RUSTDOC|(?:CC|CXX|AR|CFLAGS|CXXFLAGS|LDFLAGS|PKG_CONFIG)(?:_[a-zA-Z0-9_-]+)?|CARGO_(?:BUILD|PROFILE|TARGET)_[A-Z0-9_]+)$/u.test(name))
		.sort(([a], [b]) => a.localeCompare(b));
	return createHash('sha256').update(JSON.stringify({
		source, platform: process.platform, arch: process.arch, profile, cargo, rustc, configuration, environment,
	})).digest('hex');
}

/** Cargo also reads user and ancestor configurations outside the tracked repository. */
function cargoConfigDirectories(coreDirectory: string): Set<string> {
	const paths = new Set<string>();
	for (let current = resolve(coreDirectory); ; current = dirname(current)) {
		paths.add(join(current, '.cargo'));
		if (dirname(current) === current) break;
	}
	paths.add(resolve(coreDirectory, process.env.CARGO_HOME ?? join(homedir(), '.cargo')));
	return paths;
}

function cargoConfigFingerprint(coreDirectory: string): string[] | null {
	const hashes: string[] = [];
	for (const directory of cargoConfigDirectories(coreDirectory)) {
		for (const filename of ['config', 'config.toml']) {
			const path = join(directory, filename);
			try {
				const info = lstatSync(path);
				if (!info.isFile() || info.isSymbolicLink() || info.size > 1024 * 1024) return null;
				const contents = readFileSync(path, 'utf8');
				const configuration = Bun.TOML.parse(contents) as { include?: unknown; source?: unknown; target?: Record<string, { linker?: unknown }>; build?: Record<string, unknown> };
				// These settings can introduce alternate tools or sources which are not covered by this identity.
				if (configuration.include !== undefined || configuration.source !== undefined ||
					Object.values(configuration.target ?? {}).some(value => value?.linker !== undefined) || ['target-dir', 'build-dir', 'target', 'rustc', 'rustc-wrapper', 'rustc-workspace-wrapper']
					.some(key => configuration.build?.[key] !== undefined)) return null;
				hashes.push(createHash('sha256').update(filename).update('\0').update(contents).digest('hex'));
			} catch (error) {
				if ((error as NodeJS.ErrnoException).code !== 'ENOENT') return null;
			}
		}
	}
	return hashes;
}

/** Preserve an explicitly configured output directory instead of overriding its ownership. */
export function configuredCargoTargetDirectory(coreDirectory: string, configs: readonly string[]): string | undefined {
	const readConfig = (path: string): string => {
		const info = statSync(path);
		if (!info.isFile() || info.size > 1024 * 1024) throw new Error('Unsupported Cargo configuration file');
		return readFileSync(path, 'utf8');
	};
	const target = (contents: string, base: string): string | undefined => {
		const parsed = Bun.TOML.parse(contents) as { build?: { 'target-dir'?: unknown } };
		const value = parsed.build?.['target-dir'];
		return typeof value === 'string' ? resolve(base, value) : undefined;
	};
	for (const value of [...configs].reverse()) {
		try {
			const path = resolve(coreDirectory, value);
			const selected = value.includes('=') ? target(value, coreDirectory) : target(readConfig(path), dirname(dirname(path)));
			if (selected) return selected;
		} catch { /* Cargo reports malformed or unavailable user configuration itself. */ }
	}
	for (const directory of cargoConfigDirectories(coreDirectory)) {
		for (const filename of ['config', 'config.toml']) {
			try {
				const selected = target(readConfig(join(directory, filename)), dirname(directory));
				if (selected) return selected;
				break; // Cargo prefers extensionless config when both files exist.
			} catch (error) {
				if ((error as NodeJS.ErrnoException).code !== 'ENOENT') break;
			}
		}
	}
	return undefined;
}
