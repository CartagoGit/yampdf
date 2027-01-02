#!/usr/bin/env bun
// Installs the single SDK npm tarball offline and exercises its native worker.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { nativeTargetForCurrentRuntime } from '../../../libs/native/platform-package.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { chromeTestPath, chromeToolchain, managedChromeTarget, nativeManagedChromePath } from '../../../libs/native/chrome-toolchain.helper.ts';
import { resolveConsumerNode } from './consumer-runtime-smoke.script.ts';
import { windowsProcessIdsForExecutable } from '../../../libs/native/native.helper.ts';
import { pdfPageFixture } from '../benchmark/benchmark.service.ts';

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
const pdfTextScript = String.raw`
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const pdfModule = createRequire(process.argv[1]).resolve('pdfjs-dist/legacy/build/pdf.mjs');
const { getDocument, OPS } = await import(pathToFileURL(pdfModule));
const task = getDocument({ data: new Uint8Array(readFileSync(0)), isEvalSupported: false });
try {
	const document = await task.promise;
	const pages = [];
	const fillColors = [];
	for (let index = 1; index <= document.numPages; index++) {
		const page = await document.getPage(index);
		const content = await page.getTextContent();
		pages.push(content.items.map(item => 'str' in item ? item.str : '').join(' '));
		const operators = await page.getOperatorList();
		for (let offset = 0; offset < operators.fnArray.length; offset++) {
			if (operators.fnArray[offset] === OPS.setFillRGBColor) fillColors.push(operators.argsArray[offset]?.[0]);
		}
	}
	console.log(JSON.stringify({ pages, fillColors }));
} finally {
	await task.destroy();
}
`;

function inspectPdf(pdf: Buffer): { text: string; fillColors: string[] } {
	// PDF.js runs on the tooling host. The separately selected consumer may use the SDK's older runtime floor.
	const result = spawnSync('node', ['--input-type=module', '--eval', pdfTextScript, join(root, 'apps/preview/package.json')], {
		input: pdf, encoding: 'utf8', env: process.env, timeout: 30_000, maxBuffer: 1024 * 1024,
	});
	if (result.error || result.status !== 0) {
		throw new Error(`PDF.js text extraction failed: ${result.error?.message ?? (result.stderr || result.stdout)}`);
	}
	const report = JSON.parse(result.stdout.trim().split('\n').at(-1)!) as { pages: string[]; fillColors: string[] };
	return { text: report.pages.join(' '), fillColors: report.fillColors };
}

