/** @jsx h */
import { h } from 'preact';
import { useState } from 'preact/hooks';
import { AppPanel } from '../../../../libs/app-shell/app-panel.component.tsx';
import type { DownloadObservation, PackageIdentity } from '../../../../libs/package-downloads/downloads.model.ts';
import { downloadsCopy, type DownloadsLocale } from './downloads-copy.constant.ts';

const dayMs = 86_400_000;
const languageIcons: Readonly<Record<string, string>> = { ts: 'typescript', python: 'python', php: 'php', c: 'c' };
const languageMarks: Readonly<Record<string, string>> = {
	core: 'Rs', go: 'Go', java: 'Jv', kotlin: 'Kt', dotnet: '.NET', ruby: 'Rb', cpp: 'C++',
};
const seriesColors = ['ts', 'python', 'php', 'core', 'ruby', 'go', 'java', 'kotlin', 'dotnet'];

export function packageLanguage(title: string): string {
	return title.replace(/^YamPdf | (binding|SDK|core)$/gu, '');
}

export function DownloadLanguageIcon({ id, locale, prefix }: { id: string; locale: DownloadsLocale; prefix: string }) {
	const suffix = `/${locale}/`;
	const base = locale !== 'en' && prefix.endsWith(suffix) ? prefix.slice(0, 1 - suffix.length) : prefix;
	const icon = languageIcons[id];
	if (icon) return <img class="downloads__language-icon" src={`${base}assets/preview/icons/${icon}.svg`} alt="" width="20" height="20" />;
	return <span class="downloads__language-icon downloads__language-mark" aria-hidden="true">{languageMarks[id] ?? id.slice(0, 2)}</span>;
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

function dailySeries(observations: readonly DownloadObservation[], packages: readonly PackageIdentity[]): DailySeries[] {
	const series = new Map<string, DailySeries>();
	const byId = new Map(packages.map(item => [item.componentId, item]));
	for (const observation of observations) {
		const { componentId, downloads, start, end, observedAt, level, interval, status } = observation;
		if (level !== 'package' || interval !== 'daily' || !start || start !== end || downloads === null
			|| (status !== 'measured' && status !== 'reportable-zero')) continue;
		const item = byId.get(componentId);
		if (!item || item.registry !== observation.registry) continue;
		let entry = series.get(componentId);
		if (!entry) {
			const index = seriesColors.indexOf(componentId);
			const language = packageLanguage(item.title);
			const label = item.packageName && item.packageName !== language ? `${language} · ${item.packageName}` : language;
			entry = { package: item, color: index < 0 ? seriesColors.length : index, label, byDay: new Map() };
			series.set(componentId, entry);
		}
		const previous = entry.byDay.get(start);
		if (!previous || Date.parse(observedAt) > Date.parse(previous.observedAt)) {
			entry.byDay.set(start, { count: downloads, observedAt });
		}
	}
	return [...series.values()].sort((left, right) => left.color - right.color);
}

export function DownloadsChart({ observations, packages, locale, prefix, end, days, interactive }: {
	observations: readonly DownloadObservation[];
	packages: readonly PackageIdentity[];
	locale: DownloadsLocale;
	prefix: string;
	end: string;
	days: number;
	interactive: boolean;
}) {
	const [cursor, setCursor] = useState<string | null>(null);
	const [showDetails, setShowDetails] = useState(false);
	const series = dailySeries(observations, packages);
	const text = downloadsCopy[locale];
	if (!series.length) return (
		<details class="downloads__disclosure" data-downloads-section="chart">
			<summary><h2>{text.chart}</h2></summary>
			<p class="downloads__disclosure-body downloads__notice">{text.noFreshMeasurement}</p>
		</details>
	);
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
	const step = Math.max(2, 10 ** Math.floor(Math.log10(peak)));
	const max = peak === 1 ? 1 : Math.ceil(peak / step) * step;
	const active = timeline.find(item => item.iso === cursor) ?? measured.at(-1) ?? timeline.at(-1)!;
	const activeDate = date.format(active.day);
	const describe = (iso: string) => {
		setCursor(iso);
		setShowDetails(true);
	};
	return (
		<details class="downloads__disclosure" data-downloads-section="chart">
			<summary><h2>{text.chart}</h2></summary>
			<AppPanel as="figure" className="downloads__chart">
				<figcaption class="downloads__result">
					<strong data-downloads-daily-total={total}>{number.format(total)}</strong> {text.measuredDownloads}
					<span>{date.formatRange(firstDay, lastDay)} · {text.daysWithData}: {measured.length}</span>
				</figcaption>
				<ul class="downloads__legend" aria-label={text.languages}>
					{series.map(({ package: item, color, label }) => <li key={item.componentId} data-series-color={color}>
						<span class="downloads__series-swatch" aria-hidden="true" />
						<DownloadLanguageIcon id={item.componentId} locale={locale} prefix={prefix} />
						<span>{label}</span>
					</li>)}
				</ul>
				<div class="downloads__plot"
					onPointerLeave={event => {
						if (event.pointerType === 'mouse' && !event.currentTarget.contains(document.activeElement)) setShowDetails(false);
					}}
					onKeyDown={event => {
						if (event.key === 'Escape' && showDetails) setShowDetails(false);
					}}>
					<div class="downloads__scale" aria-hidden="true">
						<span>{number.format(max)}</span>
						{max > 1 && <span>{number.format(max / 2)}</span>}
						<span>0</span>
					</div>
					<div class="downloads__bars" aria-hidden="true">
						{timeline.map(({ iso, known, total: count, entries }) => <span class="downloads__bar" key={iso}
							data-day={iso} data-count={known ? count : 'missing'} data-current={active.iso === iso || undefined}
							onPointerEnter={event => { if (event.pointerType !== 'touch') describe(iso); }}
							onClick={() => describe(iso)}>
							{entries.map(({ item, color, count }) => count ? (
								<span class="downloads__bar-segment" key={item.componentId}
									data-series={item.componentId} data-series-color={color} data-series-count={count}
									style={{ '--download-bar-size': `${count / max * 100}%` }} />
							) : null)}
						</span>)}
					</div>
					<div class="downloads__ticks" aria-hidden="true">
						<span>{tick.format(firstDay)}</span>
						{days > 3 && <span>{tick.format(timeline[Math.floor(days / 2)]!.day)}</span>}
						{days > 1 && <span>{tick.format(lastDay)}</span>}
					</div>
					<input type="range" min="0" max={days - 1} value={timeline.indexOf(active)} disabled={!interactive}
						aria-label={text.chart}
						aria-valuetext={`${activeDate} · ${active.known ? number.format(active.total) : text.noFreshMeasurement}`}
						aria-describedby={showDetails ? 'downloads-day-details' : undefined}
						onInput={event => describe(timeline[event.currentTarget.valueAsNumber]!.iso)}
						onFocus={() => setShowDetails(true)}
						onBlur={() => setShowDetails(false)} />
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
			</AppPanel>
		</details>
	);
}
