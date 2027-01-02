import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRepositoryFixture } from '../cache/repository-cache.service.ts';
import { needsCargoCheck, rustTargetIdentity } from './rust-all-targets.script';

test('requires Cargo for Rust and gate inputs anywhere in the landing delta', () => {
	for (const path of [
		'core/tests/render_stage_spec.rs',
		'core/Cargo.lock',
		'product/yampdf/core/tests/render_stage_spec.rs',
		'product/yampdf/core/Cargo.lock',
		'fixtures/contract/cases.json',
		'.cargo/config.toml',
		'Cargo.lock',
		'rust-toolchain.toml',
		'delendai.config.json',
		'.github/workflows/pr.yml',
		'tools/scripts/ci/rust-all-targets.script.ts',
	]) {
		expect(needsCargoCheck(['docs/quality.md', path])).toBe(true);
	}
});

test('skips Cargo on a known docs or preview-only merge delta', () => {
	expect(needsCargoCheck(['docs/quality.md', 'apps/preview/package.json'])).toBe(false);
});

test('requires Cargo when the merge delta is unavailable', () => {
	expect(needsCargoCheck(null)).toBe(true);
	expect(needsCargoCheck([])).toBe(true);
});

test('shares Rust targets across equal checkouts and isolates distinct or dirty inputs', () => {
	const temporary = process.platform === 'linux'
        ? createRepositoryFixture(join(import.meta.dir, '../../..'))
        : mkdtempSync(join(tmpdir(), 'yampdf-rust-target-key-'));
	const checkout = join(temporary, 'repo');
	const same = join(temporary, 'same');
	const core = 'product/yampdf/core';
	const coreDirectory = join(checkout, core);
	const configuration = join(checkout, '.cargo');
	const build = join(coreDirectory, 'build.rs');
	const git = (...args: string[]) => {
		const result = Bun.spawnSync(['git', '-C', checkout, ...args]);
		if (result.exitCode !== 0) throw new Error(result.stderr.toString());
	};
	const commit = (message: string) => {
		git('add', '.');
		git('-c', 'user.name=YamPdf test', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', message);
	};
	try {
		mkdirSync(coreDirectory, { recursive: true });
		mkdirSync(configuration);
		writeFileSync(build, 'fn main() {}\n');
		writeFileSync(join(configuration, 'config.toml'), '[build]\n');
		writeFileSync(join(checkout, '.gitignore'), 'target/\ngenerated.rs\n');
		git('init', '-q');
		commit('initial fixture');
		const original = rustTargetIdentity(checkout, coreDirectory);
		expect(original).toMatch(/^[a-f0-9]{64}$/u);
		git('worktree', 'add', '--detach', same, 'HEAD');
		expect(rustTargetIdentity(same, join(same, core))).toBe(original);

		mkdirSync(join(coreDirectory, 'target'));
		writeFileSync(join(coreDirectory, 'target', 'generated'), 'ignored build output');
		expect(rustTargetIdentity(checkout, coreDirectory)).toBe(original);
		writeFileSync(join(checkout, 'README.md'), 'documentation only');
		commit('documentation');
		expect(rustTargetIdentity(checkout, coreDirectory)).toBe(original);

		writeFileSync(build, 'fn main() { println!("schema v2"); }\n');
		expect(rustTargetIdentity(checkout, coreDirectory)).toBeNull();
		git('add', build);
		expect(rustTargetIdentity(checkout, coreDirectory)).toBeNull();
		commit('build script changes without a crate version change');
		const changedSource = rustTargetIdentity(checkout, coreDirectory);
		expect(changedSource).toMatch(/^[a-f0-9]{64}$/u);
		expect(changedSource).not.toBe(original);
		expect(rustTargetIdentity(same, join(same, core))).toBe(original);

		writeFileSync(join(configuration, 'config.toml'), '[build]\njobs = 2\n');
		expect(rustTargetIdentity(checkout, coreDirectory)).toBeNull();
		commit('cargo configuration changes');
		const changedConfig = rustTargetIdentity(checkout, coreDirectory);
		expect(changedConfig).toMatch(/^[a-f0-9]{64}$/u);
		expect(changedConfig).not.toBe(changedSource);
		writeFileSync(join(checkout, 'rust-toolchain.toml'), '[toolchain]\nchannel = "stable"\n');
		commit('toolchain changes');
		expect(rustTargetIdentity(checkout, coreDirectory)).toMatch(/^[a-f0-9]{64}$/u);
		expect(rustTargetIdentity(checkout, coreDirectory)).not.toBe(changedConfig);
		const generated = join(coreDirectory, 'generated.rs');
		writeFileSync(generated, 'ignored but not a build output');
		expect(rustTargetIdentity(checkout, coreDirectory)).toBeNull();
		unlinkSync(generated);
		writeFileSync(join(coreDirectory, 'extra.rs'), 'untracked Rust input');
		expect(rustTargetIdentity(checkout, coreDirectory)).toBeNull();
		expect(rustTargetIdentity(temporary, coreDirectory)).toBeNull();
	} finally {
		rmSync(temporary, { recursive: true, force: true });
	}
});
