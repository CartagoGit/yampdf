#!/usr/bin/env bun
import { createHash } from 'node:crypto';
import { isAbsolute, relative, sep } from 'node:path';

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
	if (process.env.CARGO_TARGET_DIR || process.env.RUSTC || process.env.RUSTC_WRAPPER || process.env.RUSTC_WORKSPACE_WRAPPER) return null;
	const source = rustTargetIdentity(root, coreDirectory);
	if (!source) return null;
	const cargo = versionOutput('cargo', ['--version'], root);
	const rustc = versionOutput('rustc', ['--version', '--verbose'], root);
	if (!cargo || !rustc) return null;
	const environment = Object.entries(process.env)
		.filter(([name]) => /^(?:RUSTFLAGS|CARGO_ENCODED_RUSTFLAGS|RUSTUP_TOOLCHAIN|CARGO_HOME|RUSTC_BOOTSTRAP|RUSTDOC|CC|CXX|AR|CFLAGS|CXXFLAGS|LDFLAGS|PKG_CONFIG(?:_[A-Z0-9_]+)?|CARGO_PROFILE_[A-Z0-9_]+|CARGO_TARGET_[A-Z0-9_]+_LINKER)$/u.test(name))
		.sort(([a], [b]) => a.localeCompare(b));
	return createHash('sha256').update(JSON.stringify({
		source, platform: process.platform, arch: process.arch, profile, cargo, rustc, environment,
	})).digest('hex');
}
