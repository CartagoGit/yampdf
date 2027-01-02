/** @jsx h */
import { h, hydrate, render } from 'preact';
import { resolveAppLocale } from '../../../../libs/capabilities/preview-link-preferences.constant.ts';
import { CANONICAL_RELEASE_REPOSITORY } from '../../../../libs/package-downloads/downloads.model.ts';
import { nativeArchiveCounters } from '../../../../libs/package-downloads/native-counter.service.ts';
import { refreshPublicDownloads } from '../../../../libs/package-downloads/live-downloads.service.ts';
import { parseDownloadSnapshot } from '../../../../libs/package-downloads/downloads-query.service.ts';
import { DownloadsView, type DownloadsData } from '../components/downloads-view.component.tsx';

async function initialize(container: HTMLElement, path: string, prefix: string): Promise<void> {
	const url = new URL(path, window.location.href);
	if (url.origin !== window.location.origin) return;
	const response = await fetch(url, { cache: 'no-cache' });
	if (!response.ok) return;
	const data = await response.json() as DownloadsData;
	const snapshot = data.snapshot ? parseDownloadSnapshot(data.snapshot) : null;
	const locale = resolveAppLocale(document.documentElement.lang);
	const packageId = container.dataset.package;
	const props = { locale, prefix, catalog: data.catalog, nativeChannels: data.nativeChannels, ...(packageId && { packageId }) };
	hydrate(h(DownloadsView, { ...props, snapshot }), container);
	// A local Preview, test build or offline copy must never contact registries.
	const owner = CANONICAL_RELEASE_REPOSITORY.split('/')[0]!.toLowerCase();
	if (location.origin !== `https://${owner}.github.io`) return;
	const [latest, archiveCounters] = await Promise.all([
		snapshot && refreshPublicDownloads(snapshot, packageId).catch(() => snapshot),
		nativeArchiveCounters(data.nativeChannels ?? [], packageId),
	]);
	if ((latest !== snapshot || archiveCounters.length) && container.isConnected) {
		render(h(DownloadsView, { ...props, snapshot: latest, archiveCounters }), container);
	}
}

const root = document.querySelector<HTMLElement>('[data-downloads-source]');
if (root?.dataset.downloadsSource && root.dataset.localePrefix) {
	void initialize(root, root.dataset.downloadsSource, root.dataset.localePrefix).catch(() => undefined);
}
