/** @jsxFrag Fragment */
/** @jsx h */
import { Fragment, h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { AppSelect } from '../../../../libs/app-shell/app-select.component.tsx';
import { AppPanel } from '../../../../libs/app-shell/app-panel.component.tsx';
import { AppActionButton, AppActionLink } from '../../../../libs/app-shell/app-action.component.tsx';
import { CANONICAL_RELEASE_REPOSITORY, STATISTICS_SOURCES, isStatisticsSource, snapshotObservations, type DownloadObservation, type DownloadRegistry, type DownloadSnapshot, type PackageIdentity, type SecondaryChannel } from '../../../../libs/package-downloads/downloads.model.ts';
import type { NativeArchiveCounter } from '../../../../libs/package-downloads/native-counter.service.ts';
import type { NativeDistributionLane } from '../../../../libs/package-downloads/native-distribution.service.ts';
import { selectPackageDownloads } from '../../../../libs/package-downloads/downloads-query.service.ts';
import { downloadsCopy, type DownloadsLocale } from './downloads-copy.constant.ts';
import { dailySeries, DownloadLanguageIcon, DownloadsChart, packageLanguage } from './downloads-chart.component.tsx';

export interface DownloadsViewProps extends DownloadsData {
	readonly locale: DownloadsLocale;
	readonly prefix: string;
	readonly packageId?: string;
	readonly archiveCounters?: readonly NativeArchiveCounter[];
}

export interface DownloadsData {
	readonly snapshot: DownloadSnapshot | null;
	readonly catalog: readonly PackageIdentity[];
	readonly nativeChannels?: readonly NativeDistributionLane[];
}

export function downloadsPackageId(id: string): boolean {
	return /^[a-z][a-z0-9-]{0,62}$/u.test(id);
}

function safeHttpsUrl(value: string | null | undefined): string | undefined {
	if (!value) return undefined;
	try {
		const url = new URL(value);
		if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
	} catch { /* Invalid collector links are omitted. */ }
	return undefined;
}

function currentPublicEvidence(item: PackageIdentity | undefined) {
	return item?.published && item.currentVersion === item.publicEvidence?.version ? item.publicEvidence : undefined;
}

function registryPackageUrl(item: PackageIdentity): string | undefined {
	return safeHttpsUrl(currentPublicEvidence(item)?.installUrl) ?? safeHttpsUrl(item.registryUrl);
}

function exportReport(value: unknown): void {
	const blob = new Blob([`${JSON.stringify(value, null, 2)}\n`], { type: 'application/json' });
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = 'yampdf-downloads.json';
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function recentCountsFirst(a: DownloadObservation, b: DownloadObservation): number {
	// Missing counts sort last. Use the reporting day, not the snapshot retrieval time.
	const missing = Number(a.downloads === null) - Number(b.downloads === null);
	const dayA = a.end ?? a.start ?? '';
	const dayB = b.end ?? b.start ?? '';
	return missing || dayB.localeCompare(dayA) || b.observedAt.localeCompare(a.observedAt);
}

function dayLabel(observation: DownloadObservation, text: typeof downloadsCopy[DownloadsLocale], date: Intl.DateTimeFormat): string {
	if (observation.interval === 'cumulative') return text.lifetime;
	if (!observation.start) return intervalLabel(observation, text);
	const start = new Date(observation.start);
	return observation.end && observation.end !== observation.start
		? date.formatRange(start, new Date(observation.end))
		: date.format(start);
}

function intervalLabel(observation: DownloadObservation, text: typeof downloadsCopy[DownloadsLocale]): string {
	switch (observation.interval) {
		case 'daily': return text.dailyInterval;
		case 'weekly': return text.weeklyInterval;
		case 'seven-day-version': return text.versionInterval;
		case 'cumulative': return observation.level === 'native-asset' ? text.cumulativeInterval : text.registryCumulativeInterval;
		default: return text.noInterval;
	}
}

function providerLabel(provider: DownloadRegistry | null, text: typeof downloadsCopy[DownloadsLocale]): string {
	return provider ? text.providers[provider] : text.noProvider;
}

function PackageVersions({ item, locale }: { readonly item: PackageIdentity; readonly locale: DownloadsLocale }) {
	const text = downloadsCopy[locale];
	const publicVersion = item.published ? item.currentVersion : null;
	return (
		<>
			<p class="downloads__package-version">
				{publicVersion ? <>{text.publishedVersion} <strong>{publicVersion}</strong></> : text.statuses['not-yet-published']}
			</p>
			{item.releasedVersion && item.releasedVersion !== publicVersion && (
				<p class="downloads__package-version">{text.gitReleaseVersion} <strong>{item.releasedVersion}</strong></p>
			)}
		</>
	);
}

function utcDateTime(locale: DownloadsLocale) {
	return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
}

export function SecondaryChannelsSection({ channels, locale }: {
	readonly channels?: readonly SecondaryChannel[];
	readonly locale: DownloadsLocale;
}) {
	if (!channels?.length) return null;
	const dateTime = utcDateTime(locale);
	const text = downloadsCopy[locale];
	return (
		<dl class="runtime-matrix__profile">
			{channels.map((channel) => {
				const url = channel.status === 'verified' ? safeHttpsUrl(channel.url) : undefined;
				const docsUrl = channel.status === 'verified' ? safeHttpsUrl(channel.docsUrl) : undefined;
				return (
					<div key={channel.id}>
						<dt>{channel.title}</dt>
						<dd>
							<strong>{text.secondaryChannelStatuses[channel.status]}</strong>
							{channel.status === 'unknown' && <> · {text.secondaryMissingProof}</>}
							{channel.retrievedAt && <> · {text.latestObservation} <time dateTime={channel.retrievedAt}>{dateTime.format(new Date(channel.retrievedAt))} UTC</time></>}
							{channel.version && <> · {text.secondaryObservedVersion} <code>{channel.version}</code></>}
							{channel.targetVersion && channel.version !== channel.targetVersion &&
								<> · {text.secondaryTargetVersion} <code>{channel.targetVersion}</code></>}
							{url && <> · <a href={url} target="_blank" rel="noopener noreferrer">{text.secondaryChannelDetails}</a></>}
							{docsUrl && <> · <a href={docsUrl} target="_blank" rel="noopener noreferrer">{text.secondaryChannelDocs}</a></>}
						</dd>
					</div>
				);
			})}
		</dl>
	);
}

interface PackageMetrics {
	series: ReturnType<typeof dailySeries>;
	counters: readonly DownloadObservation[];
	days: number;
}

function lacksPublicCounter(item: PackageIdentity) {
	return item.published && item.registry !== null && !isStatisticsSource(item.registry);
}

function PackageCount({ item, metrics, locale }: { item: PackageIdentity; metrics: PackageMetrics; locale: DownloadsLocale }) {
	const text = downloadsCopy[locale];
	const daily = metrics.series.find(entry => entry.package.componentId === item.componentId);
	const counter = metrics.counters.find(entry => entry.componentId === item.componentId
		&& entry.registry === item.registry && entry.packageName === item.packageName);
	const count = daily?.total ?? counter?.downloads;
	if (count == null) return <p class="downloads__package-count">{lacksPublicCounter(item) ? text.noPublicCount : text.noFreshMeasurement}</p>;
	return (
		<p class="downloads__package-count">
			<strong data-package-count={item.componentId}>{count.toLocaleString(locale)}</strong>
			{daily ? <span>{text.measuredDownloads} · {text.daysWithData}: {daily.byDay.size}/{metrics.days}</span>
				: counter && <span>{intervalLabel(counter, text)} {counter.version}
					{(counter.status === 'counter-reset' || counter.status === 'partial') && <> · {text.statuses[counter.status]}</>}
				</span>}
		</p>
	);
}

function ArchiveCounts({ counters, locale }: { counters: readonly NativeArchiveCounter[]; locale: DownloadsLocale }) {
	const text = downloadsCopy[locale];
	return <>{counters.map(counter => (
		<p key={counter.releaseUrl} class="downloads__package-count" data-archive-count={counter.downloads}>
			<a href={counter.releaseUrl}>{counter.languages.map(id => text.nativeLanguageNames[id] ?? id).join(' / ')} · v{counter.version}</a>
			<span><strong>{counter.downloads.toLocaleString(locale)}</strong> {text.nativeArchiveDownloads}</span>
			<time dateTime={counter.observedAt}>{utcDateTime(locale).format(new Date(counter.observedAt))} UTC</time>
		</p>
	))}</>;
}

function PackageCards({ packages, nativeChannels, metrics, locale, prefix }: {
	readonly metrics: PackageMetrics | null;
	readonly packages: readonly PackageIdentity[];
	readonly nativeChannels: readonly NativeDistributionLane[];
	readonly locale: DownloadsLocale;
	readonly prefix: string;
}) {
	const text = downloadsCopy[locale];
	return (
		<details class="downloads__disclosure downloads__package-overview" open>
			<summary><h2>{text.packages}</h2></summary>
			<div class="downloads__disclosure-body">
				<p>{text.packageOverview}</p>
				<div class="downloads__package-grid">
					{packages.map((item) => {
						const registryUrl = registryPackageUrl(item);
						const detailUrl = `${prefix}downloads/${item.componentId}/`;
						return (
							<AppPanel as="article" className="downloads__package-card" key={item.componentId}>
								<div>
									<h3><DownloadLanguageIcon id={item.componentId} locale={locale} prefix={prefix} />{packageLanguage(item.title)}</h3>
									<p class="downloads__package-registry">
										{registryUrl ? <a href={registryUrl} target="_blank" rel="noopener noreferrer"
											aria-label={`${text.registryDetails} · ${item.registry} · ${item.packageName}`}>{item.registry} ↗</a>
											: item.registry ?? text.noProvider}
										{item.packageName && <> · <bdi>{item.packageName}</bdi></>}
									</p>
									<PackageVersions item={item} locale={locale} />
									{metrics && <PackageCount item={item} metrics={metrics} locale={locale} />}
									<p>{currentPublicEvidence(item)?.consumer ? text.publicConsumerVerified : text.publicConsumerPending}</p>
								</div>
								<div class="downloads__package-actions">
									<AppActionLink className="downloads__detail-link" href={detailUrl} aria-label={item.packageName ? `${text.viewPackage} · ${packageLanguage(item.title)}` : undefined}>{text.viewPackage}</AppActionLink>
								</div>
							</AppPanel>
						);
					})}
					{nativeChannels.map((channel) => (
						<AppPanel as="article" className="downloads__package-card" key={channel.id}>
							<div>
								<h3><DownloadLanguageIcon id={channel.id} locale={locale} prefix={prefix} />{text.nativeLanguageNames[channel.id] ?? channel.id}</h3>
								<p class="downloads__package-registry">{text.nativeArchive}</p>
								<p class="downloads__package-version">{text.nativeCoreVersion} <strong>{channel.version}</strong></p>
								<p>{channel.availability === 'verified-publication' ? text.publicConsumerVerified : text.nativePending}</p>
								{channel.availability === 'pending-native-distribution' && channel.previousPublication && (
									<p>{text.previousNativeVersion} <strong>{channel.previousPublication.version}</strong></p>
								)}
							</div>
							<div class="downloads__package-actions">
								<AppActionLink className="downloads__detail-link" href={`${prefix}downloads/${channel.id}/`}>{text.viewNativeSdk}</AppActionLink>
							</div>
						</AppPanel>
					))}
				</div>
			</div>
		</details>
	);
}

function NativeSdkDetails({ channel, locale, prefix, archiveCounters }: {
	readonly archiveCounters: readonly NativeArchiveCounter[];
	readonly channel: NativeDistributionLane;
	readonly locale: DownloadsLocale;
	readonly prefix: string;
}) {
	const text = downloadsCopy[locale];
	const name = text.nativeLanguageNames[channel.id] ?? channel.id;
	const release = `https://github.com/${CANONICAL_RELEASE_REPOSITORY}/releases/tag/${encodeURIComponent(channel.componentTag)}`;
	const currentVerified = channel.availability === 'verified-publication';
	const previous = channel.availability === 'pending-native-distribution' ? channel.previousPublication : undefined;
	const verified = currentVerified ? channel : previous;
	return (
		<section class="downloads" data-native-sdk={channel.id}>
			<header class="downloads__heading">
				<a class="downloads__back" href={`${prefix}downloads/`}>← {text.backToPackages}</a>
				<h1>{name} · {text.nativeArchive}</h1>
				<p>{currentVerified ? text.publicConsumerVerified : text.nativeInstallPending}</p>
				<ArchiveCounts counters={archiveCounters} locale={locale} />
				<p class="downloads__release-identity">{text.nativeCoreVersion} <strong>{channel.version}</strong></p>
				{previous && <p class="downloads__release-identity">{text.previousNativeVersion} <strong>{previous.version}</strong></p>}
				<div class="downloads__links">
					{verified && <AppActionLink href={verified.installation.url}>{text.nativeDownload}</AppActionLink>}
					<a href={release} target="_blank" rel="noopener noreferrer">{text.nativeCoreRelease}</a>
				</div>
			</header>
			{verified && (
				<details class="downloads__disclosure downloads__provenance">
					<summary><h2>{text.nativeInstallCommand}</h2></summary>
					<div class="downloads__disclosure-body">
						<p>{verified.target}</p>
						<p><code>{verified.installation.command}</code></p>
						<p>{text.nativeChecksum} <code>{verified.sha256}</code></p>
					</div>
				</details>
			)}
		</section>
	);
}

function ObservationTable({
	observations, locale, emptyMessage, tableName,
}: {
	readonly observations: readonly DownloadObservation[];
	readonly locale: DownloadsLocale;
	readonly emptyMessage: string;
	readonly tableName: 'registry' | 'assets';
}) {
	const text = downloadsCopy[locale];
	const number = new Intl.NumberFormat(locale);
	const dateTime = utcDateTime(locale);
	if (observations.length === 0) return <p class="downloads__notice" role="status">{emptyMessage}</p>;
	const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
	const clock = new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone: 'UTC' });
	const rows = [...observations].sort(recentCountsFirst);
	return (
		<div class="downloads__table" role="region" aria-label={tableName === 'assets' ? text.releaseAssets : text.registryActivity} tabIndex={0}>
			<table role="table" data-downloads-table={tableName}>
				<thead role="rowgroup"><tr role="row">{[text.packageName, text.provider, text.period, text.total, text.state, text.observed]
					.map((label) => <th role="columnheader" scope="col" key={label}>{label}</th>)}</tr></thead>
				<tbody role="rowgroup">{rows.map((item) => {
					const observed = new Date(item.observedAt);
					const provider = providerLabel(item.registry, text);
					const sourceUrl = safeHttpsUrl(item.provenance?.url);
					const digest = item.provenance?.responseSha256;
					const retrievedAt = item.provenance?.retrievedAt;
					const identity = item.assetName ?? item.packageName ?? item.componentId;
					return (
						<tr role="row" key={JSON.stringify([item.componentId, item.registry, item.level, item.version, item.sourceReleaseTag, item.assetName, item.start, item.end])}
							data-downloads-observation={item.level}>
							<th role="rowheader" scope="row">{identity}<small>{item.level === 'native-asset' ? text.projectReleaseAsset : text.levels[item.level]}
								{item.version && (item.level === 'version' ? ` ${item.version}` : ` · ${text.version} ${item.version}`)}
								{item.sourceReleaseTag ? ` · ${text.projectReleaseTag} ${item.sourceReleaseTag}` : ''}</small></th>
							<td role="cell" data-label={text.provider}>
								{sourceUrl
									? <a class="downloads__source-link" href={sourceUrl} target="_blank" rel="noopener noreferrer"
										aria-label={`${provider} · ${text.sourceRecord}`}>{provider} ↗</a>
									: <span>{provider}</span>}
								{!sourceUrl && item.registry && <small>{text.sourceUnavailable}</small>}
								{digest && retrievedAt && <details class="downloads__provenance">
									<summary>{text.provenance}</summary>
									<p>{text.sourceRetrieved}: <time dateTime={retrievedAt}>{dateTime.format(new Date(retrievedAt))} UTC</time></p>
									<p>{text.responseDigest}: <code>{digest}</code></p>
								</details>}
							</td>
							<td role="cell" data-label={text.period}>
								<span>{dayLabel(item, text, day)}</span>
								{(item.start || item.interval === 'cumulative') && <small>{intervalLabel(item, text)}</small>}
							</td>
							<td role="cell" data-label={text.total}><strong class={item.downloads === null ? undefined : 'downloads__count'}>
								{item.downloads === null ? '—' : number.format(item.downloads)}
							</strong></td>
							<td role="cell" data-label={text.state}>{text.statuses[item.status]}</td>
							<td role="cell" data-label={text.observed}><time dateTime={item.observedAt}>
								{day.format(observed)}<small>{clock.format(observed)} UTC</small>
							</time></td>
						</tr>
					);
				})}</tbody>
			</table>
		</div>
	);
}

