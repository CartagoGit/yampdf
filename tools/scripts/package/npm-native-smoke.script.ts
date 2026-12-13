#!/usr/bin/env bun
// Installs local native-worker npm tarballs offline and exercises ESM/CJS with real PDFs.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { nativePlatformTargets, nativeTargetForCurrentRuntime } from '../../../libs/native/platform-package.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { resolveConsumerNode } from './consumer-runtime-smoke.script.ts';
import { windowsProcessIdsForExecutable } from '../../../libs/native/native.helper.ts';

const root = resolve(import.meta.dir, '../../..');
const retainArchives = process.argv[2] === '--retain-archives' && process.argv.length === 3;
if (process.argv.length > 2 && !retainArchives) throw new Error('Usage: npm-native-smoke [--retain-archives]');
const product = productPaths(root);
const target = nativeTargetForCurrentRuntime();
if (!target) throw new Error(`no npm worker target for ${process.platform}/${process.arch} and detected libc`);
const fixture = join(product.core, 'tests/fixtures/signatures/certification.pdf');
if (!existsSync(fixture)) throw new Error(`synthetic PDF fixture is missing: ${fixture}`);

function run(command: string, args: string[], cwd: string, env = process.env): string {
	const result = spawnSync(command, args, { cwd, encoding: 'utf8', env });
	if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed: ${result.stderr || result.stdout || result.error}`);
	return result.stdout;
}

const packed = JSON.parse(run('bun', [join(root, 'tools/scripts/package/npm-native-pack.script.ts')], root)) as {
	coreVersion: string;
	target: string;
	binaryFilename: string;
	workerPackage: string;
	workerSourceSha256: string;
	sdk: { path: string; sha256: string };
	worker: { path: string; sha256: string };
};
if (packed.target !== target.id) throw new Error(`packed worker target ${packed.target} differs from runtime target ${target.id}`);
if (packed.workerPackage !== target.packageName) throw new Error(`packed worker package name does not match ${target.id}`);

const nodeExecutable = resolveConsumerNode();
const nodeVersion = spawnSync(nodeExecutable, ['--version'], { encoding: 'utf8' });
if (nodeVersion.status !== 0) throw new Error(`Node version probe failed: ${nodeVersion.stderr || nodeVersion.error}`);
const npmRuntime = process.env.YAMPDF_NPM_RUNTIME;
const npmCli = process.env.YAMPDF_NPM_CLI;
if (Boolean(npmRuntime) !== Boolean(npmCli)) throw new Error('set both YAMPDF_NPM_RUNTIME and YAMPDF_NPM_CLI to pin the npm client');
const npmVersion = spawnSync(npmRuntime ?? 'npm', [...(npmCli ? [npmCli] : []), '--version'], { encoding: 'utf8' });
if (npmVersion.status !== 0) throw new Error(`npm version probe failed: ${npmVersion.stderr || npmVersion.error}`);
// Node resolves modules through symlinks such as macOS /var before reporting their paths.
const consumer = realpathSync(mkdtempSync(join(tmpdir(), 'yampdf npm native consumer ')));
const emptyPath = join(consumer, 'empty PATH');
const inputs = join(consumer, 'input PDFs with spaces');
mkdirSync(emptyPath);
mkdirSync(inputs);
writeFileSync(join(consumer, 'package.json'), JSON.stringify({
	name: 'yampdf-native-offline-consumer',
	version: '0.0.0',
	private: true,
}, null, 2));
const input = join(inputs, 'fixture with spaces.pdf');
copyFileSync(fixture, input);
const esmFile = join(consumer, 'consumer.mjs');
const cjsFile = join(consumer, 'consumer.cjs');
const packageName = target.packageName;
const expectedWorkerPath = join(consumer, 'node_modules', packageName, packed.binaryFilename);
const common = `
const fixture = ${JSON.stringify(input)};
const output = ${JSON.stringify(join(consumer, 'merged output with spaces.pdf'))};
const workerPackage = ${JSON.stringify(packageName)};
const workerPath = ${JSON.stringify(expectedWorkerPath)};
const workerManifestPath = ${JSON.stringify(join(dirname(expectedWorkerPath), 'package.json'))};
assert.equal(typeof Bun, 'undefined', 'the consumer runs in plain Node');
assert.equal(api.version().platform, ${JSON.stringify(target.id.replace(/-(?:glibc|musl)$/u, ''))});
assert.ok(fs.existsSync(workerPath), 'npm installed the filtered native optional package');
assert.equal(require.resolve(workerPackage + '/package.json'), workerManifestPath);
assert.equal(require(workerPackage + '/package.json').version, ${JSON.stringify(packed.coreVersion)});
const onePageCount = api.inspect(fixture).pages;
assert.ok(onePageCount > 0);
api.mergeFiles([fixture, fixture], output, { overwrite: true });
const mergedPages = api.inspect(output).pages;
assert.equal(mergedPages, onePageCount * 2, 'native worker merged both local inputs');
console.log(JSON.stringify({ onePageCount, mergedPages, workerPackage, outputExists: fs.existsSync(output) }));
`;
writeFileSync(esmFile, `import assert from 'node:assert/strict'; import fs from 'node:fs'; import * as api from 'yampdf'; import { createRequire } from 'node:module'; const require = createRequire(import.meta.url); ${common}`);
writeFileSync(cjsFile, `const assert = require('node:assert/strict'); const fs = require('node:fs'); const api = require('yampdf'); ${common}`);

let failures = 0;
const reports: Array<{ format: string; result: unknown }> = [];
let summary: Record<string, unknown> | null = null;
try {
	const install = spawnSync(npmRuntime ?? 'npm', [
		...(npmCli ? [npmCli] : []),
		'install', '--ignore-scripts', '--offline', '--no-audit', '--no-fund', '--no-save', packed.sdk.path, packed.worker.path,
	], {
		cwd: consumer,
		encoding: 'utf8',
		env: { ...process.env, npm_config_offline: 'true', npm_config_ignore_scripts: 'true' },
	});
	if (install.status !== 0) throw new Error(`offline local npm install failed: ${install.stderr || install.stdout || install.error}`);
	const installedNativePackages = nativePlatformTargets()
		.filter((candidate) => existsSync(join(consumer, 'node_modules', candidate.packageName, 'package.json')))
		.map((candidate) => candidate.packageName);
	if (JSON.stringify(installedNativePackages) !== JSON.stringify([packageName])) {
		throw new Error(`npm installed native packages ${installedNativePackages.join(', ') || '(none)'}; expected only ${packageName}`);
	}
	if (process.platform === 'win32' && !windowsProcessIdsForExecutable(process.execPath).includes(process.pid)) {
		throw new Error('the Windows process check missed the known live smoke process');
	}
	for (const [format, script] of [['ESM', esmFile], ['CJS', cjsFile]] as const) {
		const result = spawnSync(nodeExecutable, [script], {
			cwd: consumer,
			encoding: 'utf8',
			env: {
				HOME: consumer,
				TMPDIR: consumer,
				PATH: emptyPath,
				npm_config_offline: 'true',
				...(process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot, TMP: consumer, TEMP: consumer } : {}),
				...(process.env.YAMPDF_NO_SANDBOX ? { YAMPDF_NO_SANDBOX: process.env.YAMPDF_NO_SANDBOX } : {}),
			},
		});
		if (result.status !== 0) throw new Error(`Node ${format} consumer failed: ${result.stderr || result.stdout || result.error}`);
		const detail = JSON.parse(result.stdout.trim()) as { mergedPages: number; workerPackage: string; outputExists: boolean };
		if (detail.workerPackage !== packageName || !detail.outputExists || detail.mergedPages < 2) throw new Error(`Node ${format} result does not prove packaged worker use`);
		reports.push({ format, result: detail });
	}
	const workerStillRunning = process.platform === 'win32'
		? windowsProcessIdsForExecutable(expectedWorkerPath).length !== 0
		: run('ps', ['-eo', 'args='], root).split('\n').some((line) => line.includes(expectedWorkerPath));
	if (workerStillRunning) throw new Error('an installed native worker process remained after the consumer exited');
	summary = {
		result: 'passed',
		platform: target.id,
		nodeVersion: nodeVersion.stdout.trim(),
	npmVersion: npmVersion.stdout.trim(),
		coreVersion: packed.coreVersion,
		sdkTarballSha256: packed.sdk.sha256,
		workerTarballSha256: packed.worker.sha256,
		workerBinarySha256: packed.workerSourceSha256,
		workerPackage: packageName,
		consumers: reports,
		noWorkerProcessRemained: true,
	};
} catch (error) {
	failures++;
	console.error(error instanceof Error ? error.message : String(error));
} finally {
	const packDirectory = dirname(packed.sdk.path);
	rmSync(consumer, { recursive: true, force: true });
	if (!retainArchives || failures) rmSync(packDirectory, { recursive: true, force: true });
}
const consumerRemoved = !existsSync(consumer);
if (!consumerRemoved) failures++;
if (summary) {
	const archives = retainArchives ? { sdk: packed.sdk, worker: packed.worker } : undefined;
	console.log(JSON.stringify({ ...summary, consumerDirectoryContainsSpaces: consumer.includes(' '), consumerRemoved, archives }));
}
if (failures) process.exitCode = 1;
