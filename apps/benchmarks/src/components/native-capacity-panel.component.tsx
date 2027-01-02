import { h } from 'preact';
import { AppActionLink } from '../../../../libs/app-shell/app-action.component.tsx';
import { AppPanel } from '../../../../libs/app-shell/app-panel.component.tsx';
import type { PreviewLinkLocale } from '../../../../libs/capabilities/preview-link-preferences.constant.ts';
import type { StudioNativeCapacity } from '../data/studio.model.ts';

const copy = {
  en: {
    title: 'Large native merges',
    pending: 'Verified native capacity measurements are not yet available.',
    local: 'Verified local run', hosted: 'Verified GitHub Actions run',
    current: 'Current release', historical: 'Historical release',
    distinct: 'Distinct PDF files', repeated: 'Repeated PDF file',
    files: 'Physical source files', placements: 'Logical placements', pages: 'Verified pages',
    setup: 'Input preparation', worker: 'Merge time', oracle: 'Independent verification',
    memory: 'Peak worker memory', receipt: 'Download run receipt',
  },
  es: {
    title: 'Fusiones nativas de gran volumen',
    pending: 'Aún no hay mediciones verificadas de capacidad nativa.',
    local: 'Ejecución local verificada', hosted: 'Ejecución verificada de GitHub Actions',
    current: 'Versión actual', historical: 'Versión histórica',
    distinct: 'Archivos PDF distintos', repeated: 'Archivo PDF repetido',
    files: 'Archivos físicos de origen', placements: 'Colocaciones lógicas', pages: 'Páginas verificadas',
    setup: 'Preparación de entradas', worker: 'Tiempo de fusión', oracle: 'Verificación independiente',
    memory: 'Memoria pico del motor', receipt: 'Descargar recibo',
  },
  fr: {
    title: 'Fusions natives de grande ampleur',
    pending: 'Les mesures vérifiées de capacité native ne sont pas encore disponibles.',
    local: 'Exécution locale vérifiée', hosted: 'Exécution GitHub Actions vérifiée',
    current: 'Version actuelle', historical: 'Version historique',
    distinct: 'Fichiers PDF distincts', repeated: 'Fichier PDF répété',
    files: 'Fichiers source physiques', placements: 'Placements logiques', pages: 'Pages vérifiées',
    setup: 'Préparation des entrées', worker: 'Durée de fusion', oracle: 'Vérification indépendante',
    memory: 'Pic de mémoire du processus', receipt: 'Télécharger le justificatif',
  },
  pt: {
    title: 'Fusões nativas de grande dimensão',
    pending: 'Ainda não estão disponíveis medições verificadas da capacidade nativa.',
    local: 'Execução local verificada', hosted: 'Execução verificada do GitHub Actions',
    current: 'Versão atual', historical: 'Versão histórica',
    distinct: 'Ficheiros PDF distintos', repeated: 'Ficheiro PDF repetido',
    files: 'Ficheiros de origem físicos', placements: 'Colocações lógicas', pages: 'Páginas verificadas',
    setup: 'Preparação das entradas', worker: 'Tempo de fusão', oracle: 'Verificação independente',
    memory: 'Pico de memória do processo', receipt: 'Transferir comprovativo',
  },
} as const;

interface Props {
  locale: PreviewLinkLocale;
  assetBase: string;
  capacity?: StudioNativeCapacity;
}

export function NativeCapacityPanel({ locale, assetBase, capacity }: Props) {
  const t = copy[locale];
  const whole = new Intl.NumberFormat(locale);
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const duration = (milliseconds: number) => `${decimal.format(milliseconds / 1000)} s`;
  return (
    <AppPanel className="bench-capacity" aria-labelledby="bench-capacity-title">
      <header class="bench-capacity__heading">
        <h2 id="bench-capacity-title">{t.title}</h2>
        {capacity && (
          <p>
            {capacity.current ? t.current : t.historical} · {capacity.project.tag} · Rust {capacity.worker.coreVersion}
            {' · '}{capacity.producer.kind === 'local' ? t.local : t.hosted}
          </p>
        )}
      </header>
      {capacity ? (
        <div class="bench-capacity__grid" data-testid="bench-native-capacity">
          {capacity.records.map(({ evidence, receipt }) => (
            <AppPanel as="article" className="bench-capacity__record" key={evidence.workload}>
              <h3>{evidence.physicalInputs === 1 ? t.repeated : t.distinct}</h3>
              <p>{evidence.platform} · {capacity.worker.projectTag}</p>
              <dl class="bench-capacity__metrics">
                <div><dt>{t.files}</dt><dd>{whole.format(evidence.physicalInputs)}</dd></div>
                <div><dt>{t.placements}</dt><dd>{whole.format(evidence.logicalInputs)}</dd></div>
                <div><dt>{t.pages}</dt><dd>{whole.format(evidence.pagesVerified)}</dd></div>
                <div><dt>{t.setup}</dt><dd>{duration(evidence.setupMilliseconds)}</dd></div>
                <div><dt>{t.worker}</dt><dd>{duration(evidence.workerMilliseconds)}</dd></div>
                <div><dt>{t.oracle}</dt><dd>{duration(evidence.oracleMilliseconds)}</dd></div>
                <div><dt>{t.memory}</dt><dd>{decimal.format(evidence.workerPeakRssKiB / 1024)} MiB</dd></div>
              </dl>
              <AppActionLink href={`${assetBase}native/${receipt.path}`} download={receipt.path}>{t.receipt}</AppActionLink>
            </AppPanel>
          ))}
        </div>
      ) : <p class="bench-capacity__pending">{t.pending}</p>}
    </AppPanel>
  );
}
