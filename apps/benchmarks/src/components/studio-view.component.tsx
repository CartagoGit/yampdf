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
  language: string; comparison: string; packages: string; packageHint: string; workload: string; choose: string; share: string;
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
  chartTitle: string; chartDescription: string; speedTitle: string; speedDescription: string; optimizationCandidate: string;
  speedFaster: string; speedSlower: string; speedSimilar: string; noPackages: string; matchedPairs: string;
  reproducibility: string; verifyCommand: string; commandNote: string;
};

const copy: Record<Locale, Copy> = {
  en: {
    eyebrow: 'All comparisons', title: 'PDF benchmarks',
    intro: 'Choose a library and a task to compare time, memory and the resulting PDFs.',
    dataState: 'Data updated', loadFailed: 'Saved benchmark data could not be loaded. This view is using its local empty state; no measurements were substituted.',
    language: 'SDK language', comparison: 'Packages', packages: 'Measured packages', packageHint: 'Select one or more verified packages for this language and task.', workload: 'Task', choose: 'Choose',
    share: 'Copy link', copied: 'Selection link copied.', copyFailed: 'Could not copy the link. Copy it from the address bar instead.',
    shareHint: 'Share this comparison', noData: 'No verified comparisons are available yet.', noLanguage: 'There are no verified comparisons for this SDK language.',
    latestAttempt: 'Latest refresh attempt', generated: 'Evidence generated', freshness: 'Record freshness', current: 'Current verified record', historical: 'Verified historical record',
    comparable: 'Comparable outputs', incompatible: 'Not directly comparable', participant: 'Participant', version: 'Version', source: 'Source',
    runtime: 'Runtime', engine: 'Rendering engine', platform: 'Platform', cpu: 'CPU', profile: 'Profile', inputs: 'Source inputs',
    oracles: 'Correctness checks', limitations: 'Limits and differences', records: 'Samples in this pair', wall: 'Wall time', cpuTime: 'CPU time',
    memory: 'Peak process memory', scratch: 'Scratch space', output: 'PDF size', median: 'Median', spread: 'Observed range', sample: 'Sample',
    left: 'YamPdf', right: 'Selected alternative', pairTable: 'Paired sample measurements', pairCaption: 'Each row is one matched pair from the same workload and environment.',
    notReported: 'Not reported', unavailable: 'Unavailable', measured: 'Measured', unchanged: 'Already current', failed: 'Refresh failed', awaiting: 'Awaiting verification',
    downloads: 'Reproducibility files', summary: 'Run summary', manifest: 'Evidence manifest', visuals: 'Rendered page comparison', page: 'Page',
    showOverlay: 'Show reversible overlay', showSideBySide: 'Show pages side by side', noVisuals: 'No verified page images are attached to this comparison.',
    selectedData: 'Test details', sourcePublic: 'Public release', sourceCandidate: 'Candidate build', sourceUnknown: 'Source not classified',
    failureNote: 'Refresh status is separate from measured comparison evidence.', candidateVersion: 'Candidate version', currentVersion: 'Verified version',
    chartTitle: 'Time per run', chartDescription: 'All runs use the same time scale.', speedTitle: 'Relative wall time', speedDescription: 'Each package is compared with YamPdf using its own matched samples. Lower median time is faster; only current records with the same verified workload, inputs and environment are grouped.', optimizationCandidate: 'Potential optimization candidate: YamPdf had higher median {metrics} than this package.', speedFaster: 'YamPdf is {ratio}× faster than {package}.', speedSlower: 'YamPdf is {ratio}× slower than {package}.', speedSimilar: 'The median wall times are equal.', noPackages: 'Select at least one measured package to show its comparison.', matchedPairs: 'matched pairs', reproducibility: 'Reproducibility', verifyCommand: 'Verify the saved evidence', commandNote: 'Re-measurement requires the exact receipt-bound packages, worker and engine named by this record.',
  },
  es: {
    eyebrow: 'Todas las comparativas', title: 'Rendimiento de PDF',
    intro: 'Elige la biblioteca y la tarea para comparar tiempos, memoria y los PDF resultantes.',
    dataState: 'Datos actualizados', loadFailed: 'No se pudieron cargar los datos guardados. Esta vista muestra su estado local vacío; no se han sustituido mediciones.',
    language: 'Lenguaje del SDK', comparison: 'Paquetes', packages: 'Paquetes medidos', packageHint: 'Selecciona uno o más paquetes verificados para este lenguaje y tarea.', workload: 'Tarea', choose: 'Elegir',
    share: 'Copiar enlace', copied: 'Enlace de selección copiado.', copyFailed: 'No se pudo copiar. Copia el enlace desde la barra de direcciones.',
    shareHint: 'Compartir esta comparativa', noData: 'Todavía no hay comparaciones verificadas.', noLanguage: 'No hay comparaciones verificadas para este lenguaje de SDK.',
    latestAttempt: 'Último intento de actualización', generated: 'Evidencia generada', freshness: 'Antigüedad del registro', current: 'Registro verificado actual', historical: 'Registro histórico verificado',
    comparable: 'Resultados comparables', incompatible: 'No son directamente comparables', participant: 'Participante', version: 'Versión', source: 'Origen',
    runtime: 'Entorno de ejecución', engine: 'Motor de renderizado', platform: 'Plataforma', cpu: 'CPU', profile: 'Perfil', inputs: 'Documentos de origen',
    oracles: 'Comprobaciones de corrección', limitations: 'Límites y diferencias', records: 'Muestras emparejadas', wall: 'Tiempo total', cpuTime: 'Tiempo de CPU',
    memory: 'Memoria máxima del proceso', scratch: 'Espacio temporal', output: 'Tamaño del PDF', median: 'Mediana', spread: 'Intervalo observado', sample: 'Muestra',
    left: 'YamPdf', right: 'Alternativa seleccionada', pairTable: 'Mediciones por pareja', pairCaption: 'Cada fila es una pareja medida con la misma carga y el mismo entorno.',
    notReported: 'Sin datos', unavailable: 'No disponible', measured: 'Medido', unchanged: 'Ya actualizado', failed: 'Falló la actualización', awaiting: 'Pendiente de verificación',
    downloads: 'Archivos reproducibles', summary: 'Resumen de ejecución', manifest: 'Manifiesto de evidencia', visuals: 'Comparación de páginas renderizadas', page: 'Página',
    showOverlay: 'Superponer las páginas', showSideBySide: 'Mostrar páginas en paralelo', noVisuals: 'Esta comparación no incluye imágenes de página verificadas.',
    selectedData: 'Detalles de la prueba', sourcePublic: 'Versión pública', sourceCandidate: 'Paquete candidato', sourceUnknown: 'Origen sin clasificar',
    failureNote: 'El estado de actualización es independiente de la evidencia medida.', candidateVersion: 'Versión candidata', currentVersion: 'Versión verificada',
    chartTitle: 'Tiempo por ejecución', chartDescription: 'Todas las ejecuciones usan la misma escala de tiempo.', speedTitle: 'Tiempo relativo', speedDescription: 'Cada paquete se compara con YamPdf usando sus propias muestras emparejadas. Una mediana menor es más rápida; solo se agrupan registros actuales con la misma carga, entradas y entorno verificados.', optimizationCandidate: 'Posible candidato de optimización: YamPdf tuvo medianas más altas de {metrics} que este paquete.', speedFaster: 'YamPdf es {ratio}× más rápido que {package}.', speedSlower: 'YamPdf es {ratio}× más lento que {package}.', speedSimilar: 'Los tiempos medianos son iguales.', noPackages: 'Selecciona al menos un paquete medido para mostrar la comparación.', matchedPairs: 'parejas medidas', reproducibility: 'Reproducibilidad', verifyCommand: 'Verificar la evidencia guardada', commandNote: 'Para volver a medir se necesitan los paquetes, worker y motor exactos vinculados a los recibos de este registro.',
  },
  fr: {
    eyebrow: 'Toutes les comparaisons', title: 'Performances PDF',
    intro: 'Choisissez une bibliothèque et une tâche pour comparer les durées, la mémoire et les PDF obtenus.',
    dataState: 'Données mises à jour', loadFailed: 'Impossible de charger les données enregistrées. Cette vue affiche son état vide local ; aucune mesure de remplacement n’a été utilisée.',
    language: 'Langage du SDK', comparison: 'Paquets', packages: 'Paquets mesurés', packageHint: 'Sélectionnez un ou plusieurs paquets vérifiés pour ce langage et cette tâche.', workload: 'Tâche', choose: 'Choisir',
    share: 'Copier le lien', copied: 'Lien de sélection copié.', copyFailed: 'Impossible de copier le lien. Copiez-le depuis la barre d’adresse.',
    shareHint: 'Partager cette comparaison', noData: 'Aucune comparaison vérifiée n’est encore disponible.', noLanguage: 'Aucune comparaison vérifiée pour ce langage de SDK.',
    latestAttempt: 'Dernière tentative d’actualisation', generated: 'Preuves générées', freshness: 'Fraîcheur de l’enregistrement', current: 'Enregistrement vérifié actuel', historical: 'Enregistrement historique vérifié',
    comparable: 'Résultats comparables', incompatible: 'Pas directement comparables', participant: 'Participant', version: 'Version', source: 'Source',
    runtime: 'Environnement d’exécution', engine: 'Moteur de rendu', platform: 'Plateforme', cpu: 'Processeur', profile: 'Profil', inputs: 'Fichiers source',
    oracles: 'Contrôles de conformité', limitations: 'Limites et différences', records: 'Échantillons de la paire', wall: 'Temps écoulé', cpuTime: 'Temps processeur',
    memory: 'Pic de mémoire du processus', scratch: 'Espace temporaire', output: 'Taille du PDF', median: 'Médiane', spread: 'Plage observée', sample: 'Échantillon',
    left: 'YamPdf', right: 'Alternative sélectionnée', pairTable: 'Mesures des échantillons appariés', pairCaption: 'Chaque ligne correspond à une paire mesurée pour la même charge de travail et le même environnement.',
    notReported: 'Non renseigné', unavailable: 'Indisponible', measured: 'Mesuré', unchanged: 'Déjà à jour', failed: 'Échec de l’actualisation', awaiting: 'En attente de vérification',
    downloads: 'Fichiers de reproductibilité', summary: 'Résumé de l’exécution', manifest: 'Manifeste des preuves', visuals: 'Comparaison des pages rendues', page: 'Page',
    showOverlay: 'Afficher la superposition réversible', showSideBySide: 'Afficher les pages côte à côte', noVisuals: 'Aucune image de page vérifiée n’est jointe à cette comparaison.',
    selectedData: 'Détails du test', sourcePublic: 'Version publique', sourceCandidate: 'Paquet candidat', sourceUnknown: 'Source non classée',
    failureNote: 'L’état de l’actualisation est distinct des mesures comparatives.', candidateVersion: 'Version candidate', currentVersion: 'Version vérifiée',
    chartTitle: 'Durée par essai', chartDescription: 'Tous les essais utilisent la même échelle de temps.', speedTitle: 'Durée relative', speedDescription: 'Chaque paquet est comparé à YamPdf avec ses propres échantillons appariés. Une médiane plus faible est plus rapide ; seuls les enregistrements actuels partageant la même charge, les mêmes entrées et le même environnement vérifiés sont regroupés.', optimizationCandidate: 'Candidat d’optimisation possible : les médianes YamPdf pour {metrics} dépassent celles de ce paquet.', speedFaster: 'YamPdf est {ratio}× plus rapide que {package}.', speedSlower: 'YamPdf est {ratio}× plus lent que {package}.', speedSimilar: 'Les durées médianes sont identiques.', noPackages: 'Sélectionnez au moins un paquet mesuré pour afficher sa comparaison.', matchedPairs: 'paires mesurées', reproducibility: 'Reproductibilité', verifyCommand: 'Vérifier les preuves enregistrées', commandNote: 'Une nouvelle mesure exige les paquets, le worker et le moteur exacts liés aux reçus de cet enregistrement.',
  },
  pt: {
    eyebrow: 'Todas as comparações', title: 'Desempenho de PDF',
    intro: 'Escolha uma biblioteca e uma tarefa para comparar tempos, memória e os PDF gerados.',
    dataState: 'Dados atualizados', loadFailed: 'Não foi possível carregar os dados guardados. Esta vista apresenta o estado vazio local; não foram substituídas medições.',
    language: 'Linguagem do SDK', comparison: 'Pacotes', packages: 'Pacotes medidos', packageHint: 'Selecione um ou mais pacotes verificados para esta linguagem e tarefa.', workload: 'Tarefa', choose: 'Selecionar',
    share: 'Copiar ligação', copied: 'Ligação da seleção copiada.', copyFailed: 'Não foi possível copiar a ligação. Copie-a a partir da barra de endereço.',
    shareHint: 'Partilhar esta comparação', noData: 'Ainda não existem comparações verificadas.', noLanguage: 'Não existem comparações verificadas para esta linguagem do SDK.',
    latestAttempt: 'Tentativa de atualização mais recente', generated: 'Evidências geradas', freshness: 'Atualidade do registo', current: 'Registo atual verificado', historical: 'Registo histórico verificado',
    comparable: 'Resultados comparáveis', incompatible: 'Não são diretamente comparáveis', participant: 'Participante', version: 'Versão', source: 'Origem',
    runtime: 'Ambiente de execução', engine: 'Motor de renderização', platform: 'Plataforma', cpu: 'CPU', profile: 'Perfil', inputs: 'Ficheiros de origem',
    oracles: 'Verificações de correção', limitations: 'Limites e diferenças', records: 'Amostras deste par', wall: 'Tempo decorrido', cpuTime: 'Tempo de CPU',
    memory: 'Pico de memória do processo', scratch: 'Espaço temporário', output: 'Tamanho do PDF', median: 'Mediana', spread: 'Intervalo observado', sample: 'Amostra',
    left: 'YamPdf', right: 'Alternativa selecionada', pairTable: 'Medições das amostras emparelhadas', pairCaption: 'Cada linha corresponde a um par medido para a mesma carga de trabalho e no mesmo ambiente.',
    notReported: 'Não indicado', unavailable: 'Indisponível', measured: 'Medido', unchanged: 'Já está atualizado', failed: 'Falha na atualização', awaiting: 'A aguardar verificação',
    downloads: 'Ficheiros de reprodutibilidade', summary: 'Resumo da execução', manifest: 'Manifesto de evidências', visuals: 'Comparação das páginas renderizadas', page: 'Página',
    showOverlay: 'Mostrar sobreposição reversível', showSideBySide: 'Mostrar páginas lado a lado', noVisuals: 'Esta comparação não inclui imagens de páginas verificadas.',
    selectedData: 'Detalhes do teste', sourcePublic: 'Versão pública', sourceCandidate: 'Pacote candidato', sourceUnknown: 'Origem não classificada',
    failureNote: 'O estado da atualização é independente das medições comparativas.', candidateVersion: 'Versão candidata', currentVersion: 'Versão verificada',
    chartTitle: 'Tempo por execução', chartDescription: 'Todas as execuções usam a mesma escala de tempo.', speedTitle: 'Tempo relativo', speedDescription: 'Cada pacote é comparado com YamPdf usando as suas próprias amostras emparelhadas. Uma mediana mais baixa é mais rápida; só são agrupados registos atuais com a mesma carga, entradas e ambiente verificados.', optimizationCandidate: 'Possível candidato a otimização: YamPdf teve medianas superiores de {metrics} às deste pacote.', speedFaster: 'YamPdf é {ratio}× mais rápido que {package}.', speedSlower: 'YamPdf é {ratio}× mais lento que {package}.', speedSimilar: 'Os tempos medianos são iguais.', noPackages: 'Selecione pelo menos um pacote medido para mostrar a comparação.', matchedPairs: 'pares medidos', reproducibility: 'Reprodutibilidade', verifyCommand: 'Verificar as evidências guardadas', commandNote: 'Uma nova medição exige os pacotes, o worker e o motor exatos associados aos comprovativos deste registo.',
  },
};

