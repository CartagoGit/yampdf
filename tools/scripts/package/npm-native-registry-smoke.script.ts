#!/usr/bin/env bun
// Proves an npm install resolves only the YamPdf SDK through a loopback registry.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { nativeTargetForCurrentRuntime } from '../../../libs/native/platform-package.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { workerAssetFilename } from '../../../libs/native/worker-assets.service.ts';
import { resolveConsumerNode } from './consumer-runtime-smoke.script.ts';

const root = resolve(import.meta.dir, '../../..');
const product = productPaths(root);
const target = nativeTargetForCurrentRuntime();
if (!target) throw new Error(`no npm worker target for ${process.platform}/${process.arch} and detected libc`);
const fixture = join(product.core, 'tests/fixtures/signatures/certification.pdf');
if (!existsSync(fixture)) throw new Error(`synthetic PDF fixture is missing: ${fixture}`);

type PackageArchive = { path: string; sha256: string };
type PackResult = {
	coreVersion: string;
	target: string;
	binaryFilename: string;
	workerSourceSha256: string;
	sdk: PackageArchive;
	workerSource: string;
	workerAssetUrl: string;
};

function runAsync(command: string, args: string[], cwd: string, env: NodeJS.ProcessEnv): Promise<string> {
	return new Promise((resolvePromise, reject) => {
		const child = spawn(command, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
		const stdout: Buffer[] = [];
		const stderr: Buffer[] = [];
		let bytes = 0;
		let settled = false;
		const finishError = (error: Error) => {
			if (settled) return;
			settled = true;
			child.kill('SIGKILL');
			reject(error);
		};
		const collect = (buffers: Buffer[]) => (chunk: Buffer) => {
			bytes += chunk.length;
			if (bytes > 8 * 1024 * 1024) {
				finishError(new Error(`${command} exceeded 8 MiB of output`));
				return;
			}
			buffers.push(chunk);
		};
		child.stdout.on('data', collect(stdout));
		child.stderr.on('data', collect(stderr));
		child.once('error', (error) => finishError(error));
		child.once('close', (code) => {
			if (settled) return;
			settled = true;
			const out = Buffer.concat(stdout).toString();
			const err = Buffer.concat(stderr).toString();
			if (code !== 0) reject(new Error(`${command} ${args.join(' ')} failed (${code}): ${err || out}`));
			else resolvePromise(out);
		});
		const timeout = setTimeout(() => finishError(new Error(`${command} exceeded the 120 second smoke timeout`)), 120_000);
		child.once('close', () => clearTimeout(timeout));
	});
}

function sha256(bytes: Buffer): string {
	return createHash('sha256').update(bytes).digest('hex');
}

function sha1(bytes: Buffer): string {
	return createHash('sha1').update(bytes).digest('hex');
}

const packResult = spawnSync('bun', [join(root, 'tools/scripts/package/npm-native-pack.script.ts')], {
	cwd: root,
	encoding: 'utf8',
});
if (packResult.status !== 0) throw new Error(`local SDK/worker preparation failed: ${packResult.stderr || packResult.stdout || packResult.error}`);
const packed = JSON.parse(packResult.stdout) as PackResult;
if (packed.target !== target.id || packed.binaryFilename !== target.binaryFilename) {
	throw new Error(`prepared target ${packed.target}/${packed.binaryFilename} does not match ${target.id}/${target.binaryFilename}`);
}
if (basename(packed.sdk.path) === '' || !existsSync(packed.sdk.path)) throw new Error(`prepared SDK tarball is missing: ${packed.sdk.path}`);
const sdkBytes = readFileSync(packed.sdk.path);
if (sha256(sdkBytes) !== packed.sdk.sha256) throw new Error('prepared SDK tarball SHA-256 does not match the pack receipt');
if (!existsSync(packed.workerSource)) throw new Error(`prepared worker source is missing: ${packed.workerSource}`);
if (sha256(readFileSync(packed.workerSource)) !== packed.workerSourceSha256) throw new Error('prepared worker source SHA-256 does not match the pack receipt');
const canonicalAssetUrl = new URL(packed.workerAssetUrl);
if (canonicalAssetUrl.origin !== 'https://github.com'
	|| !canonicalAssetUrl.pathname.startsWith('/CartagoGit/yampdf/releases/download/v')
	|| canonicalAssetUrl.pathname.split('/').at(-1) !== workerAssetFilename(target.id)
	|| canonicalAssetUrl.search !== '' || canonicalAssetUrl.hash !== '') {
	throw new Error(`prepared worker URL is not the canonical YamPdf release asset URL: ${packed.workerAssetUrl}`);
}

const sdkManifest = JSON.parse(readFileSync(join(product.bindings.ts, 'package.json'), 'utf8')) as { name: string; version: string };
if (sdkManifest.name !== 'yampdf') throw new Error(`unexpected SDK package name: ${sdkManifest.name}`);
const npmRuntime = process.env.YAMPDF_NPM_RUNTIME;
const npmCli = process.env.YAMPDF_NPM_CLI;
if (Boolean(npmRuntime) !== Boolean(npmCli)) throw new Error('set both YAMPDF_NPM_RUNTIME and YAMPDF_NPM_CLI to pin the npm client');
const consumerRoot = mkdtempSync(join(tmpdir(), 'yampdf npm registry consumer '));
const consumer = join(consumerRoot, 'consumer');
mkdirSync(consumer);
const config = join(consumerRoot, 'empty npm config');
writeFileSync(config, '');
const tarballRoute = `/tarballs/${encodeURIComponent(basename(packed.sdk.path))}`;
const tarballPath = new URL(tarballRoute, 'http://127.0.0.1/').pathname;
const requests: string[] = [];
let sdkTarballUrl = '';
let unexpectedRequests: string[] = [];
let registryPort = 0;

function packument(port: number): Response {
	const base64 = createHash('sha512').update(sdkBytes).digest('base64');
	sdkTarballUrl = `http://127.0.0.1:${port}${tarballPath}`;
	const version = {
		...JSON.parse(readFileSync(join(product.bindings.ts, 'package.json'), 'utf8')) as Record<string, unknown>,
		name: sdkManifest.name,
		version: sdkManifest.version,
		dist: { tarball: sdkTarballUrl, integrity: `sha512-${base64}`, shasum: sha1(sdkBytes) },
	};
	return Response.json({
		name: sdkManifest.name,
		'dist-tags': { latest: sdkManifest.version },
		versions: { [sdkManifest.version]: version },
	}, { headers: { 'Content-Type': 'application/vnd.npm.install-v1+json' } });
}

const server = Bun.serve({
	hostname: '127.0.0.1',
	port: 0,
	fetch(request) {
		const url = new URL(request.url);
		requests.push(`${request.method} ${url.pathname}`);
		if (url.hostname !== '127.0.0.1' || request.method !== 'GET') {
			unexpectedRequests.push(`${request.method} ${url.href}`);
			return new Response('only loopback GET requests are allowed', { status: 405 });
		}
		if (url.pathname === '/yampdf') return packument(registryPort);
		if (url.pathname === tarballPath) return new Response(sdkBytes, { headers: { 'Content-Type': 'application/octet-stream' } });
		unexpectedRequests.push(`${request.method} ${url.pathname}`);
		return new Response('only the yampdf SDK is available in this registry', { status: 404 });
	},
});
if (server.port === undefined) throw new Error('Bun did not assign a loopback registry port');
registryPort = server.port;

try {
	writeFileSync(join(consumer, 'package.json'), JSON.stringify({
		name: 'yampdf-local-registry-consumer', version: '0.0.0', private: true,
	}, null, 2));
	const registry = `http://127.0.0.1:${registryPort}/`;
	await runAsync(npmRuntime ?? 'npm', [
		...(npmCli ? [npmCli] : []),
		'install', `yampdf@${sdkManifest.version}`, '--no-save', '--package-lock=false', '--ignore-scripts', '--no-audit', '--no-fund',
		'--fetch-retries=0', '--fetch-timeout=15000', `--cache=${join(consumerRoot, 'npm-cache')}`, `--registry=${registry}`,
	], consumer, {
		HOME: consumerRoot,
		TMPDIR: consumerRoot,
		PATH: process.env.PATH,
		NO_PROXY: '127.0.0.1,localhost', no_proxy: '127.0.0.1,localhost',
		npm_config_registry: registry,
		npm_config_userconfig: config,
		npm_config_ignore_scripts: 'true',
		npm_config_audit: 'false',
		npm_config_fund: 'false',
		npm_config_update_notifier: 'false',
	});
	if (unexpectedRequests.length > 0) throw new Error(`npm requested unexpected registry routes: ${unexpectedRequests.join(', ')}`);
	if (!requests.includes('GET /yampdf')) {
		throw new Error(`npm did not request SDK metadata from the local registry: ${requests.join(', ')}`);
	}
	if (!requests.includes(`GET ${tarballPath}`)) {
		throw new Error(`npm did not download the SDK tarball from the local registry: ${requests.join(', ')}`);
	}
	if (requests.some((request) => request.includes('native') || request.includes('worker'))) {
		throw new Error(`npm requested native package metadata or tarballs: ${requests.join(', ')}`);
	}
	const installedManifestPath = join(consumer, 'node_modules/yampdf/package.json');
	if (!existsSync(installedManifestPath)) throw new Error('npm did not install the SDK from the loopback registry');
	const installedManifest = JSON.parse(readFileSync(installedManifestPath, 'utf8')) as {
		name: string; version: string; scripts?: Record<string, string>;
	};
	if (installedManifest.name !== sdkManifest.name || installedManifest.version !== sdkManifest.version) {
		throw new Error('installed SDK identity differs from the prepared package');
	}
	const node = resolveConsumerNode();
	const script = join(consumer, 'consumer.mjs');
	writeFileSync(script, `import assert from 'node:assert/strict'; import * as api from 'yampdf';
	const info = api.inspect(${JSON.stringify(fixture)});
	assert.ok(info.pages > 0, 'the installed SDK inspected the synthetic PDF');
	console.log(JSON.stringify({ operation: 'inspect', pages: info.pages }));
	`);
	const nodeOutput = await runAsync(node, [script], consumer, {
		HOME: consumerRoot,
		TMPDIR: consumerRoot,
		PATH: '',
		YAMPDF_WORKER: packed.workerSource,
		...(process.env.YAMPDF_NO_SANDBOX ? { YAMPDF_NO_SANDBOX: process.env.YAMPDF_NO_SANDBOX } : {}),
	});
	const operation = JSON.parse(nodeOutput.trim()) as { operation?: string; pages?: number };
	if (operation.operation !== 'inspect' || !Number.isSafeInteger(operation.pages) || (operation.pages ?? 0) < 1) {
		throw new Error(`installed SDK did not complete the expected PDF operation: ${nodeOutput}`);
	}
	console.log(JSON.stringify({
		result: 'passed',
		registry,
		registryBoundToLoopback: true,
		installRequest: `npm install yampdf@${sdkManifest.version}`,
		installScriptsDisabled: true,
		coreVersion: packed.coreVersion,
		target: packed.target,
		workerBinaryFilename: packed.binaryFilename,
		workerSourceSha256: packed.workerSourceSha256,
		workerAssetUrl: packed.workerAssetUrl,
		sdk: packed.sdk,
		registryRequests: requests,
		noNativePackageRequests: true,
		operation,
	}, null, 2));
} finally {
	server.stop(true);
	rmSync(consumerRoot, { recursive: true, force: true });
	rmSync(dirname(packed.sdk.path), { recursive: true, force: true });
}
