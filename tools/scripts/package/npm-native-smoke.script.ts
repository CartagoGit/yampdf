#!/usr/bin/env bun
// Installs the single SDK npm tarball offline and exercises its native worker.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { nativeTargetForCurrentRuntime } from '../../../libs/native/platform-package.service.ts';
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
	workerSourceSha256: string;
	sdk: { path: string; sha256: string };
	workerSource: string;
	workerAssetUrl: string;
};
if (packed.target !== target.id) throw new Error(`packed worker target ${packed.target} differs from runtime target ${target.id}`);
if (!packed.workerSource || !packed.workerAssetUrl) throw new Error('pack receipt is missing workerSource or workerAssetUrl');
const workerSource = resolve(packed.workerSource);
if (!existsSync(workerSource)) throw new Error(`worker source is missing: ${workerSource}`);
const workerDigest = createHash('sha256').update(readFileSync(workerSource)).digest('hex');
if (workerDigest !== packed.workerSourceSha256) throw new Error('worker source digest differs from pack receipt');
const workerUrl = new URL(packed.workerAssetUrl);
if (workerUrl.protocol !== 'https:' || workerUrl.hostname !== 'github.com') throw new Error(`unexpected worker asset URL: ${packed.workerAssetUrl}`);

const nodeExecutable = resolveConsumerNode();
const nodeVersion = spawnSync(nodeExecutable, ['--version'], { encoding: 'utf8' });
if (nodeVersion.status !== 0) throw new Error(`Node version probe failed: ${nodeVersion.stderr || nodeVersion.error}`);
const npmRuntime = process.env.YAMPDF_NPM_RUNTIME;
const npmCli = process.env.YAMPDF_NPM_CLI;
if (Boolean(npmRuntime) !== Boolean(npmCli)) throw new Error('set both YAMPDF_NPM_RUNTIME and YAMPDF_NPM_CLI to pin the npm client');
const npmVersion = spawnSync(npmRuntime ?? 'npm', [...(npmCli ? [npmCli] : []), '--version'], { encoding: 'utf8' });
if (npmVersion.status !== 0) throw new Error(`npm version probe failed: ${npmVersion.stderr || npmVersion.error}`);

const consumer = realpathSync(mkdtempSync(join(tmpdir(), 'yampdf npm native consumer ')));
const bunConsumer = realpathSync(mkdtempSync(join(tmpdir(), 'yampdf bun native consumer ')));
const cache = mkdtempSync(join(tmpdir(), 'yampdf native worker cache '));
const emptyPath = join(consumer, 'empty PATH');
const inputs = join(consumer, 'input PDFs with spaces');
mkdirSync(emptyPath);
mkdirSync(inputs);
for (const directory of [consumer, bunConsumer]) writeFileSync(join(directory, 'package.json'), JSON.stringify({ name: 'yampdf-native-offline-consumer', version: '0.0.0', private: true }, null, 2));
const input = join(inputs, 'fixture with spaces.pdf');
copyFileSync(fixture, input);
const output = join(consumer, 'merged output with spaces.pdf');
const esmFile = join(consumer, 'consumer.mjs');
const cjsFile = join(consumer, 'consumer.cjs');
const pureFile = join(consumer, 'import-only.cjs');
const bunFile = join(bunConsumer, 'consumer.ts');
const preload = join(consumer, 'worker-fetch-preload.cjs');
const fetchLog = join(consumer, 'worker-fetch.log');
const common = `
const fixture = ${JSON.stringify(input)};
const output = ${JSON.stringify(output)};
assert.equal(api.version().platform, ${JSON.stringify(target.id.replace(/-(?:glibc|musl)$/u, ''))});
const onePageCount = api.inspect(fixture).pages;
assert.ok(onePageCount > 0);
api.mergeFiles([fixture, fixture], output, { overwrite: true });
const mergedPages = api.inspect(output).pages;
assert.equal(mergedPages, onePageCount * 2, 'native worker merged both local inputs');
console.log(JSON.stringify({ onePageCount, mergedPages, outputExists: fs.existsSync(output) }));
`;
writeFileSync(esmFile, `import assert from 'node:assert/strict'; import fs from 'node:fs'; import * as api from 'yampdf'; ${common}`);
writeFileSync(cjsFile, `const assert = require('node:assert/strict'); const fs = require('node:fs'); const api = require('yampdf'); ${common}`);
writeFileSync(pureFile, `require('yampdf'); require('node:assert/strict').ok(!require('node:fs').existsSync(${JSON.stringify(fetchLog)}), 'importing the SDK never fetches a worker');`);
writeFileSync(bunFile, `import assert from 'node:assert/strict'; import fs from 'node:fs'; import * as api from 'yampdf'; ${common}`);
writeFileSync(preload, `
const fs = require('node:fs');
const expected = ${JSON.stringify(packed.workerAssetUrl)};
const bytes = fs.readFileSync(${JSON.stringify(workerSource)});
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input && typeof input.href === 'string' ? input.href : input && input.url;
  if (url !== expected) throw new Error('unexpected worker fetch URL: ' + url);
  fs.appendFileSync(${JSON.stringify(fetchLog)}, url + '\\n');
  return new Response(bytes, { status: 200, headers: { 'content-length': String(bytes.length), 'content-type': 'application/octet-stream' } });
};
`);

