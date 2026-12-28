import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { expect, test } from 'bun:test';
import { chmodSync, cpSync, copyFileSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
	nativePlatformTargets,
	nativeTargetFor,
	nativeTargetForCurrentRuntime,
	nativeWorkerPackageManifest,
	NATIVE_NOTICE_PATHS,
} from '../../../../../libs/native/platform-package.service.ts';
import { workerAssetFilename } from '../../../../../libs/native/worker-assets.service.ts';
import { CONTRACT_VERSION } from '../src/version.constant.ts';
import { signingJobs, workerEnvironment } from '../src/worker-environment.service.ts';

const packageRoot = resolve(import.meta.dir, '..');
const productRoot = resolve(packageRoot, '../..');
const repoRoot = resolve(productRoot, '../..');
const compatibility = JSON.parse(readFileSync(join(repoRoot, 'releases/compatibility.json'), 'utf8')) as {
	components: { core: { version: string } };
};
const coreVersion = compatibility.components.core.version;
const names = [
	'YamPdfBindingError', 'arrangePages', 'compose', 'inspect', 'merge', 'mergeBytes', 'mergeFiles', 'nativeVersion',
	'render', 'renderBatch', 'renderJob', 'renderNative', 'repeat', 'save', 'signPdf', 'signPdfBytes', 'split', 'version',
	'verifySignatures', 'verifySignaturesBytes',
].sort();

const typedConsumer = `
import {
	compose, inspect, merge, mergeBytes, mergeFiles, render, renderBatch, renderJob, repeat, save, signPdf, signPdfBytes, split,
	verifySignatures, verifySignaturesBytes, arrangePages,
} from 'yampdf';
import type {
	ClientOptions, FileMergeOptions, ImageOptimization, InspectResult, NeutralRenderJob, PdfBytes,
	PageSelection, PageArrangementOptions, SignatureSigningOptions, SignatureVerificationOptions, VerifySignaturesResult,
} from 'yampdf';
const options: ClientOptions = { timeoutMs: 2000 };
const imageOptimization: ImageOptimization = { mode: 'lossless' };
const page = { html: '<p>typed</p>', imageOptimization };
const one: Uint8Array = render(page, options);
const batch: Uint8Array = renderBatch([page], options);
const neutral: NeutralRenderJob = { contractVersion: 0, operation: 'renderBatch', documents: [page], repeatOrder: 'interleaved' };
const exact: Uint8Array = renderJob(neutral, options);
const repeated: Uint8Array | Promise<Uint8Array> = repeat({ repeat: { ...page, count: 2 } }, options);
const merged: Uint8Array = merge(['a.pdf', 'b.pdf'], options);
const sources: readonly PdfBytes[] = [one, Buffer.from(one), new ArrayBuffer(16)];
const mergedBytes: Uint8Array = mergeBytes(sources, options);
const fileOptions: FileMergeOptions = { ...options, overwrite: true, deadlineMs: 1500 };
const fileMergePath: string = mergeFiles(['a.pdf', 'b.pdf'], 'merged.pdf', fileOptions);
const pages: Uint8Array[] = split('a.pdf', ['1'], options);
const selections: PageSelection[] = [{ sourceIndex: 0, from: 1, to: 2, parity: 'odd', reverse: true, rotation: 90 }];
const arrangeOptions: PageArrangementOptions = { ...options, discardTaggedStructure: true };
const arranged: Uint8Array = arrangePages(['a.pdf'], selections, arrangeOptions);
const geometry: InspectResult = inspect('a.pdf', options);
const composed: Uint8Array = compose(['a.pdf'], 'A4', options);
const filepath: string = save(Buffer.from(one), 'test.pdf');
const signatureOptions: SignatureVerificationOptions = { trustedRootsPem: ['fixture certificate'] };
const signatureResult: VerifySignaturesResult = verifySignatures('signed.pdf', signatureOptions);
const signatureBytesResult: VerifySignaturesResult = verifySignaturesBytes(one, signatureOptions);
const signingOptions: SignatureSigningOptions = { signatureKind: 'certification', outputPath: 'signed.pdf' };
const signedPath: Uint8Array = signPdf('a.pdf', 'operator', signingOptions);
const signedBytes: Uint8Array = signPdfBytes(Buffer.from(one), 'product', { signatureKind: 'approval', certifierAlias: 'operator' });
// @ts-expect-error path merge expects path strings
merge([one], options);
// @ts-expect-error binary merge expects bytes
mergeBytes(['a.pdf'], options);
// @ts-expect-error file merge requires a path destination
mergeFiles(['a.pdf'], one, fileOptions);
void [batch, exact, repeated, merged, mergedBytes, fileMergePath, pages, arranged, geometry, composed, filepath, signatureResult, signatureBytesResult, signedPath, signedBytes];
`;

