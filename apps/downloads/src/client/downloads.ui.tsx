/** @jsx h */
import { h, hydrate } from 'preact';
import { resolveAppLocale } from '../../../../libs/capabilities/preview-link-preferences.constant.ts';
import { parseDownloadSnapshot } from '../../../../libs/package-downloads/downloads-query.service.ts';
import { DownloadsView, type DownloadsData } from '../components/downloads-view.component.tsx';

async function initialize(container: HTMLElement, path: string, prefix: string): Promise<void> {
	const url = new URL(path, window.location.href);
	if (url.origin !== window.location.origin) return;
	const response = await fetch(url);
	if (!response.ok) return;
	const data = await response.json() as DownloadsData;
	const snapshot = data.snapshot ? parseDownloadSnapshot(data.snapshot) : null;
	const locale = resolveAppLocale(document.documentElement.lang);
	const packageId = container.dataset.package;
	hydrate(h(DownloadsView, { locale, prefix, snapshot, catalog: data.catalog, nativeChannels: data.nativeChannels, ...(packageId && { packageId }) }), container);
}

const root = document.querySelector<HTMLElement>('[data-downloads-source]');
if (root?.dataset.downloadsSource && root.dataset.localePrefix) {
	void initialize(root, root.dataset.downloadsSource, root.dataset.localePrefix).catch(() => undefined);
}
