import { afterEach, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareCargoCache } from './cargo-cache.service.ts';
import { isOwnedRepositoryCache } from '../cache/repository-cache.service.ts';

const roots: string[] = [];
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }); });

function fixture(): string {
	const root = mkdtempSync(join(tmpdir(), 'yampdf-local-cargo-'));
	roots.push(root);
	mkdirSync(join(root, 'product/yampdf/core'), { recursive: true });
	writeFileSync(join(root, 'product/yampdf/core/Cargo.toml'), '');
	return root;
}

describe('local Cargo target cache', () => {
	test('reuses an owned fingerprint for the same profile and separates changed lock inputs', () => {
		const root = fixture();
		writeFileSync(join(root, 'product/yampdf/core/Cargo.lock'), 'lock-a');
		const first = prepareCargoCache(root, 'release');
		const second = prepareCargoCache(root, 'release');
		expect(first.targetDir).toBe(second.targetDir);
		expect(first.env.CARGO_TARGET_DIR).toBe(first.targetDir);
		expect(first.lockPath).toBe(second.lockPath);
		expect(isOwnedRepositoryCache(root, 'all-targets', first.targetDir.split('/').at(-1)!)).toBe(true);
		first.finish(); second.finish();
		writeFileSync(join(root, 'product/yampdf/core/Cargo.lock'), 'lock-b');
		const changed = prepareCargoCache(root, 'release');
		expect(changed.targetDir).not.toBe(first.targetDir);
		changed.finish();
	});

	test('preserves an explicit caller target directory without taking ownership', () => {
		const root = fixture();
		const requested = join(root, 'custom-target');
		const run = prepareCargoCache(root, 'release', { ...process.env, CARGO_TARGET_DIR: requested });
		expect(run.targetDir).toBe(requested);
		expect(run.env.CARGO_TARGET_DIR).toBe(requested);
		expect(readFileSync(join(root, 'product/yampdf/core/Cargo.toml'), 'utf8')).toBe('');
		run.finish();
		expect(isOwnedRepositoryCache(root, 'all-targets', requested.split('/').at(-1)!)).toBe(false);
	});
});
