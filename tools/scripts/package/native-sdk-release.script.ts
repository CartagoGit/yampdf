import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync, copyFileSync, lstatSync } from 'node:fs';
import { join, resolve } from 'node:path';
import distribution from '../../../releases/distribution.json';
import { NATIVE_NOTICE_PATHS } from '../../../libs/native/platform-package.service.ts';
import { ROOT } from '../release/engine/registry.helper.ts';
import { tryParseVersion } from '../release/engine/version.helper.ts';
import { missingReleaseAssets } from './npm-release.script.ts';
import { NATIVE_CORE_SBOM_FILE, verifyNativeCoreSbom } from './native-sbom.service.ts';
import { verifyRegistryCandidateProvenance } from './registry-candidate-provenance.script.ts';
import { githubReleaseRevisionPattern, releaseAssetChecksum, releaseAssetLimit } from './release-asset-plan.service.ts';

const channel = distribution.releaseAssets.nativeSdk;
const { repository, target, workflow, maximumArchiveBytes } = channel;
const hexDigest = /^[a-f0-9]{64}$/u;
const digest = (data: Uint8Array | string): string => createHash('sha256').update(data).digest('hex');
const coreAsset = (version: string): string => `yampdf-native-sdk-${target}-${version}.tar.gz`;
const evidenceName = (archive: string): string => `${archive}.evidence.json`;

type Git = (args: readonly string[], root: string) => string;
const git: Git = (args, root) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

interface Request {
	projectTag: string;
	coreTag: string;
	promotion: number;
	commit: string;
}
interface CertifiedRelease extends Request {
	certifiedCandidate: string;
	version: string;
	tree: string;
	abiVersion: number;
}
type RecordValue = Record<string, unknown>;
function record(value: unknown): RecordValue {
	return value && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : {};
}

export function certifyNativeSdkRelease(
	identity: Request, root = ROOT, readGit = git, verifyCandidate = verifyRegistryCandidateProvenance,
	expectedMain?: string,
): CertifiedRelease {
	const { projectTag, coreTag, promotion, commit } = identity;
	if (!projectTag.startsWith('v') || !tryParseVersion(projectTag.slice(1))
		|| !coreTag.startsWith('core/v') || !tryParseVersion(coreTag.slice(6))
		|| !Number.isSafeInteger(promotion) || promotion < 1 || !githubReleaseRevisionPattern.test(commit)) {
		throw new Error('Expected canonical project and core tags, a promotion number, and an exact main commit');
	}
	if (expectedMain && expectedMain !== commit) {
		throw new Error('Native SDK dispatch main commit changed before workflow execution');
	}
	if (readGit(['rev-parse', 'HEAD'], root) !== commit
		|| readGit(['rev-parse', 'refs/remotes/origin/main'], root) !== commit) {
		throw new Error('The publication checkout must match canonical main');
	}
	const projectRef = `refs/tags/${projectTag}`;
	if (readGit(['cat-file', '-t', projectRef], root) !== 'tag'
		|| readGit(['rev-parse', '--verify', `${projectRef}^{commit}`], root) !== commit
		|| `v${JSON.parse(readGit(['show', `${commit}:package.json`], root)).version}` !== projectTag) {
		throw new Error('The annotated project tag must match the certified project release');
	}
	const core = verifyCandidate({ component: 'core', tag: coreTag, pullRequest: promotion }, root);
	if (core.commit !== commit || core.tag !== coreTag || core.pullRequest !== promotion
		|| !githubReleaseRevisionPattern.test(core.certifiedCandidate)) {
		throw new Error('The component promotion does not match the project release');
	}
	const tree = readGit(['rev-parse', `${commit}^{tree}`], root);
	const compatibility = JSON.parse(readGit(['show', `${commit}:releases/compatibility.json`], root));
	if (!githubReleaseRevisionPattern.test(tree) || compatibility.components?.core?.version !== core.version
		|| !Number.isSafeInteger(compatibility.abiVersion) || compatibility.abiVersion < 0) {
		throw new Error('The certified core compatibility manifest does not match the release');
	}
	return { ...identity, certifiedCandidate: core.certifiedCandidate, version: core.version, tree, abiVersion: compatibility.abiVersion };
}

