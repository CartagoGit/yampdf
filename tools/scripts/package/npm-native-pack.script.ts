#!/usr/bin/env bun
// Builds local-only npm tarballs for the TS SDK and the worker matching this host.
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { nativePlatformTargets, nativeTargetForCurrentRuntime, nativeWorkerOptionalDependencies, nativeWorkerPackageManifest } from '../../../libs/native/platform-package.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { cargoHostTarget, nativeNoticeMembers, readLockedCargoGraph, stageNativeNoticeMembers, verifyNativeNoticeArchive } from './native-notices.service.ts';

const root = resolve(import.meta.dir, '../../..');
const product = productPaths(root);
const sdkRoot = product.bindings.ts;
const coreVersion = (JSON.parse(readFileSync(join(root, 'releases/compatibility.json'), 'utf8')) as {
	components: { core: { version: string } };
}).components.core.version;
const cargo = readFileSync(join(product.core, 'Cargo.toml'), 'utf8');
if (!new RegExp(`^version = "${coreVersion.replaceAll('.', '\\.')}"$`, 'm').test(cargo)) {
	throw new Error(`release compatibility core ${coreVersion} does not match Cargo.toml`);
}
const sdk = JSON.parse(readFileSync(join(sdkRoot, 'package.json'), 'utf8')) as {
	name: string;
	optionalDependencies?: Record<string, string>;
};
const expectedOptional = nativeWorkerOptionalDependencies(coreVersion);
if (JSON.stringify(Object.fromEntries(Object.entries(sdk.optionalDependencies ?? {}).sort()))
	!== JSON.stringify(Object.fromEntries(Object.entries(expectedOptional).sort()))) {
	throw new Error(`TS optional worker dependencies do not exactly match core ${coreVersion} platform package targets`);
}

const target = nativeTargetForCurrentRuntime();
if (!target) throw new Error(`no npm worker target for ${process.platform}/${process.arch} and detected libc`);
if (!nativePlatformTargets().includes(target)) throw new Error(`unregistered npm worker target: ${target.id}`);
const cargoTargetDir = resolve(process.env.CARGO_TARGET_DIR ?? join(product.core, 'target'));
const cargoBuild = spawnSync('cargo', ['build', '--locked', '--offline', '--release', '--manifest-path', join(product.core, 'Cargo.toml'), '--bin', 'yampdf-worker'], {
	cwd: root,
	encoding: 'utf8',
	env: { ...process.env, CARGO_TARGET_DIR: cargoTargetDir },
});
if (cargoBuild.status !== 0) throw new Error(`native worker build failed: ${cargoBuild.stderr || cargoBuild.stdout || cargoBuild.error}`);
const workerSource = join(cargoTargetDir, 'release', target.binaryFilename);
if (!existsSync(workerSource)) throw new Error(`matching worker binary is missing after build: ${workerSource}`);

function run(command: string, args: string[], cwd: string): string {
	const result = spawnSync(command, args, { cwd, encoding: 'utf8', env: { ...process.env, npm_config_ignore_scripts: 'true' } });
	if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed: ${result.stderr || result.stdout || result.error}`);
	return result.stdout;
}

function sha256(path: string): string {
	return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function pack(directory: string, output: string): { filename: string; path: string; sha256: string } {
	const npmRuntime = process.env.YAMPDF_NPM_RUNTIME;
	const npmCli = process.env.YAMPDF_NPM_CLI;
	if (Boolean(npmRuntime) !== Boolean(npmCli)) throw new Error('set both YAMPDF_NPM_RUNTIME and YAMPDF_NPM_CLI to pin the npm client');
	const command = npmRuntime ?? 'npm';
	const args = [...(npmCli ? [npmCli] : []), 'pack', '--ignore-scripts', '--pack-destination', output, '--json'];
	const result = JSON.parse(run(command, args, directory)) as unknown;
	const entries = Array.isArray(result) ? result : result && typeof result === 'object' ? Object.values(result) : [];
	const [packed] = entries as { filename?: unknown; name?: unknown; version?: unknown }[];
	const manifest = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8')) as { name: string; version: string };
	const filename = packed?.filename;
	if (entries.length !== 1 || packed?.name !== manifest.name || packed.version !== manifest.version
		|| typeof filename !== 'string' || !/^[^/\\]+\.tgz$/u.test(filename)) {
		throw new Error(`npm pack did not produce the expected tarball for ${manifest.name}@${manifest.version}`);
	}
	const path = join(output, filename);
	return { filename, path, sha256: sha256(path) };
}

const cache = join(root, '.cache/yampdf');
mkdirSync(cache, { recursive: true });
const output = mkdtempSync(join(cache, 'npm-native-packs-'));
const stage = mkdtempSync(join(cache, 'npm-native-stage-'));
try {
	const built = spawnSync('bun', [join(root, 'tools/scripts/package/build-ts-binding.script.ts')], { cwd: root, encoding: 'utf8' });
	if (built.status !== 0) throw new Error(`TS package build failed: ${built.stderr || built.stdout || built.error}`);
	const sdkStage = join(stage, 'typescript-sdk');
	mkdirSync(sdkStage, { recursive: true });
	cpSync(join(sdkRoot, 'dist'), join(sdkStage, 'dist'), { recursive: true });
	for (const filename of ['package.json', 'README.md', 'CHANGELOG.md']) {
		copyFileSync(join(sdkRoot, filename), join(sdkStage, filename));
	}
	copyFileSync(join(root, 'LICENSE'), join(sdkStage, 'LICENSE'));
	const sdkTarball = pack(sdkStage, output);

	const nativeRoot = join(stage, 'native-worker');
	mkdirSync(nativeRoot, { recursive: true });
	writeFileSync(join(nativeRoot, 'package.json'), `${JSON.stringify(nativeWorkerPackageManifest(target, coreVersion), null, 2)}\n`);
	copyFileSync(join(root, 'LICENSE'), join(nativeRoot, 'LICENSE'));
	copyFileSync(workerSource, join(nativeRoot, target.binaryFilename));
	if (process.platform !== 'win32') chmodSync(join(nativeRoot, target.binaryFilename), 0o755);
	const manifest = join(product.core, 'Cargo.toml');
	const notices = nativeNoticeMembers(manifest, readLockedCargoGraph(manifest, cargoHostTarget()));
	stageNativeNoticeMembers(nativeRoot, notices);
	const workerTarball = pack(nativeRoot, output);
	verifyNativeNoticeArchive(workerTarball.path, 'package', notices, readFileSync(join(root, 'LICENSE')));
	if (dirname(workerTarball.path) !== dirname(sdkTarball.path)) throw new Error('SDK and worker tarballs must share one local pack directory');
	const summary = {
		coreVersion,
		target: target.id,
		workerPackage: target.packageName,
		binaryFilename: target.binaryFilename,
		workerSourceSha256: sha256(workerSource),
		sdk: sdkTarball,
		worker: workerTarball,
	};
	console.log(JSON.stringify(summary, null, 2));
} finally {
	rmSync(stage, { recursive: true, force: true });
}
