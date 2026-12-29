// Qualifies the Linux x64 glibc ABI from a privately staged SDK directory.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { copyFileSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { qpdfInspect } from '../../../libs/native/qpdf.helper.ts';
import { observeScopedEngineExit } from '../../../libs/native/engine-process.helper.ts';
import { managedChromeTarget } from '../../../libs/native/chrome-toolchain.helper.ts';
import { nativeTargetForCurrentRuntime } from '../../../libs/native/platform-package.service.ts';
import { NATIVE_CORE_SBOM_FILE, verifyNativeCoreSbom } from './native-sbom.service.ts';
import { requireArchiveReleaseVersion } from './release-metadata.service.ts';

const { values } = parseArgs({
	options: { package: { type: 'string' }, engine: { type: 'string' }, output: { type: 'string' } },
});
const target = nativeTargetForCurrentRuntime()?.id;
if (!values.package || !values.engine || !values.output || target !== 'linux-x64-glibc') {
	throw new Error('Usage on Linux x64 glibc: native-sdk-consumer.script.ts --package=DIR --engine=FILE --output=JSON');
}
const repository = resolve(import.meta.dir, '../../..');
const packageRoot = realpathSync(values.package);
const engine = realpathSync(values.engine);
const output = resolve(values.output);
const compatibility = JSON.parse(readFileSync(join(packageRoot, 'core/contract/compatibility.json'), 'utf8'));
const version = requireArchiveReleaseVersion(compatibility.components?.core?.version, 'Native SDK core');

async function sha256(path: string): Promise<string> {
	const hash = createHash('sha256');
	for await (const chunk of createReadStream(path)) hash.update(chunk);
	return hash.digest('hex');
}
const source = join(repository, 'product/yampdf/core/tests/fixtures/native-sdk');
const docker = '/usr/bin/docker';
const toolboxImage = execFileSync(docker, ['image', 'inspect', '--format', '{{.Id}}',
	process.env.YAMPDF_TOOLBOX_IMAGE ?? 'yampdf-toolbox'], { encoding: 'utf8', timeout: 15_000 }).trim();
const verification = JSON.parse(execFileSync(process.execPath, ['run', 'fetch-engine', 'verify'], {
	cwd: repository, encoding: 'utf8', timeout: 45_000,
})) as { ok: boolean; path: string; sha256: string; version: string };
const browser = managedChromeTarget(target);
const engineRoot = dirname(dirname(engine));
if (!browser || !verification.ok || verification.sha256 !== browser.sha256 || realpathSync(verification.path) !== engine
	|| join(engineRoot, browser.archiveRoot, browser.executable) !== engine) {
	throw new Error('The explicit browser must match the verified canonical browser activation');
}
const manifestPath = join(packageRoot, 'native-sdk.json');
const hasNativeManifest = existsSync(manifestPath);
const archiveIdentity = hasNativeManifest ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null;
const commitHash = /^[a-f0-9]{40}$/u;
if (hasNativeManifest && (!archiveIdentity || archiveIdentity.schemaVersion !== 1 || archiveIdentity.kind !== 'yampdf-native-sdk'
	|| archiveIdentity.version !== version || archiveIdentity.target !== target
	|| !Number.isSafeInteger(archiveIdentity.abiVersion) || archiveIdentity.abiVersion < 0
	|| archiveIdentity.abiVersion !== compatibility.abiVersion || !commitHash.test(archiveIdentity.source?.commit)
	|| !commitHash.test(archiveIdentity.source?.tree))) {
	throw new Error('Native SDK archive identity does not match the installed core');
}
let archiveEvidence;
const engineSha256 = await sha256(engine);
const engineActivationSha256 = await sha256(join(engineRoot, 'engine.lock.json'));
const engineCachePath = `cache/yampdf/engine/${verification.version}/${target}`;
const root = mkdtempSync(join(tmpdir(), 'yampdf native-sdk '));
const sdk = join(root, 'sdk');
const library = join(sdk, 'libyampdf.so');
const header = join(sdk, 'include/yampdf.h');
const cmakePackage = 'lib/cmake/YamPdf';
const cmakeFiles = ['YamPdfConfig.cmake', 'YamPdfConfigVersion.cmake'];
const marker = 'YamPdf native SDK consumer';
const consumers = [];
let identity: {
	librarySha256: string; headerSha256: string; cmakeConfigSha256: string; cmakeVersionConfigSha256: string;
	nativeCoreSbomSha256: string; nativeCoreDependencyCount: number;
};