const fixedMembers = [
	'LICENSE', 'README.md', 'THIRD-PARTY.md', NATIVE_NOTICE_PATHS.readme, NATIVE_NOTICE_PATHS.inventory,
	'native-sdk.json', NATIVE_CORE_SBOM_FILE, 'yampdf-engine', 'libyampdf.so', 'include/yampdf.h',
	'lib/cmake/YamPdf/YamPdfConfig.cmake', 'lib/cmake/YamPdf/YamPdfConfigVersion.cmake',
	'core/contract/job.schema.json', 'core/contract/compatibility.json',
	'core/toolchain/chrome-headless-shell.json', 'core/toolchain/dart-sass.json',
	'licenses/jpeg-decoder/LICENSE-APACHE', 'licenses/jpeg-decoder/LICENSE-MIT',
	'licenses/jpeg-encoder/LICENSE-APACHE', 'licenses/jpeg-encoder/LICENSE-MIT', 'licenses/jpeg-encoder/LICENSE-IJG',
];
const noticeMember = /^licenses\/native\/[a-zA-Z0-9._+-]+\/(?:LICENSE|[a-zA-Z0-9._+-]+\.crate)$/u;

const maximumArchiveEntries = 256;
const maximumMemberBytes = 16 * 1024 * 1024;
const maximumUnpackedBytes = 32 * 1024 * 1024;
const maximumManifestBytes = 256 * 1024;
const manifests = new Set(['native-sdk.json', 'SHA256SUMS', NATIVE_NOTICE_PATHS.inventory, NATIVE_CORE_SBOM_FILE]);

function verifyArchive(path: string, release: CertifiedRelease) {
	const prefix = `${coreAsset(release.version).slice(0, -7)}/`;
	const tar = (args: string[]) => execFileSync('tar', args, {
		env: { ...process.env, LC_ALL: 'C', TAR_OPTIONS: '' }, maxBuffer: maximumMemberBytes, timeout: 15_000,
	});
	const entries = tar(['-tzf', path]).toString().trimEnd().split('\n');
	if (entries.length > maximumArchiveEntries) throw new Error('Native archive exceeds the entry-count limit');
	const metadata = tar(['--numeric-owner', '--full-time', '-tvzf', path]).toString().trimEnd().split('\n');
	if (entries.length !== metadata.length || new Set(entries).size !== entries.length) {
		throw new Error('Native archive contains duplicate or inconsistent entries');
	}
	const sizes = new Map<string, number>();
	let unpackedBytes = 0;
	for (const [index, name] of entries.entries()) {
		const match = /^([d-])\S*\s+\d+\/\d+\s+(\d+)\s/u.exec(metadata[index]!);
		const member = name.slice(prefix.length);
		const size = Number(match?.[2]);
		const directory = name.endsWith('/');
		if (!name.startsWith(prefix) || /(?:^|\/)\.{1,2}(?:\/|$)/u.test(member)
			|| match?.[1] !== (directory ? 'd' : '-') || !Number.isSafeInteger(size) || (directory && size !== 0)) {
			throw new Error('Native archive contains an indirect or unqualified entry');
		}
		if (size > (manifests.has(member) ? maximumManifestBytes : maximumMemberBytes)) {
			throw new Error(`Native archive member exceeds its byte limit: ${member}`);
		}
		unpackedBytes += size;
		if (unpackedBytes > maximumUnpackedBytes) throw new Error('Native archive exceeds the unpacked-byte limit');
		if (!directory) sizes.set(member, size);
	}
	const files = [...sizes.keys()];
	const directories = new Set(files.flatMap((file) => file.split('/').slice(0, -1)
		.map((_, index, parts) => parts.slice(0, index + 1).join('/') + '/')));
	if (entries.some((entry) => entry.endsWith('/') && entry !== prefix && !directories.has(entry.slice(prefix.length)))) {
		throw new Error('Native archive contains an unexpected directory');
	}
	const permitted = new Set([...fixedMembers, 'SHA256SUMS']);
	if ([...permitted].some((file) => !files.includes(file))
		|| files.some((file) => !permitted.has(file) && !noticeMember.test(file))) {
		throw new Error('Native archive inventory contains an unexpected or missing file');
	}
	const read = (file: string): Buffer => {
		const bytes = tar(['-xOzf', path, `${prefix}${file}`]);
		if (bytes.length !== sizes.get(file)) throw new Error(`Native archive member has inconsistent length: ${file}`);
		return bytes;
	};
	const inventory = read('SHA256SUMS');
	const hashes = new Map<string, string>();
	for (const line of inventory.toString().trimEnd().split('\n')) {
		const match = /^([a-f0-9]{64})  (\S+)$/u.exec(line);
		if (!match || match[2] === 'SHA256SUMS' || !files.includes(match[2]!) || hashes.has(match[2]!)) {
			throw new Error('Invalid native archive checksum inventory');
		}
		hashes.set(match[2]!, match[1]!);
	}
	if (hashes.size !== files.length - 1) throw new Error('Native archive checksum coverage is incomplete');
	for (const [file, hash] of hashes) {
		if (digest(read(file)) !== hash) throw new Error(`Native archive member digest mismatch for ${file}`);
	}
	const manifest = JSON.parse(read('native-sdk.json').toString());
	if (manifest.schemaVersion !== 1 || manifest.kind !== 'yampdf-native-sdk' || manifest.target !== target
		|| manifest.version !== release.version || manifest.abiVersion !== release.abiVersion
		|| manifest.source?.commit !== release.commit || manifest.source?.tree !== release.tree) {
		throw new Error('Native archive does not identify the certified source, version and qualified platform');
	}
	const notices = JSON.parse(read(NATIVE_NOTICE_PATHS.inventory).toString());
	if (notices.schemaVersion !== 1 || !Array.isArray(notices.notices)) throw new Error('Invalid native notice inventory');
	const covered = new Set<string>();
	for (const notice of notices.notices) {
		for (const [file, hash] of [[notice.licensePath, notice.licenseSha256], [notice.sourcePath, notice.sourceSha256]]) {
			if (!noticeMember.test(file) || covered.has(file) || hashes.get(file) !== hash || !hexDigest.test(hash)) {
				throw new Error('Native notice inventory does not match the archive');
			}
			covered.add(file);
		}
	}
	if (files.filter((file) => noticeMember.test(file)).some((file) => !covered.has(file))) {
		throw new Error('Unlisted native notice member');
	}
	const dependencies = verifyNativeCoreSbom(read(NATIVE_CORE_SBOM_FILE).toString(), {
		version: release.version, target: 'x86_64-unknown-linux-gnu', librarySha256: hashes.get('libyampdf.so')!,
	});
	const browser = JSON.parse(read('core/toolchain/chrome-headless-shell.json').toString());
	const engine = { version: browser.version, sha256: browser.targets?.[target]?.sha256 };
	if (typeof engine.version !== 'string' || !engine.version || !hexDigest.test(engine.sha256)) {
		throw new Error('Native archive lacks its pinned browser source');
	}
	return { inventorySha256: digest(inventory), hashes, dependencies, engine };
}

