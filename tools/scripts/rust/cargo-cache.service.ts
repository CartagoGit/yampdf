import { createHash, randomUUID } from 'node:crypto';
import { chmodSync, closeSync, constants, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { cacheLockPath, cacheRoot, createRepositoryFixture, isOwnedRepositoryCache, pruneRepositoryCaches } from '../cache/repository-cache.service.ts';
import { cargoTargetIdentity, configuredCargoTargetDirectory } from './rust-target-identity.service.ts';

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
	const command = cargoArgs[0]?.startsWith('+') ? cargoArgs[1] : cargoArgs[0];
	if (command !== 'build') return [];
	const bins: string[] = [];
	for (let index = 0; index < cargoArgs.length; index++) {
		const argument = cargoArgs[index]!;
		if (argument === '--bin') bins.push(cargoArgs[++index] ?? '');
		else if (argument.startsWith('--bin=')) bins.push(argument.slice('--bin='.length));
	}
	const triple = cargoOption(cargoArgs, '--target') ?? process.env.CARGO_BUILD_TARGET;
	const windows = triple ? triple.includes('-windows-') : process.platform === 'win32';
	const macos = triple ? triple.includes('-apple-darwin') : process.platform === 'darwin';
	const suffix = windows ? '.exe' : '';
	const library = macos ? 'libyampdf.dylib' : windows ? 'yampdf.dll' : 'libyampdf.so';
	const selectedBins = cargoArgs.includes('--bins') ? ['yampdf-worker', 'yampdf-engine'] : bins.filter(Boolean);
	if (selectedBins.length > 0) return [...(cargoArgs.includes('--lib') ? [library] : []), ...selectedBins.map(name => `${name}${suffix}`)];
	if (cargoArgs.includes('--lib')) return [library];
	return [library, `yampdf-worker${suffix}`, `yampdf-engine${suffix}`];
}

export function commonRepositoryRoot(root: string): string | null {
	const result = Bun.spawnSync(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root });
	return result.exitCode === 0 ? resolve(result.stdout.toString().trim(), '..') : null;
}

function outputPath(targetBase: string, profile: string, name: string): string {
	if (!/^[a-zA-Z0-9_-]{1,128}(?:\/[a-zA-Z0-9_-]{1,48})?$/u.test(profile) || !name || name.startsWith('.') || name.includes('\0') || name.includes('/') || name.includes('\\')) {
		throw new Error(`Invalid Cargo artifact path: ${profile}/${name}`);
	}
	const base = resolve(targetBase, profile);
	const destination = resolve(base, name);
	if (!destination.startsWith(`${base}${sep}`)) throw new Error(`Cargo artifact escapes target profile: ${name}`);
	return destination;
}

function safeTargetDirectory(targetBase: string, profile: string): string {
	const base = resolve(targetBase);
	const destination = resolve(base, profile);
	let current = base;
	for (const part of ['', ...profile.split('/')]) {
		current = join(current, part);
		try { mkdirSync(current, { mode: 0o700 }); }
		catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
		const info = lstatSync(current);
		if (!info.isDirectory() || info.isSymbolicLink() ||
			(process.getuid && (info.uid !== process.getuid() || (info.mode & 0o022) !== 0))) {
			throw new Error(`Unsafe canonical Cargo output directory: ${current}`);
		}
	}
	return destination;
}

/** An exclusive profile lock also serializes publishers using different Cargo fingerprints. */
function withPublicationLock(directory: string, publish: () => void): void {
	const lock = join(directory, '.yampdf-publish.lock');
	const deadline = Date.now() + 30_000;
	const wait = new Int32Array(new SharedArrayBuffer(4));
	while (true) {
		let descriptor: number;
		try { descriptor = openSync(lock, 'wx', 0o600); }
		catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || Date.now() >= deadline) {
				throw new Error(`Canonical Cargo artifact publication is locked: ${directory}`, { cause: error });
			}
			Atomics.wait(wait, 0, 0, 25);
			continue;
		}
		try {
			try { writeFileSync(descriptor, `${process.pid}\n`); }
			finally { closeSync(descriptor); }
			publish();
		} finally { rmSync(lock, { force: true }); }
		return;
	}
}

