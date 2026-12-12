#!/usr/bin/env bun
// Proves npm's optional dependency selection through a local-only registry.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { nativePlatformTargets, nativeTargetForCurrentRuntime, nativeWorkerPackageManifest } from '../../../libs/native/platform-package.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { resolveConsumerNode } from './consumer-runtime-smoke.script.ts';

const root = resolve(import.meta.dir, '../../..');
const product = productPaths(root);
const target = nativeTargetForCurrentRuntime();
if (!target) throw new Error(`no npm worker target for ${process.platform}/${process.arch} and detected libc`);
const sdk = JSON.parse(readFileSync(join(product.bindings.ts, 'package.json'), 'utf8')) as { name: string; version: string };
const coreVersion = (JSON.parse(readFileSync(join(root, 'releases/compatibility.json'), 'utf8')) as { components: { core: { version: string } } }).components.core.version;
const packResult = spawnSync('bun', [join(root, 'tools/scripts/package/npm-native-pack.script.ts')], { cwd: root, encoding: 'utf8' });
if (packResult.status !== 0) throw new Error(`local pack failed: ${packResult.stderr || packResult.stdout || packResult.error}`);
const packed = JSON.parse(packResult.stdout) as {
	coreVersion: string; target: string; workerPackage: string; sdk: { path: string }; worker: { path: string };
};
if (packed.coreVersion !== coreVersion || packed.target !== target.id || packed.workerPackage !== target.packageName) {
	throw new Error('local pack does not match the SDK core version or host target');
}

function digest(bytes: Buffer, algorithm: 'sha1' | 'sha512'): string {
	return createHash(algorithm).update(bytes).digest(algorithm === 'sha512' ? 'base64' : 'hex');
}