const INITIAL_QUERY_KEYS = ['language', 'alternatives', 'workload', 'comparison'] as const;

type Selection = { language: string; alternatives: string[]; workload: string; comparison: string };

function selectionFromUrl(): Partial<Selection> {
  if (typeof window === 'undefined') return {};
  const query = new URLSearchParams(window.location.search);
  const packageQuery = query.has('alternatives') ? query.get('alternatives') ?? '' : query.get('alternative');
  return {
    language: query.get('language') ?? undefined,
    alternatives: packageQuery === null ? undefined : packageQuery.split(',').filter(Boolean),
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
  const merge = /^merge-(\d+)-ordered-(memory|file)$/u.exec(id);
  if (merge) {
    const transport = merge[2] === 'file'
      ? { en: 'files', es: 'archivos', fr: 'fichiers', pt: 'ficheiros' }
      : { en: 'memory', es: 'memoria', fr: 'mémoire', pt: 'memória' };
    const action = { en: 'Merge', es: 'Unir', fr: 'Fusionner', pt: 'Unir' };
    return `${action[locale]} ${merge[1]} PDF · ${transport[locale]}`;
  }
  const labels: Record<string, Record<Locale, string>> = {
    'render-resume': { en: 'Spanish CV', es: 'Currículum en español', fr: 'CV en espagnol', pt: 'Currículo em espanhol' },
    'render-ticket': { en: 'Landscape event ticket', es: 'Entrada de evento horizontal', fr: 'Billet au format paysage', pt: 'Bilhete horizontal' },
    'render-receipt': { en: 'Shop receipt · 80 mm', es: 'Recibo de compra · 80 mm', fr: 'Ticket de caisse · 80 mm', pt: 'Recibo de compra · 80 mm' },
    'render-statement': { en: 'Account statement', es: 'Extracto bancario', fr: 'Relevé de compte', pt: 'Extrato bancário' },
    'render-label': { en: 'Shipping label', es: 'Etiqueta de envío', fr: 'Étiquette d’expédition', pt: 'Etiqueta de envio' },
    'render-media': { en: 'Images and SVG chart', es: 'Imágenes y gráfico SVG', fr: 'Images et graphique SVG', pt: 'Imagens e gráfico SVG' },
    'render-invoice': { en: 'Invoice rendering', es: 'Renderizado de factura', fr: 'Rendu de facture', pt: 'Renderização de fatura' },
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
  url.searchParams.delete('alternative');
  url.searchParams.set(INITIAL_QUERY_KEYS[1], selection.alternatives.join(','));
  url.searchParams.set(INITIAL_QUERY_KEYS[2], selection.workload);
  url.searchParams.set(INITIAL_QUERY_KEYS[3], selection.comparison);
  window.history.pushState(window.history.state, '', url);
}

function comparatorCohort(data: StudioData, item: StudioComparison): StudioComparison[] {
  if (!item.comparisonSetKey || !item.current || item.status !== 'comparable') return [item];
  return data.comparisons.filter((candidate) => candidate.current && candidate.status === 'comparable'
    && candidate.language === item.language && candidate.workloadId === item.workloadId
    && candidate.comparisonSetKey === item.comparisonSetKey);
}

function selectionForItem(data: StudioData, item: StudioComparison, requested?: readonly string[]): Selection {
  const cohort = comparatorCohort(data, item);
  const available = [...new Set(cohort.map(alternativeId))];
  const alternatives = requested === undefined ? available : requested.filter((id) => available.includes(id));
  const selectedIds = alternatives.length ? alternatives : requested === undefined || requested.length ? available : [];
  const preferred = cohort.find((candidate) => candidate.key === item.key && selectedIds.includes(alternativeId(candidate)))
    ?? cohort.find((candidate) => selectedIds.includes(alternativeId(candidate))) ?? item;
  return { language: item.language, alternatives: selectedIds, workload: item.workloadId, comparison: preferred.key };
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

function MultiComparatorChart({ items, locale, t }: { items: readonly StudioComparison[]; locale: Locale; t: Copy }) {
  const rows = items.filter((item) => item.status === 'comparable').flatMap((item) => {
    const left = median(item.left.observations.map(({ wallMs }) => wallMs));
    const right = median(item.right.observations.map(({ wallMs }) => wallMs));
    const pairIds = new Set(item.left.observations.map(({ pair }) => pair));
    const pairedCount = item.right.observations.filter(({ pair }) => pairIds.has(pair)).length;
    if (left === null || right === null || left <= 0 || right <= 0 || pairedCount === 0) return [];
    const slower = left > right;
    const ratio = slower ? left / right : right / left;
    const metrics = [
      { key: 'wallMs' as const, label: t.wall, unit: 'ms' as const },
      { key: 'peakProcessTreeBytes' as const, label: t.memory, unit: 'bytes' as const },
      { key: 'outputBytes' as const, label: t.output, unit: 'bytes' as const },
    ];
    const medians = metrics.map((metric) => ({
      ...metric,
      left: pairedMetric(item.left.observations, metric.key, locale, metric.unit, t).value,
      right: pairedMetric(item.right.observations, metric.key, locale, metric.unit, t).value,
    }));
    const higherMetrics = item.current ? medians.filter((metric) => metric.left !== null && metric.right !== null && metric.left > metric.right).map(({ label }) => label) : [];
    return [{ item, left, right, pairedCount, slower, ratio, medians, higherMetrics }];
  });
  if (!rows.length) return null;
  const maximum = Math.max(...rows.flatMap(({ left, right }) => [left, right]));
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  return (
    <figure class="bench-studio__speed-chart" data-testid="bench-studio-multi-comparator-chart" aria-labelledby="bench-speed-title">
      <figcaption><h2 id="bench-speed-title">{t.speedTitle}</h2><p>{t.speedDescription}</p></figcaption>
      <ol class="bench-studio__speed-list">
        {rows.map(({ item, left, right, pairedCount, slower, ratio, medians, higherMetrics }) => {
          const ratioText = number.format(ratio);
          const speedText = ratio === 1 ? t.speedSimilar
            : (slower ? t.speedSlower : t.speedFaster).replace('{ratio}', ratioText).replace('{package}', `${item.right.library} ${item.right.version}`);
          return <li class="bench-studio__speed-item" key={item.key} data-comparator-id={item.right.library}>
            <header><h3>{item.right.library} <span>{item.right.version}</span></h3><span>{new Intl.NumberFormat(locale).format(pairedCount)} {t.matchedPairs}</span></header>
            <div class="bench-studio__speed-bars">
              {([{ label: item.left.library, value: left, tone: 'baseline' }, { label: item.right.library, value: right, tone: 'alternative' }] as const).map(({ label, value, tone }) => (
                <div class="bench-studio__speed-bar-row" key={tone}>
                  <span>{label}</span><div class="bench-studio__speed-track" aria-hidden="true"><i class={`bench-studio__speed-fill bench-studio__speed-fill--${tone}`} style={{ width: `${100 * value / maximum}%` }} /></div>
                  <strong>{formatNumber(value, locale, 'ms')}</strong>
                </div>
              ))}
            </div>
            <dl class="bench-studio__speed-metrics">
              {medians.map((metric) => metric.left === null && metric.right === null ? null : <div key={metric.key}>
                <dt>{metric.label}</dt><dd>{item.left.library}: {formatNumber(metric.left, locale, metric.unit)} · {item.right.library}: {formatNumber(metric.right, locale, metric.unit)}</dd>
              </div>)}
            </dl>
            <p class="bench-studio__speed-ratio">{speedText}</p>
            {higherMetrics.length > 0 && <p class="bench-studio__speed-candidate" data-testid="bench-studio-optimization-candidate">{t.optimizationCandidate.replace('{metrics}', higherMetrics.join(', '))}</p>}
          </li>;
        })}
      </ol>
    </figure>
  );
}

function PairedChart({ item, locale, t }: { item: StudioComparison; locale: Locale; t: Copy }) {
  if (item.status !== 'comparable') return null;
  const left = byPair(item.left.observations);
  const right = byPair(item.right.observations);
  const pairs = [...left.keys()].filter((pair) => right.has(pair)).sort((a, b) => a - b);
  const maximum = Math.max(0, ...pairs.flatMap((pair) => [left.get(pair)!.wallMs, right.get(pair)!.wallMs]));
  if (!maximum) return null;
  return (
    <figure class="bench-studio__chart" data-testid="bench-studio-quant-chart">
      <figcaption><h2>{t.chartTitle}</h2><p>{t.chartDescription}</p></figcaption>
      {pairs.map((pair) => <div class="bench-studio__chart-measure" key={pair}>
        <h3>{t.sample} {pair}</h3>
        {([left, right] as const).map((samples, index) => {
          const participant = index === 0 ? item.left : item.right;
          const value = samples.get(pair)!.wallMs;
          return <div class="bench-studio__chart-row" key={participant.library}>
            <span>{participant.library}</span>
            <div class="bench-studio__chart-track" aria-hidden="true">
              <i class="bench-studio__chart-fill" style={{ width: `${100 * value / maximum}%`, background: index ? 'var(--bench-ink)' : undefined }} />
            </div>
            <strong>{formatNumber(value, locale, 'ms')}</strong>
          </div>;
        })}
      </div>)}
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
          <thead><tr>
            <th scope="col">{t.sample}</th>
            {cols.map(({ key, label }) => <th key={key} scope="col">{label}</th>)}
          </tr></thead>
          <tbody>{pairs.map((pair) => (
            <tr key={pair}>
              <th scope="row">
                <span>{t.sample} {whole.format(pair)}</span>
                <span>{item.left.library}</span>
                <span>{item.right.library}</span>
              </th>
              {cols.map(({ key, label, unit }) => (
                <td key={key}>
                  <span class="bench-studio__metric-label" aria-hidden="true">{label}</span>
                  <span>{formatNumber(left.get(pair)?.[key] ?? null, locale, unit)}</span>
                  <span>{formatNumber(right.get(pair)?.[key] ?? null, locale, unit)}</span>
                </td>
              ))}
            </tr>
          ))}</tbody>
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
  const actual = selectionFromUrl();
  const currentComparable = data.comparisons.find((item) => item.current && item.status === 'comparable' && item.comparisonSetKey)
    ?? data.comparisons.find((item) => item.current && item.status === 'comparable');
  const defaultItem = data.comparisons.find((item) => item.language === 'javascript' && item.current)
    ?? data.comparisons.find((item) => item.language === 'javascript')
    ?? currentComparable
    ?? data.comparisons.find((item) => item.current) ?? data.comparisons[0];
  const defaultLanguage = defaultItem?.language ?? (data.laneAttempts?.some(({ language }) => language === 'javascript') ? 'javascript' : undefined);
  const requestedLanguage = actual.language && (data.comparisons.some((item) => item.language === actual.language)
    || data.laneAttempts?.some(({ language }) => language === actual.language)) ? actual.language : defaultLanguage;
  const candidates = data.comparisons.filter((item) => item.language === requestedLanguage);
  const requestedAlternatives = actual.alternatives;
  const preferred = candidates.find((item) => item.key === actual.comparison)
    ?? candidates.find((item) => item.workloadId === actual.workload && (!requestedAlternatives?.length || requestedAlternatives.includes(alternativeId(item))))
    ?? candidates.find((item) => item.current) ?? candidates[0] ?? defaultItem;
  if (!preferred && requestedLanguage && data.laneAttempts?.some(({ language }) => language === requestedLanguage)) {
    return { language: requestedLanguage, alternatives: [], workload: '', comparison: '' };
  }
  return preferred ? selectionForItem(data, preferred, requestedAlternatives) : { language: '', alternatives: [], workload: '', comparison: '' };
}

function defaultSelection(data: StudioData): Selection {
  const currentComparable = data.comparisons.find((item) => item.language === 'javascript' && item.current && item.status === 'comparable' && item.comparisonSetKey)
    ?? data.comparisons.find((item) => item.language === 'javascript' && item.current && item.status === 'comparable');
  const javascript = data.comparisons.find((item) => item.language === 'javascript' && item.current)
    ?? data.comparisons.find((item) => item.language === 'javascript')
    ?? currentComparable;
  if (!javascript && data.laneAttempts?.some(({ language }) => language === 'javascript')) {
    return { language: 'javascript', alternatives: [], workload: '', comparison: '' };
  }
  const preferred = javascript ?? data.comparisons.find((item) => item.current) ?? data.comparisons[0];
  return preferred ? selectionForItem(data, preferred) : {
    language: data.laneAttempts?.find(({ language }) => language === 'javascript')?.language ?? data.laneAttempts?.[0]?.language ?? '',
    alternatives: [], workload: '', comparison: '',
  };
}

export function StudioView({ locale, assetBase, data, loadError = false }: Props) {
  const t = copy[locale];
  const currentCount = data.comparisons.filter((item) => item.current).length;
  const languages = useMemo(() => [...new Set([...data.comparisons.map((item) => item.language), ...(data.laneAttempts ?? []).map(({ language }) => language)])].sort(), [data.comparisons, data.laneAttempts]);
  const [selection, setSelection] = useState(() => defaultSelection(data));
  const [notice, setNotice] = useState('');
  const [copying, setCopying] = useState(false);
  const [jumpToDetails, setJumpToDetails] = useState(false);
  const comparisonsForLanguage = data.comparisons.filter((item) => item.language === selection.language);
  const eligibleForLanguage = comparisonsForLanguage.filter((item) => item.current && item.status === 'comparable');
  const selectedRecord = comparisonsForLanguage.find((item) => item.key === selection.comparison)
    ?? eligibleForLanguage.find((item) => item.workloadId === selection.workload
      && selection.alternatives.includes(alternativeId(item)))
    ?? eligibleForLanguage.find((item) => item.workloadId === selection.workload)
    ?? eligibleForLanguage[0]
    ?? comparisonsForLanguage[0];
  const cohort = selectedRecord ? comparatorCohort(data, selectedRecord) : [];
  const alternatives = [...new Map(cohort.map((item) => [alternativeId(item), item])).values()];
  const selectedAlternativeIds = selection.alternatives.filter((id) => alternatives.some((item) => alternativeId(item) === id));
  const selectedComparisons = cohort.filter((item) => selectedAlternativeIds.includes(alternativeId(item)));
  const selected = selectedAlternativeIds.length === 0 ? undefined
    : selectedComparisons.find((item) => item.key === selection.comparison) ?? selectedComparisons[0] ?? selectedRecord;
  const workloads = [...new Set((eligibleForLanguage.length ? eligibleForLanguage : comparisonsForLanguage).map((item) => item.workloadId))].sort();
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
      || !selection.alternatives.includes(alternativeId(selected))) return;
    const destination = new URL(localeLink.href, window.location.href);
    for (const key of INITIAL_QUERY_KEYS) destination.searchParams.delete(key);
    destination.searchParams.delete('alternative');
    destination.searchParams.set('language', selection.language);
    destination.searchParams.set('alternatives', selection.alternatives.join(','));
    destination.searchParams.set('workload', selection.workload);
    destination.searchParams.set('comparison', selected.key);
    localeLink.href = destination.toString();
  }, [selection, selected?.key]);

  const chooseLanguage = (language: string) => {
    const next = data.comparisons.find((item) => item.language === language && item.current && item.status === 'comparable' && item.comparisonSetKey)
      ?? data.comparisons.find((item) => item.language === language && item.current && item.status === 'comparable')
      ?? data.comparisons.find((item) => item.language === language && item.current)
      ?? data.comparisons.find((item) => item.language === language);
    const updated = next ? selectionForItem(data, next) : { language, alternatives: [], workload: '', comparison: '' };
    setSelection(updated); updateQuery(updated); setNotice('');
  };
  const toggleAlternative = (alternative: string, checked: boolean) => {
    const alternatives = checked
      ? [...new Set([...selection.alternatives, alternative])]
      : selection.alternatives.filter((id) => id !== alternative);
    const next = cohort.find((item) => alternativeId(item) === selection.alternatives.find((id) => id !== alternative && alternatives.includes(id)))
      ?? cohort.find((item) => alternativeId(item) === alternative);
    const updated = { ...selection, alternatives, comparison: next?.key ?? selection.comparison };
    setSelection(updated); updateQuery(updated); setNotice('');
  };
  const chooseComparison = (item: StudioComparison) => {
    const updated = selectionForItem(data, item, [alternativeId(item)]);
    setSelection(updated); updateQuery(updated); setNotice(''); setJumpToDetails(true);
  };
  const chooseWorkload = (workload: string) => {
    const next = eligibleForLanguage.find((item) => item.workloadId === workload)
      ?? comparisonsForLanguage.find((item) => item.workloadId === workload);
    const updated = next ? selectionForItem(data, next) : { ...selection, workload, alternatives: [], comparison: '' };
    setSelection(updated); updateQuery(updated); setNotice('');
  };

  const copySelection = async () => {
    if (!selected) return;
    setCopying(true);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('language', selection.language);
      url.searchParams.delete('alternative');
      url.searchParams.set('alternatives', selection.alternatives.join(','));
      url.searchParams.set('workload', selection.workload);
      url.searchParams.set('comparison', selected.key);
      await writeCopy(url.toString()); setNotice(t.copied);
    } catch { setNotice(t.copyFailed); }
    finally { setCopying(false); }
  };

  return (
    <div class="bench-studio" data-benchmark-studio>
      <header class="bench-studio__hero">
        <div class="bench-studio__hero-copy">{selected && currentCount > 0 && <a class="bench-studio__eyebrow" href="#bench-coverage-title">{t.eyebrow} ({currentCount}) ↓</a>}<h1>{t.title}</h1>{data.comparisons.length > 0 && <p>{t.intro}</p>}</div>
        <div class="bench-studio__hero-state"><span class="bench-studio__state-label">{t.dataState}</span><strong>{data.status === 'verified' ? (data.generatedAt ? timestamp(data.generatedAt, locale) : t.current) : t.unavailable}</strong></div>
      </header>
      {loadError && <p class="bench-studio__alert" role="alert">{t.loadFailed}</p>}
      {data.comparisons.length > 0 && <section class="bench-studio__selection" aria-label={t.selectedData}>
        <div class="bench-studio__select-field"><label for="bench-language">{t.language}</label><AppSelect id="bench-language" value={selection.language} disabled={!languages.length} onChange={(event) => chooseLanguage((event.currentTarget as HTMLSelectElement).value)}>
          {languages.length ? languages.map((language) => <option value={language} key={language}>{languageLabel(language, locale)}</option>) : <option value="">{t.choose}</option>}
        </AppSelect></div>
        <div class="bench-studio__select-field"><label for="bench-workload">{t.workload}</label><AppSelect id="bench-workload" value={selection.workload} title={selection.workload ? workloadLabel(selection.workload, locale) : t.choose} disabled={!workloads.length} onChange={(event) => chooseWorkload((event.currentTarget as HTMLSelectElement).value)}>
          {workloads.length ? workloads.map((workload) => <option value={workload} key={workload}>{workloadLabel(workload, locale)}</option>) : <option value="">{t.choose}</option>}
        </AppSelect></div>
        {alternatives.length > 0 && <fieldset class="bench-studio__package-field" aria-describedby="bench-package-hint" data-testid="bench-studio-package-selector">
          <legend>{t.packages}</legend><p id="bench-package-hint">{t.packageHint}</p>
          <div class="bench-studio__package-options">{alternatives.map((item) => {
            const id = alternativeId(item);
            return <label class="bench-studio__package-option" key={id}><input type="checkbox" value={id} checked={selectedAlternativeIds.includes(id)} onChange={(event) => toggleAlternative(id, (event.currentTarget as HTMLInputElement).checked)} /><span>{item.right.library} {item.right.version}</span></label>;
          })}</div>
        </fieldset>}
        <div class="bench-studio__share"><AppActionButton type="button" className="bench-studio__button" data-testid="bench-studio-copy-selection" onClick={copySelection} disabled={!selected || copying}>{t.share}</AppActionButton><span aria-live="polite">{notice || t.shareHint}</span></div>
      </section>}

      {!data.comparisons.length ? (
        <section class="bench-studio__empty" aria-live="polite"><span class="bench-studio__empty-mark" aria-hidden="true">∅</span><h2>{t.noData}</h2>
          {data.latestAttempt && <p>{t.latestAttempt}: <strong>{statusCopy(data.latestAttempt.status, t)}</strong> · {timestamp(data.latestAttempt.attemptedAt, locale)}. {t.failureNote}</p>}
        </section>
      ) : !selected ? (
        <>
          <section class="bench-studio__empty" aria-live="polite"><h2>{selection.alternatives.length ? t.noLanguage : t.noPackages}</h2></section>
          {laneAttempt && <aside class={`bench-studio__attempt bench-studio__attempt--${laneAttempt.status}`} aria-live="polite" data-testid="bench-studio-lane-status"><strong>{languageLabel(laneAttempt.language, locale)} · {statusCopy(laneAttempt.status, t)}</strong><span>{timestamp(laneAttempt.attemptedAt, locale)}</span>{laneAttempt.candidateVersion && <span>{t.candidateVersion}: {laneAttempt.candidateVersion}</span>}{laneAttempt.currentVersion && <span>{t.currentVersion}: {laneAttempt.currentVersion}</span>}{laneAttempt.reason && <span>{laneAttempt.reason}</span>}<small>{t.failureNote}</small></aside>}
        </>
      ) : (
        <>
          <section class={`bench-studio__record bench-studio__record--${selected.status}`} data-testid="bench-studio-record-status" data-comparison-key={selected.key} data-workload-id={selected.workloadId} data-profile-id={selected.profileTitle} aria-labelledby="bench-record-title" tabIndex={-1}>
            <div class="bench-studio__section-heading"><div><p class="bench-studio__eyebrow">{selected.current ? t.current : t.historical} · {sourceLabel(selected.left.source, t)}</p><h2 id="bench-record-title">{workloadLabel(selected.workloadId, locale)}</h2></div><span class={`bench-studio__badge bench-studio__badge--${selected.status}`}>{selected.status === 'comparable' ? t.comparable : t.incompatible}</span></div>
            {selected.status === 'incompatible' && <p class="bench-studio__alert">{selected.limitations.join(' · ') || t.incompatible}</p>}
          </section>
          <MetricCards item={selected} locale={locale} t={t} />
          {laneAttempt && <aside class={`bench-studio__attempt bench-studio__attempt--${laneAttempt.status}`} aria-live="polite" data-testid="bench-studio-lane-status"><strong>{languageLabel(laneAttempt.language, locale)} · {statusCopy(laneAttempt.status, t)}</strong><span>{timestamp(laneAttempt.attemptedAt, locale)}</span>{laneAttempt.candidateVersion && <span>{t.candidateVersion}: {laneAttempt.candidateVersion}</span>}{laneAttempt.currentVersion && <span>{t.currentVersion}: {laneAttempt.currentVersion}</span>}{laneAttempt.reason && <span>{laneAttempt.reason}</span>}<small>{t.failureNote}</small></aside>}
          <VisualComparison key={selected.key} visuals={selected.visuals} assetBase={assetBase} t={{ ...t, right: selected.right.library }} />
          <CoverageOverview comparisons={data.comparisons} locale={locale} selectedKey={selected?.key ?? selection.comparison} onSelect={chooseComparison} workloadName={(id) => workloadLabel(id, locale)} languageName={(id) => languageLabel(id, locale)} />
          <Metadata item={selected} assetBase={assetBase} t={t} locale={locale} />
          <MultiComparatorChart items={selectedComparisons} locale={locale} t={t} />
          <PairedChart item={selected} locale={locale} t={t} />
          <SampleTable item={selected} locale={locale} t={t} />
          <section class="bench-studio__reproduction" aria-labelledby="bench-reproduction-title"><h2 id="bench-reproduction-title">{t.reproducibility}</h2><p>{t.commandNote}</p><div><span>{t.verifyCommand}</span><code>bun run benchmarks -- --check</code></div></section>
        </>
      )}
      <NativeCapacityPanel locale={locale} assetBase={assetBase} capacity={data.nativeCapacity} />
    </div>
  );
}