test('the SDK package has no platform worker optional dependencies', () => {
	const manifest = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8')) as {
		optionalDependencies?: Record<string, string>;
		scripts?: Record<string, string>;
	};
	expect(Object.keys(manifest.optionalDependencies ?? {}).filter((name) => name.startsWith('yampdf-native-worker-'))).toEqual([]);
	expect(manifest.scripts?.install).toBeUndefined();
	expect(manifest.scripts?.postinstall).toBeUndefined();

	const targets = nativePlatformTargets();
	expect(new Set(targets.map((target) => target.packageName)).size).toBe(targets.length);
	for (const target of targets) {
		const packageManifest = nativeWorkerPackageManifest(target, coreVersion);
		expect(packageManifest).toMatchObject({
			name: target.packageName,
			version: coreVersion,
			os: [target.npmOs],
			cpu: [target.cpu],
			files: [target.binaryFilename, ...Object.values(NATIVE_NOTICE_PATHS)],
		});
		if (target.libc) expect(packageManifest.libc).toEqual([target.libc]);
		else expect(packageManifest.libc).toBeUndefined();
	}
});

test('native target selection distinguishes libc and uses the Windows executable filename', () => {
	expect(nativeTargetFor({ platform: 'linux', arch: 'x64', libc: 'glibc' })?.id).toBe('linux-x64-glibc');
	expect(nativeTargetFor({ platform: 'linux', arch: 'x64', libc: 'musl' })?.packageName).toBe('yampdf-native-worker-linux-x64-musl');
	expect(nativeTargetFor({ platform: 'linux', arch: 'arm64', libc: 'glibc' })?.id).toBe('linux-arm64-glibc');
	expect(nativeTargetFor({ platform: 'darwin', arch: 'arm64' })?.id).toBe('macos-arm64');
	expect(nativeTargetFor({ platform: 'win32', arch: 'x64' })).toMatchObject({
		id: 'windows-x64', binaryFilename: 'yampdf-worker.exe',
	});
	expect(nativeTargetFor({ platform: 'freebsd', arch: 'x64' })).toBeNull();
	expect(nativeTargetFor({ platform: 'linux', arch: 'x64' })).toBeNull();
});

