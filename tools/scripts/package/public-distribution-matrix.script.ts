/** Read-only release inventory. Public availability and fresh consumer certification are different evidence. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { NATIVE_DISTRIBUTION_SUPPORT_PATH, nativeDistributionLanes, nativeSdkInstallation, nativeSdkReleaseAsset, type DistributionSupportInventory } from '../../../libs/package-downloads/native-distribution.service.ts';
import { matchesRubyPublicConsumer, rubyRegistryVersion } from '../../../libs/package-downloads/ruby-public-evidence.service.ts';
import { githubReleaseAssetsUrl, loadPackageManifests, resolvePackageDistributions, type DistributionInputs } from '../../../libs/package-downloads/downloads.registry.ts';
import { git, readFile, resolveRevision, ROOT, tagRevision } from '../release/engine/git.helper.ts';
import { tryParseVersion } from '../release/engine/version.helper.ts';
import { hasStandaloneCrateCli, matchesStandaloneCrateCli } from './crates-public-consumer-proof.script.ts';
import distributionCatalog from '../../../releases/distribution.json';
import { nativeSdkEvidence } from './native-sdk-release.script.ts';
import { releaseAssetChecksum } from './release-asset-plan.service.ts';
import { missingDistributionBootstrapLanes } from './public-distribution-bootstrap.service.ts';
import { readPublicConsumerReceipt, validateMavenConsumerReceipt } from './public-consumer-receipt.service.ts';

const usage = 'Usage: bun tools/scripts/package/public-distribution-matrix.script.ts --tag=vPROJECT_VERSION [--live --output=ABS_NEW_CHECKPOINT_JSON [--component=ID] [--python-candidate=DIR] [--java-candidate=DIR]] | --verify-run=CHECKPOINT_JSON';
const commitPattern = /^[a-f0-9]{40}$/u;
const componentIdPattern = /^[a-z][a-z0-9-]*$/u;

type TaggedCompatibility = NonNullable<DistributionInputs['compatibility']> & { abiVersion: number };
type Receipt = Record<string, unknown>;
interface ReleaseIdentity { tag: string; commit: string }
interface MatrixLane {
	id: string;
	version: string;
	registry: string;
	packageName: string | null;
	registryUrl: string | null;
	componentTag: string;
	componentCommit: string;
	availability: 'verified-publication' | 'pending-publication' | 'pending-native-distribution';
	installation: { url: string; command: string } | null;
	recordedReceiptSha256: string | null;
	consumerCertification: 'pending';
	requiresNativeCli?: boolean;
	nativeArchive?: { name: string; bytes: number; sha256: string };
}

function versionFromProjectTag(tag: string): string {
	if (!tag.startsWith('v') || !tryParseVersion(tag.slice(1))) throw new Error('Expected canonical project version tag');
	return tag.slice(1);
}

function readTaggedJson<T>(revision: string, path: string, root: string): T {
	const content = readFile(revision, path, root);
	if (content === null) throw new Error(`Tagged release is missing ${path}`);
	return JSON.parse(content) as T;
}

function resolveAnnotatedTag(tag: string, ancestorOf: string, root: string): string {
	const ref = `refs/tags/${tag}`;
	if (!/^[\w./-]+$/u.test(tag) || git(['cat-file', '-t', ref], root).trim() !== 'tag') {
		throw new Error(`Expected annotated release tag ${tag}`);
	}
	const revision = tagRevision(ref, root);
	if (!commitPattern.test(revision)) throw new Error(`Invalid commit for ${tag}`);
	git(['merge-base', '--is-ancestor', revision, ancestorOf], root);
	return revision;
}

export function planPublicDistribution(tag: string, root = ROOT, ledgerRevision = 'HEAD') {
	const version = versionFromProjectTag(tag);
	const release: ReleaseIdentity = { tag, commit: resolveAnnotatedTag(tag, 'refs/remotes/origin/main', root) };
	const ledgerCommit = resolveRevision(ledgerRevision, root);
	const state = readTaggedJson<DistributionInputs['state']>(ledgerCommit, 'releases/state.json', root);
	if (state.lastRelease.tag !== tag || state.lastRelease.revision !== release.commit) {
		throw new Error('Matrix targets the latest recorded project release and its exact tag commit');
	}
	const project = readTaggedJson<{ version: string }>(release.commit, 'package.json', root);
	if (project.version !== version) throw new Error('Tagged project manifest version differs from release tag');
	const components = readTaggedJson<DistributionInputs['components']>(release.commit, 'releases/components.json', root);
	const distribution = readTaggedJson<DistributionInputs['distribution']>(release.commit, 'releases/distribution.json', root);
	const compatibility = readTaggedJson<TaggedCompatibility>(release.commit, 'releases/compatibility.json', root);
	const manifest = (path: string): string => {
		const content = readFile(release.commit, path, root);
		if (content === null) throw new Error(`Tagged release is missing package manifest ${path}`);
		return content;
	};
	const manifests = loadPackageManifests(root, components, distribution, manifest);
	const projected = resolvePackageDistributions(root, { components, distribution, compatibility, state, manifests });
	const lanes: MatrixLane[] = [];
	for (const [id, definition] of Object.entries(components.components)) {
		if (!definition.publishable || definition.registry === null) continue;
		if (!componentIdPattern.test(id)) throw new Error(`Invalid release component ID ${id}`);
		const row = projected.find(entry => entry.identity.componentId === id);
		const released = state.components[id as keyof typeof state.components];
		const carried = compatibility.components[id]?.version;
		if (!row?.configuredRegistry || !row.identity.packageName || !row.identity.registryUrl || !carried
			|| !tryParseVersion(carried) || released?.releasedVersion !== carried || row.carriedVersion !== carried) {
			throw new Error(`Tagged and recorded package identity differs for ${id}`);
		}
		const componentTag = `${definition.tagPrefix}${carried}`;
		const componentCommit = resolveAnnotatedTag(componentTag, release.commit, root);
		if (componentCommit !== released.releasedCommit) throw new Error(`Recorded component commit differs from ${componentTag}`);
		const receipt = state.publicationReceipts?.[id as keyof typeof state.publicationReceipts];
		const publicInstall = row.installation.kind === 'published' && row.installation.version === carried
			&& row.verifiedPublishedVersion === carried && receipt?.version === carried && receipt.commit === componentCommit
			? { url: row.installation.url, command: row.installation.command }
			: null;
		let nativeCliRequirement;
		if (id === 'core') {
			const cargoManifest = definition.manifest && readFile(componentCommit, definition.manifest, root);
			if (!cargoManifest) throw new Error('Tagged Rust component is missing its exact Cargo manifest');
			nativeCliRequirement = { requiresNativeCli: hasStandaloneCrateCli(cargoManifest) };
		}
		lanes.push({ id, version: carried, registry: row.configuredRegistry, packageName: row.identity.packageName,
			registryUrl: row.identity.registryUrl, componentTag, componentCommit,
			availability: publicInstall ? 'verified-publication' : 'pending-publication', installation: publicInstall,
			recordedReceiptSha256: publicInstall ? createHash('sha256').update(JSON.stringify(receipt)).digest('hex') : null,
			consumerCertification: 'pending', ...nativeCliRequirement });
	}
	const support = readTaggedJson<DistributionSupportInventory>(release.commit, NATIVE_DISTRIBUTION_SUPPORT_PATH, root);
	const coreLane = lanes.find(lane => lane.id === 'core');
	const core = coreLane ? { version: coreLane.version, componentTag: coreLane.componentTag, componentCommit: coreLane.componentCommit } : null;
	const taggedChannel = distribution.releaseAssets?.nativeSdk;
	const receipt = core ? object(state.nativeSdkPublications?.[core.version]) : {};
	const native = nativeDistributionLanes(support, core, lanes.map(({ id }) => id),
		taggedChannel?.repository === nativeChannel.repository ? { ...taggedChannel, receipt } : undefined);
	const nativeProject = { ...release, abiVersion: compatibility.abiVersion };
	if (native.length && (!Number.isSafeInteger(nativeProject.abiVersion) || nativeProject.abiVersion < 0)) {
		throw new Error('Native distribution must identify a released ABI');
	}
	let source: NativeSource | null | undefined;
	for (const lane of native) {
		const pending: MatrixLane = { id: lane.id, registry: lane.registry, version: lane.version,
			componentTag: lane.componentTag, componentCommit: lane.componentCommit, packageName: null,
			availability: 'pending-native-distribution', registryUrl: null, installation: null,
			recordedReceiptSha256: null, consumerCertification: 'pending' };
		if (lane.availability === 'verified-publication' && source === undefined) source = resolveNativeSource(pending, nativeProject, root);
		const archive = object(receipt.archive);
		if (lane.availability === 'verified-publication' && source && receipt.projectTag === source.projectTag
			&& Number.isSafeInteger(receipt.promotion) && Number(receipt.promotion) > 0
			&& sha256(receipt.publicEvidenceSha256) && typeof archive.name === 'string' && typeof archive.bytes === 'number') {
			const asset = nativeSdkReleaseAsset(lane, nativeChannel.repository, nativeChannel.target);
			lanes.push({ ...pending, availability: 'verified-publication', registryUrl: asset.releaseUrl,
				installation: lane.installation, recordedReceiptSha256: receipt.publicEvidenceSha256,
				nativeArchive: { name: archive.name, bytes: archive.bytes, sha256: lane.sha256 } });
		} else lanes.push(pending);
	}
	if (!lanes.length) throw new Error('No public distribution channels declared by the tagged release');
	return { schemaVersion: 1, kind: 'public-distribution-plan', release: { ...release, version, abiVersion: compatibility.abiVersion },
		ledgerCommit, complete: false, pendingBootstrap: missingDistributionBootstrapLanes(lanes, Object.keys(distribution.stagedPublishers ?? {})), lanes } as const;
}

interface LiveOptions {
	output: string;
	component?: string;
	pythonCandidate?: string;
	javaCandidate?: string;
}

interface PublicAttempt {
	proof?: Receipt;
	unavailable?: string;
}

function object(value: unknown): Receipt {
	return value && typeof value === 'object' && !Array.isArray(value) ? value as Receipt : {};
}
const sha256 = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);

function matchesArchiveInventory(proof: unknown, receipt: unknown): boolean {
	if (!Array.isArray(proof) || !Array.isArray(receipt) || proof.length !== receipt.length || !proof.length) return false;
	return receipt.every(asset => {
		const item = object(asset);
		return proof.filter(file => {
			const seen = object(file);
			return seen.file === item.file && seen.bytes === item.bytes && seen.sha256 === item.sha256;
		}).length === 1;
	});
}

export function matchesPublicConsumer(lane: MatrixLane, receipt: Receipt, proof: Receipt): boolean {
	if (proof.scratchRemoved !== true || (proof.registryWrites !== undefined && proof.registryWrites !== 0)) return false;
	if (lane.id === 'ruby') return matchesRubyPublicConsumer(lane, receipt, proof);
	const cold = object(proof.cold);
	const warm = object(proof.warm);
	const recordedArchive = object(receipt.publicArchive);
	const recordedConsumer = object(receipt.publicConsumer);
	if (lane.id === 'core') {
		return proof.kind === 'crates-public-default-consumer' && proof.registry === 'crates.io' && proof.package === lane.packageName
			&& proof.version === lane.version && proof.commit === lane.componentCommit && sha256(receipt.archiveSha256)
			&& matchesStandaloneCrateCli(proof.nativeCli, lane.version, lane.requiresNativeCli === true)
			&& matchesStandaloneCrateCli(recordedConsumer.nativeCli, lane.version, lane.requiresNativeCli === true)
			&& proof.archiveSha256 === receipt.archiveSha256 && proof.defaultRender === true && proof.inspectPages === 1
			&& proof.mergedPages === 2 && proof.save === true && proof.geometry === 'A5' && proof.oracle === 'qpdf+pdftotext'
			&& proof.cleanup === true && cold.network === 'bridge' && warm.network === 'none' && proof.warmNetwork === 'none'
			&& [proof.cargoLockSha256, proof.engineRecordSha256, proof.engineBinarySha256, cold.sha256, warm.sha256,
				cold.mergedSha256, warm.mergedSha256].every(sha256)
			&& proof.coldPdfSha256 === cold.sha256 && proof.warmPdfSha256 === warm.sha256 && proof.mergedPdfSha256 === warm.mergedSha256;
	}
	if (lane.id === 'dotnet') {
		const worker = object(proof.worker);
		const engine = object(proof.engine);
		const oldWorker = object(recordedConsumer.worker);
		const oldEngine = object(recordedConsumer.engine);
		const phasePassed = (phase: Receipt, mode: string) => typeof phase.bytes === 'number' && phase.bytes > 0
			&& phase.log === `managed ${mode} passed: ${phase.bytes} bytes` && sha256(phase.sha256) && sha256(phase.mergedSha256) && phase.mergedPages === 2;
		return proof.kind === 'dotnet-public-installed-default-render-v1' && proof.version === lane.version
			&& proof.source === lane.componentCommit && proof.status === 'passed' && proof.origin === 'https://api.nuget.org/v3/index.json'
			&& sha256(recordedArchive.sha256) && proof.packageSha256 === recordedArchive.sha256
			&& receipt.repositorySignaturesVerified === true && sha256(proof.manifestSha256) && proof.manifestSha256 === recordedConsumer.manifestSha256
			&& sha256(worker.sha256) && worker.sha256 === oldWorker.sha256 && worker.revision === oldWorker.revision
			&& sha256(engine.archiveSha256) && engine.archiveSha256 === oldEngine.archiveSha256 && engine.version === oldEngine.version
			&& sha256(engine.binarySha256) && sha256(engine.recordSha256)
			&& cold.network === 'bridge' && warm.network === 'none' && phasePassed(cold, 'cold') && phasePassed(warm, 'warm');
	}
	const network = object(proof.network);
	if (proof.result !== 'passed' || network.cold !== 'bridge' || network.warm !== 'none') return false;
	if (lane.id === 'java') {
		const archives = Array.isArray(receipt.archives) ? receipt.archives.map(object) : [];
		const jar = archives.find(archive => archive.name === `${lane.packageName?.split(':')[1]}-${lane.version}.jar`);
		const pom = archives.find(archive => archive.name === `${lane.packageName?.split(':')[1]}-${lane.version}.pom`);
		const { certifiedCandidate, workerManifestSha256, workerSha256, engineVersion, engineArchiveSha256 } = recordedConsumer;
		if (!lane.packageName || !sha256(jar?.sha256) || !sha256(pom?.sha256) || !sha256(workerManifestSha256)
			|| !sha256(workerSha256) || !sha256(engineArchiveSha256) || typeof engineVersion !== 'string'
			|| typeof certifiedCandidate !== 'string' || !commitPattern.test(certifiedCandidate)) return false;
		try {
			validateMavenConsumerReceipt(proof, { origin: 'public', package: lane.packageName, version: lane.version,
				commit: lane.componentCommit, promotion: certifiedPromotion(receipt, 'packagePromotion'), certifiedCandidate,
				jarSha256: jar.sha256, pomSha256: pom.sha256, workerManifestSha256, workerSha256, engineVersion, engineArchiveSha256 });
			return true;
		} catch { return false; }
	}
	if (proof.expectedVersion !== lane.version || proof.expectedCommit !== lane.componentCommit
		|| cold.qpdf !== 'passed' || warm.qpdf !== 'passed') return false;
	const registry = object(proof.registry);
	switch (lane.id) {
		case 'ts':
			return proof.protocol === 'public-installed-default-render-v1' && proof.kind === 'npm'
				&& registry.installed === lane.version && typeof receipt.integrity === 'string' && registry.integrity === receipt.integrity;
		case 'php':
			return proof.protocol === 'public-installed-default-render-v1' && proof.kind === 'php'
				&& String(registry.installed).replace(/^v/u, '') === lane.version
				&& object(registry.source).reference === lane.componentCommit && object(registry.dist).reference === lane.componentCommit;
		case 'go':
			return proof.protocol === 'go-public-installed-default-render-v1' && registry.module === lane.packageName
				&& registry.proxy === 'https://proxy.golang.org' && registry.version === `v${lane.version}`
				&& typeof receipt.nestedTag === 'string' && proof.nestedTag === receipt.nestedTag && typeof recordedArchive.sha256 === 'string'
				&& registry.archiveSha256 === recordedArchive.sha256 && registry.sum === recordedArchive.sum && registry.goModSum === recordedArchive.goModSum;
		case 'python':
			return proof.protocol === 'python-public-installed-default-render-v1' && proof.origin === 'public'
				&& registry.index === 'https://pypi.org/simple' && registry.installed === receipt.pep440Version
				&& matchesArchiveInventory(registry.files, receipt.files);
		default:
			return false;
	}
}

function certifiedPromotion(receipt: Receipt, key: 'promotion' | 'packagePromotion'): number {
	const promotion = receipt[key];
	if (typeof promotion !== 'number' || !Number.isSafeInteger(promotion) || promotion < 1) {
		throw new Error('Public receipt has no certified package promotion');
	}
	return promotion;
}

async function attemptPublicConsumer(lane: MatrixLane, receipt: Receipt, proofPath: string, options: LiveOptions, root: string): Promise<PublicAttempt> {
	const common = { version: lane.version, commit: lane.componentCommit, output: proofPath, live: true };
	switch (lane.id) {
		case 'core': {
			const { proveCrateConsumer } = await import('./crates-public-consumer-proof.script.ts');
			if (!sha256(receipt.archiveSha256)) throw new Error('Public crate receipt is missing exact archive hash');
			return { proof: await proveCrateConsumer({ version: lane.version, commit: lane.componentCommit, archiveSha256: receipt.archiveSha256 }, root) };
		}
		case 'ruby': {
			const archive = object(receipt.publicArchive);
			const version = rubyRegistryVersion(lane.version);
			if (!version || !sha256(archive.sha256)) throw new Error('Public Ruby receipt is missing exact gem identity');
			const { proveRuby } = await import('./ruby-default-proof.script.ts');
			return { proof: await proveRuby({ ...common, version, sha256: archive.sha256, candidate: undefined }, root) };
		}
		case 'ts':
		case 'php': {
			const { producePublicConsumerProof } = await import('./public-consumer-proof.script.ts');
			return { proof: await producePublicConsumerProof({ ...common, kind: lane.id === 'ts' ? 'npm' : 'php', exact: false }, root) };
		}
		case 'go': {
			const { provePublicGo } = await import('./go-public-consumer-proof.script.ts');
			return { proof: await provePublicGo({ ...common, promotion: certifiedPromotion(receipt, 'promotion') }, root) };
		}
		case 'dotnet': {
			const { proveDotnet } = await import('./dotnet-default-proof.script.ts');
			proveDotnet({ version: lane.version, output: proofPath, sourceCommit: lane.componentCommit });
			return { proof: await readConsumerProof(proofPath) };
		}
		case 'python': {
			if (!options.pythonCandidate) return { unavailable: 'Exact PyPI candidate archive and receipt required' };
			const { producePublicConsumerProof } = await import('./public-consumer-proof.script.ts');
			return { proof: await producePublicConsumerProof({
				...common, kind: 'python', exact: false, candidate: options.pythonCandidate, promotion: certifiedPromotion(receipt, 'packagePromotion'),
			}, root) };
		}
		case 'java': {
			if (!options.javaCandidate) return { unavailable: 'Exact Maven candidate bundle and receipt required' };
			const { proveMavenConsumer } = await import('./maven-public-consumer-proof.script.ts');
			return { proof: await proveMavenConsumer('public', {
				directory: options.javaCandidate, tag: lane.componentTag, promotion: certifiedPromotion(receipt, 'packagePromotion'),
			}, root) };
		}
		default:
			return { unavailable: 'No independent public consumer runner is available for this channel' };
	}
}

async function readConsumerProof(path: string): Promise<Receipt> {
	const file = Bun.file(path);
	if (file.size < 1 || file.size > 1024 * 1024) throw new Error('Unexpected public consumer proof size');
	return object(await file.json());
}

const nativeChannel = distributionCatalog.releaseAssets.nativeSdk;
const nativeApi = `https://api.github.com/repos/${nativeChannel.repository}`;
type NativeRelease = Parameters<typeof nativeSdkEvidence>[2];
type NativeSource = Omit<NativeRelease, 'certifiedCandidate' | 'promotion'>;
type NativeProof = ReturnType<typeof nativeSdkEvidence>;
interface NativeAttempt {
	evidence?: NativeProof;
	consumer?: Receipt;
	publicEvidenceSha256?: string;
	attestationBundleSha256?: Record<string, string>;
	unavailable?: string;
}

function resolveNativeSource(lane: MatrixLane, project: ReleaseIdentity & { abiVersion: number }, root: string): NativeSource | null {
	const commit = lane.componentCommit;
	const config = readTaggedJson<{ releaseAssets?: { nativeSdk?: Partial<typeof nativeChannel> } }>(
		commit, 'releases/distribution.json', root,
	).releaseAssets?.nativeSdk;
	if (!config || (Object.keys(nativeChannel) as Array<keyof typeof nativeChannel>).some(key => config[key] !== nativeChannel[key])
		|| readFile(commit, `.github/workflows/${nativeChannel.workflow}`, root) === null) return null;
	const projectTag = `v${readTaggedJson<{ version: string }>(commit, 'package.json', root).version}`;
	versionFromProjectTag(projectTag);
	const compatibility = readTaggedJson<TaggedCompatibility>(commit, 'releases/compatibility.json', root);
	if (resolveAnnotatedTag(projectTag, project.commit, root) !== commit || compatibility.abiVersion !== project.abiVersion
		|| compatibility.components.core?.version !== lane.version) {
		throw new Error('The native SDK source does not match the recorded project and core releases');
	}
	return { projectTag, coreTag: lane.componentTag, version: lane.version, commit,
		tree: git(['rev-parse', `${commit}^{tree}`], root).trim(), abiVersion: compatibility.abiVersion };
}

async function anonymousNativeDownload(url: string, limit: number, request: typeof fetch): Promise<Buffer | null> {
	let current = new URL(url);
	for (let redirects = 0; redirects < 4; redirects++) {
		if (current.protocol !== 'https:' || current.username || current.password || current.port
			|| !['api.github.com', 'github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com'].includes(current.hostname)) {
			throw new Error('Unexpected public native asset origin');
		}
		const response = await request(current, {
			credentials: 'omit', redirect: 'manual', signal: AbortSignal.timeout(90_000),
			headers: { Accept: current.hostname === 'api.github.com' ? 'application/vnd.github+json' : 'application/octet-stream',
				...(current.hostname === 'api.github.com' ? { 'X-GitHub-Api-Version': '2022-11-28' } : {}) },
		});
		if (response.status >= 300 && response.status < 400) {
			const location = response.headers.get('location');
			await response.body?.cancel();
			if (!location || current.hostname === 'api.github.com') throw new Error('Unexpected public native asset redirect');
			current = new URL(location, current);
			continue;
		}
		if (!response.ok || !response.body) {
			await response.body?.cancel();
			if (response.status === 404) return null;
			throw new Error(`Public native asset request failed (HTTP ${response.status})`);
		}
		const reader = response.body.getReader();
		const chunks: Uint8Array[] = [];
		let size = 0;
		try {
			for (;;) {
				const { value, done } = await reader.read();
				if (done) break;
				size += value.length;
				if (size > limit) throw new Error('Public native asset exceeds its allowed byte limit');
				chunks.push(value);
			}
			return Buffer.concat(chunks, size);
		} finally { await reader.cancel(); }
	}
	throw new Error('Public native asset has too many redirects');
}

const publicDigest = (bytes: Uint8Array | string): string => createHash('sha256').update(bytes).digest('hex');
async function nativeJson(url: string, request: typeof fetch) {
	const bytes = await anonymousNativeDownload(url, 4 * 1024 * 1024, request);
	return bytes && JSON.parse(bytes.toString()) as unknown;
}

function attestNativeSubjects(workdir: string, source: NativeSource, subjects: ReadonlyMap<string, string>) {
	const ghConfig = join(workdir, 'github-config');
	mkdirSync(ghConfig);
	const env: NodeJS.ProcessEnv = {
		...process.env, GH_CONFIG_DIR: ghConfig, GH_PROMPT_DISABLED: '1', XDG_CACHE_HOME: join(workdir, 'trust-cache'),
	};
	for (const name of ['GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN', 'GH_HOST']) delete env[name];
	const rootPath = join(workdir, 'trusted-root.jsonl');
	const trusted = execFileSync('gh', ['attestation', 'trusted-root', '--hostname', 'github.com'], { env, timeout: 60_000 });
	writeFileSync(rootPath, trusted, { flag: 'wx' });
	for (const [file, bundle] of subjects) {
		execFileSync('gh', ['attestation', 'verify', file, '--repo', nativeChannel.repository,
			'--bundle', bundle, '--custom-trusted-root', rootPath,
			'--signer-workflow', `${nativeChannel.repository}/.github/workflows/${nativeChannel.workflow}`,
			'--source-ref', 'refs/heads/main', '--source-digest', source.commit, '--signer-digest', source.commit,
			'--deny-self-hosted-runners'], { env, timeout: 60_000 });
	}
}

function qualifyNativeInstallation(extracted: string, workdir: string, root: string): Receipt {
	const verification = object(JSON.parse(execFileSync(process.execPath, ['run', 'fetch-engine', 'verify'], {
		cwd: root, encoding: 'utf8', timeout: 90_000,
	})));
	if (verification.ok !== true || typeof verification.path !== 'string' || !isAbsolute(verification.path)) {
		throw new Error('An existing verified pinned browser is required for native SDK qualification');
	}
	const output = join(workdir, 'native-consumer.json');
	execFileSync(process.execPath, ['tools/scripts/package/native-sdk-consumer.script.ts',
		`--package=${extracted}`, `--engine=${verification.path}`, `--output=${output}`], { cwd: root, timeout: 480_000 });
	return object(JSON.parse(readFileSync(output, 'utf8')));
}

export async function provePublicNativeSdk(source: NativeSource, scratch: string, root: string,
	request: typeof fetch = fetch, attest = attestNativeSubjects, qualify = qualifyNativeInstallation,
): Promise<NativeAttempt> {
	const remote = object(await nativeJson(`${nativeApi}/releases/tags/${encodeURIComponent(source.coreTag)}`, request));
	if (Object.keys(remote).length === 0) return { unavailable: 'Public native SDK core release is absent' };
	if (remote.tag_name !== source.coreTag || remote.draft !== false || typeof remote.id !== 'number'
		|| !Number.isSafeInteger(remote.id) || remote.id < 1) throw new Error('Unexpected public native SDK release');
	const tagRef = `tags/${source.coreTag}`;
	const ref = object(await nativeJson(`${nativeApi}/git/ref/${encodeURIComponent(tagRef)}`, request));
	const refObject = object(ref.object);
	if (ref.ref !== `refs/${tagRef}` || refObject.type !== 'tag'
		|| typeof refObject.sha !== 'string' || !commitPattern.test(refObject.sha)) throw new Error('Expected the annotated public native SDK tag');
	const annotated = object(await nativeJson(`${nativeApi}/git/tags/${refObject.sha}`, request));
	const annotatedObject = object(annotated.object);
	if (annotated.sha !== refObject.sha || annotated.tag !== source.coreTag || annotatedObject.type !== 'commit'
		|| annotatedObject.sha !== source.commit) throw new Error('Public native SDK tag moved away from its certified source');

	const asset = nativeSdkReleaseAsset({
		version: source.version, componentTag: source.coreTag, componentCommit: source.commit,
	}, nativeChannel.repository, nativeChannel.target);
	const names = [asset.filename, `${asset.filename}.sha256`, `${asset.filename}.evidence.json`];
	const assets = new Map<string, Receipt>();
	for (let page = 1; page <= 10; page++) {
		const entries = await nativeJson(githubReleaseAssetsUrl(remote.id, page), request);
		if (!Array.isArray(entries) || entries.length > 100) throw new Error('Unexpected public native SDK asset inventory');
		for (const entry of entries.map(object)) {
			if (typeof entry.name !== 'string' || !names.includes(entry.name)) continue;
			if (assets.has(entry.name)) throw new Error('Duplicate public native SDK asset');
			assets.set(entry.name, entry);
		}
		if (entries.length < 100) break;
	}
	if (assets.size !== names.length) return { unavailable: 'Public native SDK archive, checksum or evidence is absent' };

	const workdir = mkdtempSync(join(scratch, '.native-sdk-'));
	let result: NativeAttempt;
	try {
		const subjects = new Map<string, string>();
		for (const name of names) {
			const entry = assets.get(name)!;
			const limit = name === asset.filename ? nativeChannel.maximumArchiveBytes : 1024 * 1024;
			const url = asset.downloadUrl.replace(asset.filename, name);
			const encodedTagUrl = url.replace(`/download/${source.coreTag}/`, `/download/${encodeURIComponent(source.coreTag)}/`);
			if (entry.state !== 'uploaded' || typeof entry.size !== 'number' || !Number.isSafeInteger(entry.size)
				|| entry.size < 1 || entry.size > limit || typeof entry.digest !== 'string' || !entry.digest.startsWith('sha256:')
				|| !sha256(entry.digest.slice(7)) || (entry.browser_download_url !== url && entry.browser_download_url !== encodedTagUrl)) {
				throw new Error('Public native SDK asset metadata differs from the canonical release');
			}
			const bytes = await anonymousNativeDownload(url, limit, request);
			if (!bytes) return { unavailable: 'Public native SDK asset download is absent' };
			if (bytes.length !== entry.size || `sha256:${publicDigest(bytes)}` !== entry.digest) {
				throw new Error('Public native SDK asset digest or byte count changed');
			}
			const payload = object(await nativeJson(`${nativeApi}/attestations/${entry.digest}`, request));
			const bundles = Array.isArray(payload.attestations) ? payload.attestations.map(object).map(item => item.bundle) : [];
			if (!bundles.length) return { unavailable: 'Public native SDK attestation is absent' };
			if (bundles.some(bundle => !Object.keys(object(bundle)).length)) throw new Error('Invalid public native SDK attestation bundle');
			const file = join(workdir, name);
			const bundlePath = join(workdir, `${name}.bundle.jsonl`);
			writeFileSync(file, bytes, { flag: 'wx' });
			writeFileSync(bundlePath, bundles.map(bundle => JSON.stringify(bundle)).join('\n') + '\n', { flag: 'wx' });
			subjects.set(file, bundlePath);
		}
		attest(workdir, source, subjects);
		const archive = join(workdir, asset.filename);
		const evidencePath = join(workdir, names[2]!);
		const evidenceBytes = readFileSync(evidencePath, 'utf8');
		const signed = object(JSON.parse(evidenceBytes));
		if (typeof signed.promotion !== 'number' || !Number.isSafeInteger(signed.promotion) || signed.promotion < 1
			|| typeof signed.certifiedCandidate !== 'string' || !commitPattern.test(signed.certifiedCandidate)) {
			throw new Error('Native SDK evidence is missing its certified promotion');
		}
		const identity = { ...source, promotion: signed.promotion, certifiedCandidate: signed.certifiedCandidate };
		const evidence = nativeSdkEvidence(archive, signed.consumer, identity, false);
		const checksum = releaseAssetChecksum(asset.filename, evidence.archive.sha256);
		if (!isDeepStrictEqual(evidence, signed)
			|| readFileSync(join(workdir, checksum.name), 'utf8') !== checksum.text) {
			throw new Error('Public native SDK evidence or checksum differs from the downloaded archive');
		}
		execFileSync('tar', ['--no-same-owner', '--no-same-permissions', '--keep-old-files',
			'-xzf', archive, '-C', workdir], { env: { ...process.env, TAR_OPTIONS: '' }, timeout: 20_000 });
		const consumer = qualify(join(workdir, asset.filename.slice(0, -7)), workdir, root);
		const fresh = nativeSdkEvidence(archive, consumer, identity);
		if (!isDeepStrictEqual(fresh.consumer, evidence.consumer)) {
			throw new Error('Fresh native CMake evidence differs from the signed qualification');
		}
		result = {
			evidence, consumer, publicEvidenceSha256: publicDigest(evidenceBytes),
			attestationBundleSha256: Object.fromEntries([...subjects].map(([file, bundle]) =>
				[file.slice(workdir.length + 1), publicDigest(readFileSync(bundle))])),
		};
	} finally { rmSync(workdir, { recursive: true, force: true }); }
	return result;
}

/** Qualify both native languages against the exact released core and shared archive. */
export async function proveReleasedNativeSdk(tag: string, scratch: string, root = ROOT) {
	const plan = planPublicDistribution(tag, root);
	const lanes = plan.lanes.filter(lane => lane.registry === 'native-archive');
	const [c, cpp] = ['c', 'cpp'].map(id => lanes.find(lane => lane.id === id));
	if (!c || !cpp || lanes.length !== 2 || c.componentTag !== cpp.componentTag
		|| c.componentCommit !== cpp.componentCommit || c.version !== cpp.version) {
		throw new Error('Public native qualification requires both languages on the exact same released core');
	}
	const source = resolveNativeSource(c, plan.release, root);
	if (!source) throw new Error('Exact core release has no native publication channel');
	const result = await provePublicNativeSdk(source, scratch, root);
	if (!result.evidence || !result.publicEvidenceSha256 || !result.attestationBundleSha256) {
		throw new Error(result.unavailable ?? 'Verified public native SDK evidence is unavailable');
	}
	return {
		evidence: result.evidence,
		publicEvidenceSha256: result.publicEvidenceSha256,
		attestationBundleSha256: result.attestationBundleSha256,
	};
}

