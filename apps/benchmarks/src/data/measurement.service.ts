import type { StudioComparison, StudioData, StudioParticipant, StudioSample } from './studio.model.ts';
import type { PreviewLinkLocale as Locale } from '../../../../libs/capabilities/preview-link-preferences.constant.ts';

export function timestamp(value: string | null, locale: Locale): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
  }).format(date) + ' UTC';
}

export function formatNumber(value: number | null, locale: Locale, unit: 'ms' | 'bytes'): string {
  if (value === null || !Number.isFinite(value)) return '—';
  let size = value;
  let suffix = 'ms';
  if (unit === 'bytes') {
    for (const scale of ['B', 'KiB', 'MiB', 'GiB', 'TiB']) {
      suffix = scale;
      if (size < 1024 || scale === 'TiB') break;
      size /= 1024;
    }
  }
  const options = size > 0 && size < .01 ? { maximumSignificantDigits: 2 } : { maximumFractionDigits: 2 };
  return `${new Intl.NumberFormat(locale, options).format(size)} ${suffix}`;
}

export function median(values: readonly number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1]! + sorted[middle]!) / 2 : sorted[middle]!;
}

export function range(values: readonly number[]): [number, number] | null {
  if (!values.length) return null;
  return [Math.min(...values), Math.max(...values)];
}

export function byPair(samples: readonly StudioSample[]): Map<number, StudioSample> {
  return new Map(samples.map((sample) => [sample.pair, sample]));
}

export function pairedMeasurements(item: StudioComparison, key: Exclude<keyof StudioSample, 'pair'>) {
  const alternatives = byPair(item.right.observations);
  const left: number[] = [];
  const right: number[] = [];
  for (const sample of item.left.observations) {
    const a = sample[key];
    const b = alternatives.get(sample.pair)?.[key];
    if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b)) continue;
    left.push(a);
    right.push(b);
  }
  return { left, right, count: left.length };
}

export const comparisonMetrics = [
  { key: 'wallMs', unit: 'ms' },
  { key: 'cpuMs', unit: 'ms' },
  { key: 'peakProcessTreeBytes', unit: 'bytes' },
  { key: 'scratchBytes', unit: 'bytes' },
  { key: 'outputBytes', unit: 'bytes' },
] as const;

export function pairedMedians(item: StudioComparison) {
  return comparisonMetrics.map((metric) => {
    const pairs = pairedMeasurements(item, metric.key);
    const left = median(pairs.left);
    const right = median(pairs.right);
    const gap = item.current && item.status === 'comparable' && left !== null && right !== null && left > right
      ? left - right : null;
    return { ...metric, count: pairs.count, left, right, gap };
  });
}

export function optimizationReport(data: StudioData) {
  if (data.status !== 'verified') throw new Error('Verified benchmark evidence is required.');
  const current = data.comparisons.filter(item => item.current && item.status === 'comparable');
  const opportunities = current.flatMap(item => {
    const metrics = pairedMedians(item).filter(metric => metric.gap !== null);
    if (!metrics.length) return [];
    const { key, workloadId, language, profileTitle, platform, createdAt, summaryPath, limitations } = item;
    const participant = ({ library, version, runtime, engine, source }: StudioParticipant) =>
      ({ library, version, runtime, engine, source });
    return [{ key, workloadId, language, profileTitle, platform, createdAt, summaryPath, limitations,
      left: participant(item.left), right: participant(item.right), metrics }];
  });
  return { schemaVersion: 1, generatedAt: data.generatedAt, comparable: current.length,
    excluded: data.comparisons.length - current.length, opportunities };
}
