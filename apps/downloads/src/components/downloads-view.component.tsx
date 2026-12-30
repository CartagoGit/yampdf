/** @jsxFrag Fragment */
/** @jsx h */
import { Fragment, h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { AppSelect } from '../../../../libs/app-shell/app-select.component.tsx';
import { AppPanel } from '../../../../libs/app-shell/app-panel.component.tsx';
import { AppActionButton, AppActionLink } from '../../../../libs/app-shell/app-action.component.tsx';
import { CANONICAL_RELEASE_REPOSITORY, STATISTICS_SOURCES, isStatisticsSource, snapshotObservations, type DownloadObservation, type DownloadRegistry, type DownloadSnapshot, type PackageIdentity, type SecondaryChannel } from '../../../../libs/package-downloads/downloads.model.ts';
import type { NativeDistributionLane } from '../../../../libs/package-downloads/native-distribution.service.ts';
import { selectPackageDownloads } from '../../../../libs/package-downloads/downloads-query.service.ts';
import { downloadsCopy, type DownloadsLocale } from './downloads-copy.constant.ts';

export interface DownloadsViewProps extends DownloadsData {
	readonly locale: DownloadsLocale;
	readonly prefix: string;
	readonly packageId?: string;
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

function DownloadChart({ observations, locale, end, days, interactive }: {
	observations: readonly DownloadObservation[]; locale: DownloadsLocale; end: string; days: number; interactive: boolean;
}) {
	const [cursor, setCursor] = useState<number | null>(null);
	const series = observations.filter((item) => item.registry === 'npm' && item.level === 'package' && item.interval === 'daily'
		&& item.start && item.downloads !== null && (item.status === 'measured' || item.status === 'reportable-zero'))
		.sort((left, right) => (left.start ?? '').localeCompare(right.start ?? ''));
	if (!series.length) return null;
	const text = downloadsCopy[locale];
	const total = series.reduce((sum, item) => sum + (item.downloads ?? 0), 0);
	const peak = Math.max(1, ...series.map(({ downloads }) => downloads ?? 0));
	// Keep the midpoint integral and the tick positions proportional.
	const step = Math.max(2, 10 ** Math.floor(Math.log10(peak)));
	const max = peak === 1 ? 1 : Math.ceil(peak / step) * step;
	const number = new Intl.NumberFormat(locale);
	const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
	const byDate = new Map(series.map(item => [item.start, item.downloads]));
	const lastDay = new Date(`${end}T00:00:00Z`);
	const timeline = Array.from({ length: days }, (_, index) => {
		const day = new Date(lastDay.getTime() - (days - index - 1) * 86_400_000);
		const iso = day.toISOString().slice(0, 10);
		const count = byDate.get(iso);
		return { day, iso, count, label: `${date.format(day)} · ${count == null ? text.noFreshMeasurement : number.format(count)}` };
	});
	const firstDay = timeline[0]!.day;
	const active = cursor ?? timeline.findIndex(item => item.iso === series.at(-1)!.start);
	const tick = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
	return (
      <AppPanel as="figure" className="downloads__chart">
			<figcaption>{text.chart} · {series[0]!.packageName ?? series[0]!.componentId}</figcaption>
			<p class="downloads__result">
				<strong data-downloads-daily-total={total}>{number.format(total)}</strong> {text.measuredDownloads}
				<span>{date.formatRange(firstDay, lastDay)} · {text.daysWithData}: {series.length}</span>
			</p>
			<div class="downloads__plot">
				<div class="downloads__scale" aria-hidden="true">
					<span>{number.format(max)}</span>
					{max > 1 && <span>{number.format(max / 2)}</span>}
					<span>0</span>
				</div>
				<div class="downloads__bars" aria-hidden="true">
					{timeline.map(({ iso, label, count }, index) => <span key={iso} title={label}
						data-day={iso} data-count={count ?? 'missing'} data-current={active === index || undefined}
						onPointerEnter={() => setCursor(index)}
						style={{ '--download-bar-size': count == null ? '0%' : `${count / max * 100}%` }} />)}
				</div>
				<div class="downloads__ticks" aria-hidden="true">
					<span>{tick.format(firstDay)}</span>
					{days > 3 && <span>{tick.format(timeline[Math.floor(days / 2)]!.day)}</span>}
					{days > 1 && <span>{tick.format(lastDay)}</span>}
				</div>
				<input type="range" min="0" max={days - 1} value={active} disabled={!interactive || days === 1}
					aria-label={text.chart} aria-valuetext={timeline[active]!.label}
					onInput={event => setCursor(event.currentTarget.valueAsNumber)} />
				<output>{timeline[active]!.label}</output>
			</div>
      </AppPanel>
	);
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

function PackageCards({ packages, nativeChannels, locale, prefix }: {
	readonly packages: readonly PackageIdentity[];
	readonly nativeChannels: readonly NativeDistributionLane[];
	readonly locale: DownloadsLocale;
	readonly prefix: string;
}) {
	const text = downloadsCopy[locale];
	return (
		<section class="downloads__package-overview" aria-labelledby="downloads-packages-title">
			<div class="downloads__section-heading">
				<h2 id="downloads-packages-title">{text.packages}</h2>
				<p>{text.packageOverview}</p>
			</div>
			<div class="downloads__package-grid">
				{packages.map((item) => {
					const registryUrl = registryPackageUrl(item);
					const detailUrl = `${prefix}downloads/${item.componentId}/`;
					return (
            <AppPanel as="article" className="downloads__package-card" key={item.componentId}>
							<div>
								<p class="downloads__package-registry">{item.registry ?? text.noProvider}</p>
								<h3>{item.packageName ?? item.title}</h3>
                {item.packageName && item.title !== item.packageName && <p>{item.title}</p>}
								<PackageVersions item={item} locale={locale} />
								<p>{currentPublicEvidence(item)?.consumer ? text.publicConsumerVerified : text.publicConsumerPending}</p>
							</div>
							<div class="downloads__package-actions">
                <AppActionLink className="downloads__detail-link" href={detailUrl}>{text.viewPackage}</AppActionLink>
                {registryUrl && <AppActionLink href={registryUrl} target="_blank" rel="noopener noreferrer">{text.registryDetails}</AppActionLink>}
							</div>
            </AppPanel>
					);
				})}
				{nativeChannels.map((channel) => (
					<AppPanel as="article" className="downloads__package-card" key={channel.id}>
						<div>
							<p class="downloads__package-registry">{text.nativeArchive}</p>
							<h3>{text.nativeLanguageNames[channel.id] ?? channel.id}</h3>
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
		</section>
	);
}

function NativeSdkDetails({ channel, locale, prefix }: {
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
				<p class="downloads__release-identity">{text.nativeCoreVersion} <strong>{channel.version}</strong></p>
				{previous && <p class="downloads__release-identity">{text.previousNativeVersion} <strong>{previous.version}</strong></p>}
				<div class="downloads__links">
					{verified && <AppActionLink href={verified.installation.url}>{text.nativeDownload}</AppActionLink>}
					<a href={release} target="_blank" rel="noopener noreferrer">{text.nativeCoreRelease}</a>
				</div>
			</header>
			{verified && (
				<AppPanel as="section" className="downloads__provenance" aria-labelledby="native-install-title">
					<h2 id="native-install-title">{text.nativeInstallCommand}</h2>
					<p>{verified.target}</p>
					<p><code>{verified.installation.command}</code></p>
					<p>{text.nativeChecksum} <code>{verified.sha256}</code></p>
				</AppPanel>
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

export function DownloadsView({ locale, prefix, snapshot, catalog, nativeChannels = [], packageId }: DownloadsViewProps) {
	const text = downloadsCopy[locale];
	const [interactive, setInteractive] = useState(false);
	useEffect(() => setInteractive(true), []);
	const [days, setDays] = useState(30);
	const [registry, setRegistry] = useState<DownloadRegistry | null>(null);
	const [languages, setLanguages] = useState<string[]>([]);
	const [version, setVersion] = useState('');
	const native = nativeChannels.find(({ id }) => id === packageId);
	if (native) return <NativeSdkDetails channel={native} locale={locale} prefix={prefix} />;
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
	const exportValue = report ? { ...report, observations: displayedObservations } : null;
	const versions = [...new Set((snapshot ? snapshotObservations(snapshot) : [])
		.filter((item) => (!registry || item.registry === registry)
			&& (packageId ? item.componentId === packageId || (item.componentId === 'project' && item.sourceReleaseTag === selected?.projectReleaseTag)
				: !languages.length || languages.includes(item.componentId)))
		.flatMap(({ version, sourceReleaseTag }) => [version, sourceReleaseTag])
		.filter((value): value is string => Boolean(value)))].sort();
	const visiblePackages = languages.length ? packages.filter(item => languages.includes(item.componentId)) : packages;
	const totals = registryObservations.filter(item => item.interval === 'cumulative'
		&& item.level === (version ? 'version' : 'package') && item.downloads !== null
		&& (item.status === 'measured' || item.status === 'reportable-zero'));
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
				<p>{selected ? text.packageIntro : text.overviewIntro}</p>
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
			{report && snapshot && report.packages.filter((item) => item.registry === 'npm' && (!packageId || item.componentId === packageId))
				.map((item) => <DownloadChart key={`${item.componentId}-${days}`} locale={locale}
					end={snapshot.requestedWindow.end} days={report.coverage.requestedDays} interactive={interactive}
					observations={report.observations.filter(({ componentId, level }) => componentId === item.componentId && level === 'package')} />)}
			{!!selected?.secondaryChannels?.length && <details class="downloads__provenance" data-secondary-channels={selected.componentId}>
				<summary>{text.secondaryChannels}</summary>
				<SecondaryChannelsSection channels={selected.secondaryChannels} locale={locale} />
			</details>}
			{report && !packageId && <fieldset class="downloads__languages" disabled={!interactive}>
				<legend>{text.languages}</legend>
				<AppActionButton type="button" aria-pressed={!languages.length} onClick={() => {
					setLanguages([]);
					setVersion('');
				}}>{text.allLanguages}</AppActionButton>
				{packages.map(({ componentId, title }) => (
					<AppActionButton type="button" key={componentId} data-sdk={componentId} aria-pressed={languages.includes(componentId)}
						onClick={() => {
							setLanguages(ids => ids.includes(componentId) ? ids.filter(id => id !== componentId) : [...ids, componentId]);
							setVersion('');
						}}>{title.replace(/^YamPdf | (binding|SDK|core)$/gu, '')}</AppActionButton>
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
			{totals.length > 0 && <section class="downloads__totals" aria-live="polite">
				<h2>{text.registryTotals}</h2>
				{totals.map(item => <p class="downloads__result" key={item.componentId}>
					<strong data-registry-total={item.registry}>{item.downloads?.toLocaleString(locale)}</strong>
					{' '}{providerLabel(item.registry, text)} {item.version}
					<span>{text.registryCumulativeInterval}</span>
				</p>)}
			</section>}
			{!packageId && <PackageCards packages={visiblePackages} nativeChannels={languages.length ? [] : nativeChannels} locale={locale} prefix={prefix} />}
			{report && <>
				<AppPanel as="details" className="downloads__coverage">
					<summary>{text.sourceFreshness}</summary>
					<p class="downloads__notice">
						{text.updated} <time dateTime={report.generatedAt}>{snapshotTime.format(new Date(report.generatedAt))} UTC</time> · {text.coverage} · {text.coverageLabel}: {report.coverage.measuredDailyDays}/{report.coverage.requestedDays} {text.measuredDailyDays} ({report.coverage.observedDailyDays} {text.observedCount}). {text.selectedWindow}: {report.coverage.selectedDays} {text.days} ({report.coverage.requestedDays} {text.availableWindow}).
					</p>
					<ul class="downloads__freshness" aria-label={text.sourceFreshness}>
						{Object.entries(report.coverage.sources).map(([source, evidence]) => <li key={source}>
							<strong>{source === 'none' ? text.noSource : providerLabel(source as DownloadRegistry, text)}</strong>: {evidence.measured} {text.measured}, {evidence.stale} {text.stale}, {evidence.partial} {text.partial}. {text.latestMeasured}: {evidence.latestMeasuredAt ? <time dateTime={evidence.latestMeasuredAt}>{freshnessTime(evidence.latestMeasuredAt)}</time> : text.noFreshMeasurement}; {text.latestObservation}: {evidence.latestObservedAt ? <time dateTime={evidence.latestObservedAt}>{freshnessTime(evidence.latestObservedAt)}</time> : text.noObservation}.
						</li>)}
					</ul>
				</AppPanel>
				<section class="downloads__activity" data-downloads-section="registry" aria-labelledby="downloads-registry-title">
					<div class="downloads__section-heading">
						<h2 id="downloads-registry-title">{text.registryActivity}</h2>
						<p>{text.registryActivityDescription}</p>
					</div>
					<ObservationTable observations={registryObservations} locale={locale} tableName="registry" emptyMessage={text.noRegistryActivity} />
				</section>
				<section class="downloads__activity" data-downloads-section="assets" aria-labelledby="downloads-assets-title">
					<div class="downloads__section-heading">
						<h2 id="downloads-assets-title">{text.releaseAssets}</h2>
						<p>{selected ? <>{text.relatedReleaseAssets} {selected.projectReleaseTag ?? text.noProjectRelease}.</> : text.releaseAssetsDescription}</p>
						<p class="downloads__notice">{text.assetCountsAreSeparate}</p>
					</div>
					<ObservationTable observations={releaseAssetObservations} locale={locale} tableName="assets" emptyMessage={text.noReleaseAssets} />
				</section>
				{report.observations.length === 0 && releaseAssetObservations.length === 0 && <p class="downloads__notice" role="status">{text.empty}</p>}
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
