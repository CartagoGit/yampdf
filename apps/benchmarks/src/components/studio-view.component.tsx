import { formatNumber, median, range, timestamp } from '../data/measurement.service.ts';
import { Fragment, h } from 'preact';
import { AppSelect } from "../../../../libs/app-shell/app-select.component.tsx";
import { AppPanel } from '../../../../libs/app-shell/app-panel.component.tsx';
import { AppActionButton, AppActionLink } from '../../../../libs/app-shell/app-action.component.tsx';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { StudioComparison, StudioData, StudioSample, StudioVisual } from '../data/studio.model.ts';
import { NativeCapacityPanel } from './native-capacity-panel.component.tsx';
import { CoverageOverview } from './coverage.component.tsx';
import type { PreviewLinkLocale } from '../../../../libs/capabilities/preview-link-preferences.constant.ts';

type Locale = PreviewLinkLocale;
type Props = { locale: Locale; assetBase: string; data: StudioData; loadError?: boolean };

type Copy = {
  eyebrow: string; title: string; intro: string; dataState: string; loadFailed: string;
  language: string; comparison: string; workload: string; choose: string; share: string;
  copied: string; copyFailed: string; shareHint: string; noData: string; noLanguage: string;
  latestAttempt: string; generated: string; freshness: string; current: string; historical: string;
  comparable: string; incompatible: string; participant: string; version: string; source: string;
  runtime: string; engine: string; platform: string; cpu: string; profile: string; inputs: string;
  oracles: string; limitations: string; records: string; wall: string; cpuTime: string;
  memory: string; scratch: string; output: string; median: string; spread: string; sample: string;
  left: string; right: string; pairTable: string; pairCaption: string; notReported: string;
  unavailable: string; measured: string; unchanged: string; failed: string; awaiting: string;
  downloads: string; summary: string; manifest: string; visuals: string; page: string;
  showOverlay: string; showSideBySide: string; noVisuals: string; selectedData: string;
  sourcePublic: string; sourceCandidate: string; sourceUnknown: string; failureNote: string; candidateVersion: string; currentVersion: string;
  chartTitle: string; chartDescription: string; chartWall: string; chartMemory: string; reproducibility: string; verifyCommand: string; commandNote: string;
};