function verifyConsumer(raw: unknown, release: CertifiedRelease, archive: ReturnType<typeof verifyArchive>, rawReceipt: boolean) {
	const proof = record(raw);
	const identity = record(proof.archiveEvidence);
	const source = record(identity.source);
	if (proof.schemaVersion !== 2 || proof.kind !== 'native-sdk-private-consumer' || proof.target !== target
		|| proof.version !== release.version || identity.abiVersion !== release.abiVersion
		|| source.commit !== release.commit || source.tree !== release.tree
		|| proof.engineVersion !== archive.engine.version || proof.engineArchiveSha256 !== archive.engine.sha256
		|| (rawReceipt && (typeof proof.engineSha256 !== 'string' || !hexDigest.test(proof.engineSha256)
			|| typeof proof.engineActivationSha256 !== 'string' || !hexDigest.test(proof.engineActivationSha256)))
		|| proof.nativeCoreDependencyCount !== archive.dependencies || proof.cmakeLink !== 'YamPdf::YamPdf'
		|| proof.buildNetwork !== 'none' || proof.consumerNetwork !== 'none' || proof.consumerIsolation !== 'docker'
		|| proof.oracle !== 'qpdf+pdftotext' || proof.incompatibleVersionRejected !== true || proof.scratchRemoved !== true) {
		throw new Error('Expected the exact isolated native SDK consumer receipt');
	}
	const runtimePinPaths = ['core/toolchain/chrome-headless-shell.json', 'core/toolchain/dart-sass.json'];
	const runtimePins = record(identity.runtimePins);
	const expected = [
		[proof.librarySha256, 'libyampdf.so'], [proof.headerSha256, 'include/yampdf.h'],
		[proof.cmakeConfigSha256, 'lib/cmake/YamPdf/YamPdfConfig.cmake'],
		[proof.cmakeVersionConfigSha256, 'lib/cmake/YamPdf/YamPdfConfigVersion.cmake'],
		[proof.nativeCoreSbomSha256, NATIVE_CORE_SBOM_FILE], [identity.manifestSha256, 'native-sdk.json'],
		[identity.engineHelperSha256, 'yampdf-engine'],
		...runtimePinPaths.map((file) => [runtimePins[file], file] as const),
	] as const;
	if (expected.some(([hash, file]) => typeof file !== 'string' || hash !== archive.hashes.get(file))) {
		throw new Error('Consumer digest differs from the native archive');
	}
	const consumers = Array.isArray(proof.consumers) ? proof.consumers.map(record) : [];
	if (consumers.length !== 2) throw new Error('Expected both C99 and C++11 consumer proofs');
	const results = [];
	for (const [index, [language, standard]] of [['C', 'c99'], ['CXX', 'c++11']].entries()) {
		const consumer = consumers[index]!;
		const invocations = Array.isArray(consumer.invocations) ? consumer.invocations.map(record) : [];
		if (consumer.language !== language || consumer.standard !== standard || consumer.invalidJobRejected !== true
			|| consumer.emptyOfflineCacheError !== 'ENGINE_UNAVAILABLE' || invocations.length !== 2) {
			throw new Error(`Missing portable PDF proof for ${standard}`);
		}
		const qualifiedInvocations = [];
		for (const [phase, engineSource, invocation] of [
			['cold', 'explicit', invocations[0]!], ['warm', 'verified-user-cache', invocations[1]!],
		] as const) {
			const documents = Array.isArray(invocation.documents) ? invocation.documents.map(record) : [];
			const pids = record(invocation.postContainerEngineExit).finalPids;
			if (invocation.phase !== phase || invocation.engineSource !== engineSource || !Array.isArray(pids) || pids.length
				|| documents.length !== 2 || documents.some((pdf, i) => pdf.pages !== i + 1 || pdf.geometry !== 'A5'
					|| (rawReceipt && (typeof pdf.sha256 !== 'string' || !hexDigest.test(pdf.sha256))))) {
				throw new Error(`Incomplete ${standard} ${phase} PDF and cleanup proof`);
			}
			qualifiedInvocations.push({
				phase, engineSource, postContainerEngineExit: { finalPids: [] },
				documents: documents.map(({ pages, geometry }) => ({ pages, geometry })),
			});
		}
		results.push({ language, standard, invalidJobRejected: true, emptyOfflineCacheError: 'ENGINE_UNAVAILABLE',
			invocations: qualifiedInvocations });
	}
	// Timings, temporary runtime paths and rendered PDF digests belong to the private
	// receipt. The signed release evidence is stable on a retry of the same archive.
	return {
		schemaVersion: 2, kind: proof.kind, target, version: release.version,
		archiveEvidence: {
			source: { commit: release.commit, tree: release.tree },
			abiVersion: release.abiVersion,
			manifestSha256: archive.hashes.get('native-sdk.json')!,
			engineHelperSha256: archive.hashes.get('yampdf-engine')!,
			runtimePins: Object.fromEntries(runtimePinPaths.map((file) => [file, archive.hashes.get(file)!])),
		},
		engineVersion: archive.engine.version, engineArchiveSha256: archive.engine.sha256,
		librarySha256: proof.librarySha256, headerSha256: proof.headerSha256,
		cmakeConfigSha256: proof.cmakeConfigSha256, cmakeVersionConfigSha256: proof.cmakeVersionConfigSha256,
		nativeCoreSbomSha256: proof.nativeCoreSbomSha256, nativeCoreDependencyCount: archive.dependencies,
		cmakeLink: proof.cmakeLink, buildNetwork: proof.buildNetwork, consumerNetwork: proof.consumerNetwork,
		consumerIsolation: proof.consumerIsolation, oracle: proof.oracle,
		incompatibleVersionRejected: true, scratchRemoved: true, consumers: results,
	};
}

