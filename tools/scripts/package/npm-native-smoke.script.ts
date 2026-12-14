#!/usr/bin/env bun
// Installs the single SDK npm tarball offline and exercises its native worker.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { inflateSync } from 'node:zlib';
import { nativeTargetForCurrentRuntime } from '../../../libs/native/platform-package.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { chromeTestPath, chromeToolchain, managedChromeTarget } from '../../../libs/native/chrome-toolchain.helper.ts';
import { resolveConsumerNode } from './consumer-runtime-smoke.script.ts';
import { windowsProcessIdsForExecutable } from '../../../libs/native/native.helper.ts';

const root = resolve(import.meta.dir, '../../..');
const retainArchives = process.argv[2] === '--retain-archives' && process.argv.length === 3;
if (process.argv.length > 2 && !retainArchives) throw new Error('Usage: npm-native-smoke [--retain-archives]');
const product = productPaths(root);
const target = nativeTargetForCurrentRuntime();
if (!target) throw new Error(`no npm worker target for ${process.platform}/${process.arch} and detected libc`);
const expectedTarget = process.env.YAMPDF_EXPECTED_TARGET;
if (expectedTarget && expectedTarget !== target.id) {
	throw new Error(`native consumer runner target ${target.id} differs from expected matrix target ${expectedTarget}`);
}
const sassManifest = JSON.parse(readFileSync(join(product.core, 'toolchain/dart-sass.json'), 'utf8')) as {
	version: string;
	targets: Record<string, { archiveSha256: string; runtimeSha256: string; snapshotSha256: string; licenseSha256: string }>;
};
const sassPin = sassManifest.targets[target.id];
if (!sassPin) throw new Error(`no verified Dart Sass target for ${target.id}`);
const enginePath = chromeTestPath(root);
const enginePin = managedChromeTarget(target.id);
if (!enginePin || !existsSync(enginePath)) throw new Error(`managed browser is missing for ${target.id}; run bun run fetch-engine first`);
const engineSha256 = createHash('sha256').update(readFileSync(enginePath)).digest('hex');
const engineReceipt = JSON.parse(readFileSync(join(dirname(dirname(enginePath)), 'engine.lock.json'), 'utf8')) as {
	version: string; sha256: string; binarySha256: string;
};
if (engineReceipt.version !== chromeToolchain.version || engineReceipt.sha256 !== enginePin.sha256 || engineReceipt.binarySha256 !== engineSha256) {
	throw new Error('managed browser differs from its verified cache receipt or checked-in archive pin');
}
const fixture = join(product.core, 'tests/fixtures/signatures/certification.pdf');
if (!existsSync(fixture)) throw new Error(`synthetic PDF fixture is missing: ${fixture}`);

function decodedPdfStreams(pdf: Buffer): string[] {
	const source = pdf.toString('latin1');
	const decoded: string[] = [];
	const marker = /stream\r?\n/gu;
	for (let match = marker.exec(source); match; match = marker.exec(source)) {
		const start = match.index + match[0].length;
	const end = source.indexOf('endstream', start);
		if (end < 0) break;
		let bytesEnd = end;
		while (bytesEnd > start && (source[bytesEnd - 1] === '\r' || source[bytesEnd - 1] === '\n')) bytesEnd--;
		let bytes = Buffer.from(source.slice(start, bytesEnd), 'latin1');
		const objectStart = source.lastIndexOf('obj', match.index);
		const header = source.slice(objectStart < 0 ? 0 : objectStart, match.index);
		try {
			if (header.includes('/FlateDecode')) bytes = inflateSync(bytes);
			decoded.push(bytes.toString('latin1'));
		} catch {
			// Non-Flate or unsupported PDF streams are irrelevant to the page content proof.
		}
		marker.lastIndex = end + 'endstream'.length;
	}
	return decoded;
}

function cmapText(hex: string): string {
	const bytes = Buffer.from(hex, 'hex');
	let output = '';
	for (let index = 0; index + 1 < bytes.length; index += 2) output += String.fromCharCode(bytes.readUInt16BE(index));
	return output;
}