const copy: Record<Locale, Copy> = {
  en: {
    eyebrow: 'Evidence, side by side', title: 'Benchmarks Studio',
    intro: 'Compare measured PDF workloads across SDK languages, with package identity, environment, paired samples and correctness limits attached.',
    dataState: 'Saved benchmark evidence', loadFailed: 'Saved benchmark data could not be loaded. This view is using its local empty state; no measurements were substituted.',
    language: 'SDK language', comparison: 'Alternative', workload: 'Workload', choose: 'Choose',
    share: 'Copy selection link', copied: 'Selection link copied.', copyFailed: 'Could not copy the link. Copy it from the address bar instead.',
    shareHint: 'The link preserves this language, alternative and workload.', noData: 'No verified comparisons are available yet.', noLanguage: 'There are no verified comparisons for this SDK language.',
    latestAttempt: 'Latest refresh attempt', generated: 'Evidence generated', freshness: 'Record freshness', current: 'Current verified record', historical: 'Verified historical record',
    comparable: 'Comparable outputs', incompatible: 'Not directly comparable', participant: 'Participant', version: 'Version', source: 'Source',
    runtime: 'Runtime', engine: 'Rendering engine', platform: 'Platform', cpu: 'CPU', profile: 'Profile', inputs: 'Source inputs',
    oracles: 'Correctness checks', limitations: 'Limits and differences', records: 'Samples in this pair', wall: 'Wall time', cpuTime: 'CPU time',
    memory: 'Peak process memory', scratch: 'Scratch space', output: 'Output bytes', median: 'Median', spread: 'Observed range', sample: 'Sample',
    left: 'YamPdf', right: 'Selected alternative', pairTable: 'Paired sample measurements', pairCaption: 'Each row is one matched pair from the same workload and environment.',
    notReported: 'Not reported', unavailable: 'Unavailable', measured: 'Measured', unchanged: 'Already current', failed: 'Refresh failed', awaiting: 'Awaiting verification',
    downloads: 'Reproducibility files', summary: 'Run summary', manifest: 'Evidence manifest', visuals: 'Rendered page comparison', page: 'Page',
    showOverlay: 'Show reversible overlay', showSideBySide: 'Show pages side by side', noVisuals: 'No verified page images are attached to this comparison.',
    selectedData: 'Selected evidence', sourcePublic: 'Public release', sourceCandidate: 'Unpublished candidate', sourceUnknown: 'Source not classified',
    failureNote: 'Refresh status is separate from measured comparison evidence.', candidateVersion: 'Candidate version', currentVersion: 'Verified version',
    chartTitle: 'Paired medians', chartDescription: 'Bar lengths use a separate scale for each measure. Values and sample ranges remain available in the table above.', chartWall: 'Wall time', chartMemory: 'Peak process memory', reproducibility: 'Reproducibility', verifyCommand: 'Verify the saved evidence', commandNote: 'Re-measurement requires the exact receipt-bound packages, worker and engine named by this record.',
  },
  es: {
    eyebrow: 'Evidencia comparada', title: 'Estudio de benchmarks',
    intro: 'Compara cargas PDF medidas entre lenguajes, con paquetes, entorno, muestras pareadas y límites de corrección.',
    dataState: 'Evidencia de benchmarks guardada', loadFailed: 'No se pudieron cargar los datos guardados. Esta vista muestra su estado local vacío; no se han sustituido mediciones.',
    language: 'Lenguaje del SDK', comparison: 'Alternativa', workload: 'Carga de trabajo', choose: 'Elegir',
    share: 'Copiar enlace de selección', copied: 'Enlace de selección copiado.', copyFailed: 'No se pudo copiar. Copia el enlace desde la barra de direcciones.',
    shareHint: 'El enlace conserva el lenguaje, la alternativa y la carga de trabajo.', noData: 'Todavía no hay comparaciones verificadas.', noLanguage: 'No hay comparaciones verificadas para este lenguaje de SDK.',
    latestAttempt: 'Último intento de actualización', generated: 'Evidencia generada', freshness: 'Antigüedad del registro', current: 'Registro verificado actual', historical: 'Registro histórico verificado',
    comparable: 'Resultados comparables', incompatible: 'No son directamente comparables', participant: 'Participante', version: 'Versión', source: 'Origen',
    runtime: 'Entorno de ejecución', engine: 'Motor de renderizado', platform: 'Plataforma', cpu: 'CPU', profile: 'Perfil', inputs: 'Documentos de origen',
    oracles: 'Comprobaciones de corrección', limitations: 'Límites y diferencias', records: 'Muestras emparejadas', wall: 'Tiempo total', cpuTime: 'Tiempo de CPU',
    memory: 'Memoria máxima del proceso', scratch: 'Espacio temporal', output: 'Bytes de salida', median: 'Mediana', spread: 'Intervalo observado', sample: 'Muestra',
    left: 'YamPdf', right: 'Alternativa seleccionada', pairTable: 'Mediciones por pareja', pairCaption: 'Cada fila es una pareja medida con la misma carga y el mismo entorno.',
    notReported: 'Sin datos', unavailable: 'No disponible', measured: 'Medido', unchanged: 'Ya actualizado', failed: 'Falló la actualización', awaiting: 'Pendiente de verificación',
    downloads: 'Archivos reproducibles', summary: 'Resumen de ejecución', manifest: 'Manifiesto de evidencia', visuals: 'Comparación de páginas renderizadas', page: 'Página',
    showOverlay: 'Mostrar superposición reversible', showSideBySide: 'Mostrar páginas en paralelo', noVisuals: 'Esta comparación no incluye imágenes de página verificadas.',
    selectedData: 'Evidencia seleccionada', sourcePublic: 'Release público', sourceCandidate: 'Candidato sin publicar', sourceUnknown: 'Origen sin clasificar',
    failureNote: 'El estado de actualización es independiente de la evidencia medida.', candidateVersion: 'Versión candidata', currentVersion: 'Versión verificada',
    chartTitle: 'Medianas emparejadas', chartDescription: 'La longitud de cada barra usa una escala independiente por medida. Los valores y rangos siguen disponibles en la tabla anterior.', chartWall: 'Tiempo total', chartMemory: 'Memoria máxima del proceso', reproducibility: 'Reproducibilidad', verifyCommand: 'Verificar la evidencia guardada', commandNote: 'Para volver a medir se necesitan los paquetes, worker y motor exactos vinculados a los recibos de este registro.',
  },
  fr: {
    eyebrow: 'Les preuves, côte à côte', title: 'Studio de benchmarks',
    intro: 'Comparez les charges PDF mesurées entre les SDK, avec l’identité des paquets, l’environnement, les échantillons appariés et les limites de correction.',
    dataState: 'Preuves de benchmark enregistrées', loadFailed: 'Impossible de charger les données enregistrées. Cette vue affiche son état vide local ; aucune mesure de remplacement n’a été utilisée.',
    language: 'Langage du SDK', comparison: 'Alternative', workload: 'Charge de travail', choose: 'Choisir',
    share: 'Copier le lien de sélection', copied: 'Lien de sélection copié.', copyFailed: 'Impossible de copier le lien. Copiez-le depuis la barre d’adresse.',
    shareHint: 'Le lien conserve le langage, l’alternative et la charge de travail.', noData: 'Aucune comparaison vérifiée n’est encore disponible.', noLanguage: 'Aucune comparaison vérifiée pour ce langage de SDK.',
    latestAttempt: 'Dernière tentative d’actualisation', generated: 'Preuves générées', freshness: 'Fraîcheur de l’enregistrement', current: 'Enregistrement vérifié actuel', historical: 'Enregistrement historique vérifié',
    comparable: 'Résultats comparables', incompatible: 'Pas directement comparables', participant: 'Participant', version: 'Version', source: 'Source',
    runtime: 'Environnement d’exécution', engine: 'Moteur de rendu', platform: 'Plateforme', cpu: 'Processeur', profile: 'Profil', inputs: 'Fichiers source',
    oracles: 'Contrôles de conformité', limitations: 'Limites et différences', records: 'Échantillons de la paire', wall: 'Temps écoulé', cpuTime: 'Temps processeur',
    memory: 'Pic de mémoire du processus', scratch: 'Espace temporaire', output: 'Octets produits', median: 'Médiane', spread: 'Plage observée', sample: 'Échantillon',
    left: 'YamPdf', right: 'Alternative sélectionnée', pairTable: 'Mesures des échantillons appariés', pairCaption: 'Chaque ligne correspond à une paire mesurée pour la même charge de travail et le même environnement.',
    notReported: 'Non renseigné', unavailable: 'Indisponible', measured: 'Mesuré', unchanged: 'Déjà à jour', failed: 'Échec de l’actualisation', awaiting: 'En attente de vérification',
    downloads: 'Fichiers de reproductibilité', summary: 'Résumé de l’exécution', manifest: 'Manifeste des preuves', visuals: 'Comparaison des pages rendues', page: 'Page',
    showOverlay: 'Afficher la superposition réversible', showSideBySide: 'Afficher les pages côte à côte', noVisuals: 'Aucune image de page vérifiée n’est jointe à cette comparaison.',
    selectedData: 'Preuves sélectionnées', sourcePublic: 'Version publique', sourceCandidate: 'Candidat non publié', sourceUnknown: 'Source non classée',
    failureNote: 'L’état de l’actualisation est distinct des mesures comparatives.', candidateVersion: 'Version candidate', currentVersion: 'Version vérifiée',
    chartTitle: 'Médianes appariées', chartDescription: 'La longueur des barres utilise une échelle distincte pour chaque mesure. Les valeurs et plages d’échantillons figurent dans le tableau ci-dessus.', chartWall: 'Temps écoulé', chartMemory: 'Pic de mémoire du processus', reproducibility: 'Reproductibilité', verifyCommand: 'Vérifier les preuves enregistrées', commandNote: 'Une nouvelle mesure exige les paquets, le worker et le moteur exacts liés aux reçus de cet enregistrement.',
  },
  pt: {
    eyebrow: 'Evidências lado a lado', title: 'Estúdio de benchmarks',
    intro: 'Compare cargas de trabalho PDF medidas entre SDKs, com a identidade dos pacotes, o ambiente, amostras emparelhadas e limites de correção.',
    dataState: 'Evidências de benchmark guardadas', loadFailed: 'Não foi possível carregar os dados guardados. Esta vista apresenta o estado vazio local; não foram substituídas medições.',
    language: 'Linguagem do SDK', comparison: 'Alternativa', workload: 'Carga de trabalho', choose: 'Selecionar',
    share: 'Copiar ligação da seleção', copied: 'Ligação da seleção copiada.', copyFailed: 'Não foi possível copiar a ligação. Copie-a a partir da barra de endereço.',
    shareHint: 'A ligação conserva a linguagem, a alternativa e a carga de trabalho.', noData: 'Ainda não existem comparações verificadas.', noLanguage: 'Não existem comparações verificadas para esta linguagem do SDK.',
    latestAttempt: 'Tentativa de atualização mais recente', generated: 'Evidências geradas', freshness: 'Atualidade do registo', current: 'Registo atual verificado', historical: 'Registo histórico verificado',
    comparable: 'Resultados comparáveis', incompatible: 'Não são diretamente comparáveis', participant: 'Participante', version: 'Versão', source: 'Origem',
    runtime: 'Ambiente de execução', engine: 'Motor de renderização', platform: 'Plataforma', cpu: 'CPU', profile: 'Perfil', inputs: 'Ficheiros de origem',
    oracles: 'Verificações de correção', limitations: 'Limites e diferenças', records: 'Amostras deste par', wall: 'Tempo decorrido', cpuTime: 'Tempo de CPU',
    memory: 'Pico de memória do processo', scratch: 'Espaço temporário', output: 'Bytes de saída', median: 'Mediana', spread: 'Intervalo observado', sample: 'Amostra',
    left: 'YamPdf', right: 'Alternativa selecionada', pairTable: 'Medições das amostras emparelhadas', pairCaption: 'Cada linha corresponde a um par medido para a mesma carga de trabalho e no mesmo ambiente.',
    notReported: 'Não indicado', unavailable: 'Indisponível', measured: 'Medido', unchanged: 'Já está atualizado', failed: 'Falha na atualização', awaiting: 'A aguardar verificação',
    downloads: 'Ficheiros de reprodutibilidade', summary: 'Resumo da execução', manifest: 'Manifesto de evidências', visuals: 'Comparação das páginas renderizadas', page: 'Página',
    showOverlay: 'Mostrar sobreposição reversível', showSideBySide: 'Mostrar páginas lado a lado', noVisuals: 'Esta comparação não inclui imagens de páginas verificadas.',
    selectedData: 'Evidências selecionadas', sourcePublic: 'Versão pública', sourceCandidate: 'Candidato não publicado', sourceUnknown: 'Origem não classificada',
    failureNote: 'O estado da atualização é independente das medições comparativas.', candidateVersion: 'Versão candidata', currentVersion: 'Versão verificada',
    chartTitle: 'Medianas emparelhadas', chartDescription: 'O comprimento das barras usa uma escala própria para cada medida. Os valores e intervalos das amostras estão disponíveis na tabela acima.', chartWall: 'Tempo decorrido', chartMemory: 'Pico de memória do processo', reproducibility: 'Reprodutibilidade', verifyCommand: 'Verificar as evidências guardadas', commandNote: 'Uma nova medição exige os pacotes, o worker e o motor exatos associados aos comprovativos deste registo.',
  },
};