type ConsumerWorkerJob =
	| { kind: 'package'; args: Parameters<typeof attemptPublicConsumer> }
	| { kind: 'native'; args: [source: NativeSource, scratch: string, root: string] };

const consumerWorkerPurpose = 'yampdf-public-distribution-consumer';

function runConsumerWorker(job: Extract<ConsumerWorkerJob, { kind: 'package' }>): Promise<PublicAttempt>;
function runConsumerWorker(job: Extract<ConsumerWorkerJob, { kind: 'native' }>): Promise<NativeAttempt>;
function runConsumerWorker(job: ConsumerWorkerJob): Promise<PublicAttempt | NativeAttempt> {
	return new Promise((resolve, reject) => {
		const worker = new Worker(new URL(import.meta.url), { workerData: { purpose: consumerWorkerPurpose, job } });
		let result: PublicAttempt | NativeAttempt | undefined;
		let failure: unknown;
		worker.once('message', value => { result = value; });
		worker.once('messageerror', error => { failure = error; });
		worker.once('error', error => { failure = error; });
		// The exit event follows message delivery and the worker's proof cleanup.
		worker.once('exit', code => {
			if (code === 0 && result && !failure) resolve(result);
			else reject(failure ?? new Error('Public consumer worker exited without a successful response'));
		});
	});
}

