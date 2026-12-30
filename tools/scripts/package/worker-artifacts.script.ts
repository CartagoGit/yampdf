import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { chmod, copyFile, lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { nativePlatformTargets } from '../../../libs/native/platform-package.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { workerAssetFilename, type WorkerAsset } from '../../../libs/native/worker-assets.service.ts';
import { CONTRACT_VERSION, CORE_VERSION } from '../../../product/yampdf/bindings/ts/src/version.constant.ts';
import { parseFrames } from '../../../product/yampdf/bindings/ts/src/worker-frame.service.ts';
import { git, ROOT } from '../release/engine/git.helper.ts';
import { nativeNoticeMembers, readLockedCargoGraph, stageNativeNoticeMembers } from './native-notices.service.ts';

const core = productPaths(ROOT).core;
const cargoManifest = join(core, 'Cargo.toml');
const maximumWorkerBytes = 64 * 1024 * 1024;
const maximumGlibcMinor = 35;
const proofName = 'receipt.json';

function targetMatrix() {
	return nativePlatformTargets().map(({ id: target, npmOs, cpu, libc, binaryFilename }) => {
		const rustArch = cpu === 'x64' ? 'x86_64' : 'aarch64';
		const runner = npmOs === 'linux' ? (cpu === 'x64' ? 'ubuntu-22.04' : 'ubuntu-22.04-arm')
			: npmOs === 'darwin' ? (cpu === 'x64' ? 'macos-15-intel' : 'macos-15')
				: (cpu === 'x64' ? 'windows-2025' : 'windows-11-arm');
		const triple = npmOs === 'linux' ? `${rustArch}-unknown-linux-${libc === 'musl' ? 'musl' : 'gnu'}`
			: npmOs === 'darwin' ? `${rustArch}-apple-darwin` : `${rustArch}-pc-windows-msvc`;
		return { target, npmOs, cpu, libc, runner, triple, binaryFilename };
	});
}

type BuildTarget = ReturnType<typeof targetMatrix>[number];

async function fingerprint(file: string, limit = Infinity) {
	const metadata = await lstat(file);
	if (!metadata.isFile() || metadata.size < 1 || metadata.size > limit) throw new Error(`Invalid file: ${file}`);
	const digest = createHash('sha256');
	let bytes = 0;
	for await (const chunk of createReadStream(file)) {
		bytes += chunk.length;
		if (bytes > metadata.size) throw new Error(`File changed while being verified: ${file}`);
		digest.update(chunk);
	}
	if (bytes !== metadata.size) throw new Error(`File changed while being verified: ${file}`);
	return { bytes, sha256: digest.digest('hex') };
}

function linuxLinkage(binary: string, libc: BuildTarget['libc']): string | undefined {
	if (!libc) return undefined;
	if (libc === 'musl') {
		const linkage = execFileSync('readelf', ['--program-headers', '--dynamic', binary], { encoding: 'utf8' });
		if (/\b(?:INTERP|NEEDED)\b/u.test(linkage)) throw new Error('The musl worker must be statically linked');
		return 'musl-static';
	}
	const versions = execFileSync('readelf', ['--version-info', binary], { encoding: 'utf8' });
	const minors = [...versions.matchAll(/\bGLIBC_(\d+)\.(\d+)/gu)].map(([, major, minor]) => major === '2' ? Number(minor) : Infinity);
	const required = Math.max(...minors);
	if (!Number.isFinite(required) || required > maximumGlibcMinor) {
		throw new Error(`${basename(binary)} must target glibc 2.${maximumGlibcMinor} or earlier`);
	}
	return `glibc-2.${required}`;
}

async function prove(targetId: string, binary: string, output: string) {
	const target = targetMatrix().find(({ target }) => target === targetId);
	if (!target || target.npmOs !== process.platform || target.cpu !== process.arch) {
		throw new Error(`Expected native ${targetId}, got ${process.platform}/${process.arch}`);
	}
	const fixture = join(core, 'tests/fixtures/signatures/certification.pdf');
	const input = JSON.stringify({ contractVersion: CONTRACT_VERSION, operation: 'inspect', inputs: [fixture] }) + '\n';
	const response = execFileSync(binary, [], { input, timeout: 30_000, maxBuffer: 1024 * 1024, windowsHide: true });
	const [inspection] = parseFrames(response, 1) as [{ pages?: number }];
	if (inspection?.pages !== 1) throw new Error(`The ${targetId} worker did not inspect the one-page fixture`);
	const linkage = linuxLinkage(binary, target.libc);
	const filename = workerAssetFilename(targetId);
	await mkdir(output);
	const destination = join(output, filename);
	await copyFile(binary, destination);
	if (process.platform !== 'win32') await chmod(destination, 0o755);
	const measured = await fingerprint(destination, maximumWorkerBytes);
	const receipt = {
		target: targetId,
		filename,
		...measured,
		revision: git(['rev-parse', 'HEAD']).trim(),
		coreVersion: CORE_VERSION,
		triple: target.triple,
		rustc: execFileSync('rustc', ['--version'], { encoding: 'utf8' }).trim(),
		inspectionPages: inspection.pages,
		...(linkage && { linkage }),
	};
	await writeFile(join(output, proofName), JSON.stringify(receipt, null, 2) + '\n');
}

async function assemble(releaseTag: string, inputRoot: string, output: string) {
	if (existsSync(output)) throw new Error('Choose a new worker artifact directory');
	const revision = git(['rev-parse', 'HEAD']).trim();
	const targets = targetMatrix();
	const directories = await readdir(inputRoot);
	if (directories.length !== targets.length || targets.some(({ target }) => !directories.includes(`worker-${target}`))) {
		throw new Error('The input must contain one Actions artifact for each native worker target');
	}
	const inputs = await Promise.all(targets.map(async ({ target, triple, libc }) => {
		const artifact = join(inputRoot, `worker-${target}`);
		const filename = workerAssetFilename(target);
		const path = join(artifact, filename);
		const measurement = await fingerprint(path, maximumWorkerBytes);
		const receiptPath = join(artifact, proofName);
		await fingerprint(receiptPath, 64 * 1024);
		const receipt = JSON.parse(await readFile(receiptPath, 'utf8')) as WorkerAsset & {
			revision?: string; coreVersion?: string; triple?: string; rustc?: string; inspectionPages?: number; linkage?: string;
		};
		const glibcMinor = receipt.linkage?.match(/^glibc-2\.(\d+)$/u)?.[1];
		if (receipt.target !== target || receipt.filename !== filename || receipt.revision !== revision || receipt.coreVersion !== CORE_VERSION
			|| receipt.triple !== triple || receipt.inspectionPages !== 1 || !receipt.rustc?.startsWith('rustc ')
			|| receipt.bytes !== measurement.bytes || receipt.sha256 !== measurement.sha256
			|| (libc === 'glibc' && (glibcMinor === undefined || Number(glibcMinor) > maximumGlibcMinor))
			|| (libc === 'musl' && receipt.linkage !== 'musl-static')) {
			throw new Error(`Native proof does not match the exact worker for ${target}`);
		}
		return { receipt, asset: { target, filename, ...measurement, path } };
	}));
	const staging = await mkdtemp(join(dirname(output), '.worker-artifacts-'));
	try {
		const input = join(staging, 'assets.json');
		const bundle = join(staging, 'bundle');
		await writeFile(input, JSON.stringify({
			schemaVersion: 1, releaseTag, revision, coreVersion: CORE_VERSION, assets: inputs.map(({ asset }) => asset),
		}));
		execFileSync(process.execPath, [join(import.meta.dirname, 'worker-assets.script.ts'), input, bundle], { stdio: 'inherit' });
		await writeFile(join(bundle, 'worker-builds.json'), JSON.stringify(inputs.map(({ receipt }) => receipt), null, 2) + '\n');
		const notices = join(staging, 'worker-notices');
		await mkdir(notices);
		await copyFile(join(ROOT, 'LICENSE'), join(notices, 'LICENSE'));
		for (const { target, triple } of targets) {
			stageNativeNoticeMembers(join(notices, target), nativeNoticeMembers(cargoManifest, readLockedCargoGraph(cargoManifest, triple)));
		}
		execFileSync('tar', ['-czf', join(bundle, 'worker-notices.tar.gz'), '-C', staging, 'worker-notices']);
		const hashes = await Promise.all((await readdir(bundle)).sort().map(async (name) => {
			const { sha256 } = await fingerprint(join(bundle, name));
			return `${sha256}  ${name}\n`;
		}));
		await writeFile(join(bundle, 'SHA256SUMS'), hashes.join(''));
		await rename(bundle, output);
	} finally {
		await rm(staging, { recursive: true, force: true });
	}
}

const [command, ...args] = process.argv.slice(2);
if (command === 'matrix' && args.length === 0) {
	const firstLanes = ['macos-x64', 'linux-x64-glibc'];
	const priority = ({ target }: BuildTarget) => {
		const index = firstLanes.indexOf(target);
		return index < 0 ? firstLanes.length : index;
	};
	console.log(JSON.stringify({ include: targetMatrix().sort((left, right) => priority(left) - priority(right)) }));
} else if (command === 'check-sdk-linkage' && args.length === 1) {
	for (const file of ['libyampdf.so', 'yampdf-engine']) {
		console.log(`${file}: ${linuxLinkage(resolve(args[0]!, file), 'glibc')}`);
	}
} else if (command === 'prove' && args.length === 3) {
	await prove(args[0]!, resolve(args[1]!), resolve(args[2]!));
} else if (command === 'assemble' && args.length === 3) {
	await assemble(args[0]!, resolve(args[1]!), resolve(args[2]!));
} else {
	console.log('Usage: worker-artifacts.script.ts matrix | check-sdk-linkage DIRECTORY | prove TARGET BINARY NEW_OUTPUT | assemble TAG INPUT_DIRECTORY NEW_OUTPUT');
	if (command !== '--help') process.exitCode = 1;
}