const INITIAL_QUERY_KEYS = ['language', 'alternative', 'workload', 'comparison'] as const;

type Selection = { language: string; alternative: string; workload: string; comparison: string };

function selectionFromUrl(comparisons: readonly StudioComparison[]): Partial<Selection> {
  if (typeof window === 'undefined') return {};
  const query = new URLSearchParams(window.location.search);
  return {
    language: query.get('language') ?? undefined,
    alternative: query.get('alternative') ?? undefined,
    workload: query.get('workload') ?? undefined,
    comparison: query.get('comparison') ?? undefined,
  };
}

function alternativeId(item: StudioComparison): string {
  return `${item.right.library}@${item.right.version}`;
}

function languageLabel(language: string, locale: Locale): string {
  if (language === 'javascript') return 'JavaScript';
  if (language === 'python') return 'Python';
  if (language === 'php') return 'PHP';
  return language;
}

function workloadLabel(id: string, locale: Locale): string {
  const labels: Record<string, Record<Locale, string>> = {
    'render-invoice': { en: 'Invoice rendering', es: 'Renderizado de factura', fr: 'Rendu de facture', pt: 'Renderização de fatura' },
    'merge-10-ordered-memory': { en: 'Ordered merge · 10 PDFs', es: 'Fusión ordenada · 10 PDF', fr: 'Fusion ordonnée · 10 PDF', pt: 'Fusão ordenada · 10 PDF' },
    'merge-10-ordered-file': { en: 'Ordered file merge · 10 PDFs', es: 'Fusión ordenada en archivos · 10 PDF', fr: 'Fusion ordonnée de fichiers · 10 PDF', pt: 'Fusão ordenada de ficheiros · 10 PDF' },
    'merge-10-ordered-memory-warm': { en: 'Warm ordered merge · 10 PDFs', es: 'Fusión ordenada en caliente · 10 PDF', fr: 'Fusion ordonnée à chaud · 10 PDF', pt: 'Fusão ordenada em cache quente · 10 PDF' },
  };
  return labels[id]?.[locale] ?? id.split('-').map((part) => part ? `${part[0]!.toLocaleUpperCase(locale)}${part.slice(1)}` : '').join(' ');
}

