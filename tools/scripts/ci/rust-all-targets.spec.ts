import { expect, test } from 'bun:test';
import { needsCargoCheck } from './rust-all-targets.script';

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
