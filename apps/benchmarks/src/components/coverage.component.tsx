import { h } from 'preact';
import type { PreviewLinkLocale } from '../../../../libs/capabilities/preview-link-preferences.constant.ts';
import type { StudioComparison, StudioSample } from '../data/studio.model.ts';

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

function median(values: number[]): number | null {
  const ordered = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!ordered.length) return null;
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle]! : (ordered[middle - 1]! + ordered[middle]!) / 2;
}

function formatNumber(value: number, locale: PreviewLinkLocale, maximumFractionDigits = 1): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits }).format(value);
}

function medianFor(samples: StudioSample[], key: 'wallMs' | 'cpuMs' | 'peakProcessTreeBytes', locale: PreviewLinkLocale): string | null {
  const values = samples.map((sample) => sample[key]).filter((value): value is number => value !== null && Number.isFinite(value));
  const result = median(values);
  if (result === null) return null;
  return key === 'peakProcessTreeBytes'
    ? `${formatNumber(result / 1_048_576, locale, 2)} MiB`
    : `${formatNumber(result, locale, 2)} ms`;
}

function samplesLabel(item: StudioComparison): string {
  const leftPairs = new Set(item.left.observations.map(({ pair }) => pair));
  const rightPairs = new Set(item.right.observations.map(({ pair }) => pair));
  const paired = [...leftPairs].filter((pair) => rightPairs.has(pair)).length;
  const left = item.left.observations.length;
  const right = item.right.observations.length;
  return left === right && paired === left ? `n = ${paired}` : `n = ${paired} paired (${left} / ${right})`;
}

function date(value: string, locale: PreviewLinkLocale): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(parsed);
}

function ResultRow({ item, locale, t, selectedKey, onSelect, historical }: {
  item: StudioComparison; locale: PreviewLinkLocale; t: Labels; selectedKey: string;
  onSelect: (item: StudioComparison) => void; historical: boolean;
}) {
  const active = item.key === selectedKey;
  const cell = (value: string | null) => value === null ? t.unavailable : value;
  return (
    <tr class={`bench-coverage__row${active ? ' bench-coverage__row--selected' : ''}${historical ? ' bench-coverage__row--historical' : ''}`}>
      <th scope="row">
        <span class="bench-coverage__workload">{item.workloadId}</span>
        <span class="bench-coverage__subline">{item.language} · {item.profileTitle} · {item.environment} · {item.platform}</span><span class={`bench-coverage__status bench-coverage__status--${item.status}`}>{item.status === 'comparable' ? t.comparable : t.incompatible}</span>
      </th>
      <td><span class="bench-coverage__participants">{item.left.library} <b>{item.left.version}</b></span><span class="bench-coverage__versus" aria-hidden="true">vs</span><span class="bench-coverage__participants">{item.right.library} <b>{item.right.version}</b></span></td>
      <td>{cell(medianFor(item.left.observations, 'wallMs', locale))}<span class="bench-coverage__pair">{cell(medianFor(item.right.observations, 'wallMs', locale))}</span></td>
      <td>{cell(medianFor(item.left.observations, 'cpuMs', locale))}<span class="bench-coverage__pair">{cell(medianFor(item.right.observations, 'cpuMs', locale))}</span></td>
      <td>{cell(medianFor(item.left.observations, 'peakProcessTreeBytes', locale))}<span class="bench-coverage__pair">{cell(medianFor(item.right.observations, 'peakProcessTreeBytes', locale))}</span></td>
      <td><span>{samplesLabel(item)}</span><span class="bench-coverage__date">{date(item.createdAt, locale)}</span></td>
      <td><button class="bench-coverage__action" type="button" aria-label={`${active ? t.selected : t.open}: ${item.workloadId}, ${item.language}, ${item.left.library} ${item.left.version} vs ${item.right.library} ${item.right.version}`} aria-pressed={active} onClick={() => onSelect(item)}>{active ? t.selected : t.open}</button></td>
    </tr>
  );
}

export function CoverageOverview({ comparisons, locale, selectedKey, onSelect }: {
  comparisons: StudioComparison[]; locale: PreviewLinkLocale; selectedKey: string; onSelect: (item: StudioComparison) => void;
}) {
  if (!comparisons.length) return null;
  const t = labels[locale];
  const current = comparisons.filter((item) => item.current).slice().sort((a, b) => a.workloadId.localeCompare(b.workloadId) || a.language.localeCompare(b.language));
  const history = comparisons.filter((item) => !item.current).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const table = (records: StudioComparison[], historical: boolean) => (
    <div class="bench-coverage__scroll" tabIndex={0}>
      <table class="bench-coverage__table">
        <thead><tr><th scope="col">{t.workload} / {t.language}</th><th scope="col">{t.participants}</th><th scope="col">{t.wall}</th><th scope="col">{t.cpu}</th><th scope="col">{t.memory}</th><th scope="col">{t.samples}<span class="bench-coverage__key">{t.recorded}</span></th><th scope="col"><span class="bench-coverage__sr-only">{t.open}</span></th></tr></thead>
        <tbody>{records.map((item) => <ResultRow key={item.key} item={item} locale={locale} t={t} selectedKey={selectedKey} onSelect={onSelect} historical={historical} />)}</tbody>
      </table>
    </div>
  );
  return (
    <section class="bench-coverage" aria-labelledby="bench-coverage-title" data-testid="bench-coverage">
      <header class="bench-coverage__heading"><div><p id="bench-coverage-title" class="bench-coverage__eyebrow">{t.title}</p><p>{t.intro}</p></div><span class="bench-coverage__count" aria-label={`${current.length} ${t.currentCount} · ${comparisons.length} ${t.totalCount}`}>{current.length} / {comparisons.length}</span></header>
      {current.length > 0 && <section class="bench-coverage__group" aria-labelledby="bench-coverage-current"><h2 id="bench-coverage-current">{t.active}</h2>{table(current, false)}</section>}
      {history.length > 0 && <section class="bench-coverage__group" aria-labelledby="bench-coverage-history"><h2 id="bench-coverage-history">{t.history}</h2><p>{t.historyIntro}</p>{table(history, true)}</section>}
    </section>
  );
}