function profileLabel(id: string, locale: Locale): string {
  const labels: Record<string, Record<Locale, string>> = {
    'memory-cold': { en: 'Cold memory', es: 'Memoria en frío', fr: 'Mémoire froide', pt: 'Memória fria' },
    'memory-warm': { en: 'Warm memory', es: 'Memoria en caliente', fr: 'Mémoire chaude', pt: 'Memória quente' },
    'file-cold': { en: 'Cold files', es: 'Archivos en frío', fr: 'Fichiers à froid', pt: 'Ficheiros a frio' },
    'file-batch': { en: 'File batch', es: 'Lote de archivos', fr: 'Lot de fichiers', pt: 'Lote de ficheiros' },
    'file-batch-4': { en: 'Four-file batch', es: 'Lote de cuatro archivos', fr: 'Lot de quatre fichiers', pt: 'Lote de quatro ficheiros' },
    'view-last-page': { en: 'Last-page view', es: 'Vista de última página', fr: 'Affichage de la dernière page', pt: 'Vista da última página' },
  };
  return labels[id]?.[locale] ?? id.split('-').map((part) => part ? `${part[0]!.toLocaleUpperCase(locale)}${part.slice(1)}` : '').join(' ');
}

function byPair(samples: readonly StudioSample[]): Map<number, StudioSample> {
  return new Map(samples.map((sample) => [sample.pair, sample]));
}

function artifactHref(base: string, path: string): string {
  const segments = path.split('/').filter(Boolean);
  if (!segments.length || segments.some((segment) => segment === '.' || segment === '..' || segment.includes('\\'))) return '#';
  return `${base}${segments.map(encodeURIComponent).join('/')}`;
}

function sourceLabel(source: string, t: Copy): string {
  if (source === 'public-release' || source === 'public-registry') return t.sourcePublic;
  if (source === 'unreleased-candidate' || source === 'certified-candidate') return t.sourceCandidate;
  return t.sourceUnknown;
}

function updateQuery(selection: Selection): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  url.searchParams.set(INITIAL_QUERY_KEYS[0], selection.language);
  url.searchParams.set(INITIAL_QUERY_KEYS[1], selection.alternative);
  url.searchParams.set(INITIAL_QUERY_KEYS[2], selection.workload);
  url.searchParams.set(INITIAL_QUERY_KEYS[3], selection.comparison);
  window.history.pushState(window.history.state, '', url);
}

function pairedMetric(samples: readonly StudioSample[], key: 'wallMs' | 'cpuMs' | 'peakProcessTreeBytes' | 'scratchBytes' | 'outputBytes', locale: Locale, unit: 'ms' | 'bytes', t: Copy): { value: number | null; median: string; range: string } {
  const values = samples.map((sample) => sample[key]).filter((value): value is number => value !== null && Number.isFinite(value));
  const center = median(values);
  const bounds = range(values);
  return {
    value: center,
    median: center === null ? t.notReported : formatNumber(center, locale, unit),
    range: bounds ? `${formatNumber(bounds[0], locale, unit)}–${formatNumber(bounds[1], locale, unit)}` : t.notReported,
  };
}

function MetricCards({ item, locale, t }: { item: StudioComparison; locale: Locale; t: Copy }) {
  const whole = new Intl.NumberFormat(locale);
  const metrics = [
    { label: t.wall, key: 'wallMs' as const, unit: 'ms' as const },
    { label: t.cpuTime, key: 'cpuMs' as const, unit: 'ms' as const },
    { label: t.memory, key: 'peakProcessTreeBytes' as const, unit: 'bytes' as const },
    { label: t.scratch, key: 'scratchBytes' as const, unit: 'bytes' as const },
    { label: t.output, key: 'outputBytes' as const, unit: 'bytes' as const },
  ];
  return (
    <AppPanel as="section" className="bench-studio__metrics" aria-labelledby="bench-metrics-title">
      <div class="bench-studio__section-heading">
        <div><p class="bench-studio__eyebrow">{t.selectedData}</p><h2 id="bench-metrics-title">{t.records}: {whole.format(item.left.observations.length)} / {whole.format(item.right.observations.length)}</h2></div>
      </div>
      <div class="bench-studio__metric-grid">
        {metrics.map((metric) => {
          const left = pairedMetric(item.left.observations, metric.key, locale, metric.unit, t);
          const right = pairedMetric(item.right.observations, metric.key, locale, metric.unit, t);
          if (left.value === null && right.value === null && metric.key === 'scratchBytes') return null;
          const maximum = Math.max(left.value ?? 0, right.value ?? 0);
          const showScale = item.status === 'comparable' && left.value !== null && right.value !== null && maximum > 0;
          return (
            <AppPanel as="article" className="bench-studio__metric-card" key={metric.key}>
              <h3>{metric.label} · {t.median}</h3>
              <div class="bench-studio__metric-values">
                {([left, right] as const).map((value, index) => {
                  const participant = index === 0 ? item.left : item.right;
                  return <div key={participant.library}>
                    <span class="bench-studio__metric-label">{participant.library} {participant.version}</span>
                    <strong>{value.median}</strong>
                    {showScale && <span class="bench-studio__scale" aria-hidden="true">
                      <span style={{ width: `${100 * (value.value ?? 0) / maximum}%` }} />
                    </span>}
                    {value.value !== null && <small>{t.spread} · {value.range}</small>}
                  </div>;
                })}
              </div>
            </AppPanel>
          );
        })}
      </div>
    </AppPanel>
  );
}

