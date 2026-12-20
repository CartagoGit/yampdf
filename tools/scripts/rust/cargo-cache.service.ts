import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { cacheLockPath, markRepositoryCache, pruneRepositoryCaches } from '../cache/repository-cache.service.ts';

export interface ICargoCacheRun {
	readonly targetDir: string;
	readonly env: NodeJS.ProcessEnv;
	readonly lockPath?: string;
	finish(): void;
}

/** Prepare an owned, fingerprinted target directory for one local Cargo command. */
export function prepareCargoCache(root: string, cargoProfile: string, environment: NodeJS.ProcessEnv = process.env): ICargoCacheRun {
	const explicitTarget = environment.CARGO_TARGET_DIR;
	if (explicitTarget) return { targetDir: explicitTarget, env: environment, finish() {} };
	const core = join(root, 'product/yampdf/core');
	const cargo = spawnSync('cargo', ['--version'], { cwd: core, encoding: 'utf8' });
	const rustc = spawnSync('rustc', ['--version'], { cwd: core, encoding: 'utf8' });
	if (cargo.status !== 0 || rustc.status !== 0) throw new Error('Unable to fingerprint the local Cargo toolchain');
	const digest = createHash('sha256');
	for (const path of ['Cargo.toml', 'Cargo.lock']) digest.update(path).update(readFileSync(join(core, path)));
	digest.update(JSON.stringify({
		cargo: cargo.stdout.trim(), rustc: rustc.stdout.trim(), platform: process.platform, arch: process.arch,
		profile: cargoProfile, rustflags: environment.RUSTFLAGS ?? '', target: environment.CARGO_BUILD_TARGET ?? '',
	}));
	const key = digest.digest('hex');
	const targetDir = markRepositoryCache(root, 'all-targets', key, true);
	const lockPath = cacheLockPath(root, 'all-targets', key);
	let finished = false;
	return {
		targetDir,
		lockPath,
		env: { ...environment, CARGO_TARGET_DIR: targetDir },
		finish() {
			if (finished) return;
			finished = true;
			markRepositoryCache(root, 'all-targets', key, false);
			pruneRepositoryCaches(root, join(root, 'tools/scripts/cache/repository-cache.script.ts'), key);
		},
	};
}
