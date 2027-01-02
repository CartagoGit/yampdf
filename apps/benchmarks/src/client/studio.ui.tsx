import { h } from 'preact';
import { hydrate, render } from 'preact';
import { resolveAppLocale } from '../../../../libs/capabilities/preview-link-preferences.constant.ts';
import { StudioView } from '../components/studio-view.component.tsx';
import type { StudioData } from '../data/studio.model.ts';

const emptyData: StudioData = { status: 'missing', generatedAt: null, latestAttempt: null, comparisons: [] };

function parseStudioData(value: unknown): StudioData {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Benchmark data must be an object.');
  const data = value as Partial<StudioData>;
  if ((data.status !== 'missing' && data.status !== 'verified')
    || (data.generatedAt !== null && typeof data.generatedAt !== 'string')
    || !Array.isArray(data.comparisons)) throw new Error('Benchmark data has an unsupported shape.');
  for (const comparison of data.comparisons) {
    if (!comparison || typeof comparison !== 'object' || typeof comparison.key !== 'string'
      || typeof comparison.language !== 'string' || typeof comparison.workloadId !== 'string'
      || (comparison.status !== 'comparable' && comparison.status !== 'incompatible')
      || !Array.isArray(comparison.oracles) || !Array.isArray(comparison.limitations)
      || !Array.isArray(comparison.visuals) || !comparison.left || !comparison.right
      || !Array.isArray(comparison.left.observations) || !Array.isArray(comparison.right.observations)) {
      throw new Error('Benchmark comparison has an unsupported shape.');
    }
  }
  return data as StudioData;
}

async function start(): Promise<void> {
  const root = document.querySelector<HTMLElement>('#benchmark-studio[data-source][data-asset-base]');
  if (!root) return;
  const source = root.dataset.source;
  const assetBase = root.dataset.assetBase;
  if (!source || !assetBase) return;
  const locale = resolveAppLocale(document.documentElement.lang);
  let data = emptyData;
  let loadError = false;
  try {
    const response = await fetch(source, { credentials: 'same-origin', headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error(`Benchmark data request failed (${response.status}).`);
    data = parseStudioData(await response.json());
  } catch {
    loadError = true;
  }
  const view = <StudioView locale={locale} assetBase={assetBase} data={data} loadError={loadError} />;
  if (root.hasChildNodes()) hydrate(view, root);
  else render(view, root);
  root.dataset.ready = 'true';
}

void start();