const toolbox = (args: string[], workdir = '/proof', scope?: string, browserMount?: string) => ['run', '--rm', '--init', '--pull=never', '--network=none',
	'--user', `${process.getuid!()}:${process.getgid!()}`,
	'--mount', `type=bind,src=${root},dst=/proof`, '--workdir', workdir,
	...(scope ? ['-e', `HOME=${workdir}`, '-e', `TMPDIR=${workdir}`, '-e', 'XDG_CACHE_HOME=/proof/cache',
		'-e', 'YAMPDF_OFFLINE=1', '-e', `YAMPDF_TEST_ENGINE_SCOPE=${scope}`] : []),
	...(browserMount ? ['--mount', `type=bind,src=${engineRoot},dst=${browserMount},readonly`] : []),
	toolboxImage, 'timeout', '--kill-after=5s', '45s', ...args];
const inToolbox = (args: string[]) => execFileSync(docker, toolbox(args), { encoding: 'utf8', timeout: 60_000 });
const configure = (language: string, buildDir: string, expectedVersion: string) => ['cmake',
	'-S', 'source', '-B', buildDir, '-DCMAKE_PREFIX_PATH=/proof/sdk',
	`-DYAMPDF_CONSUMER_LANGUAGE=${language}`, `-DYAMPDF_EXPECTED_CORE_VERSION=${expectedVersion}`];

