/** @jsx h */
import { h, type VNode } from 'preact';
import { useState } from 'preact/hooks';
import { AppPanel } from '../../../../libs/app-shell/app-panel.component.tsx';
import type { DownloadObservation, PackageIdentity } from '../../../../libs/package-downloads/downloads.model.ts';
import { downloadsCopy, type DownloadsLocale } from './downloads-copy.constant.ts';

const labels = {
	en: ['Measured downloads by package', 'Measured downloads by version'],
	es: ['Descargas medidas por paquete', 'Descargas medidas por versión'],
	fr: ['Téléchargements mesurés par paquet', 'Téléchargements mesurés par version'],
	pt: ['Downloads medidos por pacote', 'Downloads medidos por versão'],
} as const;

export interface ShareItem { key: string; label: string; icon?: VNode | null; count: number; color: number }

// Only dated version observations can describe a specific period. Prefer one
// exact-period observation over its constituent daily rows for the same version.
export function versionShares(observations: readonly DownloadObservation[], packages: readonly PackageIdentity[], start: string, end: string): ShareItem[] {
	const items = new Map<string, { label: string; days: Map<string, DownloadObservation>; period?: DownloadObservation }>();
	const identities = new Map(packages.map(item => [item.componentId, item]));
	for (const row of observations) {
		const identity = identities.get(row.componentId);
		if (!identity || row.registry !== identity.registry || row.packageName !== identity.packageName || row.level !== 'version'
			|| !row.version || row.downloads === null || !row.start || !row.end || row.start < start || row.end > end
			|| (row.status !== 'measured' && row.status !== 'reportable-zero')) continue;
		const daily = row.interval === 'daily' && row.start === row.end;
		const exact = (row.interval === 'seven-day-version' || row.interval === 'weekly') && row.start === start && row.end === end;
		if (!daily && !exact) continue;
		const key = JSON.stringify([row.componentId, row.version]);
		const item = items.get(key) ?? { label: `${identity.packageName} · ${row.version}`, days: new Map<string, DownloadObservation>() };
		const previous = daily ? item.days.get(row.start) : item.period;
		if (!previous || Date.parse(row.observedAt) > Date.parse(previous.observedAt)) {
			if (daily) item.days.set(row.start, row);
			else item.period = row;
		}
		items.set(key, item);
	}
	return [...items].sort(([a], [b]) => a.localeCompare(b)).map(([key, item], index) => ({
		key, label: item.label, color: index % 9,
		count: item.period?.downloads ?? [...item.days.values()].reduce((sum, day) => sum + day.downloads!, 0),
	})).sort((a, b) => b.count - a.count);
}

const reportedTotals = {
	en: 'Reported version total', es: 'Total de versiones informadas',
	fr: 'Total des versions déclarées', pt: 'Total das versões informadas',
};
const rollingLabels = {
	en: 'Last 7 days reported by npm', es: 'Últimos 7 días según npm',
	fr: '7 derniers jours selon npm', pt: 'Últimos 7 dias segundo o npm',
};
export function npmVersionShares(observations: readonly DownloadObservation[]): ShareItem[] {
	const rows = observations.filter(row => row.componentId === 'ts' && row.registry === 'npm' && row.packageName === 'yampdf'
		&& row.level === 'version' && row.interval === 'seven-day-version' && row.start === null && row.end === null);
	// A later response replaces the whole rolling breakdown, including versions no longer returned.
	const newest = rows.reduce((time, row) => Math.max(time, Date.parse(row.observedAt)), -Infinity);
	const counts = new Map<string, number>();
	for (const row of rows) {
		if (Date.parse(row.observedAt) !== newest || !row.version || row.downloads === null
			|| !['measured', 'partial', 'reportable-zero'].includes(row.status)) continue;
		counts.set(row.version, row.downloads);
	}
	return [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([version, count], i) => ({
		key: version, label: version, count, color: i % 9,
	})).sort((a, b) => b.count - a.count);
}

