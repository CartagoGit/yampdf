import { compareParsedVersions, tryParseVersion } from '../../tools/scripts/release/engine/version.helper.ts';

export const NATIVE_DISTRIBUTION_SUPPORT_PATH = 'docs/planning/support-matrix.json';

export interface DistributionSupportInventory {
	readonly bindings: readonly { readonly id: string; readonly registry: string | null }[];
}

interface ReleasedCore {
	readonly version: string;
	readonly componentTag: string;
	readonly componentCommit: string;
}

interface NativeDistributionIdentity extends ReleasedCore {
	readonly id: string;
	readonly registry: 'native-archive';
}

interface NativePublicInstallation extends ReleasedCore {
	readonly target: string;
	readonly sha256: string;
	readonly installation: { readonly url: string; readonly command: string };
}

export type NativeDistributionLane = NativeDistributionIdentity & (
	| { readonly availability: 'pending-native-distribution'; readonly previousPublication?: NativePublicInstallation }
	| ({ readonly availability: 'verified-publication' } & NativePublicInstallation)
);

interface NativePublicationInput {
	readonly repository: string;
	readonly target: string;
	readonly maximumArchiveBytes: number;
	readonly receipt: unknown;
	readonly previousReceipts?: Readonly<Record<string, unknown>>;
}

const sha256Pattern = /^[a-f0-9]{64}$/u;
function isDigest(value: unknown): value is string {
	return typeof value === 'string' && sha256Pattern.test(value);
}

function verifiedNativeArchive(core: ReleasedCore, publication: NativePublicationInput) {
	const { repository, target, maximumArchiveBytes } = publication;
	const asset = nativeSdkReleaseAsset(core, repository, target);
	const receipt = publication.receipt as {
		schemaVersion?: unknown; kind?: unknown; version?: unknown; componentTag?: unknown; commit?: unknown;
		target?: unknown; archive?: { name?: unknown; bytes?: number; sha256?: unknown };
		sbomSha256?: unknown; publicEvidenceSha256?: unknown; attestationBundleSha256?: Record<string, unknown>;
		consumers?: unknown;
	} | null | undefined;
	const archive = receipt?.archive;
	const consumers = receipt?.consumers;
	if (receipt?.schemaVersion !== 1 || receipt.kind !== 'verified-native-sdk-publication'
		|| receipt.version !== core.version || receipt.componentTag !== core.componentTag || receipt.commit !== core.componentCommit
		|| receipt.target !== target || archive?.name !== asset.filename || !archive.bytes
		|| !Number.isSafeInteger(archive.bytes) || archive.bytes < 1 || archive.bytes > maximumArchiveBytes
		|| !isDigest(archive.sha256) || !isDigest(receipt.sbomSha256) || !isDigest(receipt.publicEvidenceSha256)
		|| ![asset.filename, `${asset.filename}.sha256`, `${asset.filename}.evidence.json`]
			.every(name => isDigest(receipt.attestationBundleSha256?.[name]))
		|| !Array.isArray(consumers) || consumers.length !== 2
		|| !['c99', 'c++11'].every(standard => consumers.includes(standard))) return null;
	return { ...core, asset, target, sha256: archive.sha256 };
}

function previousNativeArchive(current: ReleasedCore, publication: NativePublicationInput) {
	const currentVersion = tryParseVersion(current.version);
	if (!currentVersion || !publication.previousReceipts) return null;
	const earlier = Object.entries(publication.previousReceipts).flatMap(([version, receipt]) => {
		const parsed = tryParseVersion(version);
		if (!parsed || compareParsedVersions(parsed, currentVersion) >= 0) return [];
		if (typeof receipt !== 'object' || receipt === null || !('commit' in receipt)
			|| typeof receipt.commit !== 'string' || !/^[a-f0-9]{40}$/u.test(receipt.commit)) return [];
		const archive = verifiedNativeArchive(
			{ version, componentTag: `core/v${version}`, componentCommit: receipt.commit },
			{ ...publication, receipt },
		);
		return archive ? [{ parsed, archive }] : [];
	});
	return earlier.sort((left, right) => compareParsedVersions(right.parsed, left.parsed))[0]?.archive ?? null;
}

function installationFromArchive(
	{ asset, ...identity }: NonNullable<ReturnType<typeof verifiedNativeArchive>>, id: 'c' | 'cpp',
): NativePublicInstallation {
	return { ...identity, installation: nativeSdkInstallation(asset, id, identity.sha256) };
}

export function nativeDistributionLanes(
	inventory: DistributionSupportInventory, core: ReleasedCore | null, registeredIds: readonly string[],
	publication?: NativePublicationInput,
): NativeDistributionLane[] {
	const bindings = inventory.bindings.filter(({ registry }) => registry === 'native-archive');
	if (bindings.length === 0) return [];
	if (!core || core.componentTag !== `core/v${core.version}` || !/^[a-f0-9]{40}$/u.test(core.componentCommit)) {
		throw new Error('Native distribution must identify an exact released core');
	}
	const { version, componentTag, componentCommit } = core;
	const ids = new Set(registeredIds);
	const archive = publication && verifiedNativeArchive(core, publication);
	const previous = publication && !archive ? previousNativeArchive(core, publication) : null;
	return bindings.map(({ id }) => {
		if (!/^[a-z][a-z0-9-]{0,62}$/u.test(id) || ids.has(id)) throw new Error(`Conflicting native binding identity: ${id}`);
		ids.add(id);
		const identity = { id, version, componentTag, componentCommit, registry: 'native-archive' } as const;
		if (id === 'c' || id === 'cpp') {
			if (archive) return { ...identity, ...installationFromArchive(archive, id), availability: 'verified-publication' };
			if (previous) return { ...identity, availability: 'pending-native-distribution', previousPublication: installationFromArchive(previous, id) };
		}
		return { ...identity, availability: 'pending-native-distribution' };
	});
}

export function nativeSdkReleaseAsset(core: ReleasedCore, repository: string, target: string) {
	const filename = `yampdf-native-sdk-${target}-${core.version}.tar.gz`;
	const releaseUrl = `https://github.com/${repository}/releases/tag/${core.componentTag}`;
	const downloadUrl = `https://github.com/${repository}/releases/download/${core.componentTag}/${filename}`;
	return { filename, releaseUrl, downloadUrl } as const;
}

export function nativeSdkInstallation(asset: ReturnType<typeof nativeSdkReleaseAsset>, language: string, archiveSha256: string) {
	const cmakeLanguage = language === 'cpp' ? 'CXX' : 'C';
	return {
		url: asset.downloadUrl,
		command: `curl --fail --location --remote-name '${asset.downloadUrl}' && printf '%s  %s\n' '${archiveSha256}' '${asset.filename}' | sha256sum --check && tar -xzf '${asset.filename}' && cmake -S . -B build -DCMAKE_PREFIX_PATH="$PWD/${asset.filename.slice(0, -7)}" -DYAMPDF_CONSUMER_LANGUAGE=${cmakeLanguage}`,
	};
}
