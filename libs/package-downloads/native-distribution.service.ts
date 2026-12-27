export const NATIVE_DISTRIBUTION_SUPPORT_PATH = 'docs/planning/support-matrix.json';

export interface DistributionSupportInventory {
	readonly bindings: readonly { readonly id: string; readonly registry: string | null }[];
}

interface ReleasedCore {
	readonly version: string;
	readonly componentTag: string;
	readonly componentCommit: string;
}

export interface NativeDistributionLane extends ReleasedCore {
	readonly id: string;
	readonly registry: 'native-archive';
	readonly availability: 'pending-native-distribution';
}

export function nativeDistributionLanes(
	inventory: DistributionSupportInventory, core: ReleasedCore | null, registeredIds: readonly string[],
): NativeDistributionLane[] {
	const bindings = inventory.bindings.filter(({ registry }) => registry === 'native-archive');
	if (bindings.length === 0) return [];
	if (!core || core.componentTag !== `core/v${core.version}` || !/^[a-f0-9]{40}$/u.test(core.componentCommit)) {
		throw new Error('Native distribution must identify an exact released core');
	}
	const { version, componentTag, componentCommit } = core;
	const ids = new Set(registeredIds);
	return bindings.map(({ id }) => {
		if (!/^[a-z][a-z0-9-]{0,62}$/u.test(id) || ids.has(id)) throw new Error(`Conflicting native binding identity: ${id}`);
		ids.add(id);
		return { id, version, componentTag, componentCommit, registry: 'native-archive', availability: 'pending-native-distribution' };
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
