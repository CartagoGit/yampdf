import { createHash } from 'node:crypto';
import { chmod, lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { npmPackageIntegrityMatches, parseToolboxPins, sha256 as digestBytes } from '../benchmark/benchmark.service.ts';
import { git } from '../release/engine/git.helper.ts';
import { tryParseVersion } from '../release/engine/version.helper.ts';
import { npmReleaseVersionsAt } from '../package/npm-worker-input.service.ts';
import { parseWorkerAssetManifest, workerAssetUrl } from '../../../libs/native/worker-assets.service.ts';
import { evidenceDigest } from '../../../libs/benchmark-contract/corpus.service.ts';
import type { BenchmarkIdentity, Sha256 } from '../../../libs/benchmark-contract/artifacts/benchmark-artifacts.model.ts';

const MAX_METADATA_BYTES = 8 * 1024 * 1024;
const MAX_PACKAGE_BYTES = 128 * 1024 * 1024;
const ALLOWED_HOSTS = new Set(['repo.packagist.org', 'codeload.github.com', 'registry.npmjs.org', 'repo.maven.apache.org', 'api.github.com', 'github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com']);

export interface PublicationReceipt {
	registry: string;
	package: string;
	version: string;
	commit: string;
	projectTag: string;
	componentTag: string;
	file: string;
	bytes: number;
	sha256: string;
	integrity: string;
	tarball: string;
	workflow: { repository: string; path: string; run: number; attempt: number; artifactDigest: string };
}

export interface NpmPackageLock {
	schemaVersion: number;
	comparator: string;
	version: string;
	registry: string;
	packages: Array<{ name: string; version: string; filename: string; tarball: string; integrity: string; sha256: string }>;
}

export interface ResolvedNpmInputs {
	readonly receipt: PublicationReceipt;
	readonly lock: NpmPackageLock;
	readonly coreVersion: string;
	readonly packageIdentity: BenchmarkIdentity;
	readonly comparatorIdentity: BenchmarkIdentity;
}

export interface StagedNpmInputs extends ResolvedNpmInputs {
	readonly directory: string;
	readonly tarball: string;
	readonly archivesDirectory: string;
	readonly packageIdentity: BenchmarkIdentity;
	readonly comparatorIdentity: BenchmarkIdentity;
	readonly worker: string;
	readonly workerManifest: string;
}

export interface ResolvedPythonInputs {
	readonly wheel: string;
	readonly receiptPath: string;
	readonly worker: string;
	readonly workerManifestPath: string;
	readonly packageIdentity: BenchmarkIdentity;
	readonly comparatorIdentity: BenchmarkIdentity;
}

export interface JavaPdfBoxPin {
	readonly groupId: string;
	readonly artifactId: string;
	readonly version: string;
	readonly filename: string;
	readonly url: string;
	readonly bytes: number;
	readonly sha256: string;
	readonly sha1: string;
	readonly license: string;
	readonly licenseFile: string;
	readonly licenseBytes: number;
	readonly licenseSha256: string;
	readonly noticeFile: string;
	readonly noticeBytes: number;
	readonly noticeSha256: string;
	readonly role: string;
}

export interface JavaPdfBoxLock {
	readonly schemaVersion: 1;
	readonly comparator: 'org.apache.pdfbox:pdfbox';
	readonly version: '3.0.8';
	readonly registry: 'https://repo.maven.apache.org/maven2';
	readonly source: string;
	readonly packages: readonly JavaPdfBoxPin[];
	readonly excludedOptionalDependencies: readonly { groupId: string; artifactIds: readonly string[]; reason: string }[];
}

export interface ResolvedJavaInputs {
	readonly receipt: Record<string, unknown>;
	readonly consumer: Record<string, unknown>;
	readonly version: string;
	readonly commit: string;
	readonly coreVersion: string;
	readonly workerTag: string;
	readonly workerCommit: string;
	readonly sdkFilename: string;
	readonly sdkSha256: string;
	readonly sdkBytes: number;
	readonly pomFilename: string;
	readonly pomSha256: string;
	readonly lock: JavaPdfBoxLock;
}

export class AwaitingPublicationVerification extends Error {
	readonly candidateVersion: string;
	readonly currentVersion: string;
	constructor(candidateVersion: string, currentVersion: string) {
		super(`npm latest is ${candidateVersion}, but the release ledger has verified ${currentVersion}; preserving the last good benchmark.`);
		this.name = 'AwaitingPublicationVerification';
		this.candidateVersion = candidateVersion;
		this.currentVersion = currentVersion;
	}
}

export function verifyPublicJavaSource(ledgerValue: unknown, lockValue: unknown): ResolvedJavaInputs {
	const ledger = object(ledgerValue);
	const receipt = object(object(ledger?.publicationReceipts)?.java);
	const state = object(object(ledger?.components)?.java);
	const published = object(ledger?.published);
	const consumer = object(receipt?.publicConsumer);
	const matchingWorkerReleases: Array<{ releaseTag: string; revision: string; coreVersion: string }> = [];
	const visitWorkerProofs = (value: unknown) => {
		const record = object(value);
		if (!record) {
			if (Array.isArray(value)) value.forEach(visitWorkerProofs);
			return;
		}
		if (record.manifestSha256 === consumer?.workerManifestSha256
			&& record.sha256 === consumer?.workerSha256 && typeof record.releaseTag === 'string'
			&& typeof record.revision === 'string' && typeof record.coreVersion === 'string') {
			matchingWorkerReleases.push({ releaseTag: record.releaseTag, revision: record.revision, coreVersion: record.coreVersion });
		}
		Object.values(record).forEach(visitWorkerProofs);
	};
	visitWorkerProofs(object(ledger?.publicationHistory));
	const workerReleaseIdentities = [...new Map(matchingWorkerReleases.map((worker) => [`${worker.releaseTag}:${worker.revision}:${worker.coreVersion}`, worker])).values()];
	const version = exactString(receipt?.version, 'Maven Central version');
	const commit = exactString(receipt?.commit, 'Java component revision');
	const coreVersion = exactString(state?.adoptedCoreVersion, 'Java adopted core version');
	const lock = object(lockValue) as unknown as JavaPdfBoxLock | null;
	const archives = Array.isArray(receipt?.archives) ? receipt.archives.map(object).filter((entry): entry is Record<string, unknown> => entry !== null) : [];
	const jar = archives.filter((entry) => entry.kind === 'archive' && entry.name === `yampdf-java-${version}.jar`);
	const pom = archives.filter((entry) => entry.kind === 'archive' && entry.name === `yampdf-java-${version}.pom`);
	if (!receipt || !state || !consumer || receipt.schemaVersion !== 1 || receipt.kind !== 'verified-maven-publication'
		|| receipt.registry !== 'maven-central' || receipt.package !== 'io.github.cartagogit:yampdf-java'
		|| !tryParseVersion(version) || !/^[a-f0-9]{40}$/u.test(commit)
		|| state.releasedVersion !== version || state.releasedCommit !== commit || state.publishedVersion !== version
		|| published?.java !== version || receipt.componentTag !== `java/v${version}`
		|| typeof receipt.projectTag !== 'string' || !/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(receipt.projectTag)
		|| jar.length !== 1 || pom.length !== 1 || !Number.isSafeInteger(jar[0]?.bytes) || !/^[a-f0-9]{64}$/u.test(String(jar[0]?.sha256))
		|| !Number.isSafeInteger(pom[0]?.bytes) || !/^[a-f0-9]{64}$/u.test(String(pom[0]?.sha256))
		|| consumer.protocol !== 'maven-public-installed-default-render-v1' || consumer.schemaVersion !== 1 || consumer.kind !== 'java'
		|| consumer.origin !== 'public' || consumer.package !== receipt.package || consumer.version !== version || consumer.commit !== commit
		|| consumer.jarSha256 !== jar[0]?.sha256 || consumer.pomSha256 !== pom[0]?.sha256
		|| !/^[a-f0-9]{64}$/u.test(String(consumer.workerManifestSha256)) || !/^[a-f0-9]{64}$/u.test(String(consumer.workerSha256))
		|| consumer.platform !== 'linux-x64-glibc' || consumer.result !== 'passed'
		|| workerReleaseIdentities.length !== 1 || !/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(workerReleaseIdentities[0]?.releaseTag ?? '')
		|| !/^[a-f0-9]{40}$/u.test(workerReleaseIdentities[0]?.revision ?? '')
		|| !lock || lock.schemaVersion !== 1 || lock.comparator !== 'org.apache.pdfbox:pdfbox' || lock.version !== '3.0.8'
		|| lock.registry !== 'https://repo.maven.apache.org/maven2' || lock.source !== 'https://pdfbox.apache.org/3.0/dependencies.html'
		|| !Array.isArray(lock.packages) || lock.packages.length !== 4
		|| lock.packages.map(({ artifactId }) => artifactId).join(',') !== 'pdfbox,fontbox,pdfbox-io,commons-logging'
		|| lock.packages.some((pin) => pin.version !== (pin.artifactId === 'commons-logging' ? '1.3.5' : '3.0.8')
			|| !/^[a-f0-9]{64}$/u.test(pin.sha256) || !/^[a-f0-9]{40}$/u.test(pin.sha1)
			|| !Number.isSafeInteger(pin.bytes) || pin.bytes <= 0 || pin.license !== 'Apache-2.0'
			|| !/^META-INF\/(?:LICENSE|NOTICE)(?:\.txt)?$/u.test(pin.licenseFile) || !/^META-INF\/(?:LICENSE|NOTICE)(?:\.txt)?$/u.test(pin.noticeFile)
			|| !Number.isSafeInteger(pin.licenseBytes) || pin.licenseBytes <= 0 || !/^[a-f0-9]{64}$/u.test(pin.licenseSha256)
			|| !Number.isSafeInteger(pin.noticeBytes) || pin.noticeBytes <= 0 || !/^[a-f0-9]{64}$/u.test(pin.noticeSha256)
			|| pin.url !== `${lock.registry}/${pin.groupId.replaceAll('.', '/')}/${pin.artifactId}/${pin.version}/${pin.filename}`
			|| pin.filename !== `${pin.artifactId}-${pin.version}.jar`)) {
		throw new Error('Java publication receipt or PDFBox dependency lock is inconsistent.');
	}
	return {
		receipt, consumer, version, commit,
		coreVersion: workerReleaseIdentities[0]!.coreVersion,
		workerTag: workerReleaseIdentities[0]!.releaseTag,
		workerCommit: workerReleaseIdentities[0]!.revision,
		sdkFilename: jar[0]!.name as string, sdkSha256: jar[0]!.sha256 as string, sdkBytes: jar[0]!.bytes as number,
		pomFilename: pom[0]!.name as string, pomSha256: pom[0]!.sha256 as string,
		lock,
	};
}

export async function stagePublicJavaInputs(root: string, directory: string, lockValue: unknown) {
	const lockText = await readFile(join(root, 'tools/scripts/benchmark/java-pdfbox-dependencies.lock.json'), 'utf8');
	const lock = await getJsonFile(join(root, 'tools/scripts/benchmark/java-pdfbox-dependencies.lock.json'), 'Java/PDFBox dependency lock');
	if (evidenceDigest(lock) !== evidenceDigest(lockValue)) throw new Error('Java/PDFBox lock changed while staging its inputs.');
	const resolved = verifyPublicJavaSource(await getJsonFile(join(root, 'releases/state.json'), 'release ledger'), lock);
	const receipt = resolved.receipt;
	for (const tag of [String(receipt.projectTag), `java/v${resolved.version}`]) {
		const ref = `refs/tags/${tag}`;
		if (git(['cat-file', '-t', ref], root).trim() !== 'tag'
			|| git(['rev-parse', '--verify', `${ref}^{commit}`], root).trim() !== resolved.commit) {
			throw new Error('Java Maven publication tags do not identify their exact certified component commit.');
		}
	}
	git(['merge-base', '--is-ancestor', resolved.commit, 'refs/remotes/origin/main'], root);
	const stageDir = join(directory, 'java-inputs');
	const libraryDir = join(stageDir, 'lib');
	await mkdir(libraryDir, { recursive: true });
	const mavenPath = `io/github/cartagogit/yampdf-java/${resolved.version}`;
	const sdkUrl = `${resolved.lock.registry}/${mavenPath}/${resolved.sdkFilename}`;
	const pomUrl = `${resolved.lock.registry}/${mavenPath}/${resolved.pomFilename}`;
	const sdkPath = await downloadVerified(sdkUrl, libraryDir, resolved.sdkFilename, resolved.sdkSha256);
	const pomPath = await downloadVerified(pomUrl, libraryDir, resolved.pomFilename, resolved.pomSha256);
	if ((await lstat(sdkPath)).size !== resolved.sdkBytes) throw new Error('Public Maven Java SDK archive size differs from its certified publication receipt.');
	const pomText = await readFile(pomPath, 'utf8');
	const xmlValue = (tag: string): string | null => new RegExp(`<${tag}>([^<]+)<\\/${tag}>`, 'u').exec(pomText)?.[1]?.trim() ?? null;
	const jacksonVersion = xmlValue('jackson-core.version');
	const jacksonSha256 = xmlValue('jackson-core.sha256');
	if (xmlValue('groupId') !== 'io.github.cartagogit' || xmlValue('artifactId') !== 'yampdf-java' || xmlValue('version') !== resolved.version
		|| !jacksonVersion || !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/u.test(jacksonVersion)
		|| !jacksonSha256 || !/^[a-f0-9]{64}$/u.test(jacksonSha256)
		|| !/<groupId>tools\.jackson\.core<\/groupId>\s*<artifactId>jackson-core<\/artifactId>/u.test(pomText)) {
		throw new Error('Public Java SDK POM does not contain its exact coordinates and pinned Jackson runtime dependency.');
	}
	const jacksonFilename = `jackson-core-${jacksonVersion}.jar`;
	const jacksonUrl = `${resolved.lock.registry}/tools/jackson/core/jackson-core/${jacksonVersion}/${jacksonFilename}`;
	const jacksonPath = await downloadVerified(jacksonUrl, libraryDir, jacksonFilename, jacksonSha256);
	const comparatorPaths: string[] = [];
	for (const pin of resolved.lock.packages) {
		const response = await fetch(pin.url, { method: 'HEAD', redirect: 'error', signal: AbortSignal.timeout(15_000) });
		if (!response.ok || response.headers.get('x-checksum-sha1') !== pin.sha1) throw new Error(`Maven Central SHA-1 metadata differs from the checked PDFBox pin: ${pin.filename}`);
		const path = await downloadVerified(pin.url, libraryDir, pin.filename, pin.sha256);
		if ((await lstat(path)).size !== pin.bytes) throw new Error(`Maven Central PDFBox archive size differs from the checked pin: ${pin.filename}`);
		comparatorPaths.push(path);
	}
	const worker = await stageWorkerRelease(resolved.workerTag, resolved.workerCommit, resolved.coreVersion, join(stageDir, 'worker'));
	await chmod(worker.workerPath, 0o755);
	const workerManifestText = await readFile(worker.manifestPath, 'utf8');
	const manifestSha256 = digestBytes(Buffer.from(workerManifestText, 'utf8')).replace(/^sha256:/u, '');
	if (manifestSha256 !== resolved.consumer.workerManifestSha256 || worker.workerHash !== `sha256:${resolved.consumer.workerSha256}`) {
		throw new Error(`Staged Java worker differs from its public consumer receipt (manifest ${manifestSha256 === resolved.consumer.workerManifestSha256 ? 'match' : 'mismatch'}, worker ${String(worker.workerHash).replace(/^sha256:/u, '') === resolved.consumer.workerSha256 ? 'match' : 'mismatch'}).`);
	}
	return {
		...resolved,
		coreVersion: String(worker.manifest.coreVersion),
		directory: stageDir,
		libraryDir,
		sdkPath,
		pomPath,
		sdkPomText: pomText,
		lockText,
		jacksonPath,
		jacksonVersion,
		jacksonSha256,
		comparatorPaths,
		workerPath: worker.workerPath,
		workerManifestPath: worker.manifestPath,
		workerManifestText,
		workerManifestSha256: manifestSha256,
		workerSha256: String(worker.workerHash).replace(/^sha256:/u, ''),
		workerManifest: worker.manifest,
	};
}

export async function resolveCertifiedPythonInputs(wheelInput: string, receiptInput: string, workerInput: string, manifestInput: string, expectedWorkerReleaseTag: string): Promise<ResolvedPythonInputs> {
	const paths = await Promise.all([wheelInput, receiptInput, workerInput, manifestInput].map(async (path) => {
		const actual = await realpath(path);
		const metadata = await lstat(path);
		if (!metadata.isFile() || metadata.isSymbolicLink() || actual !== path) throw new Error('Python benchmark inputs must be regular files without symlink paths.');
		return actual;
	}));
	const [wheel, receiptPath, worker, workerManifestPath] = paths as [string, string, string, string];
	const [wheelBytes, receiptValue, workerBytes, manifestValue, dockerfile] = await Promise.all([
		readFile(wheel), getJsonFile(receiptPath, 'Python candidate receipt'), readFile(worker), getJsonFile(workerManifestPath, 'worker manifest'),
		readFile(join(import.meta.dir, '../../../docker/toolbox/Dockerfile'), 'utf8'),
	]);
	const receipt = object(receiptValue);
	const manifest = object(manifestValue);
	const artifacts = Array.isArray(receipt?.artifacts) ? receipt.artifacts.map(object).filter((entry): entry is Record<string, unknown> => entry !== null) : [];
	const wheelAsset = artifacts.find((entry) => typeof entry.file === 'string' && entry.file.endsWith('.whl'));
	const assets = Array.isArray(manifest?.assets) ? manifest.assets.map(object).filter((entry): entry is Record<string, unknown> => entry !== null) : [];
	const workerAsset = assets.find((entry) => entry.target === 'linux-x64-glibc' && entry.filename === basename(worker));
	const consumers = Array.isArray(receipt?.consumers) ? receipt.consumers.map(object).filter((entry): entry is Record<string, unknown> => entry !== null) : [];
	const consumer = consumers.find((entry) => entry.platform === 'linux-x64-glibc');
	const wheelSha256 = digestBytes(wheelBytes);
	const workerSha256 = digestBytes(workerBytes);
	const versionPattern = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u;
	if (receipt?.schemaVersion !== 1 || receipt.component !== 'python' || typeof receipt.commit !== 'string' || !/^[a-f0-9]{40}$/u.test(receipt.commit)
		|| typeof receipt.version !== 'string' || !versionPattern.test(receipt.version) || receipt.commit !== manifest?.revision
		|| manifest?.schemaVersion !== 1 || typeof manifest.releaseTag !== 'string' || !/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(manifest.releaseTag)
		|| !/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(expectedWorkerReleaseTag) || manifest.releaseTag !== expectedWorkerReleaseTag
		|| typeof manifest.coreVersion !== 'string' || !versionPattern.test(manifest.coreVersion)
		|| !wheelAsset || wheelAsset.file !== basename(wheel) || wheelAsset.bytes !== wheelBytes.byteLength || wheelAsset.sha256 !== wheelSha256
		|| !workerAsset || workerAsset.bytes !== workerBytes.byteLength || workerAsset.sha256 !== workerSha256
		|| !consumer || !Array.isArray(consumer.archives) || !consumer.archives.includes(wheelSha256)) {
		throw new Error('Python wheel receipt, selected release tag, Linux worker manifest, and exact artifact bytes do not form one candidate identity.');
	}
	const pins = parseToolboxPins(dockerfile);
	return {
		wheel, receiptPath, worker, workerManifestPath,
		packageIdentity: { id: 'yampdf', language: 'python', version: receipt.version, artifact: basename(wheel), sha256: `sha256:${wheelSha256}` as Sha256, source: 'certified-candidate' },
		comparatorIdentity: { id: 'pypdf', language: 'python', version: pins.pypdfVersion, artifact: pins.pypdfWheelFilename, sha256: `sha256:${pins.pypdfWheelSha256}` as Sha256, source: 'public-release' },
	};
}

async function getJsonFile(path: string, label: string): Promise<unknown> {
	try { return JSON.parse(await readFile(path, 'utf8')) as unknown; }
	catch { throw new Error(`${label} is invalid JSON.`); }
}

function object(value: unknown): Record<string, unknown> | null {
	return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function exactString(value: unknown, label: string): string {
	if (typeof value !== 'string' || value.length === 0) throw new Error(`Missing ${label} in public provenance metadata.`);
	return value;
}

async function getBytes(url: string, maxBytes: number, accept = 'application/json'): Promise<Uint8Array> {
	const parsed = new URL(url);
	if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname)) throw new Error(`Refusing an unapproved provenance source: ${parsed.origin}`);
	const response = await fetch(parsed, { method: 'GET', redirect: 'follow', headers: {
		Accept: accept, 'User-Agent': 'YamPdf-benchmark-refresh', ...(parsed.hostname === 'api.github.com' && process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
	}, signal: AbortSignal.timeout(30_000) });
	const final = new URL(response.url);
	if (final.protocol !== 'https:' || !ALLOWED_HOSTS.has(final.hostname) || !response.ok) throw new Error(`Public provenance fetch failed (${response.status}): ${parsed.origin}`);
	const length = Number(response.headers.get('content-length'));
	if (Number.isFinite(length) && length > maxBytes) throw new Error(`Public provenance response exceeds its ${maxBytes}-byte limit.`);
	const bytes = new Uint8Array(await response.arrayBuffer());
	if (bytes.byteLength > maxBytes) throw new Error(`Public provenance response exceeds its ${maxBytes}-byte limit.`);
	return bytes;
}

async function getJson(url: string): Promise<unknown> {
	const bytes = await getBytes(url, MAX_METADATA_BYTES);
	try { return JSON.parse(Buffer.from(bytes).toString('utf8')) as unknown; }
	catch { throw new Error(`Public provenance endpoint returned invalid JSON: ${new URL(url).origin}`); }
}

async function downloadVerified(url: string, directory: string, filename: string, expectedSha256: string, expectedIntegrity?: string): Promise<string> {
	if (basename(filename) !== filename || !/^[a-f0-9]{64}$/u.test(expectedSha256)) throw new Error('Artifact filename or SHA-256 pin is invalid.');
	const bytes = await getBytes(url, MAX_PACKAGE_BYTES, url.startsWith('https://api.github.com/repos/Setasign/') ? 'application/vnd.github+json' : 'application/octet-stream');
	const actualSha = digestBytes(bytes).replace(/^sha256:/u, '');
	if (actualSha !== expectedSha256 || (expectedIntegrity && !npmPackageIntegrityMatches(bytes, expectedIntegrity))) {
		throw new Error(`Downloaded artifact failed its immutable digest: ${filename}`);
	}
	await mkdir(directory, { recursive: true });
	const path = join(directory, filename);
	await writeFile(path, bytes, { flag: 'wx' });
	return path;
}

function parsePublishedNpmRelease(value: unknown): { latestVersion: string; latestTarball: string; latestIntegrity: string } {
	const root = object(value);
	const distTags = object(root?.['dist-tags']);
	const latestVersion = exactString(distTags?.latest, 'npm latest dist-tag');
	const versions = object(root?.versions);
	const latest = object(versions?.[latestVersion]);
	const latestDist = object(latest?.dist);
	const latestTarball = exactString(latestDist?.tarball, 'npm latest tarball');
	const latestIntegrity = exactString(latestDist?.integrity, 'npm latest integrity');
	const registryUrl = new URL(latestTarball);
	if (registryUrl.origin !== 'https://registry.npmjs.org' || !latestIntegrity.startsWith('sha512-')) throw new Error('npm latest points outside the approved registry or lacks SHA-512 integrity.');
	if (root?.name !== 'yampdf') throw new Error('npm registry response is for the wrong package.');
	return { latestVersion, latestTarball, latestIntegrity };
}

function parseSha256Sums(text: string): Map<string, string> {
	const result = new Map<string, string>();
	for (const line of text.split(/\r?\n/u)) {
		if (!line.trim()) continue;
		const match = /^([a-f0-9]{64})\s+\*?([^\s]+)$/u.exec(line.trim());
		if (!match || result.has(match[2]!)) throw new Error('GitHub release SHA256SUMS is invalid or has duplicate asset names.');
		result.set(match[2]!, match[1]!);
	}
	return result;
}

async function stageWorkerRelease(projectTag: string, commit: string, coreVersion: string | null, directory: string) {
	const releaseValue = await getJson(`https://api.github.com/repos/CartagoGit/yampdf/releases/tags/${encodeURIComponent(projectTag)}`);
	const release = object(releaseValue);
	const publishedAt = release?.published_at;
	if (release?.tag_name !== projectTag || release.draft !== false || typeof publishedAt !== 'string' || !Number.isFinite(Date.parse(publishedAt)) || !Array.isArray(release.assets)) {
		throw new Error('The exact project GitHub release is not public or has invalid release metadata.');
	}
	const assets = new Map<string, { url: string; size: number }>();
	for (const raw of release.assets) {
		const asset = object(raw);
		if (typeof asset?.name === 'string' && typeof asset.browser_download_url === 'string' && Number.isSafeInteger(asset.size)) {
			assets.set(asset.name, { url: asset.browser_download_url, size: asset.size as number });
		}
	}
	const manifestAsset = assets.get('worker-assets.json');
	const sumsAsset = assets.get('SHA256SUMS');
	const workerName = 'yampdf-worker-linux-x64-glibc';
	const workerAsset = assets.get(workerName);
	if (!manifestAsset || !sumsAsset || !workerAsset) throw new Error('Project release lacks the certified worker manifest, checksum list, or Linux x64 worker.');
	const sumsBytes = await getBytes(sumsAsset.url, 1024 * 1024, 'text/plain');
	const sums = parseSha256Sums(Buffer.from(sumsBytes).toString('utf8'));
	const manifestHash = sums.get('worker-assets.json');
	const workerHash = sums.get(workerName);
	if (!manifestHash || !workerHash) throw new Error('Project release SHA256SUMS does not cover the expected worker files.');
	const manifestPath = await downloadVerified(manifestAsset.url, directory, 'worker-assets.json', manifestHash);
	const workerPath = await downloadVerified(workerAsset.url, directory, workerName, workerHash);
	if ((await readFile(workerPath)).byteLength !== workerAsset.size) throw new Error('Downloaded worker asset size differs from GitHub release metadata.');
	const manifest = object(JSON.parse(await readFile(manifestPath, 'utf8')) as unknown);
	const workerRows = Array.isArray(manifest?.assets) ? manifest.assets.map(object) : [];
	const worker = workerRows.find((row) => row?.target === 'linux-x64-glibc' && row.filename === workerName);
	if (manifest?.schemaVersion !== 1 || manifest.releaseTag !== projectTag || manifest.revision !== commit || (coreVersion !== null && manifest.coreVersion !== coreVersion)
		|| !worker || worker.sha256 !== workerHash) throw new Error('Certified worker manifest identity disagrees with the verified project publication receipt.');
	return { workerPath, manifestPath, workerHash: `sha256:${workerHash}` as Sha256, manifest };
}

const STRESS_WORKER_TARGET = 'linux-x64-glibc';

export function verifyFileStressWorkerIdentity(
	manifestValue: unknown,
	expected: { projectTag: string; revision: string; coreVersion: string },
	worker: { filename: string; bytes: number; sha256: string },
) {
	const manifest = parseWorkerAssetManifest(manifestValue);
	const asset = manifest.assets.find(({ target }) => target === STRESS_WORKER_TARGET);
	if (manifest.releaseTag !== expected.projectTag || manifest.revision !== expected.revision
		|| manifest.coreVersion !== expected.coreVersion || !asset || asset.filename !== worker.filename
		|| asset.bytes !== worker.bytes || `sha256:${asset.sha256}` !== worker.sha256) {
		throw new Error('Native file stress worker bytes and manifest disagree with the exact certified project release.');
	}
	return { ...expected, ...worker, target: asset.target };
}

export async function stageFileStressWorkerRelease(root: string, projectTag: string, directory: string) {
	workerAssetUrl(projectTag, STRESS_WORKER_TARGET);
	const ref = `refs/tags/${projectTag}`;
	if (git(['cat-file', '-t', ref], root).trim() !== 'tag') {
		throw new Error('Native file stress requires an annotated project release tag.');
	}
	const revision = git(['rev-parse', '--verify', `${ref}^{commit}`], root).trim();
	git(['merge-base', '--is-ancestor', revision, 'refs/remotes/origin/main'], root);
	const coreVersion = npmReleaseVersionsAt(revision, root).core;
	if (!coreVersion) throw new Error('The tagged project release has no core version in its release ledger.');
	const staged = await stageWorkerRelease(projectTag, revision, coreVersion, directory);
	const manifestDigest = digestBytes(await readFile(staged.manifestPath));
	const identity = verifyFileStressWorkerIdentity(staged.manifest, { projectTag, revision, coreVersion }, {
		filename: basename(staged.workerPath),
		bytes: (await lstat(staged.workerPath)).size,
		sha256: staged.workerHash,
	});
	return { path: staged.workerPath, manifestPath: staged.manifestPath, manifestDigest, identity };
}

export function verifyCurrentPublicNpmReceipt(root: string, ledgerValue: unknown): { receipt: PublicationReceipt; coreVersion: string } {
	const ledger = object(ledgerValue);
	const receipt = object(object(ledger?.publicationReceipts)?.ts) as unknown as PublicationReceipt | null;
	const component = object(object(ledger?.components)?.ts);
	const published = object(ledger?.published);
	const workflow = receipt?.workflow;
	if (!receipt || receipt.registry !== 'npm' || receipt.package !== 'yampdf'
		|| typeof receipt.version !== 'string' || !tryParseVersion(receipt.version)
		|| receipt.version !== component?.publishedVersion || receipt.version !== published?.ts
		|| typeof receipt.projectTag !== 'string' || !receipt.projectTag.startsWith('v') || !tryParseVersion(receipt.projectTag.slice(1))
		|| receipt.componentTag !== `ts/v${receipt.version}` || !/^[a-f0-9]{40}$/u.test(receipt.commit)
		|| receipt.file !== `yampdf-${receipt.version}.tgz` || receipt.tarball !== `https://registry.npmjs.org/yampdf/-/${receipt.file}`
		|| !/^[a-f0-9]{64}$/u.test(receipt.sha256) || !/^sha512-[A-Za-z0-9+/]+={0,2}$/u.test(receipt.integrity)
		|| !Number.isSafeInteger(receipt.bytes) || receipt.bytes <= 0
		|| workflow?.repository !== 'CartagoGit/yampdf' || workflow.path !== '.github/workflows/publish-npm.yml'
		|| !Number.isSafeInteger(workflow.run) || workflow.run < 1 || !Number.isSafeInteger(workflow.attempt) || workflow.attempt < 1
		|| !/^sha256:[a-f0-9]{64}$/u.test(workflow.artifactDigest)) {
		throw new Error('The TypeScript publication receipt does not match the current certified npm publication.');
	}
	for (const tag of [receipt.projectTag, receipt.componentTag]) {
		const ref = `refs/tags/${tag}`;
		if (git(['cat-file', '-t', ref], root).trim() !== 'tag'
			|| git(['rev-parse', '--verify', `${ref}^{commit}`], root).trim() !== receipt.commit) {
			throw new Error('The npm publication tags must be annotated and point to their certified publication commit.');
		}
	}
	git(['merge-base', '--is-ancestor', receipt.commit, 'refs/remotes/origin/main'], root);
	const versions = npmReleaseVersionsAt(receipt.commit, root);
	if (versions.ts !== receipt.version || !versions.core || !tryParseVersion(versions.core)) {
		throw new Error('The certified npm publication commit lacks the recorded TypeScript or core version.');
	}
	return { receipt, coreVersion: versions.core };
}

export async function resolveCurrentPublicNpmInputs(root: string, ledgerValue: unknown, lockValue: unknown): Promise<ResolvedNpmInputs> {
	const lock = object(lockValue) as unknown as NpmPackageLock | null;
	if (!lock || lock.schemaVersion !== 1 || lock.comparator !== 'pdf-lib'
		|| lock.registry !== 'https://registry.npmjs.org' || !Array.isArray(lock.packages)) {
		throw new Error('The comparator package lock is invalid.');
	}
	const { receipt, coreVersion } = verifyCurrentPublicNpmReceipt(root, ledgerValue);
	const latest = parsePublishedNpmRelease(await getJson('https://registry.npmjs.org/yampdf'));
	if (latest.latestVersion !== receipt.version || latest.latestTarball !== receipt.tarball || latest.latestIntegrity !== receipt.integrity) {
		throw new AwaitingPublicationVerification(latest.latestVersion, receipt.version);
	}
	const comparator = lock.packages.find(({ name }) => name === 'pdf-lib');
	if (!comparator || comparator.version !== lock.version || comparator.sha256.length !== 64
		|| new Set(lock.packages.map(({ name }) => name)).size !== lock.packages.length) throw new Error('The locked pdf-lib comparator identity is inconsistent.');
	for (const pkg of lock.packages) {
		const url = new URL(pkg.tarball);
		if (url.origin !== lock.registry || !url.pathname.endsWith(`-${pkg.version}.tgz`) || basename(pkg.filename) !== pkg.filename
			|| !/^[a-f0-9]{64}$/u.test(pkg.sha256) || !/^sha512-[A-Za-z0-9+/]+={0,2}$/u.test(pkg.integrity)) {
			throw new Error(`Invalid npm comparator provenance for ${pkg.name}.`);
		}
	}
	return {
		receipt, lock, coreVersion,
		packageIdentity: { id: 'yampdf', language: 'javascript', version: receipt.version, artifact: receipt.file, sha256: `sha256:${receipt.sha256}` as Sha256, source: 'public-registry', integrity: receipt.integrity },
		comparatorIdentity: { id: 'pdf-lib', language: 'javascript', version: comparator.version, artifact: comparator.filename, sha256: `sha256:${comparator.sha256}` as Sha256, source: 'public-registry', integrity: comparator.integrity },
	};
}

export async function stageResolvedPublicNpmInputs(resolved: ResolvedNpmInputs, directory: string): Promise<StagedNpmInputs> {
	const { receipt, lock } = resolved;
	const stageDir = join(directory, 'inputs');
	const tarball = await downloadVerified(receipt.tarball, stageDir, receipt.file, receipt.sha256, receipt.integrity);
	if ((await readFile(tarball)).byteLength !== receipt.bytes) throw new Error('Downloaded YamPdf npm tarball size differs from its certified publication receipt.');
	const archivesDirectory = join(stageDir, 'npm-archives');
	for (const pkg of lock.packages) await downloadVerified(pkg.tarball, archivesDirectory, pkg.filename, pkg.sha256, pkg.integrity);
	const worker = await stageWorkerRelease(receipt.projectTag, receipt.commit, resolved.coreVersion, join(stageDir, 'worker'));
	return { ...resolved, directory: stageDir, tarball, archivesDirectory, worker: worker.workerPath, workerManifest: worker.manifestPath };
}

export function verifyPublicPhpSource(ledger: unknown, metadata: unknown) {
	const state = object(ledger);
	const receipt = object(object(state?.publicationReceipts)?.php);
	const version = exactString(receipt?.version, 'Composer version');
	const commit = exactString(receipt?.commit, 'Composer revision');
	const workerTag = exactString(receipt?.workerReleaseTag, 'Composer worker release');
	const workerRevision = exactString(receipt?.workerRevision, 'Composer worker revision');
	const coreVersion = exactString(receipt?.coreVersion, 'Composer worker version');
	const proof = object(receipt?.publicDefaultConsumer);
	const packages = object(object(metadata)?.packages)?.['yampdf/yampdf'];
	const latest = Array.isArray(packages) ? object(packages[0]) : null;
	const source = object(latest?.source);
	if (!receipt || !['verified-composer-p2-publication', 'verified-packagist-publication'].includes(String(receipt.kind))
		|| receipt.registry !== 'packagist' || receipt.package !== 'yampdf/yampdf' || !tryParseVersion(version)
		|| object(state?.published)?.php !== version || object(object(state?.components)?.php)?.publishedVersion !== version
		|| receipt.componentTag !== `php/v${version}` || receipt.composerTag !== version || !/^[a-f0-9]{40}$/u.test(commit)
		|| proof?.commit !== commit || proof.version !== version || !/^[a-f0-9]{64}$/u.test(String(proof.sha256))
		|| !/^v\d+\.\d+\.\d+$/u.test(workerTag) || !/^[a-f0-9]{40}$/u.test(workerRevision) || !tryParseVersion(coreVersion)
		|| latest?.name !== 'yampdf/yampdf' || latest.version !== version || source?.type !== 'git'
		|| source.url !== 'https://github.com/CartagoGit/yampdf.git' || source.reference !== commit) {
		throw new Error('Public Packagist source and verified Composer publication do not match.');
	}
	return { version, commit, workerTag, workerRevision, coreVersion };
}

export async function stagePublicPhpInputs(root: string, directory: string) {
	const source = verifyPublicPhpSource(await getJsonFile(join(root, 'releases/state.json'), 'release ledger'),
		await getJson('https://repo.packagist.org/p2/yampdf/yampdf.json'));
	const { version, commit, workerTag, workerRevision, coreVersion } = source;
	for (const tag of [version, `php/v${version}`]) {
		const ref = `refs/tags/${tag}`;
		if (git(['cat-file', '-t', ref], root).trim() !== 'tag'
			|| git(['rev-parse', '--verify', `${ref}^{commit}`], root).trim() !== commit) throw new Error('Mismatched public Composer release tags.');
	}
	git(['merge-base', '--is-ancestor', commit, 'refs/remotes/origin/main'], root);
	const composer = JSON.parse(git(['show', `${commit}:composer.json`], root));
	if (composer.name !== 'yampdf/yampdf' || composer.version !== version) throw new Error('Invalid public Composer manifest.');
	// Export the exact Packagist Git source and autoload tree, without workspace files or unrelated applications.
	await mkdir(directory, { recursive: true });
	const archive = join(directory, 'yampdf-composer.zip');
	git(['archive', '--format=zip', `--output=${archive}`, commit, '--', 'composer.json', 'product/yampdf/bindings/php'], root);
	const worker = await stageWorkerRelease(workerTag, workerRevision, coreVersion, directory);
	const bundled = JSON.parse(git(['show', `${commit}:product/yampdf/bindings/php/src/worker-assets.json`], root));
	if (JSON.stringify(bundled) !== JSON.stringify(worker.manifest)) throw new Error('Published worker differs from the PHP SDK worker manifest.');
	return { ...source, archive, worker };
}

export async function stagePhpComparator(directory: string, pin: { archive: string; filename: string; sha256: string }) {
	return downloadVerified(pin.archive, directory, pin.filename, pin.sha256);
}
