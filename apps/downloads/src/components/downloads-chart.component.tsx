/** @jsx h */
import { Fragment, h } from 'preact';
import { DownloadsShare, npmVersionShares, versionShares } from './downloads-share.component.tsx';
import { useState } from 'preact/hooks';
import { AppPanel } from '../../../../libs/app-shell/app-panel.component.tsx';
import type { DownloadObservation, PackageIdentity } from '../../../../libs/package-downloads/downloads.model.ts';
import { downloadsCopy, type DownloadsLocale } from './downloads-copy.constant.ts';
import { languageIconHref } from '../../../../libs/app-shell/language-icons.constant.ts';

const dayMs = 86_400_000;
const seriesColors = ['ts', 'python', 'php', 'core', 'ruby', 'go', 'java', 'kotlin', 'dotnet'];

export function packageLanguage(title: string): string {
	return title.replace(/^YamPdf | (binding|SDK|core)$/gu, '');
}

function compactLanguage(item: PackageIdentity): string {
	return item.componentId === 'ts' ? 'TS / JS' : packageLanguage(item.title);
}

export function DownloadLanguageIcon({ id, locale, prefix }: { id: string; locale: DownloadsLocale; prefix: string }) {
	const suffix = `/${locale}/`;
	const base = locale !== 'en' && prefix.endsWith(suffix)
		? prefix.slice(0, prefix.length - suffix.length + 1)
		: prefix;
	const src = languageIconHref(base, id);
	return src ? <img class="downloads__language-icon" data-language-icon={id} src={src} alt="" width="20" height="20" /> : null;
}

interface DailyMeasurement {
	readonly count: number;
	readonly observedAt: string;
}

interface DailySeries {
	readonly package: PackageIdentity;
	readonly color: number;
	readonly label: string;
	readonly byDay: Map<string, DailyMeasurement>;
}

export function chartCeiling(peak: number): number {
	if (peak <= 1) return 1;
	const step = peak <= 10 ? 2 : 10 ** Math.max(1, Math.ceil(Math.log10(peak)) - 2);
	return Math.ceil(peak / step) * step;
}

function seriesColor(id: string) {
	const index = seriesColors.indexOf(id);
	return index < 0 ? seriesColors.length : index;
}

export function dailySeries(observations: readonly DownloadObservation[], packages: readonly PackageIdentity[]) {
	const series = new Map<string, DailySeries>();
	const byId = new Map(packages.map(item => [item.componentId, item]));
	for (const observation of observations) {
		const { componentId, downloads, start, end, observedAt, level, interval, status } = observation;
		if (level !== 'package' || interval !== 'daily' || !start || start !== end || downloads === null
			|| (status !== 'measured' && status !== 'reportable-zero')) continue;
		const item = byId.get(componentId);
		if (!item || item.registry !== observation.registry || item.packageName !== observation.packageName) continue;
		let entry = series.get(componentId);
		if (!entry) {
			const language = packageLanguage(item.title);
			const label = item.packageName && item.packageName !== language ? `${language} · ${item.packageName}` : language;
			entry = { package: item, color: seriesColor(componentId), label, byDay: new Map() };
			series.set(componentId, entry);
		}
		const previous = entry.byDay.get(start);
		if (!previous || Date.parse(observedAt) > Date.parse(previous.observedAt)) {
			entry.byDay.set(start, { count: downloads, observedAt });
		}
	}
	return [...series.values()].map(entry => ({
		...entry,
		total: [...entry.byDay.values()].reduce((sum, day) => sum + day.count, 0),
	})).sort((left, right) => right.total - left.total || left.color - right.color);
}

