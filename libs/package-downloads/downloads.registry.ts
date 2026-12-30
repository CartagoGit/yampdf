import { projectChannels, type ChannelCatalog } from './distribution-channels.service.ts';
import { createHash } from 'node:crypto';
import { matchesRubyPublicConsumer, rubyRegistryVersion } from './ruby-public-evidence.service.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import components from '../../releases/components.json';
import distribution from '../../releases/distribution.json';
import state from '../../releases/state.json';
import { compareParsedVersions, tryParseVersion } from '../../tools/scripts/release/engine/version.helper.ts';
import { CANONICAL_RELEASE_REPOSITORY, PACKAGE_REGISTRY_ORIGINS, type InstallArchiveReceipt, type PackageDistribution, type PackageIdentity, type PackageInstallation, type PackageRegistry } from './downloads.model.ts';

import { NATIVE_DISTRIBUTION_SUPPORT_PATH, nativeDistributionLanes, type DistributionSupportInventory } from './native-distribution.service.ts';

type ComponentId = keyof typeof components.components;
type Manifest = Record<string, unknown>;
export { CANONICAL_RELEASE_REPOSITORY } from './downloads.model.ts';
const PROJECT_TAG = /^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:alpha|beta)\.(?:0|[1-9]\d*))?$/u;
const COMMIT = /^[a-f0-9]{40}$/u;
const SHA256 = /^[a-f0-9]{64}$/u;
const ARCHIVE_NAME = /^[a-zA-Z0-9][a-zA-Z0-9._+-]*\.(?:crate|tgz|zip|whl|tar\.gz|nupkg)$/u;
const RELEASES_URL = `https://github.com/${CANONICAL_RELEASE_REPOSITORY}/releases`;
const REPOSITORY_ROOT = fileURLToPath(new URL('../../', import.meta.url));

function manifestName(value: unknown): string | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const record = value as Manifest;
	const candidate = typeof record.name === 'string'
		? record.name
		: typeof record.project === 'object' && record.project && typeof (record.project as Manifest).name === 'string'
			? (record.project as Manifest).name as string
			: null;
	return candidate?.trim() || null;
}

function packageRegistry(value: string | null | undefined): PackageRegistry | null {
	if (value && Object.hasOwn(PACKAGE_REGISTRY_ORIGINS, value)) return value as PackageRegistry;
	return null;
}

function repositoryFromManifest(value: unknown): string | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const repository = (value as Manifest).repository;
	const url = typeof repository === 'string'
		? repository
		: repository && typeof repository === 'object' && typeof (repository as Manifest).url === 'string'
			? (repository as Manifest).url as string
			: '';
	const match = url.match(/github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/iu);
	return match?.[1] ?? null;
}

export interface DistributionInputs {
	readonly components: typeof components;
	readonly state: Omit<typeof state, 'nativeSdkPublications'> & {
		readonly secondaryChannelReceipts?: Readonly<Record<string, unknown>>;
		readonly nativeSdkPublications?: Readonly<Record<string, unknown>>;
	};
	readonly distribution: Omit<typeof distribution, 'secondaryChannels'> & { readonly secondaryChannels?: ChannelCatalog };
	readonly observedAt?: Date;
	readonly manifests?: Readonly<Record<string, unknown>>;
	readonly compatibility?: { readonly components: Readonly<Record<string, { readonly version: string; readonly coreVersion?: string | null }>> };
	readonly archiveReceipts?: Readonly<Partial<Record<string, InstallArchiveReceipt>>>;
}