export function nativeSdkEvidence(archivePath: string, receipt: unknown, release: CertifiedRelease, rawReceipt = true) {
	const archive = lstatSync(archivePath);
	if (!archive.isFile() || !archive.size || archive.size > maximumArchiveBytes) throw new Error('Native archive exceeds the authorized size budget');
	const members = verifyArchive(archivePath, release);
	const consumer = verifyConsumer(receipt, release, members, rawReceipt);
	return {
		schemaVersion: 1, kind: 'yampdf-native-sdk-release', ...release, target,
		archive: { name: coreAsset(release.version), bytes: archive.size, sha256: digest(readFileSync(archivePath)) },
		inventorySha256: members.inventorySha256,
		sbomSha256: members.hashes.get(NATIVE_CORE_SBOM_FILE)!,
		consumer,
	};
}

export function stageNativeSdk(archive: string, receipt: string, directory: string, release: CertifiedRelease): void {
	const evidence = nativeSdkEvidence(archive, JSON.parse(readFileSync(receipt, 'utf8')), release);
	mkdirSync(directory);
	copyFileSync(archive, join(directory, evidence.archive.name));
	const checksum = releaseAssetChecksum(evidence.archive.name, evidence.archive.sha256);
	writeFileSync(join(directory, checksum.name), checksum.text, { flag: 'wx' });
	writeFileSync(join(directory, evidenceName(evidence.archive.name)), JSON.stringify(evidence, null, 2) + '\n', { flag: 'wx' });
}

