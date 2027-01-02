/** Verify local packaging receipts without permitting registry publication. */
import { createHash } from 'node:crypto';
import { buildDeterministicPythonArchives, checkPythonArchives } from './python-archive-builder.service.ts';
import { execFileSync } from 'node:child_process';
import { constants, createReadStream } from 'node:fs';
import { chmod, copyFile, cp, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { buildMergeBytesExample } from '../../../libs/capabilities/sdk-source.registry.ts';
import { parseJavaToolchainPin } from '../../../libs/native/java-toolchain.helper.ts';
import { mavenRepositoryPath, parseMavenPackage, parseMavenPomCoordinates, YAMPDF_MAVEN_ARTIFACT } from '../../../libs/native/maven-coordinates.helper.ts';
import { nativePlatformTargets, nativeTargetForCurrentRuntime } from '../../../libs/native/platform-package.service.ts';
import { productPaths } from '../../../libs/native/product-path.helper.ts';
import { CONTRACT_VERSION } from '../../../product/yampdf/bindings/ts/src/version.constant.ts';
import { parseFrames } from '../../../product/yampdf/bindings/ts/src/worker-frame.service.ts';
import { git, readFile as readSourceFile, ROOT } from '../release/engine/git.helper.ts';
import { loadRegistryAt } from '../release/engine/registry.helper.ts';
import { formatManifestVersion, parseVersion } from '../release/engine/version.helper.ts';
import { hasPackageSourceLink, projectPackageReadme, projectPythonPackageManifest, verifyPythonPackageMetadata } from './package-source-link.service.ts';
import { npmReadmePath, verifyNpmReadme } from './npm-package-readme.service.ts';
import { fingerprintPreviewWorkerBuild } from './preview-sdk-proof-gate.service.ts';
import { npmCoreVersionAt, verifyNpmWorkerFile, verifyNpmWorkerManifestIdentity } from './npm-worker-input.service.ts';
import { parseWorkerAssetManifest, verifyWorkerBuildReceipts, type WorkerAsset } from '../../../libs/native/worker-assets.service.ts';
import catalog from '../../../releases/components.json';
import distribution from '../../../releases/distribution.json';
import support from '../../../docs/planning/support-matrix.json';
import { githubReleaseRevisionPattern, releaseAssetChecksum, releaseAssetSizeLimit } from './release-asset-plan.service.ts';
import { cacheLockPath, isOwnedRepositoryCache, markRepositoryCache } from '../cache/repository-cache.service.ts';
import { compactReleaseCandidates } from '../cache/release-candidate-cache.service.ts';

interface CandidateIdentity {
	readonly component: string;
	readonly commit: string;
	readonly version: string;
}

interface CandidateArchive {
	readonly file: string;
	readonly bytes: number;
	readonly sha256: string;
}

interface ConsumerReceipt {
	readonly platform: string;
	readonly runtimes?: readonly string[];
	readonly archives: readonly string[];
	readonly runtimeArchives?: readonly RuntimeArchiveProof[];
	readonly pythonWorker?: PythonWorkerProof;
	readonly previewWorker?: PreviewWorkerProof;
}

interface NativeWorkerProof {
	readonly manifestSha256: string;
	readonly workerSha256: string;
	readonly workerBytes: number;
}

interface PythonWorkerProof extends NativeWorkerProof {
	readonly pythonVersion: string;
}

interface PreviewWorkerProof extends NativeWorkerProof {
	readonly releaseTag: string;
}

interface RuntimeArchiveProof {
	readonly runtime: string;
	readonly archives: readonly string[];
	readonly goModuleInfo?: GoModuleInfoProof;
}

interface GoModuleInfoProof {
	readonly version: string;
	readonly time: string;
	readonly servedSha256: string;
	readonly storedSha256: string;
}

interface CandidateReceipt extends CandidateIdentity {
	readonly schemaVersion: 1;
	readonly artifacts: readonly CandidateArchive[];
	readonly consumers: readonly ConsumerReceipt[];
}

interface CandidateFormat {
	readonly format: string;
	readonly plannedRegistry?: string;
}

const sha256Pattern = /^[a-f0-9]{64}$/u;
const commitPattern = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;
const receiptByteLimit = 64 * 1024;
const entryLimit = 64;
const mavenRehearsalKey = 'rehearsal-signing-key.gpg';
const mavenChecksumAlgorithms = ['md5', 'sha1'] as const;
const compatibilityToolchains = '/opt/yampdf/toolchains';
const goConsumers = [join(compatibilityToolchains, 'go-legacy/bin/go'), 'go'];
const goPayloadArchiveFields = ['GoMod', 'Zip'] as const;
const goArchiveFields = ['Info', ...goPayloadArchiveFields] as const;
const dotnetConsumers = [
	{ command: join(compatibilityToolchains, 'dotnet-legacy/dotnet'), framework: 'net8.0' },
	{ command: 'dotnet', framework: 'net10.0' },
	{ command: join(compatibilityToolchains, 'dotnet-current/dotnet'), framework: 'net11.0' },
];
const expectedConsumerRuntimes = new Map([
	['go', support.runtimeVersions.go.tested.map((version) => `go${version}`)],
	['dotnet', support.runtimeVersions.dotnet.tested.map((version) => `.NET ${version}`)],
]);

interface NpmSmokeReceipt {
	readonly result: string;
	readonly platform: string;
	readonly consumerRemoved: boolean;
	readonly noWorkerProcessRemained: boolean;
	readonly archives: {
		readonly sdk: { path: string; sha256: string };
	};
}

function record(value: unknown): Record<string, unknown> {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Invalid registry receipt record');
	return value as Record<string, unknown>;
}

function stringField(object: Record<string, unknown>, key: string): string {
	const value = object[key];
	if (typeof value !== 'string' || value.length === 0) throw new Error(`Invalid registry receipt field ${key}`);
	return value;
}

function entries(value: unknown): readonly unknown[] {
	if (!Array.isArray(value) || value.length === 0 || value.length > entryLimit) {
		throw new Error('Missing or excessive registry receipt entries');
	}
	return value;
}

async function readRegistryReceipt(path: string): Promise<unknown> {
	const file = Bun.file(path);
	if (file.size > receiptByteLimit) throw new Error('Registry receipt exceeds byte limit');
	return file.json();
}

async function hashFile(path: string): Promise<string> {
	const digest = createHash('sha256');
	for await (const chunk of createReadStream(path)) digest.update(chunk);
	return digest.digest('hex');
}

function parseConsumerArchives(value: unknown, platform: string): readonly string[] {
	return entries(value).map((digest) => {
		if (typeof digest !== 'string' || !sha256Pattern.test(digest)) {
			throw new Error(`Invalid consumer archive digest for ${platform}`);
		}
		return digest;
	});
}

function parseGoModuleInfoProof(value: unknown): GoModuleInfoProof {
	const proof = record(value);
	const servedSha256 = stringField(proof, 'servedSha256');
	const storedSha256 = stringField(proof, 'storedSha256');
	if (!sha256Pattern.test(servedSha256) || !sha256Pattern.test(storedSha256)) throw new Error('Invalid Go module info digest');
	return { version: stringField(proof, 'version'), time: stringField(proof, 'time'), servedSha256, storedSha256 };
}

async function readGoModuleInfo(path: string) {
	const file = Bun.file(path);
	if (file.size > receiptByteLimit) throw new Error('Go module info exceeds byte limit');
	const bytes = Buffer.from(await file.arrayBuffer());
	const content = record(JSON.parse(bytes.toString('utf8')));
	const time = stringField(content, 'Time');
	if (!Number.isFinite(Date.parse(time))) throw new Error('Go module info has an invalid time');
	return { content, version: stringField(content, 'Version'), time, sha256: createHash('sha256').update(bytes).digest('hex') };
}

function parseNativeWorkerProof(proof: Record<string, unknown>, context: string): NativeWorkerProof {
	const manifestSha256 = stringField(proof, 'manifestSha256');
	const workerSha256 = stringField(proof, 'workerSha256');
	const workerBytes = proof.workerBytes;
	if (!sha256Pattern.test(manifestSha256) || !sha256Pattern.test(workerSha256)
		|| typeof workerBytes !== 'number' || !Number.isSafeInteger(workerBytes) || workerBytes < 1) {
		throw new Error(`Invalid ${context} worker consumer evidence`);
	}
	return { manifestSha256, workerSha256, workerBytes };
}

function parsePythonWorkerProof(value: unknown): PythonWorkerProof {
	const proof = record(value);
	const pythonVersion = stringField(proof, 'pythonVersion');
	if (!/^3\.[0-9]+\.[0-9]+$/u.test(pythonVersion)) throw new Error('Invalid Python worker consumer evidence');
	return { ...parseNativeWorkerProof(proof, 'Python'), pythonVersion };
}

function parsePreviewWorkerProof(value: unknown): PreviewWorkerProof {
	const proof = record(value);
	return { ...parseNativeWorkerProof(proof, 'packaged Preview'), releaseTag: stringField(proof, 'releaseTag') };
}

const previewExactWorkerPlatform = 'linux-x64-glibc';

function supportsPreviewExactWorker(component: string): boolean {
	return component === 'php' || component === 'dotnet';
}

export function parseReceipt(value: unknown): CandidateReceipt {
	const receipt = record(value);
	if (receipt.schemaVersion !== 1) throw new Error('Unsupported registry receipt version');
	return {
		schemaVersion: 1,
		component: stringField(receipt, 'component'),
		commit: stringField(receipt, 'commit'),
		version: stringField(receipt, 'version'),
		artifacts: entries(receipt.artifacts).map((value) => {
			const archive = record(value);
			const bytes = archive.bytes;
			const sha256 = stringField(archive, 'sha256');
			if (typeof bytes !== 'number' || !Number.isSafeInteger(bytes) || bytes <= 0 || !sha256Pattern.test(sha256)) {
				throw new Error('Invalid registry archive size or SHA-256');
			}
			return { file: stringField(archive, 'file'), bytes, sha256 };
		}),
		consumers: entries(receipt.consumers).map((value) => {
			const consumer = record(value);
			const platform = stringField(consumer, 'platform');
			const archives = parseConsumerArchives(consumer.archives, platform);
			const runtimes = consumer.runtimes === undefined ? undefined : entries(consumer.runtimes).map((runtime) => {
				if (typeof runtime !== 'string' || runtime.trim().length === 0) throw new Error(`Invalid consumer runtime for ${platform}`);
				return runtime;
			});
			const runtimeArchives = consumer.runtimeArchives === undefined ? undefined : entries(consumer.runtimeArchives).map((item) => {
				const measurement = record(item);
				return {
					runtime: stringField(measurement, 'runtime'),
					archives: parseConsumerArchives(measurement.archives, platform),
					...(measurement.goModuleInfo === undefined ? {} : { goModuleInfo: parseGoModuleInfoProof(measurement.goModuleInfo) }),
				};
			});
			return {
				platform, archives, ...(runtimes && { runtimes }), ...(runtimeArchives && { runtimeArchives }),
				...(consumer.pythonWorker === undefined ? {} : { pythonWorker: parsePythonWorkerProof(consumer.pythonWorker) }),
				...(consumer.previewWorker === undefined ? {} : { previewWorker: parsePreviewWorkerProof(consumer.previewWorker) }),
			};
		}),
	};
}

async function archivePath(root: string, file: string): Promise<string> {
	if (isAbsolute(file) || file.split(/[\\/]/u).includes('..')) throw new Error('Registry archive path leaves the candidate directory');
	const path = await realpath(resolve(root, file));
	const inside = relative(root, path);
	if (inside === '' || inside === '..' || inside.startsWith(`..${sep}`) || isAbsolute(inside)) {
		throw new Error('Registry archive path leaves the candidate directory');
	}
	return path;
}

/** Check the candidate bytes, clean consumer proof, and any registry-specific bundle. */
export async function verifyRegistryReceipt(
	directory: string,
	expected: CandidateIdentity,
	value: unknown,
	requiredPlatforms: readonly string[] = [],
): Promise<CandidateReceipt> {
	const receipt = parseReceipt(value);
	if (receipt.component !== expected.component || receipt.commit !== expected.commit || receipt.version !== expected.version) {
		throw new Error(`Registry candidate identity mismatch for ${expected.component}`);
	}
	const root = await realpath(directory);
	const knownPaths = new Set<string>();
	const knownDigests = new Set<string>();
	for (const archive of receipt.artifacts) {
		const path = await archivePath(root, archive.file);
		if (knownPaths.has(path) || knownDigests.has(archive.sha256)) throw new Error('Duplicate registry archive');
		const info = await stat(path);
		if (!info.isFile() || info.size !== archive.bytes) throw new Error(`Registry archive size mismatch for ${archive.file}`);
		if (await hashFile(path) !== archive.sha256) throw new Error(`Registry archive hash mismatch for ${archive.file}`);
		knownPaths.add(path);
		knownDigests.add(archive.sha256);
	}

	const consumerArtifacts = expected.component === 'java'
		? new Set(mavenBundleFiles(expected.version).consumerFiles)
		: new Set(receipt.artifacts.map(({ file }) => file));
	const requiredDigests = new Set(receipt.artifacts.filter(({ file }) => consumerArtifacts.has(file)).map(({ sha256 }) => sha256));
	const runtimeDigests = new Set(requiredDigests);
	let servedGoInfo: Awaited<ReturnType<typeof readGoModuleInfo>> | undefined;
	if (expected.component === 'go' && receipt.consumers.some(({ runtimeArchives }) => runtimeArchives !== undefined)) {
		const info = receipt.artifacts.find(({ file }) => file === `v${expected.version}.info`);
		if (!info) throw new Error('Go runtime evidence requires staged module info');
		servedGoInfo = await readGoModuleInfo(await archivePath(root, info.file));
		if (servedGoInfo.version !== `v${expected.version}` || servedGoInfo.sha256 !== info.sha256) {
			throw new Error('Staged Go module info does not match the candidate version and digest');
		}
		runtimeDigests.delete(info.sha256);
	}
	const expectedRuntimes = expectedConsumerRuntimes.get(expected.component);
	const coveredArchives = new Set<string>();
	const coveredPlatforms = new Set<string>();
	for (const consumer of receipt.consumers) {
		if (consumer.previewWorker && (!supportsPreviewExactWorker(expected.component) || consumer.platform !== previewExactWorkerPlatform)) {
			throw new Error('Unexpected packaged Preview worker consumer evidence');
		}
		if (coveredPlatforms.has(consumer.platform)) throw new Error(`Duplicate consumer platform ${consumer.platform}`);
		for (const digest of consumer.archives) {
			if (!knownDigests.has(digest)) throw new Error(`Consumer ${consumer.platform} used an unlisted archive`);
			if (!requiredDigests.has(digest)) throw new Error(`Consumer ${consumer.platform} claimed a bundle-only artifact`);
			coveredArchives.add(digest);
		}
		if (expectedRuntimes && (consumer.runtimes?.length !== expectedRuntimes.length
			|| !expectedRuntimes.every((runtime) => consumer.runtimes?.includes(runtime))
			|| new Set(consumer.archives).size !== consumerArtifacts.size)) {
			throw new Error(`Missing expected runtime proofs for every ${expected.component} archive on ${consumer.platform}`);
		}
		if (consumer.runtimeArchives) {
			const measured = new Set(consumer.runtimeArchives.map(({ runtime }) => runtime));
			const runtimes = consumer.runtimes ?? [];
			if (measured.size !== consumer.runtimeArchives.length || measured.size !== runtimes.length
				|| ![...measured].every((runtime) => runtimes.includes(runtime))) {
				throw new Error(`Missing or duplicate runtime archive measurements for ${consumer.platform}`);
			}
			for (const { runtime, archives, goModuleInfo } of consumer.runtimeArchives) {
				if (archives.length !== runtimeDigests.size || new Set(archives).size !== runtimeDigests.size
					|| !archives.every((digest) => runtimeDigests.has(digest))) {
					throw new Error(`Archive digest mismatch for consumer runtime ${runtime}`);
				}
				if (servedGoInfo && (goModuleInfo?.servedSha256 !== servedGoInfo.sha256 || goModuleInfo.version !== servedGoInfo.version
					|| goModuleInfo.time !== servedGoInfo.time)) {
					throw new Error(`Go module info proof mismatch for consumer runtime ${runtime}`);
				}
				if (!servedGoInfo && goModuleInfo) throw new Error(`Unexpected Go module info proof for ${expected.component}`);
			}
		}
		coveredPlatforms.add(consumer.platform);
	}
	for (const platform of requiredPlatforms) {
		if (!coveredPlatforms.has(platform)) throw new Error(`Missing consumer proof for ${platform}`);
	}
	if (coveredArchives.size !== consumerArtifacts.size) throw new Error('Missing consumer proof for one or more registry archives');
	if (expected.component === 'java') await verifyMavenBundle(root, expected, receipt.artifacts);
	if (expected.component === 'core' || expected.component === 'python') await verifySourcePackageDocumentation(root, receipt, expected.component);
	if (receipt.consumers.some(({ pythonWorker }) => pythonWorker)) await verifyPythonWorkerReceipt(root, receipt);
	return receipt;
}

async function prepareNpmReceipt(base: string, identity: CandidateIdentity): Promise<CandidateReceipt> {
	const destination = join(base, identity.component);
	const receiptPath = join(destination, 'receipt.json');
	if (await Bun.file(receiptPath).exists()) {
		return readVerifiedReceipt(destination, identity);
	}
	if (git(['status', '--porcelain', '--untracked-files=no'], ROOT)) throw new Error('Prepare npm archives from a clean source revision');
	if (!process.env.YAMPDF_RELEASE_WORKER_DIR) {
		throw new Error('Set YAMPDF_RELEASE_WORKER_DIR to the verified worker assets for the exact GitHub project release');
	}
	await mkdir(base, { recursive: true });
	const cache = await mkdtemp(join(base, '.npm-cache-'));
	let proof: NpmSmokeReceipt;
	try {
		proof = JSON.parse(execFileSync(process.execPath, [
			join(ROOT, 'tools/scripts/package/npm-native-smoke.script.ts'), '--retain-archives',
		], {
			cwd: ROOT, encoding: 'utf8', timeout: 600_000, maxBuffer: 1024 * 1024,
			env: { ...process.env, npm_config_cache: cache, npm_config_userconfig: join(cache, 'npmrc') },
		})) as NpmSmokeReceipt;
	} finally {
		await rm(cache, { recursive: true, force: true });
	}
	if (proof.result !== 'passed' || !proof.consumerRemoved || !proof.noWorkerProcessRemained) {
		throw new Error('The offline npm consumer did not complete successfully');
	}
	const packed = [proof.archives.sdk];
	const packedDirectory = dirname(packed[0]!.path);
	const packRoot = join(ROOT, '.cache/yampdf');
	if (dirname(packedDirectory) !== packRoot || !basename(packedDirectory).startsWith('npm-native-packs-')
		|| packed.some(({ path }) => dirname(path) !== packedDirectory)) {
		throw new Error('Expected npm smoke tarballs in their local packaging directory');
	}
	const staged = await mkdtemp(join(base, '.npm-'));
	try {
		const license = await readFile(join(ROOT, 'LICENSE'));
		const artifacts: CandidateArchive[] = [];
		for (const { path, sha256 } of packed) {
			const archivedLicense = execFileSync('tar', ['-xOf', path, 'package/LICENSE'], { maxBuffer: receiptByteLimit });
			if (!archivedLicense.equals(license)) throw new Error(`The archive ${basename(path)} does not carry the canonical license`);
			const file = basename(path);
			await copyFile(path, join(staged, file));
			artifacts.push({ file, sha256, bytes: (await stat(join(staged, file))).size });
		}
		const manifest = JSON.parse(execFileSync('tar', ['-xOf', packed[0]!.path, 'package/package.json'], { encoding: 'utf8', maxBuffer: receiptByteLimit })) as { version?: string };
		if (manifest.version !== identity.version) throw new Error('The npm archive version does not match the release ledger');
		const receipt = await verifyRegistryReceipt(staged, identity, {
			schemaVersion: 1,
			...identity,
			artifacts,
			consumers: [{ platform: proof.platform, archives: artifacts.map(({ sha256 }) => sha256) }],
		});
		await verifyNativeNpmReceipt(staged, receipt);
		await writeFile(join(staged, 'receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`);
		await rename(staged, destination);
		return receipt;
	} finally {
		await rm(staged, { recursive: true, force: true });
		await rm(packedDirectory, { recursive: true, force: true });
	}
}

async function verifyNativeNpmReceipt(directory: string, receipt: CandidateReceipt): Promise<void> {
	if (receipt.artifacts.length !== 1 || receipt.artifacts[0]?.file !== `yampdf-${receipt.version}.tgz`) {
		throw new Error('Expected exactly one yampdf npm registry archive');
	}
	const archive = await archivePath(directory, receipt.artifacts[0]!.file);
	const readMember = (name: string) => execFileSync('tar', ['-xOf', archive, `package/${name}`], { maxBuffer: receiptByteLimit });
	const sdk = JSON.parse(readMember('package.json').toString('utf8')) as {
		name?: string;
		version?: string;
		private?: boolean;
		optionalDependencies?: Record<string, string>;
	};
	if (sdk.name !== 'yampdf' || sdk.version !== receipt.version || sdk.private
		|| nativePlatformTargets().some(({ packageName }) => Object.hasOwn(sdk.optionalDependencies ?? {}, packageName))) {
		throw new Error('The npm registry archive must contain the single public yampdf package');
	}
	if (!readMember('LICENSE').equals(await readFile(join(ROOT, 'LICENSE')))) throw new Error('The npm archive lacks the canonical license');
	verifyNpmReadme(readSourceFile(receipt.commit, npmReadmePath), receipt.commit, () => readMember('README.md').toString('utf8'));
	const manifest = parseWorkerAssetManifest(JSON.parse(readMember('dist/worker-assets.json').toString('utf8')));
	verifyNpmWorkerManifestIdentity(manifest, receipt.commit, npmCoreVersionAt(receipt.commit));
}

export async function readVerifiedReceipt(directory: string, identity: CandidateIdentity): Promise<CandidateReceipt> {
	const receipt = await verifyRegistryReceipt(directory, identity, await readRegistryReceipt(join(directory, 'receipt.json')));
	if (identity.component === 'ts') await verifyNativeNpmReceipt(directory, receipt);
	if (identity.component === 'python' && !receipt.consumers[0]?.pythonWorker) {
		throw new Error('The prepared Python candidate has no verified worker consumer evidence');
	}
	return receipt;
}

export async function planRegistryReleaseAssets(
	directory: string,
	expected: CandidateIdentity & { readonly tag: string; readonly promotion: number },
) {
	const provenance = record(await readRegistryReceipt(join(directory, 'provenance.json')));
	const commit = stringField(provenance, 'commit');
	const certifiedCandidate = stringField(provenance, 'certifiedCandidate');
	if (provenance.schemaVersion !== 1 || !githubReleaseRevisionPattern.test(commit) || !githubReleaseRevisionPattern.test(certifiedCandidate)
		|| provenance.component !== expected.component || provenance.version !== expected.version
		|| commit !== expected.commit || provenance.tag !== expected.tag || provenance.pullRequest !== expected.promotion) {
		throw new Error('Registry candidate provenance differs from the requested release');
	}

	const receipt = parseReceipt(await readRegistryReceipt(join(directory, 'receipt.json')));
	const mavenArchives: readonly string[] | undefined = expected.component === 'java'
		? mavenBundleFiles(expected.version).files : undefined;
	const archives = mavenArchives
		? receipt.artifacts.filter(({ file }) => mavenArchives.includes(file)) : receipt.artifacts;
	const names = new Set<string>();
	const assets = archives.flatMap(({ file, bytes, sha256 }) => {
		if (!/^[A-Za-z0-9][A-Za-z0-9._+-]*$/u.test(file)) throw new Error(`Invalid release asset name: ${file}`);
		if (bytes >= releaseAssetSizeLimit) throw new Error('A GitHub Release asset must be under 2 GiB');
		const checksum = releaseAssetChecksum(file, sha256);
		for (const name of [file, checksum.name]) {
			const key = name.toLowerCase();
			if (names.has(key)) throw new Error(`Conflicting release asset name: ${name}`);
			names.add(key);
		}
		return [
			{ kind: 'archive' as const, name: file, bytes, sha256 },
			{ kind: 'checksum' as const, ...checksum },
		];
	});
	await Promise.all(archives.map(async ({ file }) => {
		if (!(await lstat(join(directory, file))).isFile()) {
			throw new Error(`Expected a regular release file: ${file}`);
		}
	}));
	const verified = await verifyRegistryReceipt(directory, expected, receipt);
	if (expected.component === 'ts') await verifyNativeNpmReceipt(directory, verified);
	return { commit, certifiedCandidate, assets, status: 'awaiting-registry-verification' as const };
}

async function verifySourcePackageDocumentation(directory: string, receipt: CandidateReceipt, component: 'core' | 'python'): Promise<void> {
	const { path: sdkPath, packageReadme } = catalog.components[component];
	const authored = readSourceFile(receipt.commit, packageReadme);
	if (!hasPackageSourceLink(authored, sdkPath)) return;
	const projected = projectPackageReadme(authored, sdkPath, receipt.commit);
	const version = component === 'python' ? formatManifestVersion(parseVersion(receipt.version), 'python') : receipt.version;
	const name = `yampdf-${version}`;
	const sourceFile = name + (component === 'python' ? '.tar.gz' : '.crate');
	const readMember = async (file: string, member: string, zip = false) => {
		if (!receipt.artifacts.some(entry => entry.file === file)) throw new Error(`Missing certified package archive ${file}`);
		const archive = await archivePath(directory, file);
		return execFileSync(zip ? 'unzip' : 'tar', zip ? ['-p', archive, member] : ['-xOzf', archive, '--', member],
			{ maxBuffer: receiptByteLimit, timeout: 15_000 }).toString('utf8');
	};
	if (await readMember(sourceFile, `${name}/README.md`) !== projected) {
		throw new Error('Source archive README differs from the exact certified SDK source');
	}
	if (component === 'python') {
		const metadata = await readMember(`${name}-py3-none-any.whl`, `${name}.dist-info/METADATA`, true);
		verifyPythonPackageMetadata(metadata, projected, sdkPath, receipt.commit);
	}
}

const releaseWorkerManifest = 'worker-assets.json';

async function verifyPythonWorkerReceipt(root: string, receipt: CandidateReceipt): Promise<void> {
	const [consumer] = receipt.consumers;
	if (receipt.component !== 'python' || receipt.consumers.length !== 1 || !consumer?.pythonWorker) {
		throw new Error('Expected evidence from one Python registry consumer');
	}
	const wheel = receipt.artifacts.find(({ file }) => file.endsWith('-py3-none-any.whl'));
	const sdist = receipt.artifacts.find(({ file }) => file.endsWith('.tar.gz'));
	if (!wheel || !sdist || receipt.artifacts.length !== 2) throw new Error('Expected a portable wheel and a source distribution');
	const wheelPath = await archivePath(root, wheel.file);
	const sdistPath = await archivePath(root, sdist.file);
	const data = execFileSync('unzip', ['-p', wheelPath, `yampdf/${releaseWorkerManifest}`], { maxBuffer: receiptByteLimit });
	const sourceData = execFileSync('tar', ['--wildcards', '-xOf', sdistPath, `*/src/yampdf/${releaseWorkerManifest}`], { maxBuffer: receiptByteLimit });
	const manifest = parseWorkerAssetManifest(JSON.parse(data.toString('utf8')));
	verifyNpmWorkerManifestIdentity(manifest, receipt.commit, npmCoreVersionAt(receipt.commit));
	const asset = manifest.assets.find(({ target }) => target === consumer.platform);
	const proof = consumer.pythonWorker;
	if (!data.equals(sourceData) || proof.manifestSha256 !== createHash('sha256').update(data).digest('hex')
		|| asset?.bytes !== proof.workerBytes || asset.sha256 !== proof.workerSha256) {
		throw new Error('The Python worker manifest, platform asset and consumer evidence disagree');
	}
}

const pythonConsumer = `
from importlib.metadata import distribution
from pathlib import Path
import hashlib
import json
import os
import platform
import shutil
import sys
import tarfile
import zipfile

version, fixture, root_license, wheel, sdist, official_manifest, official_worker, native_target, worker_cache = sys.argv[1:]
cache = Path(worker_cache)
assert 'YAMPDF_WORKER' not in os.environ and os.environ['PATH'] == ''
assert not cache.exists()
from yampdf import YamPdfError, inspect, merge_bytes
assert 'yampdf.worker_assets' not in sys.modules, 'import loaded worker provisioning'
assert not cache.exists(), 'import touched the worker cache'
package = distribution('yampdf')
assert package.version == version and not package.requires
license_bytes = Path(root_license).read_bytes()
with zipfile.ZipFile(wheel) as archive:
    (license_name,) = [name for name in archive.namelist() if name.endswith('/LICENSE')]
    assert archive.read(license_name) == license_bytes
    assert all(not Path(name).name.startswith('yampdf-worker') for name in archive.namelist())
with tarfile.open(sdist) as archive:
    (license_file,) = [entry for entry in archive.getmembers() if entry.name.endswith('/LICENSE')]
    assert archive.extractfile(license_file).read() == license_bytes
manifest = Path(official_manifest).read_bytes()
assert package.locate_file('yampdf/worker-assets.json').read_bytes() == manifest
try:
    inspect(fixture)
except YamPdfError as error:
    assert error.code == 'ENGINE_UNAVAILABLE' and 'offline cache' in error.message
else:
    raise AssertionError('cold offline wheel unexpectedly found a worker')
assert not cache.exists()
worker = Path(official_worker)
release = json.loads(manifest)
(asset,) = [entry for entry in release['assets'] if entry['target'] == native_target]
assert worker.name == asset['filename']
source = Path(fixture).read_bytes()
provisioned = cache / release['releaseTag'] / asset['sha256'] / asset['filename']
provisioned.parent.mkdir(parents=True)
shutil.copyfile(worker, provisioned)
provisioned.chmod(0o755)
result = Path('consumer.pdf')
result.write_bytes(merge_bytes([source, source]))
assert inspect(str(result))['pages'] == 2 * inspect(fixture)['pages']
assert [entry for entry in cache.rglob('*') if entry.is_file()] == [provisioned]
print(json.dumps({
    'manifestSha256': hashlib.sha256(manifest).hexdigest(),
    'workerSha256': hashlib.sha256(provisioned.read_bytes()).hexdigest(),
    'workerBytes': provisioned.stat().st_size,
    'pythonVersion': platform.python_version(),
}))
`;

function runCandidateCommand(command: string, args: string[], cwd: string, env = process.env): Buffer {
	return execFileSync(command, args, { cwd, env, timeout: 600_000, maxBuffer: 8 * 1024 * 1024 });
}

function mavenBundleFiles(version: string) {
	const name = `${YAMPDF_MAVEN_ARTIFACT}-${version}`;
	const files = [`${name}.jar`, `${name}.pom`, `${name}-sources.jar`, `${name}-javadoc.jar`] as const;
	return { files, consumerFiles: files.slice(0, 2), zip: `${name}-central-rehearsal.zip` };
}

export function mavenBundleLayout(version: string, packageName: string) {
	if (parseMavenPackage(packageName).artifact !== YAMPDF_MAVEN_ARTIFACT) throw new Error('Unexpected YamPdf Maven artifact');
	const coordinate = mavenRepositoryPath(packageName, version);
	const names = mavenBundleFiles(version);
	const entries = names.files.flatMap((file) => ['', '.asc', ...mavenChecksumAlgorithms.map((algorithm) => `.${algorithm}`)]
		.map((suffix) => `${coordinate}/${file}${suffix}`));
	return { ...names, coordinate, entries };
}

export async function prepareMavenBundle(staged: string, scratch: string, version: string, packageName: string): Promise<readonly [string, string]> {
	const { files, coordinate, entries, zip } = mavenBundleLayout(version, packageName);
	const bundle = join(scratch, 'central-bundle');
	const target = join(bundle, coordinate);
	await mkdir(target, { recursive: true });
	const home = await mkdtemp(join(tmpdir(), 'yampdf-pgp-'));
	const pgp = ['--no-options', '--homedir', home, '--batch', '--pinentry-mode', 'loopback', '--passphrase', ''];
	try {
		runCandidateCommand('gpg', [...pgp, '--quick-generate-key', 'YamPdf registry rehearsal <rehearsal@example.invalid>', 'rsa3072', 'sign', '0'], scratch);
		await writeFile(join(staged, mavenRehearsalKey), runCandidateCommand('gpg', [...pgp, '--export'], scratch));
		for (const file of files) {
			const path = join(target, file);
			const content = await readFile(join(staged, file));
			await writeFile(path, content);
			for (const algorithm of mavenChecksumAlgorithms) {
				await writeFile(`${path}.${algorithm}`, createHash(algorithm).update(content).digest('hex'));
			}
			runCandidateCommand('gpg', [...pgp, '--armor', '--detach-sign', '--output', `${path}.asc`, path], scratch);
		}
		runCandidateCommand('jar', ['--create', '--no-manifest', '--file', join(staged, zip), ...entries], bundle);
		return [zip, mavenRehearsalKey];
	} finally {
		try {
			runCandidateCommand('gpgconf', ['--homedir', home, '--kill', 'gpg-agent'], scratch);
		} finally {
			await rm(home, { recursive: true, force: true });
		}
	}
}

async function verifyMavenBundle(root: string, identity: CandidateIdentity, artifacts: readonly CandidateArchive[]): Promise<void> {
	const { version, commit } = identity;
	const names = new Set(artifacts.map(({ file }) => file));
	const { files, zip } = mavenBundleFiles(version);
	const expected = [...files, zip, mavenRehearsalKey];
	if (names.size !== expected.length || expected.some((file) => !names.has(file))) throw new Error('Missing or unexpected Maven Central rehearsal artifacts');
	const pom = parseMavenPomCoordinates(await readFile(await archivePath(root, files[1]), 'utf8'));
	if (pom.version !== version) throw new Error('Maven rehearsal POM version differs from the certified candidate');
	const packageReadme = loadRegistryAt(commit, ROOT)?.components.java?.packageReadme;
	if (packageReadme) {
		const authored = readSourceFile(commit, packageReadme, ROOT);
		const jar = await archivePath(root, files[0]);
		const packed = runCandidateCommand('unzip', ['-p', jar, 'META-INF/README.md'], root);
		if (authored === null || !packed.equals(Buffer.from(authored))) {
			throw new Error('Maven archive README differs from the exact tagged Java SDK');
		}
	}

	const { coordinate, entries } = mavenBundleLayout(version, pom.packageName);
	const bundle = await archivePath(root, zip);
	const keyring = await archivePath(root, mavenRehearsalKey);
	const listed = runCandidateCommand('unzip', ['-Z1', bundle], root).toString().trim().split('\n').sort();
	if (listed.join('\n') !== entries.sort().join('\n')) throw new Error('Unexpected Maven Central bundle layout');
	const home = await mkdtemp(join(tmpdir(), 'yampdf-pgp-verify-'));
	try {
		for (const file of files) {
			const archive = await archivePath(root, file);
			const entry = `${coordinate}/${file}`;
			const readEntry = (suffix = '') => runCandidateCommand('unzip', ['-p', bundle, entry + suffix], root);
			const data = readEntry();
			if (!data.equals(await readFile(archive))) throw new Error(`Maven bundle differs from rehearsed artifact ${file}`);
			for (const algorithm of mavenChecksumAlgorithms) {
				const checksum = createHash(algorithm).update(data).digest('hex');
				if (readEntry(`.${algorithm}`).toString() !== checksum) throw new Error(`Invalid Maven bundle checksum for ${file}`);
			}
			const signature = join(home, 'artifact.asc');
			await writeFile(signature, readEntry('.asc'));
			try {
				runCandidateCommand('gpgv', ['--homedir', home, '--keyring', keyring, signature, archive], root);
			} catch (cause) {
				throw new Error(`Invalid Maven rehearsal signature for ${file}`, { cause });
			}
		}
	} finally {
		await rm(home, { recursive: true, force: true });
	}
}

type SourceCandidate = {
	readonly source: string;
	readonly staged: string;
	readonly scratch: string;
	readonly license: string;
	readonly core: string;
	readonly worker?: string;
};

type SourceRehearsal = {
	readonly files: readonly string[];
	readonly runtimeArchives?: readonly RuntimeArchiveProof[];
	readonly pythonWorker?: PythonWorkerProof;
};

function buildCandidateWorker(core: string): string {
	const target = resolve(ROOT, process.env.CARGO_TARGET_DIR ?? join(core, 'target'));
	runCandidateCommand('cargo', ['build', '--offline', '--locked', '--release', '--bin', 'yampdf-worker', '--target-dir', target], core);
	return join(target, 'release/yampdf-worker');
}

async function prepareSourceReceipt(
	base: string,
	identity: CandidateIdentity,
	component: 'core' | 'python' | 'php' | 'dotnet' | 'java' | 'go',
	files: readonly string[],
	rehearse: (candidate: SourceCandidate, version: string) => Promise<SourceRehearsal>,
): Promise<CandidateReceipt> {
	const destination = join(base, component);
	const receiptPath = join(destination, 'receipt.json');
	const cached = await Bun.file(receiptPath).exists();
	if (cached && process.env.YAMPDF_PREVIEW_EXACT_WORKER_TAG === undefined) {
		return readVerifiedReceipt(destination, identity);
	}
	if (git(['status', '--porcelain', '--untracked-files=no'], ROOT)) throw new Error('Prepare registry archives from a clean source revision');
	const platform = nativeTargetForCurrentRuntime();
	if (platform?.id !== 'linux-x64-glibc') throw new Error('Registry rehearsal requires the Linux x64 toolbox');
	const previewWorker = await previewExactWorkerInput(identity.commit);
	if (cached) {
		const receipt = await readVerifiedReceipt(destination, identity);
		if (!previewWorker || !receipt.consumers.some((consumer) => isDeepStrictEqual(consumer.previewWorker, previewWorker.proof))) {
			throw new Error('The cached candidate was not rehearsed with the selected Preview worker');
		}
		return receipt;
	}
	const product = productPaths(ROOT);
	await mkdir(base, { recursive: true });
	const scratch = await mkdtemp(join(base, `.${component}-`));
	try {
		const source = join(scratch, 'source');
		const staged = join(scratch, 'dist');
		const license = join(ROOT, 'LICENSE');
		await mkdir(source);
		await mkdir(staged);
		const binding = component === 'core' ? product.core : product.bindings[component];
		if (!binding) throw new Error(`Missing package source for ${component}`);
		const sourceRoot = relative(ROOT, binding);
		const trackedFiles = files.length ? files.map((file) => `${sourceRoot}/${file}`) : [sourceRoot];
		const committedSource = runCandidateCommand('git', ['archive', '--format=tar', identity.commit, '--', ...trackedFiles], ROOT);
		execFileSync('tar', ['-x', '-C', source, '--strip-components', String(sourceRoot.split(sep).length)], { input: committedSource });
		await copyFile(license, join(source, 'LICENSE'));
		if (component === 'core' || component === 'python') {
			const sdkPath = catalog.components[component].path;
			const readmePath = join(source, 'README.md');
			const readme = await readFile(readmePath, 'utf8');
			if (hasPackageSourceLink(readme, sdkPath)) {
				await writeFile(readmePath, projectPackageReadme(readme, sdkPath, identity.commit));
				if (component === 'python') {
					const manifest = join(source, 'pyproject.toml');
					await writeFile(manifest, projectPythonPackageManifest(await readFile(manifest, 'utf8'), sdkPath, identity.commit));
				}
			}
		}
		const worker = previewWorker ? await stagePreviewExactWorker(previewWorker, scratch) : undefined;
		const { files: archiveNames, runtimeArchives, pythonWorker } = await rehearse({ source, staged, scratch, license, core: product.core, worker }, identity.version);
		const artifacts = await Promise.all(archiveNames.map(async (file) => {
			const path = join(staged, file);
			return { file, bytes: (await stat(path)).size, sha256: await hashFile(path) };
		}));
		const mavenConsumerFiles: readonly string[] | undefined = component === 'java'
			? mavenBundleFiles(identity.version).consumerFiles : undefined;
		const consumerArtifacts = mavenConsumerFiles ? artifacts.filter(({ file }) => mavenConsumerFiles.includes(file)) : artifacts;
		const receipt = await verifyRegistryReceipt(staged, identity, {
			schemaVersion: 1,
			...identity,
			artifacts,
			consumers: [{
				platform: platform.id,
				archives: consumerArtifacts.map(({ sha256 }) => sha256),
				...(runtimeArchives && { runtimeArchives, runtimes: runtimeArchives.map(({ runtime }) => runtime) }),
				...(pythonWorker && { pythonWorker }),
				...(previewWorker && { previewWorker: previewWorker.proof }),
			}],
		});
		await writeFile(join(staged, 'receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`);
		await rename(staged, destination);
		return receipt;
	} finally {
		await rm(scratch, { recursive: true, force: true });
	}
}

const pythonSources = ['src', 'pyproject.toml', 'README.md'];

async function readWorkerProofFile(directory: string, filename: string): Promise<Buffer> {
	const path = join(directory, filename);
	const metadata = await lstat(path);
	if (!metadata.isFile() || metadata.size < 1 || metadata.size > receiptByteLimit) {
		throw new Error(`Invalid release worker proof file ${filename}`);
	}
	const data = await readFile(path);
	if (data.byteLength !== metadata.size) throw new Error(`Release worker proof changed during verification: ${filename}`);
	return data;
}

async function certifiedWorkerInput(
	{ directory, commit, target, original, releaseTag }: {
		directory: string; commit: string; target: string | undefined; original?: string; releaseTag?: string;
	},
	root: string,
) {
	const data = await readWorkerProofFile(directory, releaseWorkerManifest);
	const manifest = parseWorkerAssetManifest(JSON.parse(data.toString('utf8')));
	if (releaseTag !== undefined && manifest.releaseTag !== releaseTag) {
		throw new Error('The Preview worker manifest does not match the requested project release tag');
	}
	verifyNpmWorkerManifestIdentity(manifest, commit, npmCoreVersionAt(commit, root), root);
	let buildManifest = manifest;
	if (original) {
		buildManifest = parseWorkerAssetManifest(JSON.parse((await readWorkerProofFile(original, releaseWorkerManifest)).toString('utf8')));
		verifyNpmWorkerManifestIdentity(buildManifest, buildManifest.revision, manifest.coreVersion, root);
		git(['merge-base', '--is-ancestor', buildManifest.revision, commit], root);
		if (buildManifest.revision === commit || JSON.stringify(buildManifest.assets) !== JSON.stringify(manifest.assets)
			|| fingerprintPreviewWorkerBuild(buildManifest.revision, root) !== fingerprintPreviewWorkerBuild(commit, root)) {
			throw new Error('Python Preview distribution must match the retained worker build');
		}
	}
	const buildReceipts = await readWorkerProofFile(original || directory, 'worker-builds.json');
	verifyWorkerBuildReceipts(JSON.parse(buildReceipts.toString('utf8')), buildManifest);
	const asset = manifest.assets.find((entry) => entry.target === target);
	if (!asset) throw new Error('No certified worker asset for the rehearsal platform');
	const worker = await verifyNpmWorkerFile(directory, asset);
	return { data, asset, worker };
}

async function pythonWorkerInput(commit: string) {
	const directory = process.env.YAMPDF_RELEASE_WORKER_DIR;
	if (!directory) throw new Error('Set YAMPDF_RELEASE_WORKER_DIR to the protected release worker assets for the Python candidate');
	return certifiedWorkerInput({ directory, commit, target: nativeTargetForCurrentRuntime()?.id,
		original: process.env.YAMPDF_PREVIEW_ORIGINAL_WORKERS }, ROOT);
}

interface PreviewExactWorker {
	readonly worker: string;
	readonly asset: WorkerAsset;
	readonly proof: PreviewWorkerProof;
}

export async function previewExactWorkerInput(commit: string, env: NodeJS.ProcessEnv = process.env, root = ROOT): Promise<PreviewExactWorker | undefined> {
	const releaseTag = env.YAMPDF_PREVIEW_EXACT_WORKER_TAG;
	if (releaseTag === undefined) return;
	const directory = env.YAMPDF_RELEASE_WORKER_DIR;
	if (!releaseTag || !directory || env.YAMPDF_PREVIEW_ORIGINAL_WORKERS !== undefined) {
		throw new Error('The packaged Preview worker requires the original exact release bundle');
	}
	const { data, asset, worker } = await certifiedWorkerInput({ directory, commit, target: previewExactWorkerPlatform, releaseTag }, root);
	return { worker, asset, proof: { releaseTag, manifestSha256: createHash('sha256').update(data).digest('hex'),
		workerSha256: asset.sha256, workerBytes: asset.bytes } };
}

export async function stagePreviewExactWorker({ worker, asset }: PreviewExactWorker, scratch: string): Promise<string> {
	// Release downloads are not executable and the original bundle is mounted read-only.
	const directory = join(scratch, 'preview-worker');
	await mkdir(directory, { mode: 0o700 });
	const destination = join(directory, asset.filename);
	await copyFile(worker, destination, constants.COPYFILE_EXCL);
	await chmod(destination, 0o700);
	return verifyNpmWorkerFile(directory, asset);
}

export async function rehearsePython({ source, staged, scratch, license, core }: SourceCandidate, identity: CandidateIdentity): Promise<SourceRehearsal> {
	const { data, asset, worker } = await pythonWorkerInput(identity.commit);
	const manifestPath = join(source, 'src/yampdf', releaseWorkerManifest);
	await writeFile(manifestPath, data);
	const sourceEpoch = Number(git(['show', '-s', '--format=%ct', identity.commit], ROOT).trim());
	const files = buildDeterministicPythonArchives(source, staged, sourceEpoch);
	const [wheel, sdist] = files;
	checkPythonArchives(staged, [wheel, sdist]);
	const consumer = join(scratch, 'consumer');
	runCandidateCommand('python3', ['-m', 'venv', consumer], scratch);
	const python = join(consumer, 'bin/python');
	runCandidateCommand(python, ['-m', 'pip', '--disable-pip-version-check', '--no-cache-dir', 'install', '--no-index', '--no-deps', join(staged, wheel)], scratch);
	const fixture = join(core, 'tests/fixtures/signatures/certification.pdf');
	const installedVersion = formatManifestVersion(parseVersion(identity.version), 'python');
	const home = join(scratch, 'home');
	const cache = join(home, 'workers');
	await mkdir(home);
	const result = runCandidateCommand(python, [
		'-IB', '-c', pythonConsumer, installedVersion, fixture, license, join(staged, wheel), join(staged, sdist),
		manifestPath, worker, asset.target, cache,
	], scratch, { HOME: home, PATH: '', YAMPDF_OFFLINE: '1', YAMPDF_WORKER_CACHE: cache });
	const proof = parsePythonWorkerProof(JSON.parse(result.toString('utf8')));
	if (proof.workerBytes !== asset.bytes || proof.workerSha256 !== asset.sha256
		|| proof.manifestSha256 !== createHash('sha256').update(data).digest('hex')) {
		throw new Error('The installed Python wheel did not use the protected release worker');
	}
	const pdf = join(scratch, 'consumer.pdf');
	if (runCandidateCommand('qpdf', ['--show-npages', pdf], scratch).toString().trim() !== '2') {
		throw new Error('The installed Python wheel did not create an independently verifiable two-page document');
	}
	runCandidateCommand('qpdf', ['--check', pdf], scratch);
	return { files, pythonWorker: proof };
}

const composerSources = ['src', 'composer.json', 'README.md', 'CHANGELOG.md'];
const phpConsumer = String.raw`
require 'vendor/autoload.php';
[$fixture, $license, $name, $version] = array_slice($argv, 1);
$root = Composer\InstalledVersions::getInstallPath($name);
if (Composer\InstalledVersions::getPrettyVersion($name) !== $version || file_get_contents($root . '/LICENSE') !== file_get_contents($license)) exit(1);
$input = file_get_contents($fixture);
$expected = 2 * YamPdf\inspect($fixture)['pages'];
if (file_put_contents('merged.pdf', YamPdf\mergeBytes([$input, $input])) === false) exit(2);
if (YamPdf\inspect('merged.pdf')['pages'] !== $expected) exit(3);
`;

async function rehearseComposer({ source, staged, scratch, license, core, worker }: SourceCandidate, version: string): Promise<SourceRehearsal> {
	const manifest = record(await Bun.file(join(source, 'composer.json')).json());
	const name = stringField(manifest, 'name');
	if (manifest.version !== version) throw new Error('The Composer package version does not match the release ledger');
	const env = {
		...process.env,
		COMPOSER: 'composer.json',
		COMPOSER_AUTH: '{}',
		COMPOSER_HOME: join(scratch, 'composer-home'),
		COMPOSER_DISABLE_NETWORK: '1',
	};
	runCandidateCommand('composer', ['validate', '--no-check-publish', '--no-interaction'], source, env);
	const archive = 'yampdf-composer.zip';
	const zipPath = join(staged, archive);
	runCandidateCommand('python3', ['-m', 'zipfile', '-c', zipPath, ...composerSources, 'LICENSE'], source);
	const consumer = join(scratch, 'consumer');
	await mkdir(consumer);
	const packageInfo = { ...manifest, dist: { type: 'zip', url: pathToFileURL(zipPath).href } };
	await writeFile(join(consumer, 'composer.json'), JSON.stringify({
		repositories: [{ type: 'package', package: packageInfo }, { 'packagist.org': false }],
		require: { [name]: version },
	}));
	runCandidateCommand('composer', ['install', '--no-interaction', '--no-scripts', '--no-plugins'], consumer, env);
	const fixture = join(core, 'tests/fixtures/signatures/certification.pdf');
	runCandidateCommand('php', ['-r', phpConsumer, fixture, license, name, version], consumer, {
		...env, YAMPDF_WORKER: worker ?? buildCandidateWorker(core),
	});
	return { files: [archive] };
}

function workerPdfPageCount(worker: string, pdf: string, cwd: string): unknown {
	const job = { contractVersion: CONTRACT_VERSION, operation: 'inspect', inputs: [pdf] };
	const frames = execFileSync(worker, [], {
		cwd, input: `${JSON.stringify(job)}\n`, timeout: 30_000, maxBuffer: receiptByteLimit,
	});
	return record(parseFrames(frames, 1)[0]).pages;
}

async function rehearseCrate({ source, staged, scratch, license }: SourceCandidate, version: string): Promise<SourceRehearsal> {
	const metadata = record(JSON.parse(runCandidateCommand('cargo', ['metadata', '--offline', '--no-deps', '--format-version', '1'], source).toString()));
	const packages = entries(metadata.packages);
	const manifest = record(packages[0]);
	const name = stringField(manifest, 'name');
	if (packages.length !== 1 || manifest.version !== version) throw new Error('The crate version does not match the release ledger');
	const target = join(scratch, 'package-target');
	runCandidateCommand('cargo', ['package', '--locked', '--offline', '--no-verify', '--target-dir', target], source);
	const archive = `${name}-${version}.crate`;
	const path = join(staged, archive);
	await rename(join(target, 'package', archive), path);
	const packedLicense = runCandidateCommand('tar', ['-xOzf', path, `${name}-${version}/LICENSE`], scratch);
	if (!packedLicense.equals(await readFile(license))) throw new Error('The crate must include the canonical license');
	const consumer = join(scratch, 'consumer');
	const consumerTarget = join(scratch, 'consumer-target');
	await mkdir(consumer);
	runCandidateCommand('tar', ['-xzf', path, '--strip-components', '1', '-C', consumer], scratch);
	// Use a clean target directory. An extracted crate can have older timestamps than the build script from another checkout.
	runCandidateCommand('cargo', ['build', '--locked', '--offline', '--bin', 'yampdf-worker', '--target-dir', consumerTarget], consumer);
	const fixture = join(consumer, 'tests/fixtures/signatures/certification.pdf');
	const worker = join(consumerTarget, 'debug/yampdf-worker');
	if (workerPdfPageCount(worker, fixture, consumer) !== 1) throw new Error('The installed crate worker did not inspect the one-page fixture');
	return { files: [archive] };
}

const dotnetConsumer = `
using YamPdf;

var client = new YamPdfClient(args[0]);
var fixture = await File.ReadAllBytesAsync(args[1]);
var result = await client.MergeBytesAsync([fixture, fixture]);
var output = Path.GetFullPath("output.pdf");
await File.WriteAllBytesAsync(output, result.ToArray());
using var info = await client.InspectAsync(output);
if (info.RootElement.GetProperty("pages").GetInt32() != 2)
    throw new Exception("Expected exactly two pages from the installed NuGet SDK");
Console.WriteLine(Environment.Version);
`;

async function rehearseNuGet({ source, staged, scratch, license, core, worker: certifiedWorker }: SourceCandidate, version: string): Promise<SourceRehearsal> {
	const runtime = join(scratch, 'runtime');
	const data = join(scratch, 'data');
	const emptyFeed = join(scratch, 'empty-feed');
	for (const directory of [runtime, data, emptyFeed]) await mkdir(directory, { mode: 0o700 });
	const env = {
		...process.env,
		XDG_RUNTIME_DIR: runtime,
		XDG_DATA_HOME: data,
		DOTNET_CLI_HOME: join(scratch, 'dotnet-home'),
		DOTNET_CLI_TELEMETRY_OPTOUT: '1',
		DOTNET_GENERATE_ASPNET_CERTIFICATE: 'false',
		DOTNET_NOLOGO: '1',
	};
	await copyFile(license, join(source, 'src', 'LICENSE'));
	await writeFile(join(source, 'Directory.Build.targets'),
		'<Project><ItemGroup><None Update="LICENSE" Pack="true" PackagePath="/" /></ItemGroup></Project>\n');
	const releaseVersion = `-p:YamPdfReleaseVersion=${version}`;
	runCandidateCommand('dotnet', ['restore', 'src/YamPdf.csproj', '--source', emptyFeed, '-p:NuGetAudit=false'], source, env);
	runCandidateCommand('dotnet', ['pack', 'src/YamPdf.csproj', '--no-restore', '-o', staged, releaseVersion], source, env);
	const archive = `YamPdf.${version}.nupkg`;
	const packedLicense = runCandidateCommand('unzip', ['-p', join(staged, archive), 'LICENSE'], scratch, env);
	if (!packedLicense.equals(await readFile(license))) throw new Error('The NuGet package must include the canonical license');
	const project = await readFile(join(source, 'smoke', 'Consumer.csproj'), 'utf8');
	const targetFramework = /<TargetFramework>net\d+\.0<\/TargetFramework>/u;
	if (!targetFramework.test(project)) throw new Error('NuGet consumer must declare a single .NET target framework');
	const worker = certifiedWorker ?? buildCandidateWorker(core);
	const fixture = join(core, 'tests/fixtures/signatures/certification.pdf');
	const runtimeArchives: RuntimeArchiveProof[] = [];
	for (const { command, framework } of dotnetConsumers) {
		const consumer = join(scratch, framework);
		await mkdir(consumer);
		await writeFile(join(consumer, 'Consumer.csproj'), project.replace(targetFramework, `<TargetFramework>${framework}</TargetFramework>`));
		await writeFile(join(consumer, 'Program.cs'), dotnetConsumer);
		const packages = join(consumer, 'packages');
		runCandidateCommand(command, ['restore', 'Consumer.csproj', '--source', staged, '--packages', packages, releaseVersion, '-p:NuGetAudit=false'], consumer, env);
		const runtimeVersion = runCandidateCommand(command, [
			'run', '--no-restore', '--project', 'Consumer.csproj', releaseVersion, '--', worker, fixture,
		], consumer, env).toString().trim();
		if (!/^\d+\.\d+\.\d+$/u.test(runtimeVersion) || `net${runtimeVersion.split('.')[0]}.0` !== framework) {
			throw new Error(`NuGet consumer did not run on ${framework}: ${runtimeVersion}`);
		}
		const restored = await archivePath(await realpath(packages), join('yampdf', version.toLowerCase(), archive.toLowerCase()));
		runtimeArchives.push({ runtime: `.NET ${runtimeVersion}`, archives: [await hashFile(restored)] });
	}
	return { files: [archive], runtimeArchives };
}

export function mavenArchiveTimestamp(sourceEpoch: number): string {
	if (!Number.isSafeInteger(sourceEpoch) || sourceEpoch < 315532802 || sourceEpoch > 4354819199) {
		throw new Error('Java archive timestamp is outside the ZIP date range');
	}
	return new Date(sourceEpoch * 1000).toISOString().replace('.000Z', 'Z');
}

export function projectMavenCandidatePom(pom: string, { version, commit }: Pick<CandidateIdentity, 'version' | 'commit'>, sourceEpoch: number): string {
	const { packageName, artifact } = parseMavenPomCoordinates(pom);
	mavenRepositoryPath(packageName, version);
	if (artifact !== YAMPDF_MAVEN_ARTIFACT || !commitPattern.test(commit)) throw new Error('Invalid Maven candidate source identity');

	const scm = /<scm>[\s\S]*?<\/scm>/u.exec(pom)?.[0];
	const repository = scm?.match(/<connection>scm:git:(https:\/\/github\.com\/[\w.-]+\/[\w.-]+)\.git<\/connection>/u)?.[1];
	const module = catalog.components.java;
	const sourceUrl = `<url>${repository}/tree/main/${module.path}</url>`;
	if (!repository || !scm?.includes(sourceUrl) || !scm.includes('<tag>HEAD</tag>')) {
		throw new Error('The Java source POM must declare the binding SCM URL and untagged HEAD');
	}
	const projectedScm = scm
		.replace(sourceUrl, `<url>${repository}/tree/${commit}/${module.path}</url>`)
		.replace('<tag>HEAD</tag>', `<tag>${module.tagPrefix}${version}</tag>`);
	const versionElement = /(<artifactId>yampdf-java<\/artifactId>\s*<version>)[^<]+(<\/version>)/u;
	if (!versionElement.test(pom)) throw new Error('The Java POM must declare the YamPdf artifact version');
	const outputTimestamp = /<project\.build\.outputTimestamp>[^<]+<\/project\.build\.outputTimestamp>/u;
	if (!outputTimestamp.test(pom)) throw new Error('The Java POM must declare a reproducible output timestamp');
	return pom.replace(scm, projectedScm)
		.replace(versionElement, (_, opening: string, closing: string) => `${opening}${version}${closing}`)
		.replace(outputTimestamp, `<project.build.outputTimestamp>${mavenArchiveTimestamp(sourceEpoch)}</project.build.outputTimestamp>`);
}

async function rehearseMaven({ source, staged, scratch, license, core }: SourceCandidate, identity: CandidateIdentity): Promise<SourceRehearsal> {
	const { version } = identity;
	const seed = process.env.YAMPDF_MAVEN_LOCAL_REPOSITORY;
	if (!seed || !(await stat(seed)).isDirectory()) throw new Error('Set YAMPDF_MAVEN_LOCAL_REPOSITORY to a pre-seeded Maven repository');
	const repository = join(scratch, 'maven-repository');
	await cp(seed, repository, { recursive: true });
	const pom = await readFile(join(source, 'pom.xml'), 'utf8');
	const { packageName, group, artifact } = parseMavenPomCoordinates(pom);
	const { files: mavenFiles, coordinate } = mavenBundleLayout(version, packageName);
	const { jacksonCoreVersion, jacksonCoreSha256 } = parseJavaToolchainPin(pom);
	const compilerVersion = /<artifactId>maven-compiler-plugin<\/artifactId>\s*<version>(\d+\.\d+\.\d+)<\/version>/u.exec(pom)?.[1];
	const javaRelease = /<maven\.compiler\.release>(\d+)<\/maven\.compiler\.release>/u.exec(pom)?.[1];
	if (!compilerVersion || !javaRelease) throw new Error('The Java POM must pin the Maven compiler and Java release');
	const jackson = join(repository, 'tools/jackson/core/jackson-core', jacksonCoreVersion, `jackson-core-${jacksonCoreVersion}.jar`);
	if (await hashFile(jackson) !== jacksonCoreSha256) throw new Error('The local Maven Jackson archive does not match the repository pin');
	const sourceEpoch = Number(git(['show', '-s', '--format=%ct', identity.commit], ROOT).trim());
	const projectedPom = projectMavenCandidatePom(pom, identity, sourceEpoch);
	const archiveTimestamp = mavenArchiveTimestamp(sourceEpoch);
	await writeFile(join(source, 'pom.xml'), projectedPom);
	const resources = join(source, 'src/main/resources/META-INF');
	await mkdir(resources, { recursive: true });
	await copyFile(license, join(resources, 'LICENSE'));
	const maven = ['--offline', '--batch-mode', '--strict-checksums', '--no-transfer-progress', `-Dmaven.repo.local=${repository}`, '-DskipTests'];
	runCandidateCommand('mvn', [...maven, 'install'], source);
	const archiveBase = `yampdf-java-${version}`;
	const artifactDirectory = join(repository, coordinate);
	const jar = join(artifactDirectory, `${archiveBase}.jar`);
	const packedLicense = runCandidateCommand('unzip', ['-p', jar, 'META-INF/LICENSE'], scratch);
	if (!packedLicense.equals(await readFile(license))) throw new Error('The Maven archive must include the canonical license');
	const [jarFile, pomFile, sourcesArchive, javadocArchive] = mavenFiles;
	if (await readFile(join(artifactDirectory, pomFile), 'utf8') !== projectedPom) {
		throw new Error('Maven installed POM differs from the certified source projection');
	}
	for (const file of [jarFile, pomFile]) await copyFile(join(artifactDirectory, file), join(staged, file));
	const sourcesDirectory = join(source, 'src/main/java');
	const javaSources = (await readdir(sourcesDirectory, { recursive: true }))
		.filter((file) => file.endsWith('.java'))
		.sort()
		.map((file) => join(sourcesDirectory, file));
	const javadocDirectory = join(scratch, 'javadoc');
	const javaHome = process.env.JAVA_HOME;
	const javadoc = javaHome ? join(javaHome, 'bin/javadoc') : 'javadoc';
	runCandidateCommand(javadoc, [
		'-quiet', '-Werror', '-notimestamp', '--release', javaRelease, '-encoding', 'UTF-8',
		'-classpath', jackson, '-d', javadocDirectory, ...javaSources,
	], scratch);
	const archiveRoots = [[sourcesDirectory, sourcesArchive], [javadocDirectory, javadocArchive]] as const;
	for (const [directory, name] of archiveRoots) {
		const files = (await readdir(directory, { recursive: true, withFileTypes: true }))
			.filter(file => file.isFile()).map(file => relative(directory, join(file.parentPath, file.name))).sort();
		runCandidateCommand('jar', ['--create', '--file', join(staged, name), `--date=${archiveTimestamp}`,
			...files.flatMap(path => ['-C', directory, path]), '-C', dirname(resources), 'META-INF/LICENSE'], scratch);
	}
	const consumer = join(scratch, 'consumer');
	const main = join(consumer, 'src/main/java');
	await mkdir(main, { recursive: true });
	const fixture = join(core, 'tests/fixtures/signatures/certification.pdf');
	const { entrypoint, source: example } = buildMergeBytesExample('java', [fixture, fixture]);
	await writeFile(join(main, entrypoint), example);
	await writeFile(join(consumer, 'pom.xml'), `
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion><groupId>local.rehearsal</groupId><artifactId>consumer</artifactId><version>1.0.0</version>
  <dependencies><dependency><groupId>${group}</groupId><artifactId>${artifact}</artifactId><version>${version}</version></dependency></dependencies>
  <build><plugins><plugin><groupId>org.apache.maven.plugins</groupId><artifactId>maven-compiler-plugin</artifactId><version>${compilerVersion}</version><configuration><release>${javaRelease}</release></configuration></plugin></plugins></build>
</project>
`);
	runCandidateCommand('mvn', [...maven, 'package'], consumer);
	const worker = buildCandidateWorker(core);
	runCandidateCommand('java', ['-cp', [join(consumer, 'target/classes'), jar, jackson].join(':'), 'Example'], consumer, {
		...process.env, YAMPDF_WORKER: worker,
	});
	if (workerPdfPageCount(worker, join(consumer, 'merged.pdf'), consumer) !== 2) throw new Error('The installed Maven SDK did not produce two pages');
	return { files: [...mavenFiles, ...await prepareMavenBundle(staged, scratch, version, packageName)] };
}

async function rehearseGo({ source, staged, scratch, license, core }: SourceCandidate, identity: CandidateIdentity): Promise<SourceRehearsal> {
	const goMod = await readFile(join(source, 'go.mod'), 'utf8');
	const modulePath = /^module\s+(\S+)$/mu.exec(goMod)?.[1];
	const binding = catalog.components.go.path;
	const repository = modulePath?.slice(0, -(`/${binding}`.length));
	if (!modulePath || !repository || modulePath !== `${repository}/${binding}`
		|| !/^github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(repository)) {
		throw new Error('Go candidate does not declare the expected nested repository module');
	}
	const version = `v${identity.version}`;
	const ref = `refs/tags/${binding}/${version}`;
	const mirror = join(scratch, 'module.git');
	const environment = {
		PATH: process.env.PATH, HOME: scratch,
		GOENV: 'off', GOTOOLCHAIN: 'local', GOWORK: 'off', GOSUMDB: 'off',
		GOFLAGS: '-modcacherw', GOCACHE: join(scratch, 'build-cache'),
		GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_ALLOW_PROTOCOL: 'file',
	};
	runCandidateCommand('git', ['init', '--bare', '--template=', mirror], scratch, environment);
	runCandidateCommand('git', ['fetch', '--no-tags', '--depth=1', ROOT, `${identity.commit}:${ref}`], mirror, environment);
	const producerCache = join(scratch, 'producer-cache');
	const downloaded = record(JSON.parse(runCandidateCommand('go', ['mod', 'download', '-json', `${modulePath}@${version}`], scratch, {
		...environment, GOPROXY: 'direct', GOMODCACHE: producerCache,
		GIT_CONFIG_COUNT: '1',
		GIT_CONFIG_KEY_0: `url.${pathToFileURL(mirror).href}.insteadOf`,
		GIT_CONFIG_VALUE_0: `https://${repository}`,
	}).toString()));
	const origin = record(downloaded.Origin);
	if (downloaded.Path !== modulePath || downloaded.Version !== version || origin.Hash !== identity.commit || origin.Ref !== ref) {
		throw new Error('Go downloaded a module that does not match the candidate tag and commit');
	}
	const files = await Promise.all(goArchiveFields.map(async (field) => {
		const path = stringField(downloaded, field);
		const file = basename(path);
		await copyFile(path, join(staged, file));
		return file;
	}));
	const packedLicense = runCandidateCommand('unzip', ['-p', stringField(downloaded, 'Zip'), `${modulePath}@${version}/LICENSE`], scratch);
	if (!packedLicense.equals(await readFile(license))) throw new Error('The Go archive must include the canonical license');
	const fixture = join(core, 'tests/fixtures/signatures/certification.pdf');
	const { entrypoint, source: example } = buildMergeBytesExample('go', [fixture, fixture]);
	const worker = buildCandidateWorker(core);
	const runtimeArchives: RuntimeArchiveProof[] = [];
	for (const command of goConsumers) {
		const runtime = runCandidateCommand(command, ['env', 'GOVERSION'], scratch, environment).toString().trim();
		if (!/^go\d+\.\d+\.\d+$/u.test(runtime)) throw new Error(`Unexpected Go toolchain version: ${runtime}`);
		const consumer = join(scratch, runtime);
		await mkdir(consumer);
		await writeFile(join(consumer, entrypoint), example);
		const moduleCache = join(consumer, 'module-cache');
		const consumerEnvironment = {
			...environment,
			GOPROXY: pathToFileURL(join(producerCache, 'cache/download')).href,
			GOMODCACHE: moduleCache, GOVCS: '*:off', YAMPDF_WORKER: worker,
		};
		runCandidateCommand(command, ['mod', 'init', 'local.yampdf/consumer'], consumer, consumerEnvironment);
		runCandidateCommand(command, ['get', `${modulePath}@${version}`], consumer, consumerEnvironment);
		runCandidateCommand(command, ['run', '.'], consumer, consumerEnvironment);
		if (workerPdfPageCount(worker, join(consumer, 'merged.pdf'), consumer) !== 2) {
			throw new Error(`The installed Go SDK did not produce two pages with ${runtime}`);
		}
		const installed = record(JSON.parse(runCandidateCommand(command, [
			'mod', 'download', '-json', `${modulePath}@${version}`,
		], consumer, consumerEnvironment).toString()));
		if (installed.Path !== modulePath || installed.Version !== version) {
			throw new Error(`Go consumer ${runtime} did not read the candidate module`);
		}
		const cache = await realpath(moduleCache);
		const installedPath = (field: typeof goArchiveFields[number]) =>
			archivePath(cache, relative(moduleCache, stringField(installed, field)));
		const [served, stored, archives] = await Promise.all([
			readGoModuleInfo(stringField(downloaded, 'Info')),
			installedPath('Info').then(readGoModuleInfo),
			Promise.all(goPayloadArchiveFields.map((field) => installedPath(field).then(hashFile))),
		]);
		// Go writes metadata in its own field order. The module and zip bytes
		// must match exactly, and the complete info object must stay equivalent.
		if (!isDeepStrictEqual(served.content, stored.content)) {
			throw new Error(`Go module info changed for consumer runtime ${runtime}`);
		}
		runtimeArchives.push({
			runtime, archives,
			goModuleInfo: {
				version: stored.version, time: stored.time, servedSha256: served.sha256, storedSha256: stored.sha256,
			},
		});
	}
	return { files, runtimeArchives };
}

type CandidatePreparer = (base: string, identity: CandidateIdentity) => Promise<CandidateReceipt>;
const preparers = new Map<string, { component: string; prepare: CandidatePreparer }>([
	['--prepare-npm', { component: 'ts', prepare: prepareNpmReceipt }],
	['--prepare-go', { component: 'go', prepare: (base, identity) =>
		prepareSourceReceipt(base, identity, 'go', ['go.mod'], (candidate) => rehearseGo(candidate, identity)) }],
	['--prepare-maven', { component: 'java', prepare: (base, identity) =>
		prepareSourceReceipt(base, identity, 'java', ['src', 'pom.xml', 'README.md'], (candidate) => rehearseMaven(candidate, identity)) }],
	['--prepare-nuget', { component: 'dotnet', prepare: (base, identity) =>
		prepareSourceReceipt(base, identity, 'dotnet', ['src', 'smoke/Consumer.csproj'], rehearseNuGet) }],
	['--prepare-crate', { component: 'core', prepare: (base, identity) =>
		prepareSourceReceipt(base, identity, 'core', [], rehearseCrate) }],
	['--prepare-python', { component: 'python', prepare: (base, identity) =>
		prepareSourceReceipt(base, identity, 'python', pythonSources, (candidate) => rehearsePython(candidate, identity)) }],
	['--prepare-composer', { component: 'php', prepare: (base, identity) =>
		prepareSourceReceipt(base, identity, 'php', composerSources, rehearseComposer) }],
]);

async function runCandidate(mode: string, commit: string): Promise<void> {
	const selected = /^--(prepare|verify)-component=([a-z]+)$/u.exec(mode);
	const componentEntry = selected ? [...preparers.values()].find(({ component }) => component === selected[2]) : undefined;
	const preparer = preparers.get(mode) ?? (selected?.[1] === 'prepare' ? componentEntry : undefined);
	const verification = selected?.[1] === 'verify' ? componentEntry : undefined;
	if (process.env.YAMPDF_PREVIEW_EXACT_WORKER_TAG !== undefined && (!preparer || !supportsPreviewExactWorker(preparer.component))) {
		throw new Error('The exact packaged Preview worker is only supported for Composer and NuGet preparation');
	}
	if (mode !== '--rehearse' && !preparer && !verification) {
		throw new Error(`Usage: bun tools/scripts/package/registry-candidate.script.ts ${['--rehearse', '--prepare-component=<id>', '--verify-component=<id>', ...preparers.keys()].join('|')}`);
	}
	const ledger = await Bun.file(resolve(ROOT, 'releases/state.json')).json() as { versions: Record<string, string> };
	const components: Readonly<Record<string, { registry: string | null }>> = catalog.components;
	const candidateFormats: Readonly<Record<string, CandidateFormat>> = distribution.candidateFormats;
	const base = resolve(ROOT, '.cache/yampdf/registry-candidates', commit);
	const selectedComponent = preparer ?? verification;
	if (selectedComponent) {
		const { component } = selectedComponent;
		const version = ledger.versions[component];
		if (!version || version === '0.0.0') throw new Error(`Missing ${component} component version`);
		const identity = { component, version, commit };
		const directory = join(base, component);
		const receipt = preparer
			? await preparer.prepare(base, identity)
			: await readVerifiedReceipt(directory, identity);
		process.stdout.write(`${JSON.stringify(receipt, null, 2)}\n`);
		return;
	}
	const results = await Promise.all(Object.entries(candidateFormats).map(async ([component, format]) => {
		const registry = components[component]?.registry ?? format.plannedRegistry;
		const version = ledger.versions[component];
		const directory = resolve(base, component);
		const receiptPath = resolve(directory, 'receipt.json');
		const identity = { component, version, commit, registry, format: format.format };
		if (!registry || !version || version === '0.0.0') {
			return { ...identity, status: 'blocked', reason: 'Missing registry or component version' };
		}
		if (!(await Bun.file(receiptPath).exists())) return { ...identity, status: 'blocked', reason: 'Missing locally prepared archive and consumer receipt' };
		try {
			const receipt = await readVerifiedReceipt(directory, { component, version, commit });
			return { ...identity, status: 'rehearsed', archives: receipt.artifacts, consumers: receipt.consumers };
		} catch (error) {
			return { ...identity, status: 'blocked', reason: error instanceof Error ? error.message : String(error) };
		}
	}));
	process.stdout.write(`${JSON.stringify({ schemaVersion: 1, commit, scope: 'local-rehearsal', results }, null, 2)}\n`);
	if (results.some(({ status }) => status !== 'rehearsed')) process.exitCode = 1;
}


async function run(): Promise<void> {
	const [mode = '', internal, ...extra] = process.argv.slice(2);
	if (extra.length || (internal !== undefined && internal !== '--locked-candidate')) throw new Error('Invalid registry candidate invocation');
	const commit = git(['rev-parse', 'HEAD'], ROOT).trim();
	if (!commitPattern.test(commit)) throw new Error('Could not establish the registry candidate source commit');
	if (process.platform !== 'linux') return runCandidate(mode, commit);
	if (!internal) {
		const lock = cacheLockPath(ROOT, 'registry-candidates', commit);
		process.exitCode = Bun.spawnSync(['flock', '--exclusive', lock, process.execPath, import.meta.path, mode, '--locked-candidate'], {
			stdout: 'inherit', stderr: 'inherit',
		}).exitCode;
		if (process.exitCode === 0 && mode.startsWith('--prepare')) compactReleaseCandidates(ROOT, commit);
		return;
	}
	const base = resolve(ROOT, '.cache/yampdf/registry-candidates', commit);
	const existing = await lstat(base).catch((error: NodeJS.ErrnoException) => {
		if (error.code !== 'ENOENT') throw error;
		return null;
	});
	if (existing && (!existing.isDirectory() || existing.isSymbolicLink() || await realpath(base) !== base)) throw new Error('Unsafe registry candidate directory');
	const owned = isOwnedRepositoryCache(ROOT, 'registry-candidates', commit);
	// Older unmarked output remains usable but is never admitted to automatic cleanup.
	const mark = owned || (!existing && mode.startsWith('--prepare'));
	if (mark) markRepositoryCache(ROOT, 'registry-candidates', commit, true);
	try {
		await runCandidate(mode, commit);
	} finally {
		if (mark) markRepositoryCache(ROOT, 'registry-candidates', commit, false);
	}
}

if (import.meta.main) {
	await run().catch((error: unknown) => {
		process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
		process.exitCode = 1;
	});
}