function PairedChart({ item, locale, t }: { item: StudioComparison; locale: Locale; t: Copy }) {
  const measures = [
    { label: t.chartWall, key: 'wallMs' as const, unit: 'ms' as const },
    { label: t.chartMemory, key: 'peakProcessTreeBytes' as const, unit: 'bytes' as const },
  ];
  return (
    <figure class="bench-studio__chart" data-testid="bench-studio-quant-chart">
      <figcaption><h2>{t.chartTitle}</h2><p>{t.chartDescription}</p></figcaption>
      {measures.map(({ label, key, unit }) => {
        const left = median(item.left.observations.map((sample) => sample[key]).filter((value): value is number => value !== null && Number.isFinite(value)));
        const right = median(item.right.observations.map((sample) => sample[key]).filter((value): value is number => value !== null && Number.isFinite(value)));
        const maximum = Math.max(left ?? 0, right ?? 0);
        const width = (value: number | null) => value === null || maximum <= 0 ? '0%' : `${Math.max(0, Math.min(100, value / maximum * 100))}%`;
        return <div class="bench-studio__chart-measure" key={key}>
          <h3>{label}</h3>
          {[{ name: t.left, value: left, side: 'left' }, { name: t.right, value: right, side: 'right' }].map(({ name, value, side }) => (
            <div class="bench-studio__chart-row" key={side}>
              <span>{name}</span><div class="bench-studio__chart-track" aria-hidden="true"><i class={`bench-studio__chart-fill bench-studio__chart-fill--${side}`} style={{ width: width(value) }} /></div><strong>{value === null ? t.notReported : formatNumber(value, locale, unit)}</strong>
            </div>
          ))}
        </div>;
      })}
    </figure>
  );
}

function SampleTable({ item, locale, t }: { item: StudioComparison; locale: Locale; t: Copy }) {
  const whole = new Intl.NumberFormat(locale);
  const left = byPair(item.left.observations);
  const right = byPair(item.right.observations);
  const pairs = [...new Set([...left.keys(), ...right.keys()])].sort((a, b) => a - b);
  const cols = [
    { label: t.wall, key: 'wallMs' as const, unit: 'ms' as const },
    { label: t.cpuTime, key: 'cpuMs' as const, unit: 'ms' as const },
    { label: t.memory, key: 'peakProcessTreeBytes' as const, unit: 'bytes' as const },
    { label: t.scratch, key: 'scratchBytes' as const, unit: 'bytes' as const },
    { label: t.output, key: 'outputBytes' as const, unit: 'bytes' as const },
  ];
  return (
    <section class="bench-studio__samples" aria-labelledby="bench-samples-title">
      <h2 id="bench-samples-title">{t.pairTable}</h2>
      <div class="bench-studio__table-scroll" role="region" tabIndex={0} aria-label={t.pairTable}>
        <table>
          <caption>{t.pairCaption}</caption>
          <thead><tr><th scope="col">{t.sample}</th>{cols.map((col) => <th key={`left-${col.key}`} scope="col">{t.left} · {col.label}</th>)}{cols.map((col) => <th key={`right-${col.key}`} scope="col">{t.right} · {col.label}</th>)}</tr></thead>
          <tbody>{pairs.map((pair) => {
            const l = left.get(pair); const r = right.get(pair);
            return <tr key={pair}><th scope="row">{whole.format(pair)}</th>{cols.map((col) => <td key={`l-${col.key}`}>{formatNumber(l?.[col.key] ?? null, locale, col.unit)}</td>)}{cols.map((col) => <td key={`r-${col.key}`}>{formatNumber(r?.[col.key] ?? null, locale, col.unit)}</td>)}</tr>;
          })}</tbody>
        </table>
      </div>
    </section>
  );
}

function VisualComparison({ visuals, assetBase, t }: { visuals: readonly StudioVisual[]; assetBase: string; t: Copy }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [overlay, setOverlay] = useState(false);
  if (!visuals.length) return <section class="bench-studio__visuals" data-testid="bench-studio-visuals" aria-labelledby="bench-visuals-title"><h2 id="bench-visuals-title">{t.visuals}</h2><p class="bench-studio__empty-note">{t.noVisuals}</p></section>;
  const visual = visuals[Math.min(activeIndex, visuals.length - 1)]!;
  const canOverlay = visual.overlay;
  return (
    <section class="bench-studio__visuals" data-testid="bench-studio-visuals" aria-labelledby="bench-visuals-title">
      <div class="bench-studio__section-heading"><h2 id="bench-visuals-title">{t.visuals}</h2><label>{t.page}<AppSelect data-testid="bench-studio-page-selector" value={visual.page} onChange={(event) => {
        const page = Number((event.currentTarget as HTMLSelectElement).value);
        setActiveIndex(Math.max(0, visuals.findIndex((entry) => entry.page === page)));
      }}>{visuals.map((entry) => <option value={entry.page} key={entry.page}>{entry.page}</option>)}</AppSelect></label></div>
      {canOverlay && <label class="bench-studio__toggle"><input type="checkbox" data-testid="bench-studio-visual-overlay-toggle" checked={overlay} onChange={(event) => setOverlay((event.currentTarget as HTMLInputElement).checked)} />{overlay ? t.showSideBySide : t.showOverlay}</label>}
      <div class={`bench-studio__visual-pair${overlay && canOverlay ? ' bench-studio__visual-pair--overlay' : ''}`}>
        <figure><figcaption>{t.left} · {t.page} {visual.page}</figcaption><img src={artifactHref(assetBase, visual.left)} alt={`${t.left}, ${t.page} ${visual.page}`} loading="lazy" /></figure>
        <figure><figcaption>{t.right} · {t.page} {visual.page}</figcaption><img src={artifactHref(assetBase, visual.right)} alt={`${t.right}, ${t.page} ${visual.page}`} loading="lazy" /></figure>
      </div>
    </section>
  );
}