let failures = 0;
const reports: Array<{ format: string; result: unknown }> = [];
let summary: Record<string, unknown> | null = null;
try {
	const install = spawnSync(npmRuntime ?? 'npm', [...(npmCli ? [npmCli] : []), 'install', '--ignore-scripts', '--offline', '--no-audit', '--no-fund', '--no-save', packed.sdk.path], { cwd: consumer, encoding: 'utf8', env: { ...process.env, npm_config_offline: 'true', npm_config_ignore_scripts: 'true' } });
	if (install.status !== 0) throw new Error(`offline local npm install failed: ${install.stderr || install.stdout || install.error}`);
	const coldEnv: NodeJS.ProcessEnv = { ...process.env, HOME: consumer, TMPDIR: consumer, PATH: emptyPath, YAMPDF_WORKER_CACHE: cache, npm_config_offline: 'true' };
	delete coldEnv.YAMPDF_WORKER;
	delete coldEnv.YAMPDF_ENGINE;
	const pure = spawnSync(nodeExecutable, [pureFile], { cwd: consumer, encoding: 'utf8', env: coldEnv });
	if (pure.status !== 0) throw new Error(`Node CJS import-only consumer failed: ${pure.stderr || pure.stdout || pure.error}`);
	const provision = spawnSync(nodeExecutable, ['--require', preload, join(consumer, 'node_modules/yampdf/dist/worker-provision.js'), 'setup'], { cwd: consumer, encoding: 'utf8', env: coldEnv });
	if (provision.status !== 0) throw new Error(`Node packaged provisioner failed: ${provision.stderr || provision.stdout || provision.error}`);
	reports.push({ format: 'explicit provisioner with --require preload', result: { worker: provision.stdout.trim() } });
	const warmEnv: NodeJS.ProcessEnv = { ...coldEnv, YAMPDF_OFFLINE: '1' };
	const warmCjs = spawnSync(nodeExecutable, [cjsFile], { cwd: consumer, encoding: 'utf8', env: warmEnv });
	if (warmCjs.status !== 0) throw new Error(`Node CJS warm consumer failed: ${warmCjs.stderr || warmCjs.stdout || warmCjs.error}`);
	reports.push({ format: 'CJS warm offline', result: JSON.parse(warmCjs.stdout.trim()) });
	const warm = spawnSync(nodeExecutable, [esmFile], { cwd: consumer, encoding: 'utf8', env: warmEnv });
	if (warm.status !== 0) throw new Error(`Node ESM warm offline consumer failed: ${warm.stderr || warm.stdout || warm.error}`);
	reports.push({ format: 'ESM warm offline', result: JSON.parse(warm.stdout.trim()) });
	const bunInstall = spawnSync('bun', ['install', '--ignore-scripts', '--offline', '--no-save', packed.sdk.path], { cwd: bunConsumer, encoding: 'utf8', env: { ...process.env, npm_config_offline: 'true' } });
	if (bunInstall.status !== 0) throw new Error(`offline Bun install failed: ${bunInstall.stderr || bunInstall.stdout || bunInstall.error}`);
	const bunEnv: NodeJS.ProcessEnv = { ...process.env, HOME: bunConsumer, TMPDIR: bunConsumer, YAMPDF_WORKER_CACHE: cache, YAMPDF_OFFLINE: '1' };
	delete bunEnv.YAMPDF_WORKER;
	delete bunEnv.YAMPDF_ENGINE;
	const bunRun = spawnSync('bun', [bunFile], { cwd: bunConsumer, encoding: 'utf8', env: bunEnv });
	if (bunRun.status !== 0) throw new Error(`Bun offline consumer failed: ${bunRun.stderr || bunRun.stdout || bunRun.error}`);
	reports.push({ format: 'Bun install ignore-scripts', result: JSON.parse(bunRun.stdout.trim()) });
	const installedPackages = (directory: string) => readdirSync(join(directory, 'node_modules')).filter((name) => name !== '.bin' && existsSync(join(directory, 'node_modules', name, 'package.json')));
	if (JSON.stringify(installedPackages(consumer)) !== JSON.stringify(['yampdf'])) throw new Error(`npm installed unexpected packages: ${installedPackages(consumer).join(', ')}`);
	if (JSON.stringify(installedPackages(bunConsumer)) !== JSON.stringify(['yampdf'])) throw new Error(`Bun installed unexpected packages: ${installedPackages(bunConsumer).join(', ')}`);
	const legacyDirectory = join(consumer, 'node_modules', target.packageName);
	mkdirSync(legacyDirectory);
	writeFileSync(join(legacyDirectory, 'package.json'), JSON.stringify({ name: target.packageName, version: '0.0.0' }));
	writeFileSync(join(legacyDirectory, target.binaryFilename), 'synthetic incompatible worker', { mode: 0o700 });
	const shadowed = run(nodeExecutable, [esmFile], consumer, warmEnv);
	reports.push({ format: 'ESM warm offline with legacy worker installed', result: JSON.parse(shadowed.trim()) });
	const fetchedUrls = readFileSync(fetchLog, 'utf8').trim().split('\n').filter(Boolean);
	if (fetchedUrls.length !== 1 || fetchedUrls.some((url) => url !== packed.workerAssetUrl)) throw new Error(`worker preload observed ${fetchedUrls.length} unexpected fetches`);
	const releaseTag = workerUrl.pathname.split('/').filter(Boolean).at(-2);
	if (!releaseTag) throw new Error('worker asset URL has no release tag');
	const assetFilename = workerUrl.pathname.split('/').filter(Boolean).at(-1);
	if (!assetFilename) throw new Error('worker asset URL has no filename');
	const cachedWorker = join(cache, releaseTag, packed.workerSourceSha256, assetFilename);
	const workerStillRunning = process.platform === 'win32'
		? windowsProcessIdsForExecutable(cachedWorker).length !== 0
		: run('ps', ['-eo', 'args='], root).split('\n').some((line) => line.includes(cache));
	if (workerStillRunning) throw new Error('a native worker process remained after the consumers exited');
	summary = { result: 'passed', platform: target.id, nodeVersion: nodeVersion.stdout.trim(), npmVersion: npmVersion.stdout.trim(), coreVersion: packed.coreVersion, sdkTarballSha256: packed.sdk.sha256, workerBinarySha256: packed.workerSourceSha256, consumers: reports, noWorkerProcessRemained: true };
} catch (error) {
	failures++;
	console.error(error instanceof Error ? error.message : String(error));
} finally {
	const packDirectory = dirname(packed.sdk.path);
	rmSync(consumer, { recursive: true, force: true });
	rmSync(bunConsumer, { recursive: true, force: true });
	rmSync(cache, { recursive: true, force: true });
	if (!retainArchives || failures) rmSync(packDirectory, { recursive: true, force: true });
}
const consumerRemoved = !existsSync(consumer) && !existsSync(bunConsumer);
if (!consumerRemoved) failures++;
if (summary) console.log(JSON.stringify({ ...summary, consumerDirectoryContainsSpaces: consumer.includes(' '), consumerRemoved, archives: retainArchives ? { sdk: packed.sdk } : undefined }));
if (failures) process.exitCode = 1;