export function DownloadsView({ locale, prefix, snapshot, catalog, nativeChannels = [], packageId, archiveCounters = [] }: DownloadsViewProps) {
	const text = downloadsCopy[locale];
	const [interactive, setInteractive] = useState(false);
	useEffect(() => setInteractive(true), []);
	const [days, setDays] = useState(30);
	const [registry, setRegistry] = useState<DownloadRegistry | null>(null);
	const [languages, setLanguages] = useState<string[]>([]);
	const [version, setVersion] = useState('');
	const native = nativeChannels.find(({ id }) => id === packageId);
	if (native) return <NativeSdkDetails archiveCounters={archiveCounters} channel={native} locale={locale} prefix={prefix} />;
	const packages = catalog.filter((item) => item.registry && downloadsPackageId(item.componentId));
	const selected = packages.find(({ componentId }) => componentId === packageId);
	const now = new Date();
	const filters = { days, registry, version: version || null, packages: packageId ? [packageId] : languages };
	const report = snapshot ? selectPackageDownloads(snapshot, filters, now) : null;
	const assetReport = snapshot && packageId
		? selectPackageDownloads(snapshot, { ...filters, packages: ['project'] }, now)
		: report;
	const registryObservations = report?.observations.filter((item) => item.level !== 'native-asset') ?? [];
	const releaseAssetObservations = (assetReport?.observations ?? []).filter((item) => item.level === 'native-asset'
		&& (!packageId || (selected?.projectReleaseTag !== null && selected?.projectReleaseTag !== undefined
			&& item.sourceReleaseTag === selected.projectReleaseTag)));
	const displayedObservations = [...registryObservations, ...releaseAssetObservations];
	const versions = [...new Set((snapshot ? snapshotObservations(snapshot) : [])
		.filter((item) => (!registry || item.registry === registry)
			&& (packageId ? item.componentId === packageId || (item.componentId === 'project' && item.sourceReleaseTag === selected?.projectReleaseTag)
				: !languages.length || languages.includes(item.componentId)))
		.flatMap(({ version, sourceReleaseTag }) => [version, sourceReleaseTag])
		.filter((value): value is string => Boolean(value)))].sort();
	const matchesLanguage = (id: string) => !languages.length || languages.includes(id);
	const visiblePackages = packages.filter(item => matchesLanguage(item.componentId) && (!registry || item.registry === registry));
	const visibleNative = !packageId && !version && (!registry || registry === 'github')
		? nativeChannels.filter(channel => matchesLanguage(channel.id)) : [];
	const visibleArchives = archiveCounters.filter(counter =>
		visibleNative.some(channel => counter.languages.includes(channel.id)));
	const exportValue = report ? {
		...report, observations: displayedObservations,
		...(visibleArchives.length && { nativeArchives: visibleArchives }),
	} : null;
	const languageChoices = [
		...packages.map(item => ({ id: item.componentId, name: packageLanguage(item.title) })),
		...nativeChannels.map(({ id }) => ({ id, name: text.nativeLanguageNames[id] ?? id })),
	];
	const latestCounters = new Map<string, DownloadObservation>();
	for (const item of registryObservations) {
		if (item.interval !== 'cumulative' || item.level !== (version ? 'version' : 'package') || item.downloads === null
			|| !['measured', 'reportable-zero', 'counter-reset'].includes(item.status)
			|| !packages.some(pkg => pkg.componentId === item.componentId && pkg.packageName === item.packageName && pkg.registry === item.registry)) continue;
		const prior = latestCounters.get(item.componentId);
		if (!prior || Date.parse(item.observedAt) > Date.parse(prior.observedAt)) latestCounters.set(item.componentId, item);
	}
	const totals = [...latestCounters.values()];
	const metrics = report ? {
		series: dailySeries(registryObservations, report.packages),
		counters: version ? [...totals, ...registryObservations.filter(item =>
			item.interval === 'seven-day-version' && item.level === 'version' && item.downloads !== null
			&& (item.status === 'measured' || item.status === 'reportable-zero' || item.status === 'partial'),
		)] : totals,
		days: report.coverage.requestedDays,
	} : null;
	// Keep sources without a daily series visible, outside the period total.
	const cumulativeOnly = !selected && !version ? totals.filter(counter =>
		!metrics?.series.some(series => series.package.componentId === counter.componentId)) : [];
	const missing = !selected && !version && !registry && metrics ? visiblePackages.filter(item =>
		!latestCounters.has(item.componentId) && !metrics.series.some(row => row.package.componentId === item.componentId)) : [];
	const missingGroups = [
		{ label: text.noPublicCount, items: missing.filter(lacksPublicCounter) },
		{ label: text.noFreshMeasurement, items: missing.filter(item => !lacksPublicCounter(item)) },
	];
	const snapshotTime = utcDateTime(locale);
	const freshnessTime = (value: string | null) => value === null ? null : snapshotTime.format(new Date(value));
	const registryLinks = selected ? packageLinks(selected) : [];
	const releaseLink = selected ? safeHttpsUrl(selected.releaseUrl) : undefined;
	const evidence = currentPublicEvidence(selected);
	const componentRelease = safeHttpsUrl(evidence?.componentReleaseUrl);
	const consumer = evidence?.consumer;
	const workflowLink = safeHttpsUrl(consumer?.workflowUrl);
	return (
		<section class="downloads">
			<header class="downloads__heading">
				{selected && <a class="downloads__back" href={`${prefix}downloads/`}>← {text.backToPackages}</a>}
				<h1>{selected?.packageName ?? text.title}</h1>
				{cumulativeOnly.length || missing.length ? <p class="downloads__aggregates" data-aggregate-only="">
					{!!cumulativeOnly.length && <span>{text.cumulativeOnly}</span>}
					{cumulativeOnly.map(counter => <a key={counter.componentId} href={`${prefix}downloads/${counter.componentId}/`}
						title={`${providerLabel(counter.registry, text)} · ${freshnessTime(counter.observedAt)} UTC`}>
						<DownloadLanguageIcon id={counter.componentId} locale={locale} prefix={prefix} />{' '}
						{packageLanguage(packages.find(item => item.componentId === counter.componentId)?.title ?? counter.componentId)}{' '}
						<strong>{counter.downloads?.toLocaleString(locale)}</strong>
					</a>)}
					{missingGroups.map(({ label, items }) => items.length > 0 && <Fragment key={label}>
						<span>{label}</span>
						{items.map(item => <a key={item.componentId} href={`${prefix}downloads/${item.componentId}/`}>
							<DownloadLanguageIcon id={item.componentId} locale={locale} prefix={prefix} />
							{packageLanguage(item.title)}
						</a>)}
					</Fragment>)}
				</p> : <p>{selected ? text.packageIntro : text.overviewIntro}</p>}
				<ArchiveCounts counters={visibleArchives} locale={locale} />
				{selected && <PackageVersions item={selected} locale={locale} />}
				{selected && <div class="downloads__links">
					{registryLinks.filter(({ type }) => type === 'registry').map(({ link, type }) => <a href={link} key={type} target="_blank" rel="noopener noreferrer">{text.registryDetails}</a>)}
					{componentRelease && <a href={componentRelease} target="_blank" rel="noopener noreferrer">{text.componentRelease}</a>}
					{releaseLink && <a href={releaseLink} target="_blank" rel="noopener noreferrer">{text.projectRelease}</a>}
				</div>}
				{selected && <p class="downloads__release-identity">
					{selected.projectReleaseTag ? <>{text.projectReleaseTag} <strong>{selected.projectReleaseTag}</strong> · {selected.projectReleaseIdentitySource === 'verified-npm-publication' ? text.releaseIdentityFromReceipt : text.releaseIdentityFromGit}</> : text.noProjectRelease}
				</p>}
				{selected && (consumer ? <details class="downloads__provenance">
					<summary>{text.publicConsumerVerified} · {evidence?.version}</summary>
					<p>{text.consumerProofDigest} <code>{consumer.sha256}</code></p>
					{workflowLink && <a href={workflowLink} target="_blank" rel="noopener noreferrer">{text.publicationWorkflow}</a>}
				</details> : <p>{text.publicConsumerPending}</p>)}
			</header>
			{metrics && snapshot && visiblePackages.length > 0 && <DownloadsChart locale={locale} prefix={prefix}
				end={snapshot.requestedWindow.end} days={metrics.days} interactive={interactive} series={metrics.series}
				totals={totals} observations={registryObservations} packages={report!.packages} singleSource={!!packageId || languages.length === 1 || !!registry}
				npmWeek={days === 7 && (packageId === 'ts' || languages.length === 1 && languages[0] === 'ts' || registry === 'npm')} />}
			{!!selected?.secondaryChannels?.length && <details class="downloads__disclosure downloads__provenance" data-secondary-channels={selected.componentId}>
				<summary><h2>{text.secondaryChannels}</h2></summary>
				<div class="downloads__disclosure-body">
					<SecondaryChannelsSection channels={selected.secondaryChannels} locale={locale} />
				</div>
			</details>}
			{report && !packageId && <fieldset class="downloads__languages" disabled={!interactive}>
				<legend>{text.languages}</legend>
				<AppActionButton type="button" aria-pressed={!languages.length} onClick={() => {
					setLanguages([]);
					setVersion('');
				}}>{text.allLanguages}</AppActionButton>
				{languageChoices.map(({ id: componentId, name }) => (
					<AppActionButton type="button" key={componentId} data-sdk={componentId} aria-pressed={languages.includes(componentId)}
						onClick={() => {
							setLanguages(ids => ids.includes(componentId) ? ids.filter(id => id !== componentId) : [...ids, componentId]);
							setVersion('');
						}}><DownloadLanguageIcon id={componentId} locale={locale} prefix={prefix} />{name}</AppActionButton>
				))}
			</fieldset>}
			{report && <div class="downloads__filters">
				<label>{text.dailyWindow}
					<AppSelect class="downloads__select" disabled={!interactive} value={days} onChange={(event) => setDays(Number(event.currentTarget.value))}>
						{[7, 30, 90].map((value) => <option value={value} key={value}>{value} {text.days}</option>)}
					</AppSelect>
				</label>
				<label>{text.provider}
					<AppSelect class="downloads__select" disabled={!interactive} value={registry ?? ''} onChange={(event) => {
						const next = event.currentTarget.value;
						setVersion('');
						setRegistry(isStatisticsSource(next) ? next : null);
					}}>
						<option value="">{text.allSources}</option>
						{STATISTICS_SOURCES.map(source => <option key={source} value={source}>{text.providers[source]}</option>)}
					</AppSelect>
				</label>
				{versions.length > 0 && <label>{text.filterVersion}
					<AppSelect class="downloads__select" disabled={!interactive} value={version} onChange={(event) => setVersion(event.currentTarget.value)}>
						<option value="">{text.allVersions}</option>
						{versions.map((value) => <option key={value} value={value}>{value}</option>)}
					</AppSelect>
				</label>}
      <AppActionButton type="button" className="button" disabled={!interactive || exportValue === null} onClick={() => exportValue && exportReport(exportValue)}>{text.exportReport}</AppActionButton>
			</div>}
			{!packageId && <PackageCards metrics={metrics} packages={visiblePackages} nativeChannels={visibleNative} locale={locale} prefix={prefix} />}
			{totals.length > 0 && <details class="downloads__disclosure">
				<summary><h2>{text.registryTotals}</h2></summary>
				<div class="downloads__disclosure-body downloads__totals" aria-live="polite">
					{totals.map(item => <p class="downloads__result" key={item.componentId}>
						<strong data-registry-total={item.registry}>{item.downloads?.toLocaleString(locale)}</strong>
						{' '}{providerLabel(item.registry, text)} {item.version}
						<span>{text.registryCumulativeInterval}
							{item.status === 'counter-reset' && <> · {text.statuses['counter-reset']}</>}
						</span>
					</p>)}
				</div>
			</details>}
			{report && <>
				<details class="downloads__disclosure downloads__coverage">
					<summary><h2>{text.sourceFreshness}</h2></summary>
					<div class="downloads__disclosure-body">
						<p class="downloads__notice">
							{text.updated} <time dateTime={report.generatedAt}>{snapshotTime.format(new Date(report.generatedAt))} UTC</time> · {text.coverage} · {text.coverageLabel}: {report.coverage.measuredDailyDays}/{report.coverage.requestedDays} {text.measuredDailyDays} ({report.coverage.observedDailyDays} {text.observedCount}). {text.selectedWindow}: {report.coverage.selectedDays} {text.days} ({report.coverage.requestedDays} {text.availableWindow}).
						</p>
						<ul class="downloads__freshness" aria-label={text.sourceFreshness}>
							{Object.entries(report.coverage.sources).map(([source, evidence]) => <li key={source}>
								<strong>{source === 'none' ? text.noSource : providerLabel(source as DownloadRegistry, text)}</strong>: {evidence.measured} {text.measured}, {evidence.stale} {text.stale}, {evidence.partial} {text.partial}. {text.latestMeasured}: {evidence.latestMeasuredAt ? <time dateTime={evidence.latestMeasuredAt}>{freshnessTime(evidence.latestMeasuredAt)}</time> : text.noFreshMeasurement}; {text.latestObservation}: {evidence.latestObservedAt ? <time dateTime={evidence.latestObservedAt}>{freshnessTime(evidence.latestObservedAt)}</time> : text.noObservation}.
							</li>)}
						</ul>
					</div>
				</details>
				<details class="downloads__disclosure downloads__activity" data-downloads-section="registry">
					<summary><h2>{text.registryActivity}</h2></summary>
					<div class="downloads__disclosure-body">
						<p>{text.registryActivityDescription}</p>
						<ObservationTable observations={registryObservations} locale={locale} tableName="registry" emptyMessage={text.noRegistryActivity} />
					</div>
				</details>
				<details class="downloads__disclosure downloads__activity" data-downloads-section="assets">
					<summary><h2>{text.releaseAssets}</h2></summary>
					<div class="downloads__disclosure-body">
						<p>{selected ? <>{text.relatedReleaseAssets} {selected.projectReleaseTag ?? text.noProjectRelease}.</> : text.releaseAssetsDescription}</p>
						<p class="downloads__notice">{text.assetCountsAreSeparate}</p>
						<ObservationTable observations={releaseAssetObservations} locale={locale} tableName="assets" emptyMessage={text.noReleaseAssets} />
					</div>
				</details>
				{!displayedObservations.length && !visibleArchives.length && <p class="downloads__notice" role="status">{text.empty}</p>}
			</>}
			{!report && <p class="downloads__notice" role="status">{text.unavailable}</p>}
		</section>
	);
}

function packageLinks(item: PackageIdentity): { type: 'registry' | 'release'; link: string }[] {
	const registry = registryPackageUrl(item);
	const release = safeHttpsUrl(item.releaseUrl);
	return [
		...(registry ? [{ type: 'registry' as const, link: registry }] : []),
		...(release ? [{ type: 'release' as const, link: release }] : []),
	];
}
