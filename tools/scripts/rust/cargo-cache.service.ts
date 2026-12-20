import { randomUUID } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { cacheRoot, isOwnedRepositoryCache, pruneRepositoryCaches } from '../cache/repository-cache.service.ts';
import { cargoTargetIdentity } from './rust-target-identity.service.ts';

export interface CargoCacheRun {
	readonly cwd: string;
	readonly cargoArgs: readonly string[];
	readonly profile: string;
	readonly outputs?: readonly string[];
	readonly root: string;
	readonly timeoutMs?: number;
}

export interface CargoCacheResult {
	readonly exitCode: number;
	readonly targetDirectory: string;
	readonly shared: boolean;
	readonly identity: string | null;
}

export function canonicalBuildOutputs(cargoArgs: readonly string[]): string[] {
	if (cargoArgs[0] !== 'build') return [];
	const bins: string[] = [];
	for (let index = 0; index < cargoArgs.length; index++) {
		const argument = cargoArgs[index]!;
		if (argument === '--bin') bins.push(cargoArgs[++index] ?? '');
		else if (argument.startsWith('--bin=')) bins.push(argument.slice('--bin='.length));
	}
	const suffix = process.platform === 'win32' ? '.exe' : '';
	if (bins.length > 0) return bins.filter(Boolean).map((name) => `${name}${suffix}`);
	const library = process.platform === 'darwin' ? 'libyampdf.dylib' : process.platform === 'win32' ? 'yampdf.dll' : 'libyampdf.so';
	return [library, `yampdf-worker${suffix}`, `yampdf-engine${suffix}`];
}

export function commonRepositoryRoot(root: string): string | null {
	const result = Bun.spawnSync(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root });
	return result.exitCode === 0 ? resolve(result.stdout.toString().trim(), '..') : null;
}

function outputPath(targetBase: string, profile: string, name: string): string {
	if (!name || name.includes('\0') || name.includes('/') || name.includes('\\') || name === '.' || name === '..') {
		throw new Error(`Invalid Cargo artifact path: ${name}`);
	}
	const base = resolve(targetBase, profile);
	const destination = resolve(base, name);
	if (destination !== base && !destination.startsWith(`${base}${sep}`)) throw new Error(`Cargo artifact escapes target profile: ${name}`);
	return destination;
}

function safeTargetDirectory(targetBase: string, profile: string): string {
	const base = resolve(targetBase);
	const destination = resolve(base, profile);
	const relativePath = destination.slice(base.length + 1);
	let current = base;
	for (const part of [ 'target', ...relativePath.split(sep) ]) {
		current = part === 'target' && current === base ? base : join(current, part);
		if (!existsSync(current)) mkdirSync(current);
		const info = lstatSync(current);
		if (!info.isDirectory() || info.isSymbolicLink()) throw new Error(`Unsafe canonical Cargo output directory: ${current}`);
	}
	return destination;
}

function publishArtifacts(core: string, target: string, profile: string, outputs: readonly string[]): void {
	const sources = outputs.map(name => {
		const source = outputPath(target, profile, name);
		for (const directory of [target, resolve(target, profile)]) {
			const info = lstatSync(directory);
			if (!info.isDirectory() || info.isSymbolicLink()) throw new Error(`Unsafe cached Cargo output directory: ${directory}`);
		}
		const info = lstatSync(source);
		if (!info.isFile() || info.isSymbolicLink()) throw new Error(`Cargo did not produce a regular artifact: ${name}`);
		return { name, source, mode: info.mode & 0o777 };
	});
	const staged: Array<{ source: string; temporary: string; destination: string; mode: number }> = [];
	try {
		for (const item of sources) {
			const destination = outputPath(join(core, 'target'), profile, item.name);
			safeTargetDirectory(join(core, 'target'), profile);
			const temporary = `${destination}.yampdf-${process.pid}-${randomUUID()}.tmp`;
			staged.push({ source: item.source, temporary, destination, mode: item.mode });
			copyFileSync(item.source, temporary);
			const copy = lstatSync(temporary);
			if (!copy.isFile() || copy.isSymbolicLink()) throw new Error(`Cargo artifact staging failed: ${item.name}`);
			chmodSync(temporary, item.mode);
		}
		for (const item of staged) renameSync(item.temporary, item.destination);
	} finally {
		for (const item of staged) if (existsSync(item.temporary)) rmSync(item.temporary, { force: true });
	}
}