const runPackageConsumer: typeof attemptPublicConsumer = (...args) => runConsumerWorker({ kind: 'package', args });
const runNativeConsumer = (...args: Extract<ConsumerWorkerJob, { kind: 'native' }>['args']) =>
	runConsumerWorker({ kind: 'native', args });

export async function provePublicDistribution(
	tag: string, options: LiveOptions, root = ROOT, attempt = runPackageConsumer, attemptNative = runNativeConsumer,
) {
	const { assertPublicProofOutput } = await import('./public-consumer-proof.script.ts');
	assertPublicProofOutput(root, options.output);
	for (const candidate of [options.pythonCandidate, options.javaCandidate]) {
		if (candidate !== undefined && !isAbsolute(candidate)) throw new Error('Candidate paths must be absolute');
	}
	const plan = planPublicDistribution(tag, root);
	if (options.component && !plan.lanes.some(lane => lane.id === options.component)) throw new Error('Unknown distribution component');
	const { publicationReceipts } = readTaggedJson<DistributionInputs['state']>(plan.ledgerCommit, 'releases/state.json', root);
	const scratch = mkdtempSync(join(dirname(options.output), '.matrix-proofs-'));
	let nativeRun: Promise<NativeAttempt> | undefined;
	const startedAt = new Date().toISOString();
	const observeLane = async (lane: MatrixLane) => {
		if (options.component && options.component !== lane.id) {
			return { ...lane, consumerCertification: 'not-selected' as const };
		}
		if (lane.registry === 'native-archive') {
			try {
				const source = resolveNativeSource(lane, plan.release, root);
				if (!source) {
					return { ...lane, consumerCertification: 'unavailable' as const, reason: 'Exact core release has no native publication channel' };
				}
				const native = await (nativeRun ??= attemptNative(source, scratch, root));
				if (!native.evidence || !native.consumer || !native.publicEvidenceSha256 || !native.attestationBundleSha256) {
					return { ...lane, consumerCertification: 'unavailable' as const, reason: native.unavailable ?? 'No exact public native receipt' };
				}
				const standard = lane.id === 'c' ? 'c99' : lane.id === 'cpp' ? 'c++11' : null;
				const consumers = Array.isArray(native.consumer.consumers) ? native.consumer.consumers.map(object) : [];
				const language = standard ? consumers.find(value => value.standard === standard) : null;
				if (!language || native.evidence.coreTag !== source.coreTag || native.evidence.commit !== source.commit
					|| native.evidence.version !== source.version || native.evidence.target !== nativeChannel.target
					|| native.consumer.scratchRemoved !== true || native.consumer.consumerNetwork !== 'none') {
					throw new Error('Public native SDK lane lacks its exact independent consumer');
				}
				const asset = nativeSdkReleaseAsset(lane, nativeChannel.repository, nativeChannel.target);
				if (native.evidence.archive.name !== asset.filename || !sha256(native.evidence.archive.sha256)
					|| !sha256(native.publicEvidenceSha256)) throw new Error('Public native archive identity changed');
				const observed = Array.isArray(language.invocations) ? language.invocations.map(object).map(invocation => ({
					phase: invocation.phase, engineSource: invocation.engineSource, launchToExitMs: invocation.launchToExitMs,
					documents: Array.isArray(invocation.documents) ? invocation.documents.map(object).map(({ pages, geometry, sha256 }) =>
						({ pages, geometry, sha256 })) : [],
				})) : [];
				const proof = { schemaVersion: 1, kind: 'native-sdk-public-cmake-consumer', id: lane.id, standard,
					source, archiveUrl: asset.downloadUrl, archive: native.evidence.archive,
					archiveInventorySha256: native.evidence.inventorySha256, sbomSha256: native.evidence.sbomSha256,
					attestation: { repository: nativeChannel.repository, workflow: nativeChannel.workflow,
						sourceCommit: source.commit, bundleSha256: native.attestationBundleSha256 },
					compilerVersion: language.compilerVersion, observed, scratchRemoved: true, network: { build: 'none', warm: 'none' } };
				const observedLane = { ...lane, availability: 'verified-publication' as const, registryUrl: asset.releaseUrl,
					installation: nativeSdkInstallation(asset, lane.id, native.evidence.archive.sha256), consumerCertification: 'passed' as const, proof,
					recordedReceiptSha256: native.publicEvidenceSha256, proofSha256: publicDigest(JSON.stringify(proof)) };
				verifyNativeReportLane(lane, observedLane, proof, plan.release, root);
				return observedLane;
			} catch (error) {
				return { ...lane, consumerCertification: 'failed' as const,
					reason: error instanceof Error ? error.message.split('\n')[0] : 'Public native consumer could not safely complete' };
			}
		}
		if (lane.availability !== 'verified-publication') {
			return { ...lane, consumerCertification: 'unavailable' as const, reason: 'No exact public receipt for this release' };
		}
		const receipt = object(publicationReceipts?.[lane.id as keyof typeof publicationReceipts]);
		try {
			const result = await attempt(lane, receipt, join(scratch, `${lane.id}.json`), options, root);
			if (result.unavailable) {
				return { ...lane, consumerCertification: 'unavailable' as const, reason: result.unavailable };
			} else if (result.proof && matchesPublicConsumer(lane, receipt, result.proof)) {
				return { ...lane, consumerCertification: 'passed' as const, proof: result.proof,
					proofSha256: createHash('sha256').update(JSON.stringify(result.proof)).digest('hex') };
			} else {
				return { ...lane, consumerCertification: 'failed' as const, reason: 'Public consumer evidence differs from the exact published receipt' };
			}
		} catch {
			return { ...lane, consumerCertification: 'failed' as const, reason: 'Public consumer could not safely complete' };
		}
	};
	const lanes: Awaited<ReturnType<typeof observeLane>>[] = [];
	try {
		// Isolate proof files and bound concurrent registry work while retaining report order.
		const concurrentConsumers = 2;
		let nextIndex = 0;
		const observeNext = async () => {
			while (nextIndex < plan.lanes.length) {
				const index = nextIndex++;
				lanes[index] = await observeLane(plan.lanes[index]!);
			}
		};
		const settled = await Promise.allSettled(Array.from({ length: concurrentConsumers }, observeNext));
		for (const result of settled) {
			if (result.status === 'rejected') throw result.reason;
		}
	} finally { rmSync(scratch, { recursive: true, force: true }); }
	const result = { ...plan, kind: 'public-distribution-consumer-run', startedAt, finishedAt: new Date().toISOString(),
		complete: plan.pendingBootstrap.length === 0 && lanes.every(lane => lane.consumerCertification === 'passed'), lanes };
	writeFileSync(options.output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
	return result;
}

function verifyNativeReportLane(lane: MatrixLane, report: Receipt, proof: Receipt,
	release: ReturnType<typeof planPublicDistribution>['release'], root: string) {
	const source = resolveNativeSource(lane, release, root);
	const asset = nativeSdkReleaseAsset(lane, nativeChannel.repository, nativeChannel.target);
	const standard = lane.id === 'c' ? 'c99' : 'c++11';
	const archive = object(proof.archive);
	const attestation = object(proof.attestation);
	const bundles = object(attestation.bundleSha256);
	const expectedSubjects = [asset.filename, `${asset.filename}.evidence.json`, `${asset.filename}.sha256`];
	if (!source || proof.schemaVersion !== 1 || proof.kind !== 'native-sdk-public-cmake-consumer'
		|| proof.id !== lane.id || proof.standard !== standard || !isDeepStrictEqual(proof.source, source)
		|| proof.archiveUrl !== asset.downloadUrl || report.registryUrl !== asset.releaseUrl
		|| archive.name !== asset.filename || !sha256(archive.sha256)
		|| (lane.nativeArchive !== undefined && (!isDeepStrictEqual(archive, lane.nativeArchive)
			|| report.recordedReceiptSha256 !== lane.recordedReceiptSha256))
		|| !Number.isSafeInteger(archive.bytes) || Number(archive.bytes) < 1 || Number(archive.bytes) > nativeChannel.maximumArchiveBytes
		|| !isDeepStrictEqual(report.installation, nativeSdkInstallation(asset, lane.id, archive.sha256))
		|| !sha256(proof.archiveInventorySha256) || !sha256(proof.sbomSha256) || !sha256(report.recordedReceiptSha256)
		|| attestation.repository !== nativeChannel.repository || attestation.workflow !== nativeChannel.workflow
		|| attestation.sourceCommit !== source.commit || Object.keys(bundles).length !== expectedSubjects.length
		|| !expectedSubjects.every(subject => sha256(bundles[subject]))
		|| proof.scratchRemoved !== true || !isDeepStrictEqual(proof.network, { build: 'none', warm: 'none' })) {
		throw new Error(`Public native report does not match the exact archive for ${lane.id}`);
	}
	const observed = proof.observed;
	if (!Array.isArray(observed) || observed.length !== 2) throw new Error(`Missing portable PDF proof for ${lane.id}`);
	for (const [index, [phase, engineSource]] of [['cold', 'explicit'], ['warm', 'verified-user-cache']].entries()) {
		const invocation = object(observed[index]);
		const documents = invocation.documents;
		if (invocation.phase !== phase || invocation.engineSource !== engineSource || !Array.isArray(documents)
			|| documents.length !== 2 || documents.map(object).some((pdf, page) =>
				pdf.pages !== page + 1 || pdf.geometry !== 'A5' || !sha256(pdf.sha256))) {
			throw new Error(`Incomplete portable ${phase} PDF proof for ${lane.id}`);
		}
	}
	return { archive, attestation, inventory: proof.archiveInventorySha256,
		sbom: proof.sbomSha256, evidence: report.recordedReceiptSha256 };
}

/** Check report consistency against committed receipts. This neither authenticates the report producer nor reruns a consumer. */
export function checkRecordedPublicDistribution(value: unknown, root = ROOT) {
	const report = object(value);
	const release = object(report.release);
	if (report.kind !== 'public-distribution-consumer-run' || report.schemaVersion !== 1 || report.complete !== true
		|| typeof release.tag !== 'string' || !Array.isArray(report.lanes)) {
		throw new Error('Expected a complete public distribution consumer report');
	}
	const start = typeof report.startedAt === 'string' ? Date.parse(report.startedAt) : NaN;
	const finish = typeof report.finishedAt === 'string' ? Date.parse(report.finishedAt) : NaN;
	const now = Date.now();
	const maximumAge = 24 * 60 * 60 * 1000;
	if (!Number.isFinite(start) || !Number.isFinite(finish) || start > finish || now - start > maximumAge
		|| finish > now + 60_000 || new Date(start).toISOString() !== report.startedAt
		|| new Date(finish).toISOString() !== report.finishedAt) {
		throw new Error('Public distribution report has stale or invalid observation timestamps');
	}
	const plan = planPublicDistribution(release.tag, root);
	if (report.ledgerCommit !== plan.ledgerCommit || !isDeepStrictEqual(release, plan.release)) {
		throw new Error('Public distribution report belongs to a different project release or ledger commit');
	}
	if (plan.pendingBootstrap.length > 0) {
		throw new Error(`Public distribution requires staged channels: ${plan.pendingBootstrap.join(', ')}`);
	}
	if (report.pendingBootstrap !== undefined && !isDeepStrictEqual(report.pendingBootstrap, plan.pendingBootstrap)) {
		throw new Error('Public distribution report bootstrap coverage differs from the release plan');
	}
	const receipts = object(readTaggedJson<{ publicationReceipts?: unknown }>(
		plan.ledgerCommit, 'releases/state.json', root,
	).publicationReceipts);
	const reports = report.lanes.map(object);
	const byId = new Map(reports.map(lane => [lane.id, lane]));
	if (reports.length !== plan.lanes.length || byId.size !== reports.length) {
		throw new Error('Public distribution report coverage differs from the release plan');
	}
	let nativeArchive: ReturnType<typeof verifyNativeReportLane> | undefined;
	for (const lane of plan.lanes) {
		const observed = byId.get(lane.id);
		const proof = object(observed?.proof);
		if (!observed || observed.consumerCertification !== 'passed' || observed.availability !== 'verified-publication'
			|| observed.version !== lane.version || observed.registry !== lane.registry || observed.packageName !== lane.packageName
			|| observed.componentTag !== lane.componentTag || observed.componentCommit !== lane.componentCommit
			|| observed.proofSha256 !== publicDigest(JSON.stringify(proof))) {
			throw new Error(`Public distribution report identity or proof digest differs for ${lane.id}`);
		}
		if (lane.registry === 'native-archive') {
			const sharedArchive = verifyNativeReportLane(lane, observed, proof, plan.release, root);
			if (nativeArchive && !isDeepStrictEqual(nativeArchive, sharedArchive)) {
				throw new Error('Native consumer reports do not identify the same certified archive');
			}
			nativeArchive = sharedArchive;
		} else if (lane.availability !== 'verified-publication' || observed.recordedReceiptSha256 !== lane.recordedReceiptSha256
			|| observed.registryUrl !== lane.registryUrl || !isDeepStrictEqual(observed.installation, lane.installation)
			|| !matchesPublicConsumer(lane, object(receipts[lane.id]), proof)) {
			throw new Error(`Public consumer report differs from the committed registry receipt for ${lane.id}`);
		}
	}
	return plan;
}

if (!isMainThread && workerData?.purpose === consumerWorkerPurpose && parentPort) {
	const job = workerData.job as ConsumerWorkerJob;
	const result = job.kind === 'package' ? await attemptPublicConsumer(...job.args) : await provePublicNativeSdk(...job.args);
	parentPort.postMessage(result);
} else if (import.meta.main) {
	try {
		const { values, positionals } = parseArgs({ options: { tag: { type: 'string' }, help: { type: 'boolean' }, live: { type: 'boolean' },
			output: { type: 'string' }, 'verify-run': { type: 'string' }, component: { type: 'string' }, 'python-candidate': { type: 'string' }, 'java-candidate': { type: 'string' } } });
		const liveArguments = values.output !== undefined || values.component !== undefined
			|| values['python-candidate'] !== undefined || values['java-candidate'] !== undefined;
		if (values.help && !values.tag && !positionals.length && !values.live && !liveArguments && !values['verify-run']) console.log(usage);
		else if (!values.help && values['verify-run'] && !values.tag && !values.live && !liveArguments && !positionals.length) {
			const plan = checkRecordedPublicDistribution(readPublicConsumerReceipt(values['verify-run']));
			console.log(JSON.stringify({ kind: 'recorded-public-distribution-report-check', scope: 'report-consistency',
				freshConsumerExecution: false, attestationsRevalidated: false, release: plan.release,
				ledgerCommit: plan.ledgerCommit, checkedLanes: plan.lanes.map(({ id }) => id) }, null, 2));
		} else if (!values.help && values.tag && !values['verify-run'] && !positionals.length) {
			if (values.live && values.output) {
				const result = await provePublicDistribution(values.tag, { output: values.output, component: values.component,
					pythonCandidate: values['python-candidate'], javaCandidate: values['java-candidate'] });
				console.log(JSON.stringify(result, null, 2));
				if (!result.complete) process.exitCode = 1;
			} else if (!values.live && !liveArguments) console.log(JSON.stringify(planPublicDistribution(values.tag), null, 2));
			else throw new Error(usage);
		}
		else throw new Error(usage);
	} catch (error) {
		console.error(error instanceof Error ? error.message : usage);
		process.exitCode = 1;
	}
}