test('worker environments keep only purpose-specific controls', () => {
	const source = {
		PATH: '/usr/bin', HOME: '/tmp/home', YAMPDF_WORKER_CACHE: '/tmp/cache', YAMPDF_OFFLINE: '1',
		XDG_CACHE_HOME: '/tmp/xdg-cache',
		HTTPS_PROXY: 'https://proxy.invalid', http_proxy: 'http://proxy.invalid', NODE_EXTRA_CA_CERTS: '/tmp/ca.pem',
		NODE_USE_ENV_PROXY: '1', NODE_USE_SYSTEM_CA: '1',
		YAMPDF_HOME: '/tmp/yampdf', YAMPDF_ENGINE: '/tmp/chrome', YAMPDF_CHROMIUM_SYSTEM_SANDBOX: '1',
		CHROME_DEVEL_SANDBOX: '/tmp/unapproved-helper', YAMPDF_SIGNER_CONFIG: '/tmp/signer.json',
		NODE_OPTIONS: '--require=secret', AWS_SECRET_ACCESS_KEY: 'synthetic-secret',
	} satisfies NodeJS.ProcessEnv;
	const provisioner = workerEnvironment('provisioner', { source });
	expect(provisioner).toMatchObject({ YAMPDF_WORKER_CACHE: '/tmp/cache', YAMPDF_OFFLINE: '1', HTTPS_PROXY: 'https://proxy.invalid', http_proxy: 'http://proxy.invalid', NODE_USE_ENV_PROXY: '1', NODE_USE_SYSTEM_CA: '1' });
	expect(provisioner).not.toHaveProperty('YAMPDF_SIGNER_CONFIG');
	expect(provisioner).not.toHaveProperty('NODE_OPTIONS');
	expect(provisioner).not.toHaveProperty('XDG_CACHE_HOME');
	expect(provisioner).not.toHaveProperty('YAMPDF_CHROMIUM_SYSTEM_SANDBOX');
	const probe = workerEnvironment('probe', { source });
	expect(probe).not.toHaveProperty('YAMPDF_ENGINE');
	expect(probe).not.toHaveProperty('YAMPDF_SIGNER_CONFIG');
	expect(probe).not.toHaveProperty('XDG_CACHE_HOME');
	expect(probe).not.toHaveProperty('YAMPDF_CHROMIUM_SYSTEM_SANDBOX');
	const worker = workerEnvironment('worker', { source, needsSigner: true, overrides: { TMPDIR: '/preview', YAMPDF_SIGNER_CONFIG: '/override' } });
	expect(worker).toMatchObject({ YAMPDF_ENGINE: '/tmp/chrome', YAMPDF_SIGNER_CONFIG: '/tmp/signer.json', TMPDIR: '/preview', XDG_CACHE_HOME: '/tmp/xdg-cache' });
	expect(worker.YAMPDF_CHROMIUM_SYSTEM_SANDBOX).toBe('1');
	expect(worker).not.toHaveProperty('CHROME_DEVEL_SANDBOX');
	expect(worker).not.toHaveProperty('NODE_USE_ENV_PROXY');
	expect(worker).not.toHaveProperty('NODE_USE_SYSTEM_CA');
	expect(worker).not.toHaveProperty('AWS_SECRET_ACCESS_KEY');
	expect(workerEnvironment('worker', { source, needsSigner: false })).not.toHaveProperty('YAMPDF_SIGNER_CONFIG');
	expect(signingJobs([{ operation: 'render', nested: { operation: 'signPdf' } }])).toBe(false);
	expect(signingJobs([{ operation: 'signPdf' }])).toBe(true);
});