function cargoRun(cwd: string, cargoArgs: readonly string[], target?: string, timeoutMs?: number): number {
	const args = [...cargoArgs];
	if (target) {
		const separator = args.indexOf('--');
		args.splice(separator === -1 ? args.length : separator, 0, '--target-dir', target);
	}
	const environment = target ? { ...process.env, CARGO_TARGET_DIR: target } : process.env;
	const result = spawnSync('cargo', args, { cwd, env: environment, stdio: 'inherit', timeout: timeoutMs });
	if (result.error) throw result.error;
	return result.status ?? 1;
}

/** Run Cargo in the existing owned target lifecycle and publish only successful declared artifacts. */
export function runCachedCargo(run: CargoCacheRun): CargoCacheResult {
	const core = resolve(run.cwd);
	const sharedRoot = commonRepositoryRoot(run.root);
	const defaultTarget = join(core, 'target');
	const customTarget = process.env.CARGO_TARGET_DIR !== undefined || process.env.CARGO_BUILD_TARGET !== undefined || run.cargoArgs.some((arg) => arg === '--target-dir' || arg.startsWith('--target-dir=') || arg === '--target' || arg.startsWith('--target='));
	const identity = process.platform === 'linux' && sharedRoot && !customTarget
		? cargoTargetIdentity(run.root, core, run.profile)
		: null;
	const repositoryCacheScript = join(run.root, 'tools/scripts/cache/repository-cache.script.ts');
	const cargoCacheScript = join(run.root, 'tools/scripts/rust/cargo-cache.script.ts');
	const target = identity && sharedRoot ? join(cacheRoot(sharedRoot, 'all-targets'), identity) : defaultTarget;
	const occupied = identity && sharedRoot && existsSync(target) && !isOwnedRepositoryCache(sharedRoot, 'all-targets', identity);
	if (!identity || !sharedRoot || occupied || Bun.spawnSync(['flock', '--version']).exitCode !== 0) {
		return { exitCode: cargoRun(core, run.cargoArgs, undefined, run.timeoutMs), targetDirectory: defaultTarget, shared: false, identity };
	}
	try {
		const command = [process.execPath, cargoCacheScript, '--locked', run.root, sharedRoot, identity, run.profile,
			JSON.stringify(run.outputs ?? []), String(run.timeoutMs ?? ''), '--', ...run.cargoArgs];
		const result = Bun.spawnSync([process.execPath, repositoryCacheScript, '--run-target', sharedRoot, identity, '--', ...command], {
			cwd: run.root, stdout: 'inherit', stderr: 'inherit',
			timeout: run.timeoutMs,
		});
		return { exitCode: result.exitCode, targetDirectory: target, shared: true, identity };
	} finally {
		try { pruneRepositoryCaches(sharedRoot, repositoryCacheScript, identity); }
		catch (error) { console.error('Owned Cargo cache cleanup deferred:', String(error)); }
	}
}

/** Child entrypoint called only while the repository-cache script holds this exact key lock. */
export function runLockedCargo(root: string, sharedRoot: string, expectedIdentity: string, profile: string, outputs: readonly string[], cargoArgs: readonly string[], timeoutMs?: number): number {
	const core = join(root, 'product/yampdf/core');
	const identity = cargoTargetIdentity(root, core, profile);
	if (identity !== expectedIdentity) throw new Error('Cargo inputs changed before the target lock was acquired');
	const target = join(cacheRoot(sharedRoot, 'all-targets'), identity);
	const status = cargoRun(core, cargoArgs, target, timeoutMs);
	if (status !== 0) return status;
	publishArtifacts(core, target, profile, outputs);
	return 0;
}