function runAsync(command: string, args: string[], cwd: string, env: NodeJS.ProcessEnv): Promise<string> {
	return new Promise((resolvePromise, reject) => {
		const child = spawn(command, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
		const stdout: Buffer[] = [];
		const stderr: Buffer[] = [];
		let bytes = 0;
		const collect = (targetBuffers: Buffer[]) => (chunk: Buffer) => {
			bytes += chunk.length;
			if (bytes > 8 * 1024 * 1024) { child.kill('SIGKILL'); reject(new Error(`${command} exceeded 8 MiB of output`)); return; }
			targetBuffers.push(chunk);
		};
		child.stdout.on('data', collect(stdout));
		child.stderr.on('data', collect(stderr));
		child.once('error', reject);
		child.once('close', (code) => {
			const out = Buffer.concat(stdout).toString();
			if (code !== 0) reject(new Error(`${command} ${args.join(' ')} failed (${code}): ${Buffer.concat(stderr).toString()}${out}`));
			else resolvePromise(out);
		});
	});
}

const cache = join(root, '.cache/yampdf');
const node = resolveConsumerNode();
const npmRuntime = process.env.YAMPDF_NPM_RUNTIME;
const npmCli = process.env.YAMPDF_NPM_CLI;
if (Boolean(npmRuntime) !== Boolean(npmCli)) throw new Error('set both YAMPDF_NPM_RUNTIME and YAMPDF_NPM_CLI to pin the npm client');
const npm = npmRuntime ?? 'npm';
const npmPrefix = npmCli ? [npmCli] : [];
const consumerRoot = mkdtempSync(join(tmpdir(), 'yampdf npm optional registry '));
const consumers = ['matching', 'mismatching'] as const;
const servers = Bun.serve({
	hostname: '127.0.0.1',
	port: 0,
	fetch(request) {
		const url = new URL(request.url);
		const route = url.pathname.slice(1);
		requestLog.push(`${request.method} ${url.pathname}`);
		if (request.method !== 'GET') return new Response('method not allowed', { status: 405 });
		if (route === 'yampdf') return packument(sdk.name, sdk.version, JSON.parse(readFileSync(join(product.bindings.ts, 'package.json'), 'utf8')) as Record<string, unknown>, packed.sdk.path);
		const nativeTarget = nativePlatformTargets().find((candidate) => candidate.packageName === route);
		if (nativeTarget) {
			const manifest = nativeWorkerPackageManifest(nativeTarget, coreVersion);
			if (mode === 'mismatching' && nativeTarget.packageName === target.packageName && nativeTarget.libc) {
				manifest.libc = [nativeTarget.libc === 'glibc' ? 'musl' : 'glibc'];
			}
			return packument(nativeTarget.packageName, coreVersion, manifest, nativeTarget.packageName === target.packageName ? packed.worker.path : null);
		}
		const tarballName = tarballRoutes.get(url.pathname);
		if (tarballName) return new Response(readFileSync(tarballName), { headers: { 'Content-Type': 'application/octet-stream' } });
		return new Response('not found', { status: 404 });
	},
});

let mode: typeof consumers[number] = 'matching';
let requestLog: string[] = [];
const tarballRoutes = new Map<string, string>();
function packument(name: string, version: string, manifest: Record<string, unknown>, tarball: string | null): Response {
	let dist: Record<string, string> | undefined;
	if (tarball) {
		const bytes = readFileSync(tarball);
		const route = `/tarballs/${name}-${version}.tgz`;
		tarballRoutes.set(route, tarball);
		dist = { tarball: `http://127.0.0.1:${servers.port}${route}`, integrity: `sha512-${digest(bytes, 'sha512')}`, shasum: digest(bytes, 'sha1') };
	}
	const versionManifest = { ...manifest, name, version, ...(dist ? { dist: { ...dist } } : {}) };
	return Response.json({ name, 'dist-tags': { latest: version }, versions: { [version]: versionManifest } }, {
		headers: { 'Content-Type': 'application/vnd.npm.install-v1+json' },
	});
}

const reports: Array<{ mode: string; optionalPackages: string[]; registryRequests: string[]; operation: string }> = [];
try {
	for (mode of consumers) {
		const consumer = join(consumerRoot, mode);
		const emptyPath = join(consumer, 'empty PATH');
		mkdirSync(emptyPath, { recursive: true });
		writeFileSync(join(consumer, 'package.json'), JSON.stringify({ name: `yampdf-${mode}-consumer`, version: '0.0.0', private: true }, null, 2));
		requestLog = [];
		await runAsync(npm, [
			...npmPrefix, 'install', `yampdf@${sdk.version}`, '--no-save', '--package-lock=false', '--ignore-scripts', '--no-audit', '--no-fund',
			'--fetch-retries=0', '--fetch-timeout=15000', `--cache=${join(consumer, 'npm-cache')}`, `--registry=http://127.0.0.1:${servers.port}/`,
		], consumer, {
			...process.env,
			NO_PROXY: '127.0.0.1,localhost', no_proxy: '127.0.0.1,localhost',
			npm_config_registry: `http://127.0.0.1:${servers.port}/`, npm_config_audit: 'false', npm_config_fund: 'false', npm_config_update_notifier: 'false',
		});
		const manifest = JSON.parse(readFileSync(join(consumer, 'package.json'), 'utf8')) as {
			dependencies?: Record<string, string>; devDependencies?: Record<string, string>;
			optionalDependencies?: Record<string, string>; peerDependencies?: Record<string, string>;
		};
		const directDeps = [manifest.dependencies, manifest.devDependencies, manifest.optionalDependencies, manifest.peerDependencies]
			.flatMap((dependencies) => Object.keys(dependencies ?? {}));
		if (directDeps.includes(target.packageName)) throw new Error('consumer requested a native package directly instead of installing only yampdf');
		const installed = nativePlatformTargets().filter((candidate) => existsSync(join(consumer, 'node_modules', candidate.packageName, 'package.json'))).map(({ packageName }) => packageName);
		const esm = join(consumer, 'consumer.mjs');
		writeFileSync(esm, `import assert from 'node:assert/strict'; import * as api from 'yampdf';
	try { const info = api.inspect(${JSON.stringify(join(root, 'product/yampdf/core/tests/fixtures/signatures/certification.pdf'))}); assert.ok(info.pages > 0);
	if (${JSON.stringify(mode)} === 'matching') console.log('native-operation-passed');
	} catch (error) { console.log(JSON.stringify({ code: error?.diagnostic?.code, message: error?.message })); }
	`);
		let operation = '';
		const nodeResult = await runAsync(node, [esm], consumer, {
			HOME: consumer, TMPDIR: consumer, PATH: emptyPath,
		});
		if (mode === 'matching') {
			if (JSON.stringify(installed) !== JSON.stringify([target.packageName]) || !nodeResult.includes('native-operation-passed')) {
				throw new Error(`matching optional metadata did not install and use exactly ${target.packageName}: ${JSON.stringify(installed)} ${nodeResult}`);
			}
			operation = 'inspect passed with registry-selected native package';
		} else {
			if (installed.length !== 0) throw new Error(`mismatching native metadata installed packages: ${installed.join(', ')}`);
			const failure = JSON.parse(nodeResult.trim()) as { code?: string; message?: string };
			if (failure.code !== 'ENGINE_UNAVAILABLE' || !failure.message?.includes(target.packageName)) throw new Error(`mismatching metadata did not yield typed optional-worker guidance: ${nodeResult}`);
			operation = 'typed ENGINE_UNAVAILABLE confirmed after incompatible package metadata was skipped';
		}
		if (!requestLog.includes('GET /yampdf')) throw new Error('local registry did not receive the top-level yampdf package request');
		if (!requestLog.includes(`GET /${target.packageName}`)) throw new Error('local registry did not serve matching-target optional dependency metadata');
		if (mode === 'matching' && !requestLog.some((entry) => entry.includes(`/tarballs/${target.packageName}-${coreVersion}.tgz`))) throw new Error(`npm did not fetch the matching native tarball: ${requestLog.join(', ')}`);
		if (mode === 'mismatching' && requestLog.some((entry) => entry.includes(`/tarballs/${target.packageName}-${coreVersion}.tgz`))) throw new Error('npm fetched a package whose libc metadata is incompatible');
		reports.push({ mode, optionalPackages: installed, registryRequests: requestLog, operation });
	}
	console.log(JSON.stringify({ result: 'passed', registry: `http://127.0.0.1:${servers.port}/`, registryBoundToLoopback: true, installRequest: `npm install yampdf@${sdk.version}`, coreVersion, target: target.id, consumers: reports }, null, 2));
} finally {
	servers.stop(true);
	rmSync(consumerRoot, { recursive: true, force: true });
	rmSync(dirname(packed.sdk.path), { recursive: true, force: true });
}