test('built entrypoints and declarations support ESM and CommonJS on Node 18', () => {
	const node = process.env.YAMPDF_NODE_RUNTIME ?? 'node';
	const build = spawnSync('bun', ['tools/scripts/package/build-ts-binding.script.ts'], { cwd: repoRoot, encoding: 'utf8', timeout: 15_000 });
	if (build.status !== 0) throw new Error(build.stderr || build.stdout || String(build.error));
	const missingConsumer = mkdtempSync(join(tmpdir(), 'yampdf-missing-native-worker-'));
	try {
		const missingPackage = join(missingConsumer, 'node_modules/yampdf');
		mkdirSync(missingPackage, { recursive: true });
		cpSync(join(packageRoot, 'dist'), join(missingPackage, 'dist'), { recursive: true });
		copyFileSync(join(packageRoot, 'package.json'), join(missingPackage, 'package.json'));
		const env = { ...process.env };
		delete env.YAMPDF_WORKER;
		const sdk = JSON.parse(readFileSync(join(missingPackage, 'package.json'), 'utf8'));
		const version = spawnSync(node, [join(missingPackage, sdk.bin.yampdf), '--version'], {
			cwd: missingConsumer,
			encoding: 'utf8',
			env: { ...env, YAMPDF_OFFLINE: '1' },
		});
		expect(version.status, version.stderr).toBe(0);
		expect(JSON.parse(version.stdout)).toEqual({
			applications: { 'npm-cli': sdk.version },
			requiredCoreVersion: coreVersion,
			contractVersion: CONTRACT_VERSION,
		});
		const missing = spawnSync(node, ['-e', `const api = require('yampdf'); try { api.inspect('not-a-real-input.pdf'); process.exitCode = 1; } catch (error) { console.log(JSON.stringify({ code: error.diagnostic?.code, message: error.message })); }`], {
			cwd: missingConsumer,
			encoding: 'utf8',
			env,
		});
		if (missing.status !== 0) throw new Error(missing.stderr || String(missing.error));
		const diagnostic = JSON.parse(missing.stdout.trim()) as { code: string; message: string };
		expect(diagnostic.code).toBe('ENGINE_UNAVAILABLE');
		expect(diagnostic.message).toContain(nativeTargetForCurrentRuntime()?.packageName ?? 'unsupported native target');

		const target = nativeTargetForCurrentRuntime();
		if (target) {
			const legacy = join(missingConsumer, 'node_modules', target.packageName);
			mkdirSync(legacy);
			writeFileSync(join(legacy, 'package.json'), JSON.stringify({ name: target.packageName, version: '0.0.0' }));
			const legacyWorker = join(legacy, target.binaryFilename);
			writeFileSync(legacyWorker, 'synthetic legacy worker', { mode: 0o700 });
			const cacheDirectory = join(missingConsumer, 'worker-cache');
			const releaseTag = 'v0.0.1';
			const worker = Buffer.from('synthetic certified worker');
			const sha256 = createHash('sha256').update(worker).digest('hex');
			const cachedWorker = join(cacheDirectory, releaseTag, sha256, workerAssetFilename(target.id));
			mkdirSync(join(cacheDirectory, releaseTag, sha256), { recursive: true });
			writeFileSync(cachedWorker, worker, { mode: 0o700 });
			const setup = (offline = '1', override?: string) => spawnSync(node, [join(missingPackage, 'dist/worker-provision.js'), 'setup'], {
				cwd: missingConsumer, encoding: 'utf8',
				env: { ...env, YAMPDF_OFFLINE: offline, YAMPDF_WORKER_CACHE: cacheDirectory, ...(override ? { YAMPDF_WORKER: override } : {}) },
			});
			const manifestPath = join(missingPackage, 'dist/worker-assets.json');
			expect(setup().stdout.trim()).toBe(legacyWorker);
			writeFileSync(manifestPath, JSON.stringify({
				schemaVersion: 1, releaseTag, revision: '1'.repeat(40), coreVersion,
				assets: nativePlatformTargets().map(({ id }) => ({ target: id, filename: workerAssetFilename(id), bytes: worker.length, sha256 })),
			}));
			for (const offline of ['1', 'true', 'yes']) expect(setup(offline).stdout.trim()).toBe(cachedWorker);
			writeFileSync(cachedWorker, Buffer.alloc(worker.length), { mode: 0o700 });
			const corrupt = setup('yes');
			expect(corrupt.status).toBe(1);
			expect(corrupt.stderr).toMatch(/offline/i);
			writeFileSync(manifestPath, '{');
			const malformed = setup('true');
			expect(malformed.status).toBe(1);
			expect(malformed.stderr).toContain('Invalid packaged worker asset manifest');
			expect(setup('yes', legacyWorker).stdout.trim()).toBe(legacyWorker);
		}
	} finally {
		rmSync(missingConsumer, { recursive: true, force: true });
	}
	const consumer = mkdtempSync(join(tmpdir(), 'yampdf-node-binding-'));
	try {
		mkdirSync(join(consumer, 'node_modules'));
		symlinkSync(packageRoot, join(consumer, 'node_modules/yampdf'), 'junction');
		const worker = join(consumer, 'delayed-worker.cjs');
		const started = join(consumer, 'worker-started');
		const finished = join(consumer, 'worker-finished');
		const received = join(consumer, 'worker-job.json');
		writeFileSync(worker, `#!/usr/bin/env node
const fs = require('node:fs');
if (process.env.YAMPDF_UNRELATED_TEST_MARKER || process.env.YAMPDF_SIGNER_CONFIG) {
  process.stderr.write('forbidden environment crossed worker boundary');
  process.exit(91);
}
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => { input += chunk; });
process.stdin.on('end', () => {
  fs.rmSync(${JSON.stringify(started)}, { force: true });
  fs.rmSync(${JSON.stringify(finished)}, { force: true });
  fs.writeFileSync(${JSON.stringify(received)}, input);
  fs.writeFileSync(${JSON.stringify(started)}, 'started');
  setTimeout(() => {
    const payload = Buffer.from('%PDF-');
    const header = Buffer.from(JSON.stringify({ ok: true, kind: 'pdf', payloadLength: payload.length }));
    const length = Buffer.alloc(4);
    length.writeUInt32BE(header.length);
    fs.writeFileSync(${JSON.stringify(finished)}, 'finished');
    process.stdout.write(Buffer.concat([length, header, payload]));
  }, 140);
});
`);
		chmodSync(worker, 0o755);
		const version = spawnSync(node, ['--version'], { encoding: 'utf8', timeout: 5_000 });
		expect(version.status).toBe(0);
		const major = Number(version.stdout.trim().replace(/^v/, '').split('.')[0]);
		expect(major).toBeGreaterThanOrEqual(18);
		const assertApi = `
			if (typeof Bun !== 'undefined') throw new Error('Node import exposed Bun');
			let diagnostic;
			try { api.nativeVersion(); } catch (error) { diagnostic = error.diagnostic?.code; }
			const verifyRepeat = async () => {
				const seen = [];
				let tickedDuringWorker = false;
				const heartbeat = setInterval(() => {
					if (fs.existsSync(${JSON.stringify(started)}) && !fs.existsSync(${JSON.stringify(finished)})) tickedDuringWorker = true;
				}, 5);
				try {
					const pdf = await api.repeat({ repeat: { data: [1, 2], template: async (item) => {
						seen.push(item);
						return { html: '<p>' + item + '</p>' };
					} } });
					if (seen.join(',') !== '1,2' || !tickedDuringWorker || pdf.toString() !== '%PDF-') throw new Error('async repeat contract failed');
					return true;
				} finally { clearInterval(heartbeat); }
			};
			verifyRepeat().then((repeat) => {
				const job = {
					contractVersion: 0,
					operation: 'renderBatch',
					documents: [{ html: '<p>first</p>', count: 2 }, { html: '<p>second</p>' }],
					repeatOrder: 'interleaved',
				};
				const pdf = api.renderJob(job);
				if (pdf.toString() !== '%PDF-' || fs.readFileSync(${JSON.stringify(received)}, 'utf8') !== JSON.stringify(job)) {
					throw new Error('neutral render job must reach the worker unchanged');
				}
				console.log(JSON.stringify({ names: Object.keys(api).sort(), diagnostic, repeat }));
			})
				.catch((error) => { console.error(error); process.exitCode = 1; });
		`;
		const esm = spawnSync(node, ['--input-type=module', '-e', `const fs = await import('node:fs'); const api = await import('yampdf'); ${assertApi}`],
			{ cwd: consumer, encoding: 'utf8', timeout: 5_000, env: { ...process.env, YAMPDF_WORKER: worker, YAMPDF_UNRELATED_TEST_MARKER: 'synthetic-marker', YAMPDF_SIGNER_CONFIG: '/synthetic/signer.json' } });
		const cjs = spawnSync(node, ['-e', `const fs = require('node:fs'); const api = require('yampdf'); ${assertApi}`],
			{ cwd: consumer, encoding: 'utf8', timeout: 5_000, env: { ...process.env, YAMPDF_WORKER: worker, YAMPDF_UNRELATED_TEST_MARKER: 'synthetic-marker', YAMPDF_SIGNER_CONFIG: '/synthetic/signer.json' } });
		for (const result of [esm, cjs]) {
			if (result.status !== 0) throw new Error(result.stderr || String(result.error));
			expect(JSON.parse(result.stdout.trim())).toEqual({ names, diagnostic: 'UNSUPPORTED_CAPABILITY', repeat: true });
		}

		const modules = ['esm.mts', 'commonjs.cts'].map((name) => join(consumer, name));
		for (const file of modules) writeFileSync(file, typedConsumer);
		const types = spawnSync('bun', [join(repoRoot, 'node_modules/typescript/bin/tsc'), '--noEmit', '--strict',
			'--skipLibCheck', '--module', 'Node18', '--typeRoots', join(repoRoot, 'node_modules/@types'), '--types', 'bun',
			...modules,
		], { cwd: consumer, encoding: 'utf8', timeout: 15_000 });
		if (types.status !== 0) throw new Error(types.stdout || types.stderr || String(types.error));
	} finally {
		rmSync(consumer, { recursive: true, force: true });
	}
}, 45_000);
