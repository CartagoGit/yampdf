/** @jsxFrag Fragment */
/** @jsx h */
import { Fragment, h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { DownloadObservation, DownloadRegistry, DownloadSnapshot, PackageIdentity } from '../../../../libs/package-downloads/downloads.model.ts';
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
}

export function downloadsPackageId(id: string): boolean {
	return /^[a-z][a-z0-9-]{0,62}$/u.test(id);
}

function safeHttpsUrl(value: string | null): string | undefined {
	if (!value) return undefined;
	try {
		const url = new URL(value);
		if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
	} catch { /* Invalid collector links are omitted. */ }
	return undefined;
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

function dayLabel(observation: DownloadObservation, text: typeof downloadsCopy[DownloadsLocale]): string {
	if (observation.interval === 'cumulative') return text.lifetime;
	if (!observation.start) return text.noDate;
	return observation.end && observation.end !== observation.start
		? `${observation.start} – ${observation.end}`
		: observation.start;
}

function DownloadChart({ observations, locale }: { observations: readonly DownloadObservation[]; locale: DownloadsLocale }) {
	const series = observations.filter((item) => item.registry === 'npm' && item.level === 'package' && item.interval === 'daily'
		&& item.start && item.downloads !== null && (item.status === 'measured' || item.status === 'reportable-zero'))
		.sort((left, right) => (left.start ?? '').localeCompare(right.start ?? ''));
	if (!series.length) return null;
	const text = downloadsCopy[locale];
	const total = series.reduce((sum, item) => sum + (item.downloads ?? 0), 0);
	const max = Math.max(1, ...series.map(({ downloads }) => downloads ?? 0));
	const number = new Intl.NumberFormat(locale);
	const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
	const firstDay = new Date(`${series[0]!.start}T00:00:00Z`);
	const lastDay = new Date(`${series.at(-1)!.start}T00:00:00Z`);
	return (
		<figure class="downloads__chart">
			<figcaption>{text.chart} · {series[0]!.packageName ?? series[0]!.componentId}</figcaption>
			<p class="downloads__result">
				<strong data-downloads-daily-total={total}>{number.format(total)}</strong> {text.measuredDownloads}
				<span>{date.formatRange(firstDay, lastDay)} · {text.daysWithData}: {series.length}</span>
			</p>
			<div class="downloads__bars" aria-hidden="true">
				{series.map((item) => <span key={item.start} title={`${item.start} · ${item.downloads}`}
					style={{ '--download-bar-size': `${((item.downloads ?? 0) / max) * 100}%` }} />)}
			</div>
		</figure>
	);
}

export function DownloadsView({ locale, prefix, snapshot, catalog, packageId }: DownloadsViewProps) {
	const text = downloadsCopy[locale];
	const [interactive, setInteractive] = useState(false);
	useEffect(() => setInteractive(true), []);
	const [days, setDays] = useState(30);
	const [registry, setRegistry] = useState<DownloadRegistry | null>(null);
	const [version, setVersion] = useState('');
	const packages = catalog.filter((item) => item.registry && downloadsPackageId(item.componentId));
	const selected = packages.find(({ componentId }) => componentId === packageId);
	const report = snapshot ? selectPackageDownloads(snapshot, {
		days, registry, version: version || null, packages: packageId ? [packageId] : [],
	}, new Date()) : null;
	const versions = [...new Set((snapshot?.observations ?? [])
		.filter((item) => !packageId || item.componentId === packageId)
		.flatMap(({ version, sourceReleaseTag }) => [version, sourceReleaseTag])
		.filter((value): value is string => Boolean(value)))].sort();
	const number = new Intl.NumberFormat(locale);
	const snapshotTime = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
	const freshnessTime = (value: string | null) => value === null ? null : snapshotTime.format(new Date(value));
	const urls = selected ? packageLinks(selected) : [];
	return (
		<section class="downloads">
			<header class="downloads__heading">
				<h1>{selected?.packageName ?? text.title}</h1>
				{selected?.published && selected.currentVersion && <p>{text.publishedVersion} {selected.currentVersion}</p>}
				{selected && !selected.published && <p>{text.statuses['not-yet-published']}</p>}
				{urls.length > 0 && <div class="downloads__links">
					{urls.map(({ link, type }) => <a href={link} key={type}>{text[type]}</a>)}
				</div>}
			</header>
			{report && packages.filter((item) => item.registry === 'npm' && (!packageId || item.componentId === packageId))
				.map((item) => <DownloadChart key={item.componentId} locale={locale}
					observations={report.observations.filter(({ componentId }) => componentId === item.componentId)} />)}
			{packages.length > 0 && <details class="downloads__packages">
				<summary>{text.packages}</summary>
				<nav aria-label={text.packages} class="downloads__package-links">
					<a href={`${prefix}downloads/`} aria-current={packageId ? undefined : 'page'}>{text.allPackages}</a>
					{packages.map((item) => <a href={`${prefix}downloads/${item.componentId}/`} key={item.componentId}
						aria-current={packageId === item.componentId ? 'page' : undefined}>{item.packageName ?? item.title}</a>)}
				</nav>
			</details>}
			{!report ? <p class="downloads__notice" role="status">{text.unavailable}</p> : <>
				<div class="downloads__filters">
					<label>{text.dailyWindow}
						<select disabled={!interactive} value={days} onChange={(event) => setDays(Number(event.currentTarget.value))}>
							{[7, 30, 90].map((days) => <option value={days} key={days}>{days} {text.days}</option>)}
						</select>
					</label>
					<label>{text.provider}
						<select disabled={!interactive} value={registry ?? ''} onChange={(event) => {
							const next = event.currentTarget.value;
							setRegistry(next === 'github' || next === 'npm' ? next : null);
						}}>
							<option value="">{text.allSources}</option><option value="npm">npm</option><option value="github">GitHub</option>
						</select>
					</label>
					{versions.length > 0 && <label>{text.filterVersion}
						<select disabled={!interactive} value={version} onChange={(event) => setVersion(event.currentTarget.value)}>
							<option value="">{text.allVersions}</option>
							{versions.map((value) => <option key={value} value={value}>{value}</option>)}
						</select>
					</label>}
					<button type="button" class="button" disabled={!interactive} onClick={() => exportReport(report)}>{text.exportReport}</button>
				</div>
				<details class="downloads__coverage">
					<summary>{text.sourceFreshness}</summary>
					<p class="downloads__notice">
						{text.updated} <time dateTime={report.generatedAt}>{snapshotTime.format(new Date(report.generatedAt))} UTC</time> · {text.coverage} · {text.coverageLabel}: {report.coverage.measuredDailyDays}/{report.coverage.requestedDays} {text.measuredDailyDays} ({report.coverage.observedDailyDays} {text.observedCount}). {text.selectedWindow}: {report.coverage.selectedDays} {text.days} ({report.coverage.requestedDays} {text.availableWindow}).
					</p>
					<ul class="downloads__freshness" aria-label={text.sourceFreshness}>
						{Object.entries(report.coverage.sources).map(([source, evidence]) => <li key={source}>
							<strong>{source === 'none' ? text.noSource : source}</strong>: {evidence.measured} {text.measured}, {evidence.stale} {text.stale}, {evidence.partial} {text.partial}. {text.latestMeasured}: {evidence.latestMeasuredAt ? <time dateTime={evidence.latestMeasuredAt}>{freshnessTime(evidence.latestMeasuredAt)}</time> : text.noFreshMeasurement}; {text.latestObservation}: {evidence.latestObservedAt ? <time dateTime={evidence.latestObservedAt}>{freshnessTime(evidence.latestObservedAt)}</time> : text.noObservation}.
						</li>)}
					</ul>
				</details>
				{report.observations.length === 0 ? <p role="status">{text.empty}</p> :
					<div class="downloads__table" role="region" aria-label={text.title} tabIndex={0}>
						<table>
							<thead><tr>{[text.packageName, text.provider, text.period, text.total, text.state, text.observed]
								.map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
							<tbody>{report.observations.map((item) =>
								<tr key={JSON.stringify([item.componentId, item.registry, item.level, item.version, item.sourceReleaseTag, item.assetName, item.start, item.end])}>
									<th scope="row">{item.assetName ?? item.packageName ?? item.componentId}<small>{text.levels[item.level]} {item.version ?? item.sourceReleaseTag}</small></th>
									<td>{item.registry ?? '—'}</td>
									<td>{dayLabel(item, text)}</td>
									<td>{item.downloads === null ? '—' : number.format(item.downloads)}</td>
									<td>{text.statuses[item.status]}</td>
									<td><time dateTime={item.observedAt}>{item.observedAt.slice(0, 10)}</time></td>
								</tr>)}</tbody>
						</table>
					</div>}
			</>}
		</section>
	);
}

function packageLinks(item: PackageIdentity): { type: 'details' | 'release'; link: string }[] {
	const registry = safeHttpsUrl(item.registryUrl);
	const release = safeHttpsUrl(item.releaseUrl);
	return [
		...(registry ? [{ type: 'details' as const, link: registry }] : []),
		...(release ? [{ type: 'release' as const, link: release }] : []),
	];
}