interface StagedArtifact {
	readonly temporary: string;
	readonly destination: string;
	readonly backup: string | null;
}

/** Stage complete replacements under one profile lock; restore the previous set on any rename error. */
export function publishArtifacts(core: string, target: string, profile: string, outputs: readonly string[], replace = renameSync, alreadyLocked = false): void {
	if (outputs.length === 0) return;
	if (new Set(outputs).size !== outputs.length) throw new Error('Duplicate canonical Cargo artifacts');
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
	const canonicalTarget = join(core, 'target');
	const directory = safeTargetDirectory(canonicalTarget, profile);
	const transaction = () => {
		const staged: StagedArtifact[] = [];
		const published: StagedArtifact[] = [];
		const retainedBackups = new Set<string>();
		try {
			for (const item of sources) {
				const destination = outputPath(canonicalTarget, profile, item.name);
				const temporary = `${destination}.yampdf-${randomUUID()}.tmp`;
				let original: ReturnType<typeof lstatSync> | undefined;
				try { original = lstatSync(destination); }
				catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
				if (original && (!original.isFile() || original.isSymbolicLink())) throw new Error(`Unsafe canonical Cargo artifact: ${destination}`);
				const backup = original ? `${destination}.yampdf-${randomUUID()}.backup` : null;
				staged.push({ temporary, destination, backup });
				if (backup && original) {
					copyFileSync(destination, backup, constants.COPYFILE_EXCL);
					chmodSync(backup, Number(original.mode) & 0o777);
				}
				copyFileSync(item.source, temporary, constants.COPYFILE_EXCL);
				chmodSync(temporary, item.mode);
			}
			for (const item of staged) {
				replace(item.temporary, item.destination);
				published.push(item);
			}
		} catch (error) {
			const rollbackFailures: unknown[] = [];
			for (const item of published.reverse()) {
				try {
					if (item.backup) renameSync(item.backup, item.destination);
					else rmSync(item.destination);
				} catch (rollbackError) {
					if (item.backup) retainedBackups.add(item.backup);
					rollbackFailures.push(rollbackError);
				}
			}
			if (rollbackFailures.length) throw new AggregateError([error, ...rollbackFailures], `Canonical Cargo rollback failed; retained backups: ${[...retainedBackups].join(', ')}`);
			throw error;
		} finally {
			for (const item of staged) {
				if (existsSync(item.temporary)) rmSync(item.temporary, { force: true });
				if (item.backup && !retainedBackups.has(item.backup) && existsSync(item.backup)) rmSync(item.backup, { force: true });
			}
		}
	};
	if (alreadyLocked) transaction();
	else withPublicationLock(directory, transaction);
}

export function publishCanonicalArtifacts(root: string, core: string, target: string, profile: string, outputs: readonly string[]): void {
	if (!outputs.length) return;
	const flock = process.platform === 'linux' ? Bun.which('flock') : null;
	if (!flock) { publishArtifacts(core, target, profile, outputs); return; }
	const key = createHash('sha256').update(`canonical-cargo:${resolve(core)}:${profile}`).digest('hex');
	const lock = cacheLockPath(root, 'all-targets', key);
	const result = Bun.spawnSync([flock, '--exclusive', '--wait', '30', lock, process.execPath,
		join(import.meta.dir, 'cargo-cache.script.ts'), '--publish', core, target, profile, JSON.stringify(outputs)],
	{ stdout: 'inherit', stderr: 'inherit' });
	if (result.exitCode !== 0) throw new Error(`Canonical Cargo artifact publication failed (${result.exitCode})`);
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
	if (result.status === null) throw new Error(`Cargo terminated by ${result.signal ?? 'an unknown signal'}`);
	return result.status;
}