function Metadata({ item, assetBase, t, locale }: { item: StudioComparison; assetBase: string; t: Copy; locale: Locale }) {
  const whole = new Intl.NumberFormat(locale);
  const metadata = [
    [t.language, languageLabel(item.language, locale)], [t.profile, profileLabel(item.profileTitle, locale)], [t.platform, item.platform], [t.cpu, item.cpu],
    [t.inputs, item.sourceCount === null ? t.notReported : whole.format(item.sourceCount)],
    [t.generated, timestamp(item.createdAt, locale)],
  ];
  return (
    <AppPanel as="section" className="bench-studio__metadata" aria-labelledby="bench-metadata-title">
      <h2 id="bench-metadata-title">{t.selectedData}</h2>
      <dl class="bench-studio__metadata-grid">{metadata.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <div class="bench-studio__participants">
        {[{ label: t.left, participant: item.left }, { label: t.right, participant: item.right }].map(({ label, participant }) => (
          <AppPanel as="article" className="bench-studio__participant" key={label}>
            <h3>{label}: {participant.library}</h3>
            <dl><div><dt>{t.version}</dt><dd>{participant.version}</dd></div><div><dt>{t.source}</dt><dd>{sourceLabel(participant.source, t)}</dd></div><div><dt>{t.runtime}</dt><dd>{participant.runtime}</dd></div><div><dt>{t.engine}</dt><dd>{participant.engine ?? t.notReported}</dd></div></dl>
          </AppPanel>
        ))}
      </div>
      {item.oracles.length > 0 && <div class="bench-studio__lists"><div><h3>{t.oracles}</h3><ul>{item.oracles.map((oracle) => <li key={oracle}>{oracle}</li>)}</ul></div>{item.limitations.length > 0 && <div><h3>{t.limitations}</h3><ul>{item.limitations.map((limitation) => <li key={limitation}>{limitation}</li>)}</ul></div>}</div>}
      <nav class="bench-studio__downloads" aria-label={t.downloads}>
        <span>{t.downloads}</span><AppActionLink href={artifactHref(assetBase, item.summaryPath)} download>{t.summary}</AppActionLink><AppActionLink href={artifactHref(assetBase, item.manifestPath)} download>{t.manifest}</AppActionLink>
      </nav>
    </AppPanel>
  );
}

function statusCopy(status: NonNullable<StudioData['latestAttempt']>['status'], t: Copy): string {
  if (status === 'measured') return t.measured;
  if (status === 'unchanged') return t.unchanged;
  if (status === 'failed') return t.failed;
  return t.awaiting;
}

function writeCopy(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  const input = document.createElement('textarea');
  input.value = text;
  input.setAttribute('readonly', '');
  input.style.position = 'fixed'; input.style.opacity = '0';
  document.body.append(input); input.select();
  const copied = document.execCommand('copy'); input.remove();
  return copied ? Promise.resolve() : Promise.reject(new Error('Clipboard unavailable'));
}

function initialSelection(data: StudioData): Selection {
  const actual = selectionFromUrl(data.comparisons);
  const defaultItem = data.comparisons.find((item) => item.language === 'javascript' && item.current)
    ?? data.comparisons.find((item) => item.language === 'javascript')
    ?? data.comparisons.find((item) => item.current) ?? data.comparisons[0];
  const defaultLanguage = defaultItem?.language ?? (data.laneAttempts?.some(({ language }) => language === 'javascript') ? 'javascript' : undefined);
  const requestedLanguage = actual.language && (data.comparisons.some((item) => item.language === actual.language)
    || data.laneAttempts?.some(({ language }) => language === actual.language)) ? actual.language : defaultLanguage;
  const candidates = data.comparisons.filter((item) => item.language === requestedLanguage);
  const preferred = candidates.find((item) => item.key === actual.comparison)
    ?? candidates.find((item) => item.workloadId === actual.workload && alternativeId(item) === actual.alternative)
    ?? candidates.find((item) => item.current) ?? candidates[0] ?? defaultItem;
  if (!preferred && requestedLanguage && data.laneAttempts?.some(({ language }) => language === requestedLanguage)) {
    return { language: requestedLanguage, alternative: '', workload: '', comparison: '' };
  }
  return {
    language: preferred?.language ?? '',
    alternative: preferred ? alternativeId(preferred) : '',
    workload: preferred?.workloadId ?? '',
    comparison: preferred?.key ?? '',
  };
}

function defaultSelection(data: StudioData): Selection {
  const javascript = data.comparisons.find((item) => item.language === 'javascript' && item.current)
    ?? data.comparisons.find((item) => item.language === 'javascript')
  if (!javascript && data.laneAttempts?.some(({ language }) => language === 'javascript')) {
    return { language: 'javascript', alternative: '', workload: '', comparison: '' };
  }
  const preferred = javascript ?? data.comparisons.find((item) => item.current) ?? data.comparisons[0];
  return {
    language: preferred?.language ?? data.laneAttempts?.find(({ language }) => language === 'javascript')?.language ?? data.laneAttempts?.[0]?.language ?? '',
    alternative: preferred ? alternativeId(preferred) : '',
    workload: preferred?.workloadId ?? '',
    comparison: preferred?.key ?? '',
  };
}

export function StudioView({ locale, assetBase, data, loadError = false }: Props) {
  const t = copy[locale];
  const languages = useMemo(() => [...new Set([...data.comparisons.map((item) => item.language), ...(data.laneAttempts ?? []).map(({ language }) => language)])].sort(), [data.comparisons, data.laneAttempts]);
  const [selection, setSelection] = useState(() => defaultSelection(data));
  const [notice, setNotice] = useState('');
  const [copying, setCopying] = useState(false);
  const [jumpToDetails, setJumpToDetails] = useState(false);
  const comparisonsForLanguage = data.comparisons.filter((item) => item.language === selection.language);
  const alternatives = [...new Map(comparisonsForLanguage.map((item) => [alternativeId(item), item])).values()];
  const comparisonsForAlternative = comparisonsForLanguage.filter((item) => alternativeId(item) === selection.alternative);
  const workloads = [...new Set(comparisonsForAlternative.map((item) => item.workloadId))].sort();
  const selected = comparisonsForAlternative.find((item) => item.key === selection.comparison && item.workloadId === selection.workload)
    ?? comparisonsForAlternative.find((item) => item.workloadId === selection.workload)
    ?? comparisonsForAlternative.find((item) => item.current)
    ?? comparisonsForAlternative[0];
  const laneAttempt = data.laneAttempts?.find(({ language }) => language === selection.language);

  useEffect(() => {
    if (!jumpToDetails || !selected || selected.key !== selection.comparison) return;
    const record = document.querySelector<HTMLElement>('[data-testid="bench-studio-record-status"]');
    if (!record) return;
    const reduceMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    record.scrollIntoView?.({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    record.focus({ preventScroll: true });
    setJumpToDetails(false);
  }, [jumpToDetails, selected?.key, selection.comparison]);

  useEffect(() => {
    setSelection(initialSelection(data));
    const onPopState = () => setSelection(initialSelection(data));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [data]);

  useEffect(() => {
    const localeLink = document.querySelector<HTMLAnchorElement>('.site-controls__locale');
    if (!localeLink || !selected || selected.key !== selection.comparison
      || selected.language !== selection.language || selected.workloadId !== selection.workload
      || alternativeId(selected) !== selection.alternative) return;
    const destination = new URL(localeLink.href, window.location.href);
    for (const key of INITIAL_QUERY_KEYS) destination.searchParams.delete(key);
    destination.searchParams.set('language', selection.language);
    destination.searchParams.set('alternative', selection.alternative);
    destination.searchParams.set('workload', selection.workload);
    destination.searchParams.set('comparison', selected.key);
    localeLink.href = destination.toString();
  }, [selection, selected?.key]);

  const chooseLanguage = (language: string) => {
    const next = data.comparisons.find((item) => item.language === language && item.current)
      ?? data.comparisons.find((item) => item.language === language);
    const updated = next ? { language, alternative: alternativeId(next), workload: next.workloadId, comparison: next.key } : { language, alternative: '', workload: '', comparison: '' };
    setSelection(updated); updateQuery(updated); setNotice('');
  };
  const chooseAlternative = (alternative: string) => {
    const next = comparisonsForLanguage.find((item) => alternativeId(item) === alternative && item.current)
      ?? comparisonsForLanguage.find((item) => alternativeId(item) === alternative);
    const updated = next ? { ...selection, alternative, workload: next.workloadId, comparison: next.key } : { ...selection, alternative, workload: '', comparison: '' };
    setSelection(updated); updateQuery(updated); setNotice('');
  };
  const chooseComparison = (item: StudioComparison) => {
    const updated = { language: item.language, alternative: alternativeId(item), workload: item.workloadId, comparison: item.key };
    setSelection(updated); updateQuery(updated); setNotice(''); setJumpToDetails(true);
  };
  const chooseWorkload = (workload: string) => {
    const next = comparisonsForAlternative.find((item) => item.workloadId === workload && item.current)
      ?? comparisonsForAlternative.find((item) => item.workloadId === workload);
    const updated = next ? { ...selection, workload, comparison: next.key } : { ...selection, workload, comparison: '' };
    setSelection(updated); updateQuery(updated); setNotice('');
  };

  const copySelection = async () => {
    if (!selected) return;
    setCopying(true);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('language', selection.language);
      url.searchParams.set('alternative', selection.alternative);
      url.searchParams.set('workload', selection.workload);
      url.searchParams.set('comparison', selected.key);
      await writeCopy(url.toString()); setNotice(t.copied);
    } catch { setNotice(t.copyFailed); }
    finally { setCopying(false); }
  };

  return (
    <div class="bench-studio" data-benchmark-studio>
      <header class="bench-studio__hero">
        <div class="bench-studio__hero-copy"><p class="bench-studio__eyebrow">{t.eyebrow}</p><h1>{t.title}</h1><p>{t.intro}</p></div>
        <div class="bench-studio__hero-state"><span class="bench-studio__state-label">{t.dataState}</span><strong>{data.status === 'verified' ? (data.generatedAt ? timestamp(data.generatedAt, locale) : t.current) : t.unavailable}</strong></div>
      </header>
      {loadError && <p class="bench-studio__alert" role="alert">{t.loadFailed}</p>}
      <section class="bench-studio__selection" aria-label={t.selectedData}>
        <div class="bench-studio__select-field"><label for="bench-language">{t.language}</label><AppSelect id="bench-language" value={selection.language} disabled={!languages.length} onChange={(event) => chooseLanguage((event.currentTarget as HTMLSelectElement).value)}>
          {languages.length ? languages.map((language) => <option value={language} key={language}>{languageLabel(language, locale)}</option>) : <option value="">{t.choose}</option>}
        </AppSelect></div>
        <div class="bench-studio__select-field"><label for="bench-alternative">{t.comparison}</label><AppSelect id="bench-alternative" value={selection.alternative} disabled={!alternatives.length} onChange={(event) => chooseAlternative((event.currentTarget as HTMLSelectElement).value)}>
          {alternatives.length ? alternatives.map((item) => <option value={alternativeId(item)} key={alternativeId(item)}>{item.right.library} {item.right.version}</option>) : <option value="">{t.choose}</option>}
        </AppSelect></div>
        <div class="bench-studio__select-field"><label for="bench-workload">{t.workload}</label><AppSelect id="bench-workload" value={selection.workload} title={selection.workload ? workloadLabel(selection.workload, locale) : t.choose} disabled={!workloads.length} onChange={(event) => chooseWorkload((event.currentTarget as HTMLSelectElement).value)}>
          {workloads.length ? workloads.map((workload) => <option value={workload} key={workload}>{workloadLabel(workload, locale)}</option>) : <option value="">{t.choose}</option>}
        </AppSelect></div>
        <div class="bench-studio__share"><AppActionButton type="button" className="bench-studio__button" data-testid="bench-studio-copy-selection" onClick={copySelection} disabled={!selected || copying}>{t.share}</AppActionButton><span aria-live="polite">{notice || t.shareHint}</span></div>
      </section>

      {!data.comparisons.length ? (
        <section class="bench-studio__empty" aria-live="polite"><span class="bench-studio__empty-mark" aria-hidden="true">∅</span><h2>{t.noData}</h2>
          {data.latestAttempt && <p>{t.latestAttempt}: <strong>{statusCopy(data.latestAttempt.status, t)}</strong> · {timestamp(data.latestAttempt.attemptedAt, locale)}. {t.failureNote}</p>}
        </section>
      ) : !selected ? (
        <>
          <section class="bench-studio__empty" aria-live="polite"><h2>{t.noLanguage}</h2></section>
          {laneAttempt && <aside class={`bench-studio__attempt bench-studio__attempt--${laneAttempt.status}`} aria-live="polite" data-testid="bench-studio-lane-status"><strong>{languageLabel(laneAttempt.language, locale)} · {statusCopy(laneAttempt.status, t)}</strong><span>{timestamp(laneAttempt.attemptedAt, locale)}</span>{laneAttempt.candidateVersion && <span>{t.candidateVersion}: {laneAttempt.candidateVersion}</span>}{laneAttempt.currentVersion && <span>{t.currentVersion}: {laneAttempt.currentVersion}</span>}{laneAttempt.reason && <span>{laneAttempt.reason}</span>}<small>{t.failureNote}</small></aside>}
        </>
      ) : (
        <>
          <section class={`bench-studio__record bench-studio__record--${selected.status}`} data-testid="bench-studio-record-status" data-workload-id={selected.workloadId} data-profile-id={selected.profileTitle} aria-labelledby="bench-record-title" tabIndex={-1}>
            <div class="bench-studio__section-heading"><div><p class="bench-studio__eyebrow">{selected.current ? t.current : t.historical}</p><h2 id="bench-record-title">{workloadLabel(selected.workloadId, locale)}</h2></div><span class={`bench-studio__badge bench-studio__badge--${selected.status}`}>{selected.status === 'comparable' ? t.comparable : t.incompatible}</span></div>
            {selected.status === 'incompatible' && <p class="bench-studio__alert">{selected.limitations.join(' · ') || t.incompatible}</p>}
          </section>
          <MetricCards item={selected} locale={locale} t={t} />
          {laneAttempt && <aside class={`bench-studio__attempt bench-studio__attempt--${laneAttempt.status}`} aria-live="polite" data-testid="bench-studio-lane-status"><strong>{languageLabel(laneAttempt.language, locale)} · {statusCopy(laneAttempt.status, t)}</strong><span>{timestamp(laneAttempt.attemptedAt, locale)}</span>{laneAttempt.candidateVersion && <span>{t.candidateVersion}: {laneAttempt.candidateVersion}</span>}{laneAttempt.currentVersion && <span>{t.currentVersion}: {laneAttempt.currentVersion}</span>}{laneAttempt.reason && <span>{laneAttempt.reason}</span>}<small>{t.failureNote}</small></aside>}
          <CoverageOverview comparisons={data.comparisons} locale={locale} selectedKey={selected?.key ?? selection.comparison} onSelect={chooseComparison} workloadName={(id) => workloadLabel(id, locale)} languageName={(id) => languageLabel(id, locale)} />
          <Metadata item={selected} assetBase={assetBase} t={t} locale={locale} />
          <PairedChart item={selected} locale={locale} t={t} />
          <SampleTable item={selected} locale={locale} t={t} />
          <section class="bench-studio__reproduction" aria-labelledby="bench-reproduction-title"><h2 id="bench-reproduction-title">{t.reproducibility}</h2><p>{t.commandNote}</p><div><span>{t.verifyCommand}</span><code>bun run benchmarks -- --check</code></div></section>
          <VisualComparison visuals={selected.visuals} assetBase={assetBase} t={t} />
        </>
      )}
      <NativeCapacityPanel locale={locale} assetBase={assetBase} capacity={data.nativeCapacity} />
    </div>
  );
}