function parseManifestText(path: string, text: string): unknown {
	if (path.endsWith('.json')) return JSON.parse(text) as unknown;
	if (path.endsWith('.gemspec')) return { name: text.match(/^\s*spec\.name\s*=\s*(['"])([a-zA-Z0-9_-]+)\1\s*$/mu)?.[2] };
	if (path.endsWith('Cargo.toml')) return { name: text.match(/^\s*name\s*=\s*["']([^"']+)["']/mu)?.[1] };
	if (path.endsWith('pyproject.toml')) return { project: { name: text.match(/^\s*name\s*=\s*["']([^"']+)["']/mu)?.[1] } };
	if (path.endsWith('go.mod')) return { name: text.match(/^\s*module\s+([^\s]+)/mu)?.[1] };
	if (path.endsWith('.csproj')) return { name: text.match(/<PackageId>([^<]+)<\/PackageId>/u)?.[1] ?? text.match(/<AssemblyName>([^<]+)<\/AssemblyName>/u)?.[1] };
	if (path.endsWith('pom.xml')) {
		const groupId = text.match(/<groupId>([^<]+)<\/groupId>/u)?.[1];
		const artifactId = text.match(/<artifactId>([^<]+)<\/artifactId>/u)?.[1];
		return { name: groupId && artifactId ? `${groupId}:${artifactId}` : artifactId };
	}
	return null;
}

function packageManifestPath(id: string, releaseManifest: string | null, catalog: DistributionInputs['distribution']): string | null {
	const publisher = catalog.publishers?.[id as keyof typeof catalog.publishers];
	const staged = catalog.stagedPublishers?.[id as keyof typeof catalog.stagedPublishers];
	return releaseManifest ?? (publisher && 'packageManifest' in publisher ? publisher.packageManifest : staged?.packageManifest ?? null);
}

export function loadPackageManifests(
	root: string, registry = components, catalog: DistributionInputs['distribution'] = distribution,
	readManifest: (path: string) => string = (path) => readFileSync(join(root, path), 'utf8'),
): Readonly<Record<string, unknown>> {
	const manifests: Record<string, unknown> = {};
	for (const [id, definition] of Object.entries(registry.components)) {
		const path = packageManifestPath(id, definition.manifest, catalog);
		if (!path) continue;
		manifests[path] = parseManifestText(path, readManifest(path));
	}
	return manifests;
}

function registryUrl(registry: PackageRegistry | null, packageName: string | null): string | null {
	if (!registry || !packageName) return null;
	const origin = PACKAGE_REGISTRY_ORIGINS[registry];
	const name = encodeURIComponent(packageName);
	if (registry === 'npm') return `${origin}/package/${packageName}`;
	if (registry === 'pypi') return `${origin}/project/${packageName}/`;
	if (registry === 'packagist') return `${origin}/packages/${packageName}`;
	if (registry === 'crates.io') return `${origin}/crates/${name}`;
	if (registry === 'rubygems') return `${origin}/gems/${name}`;
	if (registry === 'nuget.org') return `${origin}/packages/${name}`;
	if (registry === 'maven-central') {
		const [group, artifact] = packageName.split(':');
		return group && artifact ? `${origin}/artifact/${encodeURIComponent(group)}/${encodeURIComponent(artifact)}` : null;
	}
	return `${origin}/${packageName}`;
}

export interface ProjectReleaseIdentity {
	readonly tag: string;
	readonly commit: string;
	readonly source: 'verified-npm-publication' | 'latest-git-release';
}

function npmReceipt(receipt: Record<string, unknown> | undefined, packageName: string | null, version: string | null) {
	return packageName && version && receipt?.registry === 'npm' && receipt.package === packageName
		&& receipt.version === version && typeof receipt.sha256 === 'string' && SHA256.test(receipt.sha256)
		? receipt : null;
}

function recordedPublicationCommit(
	receipt: Record<string, unknown> | undefined, version: string | null,
	released: { releasedVersion: string; releasedCommit: string } | undefined,
): string | undefined {
	if (!released || !version) return undefined;
	if (version === released.releasedVersion) return released.releasedCommit;
	const published = tryParseVersion(version);
	const latest = tryParseVersion(released.releasedVersion);
	if (!published || !latest || compareParsedVersions(published, latest) >= 0) return undefined;
	// Each registry validator still binds the historical receipt's package, version, revision and proof.
	return typeof receipt?.commit === 'string' ? receipt.commit : undefined;
}

function packagistPublicationIdentity(receipt: Record<string, unknown> | undefined, packageName: string | null,
	version: string | null, commit: string | undefined, expectedCoreVersion: string | null | undefined) {
	const match = version && /^(\d+\.\d+\.\d+)(?:-(alpha|beta)\.(\d+))?$/.exec(version);
	const normalized = match ? `${match[1]}.0${match[2] ? `-${match[2]}${match[3]}` : ''}` : null;
	if (!receipt || !version || !normalized || packageName !== 'yampdf/yampdf'
		|| receipt.schemaVersion !== 1 || !((receipt.kind === 'verified-packagist-publication' && receipt.endpoint === 'https://packagist.org/packages/yampdf/yampdf.json')
			|| (receipt.kind === 'verified-composer-p2-publication' && receipt.endpoint === 'https://repo.packagist.org/p2/yampdf/yampdf.json')) || receipt.registry !== 'packagist'
		|| receipt.package !== packageName || receipt.version !== version || receipt.versionNormalized !== normalized
		|| receipt.composerTag !== version || receipt.componentTag !== `php/v${version}`
		|| receipt.commit !== commit || !commit || !COMMIT.test(commit)
		|| typeof receipt.projectTag !== 'string' || !PROJECT_TAG.test(receipt.projectTag)
		|| typeof receipt.componentProjectTag !== 'string' || !PROJECT_TAG.test(receipt.componentProjectTag)
		|| typeof receipt.projectCommit !== 'string' || !COMMIT.test(receipt.projectCommit)
		|| typeof receipt.coreVersion !== 'string' || !tryParseVersion(receipt.coreVersion)
		|| (expectedCoreVersion !== undefined && receipt.coreVersion !== expectedCoreVersion)
		|| typeof receipt.workerReleaseTag !== 'string' || !PROJECT_TAG.test(receipt.workerReleaseTag)
		|| typeof receipt.workerRevision !== 'string' || !COMMIT.test(receipt.workerRevision)
		|| typeof receipt.bodySha256 !== 'string' || !SHA256.test(receipt.bodySha256)
		|| typeof receipt.observedAt !== 'string' || !Number.isFinite(Date.parse(receipt.observedAt))) return null;
	return { version, tag: receipt.componentProjectTag, commit };
}

function pypiPublicationIdentity(receipt: Record<string, unknown> | undefined, packageName: string | null, version: string | null, commit: string | undefined) {
	const registryVersion = version?.replace(/-(alpha|beta)\./u, (_, channel: string) => channel === 'alpha' ? 'a' : 'b');
	const consumer = receipt?.publicConsumer as Record<string, unknown> | undefined;
	if (!version || !PROJECT_TAG.test(`v${version}`) || !registryVersion || !commit || !COMMIT.test(commit)
		|| receipt?.schemaVersion !== 1 || receipt.kind !== 'verified-pypi-publication' || receipt.registry !== 'pypi'
		|| packageName !== 'yampdf' || receipt.package !== packageName || receipt.version !== version
		|| receipt.pep440Version !== registryVersion || receipt.commit !== commit || receipt.componentTag !== `python/v${version}`
		|| !Array.isArray(receipt.files) || receipt.files.length !== 2
		|| !receipt.files.every(file => typeof file?.sha256 === 'string' && SHA256.test(file.sha256))
		|| consumer?.protocol !== 'python-public-installed-default-render-v1' || consumer.commit !== commit || consumer.version !== version) return null;
	return { version, commit, registryVersion };
}

function rubyPublicationIdentity(receipt: Record<string, unknown> | undefined, packageName: string | null,
	version: string | null, releasedVersion: string | null, releasedCommit: string | undefined) {
	if (!version || !receipt || receipt.schemaVersion !== 1 || receipt.kind !== 'verified-rubygems-publication'
		|| receipt.registry !== 'rubygems' || receipt.package !== packageName || packageName !== 'yampdf'
		|| receipt.version !== version || receipt.componentTag !== `ruby/v${version}`
		|| typeof receipt.commit !== 'string' || !COMMIT.test(receipt.commit)
		|| (version === releasedVersion && receipt.commit !== releasedCommit)
		|| typeof receipt.projectTag !== 'string' || !PROJECT_TAG.test(receipt.projectTag)
		|| typeof receipt.publicProofSha256 !== 'string' || !SHA256.test(receipt.publicProofSha256)) return null;
	const registryVersion = rubyRegistryVersion(version);
	const proof = receipt.publicConsumer as Record<string, unknown> | undefined;
	if (!registryVersion || !proof
		|| createHash('sha256').update(JSON.stringify(proof)).digest('hex') !== receipt.publicProofSha256
		|| !matchesRubyPublicConsumer({ packageName, registry: 'rubygems', version, componentCommit: receipt.commit }, receipt, proof)) return null;
	return { version, commit: receipt.commit, tag: receipt.projectTag, registryVersion };
}

function cratesPublicationIdentity(receipt: Record<string, unknown> | undefined, packageName: string | null, version: string | null, commit: string | undefined) {
	const consumer = receipt?.publicConsumer as Record<string, unknown> | undefined;
	if (!version || !PROJECT_TAG.test(`v${version}`) || !commit || !COMMIT.test(commit)
		|| receipt?.schemaVersion !== 1 || receipt.kind !== 'verified-crates-publication' || receipt.registry !== 'crates.io'
		|| packageName !== 'yampdf' || receipt.package !== packageName || receipt.version !== version
		|| receipt.componentTag !== `core/v${version}` || receipt.commit !== commit
		|| typeof receipt.archiveSha256 !== 'string' || !SHA256.test(receipt.archiveSha256)
		|| consumer?.kind !== 'crates-public-default-consumer' || consumer.package !== packageName
		|| consumer.commit !== commit || consumer.version !== version || consumer.archiveSha256 !== receipt.archiveSha256
		|| consumer.defaultRender !== true || consumer.warmNetwork !== 'none') return null;
	return { version, commit };
}

function nugetReceipt(receipt: Record<string, unknown> | undefined, packageName: string | null, version: string | null,
	releasedVersion: string | null, releasedCommit: string | undefined) {
	const candidate = receipt?.candidateArchive as Record<string, unknown> | undefined;
	const publicArchive = receipt?.publicArchive as Record<string, unknown> | undefined;
	const proof = receipt?.publicConsumer as Record<string, unknown> | undefined;
	const cold = proof?.cold as Record<string, unknown> | undefined;
	const warm = proof?.warm as Record<string, unknown> | undefined;
	const hash = (value: unknown) => typeof value === 'string' && SHA256.test(value);
	return Boolean(receipt?.schemaVersion === 1 && receipt.kind === 'verified-nuget-publication' && receipt.registry === 'nuget.org'
		&& packageName === 'YamPdf' && receipt.package === packageName && receipt.version === version && receipt.componentTag === `dotnet/v${version}`
		&& typeof receipt.commit === 'string' && COMMIT.test(receipt.commit) && typeof receipt.projectTag === 'string' && PROJECT_TAG.test(receipt.projectTag)
		&& (version !== releasedVersion || receipt.commit === releasedCommit)
		&& hash(candidate?.sha256) && hash(candidate?.contentSha256) && hash(publicArchive?.sha256) && candidate?.contentSha256 === publicArchive?.contentSha256
		&& typeof candidate?.members === 'number' && candidate.members > 0 && candidate.members === publicArchive?.members
		&& receipt.repositorySignaturesVerified === true && hash(receipt.publicProofSha256)
		&& proof?.kind === 'dotnet-public-installed-default-render-v1' && proof.status === 'passed' && proof.source === receipt.commit && proof.version === version
		&& proof.origin === 'https://api.nuget.org/v3/index.json' && proof.packageSha256 === publicArchive?.sha256 && proof.scratchRemoved === true
		&& cold?.network === 'bridge' && warm?.network === 'none' && cold.mergedPages === 2 && warm.mergedPages === 2 && hash(cold.sha256) && hash(warm.sha256));
}

function goReceipt(receipt: Record<string, unknown> | undefined, packageName: string | null, version: string | null,
	releasedVersion: string | null, releasedCommit: string | undefined, definition: typeof components.components.go,
	lastRelease: { revision: string; tag: string }) {
	const archive = receipt?.publicArchive as Record<string, unknown> | undefined;
	const proof = receipt?.publicConsumer as Record<string, unknown> | undefined;
	const registry = proof?.registry as Record<string, unknown> | undefined;
	const network = proof?.network as Record<string, unknown> | undefined;
	const worker = proof?.worker as Record<string, unknown> | undefined;
	const engine = proof?.engine as Record<string, unknown> | undefined;
	const hash = (value: unknown) => typeof value === 'string' && SHA256.test(value);
	const sum = (value: unknown) => typeof value === 'string' && /^h1:[A-Za-z0-9+/]{43}=$/u.test(value);
	const bytes = (value: unknown) => Number.isSafeInteger(value) && Number(value) > 0;
	const phase = (value: unknown) => {
		const pdf = value as Record<string, unknown> | undefined;
		return pdf?.qpdf === 'passed' && pdf.pages === 1 && pdf.mergedPages === 2 && pdf.size === 'A5'
			&& pdf.noWorkerProcessRemained === true && typeof pdf.text === 'string' && pdf.text.length > 0
			&& hash(pdf.sha256) && hash(pdf.mergedSha256) && bytes(pdf.bytes) && bytes(pdf.mergedBytes);
	};
	if (!(receipt?.schemaVersion === 1 && receipt.kind === 'verified-go-publication' && receipt.registry === 'go-modules'
		&& version && PROJECT_TAG.test(`v${version}`) && packageName === `${definition.goModuleRepository}/${definition.path}`
		&& receipt.package === packageName && receipt.version === version && receipt.componentTag === `${definition.tagPrefix}${version}`
		&& receipt.nestedTag === `${definition.path}/v${version}` && typeof receipt.commit === 'string' && COMMIT.test(receipt.commit)
		&& (version !== releasedVersion || receipt.commit === releasedCommit)
		&& typeof receipt.projectTag === 'string' && PROJECT_TAG.test(receipt.projectTag)
		&& (receipt.commit !== lastRelease.revision || receipt.projectTag === lastRelease.tag)
		&& typeof receipt.certifiedCandidate === 'string' && COMMIT.test(receipt.certifiedCandidate)
		&& Number.isSafeInteger(receipt.promotion) && Number(receipt.promotion) > 0
		&& hash(receipt.publicProofSha256) && hash(receipt.proxyInfoSha256)
		&& hash(archive?.sha256) && bytes(archive?.bytes) && sum(archive?.sum) && sum(archive?.goModSum)
		&& proof?.schemaVersion === 1 && proof.protocol === 'go-public-installed-default-render-v1' && proof.kind === 'go'
		&& proof.result === 'passed' && proof.expectedVersion === version && proof.expectedCommit === receipt.commit
		&& proof.certifiedCandidate === receipt.certifiedCandidate && proof.promotion === receipt.promotion && proof.nestedTag === receipt.nestedTag
		&& proof.importInert === true && proof.pdfOnlyBeforeBrowser === true && proof.scratchRemoved === true && proof.registryWrites === 0
		&& hash(proof.producerInputsSha256) && network?.cold === 'bridge' && network.warm === 'none'
		&& registry?.module === packageName && registry.version === `v${version}` && registry.proxy === 'https://proxy.golang.org'
		&& registry.sumdb === 'sum.golang.org' && registry.archiveSha256 === archive?.sha256 && registry.archiveBytes === archive?.bytes
		&& registry.sum === archive?.sum && registry.goModSum === archive?.goModSum
		&& registry.installTarget === (version.includes('-') ? `${packageName}@v${version}` : packageName)
		&& bytes(registry.exactSourceFiles) && typeof registry.runtime === 'string' && /^go\d+\.\d+(?:\.\d+)?$/u.test(registry.runtime)
		&& hash(worker?.sha256) && hash(worker?.manifestSha256) && bytes(worker?.bytes)
		&& hash(engine?.archiveSha256) && hash(engine?.binarySha256) && hash(engine?.recordSha256)
		&& phase(proof.cold) && phase(proof.warm))) return null;
	return { version, tag: receipt.projectTag, commit: receipt.commit };
}

function mavenReceipt(receipt: Record<string, unknown> | undefined, packageName: string | null, version: string | null, commit: string | undefined) {
	const proof = receipt?.publicConsumer as Record<string, unknown> | undefined;
	const artifact = packageName?.split(':')[1];
	const names = ['.jar', '.pom', '-sources.jar', '-javadoc.jar'].map(suffix => `${artifact}-${version}${suffix}`);
	const archives = Array.isArray(receipt?.archives) ? receipt.archives : [];
	if (!(receipt?.schemaVersion === 1 && receipt.kind === 'verified-maven-publication' && receipt.registry === 'maven-central'
		&& packageName && receipt.package === packageName && version && receipt.version === version && commit && receipt.commit === commit
		&& artifact && COMMIT.test(commit) && receipt.componentTag === `java/v${version}`
		&& typeof receipt.projectTag === 'string' && PROJECT_TAG.test(receipt.projectTag)
		&& archives.length === names.length && names.every(name => archives.filter(archive =>
			archive?.name === name && typeof archive.sha256 === 'string' && SHA256.test(archive.sha256)).length === 1)
		&& proof?.protocol === 'maven-public-installed-default-render-v1' && proof.version === version && proof.commit === commit
		&& proof.jarSha256 === archives.find(archive => archive.name === names[0])?.sha256
		&& proof.pomSha256 === archives.find(archive => archive.name === names[1])?.sha256
		&& proof.archiveSource === 'central' && proof.result === 'passed' && proof.scratchRemoved === true)) return null;
	return { version, tag: receipt.projectTag, commit };
}

function npmPublicationIdentity(receipt: Record<string, unknown> | null) {
	if (receipt && typeof receipt.version === 'string' && PROJECT_TAG.test(`v${receipt.version}`)
		&& receipt.componentTag === `ts/v${receipt.version}` && typeof receipt.projectTag === 'string' && PROJECT_TAG.test(receipt.projectTag)
		&& typeof receipt.commit === 'string' && COMMIT.test(receipt.commit)) {
		return { version: receipt.version, tag: receipt.projectTag, commit: receipt.commit };
	}
	return null;
}

function projectReleaseIdentity(
	releaseState: Pick<DistributionInputs['state'], 'publicationReceipts' | 'components' | 'published' | 'lastRelease'>,
): ProjectReleaseIdentity | null {
	const receipt = releaseState.publicationReceipts?.ts as Record<string, unknown> | undefined;
	const publishedVersion = releaseState.components.ts?.publishedVersion ?? releaseState.published.ts ?? null;
	const publication = npmPublicationIdentity(npmReceipt(receipt, 'yampdf', publishedVersion));
	if (publication) return { tag: publication.tag, commit: publication.commit, source: 'verified-npm-publication' };
	const tag = releaseState.lastRelease.tag;
	const commit = releaseState.lastRelease.revision;
	return typeof tag === 'string' && PROJECT_TAG.test(tag) && typeof commit === 'string' && COMMIT.test(commit)
		? { tag, commit, source: 'latest-git-release' }
		: null;
}

export function approvedProjectReleaseIdentity(): ProjectReleaseIdentity | null {
	return projectReleaseIdentity(state);
}

function readDistributionInputs(root: string): DistributionInputs {
	const read = <T>(file: string): T => JSON.parse(readFileSync(join(root, 'releases', file), 'utf8')) as T;
	return {
		components: read('components.json'),
		state: read('state.json'),
		distribution: read('distribution.json'),
		compatibility: read('compatibility.json'),
	};
}

function publicRegistryInstallation(
	identity: PackageIdentity, version: string, registryVersion?: string,
): Extract<PackageInstallation, { kind: 'published' }> | null {
	if (!identity.packageName || !identity.registryUrl || !PROJECT_TAG.test(`v${version}`)) return null;
	const { packageName, registryUrl } = identity;
	const installWith = (command: string, url: string): Extract<PackageInstallation, { kind: 'published' }> =>
		({ kind: 'published', version, url, command });
	switch (identity.registry) {
		case 'npm':
			return installWith(`npm install ${packageName}@${version}`, `${registryUrl}/v/${version}`);
		case 'pypi':
			if (registryVersion) return installWith(`python -m pip install ${packageName}==${registryVersion}`, `${registryUrl}${registryVersion}/`);
			break;
		case 'crates.io':
			return installWith(`cargo add ${packageName}@=${version}`, `${registryUrl}/${version}`);
		case 'packagist':
			return installWith(`composer require ${packageName}:${version}`, registryUrl);
		case 'maven-central':
			return installWith(`mvn dependency:get -Dartifact=${packageName}:${version}`, `${registryUrl}/${version}`);
		case 'go-modules':
			return installWith(`go get ${packageName}@v${version}`, `${registryUrl}@v${version}`);
		case 'nuget.org':
			return installWith(`dotnet add package ${packageName} --version ${version}`, `${registryUrl}/${version}`);
		case 'rubygems':
			if (registryVersion) return installWith(`gem install ${packageName} --version ${registryVersion}`, `${registryUrl}/versions/${registryVersion}`);
			break;
	}
	return null;
}

function installationForRelease(
	identity: PackageIdentity,
	carriedVersion: string | null,
	tagPrefix: string,
	releasedCommit: string | undefined,
	publication: { version: string; commit: string; registryVersion?: string } | null,
	archive?: InstallArchiveReceipt,
): PackageInstallation {
	if (!carriedVersion || carriedVersion !== identity.releasedVersion || !PROJECT_TAG.test(`v${carriedVersion}`)
		|| !releasedCommit || !COMMIT.test(releasedCommit)) return { kind: 'local', version: carriedVersion };
	const componentTag = `${tagPrefix}${carriedVersion}`;
	if (publication?.version === carriedVersion && publication.commit === releasedCommit) {
		const installation = publicRegistryInstallation(identity, carriedVersion, publication.registryVersion);
		if (installation) return installation;
	}
	if (archive?.component === identity.componentId && archive.version === carriedVersion && archive.commit === releasedCommit
		&& archive.componentTag === componentTag && ARCHIVE_NAME.test(archive.name) && SHA256.test(archive.sha256)) {
		return { kind: 'archive', version: carriedVersion, sha256: archive.sha256, url: `${RELEASES_URL}/download/${encodeURIComponent(componentTag)}/${encodeURIComponent(archive.name)}` };
	}
	return { kind: 'source', version: carriedVersion, url: `${RELEASES_URL}/tag/${encodeURIComponent(componentTag)}` };
}

function recordedPublicConsumer(
	componentId: string, receipt: Record<string, unknown>, version: string, commit: string,
): NonNullable<PackageIdentity['publicEvidence']>['consumer'] {
	const consumer = ((componentId === 'php' || componentId === 'ts') ? receipt.publicDefaultConsumer : receipt.publicConsumer) as Record<string, unknown> | undefined;
	if (!consumer) return null;
	const compact = componentId === 'php' || componentId === 'ts' || componentId === 'python';
	const digest = compact ? consumer.sha256 : receipt.publicProofSha256;
	const validDigest = (value: unknown): value is string => typeof value === 'string' && SHA256.test(value);
	if (!validDigest(digest)) return null;
	if (compact) {
		// Recorders emit this summary only after validating the full successful public proof.
		const protocol = componentId === 'python' ? 'python-public-installed-default-render-v1' : 'public-installed-default-render-v1';
		if (Object.keys(consumer).length !== 4 || consumer.protocol !== protocol || consumer.version !== version || consumer.commit !== commit) return null;
	} else if (componentId === 'core') {
		if (consumer.cleanup !== true || consumer.oracle !== 'qpdf+pdftotext' || consumer.inspectPages !== 1
			|| consumer.mergedPages !== 2 || consumer.save !== true || consumer.geometry !== 'A5'
			|| ![consumer.coldPdfSha256, consumer.warmPdfSha256, consumer.mergedPdfSha256].every(validDigest)
			|| ('result' in consumer && consumer.result !== 'passed') || ('status' in consumer && consumer.status !== 'passed')) return null;
	} else if (componentId !== 'go' && componentId !== 'dotnet' && componentId !== 'java' && componentId !== 'ruby') {
		return null;
	}
	const run = typeof receipt.run === 'number' && Number.isSafeInteger(receipt.run) && receipt.run > 0 ? receipt.run : null;
	return { sha256: digest, workflowUrl: run === null ? null : `https://github.com/${CANONICAL_RELEASE_REPOSITORY}/actions/runs/${run}` };
}

export function resolvePackageDistributions(root = REPOSITORY_ROOT, inputs = readDistributionInputs(root)): readonly PackageDistribution[] {
	const observedAt = inputs.observedAt ?? new Date();
	const versions: Readonly<Partial<Record<string, string>>> = inputs.state.versions;
	const manifests = inputs.manifests ?? loadPackageManifests(root, inputs.components, inputs.distribution);
	const releasedComponents: Partial<Record<ComponentId, (typeof state.components)[keyof typeof state.components]>> = inputs.state.components;
	const releaseTag = projectReleaseIdentity(inputs.state);
	return Object.entries(inputs.components.components).map(([id, definition]) => {
		const componentId = id as ComponentId;
		const candidate = inputs.distribution.candidateFormats[componentId as keyof typeof inputs.distribution.candidateFormats];
		const configuredRegistry = packageRegistry(definition.registry);
		const staged = inputs.distribution.stagedPublishers?.[id as keyof typeof inputs.distribution.stagedPublishers];
		const plannedRegistry = packageRegistry((candidate as { plannedRegistry?: string } | undefined)?.plannedRegistry ?? staged?.registry);
		const registry = configuredRegistry ?? plannedRegistry;
		const manifest = manifests[packageManifestPath(id, definition.manifest, inputs.distribution) ?? ''];
		const packageName = manifestName(manifest);
		const componentState = releasedComponents[componentId];
		const publishedVersion = componentState?.publishedVersion ?? inputs.state.published[componentId as keyof typeof inputs.state.published] ?? null;
		const receipt = inputs.state.publicationReceipts?.[componentId as keyof typeof inputs.state.publicationReceipts] as Record<string, unknown> | undefined;
		const matchedNpmReceipt = registry === 'npm' && componentId === 'ts' ? npmReceipt(receipt, packageName, publishedVersion) : null;
		const compatibility = inputs.compatibility?.components[id];
		const publicationCommit = recordedPublicationCommit(receipt, publishedVersion, componentState);
		const releasedCoreVersion = componentState && 'adoptedCoreVersion' in componentState
			? componentState.adoptedCoreVersion
			: compatibility?.version === componentState?.releasedVersion ? compatibility?.coreVersion ?? null : null;
		const matchedPackagist = registry === 'packagist' && componentId === 'php'
			? packagistPublicationIdentity(receipt, packageName, publishedVersion, publicationCommit,
				publishedVersion === componentState?.releasedVersion ? releasedCoreVersion : undefined) : null;
		const matchedNuget = registry === 'nuget.org' && nugetReceipt(receipt, packageName, publishedVersion, componentState?.releasedVersion ?? null, componentState?.releasedCommit);
		const matchedGo = registry === 'go-modules' && componentId === 'go' ? goReceipt(receipt, packageName, publishedVersion, componentState?.releasedVersion ?? null, componentState?.releasedCommit, inputs.components.components.go, inputs.state.lastRelease) : null;
		const matchedMaven = registry === 'maven-central' && componentId === 'java' ? mavenReceipt(receipt, packageName, publishedVersion, publicationCommit) : null;
		const matchedPython = registry === 'pypi' && componentId === 'python' ? pypiPublicationIdentity(receipt, packageName, publishedVersion, publicationCommit) : null;
		const matchedCrates = registry === 'crates.io' && componentId === 'core' ? cratesPublicationIdentity(receipt, packageName, publishedVersion, publicationCommit) : null;
		const matchedRuby = configuredRegistry === 'rubygems' && componentId === 'ruby'
			? rubyPublicationIdentity(receipt, packageName, publishedVersion, componentState?.releasedVersion ?? null, componentState?.releasedCommit) : null;
		const matchedPublication = matchedPackagist ?? matchedGo ?? matchedMaven ?? matchedRuby ?? npmPublicationIdentity(matchedNpmReceipt)
			?? matchedPython ?? matchedCrates ?? (matchedNuget && receipt ? { version: receipt.version as string, tag: receipt.projectTag as string, commit: receipt.commit as string } : null);
		const lastRelease = inputs.state.lastRelease;
		const publication: { version: string; commit: string; registryVersion?: string } | null = matchedPublication
			&& (matchedPublication.version !== componentState?.releasedVersion || matchedPublication.commit === componentState?.releasedCommit)
			&& (!('tag' in matchedPublication) || matchedPublication.commit !== lastRelease.revision || matchedPublication.tag === lastRelease.tag)
			? matchedPublication : null;
		const hasRegistryDescriptor = candidate !== undefined || staged?.registry === configuredRegistry;
		const published = Boolean(hasRegistryDescriptor && definition.publishable && configuredRegistry && packageName && publishedVersion && publication);
		if (componentId === 'ts' && repositoryFromManifest(manifest) !== CANONICAL_RELEASE_REPOSITORY) {
			throw new Error(`TypeScript package repository must be ${CANONICAL_RELEASE_REPOSITORY}`);
		}
		const secondaryChannels = projectChannels(inputs.distribution.secondaryChannels, componentId, componentState,
			inputs.state.secondaryChannelReceipts, observedAt);
		const identity: PackageIdentity = {
			componentId,
			title: definition.title,
			registry,
			packageName,
			currentVersion: published ? publishedVersion : null,
			releasedVersion: componentState?.releasedVersion ?? null,
			knownVersions: published && publishedVersion ? [publishedVersion] : [],
			published,
			registryUrl: staged && !configuredRegistry ? null : registryUrl(registry, packageName),
			projectReleaseTag: releaseTag?.tag ?? null,
			projectReleaseCommit: releaseTag?.commit ?? null,
			projectReleaseIdentitySource: releaseTag?.source ?? null,
			releaseUrl: releaseTag ? `${RELEASES_URL}/tag/${releaseTag.tag}` : null,
		};
		const carriedVersion = compatibility?.version ?? versions[componentId] ?? null;

		const installation = installationForRelease(identity, carriedVersion, definition.tagPrefix, componentState?.releasedCommit, publication, inputs.archiveReceipts?.[id]);
		const publicInstall = published && publication ? publicRegistryInstallation(identity, publication.version, publication.registryVersion) : null;
		const publicEvidence = publicInstall && receipt && publication
			? {
				version: publicInstall.version,
				installUrl: publicInstall.url,
				componentReleaseUrl: `${RELEASES_URL}/tag/${encodeURIComponent(`${definition.tagPrefix}${publicInstall.version}`)}`,
				consumer: recordedPublicConsumer(componentId, receipt, publication.version, publication.commit),
			} : undefined;
		return {
			...(secondaryChannels.length ? { secondaryChannels } : {}),
			identity: publicEvidence ? { ...identity, publicEvidence } : identity,
			configuredRegistry, plannedRegistry, carriedVersion, coreVersion: compatibility?.coreVersion ?? null,
			verifiedPublishedVersion: publication?.version ?? null,
			...(publicInstall ? { publicInstallation: publicInstall } : {}),
			installation,
		};
	});
}

export function resolvePackageIdentities(root = REPOSITORY_ROOT, inputs?: DistributionInputs): readonly PackageIdentity[] {
	return resolvePackageDistributions(root, inputs).map(({ identity }) => identity);
}

export function resolveDownloadCatalog(
	root = REPOSITORY_ROOT,
	inputs = readDistributionInputs(root),
	resolved = resolvePackageDistributions(root, inputs),
) {
	const catalog = resolved.map(({ identity, secondaryChannels }) => secondaryChannels ? { ...identity, secondaryChannels } : identity);
	const support: DistributionSupportInventory = JSON.parse(readFileSync(join(root, NATIVE_DISTRIBUTION_SUPPORT_PATH), 'utf8'));
	const released = inputs.state.components.core;
	const version = released?.releasedVersion;
	const commit = released?.releasedCommit;
	const prefix = inputs.components.components.core.tagPrefix;
	const core = version && commit && PROJECT_TAG.test(`v${version}`)
		? { version, componentTag: `${prefix}${version}`, componentCommit: commit } : null;
	const nativeChannel = inputs.distribution.releaseAssets?.nativeSdk;
	const publication = core && nativeChannel?.repository === CANONICAL_RELEASE_REPOSITORY
		? {
			...nativeChannel,
			receipt: inputs.state.nativeSdkPublications?.[core.version],
			previousReceipts: inputs.state.nativeSdkPublications,
		}
		: undefined;
	const nativeChannels = nativeDistributionLanes(support, core, catalog.map(({ componentId }) => componentId), publication);
	return { catalog, nativeChannels };
}

export function npmRangeUrl(packageName: string, start: string, end: string): string {
	return `https://api.npmjs.org/downloads/range/${start}:${end}/${packageName.replace('/', '%2F')}`;
}

export function npmVersionsUrl(packageName: string): string {
	return `https://api.npmjs.org/versions/${packageName.replace('/', '%2F')}/last-week`;
}

export function githubReleaseUrl(tag: string): string {
	if (!PROJECT_TAG.test(tag)) throw new Error('GitHub release tag is not an approved project version tag');
	return `https://api.github.com/repos/${CANONICAL_RELEASE_REPOSITORY}/releases/tags/${encodeURIComponent(tag)}`;
}

export function githubReleaseAssetsUrl(releaseId: number, page: number): string {
	if (!Number.isSafeInteger(releaseId) || releaseId < 1 || !Number.isSafeInteger(page) || page < 1 || page > 10) {
		throw new RangeError('Invalid GitHub release asset page');
	}
	return `https://api.github.com/repos/${CANONICAL_RELEASE_REPOSITORY}/releases/${releaseId}/assets?per_page=100&page=${page}`;
}