function cargoOptions(args: readonly string[], name: string): string[] {
	const separator = args.indexOf('--');
	const options = separator === -1 ? args : args.slice(0, separator);
	const values: string[] = [];
	for (let index = 0; index < options.length; index++) {
		const argument = options[index]!;
		if (argument === name && options[index + 1] !== undefined) values.push(options[++index]!);
		else if (argument.startsWith(`${name}=`)) values.push(argument.slice(name.length + 1));
	}
	return values;
}

function cargoOption(args: readonly string[], name: string): string | undefined {
	return cargoOptions(args, name).at(-1);
}

function runDisposableCargo(run: CargoCacheRun, sharedRoot: string | null, identity: string | null): CargoCacheResult {
	const core = resolve(run.cwd);
	// The same disposable fixture mechanism is already used by rust-all-targets.
	const target = process.platform === 'linux'
		? createRepositoryFixture(sharedRoot ?? run.root)
		: mkdtempSync(join(tmpdir(), 'yampdf-cargo-'));
	let completed = false;
	try {
		const exitCode = cargoRun(core, run.cargoArgs, target, run.timeoutMs);
		completed = true;
		if (exitCode === 0) {
			const targetTriple = cargoOption(run.cargoArgs, '--target') ?? process.env.CARGO_BUILD_TARGET;
			const profile = targetTriple ? `${basename(targetTriple, '.json')}/${run.profile}` : run.profile;
			publishCanonicalArtifacts(sharedRoot ?? run.root, core, target, profile, run.outputs ?? []);
		}
		return { exitCode, targetDirectory: join(core, 'target'), shared: false, identity };
	} finally {
		if (completed) {
			try { rmSync(target, { recursive: true, force: true }); }
			catch (error) { console.error('Owned disposable Cargo cache cleanup deferred:', String(error)); }
		} else console.error(`Cargo teardown was not verified; preserving disposable target ${target}`);
	}
}

/** Run Cargo in the existing owned target lifecycle and publish only successful declared artifacts. */
export function runCachedCargo(run: CargoCacheRun): CargoCacheResult {
	const core = resolve(run.cwd);
	const sharedRoot = commonRepositoryRoot(run.root);
	const configs = cargoOptions(run.cargoArgs, '--config');
	const customDirectory = cargoOption(run.cargoArgs, '--target-dir') ?? process.env.CARGO_TARGET_DIR ?? process.env.CARGO_BUILD_TARGET_DIR
		?? configuredCargoTargetDirectory(core, configs);
	if (customDirectory !== undefined) {
		return { exitCode: cargoRun(core, run.cargoArgs, undefined, run.timeoutMs), targetDirectory: resolve(core, customDirectory), shared: false, identity: null };
	}
	const crossTarget = cargoOption(run.cargoArgs, '--target') ?? process.env.CARGO_BUILD_TARGET;
	const customConfig = configs.length > 0 || run.cargoArgs[0]?.startsWith('+');
	const identity = process.platform === 'linux' && sharedRoot && !crossTarget && !customConfig
		? cargoTargetIdentity(run.root, core, run.profile)
		: null;
	const repositoryCacheScript = join(run.root, 'tools/scripts/cache/repository-cache.script.ts');
	const cargoCacheScript = join(run.root, 'tools/scripts/rust/cargo-cache.script.ts');
	if (!identity || !sharedRoot || !Bun.which('flock')) {
		return runDisposableCargo(run, sharedRoot, identity);
	}
	const target = join(cacheRoot(sharedRoot, 'all-targets'), identity);
	if (existsSync(target) && !isOwnedRepositoryCache(sharedRoot, 'all-targets', identity)) {
		return runDisposableCargo(run, sharedRoot, identity);
	}
	try {
		const command = [process.execPath, cargoCacheScript, '--locked', run.root, sharedRoot, identity, run.profile,
			JSON.stringify(run.outputs ?? []), String(run.timeoutMs ?? ''), '--', ...run.cargoArgs];
		const result = Bun.spawnSync([process.execPath, repositoryCacheScript, '--run-target', sharedRoot, identity, '--', ...command], {
			cwd: run.root, stdout: 'inherit', stderr: 'inherit',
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
	publishCanonicalArtifacts(sharedRoot, core, target, profile, outputs);
	return 0;
}
