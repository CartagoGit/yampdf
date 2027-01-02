#!/usr/bin/env bun
// Packs one TypeScript SDK and prepares the matching worker for its consumer smoke.
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { nativePlatformTargets, nativeTargetForCurrentRuntime } from '../../../libs/native/platform-package.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { parseWorkerAssetManifest, workerAssetFilename, workerAssetUrl } from '../../../libs/native/worker-assets.service.ts';
import { git } from '../release/engine/git.helper.ts';
import { npmReadmePath, projectNpmReadme } from './npm-package-readme.service.ts';
import { readNpmWorkerManifest, verifyNpmWorkerFile } from './npm-worker-input.service.ts';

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
	optionalDependencies?: Record<string, string>;
};
if (Object.keys(sdk.optionalDependencies ?? {}).some((name) => nativePlatformTargets().some((target) => target.packageName === name))) {
	throw new Error('The SDK must use the release worker manifest for native distribution');
}

const target = nativeTargetForCurrentRuntime();
if (!target) throw new Error(`no npm worker target for ${process.platform}/${process.arch} and detected libc`);
const sourceRevision = git(['rev-parse', 'HEAD']).trim();
const releaseInputs = process.env.YAMPDF_RELEASE_WORKER_DIR && resolve(process.env.YAMPDF_RELEASE_WORKER_DIR);
const cargoTargetDir = resolve(process.env.CARGO_TARGET_DIR ?? join(product.core, 'target'));
let workerSource: string;
let manifest;
if (releaseInputs) {
	manifest = await readNpmWorkerManifest(releaseInputs, sourceRevision, coreVersion);
	await Promise.all(manifest.assets.map((asset) => verifyNpmWorkerFile(releaseInputs, asset)));
	workerSource = join(releaseInputs, workerAssetFilename(target.id));
} else {
	const cargoBuild = spawnSync('cargo', ['build', '--locked', '--offline', '--release', '--manifest-path', join(product.core, 'Cargo.toml'), '--bin', 'yampdf-worker'], {
		cwd: root,
		encoding: 'utf8',
		env: { ...process.env, CARGO_TARGET_DIR: cargoTargetDir },
	});
	if (cargoBuild.status !== 0) throw new Error(`native worker build failed: ${cargoBuild.stderr || cargoBuild.stdout || cargoBuild.error}`);
	workerSource = join(cargoTargetDir, 'release', target.binaryFilename);
	if (!existsSync(workerSource)) throw new Error(`matching worker binary is missing after build: ${workerSource}`);
	const worker = readFileSync(workerSource);
	manifest = parseWorkerAssetManifest({
		schemaVersion: 1,
		releaseTag: 'v0.0.0',
		revision: sourceRevision,
		coreVersion,
		assets: nativePlatformTargets().map(({ id }) => {
			const bytes = id === target.id ? worker : Buffer.from(id);
			return { target: id, filename: workerAssetFilename(id), bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
		}),
	});
}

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
	for (const filename of ['package.json', 'CHANGELOG.md']) {
		copyFileSync(join(sdkRoot, filename), join(sdkStage, filename));
	}
	const readme = readFileSync(join(root, npmReadmePath), 'utf8');
	writeFileSync(join(sdkStage, 'README.md'), releaseInputs ? projectNpmReadme(readme, sourceRevision) : readme);
	copyFileSync(join(root, 'LICENSE'), join(sdkStage, 'LICENSE'));
	if (!releaseInputs) {
		const fixturePackage = { ...JSON.parse(readFileSync(join(sdkStage, 'package.json'), 'utf8')), private: true };
		writeFileSync(join(sdkStage, 'package.json'), `${JSON.stringify(fixturePackage, null, 2)}\n`);
	}
	writeFileSync(join(sdkStage, 'dist', 'worker-assets.json'), `${JSON.stringify(manifest, null, 2)}\n`);
	const sdkTarball = pack(sdkStage, output);
	const summary = {
		coreVersion,
		target: target.id,
		binaryFilename: target.binaryFilename,
		workerSource,
		workerSourceSha256: sha256(workerSource),
		workerAssetUrl: workerAssetUrl(manifest.releaseTag, target.id),
		sdk: sdkTarball,
	};
	console.log(JSON.stringify(summary, null, 2));
} catch (error) {
	rmSync(output, { recursive: true, force: true });
	throw error;
} finally {
	rmSync(stage, { recursive: true, force: true });
}