function extractedPdfText(pdf: Buffer): string {
	const streams = decodedPdfStreams(pdf);
	const mappings = new Map<string, string>();
	for (const stream of streams) {
		for (const block of stream.matchAll(/beginbfchar([\s\S]*?)endbfchar/gu)) {
			const content = block[1];
			if (!content) continue;
			for (const entry of content.matchAll(/<([a-f\d]+)>\s*<([a-f\d]+)>/giu)) {
				const source = entry[1];
				const destination = entry[2];
				if (source && destination) mappings.set(source.toUpperCase(), cmapText(destination));
			}
		}
		for (const block of stream.matchAll(/beginbfrange([\s\S]*?)endbfrange/gu)) {
			const content = block[1];
			if (!content) continue;
			for (const entry of content.matchAll(/<([a-f\d]+)>\s*<([a-f\d]+)>\s*<([a-f\d]+)>/giu)) {
				const source = entry[1];
				const sourceEnd = entry[2];
				const destinationHex = entry[3];
				if (!source || !sourceEnd || !destinationHex) continue;
				const first = Number.parseInt(source, 16);
				const last = Number.parseInt(sourceEnd, 16);
				const destination = Number.parseInt(destinationHex, 16);
				for (let code = first; code <= last; code++) {
					const key = code.toString(16).padStart(source.length, '0').toUpperCase();
					const value = (destination + code - first).toString(16).padStart(destinationHex.length, '0');
					mappings.set(key, cmapText(value));
				}
			}
		}
	}
	let output = '';
	for (const stream of streams) {
		for (const token of stream.matchAll(/<([a-f\d]+)>\s*Tj/giu)) {
			const content = token[1];
			if (!content) continue;
			for (let index = 0; index < content.length; index += 4) output += mappings.get(content.slice(index, index + 4).toUpperCase()) ?? '';
		}
	}
	return output;
}