async function assertStyledSassPdf(pdf: Buffer, label: string): Promise<void> {
	const inspection = inspectPdf(pdf);
	const marker = inspection.text.replace(/\s+/gu, '');
	if (!marker.includes('SASSPROOFMARKER')) throw new Error(`${label} PDF did not retain the PDF.js-extracted Sass marker: ${JSON.stringify(marker.slice(0, 200))}`);
	const isRed = inspection.fillColors.some((color) => {
		const match = /^#([\da-f]{6})$/iu.exec(color);
		return match?.[1]?.toLowerCase() === 'e63946';
	});
	if (!isRed) throw new Error(`${label} PDF does not contain the Sass-rendered red fill: ${JSON.stringify(inspection.fillColors)}`);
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
const unsignedFixture = Buffer.from(pdfPageFixture(0));
if (unsignedFixture.includes(Buffer.from('/Perms')) || unsignedFixture.includes(Buffer.from('/Sig'))) {
	throw new Error('npm native smoke fixture must be unsigned and free of certification metadata');
}
writeFileSync(input, unsignedFixture);
const output = join(consumer, 'merged output with spaces.pdf');
const esmFile = join(consumer, 'consumer.mjs');
const cjsFile = join(consumer, 'consumer.cjs');
const pureFile = join(consumer, 'import-only.cjs');
const sassFile = join(consumer, 'sass-consumer.cjs');
const defaultFile = join(consumer, 'default-render.cjs');
const policyFile = join(consumer, 'policy-render.cjs');
const warmRenderFile = join(consumer, 'warm-render.cjs');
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
writeFileSync(pureFile, `
const assert = require('node:assert/strict');
const fs = require('node:fs');
const attempts = [];
function rejectCall(name) {
  return () => {
    attempts.push(name);
    throw new Error('SDK import attempted ' + name);
  };
}
const observed = {
  'child_process': ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork'],
  http: ['request', 'get'], https: ['request', 'get'],
  net: ['connect', 'createConnection'], tls: ['connect'],
};
for (const [moduleName, methods] of Object.entries(observed)) {
  const builtin = require('node:' + moduleName);
  for (const method of methods) builtin[method] = rejectCall(moduleName + '.' + method);
}
globalThis.fetch = rejectCall('fetch');
require('node:module').syncBuiltinESMExports();
const cache = ${JSON.stringify(cache)};
const format = process.argv[2];
assert.deepEqual(fs.readdirSync(cache), [], 'import proof starts with an empty worker cache');
let loaded = false;
process.on('beforeExit', () => {
  assert.equal(loaded, true, 'the requested SDK export loaded');
  assert.deepEqual(attempts, [], 'loading the package never calls monitored network or subprocess APIs');
  assert.deepEqual(fs.readdirSync(cache), [], 'loading the package never provisions the worker cache');
  console.log(JSON.stringify({ monitored: ['fetch', ...Object.keys(observed)], attemptedCalls: attempts.length, cacheEntries: 0 }));
});
async function load() {
  assert.ok(format === 'ESM' || format === 'CJS');
  const sdk = format === 'ESM' ? await import('yampdf') : require('yampdf');
  assert.equal(typeof sdk.version, 'function');
  loaded = true;
}
void load();
`);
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
writeFileSync(defaultFile, `
const assert = require('node:assert/strict');
const fs = require('node:fs');
const api = require('yampdf');
const pdf = api.render({ html: '<main><h1>INSTALLED DEFAULT PROOF</h1></main>', size: 'A5' });
assert.ok(Buffer.isBuffer(pdf) && pdf.length > 1000);
const output = ${JSON.stringify(join(consumer, 'default-render.pdf'))};
fs.writeFileSync(output, pdf);
const geometry = api.inspect(output);
assert.equal(geometry.pages, 1);
console.log(JSON.stringify({ bytes: pdf.length, pages: geometry.pages, boxesMm: geometry.boxesMm, output }));
`);
writeFileSync(policyFile, `
const api = require('yampdf');
try { api.render({ html: '<main>POLICY COLD PROOF</main>', enginePolicy: process.argv[2] }); process.exitCode = 1; }
catch (error) { console.log(JSON.stringify({ code: error?.diagnostic?.code, message: String(error?.message ?? error) })); }
`);
writeFileSync(warmRenderFile, `
const fs = require('node:fs'); const api = require('yampdf');
const pdf = api.render({ html: '<main>INSTALLED WARM PROOF</main>', size: 'A5', enginePolicy: process.argv[2] });
const output = ${JSON.stringify(join(consumer, 'warm-render.pdf'))}; fs.writeFileSync(output, pdf);
const geometry = api.inspect(output); if (geometry.pages !== 1) process.exit(19);
console.log(JSON.stringify({ bytes: pdf.length, boxesMm: geometry.boxesMm }));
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
	const coldEnv: NodeJS.ProcessEnv = { ...process.env, HOME: consumer, USERPROFILE: consumer, XDG_CACHE_HOME: join(consumer, '.cache'), LOCALAPPDATA: join(consumer, 'Local AppData'), TMPDIR: consumer, PATH: emptyPath, YAMPDF_WORKER_CACHE: cache, npm_config_offline: 'true' };
	delete coldEnv.YAMPDF_WORKER;
	delete coldEnv.YAMPDF_ENGINE;
	delete coldEnv.YAMPDF_CHROME;
	delete coldEnv.YAMPDF_HOME;
	delete coldEnv.CARGO_MANIFEST_DIR;
	delete coldEnv.YAMPDF_ENGINE_URL;
	delete coldEnv.YAMPDF_ENGINE_SHA256;
	delete coldEnv.YAMPDF_ENGINE_POLICY;
	const importEnv = { ...coldEnv };
	delete importEnv.YAMPDF_OFFLINE;
	for (const format of ['CJS', 'ESM']) {
		const pure = spawnSync(nodeExecutable, [pureFile, format], {
			cwd: consumer, encoding: 'utf8', env: importEnv, timeout: 10_000,
		});
		if (pure.status !== 0) throw new Error(`Node ${format} import-only consumer failed: ${pure.stderr || pure.stdout || pure.error}`);
		reports.push({ format: `Node ${format} import only`, result: JSON.parse(pure.stdout.trim()) });
	}
	const provision = spawnSync(nodeExecutable, ['--require', preload, join(consumer, 'node_modules/yampdf/dist/worker-provision.js'), 'setup'], { cwd: consumer, encoding: 'utf8', env: coldEnv });
	if (provision.status !== 0) throw new Error(`Node packaged provisioner failed: ${provision.stderr || provision.stdout || provision.error}`);
	reports.push({ format: 'explicit provisioner with --require preload', result: { worker: provision.stdout.trim() } });
	for (const policy of ['pinned', 'offline']) {
		const policyEnv = { ...coldEnv, YAMPDF_OFFLINE: policy === 'offline' ? '1' : undefined };
		const coldPolicy = spawnSync(nodeExecutable, [policyFile, policy], { cwd: consumer, encoding: 'utf8', env: policyEnv });
		if (coldPolicy.status !== 0) throw new Error(`cold ${policy} policy probe failed: ${coldPolicy.stderr || coldPolicy.stdout}`);
		const policyReport = JSON.parse(coldPolicy.stdout.trim()) as { code?: string };
		if (policyReport.code !== 'ENGINE_UNAVAILABLE') throw new Error(`cold ${policy} policy did not fail closed: ${coldPolicy.stdout}`);
	}
	// This is the installed, omitted-policy first use. It deliberately runs from
	// a consumer containing an unrelated core/ directory and has no engine or
	// worker override; only the checked-in candidate worker fetch is preloaded.
	mkdirSync(join(consumer, 'core'), { recursive: true });
	const defaultEnv: NodeJS.ProcessEnv = { ...coldEnv, YAMPDF_WORKER_CACHE: cache };
	delete defaultEnv.YAMPDF_OFFLINE;
	const resolvedManagedEngine = nativeManagedChromePath(root, defaultEnv, consumer);
	if (!resolvedManagedEngine) {
		throw new Error(`native engine resolver did not return an isolated consumer path: ${resolvedManagedEngine ?? 'missing'}`);
	}
	const consumerRelativeEngine = relative(consumer, resolvedManagedEngine);
	if (!consumerRelativeEngine || consumerRelativeEngine.startsWith(`..${sep}`) || isAbsolute(consumerRelativeEngine)) {
		throw new Error(`native engine resolver escaped the isolated consumer: ${resolvedManagedEngine}`);
	}
	const engineDirectory = dirname(resolvedManagedEngine);
	if (basename(engineDirectory) !== enginePin.archiveRoot || basename(resolvedManagedEngine) !== enginePin.executable) {
		throw new Error(`native engine resolver returned an unexpected executable layout: ${resolvedManagedEngine}`);
	}
	const targetDirectory = dirname(engineDirectory);
	if (basename(targetDirectory) !== target.id || basename(dirname(targetDirectory)) !== chromeToolchain.version) {
		throw new Error(`native engine resolver returned an unexpected version/target layout: ${resolvedManagedEngine}`);
	}
	const engineRecord = join(targetDirectory, 'engine.lock.json');
	const engineCache = dirname(dirname(targetDirectory));
	if (existsSync(engineCache)) throw new Error('worker/PDF setup unexpectedly created an engine cache before HTML render');
	const defaultRender = spawnSync(nodeExecutable, ['--require', preload, defaultFile], { cwd: consumer, encoding: 'utf8', env: defaultEnv, timeout: 180_000 });
	if (defaultRender.status !== 0) throw new Error(`installed omitted-policy default render failed: ${defaultRender.stderr || defaultRender.stdout || defaultRender.error}`);
	const defaultReport = JSON.parse(defaultRender.stdout.trim()) as { bytes: number; pages: number; boxesMm?: Array<{ w: number; h: number }>; output: string };
	if (defaultReport.pages !== 1 || !existsSync(defaultReport.output)) throw new Error('installed default render did not produce one PDF page');
	const defaultInspection = inspectPdf(readFileSync(defaultReport.output));
	if (!defaultInspection.text.replace(/\s+/gu, '').includes('INSTALLEDDEFAULTPROOF')) throw new Error('installed default PDF text proof is missing');
	if (!existsSync(engineRecord)) throw new Error(`installed default render did not leave the expected engine receipt: ${engineRecord}`);
	const defaultActivation = JSON.parse(readFileSync(engineRecord, 'utf8')) as { version: string; sha256: string; binarySha256: string };
	if (defaultActivation.version !== chromeToolchain.version || defaultActivation.sha256 !== enginePin.sha256 || defaultActivation.binarySha256 !== engineSha256) {
		throw new Error('installed default engine receipt differs from the checked-in browser pin or binary');
	}
	const installedEngine = resolvedManagedEngine;
	if (!existsSync(installedEngine) || createHash('sha256').update(readFileSync(installedEngine)).digest('hex') !== defaultActivation.binarySha256) throw new Error('installed engine executable digest differs from activation record');
	if (Math.abs((defaultReport.boxesMm?.[0]?.w ?? 0) - 148) > 0.5 || Math.abs((defaultReport.boxesMm?.[0]?.h ?? 0) - 210) > 0.5) throw new Error(`installed default geometry is not A5: ${JSON.stringify(defaultReport.boxesMm)}`);
	reports.push({ format: 'installed npm omitted-policy cold default render', result: { ...defaultReport, text: 'INSTALLED DEFAULT PROOF', engine: defaultActivation, installedEngine, unrelatedCoreDirectory: true } });
	const activationBeforeWarm = readFileSync(engineRecord, 'utf8');
	for (const policy of ['offline', 'pinned']) {
		const warmPolicyEnv = { ...defaultEnv, ...(policy === 'offline' ? { YAMPDF_OFFLINE: '1' } : {}) };
		const warmRender = spawnSync(nodeExecutable, [warmRenderFile, policy], { cwd: consumer, encoding: 'utf8', env: warmPolicyEnv });
		if (warmRender.status !== 0) throw new Error(`warm ${policy} render failed: ${warmRender.stderr || warmRender.stdout || warmRender.error}`);
		if (readFileSync(engineRecord, 'utf8') !== activationBeforeWarm) throw new Error(`warm ${policy} render changed the activation record`);
		reports.push({ format: `installed ${policy} warm render`, result: JSON.parse(warmRender.stdout.trim()) });
	}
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
	mkdirSync(join(consumer, 'core'), { recursive: true });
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
	await assertStyledSassPdf(coldPdf, 'cold SCSS');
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
	await assertStyledSassPdf(readFileSync(warmScss.pdfPath), 'warm offline SCSS');
	const warmSass = renderSassConsumer('sass-warm-offline', 'sass', sassHome, true);
	if (warmSass.result.status !== 0 || !warmSass.report.ok || warmSass.report.pages !== 1) throw new Error(`warm offline indented Sass render failed: ${warmSass.result.stderr || JSON.stringify(warmSass.report)}`);
	await assertStyledSassPdf(readFileSync(warmSass.pdfPath), 'warm offline indented Sass');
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