export function DownloadsShare({ items: periodItems, lifetime, versions, rolling, locale, period, interactive, tooltip, onTooltip }: {
	tooltip: boolean; onTooltip: (visible: boolean) => void;
	items: readonly ShareItem[]; lifetime: readonly ShareItem[]; versions: boolean; rolling: boolean; locale: DownloadsLocale; period: string; interactive: boolean;
}) {
	const text = downloadsCopy[locale];
	const [allTime, setAllTime] = useState(false);
	const cumulative = lifetime.length > 0 && (allTime || !periodItems.length);
	const items = cumulative ? lifetime : periodItems;
	const byVersion = versions && !cumulative;
	const [selection, setSelection] = useState('');
	const select = (key: string) => { setSelection(key); onTooltip(true); };
	const active = items.find(row => row.key === selection) ?? items[0];
	const total = items.reduce((sum, row) => sum + row.count, 0);
	const number = new Intl.NumberFormat(locale);
	const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
	const share = (count: number) => total ? percent.format(count / total) : '—';
	let offset = 0;
	return <AppPanel as="figure" className="downloads__share" data-share-mode={cumulative ? 'cumulative' : 'period'} data-share-total={total}>
		<figcaption>
			<h2>{cumulative ? text.lifetimeTitle : labels[locale][byVersion ? 1 : 0]}</h2>
			<div class="downloads__share-caption">
				<small>{cumulative ? text.registryCumulativeInterval : rolling ? rollingLabels[locale] : period}{byVersion && ` · ${reportedTotals[locale]}: ${number.format(total)}`}</small>
				{!!lifetime.length && !!periodItems.length && <div class="downloads__switch">
					{[false, true].map(mode => <button type="button" key={String(mode)} disabled={!interactive}
						data-share-option={mode ? 'cumulative' : 'period'} aria-pressed={mode === cumulative}
						onClick={() => { setAllTime(mode); setSelection(''); onTooltip(false); }}>
						{mode ? text.shareLifetime : text.sharePeriod}
					</button>)}
				</div>}
			</div>
		</figcaption>
		{items.length ? <div class="downloads__share-content"
			onPointerLeave={event => { if (event.pointerType === 'mouse' && !event.currentTarget.contains(document.activeElement)) onTooltip(false); }}
			onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onTooltip(false); }}
			onKeyDown={event => { if (event.key === 'Escape') onTooltip(false); }}>
			<div class="downloads__ring">
				<svg viewBox="0 0 120 120" aria-hidden="true">
					<circle cx="60" cy="60" r="48" class="downloads__ring-track" />
					{items.map(row => {
						const length = total ? row.count / total * 100 : 0;
						const from = offset;
						offset += length;
						return length > 0 && <circle key={row.key} cx="60" cy="60" r="48" pathLength="100"
							class="downloads__ring-segment" data-series-color={row.color} data-selected={active?.key === row.key || undefined}
							stroke-dasharray={`${length} ${100 - length}`} stroke-dashoffset={-from}
							onPointerEnter={event => { if (event.pointerType === 'mouse') select(row.key); }}
							onClick={() => select(row.key)} />;
					})}
				</svg>
				{active && <div class="downloads__ring-value" aria-hidden="true">{active.icon}<strong>{share(active.count)}</strong><span>{number.format(active.count)}</span></div>}
			</div>
			<ul class="downloads__share-list" data-versions={byVersion || undefined}>{items.map(row => <li key={row.key}><button type="button" disabled={!interactive}
				style={{ '--share-size': `${total ? row.count / total * 100 : 0}%` }}
				data-series-color={row.color} aria-label={`${row.label} · ${number.format(row.count)} · ${share(row.count)}`}
				aria-describedby={tooltip && row.key === active?.key ? 'downloads-share-name' : undefined} aria-pressed={row.key === active?.key} onClick={() => select(row.key)}
				onFocus={() => select(row.key)} onPointerEnter={event => { if (event.pointerType === 'mouse') select(row.key); }}>
				<span class="downloads__series-swatch" aria-hidden="true" />
				{byVersion ? <span>{row.label}</span> : row.icon ?? <span aria-hidden="true">◇</span>}
				{!byVersion && <span aria-hidden="true" class="downloads__share-scale" />}
				<strong>{number.format(row.count)}</strong><small>{share(row.count)}</small>
			</button></li>)}</ul>
			<span id="downloads-share-name" role="tooltip" class="downloads__share-tooltip" hidden={!tooltip || active?.key !== selection}>{active?.label}</span>
		</div> : <p>{downloadsCopy[locale].noFreshMeasurement}</p>}
	</AppPanel>;
}