function assertStyledSassPdf(pdf: Buffer, label: string): void {
	const streams = decodedPdfStreams(pdf);
	const pageContent = streams.filter((stream) => stream.includes('BT')).join('\n');
	const marker = extractedPdfText(pdf).replace(/\s+/gu, '');
	if (!marker.includes('SASSPROOFMARKER')) throw new Error(`${label} PDF did not retain the extracted Sass marker`);
	const redFill = /([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg\b/gu;
	const isRed = [...pageContent.matchAll(redFill)].some((match) =>
		Math.abs(Number(match[1]) - 230 / 255) < 0.003
		&& Math.abs(Number(match[2]) - 57 / 255) < 0.003
		&& Math.abs(Number(match[3]) - 70 / 255) < 0.003);
	if (!isRed) throw new Error(`${label} PDF does not contain the Sass-rendered red fill`);
}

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
const sassFile = join(consumer, 'sass-consumer.cjs');
const bunFile = join(bunConsumer, 'consumer.ts');
const preload = join(consumer, 'worker-fetch-preload.cjs');
const fetchLog = join(consumer, 'worker-fetch.log');
const indentedSassSource = [
	'$sass-proof: #e63946',
	'@page',
	'  margin: 0',
	'  size: 100mm 60mm',
	'html, body',
	'  margin: 0',
	'#sass-proof',
	'  width: 40mm',
	'  height: 40mm',
	'  background: $sass-proof',
	'  color: white',
	'  font: 16pt sans-serif',
].join('\n');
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
writeFileSync(sassFile, `
const fs = require('node:fs');
const api = require('yampdf');
const [kind, pdfPath] = process.argv.slice(2);
const scss = '$sass-proof: #e63946; @page { margin: 0; size: 100mm 60mm; } html, body { margin: 0; } #sass-proof { width: 40mm; height: 40mm; background: $sass-proof; color: white; font: 16pt sans-serif; }';
const sass = ${JSON.stringify(indentedSassSource)};
const styles = kind === 'css' ? [{ type: 'css', content: '@page { margin: 0; size: 100mm 60mm; } #sass-proof { width: 40mm; height: 40mm; background: #e63946; }' }]
  : kind === 'sass' ? [{ type: 'sass', content: sass }]
  : [{ type: 'scss', content: kind === 'invalid' ? '$sass-proof: #e63946; #sass-proof { color: $missing ' : scss }];
try {
  const pdf = api.render({ html: '<main><div id="sass-proof">SASS PROOF MARKER</div></main>', styles, size: ['100mm', '60mm'], network: false }, { enginePath: process.env.YAMPDF_ENGINE, timeoutMs: 120000 });
  fs.writeFileSync(pdfPath, pdf);
  console.log(JSON.stringify({ ok: true, pages: api.inspect(pdfPath).pages, bytes: pdf.length }));
} catch (error) {
  const message = error && typeof error.message === 'string' ? error.message : String(error);
  const code = error && typeof error.code === 'string' ? error.code : message.match(/\\[([A-Z_]+)\\]/)?.[1];
  console.log(JSON.stringify({ ok: false, code, message }));
  process.exitCode = 1;
}
`);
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
	mkdirSync(join(consumer, 'core'));
	if (existsSync(join(consumer, '.git'))) throw new Error('Sass consumer unexpectedly resolves inside a Git checkout');
	const sassHome = join(consumer, 'sass cache home');
	const sassCssHome = join(consumer, 'CSS cache home');
	const sassMissHome = join(consumer, 'offline miss home');
	for (const directory of [sassHome, sassCssHome, sassMissHome]) mkdirSync(directory);
	const sassCacheFor = (home: string) => process.platform === 'win32'
		? join(home, 'Local AppData', 'yampdf', 'sass')
		: process.platform === 'darwin'
			? join(home, 'Library', 'Caches', 'yampdf', 'sass')
			: join(home, '.cache', 'yampdf', 'sass');
	const sassEnvironment = (home: string, offline: boolean): NodeJS.ProcessEnv => {
		const env: NodeJS.ProcessEnv = {
			...process.env,
			HOME: home,
			USERPROFILE: home,
			LOCALAPPDATA: join(home, 'Local AppData'),
			XDG_CACHE_HOME: join(home, '.cache'),
			TMPDIR: consumer,
			TMP: consumer,
			TEMP: consumer,
			YAMPDF_HOME: consumer,
			YAMPDF_WORKER_CACHE: cache,
			YAMPDF_ENGINE: enginePath,
		};
		delete env.YAMPDF_WORKER;
		delete env.YAMPDF_SASS_COMPILER;
		delete env.YAMPDF_OFFLINE;
		if (offline) env.YAMPDF_OFFLINE = '1';
		return env;
	};
	const renderSassConsumer = (label: string, kind: 'css' | 'scss' | 'sass' | 'invalid', home: string, offline: boolean) => {
		const pdfPath = join(consumer, `${label}.pdf`);
		const result = spawnSync(nodeExecutable, [sassFile, kind, pdfPath], {
			cwd: consumer, encoding: 'utf8', env: sassEnvironment(home, offline), timeout: 180_000,
		});
		if (result.error) throw result.error;
		let report: { ok: boolean; pages?: number; bytes?: number; code?: string; message?: string };
		try { report = JSON.parse(result.stdout.trim()) as typeof report; }
		catch { throw new Error(`${label} consumer returned no JSON (status ${result.status}): ${result.stderr || result.stdout || 'empty output'}`); }
		return { result, report, pdfPath };
	};
	const css = renderSassConsumer('css-offline', 'css', sassCssHome, true);
	if (css.result.status !== 0 || !css.report.ok || css.report.pages !== 1) throw new Error(`CSS offline render failed: ${css.result.stderr || JSON.stringify(css.report)}`);
	if (existsSync(join(sassCacheFor(sassCssHome), sassManifest.version, target.id))) throw new Error('Plain CSS provisioned Sass unexpectedly');
	const coldSass = renderSassConsumer('scss-cold', 'scss', sassHome, false);
	if (coldSass.result.status !== 0 || !coldSass.report.ok || coldSass.report.pages !== 1) throw new Error(`cold external SCSS render failed: ${coldSass.result.stderr || JSON.stringify(coldSass.report)}`);
	const coldPdf = readFileSync(coldSass.pdfPath);
	assertStyledSassPdf(coldPdf, 'cold SCSS');
	const activationPath = join(sassCacheFor(sassHome), sassManifest.version, target.id, 'sass.lock.json');
	if (!existsSync(activationPath)) throw new Error('cold SCSS render did not activate its verified Sass cache');
	const activation = JSON.parse(readFileSync(activationPath, 'utf8')) as { version: string; target: string; archive_sha256: string; runtime_sha256: string; snapshot_sha256: string; license_sha256: string };
	if (activation.version !== sassManifest.version || activation.target !== target.id
		|| activation.archive_sha256 !== sassPin.archiveSha256 || activation.runtime_sha256 !== sassPin.runtimeSha256
		|| activation.snapshot_sha256 !== sassPin.snapshotSha256 || activation.license_sha256 !== sassPin.licenseSha256) {
		throw new Error('Sass activation receipt differs from the checked-in official target pin');
	}
	const warmScss = renderSassConsumer('scss-warm-offline', 'scss', sassHome, true);
	if (warmScss.result.status !== 0 || !warmScss.report.ok || warmScss.report.pages !== 1) throw new Error(`warm offline SCSS render failed: ${warmScss.result.stderr || JSON.stringify(warmScss.report)}`);
	assertStyledSassPdf(readFileSync(warmScss.pdfPath), 'warm offline SCSS');
	const warmSass = renderSassConsumer('sass-warm-offline', 'sass', sassHome, true);
	if (warmSass.result.status !== 0 || !warmSass.report.ok || warmSass.report.pages !== 1) throw new Error(`warm offline indented Sass render failed: ${warmSass.result.stderr || JSON.stringify(warmSass.report)}`);
	assertStyledSassPdf(readFileSync(warmSass.pdfPath), 'warm offline indented Sass');
	const invalidSass = renderSassConsumer('scss-invalid-offline', 'invalid', sassHome, true);
	if (invalidSass.result.status === 0 || invalidSass.report.ok || invalidSass.report.code !== 'COMPILE_FAILED') throw new Error(`invalid SCSS was not rejected by the packaged worker: ${JSON.stringify(invalidSass.report)}`);
	const coldMiss = renderSassConsumer('scss-cold-offline-miss', 'scss', sassMissHome, true);
	if (coldMiss.result.status === 0 || coldMiss.report.ok || !coldMiss.report.message?.includes('offline policy: no verified Sass compiler is provisioned')) {
		throw new Error(`offline cold Sass cache did not fail closed: ${JSON.stringify(coldMiss.report)}`);
	}
	if (existsSync(join(sassCacheFor(sassMissHome), sassManifest.version, target.id, 'sass.lock.json'))) throw new Error('offline Sass cache miss left an activation behind');
	reports.push({ format: 'CSS offline without Sass cache', result: css.report });
	reports.push({ format: 'external SCSS cold online', result: { ...coldSass.report, activation } });
	reports.push({ format: 'SCSS warm offline', result: warmScss.report });
	reports.push({ format: 'indented Sass warm offline', result: warmSass.report });
	reports.push({ format: 'invalid SCSS warm offline', result: invalidSass.report });
	reports.push({ format: 'SCSS cold offline miss', result: coldMiss.report });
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
	summary = { result: 'passed', platform: target.id, nodeVersion: nodeVersion.stdout.trim(), npmVersion: npmVersion.stdout.trim(), coreVersion: packed.coreVersion, sdkTarballSha256: packed.sdk.sha256, workerBinarySha256: packed.workerSourceSha256, engineSha256, sass: { version: sassManifest.version, target: target.id, archiveSha256: activation.archive_sha256, runtimeSha256: activation.runtime_sha256, snapshotSha256: activation.snapshot_sha256, licenseSha256: activation.license_sha256, coldCacheHomeIsPrivateConsumer: true, extractedText: 'SASS PROOF MARKER', expectedRgb: [230, 57, 70] }, consumers: reports, noWorkerProcessRemained: true };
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
