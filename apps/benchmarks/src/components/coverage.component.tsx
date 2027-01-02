import { formatNumber, median, pairedMeasurements, timestamp } from '../data/measurement.service.ts';
import { Fragment, h } from 'preact';
import type { PreviewLinkLocale } from '../../../../libs/capabilities/preview-link-preferences.constant.ts';
import type { StudioComparison } from '../data/studio.model.ts';

type Labels = {
  title: string; intro: string; active: string; history: string; historyIntro: string;
  workload: string; language: string; participants: string; wall: string; cpu: string; memory: string;
  samples: string; recorded: string; open: string; selected: string; unavailable: string; comparable: string; incompatible: string; currentCount: string; totalCount: string;
};

const labels: Record<PreviewLinkLocale, Labels> = {
  en: {
    title: 'Benchmark overview', intro: 'Compare like-for-like results within each workload. Every metric keeps its own unit and paired sample count.',
    active: 'Current comparisons', history: 'Dated history', historyIntro: 'Earlier verified runs are listed separately so version changes stay visible.',
    workload: 'Workload', language: 'SDK', participants: 'Libraries and versions', wall: 'Wall median', cpu: 'CPU median', memory: 'Peak memory median',
    samples: 'Paired samples', recorded: 'Recorded', open: 'Open details', selected: 'Selected', unavailable: 'Not reported', comparable: 'Comparable', incompatible: 'Not directly comparable', currentCount: 'current comparisons', totalCount: 'total comparisons',
  },
  es: {
    title: 'Resumen de benchmarks', intro: 'Compara resultados equivalentes dentro de cada carga. Cada medida conserva su unidad y número de muestras emparejadas.',
    active: 'Comparaciones actuales', history: 'Historial fechado', historyIntro: 'Las ejecuciones verificadas anteriores aparecen por separado para mostrar los cambios de versión.',
    workload: 'Carga de trabajo', language: 'SDK', participants: 'Bibliotecas y versiones', wall: 'Mediana total', cpu: 'Mediana de CPU', memory: 'Mediana de memoria máxima',
    samples: 'Muestras emparejadas', recorded: 'Fecha', open: 'Abrir detalles', selected: 'Seleccionada', unavailable: 'Sin datos', comparable: 'Comparables', incompatible: 'No comparables directamente', currentCount: 'comparaciones actuales', totalCount: 'comparaciones en total',
  },
  fr: {
    title: 'Vue d’ensemble des benchmarks', intro: 'Comparez des résultats équivalents pour chaque charge. Chaque mesure conserve son unité et son nombre d’échantillons appariés.',
    active: 'Comparaisons actuelles', history: 'Historique daté', historyIntro: 'Les exécutions vérifiées précédentes sont séparées pour rendre visibles les changements de version.',
    workload: 'Charge de travail', language: 'SDK', participants: 'Bibliothèques et versions', wall: 'Médiane du temps écoulé', cpu: 'Médiane du temps processeur', memory: 'Médiane du pic mémoire',
    samples: 'Échantillons appariés', recorded: 'Date', open: 'Voir les détails', selected: 'Sélectionnée', unavailable: 'Non renseigné', comparable: 'Comparables', incompatible: 'Pas directement comparables', currentCount: 'comparaisons actuelles', totalCount: 'comparaisons au total',
  },
  pt: {
    title: 'Visão geral dos benchmarks', intro: 'Compare resultados equivalentes em cada carga de trabalho. Cada medida mantém a sua unidade e o número de amostras emparelhadas.',
    active: 'Comparações atuais', history: 'Histórico datado', historyIntro: 'As execuções verificadas anteriores aparecem em separado para mostrar as alterações de versão.',
    workload: 'Carga de trabalho', language: 'SDK', participants: 'Bibliotecas e versões', wall: 'Mediana do tempo decorrido', cpu: 'Mediana do tempo de CPU', memory: 'Mediana do pico de memória',
    samples: 'Amostras emparelhadas', recorded: 'Data', open: 'Ver detalhes', selected: 'Selecionada', unavailable: 'Não indicado', comparable: 'Comparáveis', incompatible: 'Não comparáveis diretamente', currentCount: 'comparações atuais', totalCount: 'comparações no total',
  },
};