interface GitHubAsset { name: string; digest: string | null; state?: string; size?: number }
interface GitHubRelease { id: number; tag_name: string; draft: boolean; immutable: boolean; body: string | null }
type Attest = (path: string, commit: string) => void;

function verifyAttestation(path: string, commit: string): void {
	execFileSync('gh', ['attestation', 'verify', path, '--repo', repository,
		'--signer-workflow', `${repository}/.github/workflows/${workflow}`,
		'--source-ref', 'refs/heads/main', '--source-digest', commit, '--signer-digest', commit, '--deny-self-hosted-runners'],
	{ stdio: 'inherit', timeout: 60_000 });
}

export async function attachNativeSdk(
	directory: string, release: CertifiedRelease, token: string, request: typeof fetch = fetch, attest: Attest = verifyAttestation,
): Promise<void> {
	const archiveName = coreAsset(release.version);
	const evidenceFile = evidenceName(archiveName);
	const archivePath = join(directory, archiveName);
	const approvedNames = [archiveName, `${archiveName}.sha256`, evidenceFile];
	if (readdirSync(directory).sort().join('\n') !== approvedNames.sort().join('\n')
		|| approvedNames.some((name) => !lstatSync(join(directory, name)).isFile())) {
		throw new Error('Native asset directory differs from the approved asset inventory');
	}
	const raw = readFileSync(join(directory, evidenceFile), 'utf8');
	const supplied = JSON.parse(raw);
	const evidence = nativeSdkEvidence(archivePath, supplied.consumer, release, false);
	const checksum = releaseAssetChecksum(archiveName, evidence.archive.sha256);
	const files = new Map([
		[archiveName, evidence.archive.sha256], [checksum.name, checksum.sha256], [evidenceFile, digest(raw)],
	]);
	if (raw !== JSON.stringify(evidence, null, 2) + '\n'
		|| readFileSync(join(directory, checksum.name), 'utf8') !== checksum.text) {
		throw new Error('Native archive, evidence or checksum differs from the approved asset inventory');
	}
	for (const name of files.keys()) attest(join(directory, name), release.commit);

	const repositoryPath = `/repos/${repository}`;
	const api = `https://api.github.com${repositoryPath}`;
	const json = async <T>(url: string, body?: Blob): Promise<T> => {
		const response = await request(url, {
			method: body ? 'POST' : 'GET', body,
			headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json',
				...(body && { 'Content-Type': body.type }) },
			redirect: 'error', signal: AbortSignal.timeout(body ? 120_000 : 30_000),
		});
		if (!response.ok) {
			await response.body?.cancel();
			throw new Error(`GitHub native release request failed (HTTP ${response.status})`);
		}
		return await response.json() as T;
	};
	const lookup = async (tag: string): Promise<GitHubRelease> => {
		const ref = await json<{ ref: string; object: { type: string; sha: string } }>(
			`${api}/git/ref/${encodeURIComponent(`tags/${tag}`)}`,
		);
		if (ref.ref !== `refs/tags/${tag}` || ref.object.type !== 'tag' || !githubReleaseRevisionPattern.test(ref.object.sha)) {
			throw new Error(`Expected the exact annotated GitHub tag ${tag}`);
		}
		const annotated = await json<{ sha: string; tag: string; object: { type: string; sha: string } }>(
			`${api}/git/tags/${ref.object.sha}`,
		);
		if (annotated.sha !== ref.object.sha || annotated.tag !== tag || annotated.object.type !== 'commit'
			|| annotated.object.sha !== release.commit) throw new Error(`GitHub tag ${tag} does not identify the certified main commit`);
		const current = await json<GitHubRelease>(`${api}/releases/tags/${encodeURIComponent(tag)}`);
		if (!Number.isSafeInteger(current.id) || current.id < 1 || current.tag_name !== tag || current.draft !== false) {
			throw new Error(`Expected the public GitHub release for ${tag}`);
		}
		return current;
	};
	const project = await lookup(release.projectTag);
	const core = await lookup(release.coreTag);
	const coreUrl = `https://github.com/${repository}/releases/tag/`;
	if (!project.body?.includes(`(${coreUrl}${release.coreTag})`)
		&& !project.body?.includes(`(${coreUrl}${encodeURIComponent(release.coreTag)})`)) {
		throw new Error('The public project release must link to the matching core release');
	}

	const assetPath = `/releases/${core.id}/assets`;
	const existing: GitHubAsset[] = [];
	for (let page = 1; ; page++) {
		const batch = await json<GitHubAsset[]>(`${api}${assetPath}?per_page=100&page=${page}`);
		existing.push(...batch);
		if (existing.length > releaseAssetLimit) throw new Error('GitHub Release asset count exceeds the limit');
		if (batch.length < 100) break;
	}
	const missing = missingReleaseAssets(files, existing);
	const bodies = new Map([...files.keys()].map((name) =>
		[name, Bun.file(join(directory, name), { type: 'application/octet-stream' })]));
	for (const { name, state, size } of existing) {
		const body = bodies.get(name);
		if (body && (state !== 'uploaded' || size !== body.size)) {
			throw new Error(`The release already has a conflicting asset named ${name} with unexpected state or size`);
		}
	}
	if (missing.length === 0) return;
	if (core.immutable !== false || existing.length + missing.length > releaseAssetLimit) {
		throw new Error('The core release cannot accept the authorized assets');
	}
	for (const name of missing) {
		const body = bodies.get(name)!;
		const published = await json<GitHubAsset>(`https://uploads.github.com${repositoryPath}${assetPath}?name=${encodeURIComponent(name)}`, body);
		if (published.name !== name || published.digest !== `sha256:${files.get(name)}`
			|| published.state !== 'uploaded' || published.size !== body.size) {
			throw new Error(`GitHub returned an unexpected upload receipt for ${name}`);
		}
	}
}

