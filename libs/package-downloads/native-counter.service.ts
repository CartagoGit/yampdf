import { CANONICAL_RELEASE_REPOSITORY } from './downloads.model.ts';
import { nativeSdkReleaseAsset, type NativeDistributionLane } from './native-distribution.service.ts';

export interface NativeArchiveCounter {
	readonly languages: readonly string[];
	readonly version: string;
	readonly downloads: number;
	readonly observedAt: string;
	readonly releaseUrl: string;
}

/** C and C++ ship in one archive. A release asset is neither a package install nor a daily series. */
export async function nativeArchiveCounters(
	channels: readonly NativeDistributionLane[], packageId?: string, fetcher: (input: string | URL | Request, init?: RequestInit) => Promise<Response> = fetch,
): Promise<NativeArchiveCounter[]> {
	const archives = new Map<string, { languages: string[]; sha256: string; version: string; tag: string; asset: ReturnType<typeof nativeSdkReleaseAsset> }>();
	for (const channel of channels) {
		const verified = channel.availability === 'verified-publication' ? channel : channel.previousPublication;
		if (!verified || !/^\d+\.\d+\.\d+$/u.test(verified.version) || verified.componentTag !== 'core/v' + verified.version
			|| !/^[a-f0-9]{64}$/u.test(verified.sha256)) continue;
		const asset = nativeSdkReleaseAsset(verified, CANONICAL_RELEASE_REPOSITORY, verified.target);
		if (asset.downloadUrl !== verified.installation.url) continue;
		const entry = archives.get(asset.downloadUrl) ?? {
			languages: [], sha256: verified.sha256, version: verified.version, tag: verified.componentTag, asset,
		};
		if (entry.sha256 === verified.sha256 && !entry.languages.includes(channel.id)) entry.languages.push(channel.id);
		archives.set(asset.downloadUrl, entry);
	}
	const counters: NativeArchiveCounter[] = [];
	const releases = new Map<string, Promise<unknown>>();
	for (const { languages, sha256, version, tag, asset } of archives.values()) {
		if (packageId && !languages.includes(packageId)) continue;
		try {
			const url = `https://api.github.com/repos/${CANONICAL_RELEASE_REPOSITORY}/releases/tags/${encodeURIComponent(tag)}`;
			if (!releases.has(tag)) releases.set(tag, fetcher(url, {
				credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'cors', redirect: 'error', signal: AbortSignal.timeout(6000),
			}).then(response => response.ok ? response.json() : null));
			const release = await releases.get(tag) as { tag_name: string; draft: boolean; assets: Record<string, unknown>[] } | null;
			if (release?.tag_name !== tag || release.draft !== false || !Array.isArray(release.assets)) continue;
			const matches = release.assets.filter(file => file?.name === asset.filename && file.browser_download_url === asset.downloadUrl
				&& file.digest === 'sha256:' + sha256 && file.state === 'uploaded');
			const count = matches[0]?.download_count;
			if (matches.length !== 1 || typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) continue;
			counters.push({ languages, version, downloads: count, observedAt: new Date().toISOString(), releaseUrl: asset.releaseUrl });
		} catch { /* Missing or rate-limited observations must not become zeros. */ }
	}
	return counters;
}