type MetricKey = 'wallMs' | 'cpuMs' | 'peakProcessTreeBytes';
type ResultLabels = Pick<Labels, 'wall' | 'cpu' | 'memory'>;

export const compareWorkloads = new Intl.Collator('en', { numeric: true }).compare;

function metricValues(item: StudioComparison, metric: MetricKey, locale: PreviewLinkLocale) {
  const pairs = pairedMeasurements(item, metric);
  const unit = metric === 'peakProcessTreeBytes' ? 'bytes' : 'ms';
  return {
    left: formatNumber(median(pairs.left), locale, unit),
    right: formatNumber(median(pairs.right), locale, unit),
    partial: pairs.count !== item.left.observations.length || pairs.count !== item.right.observations.length,
    count: pairs.count,
  };
}

function MetricPair({ item, metric, locale }: { item: StudioComparison; metric: MetricKey; locale: PreviewLinkLocale }) {
  const values = metricValues(item, metric, locale);
  return <>
    {(['left', 'right'] as const).map(side => <span key={side}>
      <small>{item[side].library}</small><strong>{values[side]}</strong>
    </span>)}
    {values.partial && <small>n = {values.count}</small>}
  </>;
}

function samplesLabel(item: StudioComparison): string {
  const leftPairs = new Set(item.left.observations.map(({ pair }) => pair));
  const rightPairs = new Set(item.right.observations.map(({ pair }) => pair));
  const paired = [...leftPairs].filter((pair) => rightPairs.has(pair)).length;
  const left = item.left.observations.length;
  const right = item.right.observations.length;
  return left === right && paired === left ? `n = ${paired}` : `n = ${paired} (${left} / ${right})`;
}

function Metrics({ item, locale, t }: { item: StudioComparison; locale: PreviewLinkLocale; t: ResultLabels }) {
  const metrics: { label: string; key: MetricKey }[] = [
    { label: t.wall, key: 'wallMs' }, { label: t.cpu, key: 'cpuMs' }, { label: t.memory, key: 'peakProcessTreeBytes' },
  ];
  return <dl class="bench-coverage__metrics">{metrics.map(({ label, key }) => <div class="bench-coverage__metric" key={key}>
    <dt>{label}</dt>
    <dd><MetricPair item={item} metric={key} locale={locale} /></dd>
  </div>)}</dl>;
}

function SelectButton({ item, active, t, onSelect }: { item: StudioComparison; active: boolean; t: Labels; onSelect: (item: StudioComparison) => void }) {
  return <button class="bench-coverage__action" type="button" data-comparison-key={item.key} aria-label={`${active ? t.selected : t.open}: ${item.workloadId}, ${item.language}, ${item.left.library} ${item.left.version} vs ${item.right.library} ${item.right.version}`} aria-pressed={active} onClick={() => onSelect(item)}>{active ? t.selected : t.open}</button>;
}

function Card({ item, locale, t, selectedKey, onSelect, workloadName, languageName }: {
  item: StudioComparison; locale: PreviewLinkLocale; t: Labels; selectedKey: string;
  onSelect: (item: StudioComparison) => void; workloadName: (id: string) => string; languageName: (id: string) => string;
}) {
  const active = item.key === selectedKey;
  return <article class={`bench-coverage__card${active ? ' bench-coverage__card--selected' : ''}${item.current ? '' : ' bench-coverage__card--historical'}`}>
    <header class="bench-coverage__card-heading"><div><h3>{workloadName(item.workloadId)}</h3><p>{languageName(item.language)} · {item.profileTitle} · {item.environment} · {item.platform}</p></div><span class={`bench-coverage__status bench-coverage__status--${item.status}`}>{item.status === 'comparable' ? t.comparable : t.incompatible}</span></header>
    <div class="bench-coverage__card-participants"><span>{item.left.library}<b>{item.left.version}</b></span><span aria-hidden="true">vs</span><span>{item.right.library}<b>{item.right.version}</b></span></div>
    <Metrics item={item} locale={locale} t={t} />
    <footer class="bench-coverage__card-footer"><span>{t.samples}: <strong>{samplesLabel(item)}</strong><small>{t.recorded}: {timestamp(item.createdAt, locale)}</small></span><SelectButton item={item} active={active} t={t} onSelect={onSelect} /></footer>
  </article>;
}