export function DownloadsChart({ series, locale, prefix, end, days, interactive, observations, totals, packages, singleSource, npmWeek }: {
	series: ReturnType<typeof dailySeries>;
	observations: readonly DownloadObservation[];
	totals: readonly DownloadObservation[];
	packages: readonly PackageIdentity[];
	singleSource: boolean;
	npmWeek: boolean;
	locale: DownloadsLocale;
	prefix: string;
	end: string;
	days: number;
	interactive: boolean;
}) {
	const [cursor, setCursor] = useState<string | null>(null);
	const [tooltip, setTooltip] = useState<'day' | 'share' | null>(null);
	const showDetails = tooltip === 'day';
	const dismissDay = () => setTooltip(current => current === 'day' ? null : current);
	const text = downloadsCopy[locale];
	const number = new Intl.NumberFormat(locale);
	const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
	const tick = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
	const lastDay = new Date(`${end}T00:00:00Z`);
	const timeline = Array.from({ length: days }, (_, index) => {
		const day = new Date(lastDay.getTime() - (days - index - 1) * dayMs);
		const iso = day.toISOString().slice(0, 10);
		const entries = series.map(({ package: item, color, label, byDay }) => ({
			item, color, label, count: byDay.get(iso)?.count,
		}));
		const known = entries.some(({ count }) => count !== undefined);
		const total = entries.reduce((sum, { count }) => sum + (count ?? 0), 0);
		return { day, iso, entries, known, total };
	});
	const firstDay = timeline[0]!.day;
	const measured = timeline.filter(({ known }) => known);
	const total = measured.reduce((sum, item) => sum + item.total, 0);
	const peak = Math.max(1, ...measured.map(item => item.total));
	const max = chartCeiling(peak);
	const active = timeline.find(item => item.iso === cursor) ?? measured.at(-1) ?? timeline.at(-1)!;
	const activeDate = date.format(active.day);
	const describe = (iso: string) => {
		setCursor(iso);
		setTooltip('day');
	};
	const period = date.formatRange(firstDay, lastDay);
	const rolling = npmWeek ? npmVersionShares(observations) : [];
	const versions = rolling.length ? rolling : singleSource ? versionShares(observations, packages, timeline[0]!.iso, end) : [];
	const lifetime = totals.map(row => {
		const id = row.componentId;
		const pkg = packages.find(item => item.componentId === id)!;
		return { key: id, label: [packageLanguage(pkg.title), row.version, pkg.registry].filter(Boolean).join(' · '),
			icon: DownloadLanguageIcon({ id, locale, prefix }), count: row.downloads!, color: seriesColor(id) };
	}).sort((a, b) => b.count - a.count);
	const shares = versions.length ? versions : series.map(row => ({ key: row.package.componentId, label: row.label, icon: DownloadLanguageIcon({ id: row.package.componentId, locale, prefix }), count: row.total, color: row.color }));
	return (
		<div class="downloads__charts" data-downloads-section="chart">
			<AppPanel as="figure" className="downloads__chart">
				<h2>{!series.length && lifetime.length ? text.lifetimeTitle : text.chart}</h2>
				{series.length > 0 ? <Fragment>
				<figcaption class="downloads__result">
					<strong data-downloads-daily-total={total}>{number.format(total)}</strong> {text.measuredDownloads}
					<span>{date.formatRange(firstDay, lastDay)} · {text.daysWithData}: {measured.length}</span>
				</figcaption>
				<ul class="downloads__legend" aria-label={text.languages}>
					{series.map(({ package: item, color, label, total, byDay }) => <li title={label} key={item.componentId} data-series-color={color}>
						<span class="downloads__series-swatch" aria-hidden="true" />
						<DownloadLanguageIcon id={item.componentId} locale={locale} prefix={prefix} />
						<span class="downloads__legend-full">{label}</span>
						<span class="downloads__legend-short" aria-hidden="true">{compactLanguage(item)}</span>
						<strong data-series-total={item.componentId}>{number.format(total)}</strong>
						<small title={text.daysWithData}>{byDay.size}/{days} {text.days}</small>
					</li>)}
				</ul>
				<div class="downloads__plot"
					onPointerLeave={event => {
						if (event.pointerType === 'mouse' && !event.currentTarget.contains(document.activeElement)) dismissDay();
					}}
					onKeyDown={event => {
						if (event.key === 'Escape' && showDetails) dismissDay();
					}}>
					<div class="downloads__scale" aria-hidden="true">
						<span>{number.format(max)}</span>
						{max > 1 && <span>{number.format(max / 2)}</span>}
						<span>0</span>
					</div>
					<div class="downloads__bars" role="group" aria-label={text.chart}
						onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) dismissDay(); }}
						onKeyDown={event => {
							const buttons = [...event.currentTarget.querySelectorAll('button')];
							const index = buttons.indexOf(event.target as HTMLButtonElement);
							const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: buttons.length - 1 }[event.key];
							if (next === undefined) return;
							event.preventDefault();
							buttons[Math.max(0, Math.min(next, buttons.length - 1))]?.focus();
						}}>
						{timeline.map(({ iso, known, total: count, entries }, index) => <button style={{ '--bar-delay': `${Math.round(160 * index / days)}ms` }} type="button" class="downloads__bar" key={iso} disabled={!interactive}
							tabIndex={iso === active.iso ? 0 : -1} onFocus={() => describe(iso)}
							aria-label={`${date.format(new Date(iso + 'T00:00:00Z'))} · ${known ? number.format(count) : text.noFreshMeasurement}`}
							aria-describedby={iso === active.iso && showDetails ? 'downloads-day-details' : undefined}
							data-day={iso} data-count={known ? count : 'missing'} data-current={active.iso === iso || undefined}
							onPointerEnter={event => { if (event.pointerType !== 'touch') describe(iso); }}
							onClick={() => describe(iso)}>
							{entries.map(({ item, color, count }) => count ? (
								<span class="downloads__bar-segment" key={item.componentId}
									data-series={item.componentId} data-series-color={color} data-series-count={count}
									style={{ '--download-bar-size': `${count / max * 100}%` }} />
							) : null)}
						</button>)}
					</div>
					<div class="downloads__ticks" aria-hidden="true">
						<span>{tick.format(firstDay)}</span>
						{days > 3 && <span>{tick.format(timeline[Math.floor(days / 2)]!.day)}</span>}
						{days > 1 && <span>{tick.format(lastDay)}</span>}
					</div>
					<div class="downloads__day-details" id="downloads-day-details" role="tooltip" hidden={!showDetails}>
						<time dateTime={active.iso}>{activeDate}</time>
						<ul>
							{active.entries.map(({ item, color, count, label }) => <li key={item.componentId} data-series-color={color}>
								<span class="downloads__series-swatch" aria-hidden="true" />
								<span>{label}</span>
								<strong>{count === undefined ? text.noFreshMeasurement : number.format(count)}</strong>
							</li>)}
						</ul>
					</div>
				</div>
			</Fragment> : lifetime.length ? <div class="downloads__counter-summary">
				<p>{text.noDaily}</p>
				{lifetime.map(item => <div key={item.key}>{item.icon}<span>{item.label}</span><strong>{number.format(item.count)}</strong></div>)}
			</div> : <p>{text.noFreshMeasurement}</p>}
			</AppPanel>
			<DownloadsShare lifetime={lifetime} tooltip={tooltip === 'share'} onTooltip={visible => setTooltip(current =>
				visible ? 'share' : current === 'share' ? null : current)} items={shares} versions={versions.length > 0} rolling={rolling.length > 0} locale={locale} period={period} interactive={interactive} />
		</div>
	);
}