if (import.meta.main) {
	const [mode, projectTag, coreTag, promotion, ...args] = process.argv.slice(2);
	const commit = process.env.GITHUB_SHA ?? '';
	if (!projectTag || !coreTag || !promotion || !/^[1-9]\d*$/u.test(promotion)
		|| process.env.GITHUB_REPOSITORY !== repository || process.env.GITHUB_REF !== 'refs/heads/main'
		|| process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch'
		|| process.env.GITHUB_WORKFLOW_REF !== `${repository}/.github/workflows/${workflow}@refs/heads/main`
		|| process.env.GITHUB_ACTIONS !== 'true') {
		throw new Error('Native SDK publishing requires a canonical main workflow dispatch with both tags and the promotion');
	}
	const release = certifyNativeSdkRelease({ projectTag, coreTag, promotion: Number(promotion), commit },
		ROOT, git, verifyRegistryCandidateProvenance, process.env.EXPECTED_MAIN);
	if (mode === 'certify' && args.length === 0) console.log(JSON.stringify(release));
	else if (mode === 'stage' && args.length === 3) stageNativeSdk(args[0]!, args[1]!, args[2]!, release);
	else if (mode === 'attach' && args.length === 1 && process.env.GH_TOKEN) {
		await attachNativeSdk(resolve(args[0]!), release, process.env.GH_TOKEN);
	} else throw new Error('Usage: native-sdk-release.script.ts certify|stage|attach PROJECT_TAG CORE_TAG PROMOTION [archive receipt directory|directory]');
}