let cmakeVersion: string;
try {
	mkdirSync(join(sdk, 'include'), { recursive: true });
	mkdirSync(join(sdk, cmakePackage), { recursive: true });
	mkdirSync(join(root, 'source'));
	mkdirSync(join(root, engineCachePath), { recursive: true, mode: 0o700 });
	copyFileSync(join(packageRoot, 'libyampdf.so'), library);
	copyFileSync(join(packageRoot, 'include/yampdf.h'), header);
	const sbomPath = join(sdk, NATIVE_CORE_SBOM_FILE);
	copyFileSync(join(packageRoot, NATIVE_CORE_SBOM_FILE), sbomPath);
	for (const file of cmakeFiles) copyFileSync(join(packageRoot, cmakePackage, file), join(sdk, cmakePackage, file));
	for (const file of ['CMakeLists.txt', 'render.c', 'render.cpp']) copyFileSync(join(source, file), join(root, 'source', file));
	const [librarySha256, headerSha256, cmakeConfigSha256, cmakeVersionConfigSha256, nativeCoreSbomSha256] = await Promise.all([
		sha256(library), sha256(header),
		sha256(join(sdk, cmakePackage, 'YamPdfConfig.cmake')),
		sha256(join(sdk, cmakePackage, 'YamPdfConfigVersion.cmake')), sha256(sbomPath),
	]);
	const nativeCoreDependencyCount = verifyNativeCoreSbom(readFileSync(sbomPath, 'utf8'), {
		version, target: 'x86_64-unknown-linux-gnu', librarySha256,
	});
	identity = { librarySha256, headerSha256, cmakeConfigSha256, cmakeVersionConfigSha256, nativeCoreSbomSha256, nativeCoreDependencyCount };
	if (archiveIdentity) {
		const engineHelper = 'yampdf-engine';
		copyFileSync(join(packageRoot, engineHelper), join(sdk, engineHelper));
		const pin = JSON.parse(inToolbox([`./sdk/${engineHelper}`, 'pin']));
		if (pin.version !== verification.version || pin.sha256 !== browser.sha256 || pin.url !== browser.url) {
			throw new Error('The packaged engine helper does not report the verified browser pin');
		}
		const runtimePins: Record<string, string> = {};
		for (const file of ['chrome-headless-shell.json', 'dart-sass.json']) {
			const path = `core/toolchain/${file}`;
			const digest = await sha256(join(packageRoot, path));
			if (digest !== await sha256(join(repository, 'product/yampdf/core', path.slice('core/'.length)))) {
				throw new Error(`The packaged ${file} differs from the qualification source`);
			}
			runtimePins[path] = digest;
		}
		archiveEvidence = {
			source: archiveIdentity.source, abiVersion: archiveIdentity.abiVersion,
			manifestSha256: await sha256(manifestPath), engineHelperSha256: await sha256(join(sdk, engineHelper)), runtimePins,
		};
	}
	cmakeVersion = inToolbox(['cmake', '--version']).split('\n')[0]!;
	const rejectedVersion = spawnSync(docker, toolbox(configure('C', 'wrong-version', '9999.0.0')),
		{ encoding: 'utf8', timeout: 60_000 });
	if (rejectedVersion.status !== 1 || !rejectedVersion.stderr?.includes('requested version "9999.0.0"')) {
		throw new Error('CMake did not reject the requested wrong SDK version');
	}

	for (const { compiler, language, standard, directory } of [
		{ compiler: 'cc', language: 'C', standard: 'c99', directory: 'c' },
		{ compiler: 'c++', language: 'CXX', standard: 'c++11', directory: 'cpp' },
	]) {
		const compilerVersion = inToolbox([compiler, '--version']).split('\n')[0];
		inToolbox(configure(language, directory, version));
		inToolbox(['cmake', '--build', directory]);
		const workdir = `/proof/${directory}`;
		const command = ['./render', version];
		const emptyCacheScope = `native-sdk-${randomUUID()}`;
		const missingEngine = spawnSync(docker, toolbox(command, workdir, emptyCacheScope), { encoding: 'utf8', timeout: 60_000 });
		if (missingEngine.status !== 1 || !missingEngine.stderr?.includes('"code":"ENGINE_UNAVAILABLE"')) {
			throw new Error(`${language}: disconnected empty cache did not return ENGINE_UNAVAILABLE`);
		}
		await observeScopedEngineExit(emptyCacheScope);
		const invocations = [];
		for (const { phase, engineSource, args, mount } of [
			{ phase: 'cold', engineSource: 'explicit', args: [...command, `/engine/${browser.archiveRoot}/${basename(engine)}`], mount: '/engine' },
			{ phase: 'warm', engineSource: 'verified-user-cache', args: command, mount: `/proof/${engineCachePath}` },
		]) {
			const scope = `native-sdk-${randomUUID()}`;
			const start = performance.now();
			execFileSync(docker, toolbox(args, workdir, scope, mount),
				{ encoding: 'utf8', timeout: 60_000 });
			const launchToExitMs = Math.round(performance.now() - start);
			const postContainerEngineExit = await observeScopedEngineExit(scope);
			const documents = [];
			for (const [file, pages] of [['render.pdf', 1], ['repeat.pdf', 2]] as const) {
				const relative = `${directory}/${file}`;
				const path = join(root, relative);
				inToolbox(['qpdf', '--check', relative]);
				const pdf = qpdfInspect(path, root);
				const pageText = inToolbox(['pdftotext', '-layout', relative, '-']).split('\f').filter((page) => page.trim());
				if (pdf.pages !== pages || pdf.encrypted || !pdf.boxesMm.every(({ w, h }) => Math.abs(w - 148) < 1 && Math.abs(h - 210) < 1)
					|| pageText.length !== pages || !pageText.every((page) => page.includes(marker))) {
					throw new Error(`${language} ${phase}: ${file} failed the independent PDF checks`);
				}
				documents.push({ file, sha256: await sha256(path), pages, geometry: 'A5', text: marker });
			}
			invocations.push({ phase, engineSource, launchToExitMs, postContainerEngineExit, documents });
		}
		consumers.push({ language, standard, compilerVersion, invalidJobRejected: true, emptyOfflineCacheError: 'ENGINE_UNAVAILABLE', invocations });
	}
} finally {
	rmSync(root, { recursive: true, force: true });
}

writeFileSync(output, JSON.stringify({
	schemaVersion: 2, kind: 'native-sdk-private-consumer', target, version,
	...identity, ...(archiveEvidence ? { archiveEvidence } : {}), cmakeVersion, toolboxImage, cmakeLink: 'YamPdf::YamPdf', buildNetwork: 'none', incompatibleVersionRejected: true,
	engineVersion: verification.version, engineArchiveSha256: verification.sha256, engineSha256, engineActivationSha256,
	enginePolicy: 'offline', consumerNetwork: 'none', consumerIsolation: 'docker',
	oracle: 'qpdf+pdftotext', consumers, scratchRemoved: !existsSync(root),
}, null, 2) + '\n');
