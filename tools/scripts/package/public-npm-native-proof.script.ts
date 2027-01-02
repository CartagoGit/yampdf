#!/usr/bin/env bun
/** Native-runner qualification of the exact public npm package. Registry access is read-only. */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { release as osRelease, tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { nativeTargetForCurrentRuntime, type NativePlatformTarget } from '../../../libs/native/platform-package.service.ts';
import { parseWorkerAssetManifest } from '../../../libs/native/worker-assets.service.ts';
import { runNativeAuxiliaryAsync, windowsProcessIdsForExecutable } from '../../../libs/native/native.helper.ts';
import { readPublicMetadata, type RegistryRead } from '../release/engine/composer-metadata.service.ts';
import { git, ROOT } from '../release/engine/git.helper.ts';
import { tryParseVersion } from '../release/engine/version.helper.ts';
import { resolveConsumerNode } from './consumer-runtime-smoke.script.ts';
import { readOfficialManifest } from './public-consumer-proof.script.ts';
import { consumerRecord } from './public-consumer-receipt.service.ts';
import { verifyCurrentUbuntuSandbox } from './ubuntu-system-sandbox-evidence.service.ts';

const registry = 'https://registry.npmjs.org';
const sentinel = 'YamPdf public npm native renderer proof';
const sha256Pattern = /^[a-f0-9]{64}$/u;
const commitPattern = /^[a-f0-9]{40}$/u;
const maximumTarballBytes = 16 * 1024 * 1024;

function ensure(condition: unknown, detail: string): asserts condition {
	if (!condition) throw new Error(detail);
}

const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

export function exactNpmReleaseIdentity(ledger: unknown, projectTag: string, projectCommit: string) {
	const state = consumerRecord(ledger);
	const lastRelease = consumerRecord(state.lastRelease);
	const receipt = consumerRecord(consumerRecord(state.publicationReceipts).ts);
	const version = receipt.version;
	const commit = receipt.commit;
	const integrity = receipt.integrity;
	const sha256 = receipt.sha256;
	const bytes = receipt.bytes;
	ensure(lastRelease.tag === projectTag && lastRelease.revision === projectCommit && commitPattern.test(projectCommit)
		&& typeof version === 'string' && tryParseVersion(version) && consumerRecord(lastRelease.versions).ts === version
		&& consumerRecord(state.published).ts === version && receipt.registry === 'npm' && receipt.package === 'yampdf'
		&& receipt.componentTag === `ts/v${version}` && typeof commit === 'string' && commitPattern.test(commit)
		&& typeof receipt.projectTag === 'string' && receipt.projectTag.startsWith('v') && tryParseVersion(receipt.projectTag.slice(1))
		&& typeof integrity === 'string' && /^sha512-[A-Za-z0-9+/]{86}==$/u.test(integrity)
		&& typeof sha256 === 'string' && sha256Pattern.test(sha256)
		&& typeof bytes === 'number' && Number.isSafeInteger(bytes) && bytes > 0 && bytes <= maximumTarballBytes,
	'Project release lacks an exact recorded public npm identity');
	const tarball = `${registry}/yampdf/-/yampdf-${version}.tgz`;
	ensure(receipt.tarball === tarball, 'Recorded npm tarball differs from the canonical public URL');
	return { version, commit, tag: `ts/v${version}`, workerTag: receipt.projectTag, integrity, sha256, bytes, tarball };
}

export function nativeConsumerEnvironment(home: string, upstream: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
	const system = Object.fromEntries(Object.entries(upstream).filter(([key]) => /^(?:PATH|SystemRoot|WINDIR|COMSPEC|PATHEXT|LANG|LC_ALL)$/iu.test(key)));
	return { ...system, HOME: home, USERPROFILE: home, LOCALAPPDATA: join(home, 'LocalAppData'), APPDATA: join(home, 'AppData'),
		XDG_CACHE_HOME: join(home, '.cache'), TMPDIR: join(home, 'tmp'), TMP: join(home, 'tmp'), TEMP: join(home, 'tmp'),
		NPM_CONFIG_USERCONFIG: join(home, 'user.npmrc'), NPM_CONFIG_GLOBALCONFIG: join(home, 'global.npmrc'),
		NPM_CONFIG_CACHE: join(home, 'npm-cache') };
}

/** PDF.js page boxes are in points. Compare with the canonical A5 dimensions in millimetres. */
export function isA5PageBox(view: readonly number[]) {
	return view.length === 4 && view.every(Number.isFinite)
		&& Math.abs((view[2]! - view[0]!) * 25.4 / 72 - 148) <= 0.5
		&& Math.abs((view[3]! - view[1]!) * 25.4 / 72 - 210) <= 0.5;
}

function run(command: string, args: string[], cwd: string, env: NodeJS.ProcessEnv, timeout = 30_000): string {
	const child = spawnSync(command, args, { cwd, env, timeout, encoding: 'utf8', maxBuffer: 1024 * 1024 });
	if (child.status !== 0 || child.error) throw new Error(`Native consumer ${args[0]} failed: ${String(child.error?.message ?? child.stderr).trim().slice(0, 1000)}`);
	return child.stdout.trim();
}

export async function verifyOfficialNpmWorkerManifest(
	projectTag: string, identity: Pick<ReturnType<typeof exactNpmReleaseIdentity>, 'workerTag' | 'commit'>, read: RegistryRead = fetch,
) {
	if (projectTag !== identity.workerTag) {
		const { document: release } = await readPublicMetadata(`https://api.github.com/repos/CartagoGit/yampdf/releases/tags/${projectTag}`, read);
		ensure(release.tag_name === projectTag && release.draft === false, 'The project release is not publicly visible');
	}
	const manifest = parseWorkerAssetManifest(JSON.parse((await readOfficialManifest(identity.workerTag, read)).toString()));
	ensure(manifest.releaseTag === identity.workerTag && manifest.revision === identity.commit,
		'The official worker manifest identifies a different release');
	return manifest;
}

async function verifyPublicTarball(identity: ReturnType<typeof exactNpmReleaseIdentity>) {
	const { document } = await readPublicMetadata(`${registry}/yampdf/${identity.version}`, fetch, true);
	const dist = consumerRecord(document.dist);
	ensure(document.name === 'yampdf' && document.version === identity.version
		&& dist.tarball === identity.tarball && dist.integrity === identity.integrity
		&& (document.gitHead === undefined || document.gitHead === identity.commit), 'Public npm metadata differs from the certified receipt');
	const response = await fetch(identity.tarball, { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(30_000) });
	ensure(response.ok && response.body, 'Public npm tarball is unavailable');
	const sha256 = createHash('sha256');
	const integrity = createHash('sha512');
	const reader = response.body.getReader();
	let bytes = 0;
	try {
		for (;;) {
			const chunk = await reader.read();
			if (chunk.done) break;
			bytes += chunk.value.length;
			ensure(bytes <= identity.bytes, 'Public npm tarball exceeds the certified size');
			sha256.update(chunk.value);
			integrity.update(chunk.value);
		}
	} finally { await reader.cancel().catch(() => undefined); }
	ensure(bytes === identity.bytes && sha256.digest('hex') === identity.sha256
		&& `sha512-${integrity.digest('base64')}` === identity.integrity, 'Public npm tarball bytes differ from the certified receipt');
}

function requireExactTag(tag: string, revision: string) {
	ensure(git(['cat-file', '-t', `refs/tags/${tag}`]).trim() === 'tag'
		&& git(['rev-parse', `refs/tags/${tag}^{commit}`]).trim() === revision, `Expected exact annotated tag ${tag}`);
	git(['merge-base', '--is-ancestor', revision, 'refs/remotes/origin/main']);
}

function runtimePaths(home: string, target: NativePlatformTarget) {
	const platform = target.npmOs;
	const engineBase = platform === 'win32' ? join(home, 'LocalAppData')
		: platform === 'darwin' ? join(home, 'Library', 'Caches') : join(home, '.cache');
	const workerCache = platform === 'win32' ? join(home, 'LocalAppData', 'YamPdf', 'worker-cache') : join(home, '.cache', 'yampdf', 'workers');
	return { engineCache: join(engineBase, 'yampdf', 'engine'), workerCache };
}

async function checkOwnedProcesses(worker: string, engine: string, cwd: string, env: NodeJS.ProcessEnv) {
	for (let attempt = 0; attempt < 20; attempt++) {
		const remain = process.platform === 'win32'
			? [worker, engine].some(executable => windowsProcessIdsForExecutable(executable).length > 0)
			: run('ps', ['-axww', '-o', 'command='], cwd, env).split('\n').some(line => {
				const command = line.trimStart();
				return [worker, engine].some(executable => command === executable || command.startsWith(`${executable} `));
			});
		if (!remain) return;
		await Bun.sleep(100);
	}
	throw new Error('Public consumer left an owned worker or browser process');
}

function verifyActivatedBrowser(path: string, engine: string, version: string, pinSha256: string) {
	const bytes = readFileSync(path);
	const activation = JSON.parse(bytes.toString());
	ensure(activation.version === version && activation.sha256 === pinSha256
		&& lstatSync(engine).isFile() && activation.binarySha256 === hash(readFileSync(engine)),
	'Activated browser differs from the exact release pin');
	return { bytes, activation };
}

export function classifyChromiumStartup(stderr: string, exitedSuccessfully: boolean) {
	if (exitedSuccessfully) return 'started';
	if (/error while loading shared libraries:/iu.test(stderr)) return 'missing-shared-library';
	if (/namespace[^\r\n]*(?:operation not permitted|permission denied)/iu.test(stderr)) return 'namespace-permission-denied';
	if (/no usable sandbox/iu.test(stderr)) return 'no-usable-sandbox';
	return 'unclassified-startup-failure';
}

function linuxUserNamespaceRestriction() {
	try {
		const value = readFileSync('/proc/sys/kernel/apparmor_restrict_unprivileged_userns', 'utf8').trim();
		return value === '0' || value === '1' ? Number(value) : null;
	} catch { return null; }
}

async function diagnoseLinuxChromium(engine: string, cwd: string, env: NodeJS.ProcessEnv,
	verified: () => void) {
	const appArmorUserNamespaceRestriction = linuxUserNamespaceRestriction();
	try { verified(); } catch { return { category: 'verified-browser-unavailable', appArmorUserNamespaceRestriction }; }
	try {
		// Pass the exact executable as an argument and capture its status inside the owned monitor.
		// Only the classified result is published, even when Chromium prints raw diagnostics.
		const { stdout, stderr } = await runNativeAuxiliaryAsync('public npm browser diagnosis', '/bin/bash',
			['-c', '"$@"; printf "\n%d\n" "$?"', 'chromium-diagnostics', engine,
				'--headless', '--disable-background-networking', '--disable-component-update',
				'--password-store=basic', '--use-mock-keychain', `--user-data-dir=${join(cwd, 'diagnostic-profile')}`,
				'--dump-dom', 'about:blank'],
			{ cwd, environment: env, timeoutMs: 12_000, outputBytes: 16 * 1024, stderrBytes: 64 * 1024 });
		const exitCode = stdout.toString().match(/\n(\d+)\n$/u)?.[1];
		return { category: classifyChromiumStartup(stderr.toString(), exitCode === '0'),
			exitCode: exitCode === undefined ? null : Number(exitCode), appArmorUserNamespaceRestriction };
	} catch {
		return { category: 'bounded-browser-diagnostic-failed', appArmorUserNamespaceRestriction };
	}
}

const probe = `
const assert = require('node:assert/strict');
const { writeFileSync } = require('node:fs');
const yampdf = require('yampdf');
const [filename, marker] = process.argv.slice(2);
const pdf = yampdf.render({ html: '<main><h1>' + marker + '</h1></main>', size: 'A5' });
assert.ok(Buffer.isBuffer(pdf));
writeFileSync(filename, pdf);
assert.equal(yampdf.inspect(filename).pages, 1);
console.log(JSON.stringify(yampdf.version()));
`;

const oracle = `
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const [manifest, pdf] = process.argv.slice(2);
const parser = createRequire(manifest).resolve('pdfjs-dist/legacy/build/pdf.mjs');
const { getDocument } = await import(pathToFileURL(parser));
const task = getDocument({ data: new Uint8Array(readFileSync(pdf)), isEvalSupported: false });
try {
  const doc = await task.promise;
  if (doc.numPages !== 1) throw new Error('Expected one independently parsed PDF page');
  const page = await doc.getPage(1);
  const content = await page.getTextContent();
  console.log(JSON.stringify({ box: page.view, text: content.items.map(item => 'str' in item ? item.str : '').join(' ') }));
} finally { await task.destroy(); }
`;

export function verifyRecordedNpmProject(projectTag: string, ledger: unknown) {
	ensure(projectTag.startsWith('v') && tryParseVersion(projectTag.slice(1)), 'Expected a canonical project release tag');
	const projectCommit = git(['rev-parse', '--verify', `refs/tags/${projectTag}^{commit}`]).trim();
	requireExactTag(projectTag, projectCommit);
	git(['merge-base', '--is-ancestor', projectCommit, 'HEAD']);
	const identity = exactNpmReleaseIdentity(ledger, projectTag, projectCommit);
	requireExactTag(identity.tag, identity.commit);
	return { projectCommit, identity };
}

export async function proveNativePublicNpm(projectTag: string, expectedTarget: string, sandboxReceiptPath?: string) {
	const target = nativeTargetForCurrentRuntime();
	ensure(target?.id === expectedTarget, 'Native host does not match the requested proof target');
	const { projectCommit, identity } = verifyRecordedNpmProject(projectTag, json(join(ROOT, 'releases/state.json')));
	const hostExpectation = { revision: git(['rev-parse', 'HEAD']).trim(), target: expectedTarget };
	const sandbox = sandboxReceiptPath === undefined ? undefined : verifyCurrentUbuntuSandbox(sandboxReceiptPath, hostExpectation);
	if (sandbox) {
		const workerEnvironment = JSON.parse(git(['show', `${identity.commit}:product/yampdf/core/toolchain/worker-environment.json`]));
		ensure(workerEnvironment.worker?.includes('YAMPDF_CHROMIUM_SYSTEM_SANDBOX'), 'The exact npm release predates the system sandbox opt-in');
	}
	const officialManifest = await verifyOfficialNpmWorkerManifest(projectTag, identity);
	await verifyPublicTarball(identity);

	const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'yampdf-public-npm-native-')));
	let report: Record<string, unknown>;
	try {
		const home = join(scratch, 'home');
		const consumer = join(scratch, 'consumer');
		mkdirSync(join(home, 'tmp'), { recursive: true, mode: 0o700 });
		mkdirSync(consumer, { mode: 0o700 });
		const env = nativeConsumerEnvironment(home);
		const node = resolveConsumerNode();
		const oracleNode = run('node', ['-p', 'process.execPath'], consumer, env);
		const npmCli = process.env.YAMPDF_NPM_CLI ?? (process.platform === 'win32'
			? join(dirname(node), 'node_modules', 'npm', 'bin', 'npm-cli.js') : undefined);
		const npm = npmCli ? node : 'npm';
		const npmArgs = npmCli ? [npmCli] : [];
		ensure(run(node, ['-p', 'process.platform + "/" + process.arch'], consumer, env) === `${target.npmOs}/${target.cpu}`, 'Node runtime does not match the native target');
		const oracleRuntime = run(oracleNode, ['-p', 'JSON.stringify({ version: process.version, available: typeof Promise.withResolvers === "function" && typeof process.getBuiltinModule === "function" })'], consumer, env);
		const tooling = JSON.parse(oracleRuntime) as { version: string; available: boolean };
		ensure(tooling.available, 'PDF.js requires the repository Node LTS above the SDK consumer floor');
		writeFileSync(join(consumer, 'package.json'), JSON.stringify({ name: 'yampdf-public-native-proof', version: '0.0.0', private: true }));
		const installStart = performance.now();
		run(npm, [...npmArgs, 'install', `yampdf@${identity.version}`, '--save-exact', '--ignore-scripts', '--no-audit', '--no-fund', `--registry=${registry}`], consumer, env, 120_000);
		const installMilliseconds = Math.round(performance.now() - installStart);
		const sdk = join(consumer, 'node_modules', 'yampdf');
		const metadata = json(join(sdk, 'package.json'));
		const scripts = consumerRecord(metadata.scripts ?? {});
		ensure(['preinstall', 'install', 'postinstall'].every(name => !Object.hasOwn(scripts, name)),
			'The installed SDK declares lifecycle hooks outside the ordinary inert-install contract');
		const lock = json(join(consumer, 'package-lock.json')).packages;
		const locked = lock?.['node_modules/yampdf'];
		ensure(metadata.name === 'yampdf' && metadata.version === identity.version && locked?.version === identity.version
			&& locked.resolved === identity.tarball && locked.integrity === identity.integrity
			&& isDeepStrictEqual(Object.keys(lock).sort(), ['', 'node_modules/yampdf'])
			&& isDeepStrictEqual(readdirSync(join(consumer, 'node_modules')).filter(name => !name.startsWith('.')), ['yampdf']), 'Ordinary npm installation differs from its single recorded package');
		const manifest = parseWorkerAssetManifest(json(join(sdk, 'dist', 'worker-assets.json')));
		ensure(manifest.releaseTag === identity.workerTag && manifest.revision === identity.commit, 'Installed manifest identifies another worker release');
		requireExactTag(manifest.releaseTag, manifest.revision);
		ensure(isDeepStrictEqual(manifest, officialManifest), 'Installed manifest differs from the official worker release');
		const asset = manifest.assets.find(item => item.target === expectedTarget);
		ensure(asset, 'The official worker manifest lacks this target');
		const pins = JSON.parse(git(['show', `${manifest.revision}:product/yampdf/core/toolchain/chrome-headless-shell.json`]));
		const pin = pins.targets[expectedTarget];
		ensure(pin && !pins.revoked?.includes(pins.version), 'The installed release lacks an active browser for this target');
		const { workerCache, engineCache } = runtimePaths(home, target);
		const worker = join(workerCache, manifest.releaseTag, asset.sha256, asset.filename);
		const engineRoot = join(engineCache, pins.version, expectedTarget);
		const engine = join(engineRoot, pin.archiveRoot, pin.executable);
		const activationPath = join(engineRoot, 'engine.lock.json');
		run(node, ['--eval', "require('yampdf');"], consumer, env);
		ensure(!existsSync(workerCache) && !existsSync(engineCache), 'Installation or import provisioned runtime assets');
		writeFileSync(join(consumer, 'probe.cjs'), probe);
		writeFileSync(join(consumer, 'oracle.mjs'), oracle);
		const render = (phase: 'cold' | 'warm', runtimeEnv: NodeJS.ProcessEnv) => {
			const out = `${phase}.pdf`;
			const start = performance.now();
			const version = JSON.parse(run(node, ['probe.cjs', out, sentinel], consumer, runtimeEnv, 240_000));
			const milliseconds = Math.round(performance.now() - start);
			ensure(version.bindingVersion === identity.version && version.coreVersion === manifest.coreVersion, 'Installed runtime reported a different version');
			const inspection = JSON.parse(run(oracleNode, ['oracle.mjs', join(ROOT, 'apps', 'preview', 'package.json'), out], consumer, env));
			ensure(isA5PageBox(inspection.box) && inspection.text.replace(/\s+/gu, '').includes(sentinel.replace(/\s+/gu, '')), 'Independent PDF oracle did not recover A5 and the text marker');
			return { version, milliseconds, pages: 1, box: inspection.box, sha256: hash(readFileSync(join(consumer, out))) };
		};
		const verifyBrowser = () => verifyActivatedBrowser(activationPath, engine, pins.version, pin.sha256);
		const renderEnv = sandbox ? { ...env, YAMPDF_CHROMIUM_SYSTEM_SANDBOX: '1' } : env;
		let cold: ReturnType<typeof render>;
		try {
			cold = render('cold', renderEnv);
		} catch (error) {
			await checkOwnedProcesses(worker, engine, consumer, env);
			if (process.platform === 'linux' && error instanceof Error && /Chromium stderr|devtools url/iu.test(error.message)) {
				const diagnostic = await diagnoseLinuxChromium(engine, consumer, env, verifyBrowser);
				console.error(`Public npm Chromium startup: ${JSON.stringify(diagnostic)}`);
				await checkOwnedProcesses(worker, engine, consumer, env);
			}
			throw error;
		}
		await checkOwnedProcesses(worker, engine, consumer, env);
		const workerInfo = lstatSync(worker);
		ensure(workerInfo.isFile() && workerInfo.size === asset.bytes && hash(readFileSync(worker)) === asset.sha256, 'Provisioned worker differs from the official manifest');
		const { bytes: activated, activation } = verifyBrowser();
		const warm = render('warm', { ...renderEnv, YAMPDF_OFFLINE: '1' });
		await checkOwnedProcesses(worker, engine, consumer, env);
		ensure(readFileSync(activationPath).equals(activated) && hash(readFileSync(worker)) === asset.sha256
			&& hash(readFileSync(engine)) === activation.binarySha256, 'Warm run changed the verified runtime assets');
		if (sandboxReceiptPath !== undefined) {
			ensure(isDeepStrictEqual(sandbox, verifyCurrentUbuntuSandbox(sandboxReceiptPath, hostExpectation)),
				'The sandbox helper evidence changed during rendering');
		}
		report = { schemaVersion: 1, kind: sandbox ? 'public-npm-ubuntu-system-sandbox-consumer' : 'public-npm-native-consumer',
			result: 'passed', projectTag, projectCommit, target: expectedTarget,
			...(sandbox && { sandbox: { ...sandbox, hostRelease: '24.04', confinementAfterRender: 'restricted' } }),
			registry, sdk: identity, node: run(node, ['--version'], consumer, env), npm: run(npm, [...npmArgs, '--version'], consumer, env),
			oracleNode: tooling.version, runtimeHost: { platform: process.platform, arch: process.arch, kernelVersion: osRelease(), runnerImage: process.env.ImageOS ?? null },
			installMilliseconds, importInert: true, worker: asset, browser: { ...activation, recordSha256: hash(activated) },
			network: { cold: 'host-connected', warm: 'host-connected-sdk-offline-policy' }, cold, warm, ownedProcessesStopped: true };
	} finally { rmSync(scratch, { recursive: true, force: true, maxRetries: 3 }); }
	ensure(!existsSync(scratch), 'Native consumer scratch cleanup failed');
	return { ...report, scratchRemoved: true };
}

if (import.meta.main) {
	const [tag, target, live, sandboxOption, ...extra] = process.argv.slice(2);
	const prefix = '--system-sandbox-receipt=';
	const sandboxPath = sandboxOption?.startsWith(prefix) ? sandboxOption.slice(prefix.length) : undefined;
	if (!tag || !target || live !== '--live' || extra.length > 0 || (sandboxOption !== undefined && !sandboxPath)) {
		throw new Error('Usage: bun tools/scripts/package/public-npm-native-proof.script.ts vPROJECT_VERSION PLATFORM_TARGET --live [--system-sandbox-receipt=FILE]');
	}
	console.log(JSON.stringify(await proveNativePublicNpm(tag, target, sandboxPath), null, 2));
}