function ResultRow({ item, locale, t, selectedKey, onSelect, workloadName, languageName }: {
  item: StudioComparison; locale: PreviewLinkLocale; t: Labels; selectedKey: string;
  onSelect: (item: StudioComparison) => void; workloadName: (id: string) => string; languageName: (id: string) => string;
}) {
  const active = item.key === selectedKey;
  const metrics = (['wallMs', 'cpuMs', 'peakProcessTreeBytes'] as const)
    .map(key => ({ key, ...metricValues(item, key, locale) }));
  return <tbody class={`bench-coverage__row${active ? ' bench-coverage__row--selected' : ''}${item.current ? '' : ' bench-coverage__row--historical'}`}>
    {(['left', 'right'] as const).map(side => <tr key={side}>
      {side === 'left' && <th scope="rowgroup" rowSpan={2}>
        <span class="bench-coverage__workload">{workloadName(item.workloadId)}</span>
        <span class="bench-coverage__subline">{languageName(item.language)} · {item.profileTitle} · {item.environment} · {item.platform}</span>
        <span class={`bench-coverage__status bench-coverage__status--${item.status}`}>{item.status === 'comparable' ? t.comparable : t.incompatible}</span>
      </th>}
      <th scope="row" class="bench-coverage__participants">{item[side].library} <b>{item[side].version}</b></th>
      {metrics.map(value => <td class="bench-coverage__value" key={value.key}>
        {value[side]}{value.partial && <small>n = {value.count}</small>}
      </td>)}
      {side === 'left' && <>
        <td rowSpan={2}>{samplesLabel(item)}<span class="bench-coverage__date">{timestamp(item.createdAt, locale)}</span></td>
        <td rowSpan={2}><SelectButton item={item} active={active} t={t} onSelect={onSelect} /></td>
      </>}
    </tr>)}
  </tbody>;
}

export function CoverageOverview({ comparisons, locale, selectedKey, onSelect, workloadName, languageName }: {
  comparisons: StudioComparison[]; locale: PreviewLinkLocale; selectedKey: string; onSelect: (item: StudioComparison) => void;
  workloadName: (id: string) => string; languageName: (id: string) => string;
}) {
  if (!comparisons.length) return null;
  const t = labels[locale];
  const current = comparisons.filter((item) => item.current).slice().sort((a, b) => compareWorkloads(a.workloadId, b.workloadId) || a.language.localeCompare(b.language));
  const history = comparisons.filter((item) => !item.current).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const group = (records: StudioComparison[], historical: boolean) => <>
    <div class="bench-coverage__desktop"><div class="bench-coverage__scroll" tabIndex={0}><table class="bench-coverage__table">
      <thead><tr><th scope="col">{t.workload} / {t.language}</th><th scope="col">{t.participants}</th><th scope="col">{t.wall}</th><th scope="col">{t.cpu}</th><th scope="col">{t.memory}</th><th scope="col">{t.samples}<span class="bench-coverage__key">{t.recorded}</span></th><th scope="col"><span class="bench-coverage__sr-only">{t.open}</span></th></tr></thead>
      {records.map((item) => <ResultRow key={item.key} item={item} locale={locale} t={t} selectedKey={selectedKey} onSelect={onSelect} workloadName={workloadName} languageName={languageName} />)}
    </table></div></div>
    <div class="bench-coverage__mobile">{records.map((item) => <Card key={item.key} item={item} locale={locale} t={t} selectedKey={selectedKey} onSelect={onSelect} workloadName={workloadName} languageName={languageName} />)}</div>
  </>;
  return <section class="bench-coverage" aria-labelledby="bench-coverage-title" data-testid="bench-coverage">
    <header class="bench-coverage__heading"><div><p id="bench-coverage-title" class="bench-coverage__eyebrow">{t.title}</p><p>{t.intro}</p></div><span class="bench-coverage__count" aria-label={`${current.length} ${t.currentCount} · ${comparisons.length} ${t.totalCount}`}>{current.length} / {comparisons.length}</span></header>
    {current.length > 0 && <section class="bench-coverage__group" aria-labelledby="bench-coverage-current"><h2 id="bench-coverage-current">{t.active}</h2>{group(current, false)}</section>}
    {history.length > 0 && <details class="bench-coverage__history"><summary>{t.history} <span>{history.length}</span></summary><p>{t.historyIntro}</p>{group(history, true)}</details>}
  </section>;
}
