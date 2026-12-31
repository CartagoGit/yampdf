import { docsHref } from '../../../../libs/app-shell/navigation.service.ts';
import { languageIconHref } from "../../../../libs/app-shell/language-icons.constant.ts";
import { writeCodeToClipboard } from '../../../../libs/app-shell/clipboard.ui.ts';
import { byPair, comparisonMetrics, pairedMedians, pairedMeasurements, formatNumber, median, range, timestamp } from '../data/measurement.service.ts';
import { Fragment, h } from 'preact';
import { AppSelect } from "../../../../libs/app-shell/app-select.component.tsx";
import { AppPanel } from '../../../../libs/app-shell/app-panel.component.tsx';
import { AppActionButton, AppActionLink } from '../../../../libs/app-shell/app-action.component.tsx';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { StudioComparison, StudioData, StudioVisual } from '../data/studio.model.ts';
import { NativeCapacityPanel } from './native-capacity-panel.component.tsx';
import { compareWorkloads, CoverageOverview } from './coverage.component.tsx';
import type { PreviewLinkLocale } from '../../../../libs/capabilities/preview-link-preferences.constant.ts';

type Locale = PreviewLinkLocale;
type Props = { locale: Locale; assetBase: string; data: StudioData; loadError?: boolean };

type Copy = {
  eyebrow: string; title: string; intro: string; emptyIntro: string; dataState: string; loadFailed: string;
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
  chartTitle: string; chartDescription: string; speedTitle: string; chartMetric: string; speedDescription: string; optimizationCandidate: string;
  speedFaster: string; speedSlower: string; speedSimilar: string; noPackages: string; matchedPairs: string;
  reproducibility: string; verifyCommand: string; commandNote: string;
};

const copy: Record<Locale, Copy> = {
  en: {
    eyebrow: 'All comparisons', title: 'PDF benchmarks',
    intro: 'Choose a library and a task to compare time, memory and the resulting PDFs.',
    emptyIntro: 'Each comparison uses the same documents and task for both libraries.',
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
    chartTitle: 'Time per run', chartDescription: 'All runs use the same time scale.', speedTitle: 'Compare packages', chartMetric: 'Metric', speedDescription: 'Bars show paired medians on a shared logarithmic scale, so large differences stay visible. Values and matched-pair counts come from verified measurements.', optimizationCandidate: 'Higher YamPdf medians to investigate: {metrics}.', speedFaster: 'YamPdf is {ratio}× faster than {package}.', speedSlower: 'YamPdf is {ratio}× slower than {package}.', speedSimilar: 'The median wall times are equal.', noPackages: 'Select at least one measured package to show its comparison.', matchedPairs: 'matched pairs', reproducibility: 'Reproducibility', verifyCommand: 'Verify the saved evidence', commandNote: 'Re-measurement requires the exact receipt-bound packages, worker and engine named by this record.',
  },
  es: {
    eyebrow: 'Todas las comparativas', title: 'Rendimiento de PDF',
    intro: 'Elige la biblioteca y la tarea para comparar tiempos, memoria y los PDF resultantes.',
    emptyIntro: 'Cada comparativa usa los mismos documentos y la misma tarea para ambas bibliotecas.',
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
    chartTitle: 'Tiempo por ejecución', chartDescription: 'Todas las ejecuciones usan la misma escala de tiempo.', speedTitle: 'Comparar paquetes', chartMetric: 'Métrica', speedDescription: 'Las barras muestran medianas emparejadas en una escala logarítmica compartida para que se vean las diferencias grandes. Los valores y las parejas medidas proceden de mediciones verificadas.', optimizationCandidate: 'Medianas más altas de YamPdf que conviene revisar: {metrics}.', speedFaster: 'YamPdf es {ratio}× más rápido que {package}.', speedSlower: 'YamPdf es {ratio}× más lento que {package}.', speedSimilar: 'Los tiempos medianos son iguales.', noPackages: 'Selecciona al menos un paquete medido para mostrar la comparación.', matchedPairs: 'parejas medidas', reproducibility: 'Reproducibilidad', verifyCommand: 'Verificar la evidencia guardada', commandNote: 'Para volver a medir se necesitan los paquetes, worker y motor exactos vinculados a los recibos de este registro.',
  },
  fr: {
    eyebrow: 'Toutes les comparaisons', title: 'Performances PDF',
    intro: 'Choisissez une bibliothèque et une tâche pour comparer les durées, la mémoire et les PDF obtenus.',
    emptyIntro: 'Chaque comparaison utilise les mêmes documents et la même tâche pour les deux bibliothèques.',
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
    chartTitle: 'Durée par essai', chartDescription: 'Tous les essais utilisent la même échelle de temps.', speedTitle: 'Comparer les paquets', chartMetric: 'Mesure', speedDescription: 'Les barres montrent les médianes appariées sur une échelle logarithmique commune, afin de rendre visibles les grands écarts. Valeurs et nombres de paires proviennent des mesures vérifiées.', optimizationCandidate: 'Médianes plus élevées de YamPdf à examiner : {metrics}.', speedFaster: 'YamPdf est {ratio}× plus rapide que {package}.', speedSlower: 'YamPdf est {ratio}× plus lent que {package}.', speedSimilar: 'Les durées médianes sont identiques.', noPackages: 'Sélectionnez au moins un paquet mesuré pour afficher sa comparaison.', matchedPairs: 'paires mesurées', reproducibility: 'Reproductibilité', verifyCommand: 'Vérifier les preuves enregistrées', commandNote: 'Une nouvelle mesure exige les paquets, le worker et le moteur exacts liés aux reçus de cet enregistrement.',
  },
  pt: {
    eyebrow: 'Todas as comparações', title: 'Desempenho de PDF',
    intro: 'Escolha uma biblioteca e uma tarefa para comparar tempos, memória e os PDF gerados.',
    emptyIntro: 'Cada comparação usa os mesmos documentos e a mesma tarefa para as duas bibliotecas.',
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
    chartTitle: 'Tempo por execução', chartDescription: 'Todas as execuções usam a mesma escala de tempo.', speedTitle: 'Comparar pacotes', chartMetric: 'Métrica', speedDescription: 'As barras mostram medianas pareadas numa escala logarítmica compartilhada para manter diferenças grandes visíveis. Valores e quantidades de pares vêm das medições verificadas.', optimizationCandidate: 'Medianas superiores do YamPdf a investigar: {metrics}.', speedFaster: 'YamPdf é {ratio}× mais rápido que {package}.', speedSlower: 'YamPdf é {ratio}× mais lento que {package}.', speedSimilar: 'Os tempos medianos são iguais.', noPackages: 'Selecione pelo menos um pacote medido para mostrar a comparação.', matchedPairs: 'pares medidos', reproducibility: 'Reprodutibilidade', verifyCommand: 'Verificar as evidências guardadas', commandNote: 'Uma nova medição exige os pacotes, o worker e o motor exatos associados aos comprovativos deste registo.',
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
  if (language === 'java') return 'Java';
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
    'render-preview-resume': { en: 'Preview · Operations coordinator résumé', es: 'Preview · Currículum de coordinación de operaciones', fr: 'Preview · CV de coordination des opérations', pt: 'Preview · Currículo de coordenação de operações' },
    'render-preview-invoice': { en: 'Preview · Folio & Fold invoice', es: 'Preview · Factura de Folio & Fold', fr: 'Preview · Facture Folio & Fold', pt: 'Preview · Fatura da Folio & Fold' },
    'render-preview-certificate': { en: 'Preview · Botanical art certificate', es: 'Preview · Certificado de arte botánico', fr: 'Preview · Certificat d’art botanique', pt: 'Preview · Certificado de arte botânica' },
    'render-preview-event-ticket': { en: 'Preview · Photo festival ticket', es: 'Preview · Entrada al festival de fotografía', fr: 'Preview · Billet du festival photo', pt: 'Preview · Bilhete do festival de fotografia' },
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

function metricSummary(values: number[], locale: Locale, unit: 'ms' | 'bytes', t: Copy): { value: number | null; median: string; range: string } {
  const center = median(values);
  const bounds = range(values);
  return {
    value: center,
    median: center === null ? t.notReported : formatNumber(center, locale, unit),
    range: bounds ? `${formatNumber(bounds[0], locale, unit)}–${formatNumber(bounds[1], locale, unit)}` : t.notReported,
  };
}

function metricLabels(t: Copy) {
  return { wallMs: t.wall, cpuMs: t.cpuTime, peakProcessTreeBytes: t.memory, scratchBytes: t.scratch, outputBytes: t.output };
}

function sampleMetrics(item: StudioComparison, t: Copy) {
  const labels = metricLabels(t);
  const metrics = comparisonMetrics.map(metric => ({ ...metric, label: labels[metric.key] }));
  const measured = metrics.filter(({ key }) =>
    [item.left, item.right].some(({ observations }) => observations.some((sample) => Number.isFinite(sample[key]))));
  return { measured, missing: metrics.filter((metric) => !measured.includes(metric)) };
}

function MetricCards({ item, locale, t }: { item: StudioComparison; locale: Locale; t: Copy }) {
  const whole = new Intl.NumberFormat(locale);
  const { measured: metrics } = sampleMetrics(item, t);
  return (
    <AppPanel as="section" className="bench-studio__metrics" aria-labelledby="bench-metrics-title">
      <div class="bench-studio__section-heading">
        <div><p class="bench-studio__eyebrow">{t.selectedData}</p><h2 id="bench-metrics-title">{t.records}: {whole.format(item.left.observations.length)} / {whole.format(item.right.observations.length)}</h2></div>
      </div>
      <div class="bench-studio__metric-grid">
        {metrics.map((metric) => {
          const pairs = pairedMeasurements(item, metric.key);
          const left = metricSummary(pairs.left, locale, metric.unit, t);
          const right = metricSummary(pairs.right, locale, metric.unit, t);
          const maximum = Math.max(left.value ?? 0, right.value ?? 0);
          const showScale = item.status === 'comparable' && left.value !== null && right.value !== null && maximum > 0;
          return (
            <AppPanel as="article" className="bench-studio__metric-card" key={metric.key}>
              <h3>{metric.label}<small>{t.median} · n = {whole.format(pairs.count)}</small></h3>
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

function logarithmicBarWidth(value: number, maximum: number): number {
  if (value <= 0 || maximum <= 0) return 0;
  return 100 * Math.log1p(value) / Math.log1p(maximum);
}

function MultiComparatorChart({ items, locale, t }: { items: readonly StudioComparison[]; locale: Locale; t: Copy }) {
  const [requested, setRequested] = useState<typeof comparisonMetrics[number]['key']>('wallMs');
  const labels = metricLabels(t);
  const rows = items.filter(item => item.status === 'comparable').map(item => ({ item, medians: pairedMedians(item) }));
  const options = comparisonMetrics.filter(({ key }) =>
    rows.some(({ medians }) => medians.some(metric => metric.key === key && metric.count > 0)));
  const selected = options.find(metric => metric.key === requested) ?? options[0];
  if (!selected) return null;
  const comparisons = rows.map(row => ({ ...row, value: row.medians.find(metric => metric.key === selected.key)! }));
  const maximum = Math.max(...comparisons.flatMap(({ value }) => [value.left ?? 0, value.right ?? 0]));
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  return (
    <figure class="bench-studio__speed-chart" data-testid="bench-studio-multi-comparator-chart" data-scale="logarithmic" aria-labelledby="bench-speed-title">
      <figcaption>
        <div class="bench-studio__section-heading">
          <h2 id="bench-speed-title">{t.speedTitle}</h2>
          <label>{t.chartMetric}
            <AppSelect data-testid="bench-chart-metric" value={selected.key} onChange={event => {
              const next = options.find(metric => metric.key === event.currentTarget.value);
              if (next) setRequested(next.key);
            }}>
              {options.map(({ key }) => <option key={key} value={key}>{labels[key]}</option>)}
            </AppSelect>
          </label>
        </div>
        <p>{t.speedDescription}</p>
      </figcaption>
      <ol class="bench-studio__speed-list" aria-live="polite">
        {comparisons.map(({ item, value, medians }) => {
          const { left, right, count, unit } = value;
          const higherMetrics = medians.flatMap(({ gap, key, unit }) =>
            gap === null ? [] : [`${labels[key]} +${formatNumber(gap, locale, unit)}`]);
          const speedText = selected.key === 'wallMs' && left !== null && right !== null && left > 0 && right > 0
            ? (left === right ? t.speedSimilar : (left > right ? t.speedSlower : t.speedFaster)
              .replace('{ratio}', number.format(Math.max(left, right) / Math.min(left, right)))
              .replace('{package}', `${item.right.library} ${item.right.version}`))
            : null;
          return <li class="bench-studio__speed-item" key={item.key} data-comparator-id={item.right.library}>
            <header><h3>{item.right.library} <span>{item.right.version}</span></h3><span>{count ? `${number.format(count)} ${t.matchedPairs}` : t.notReported}</span></header>
            {left !== null && right !== null && <div class="bench-studio__speed-bars" aria-label={labels[selected.key]} role="group">
              {([{ label: item.left.library, value: left, tone: 'baseline' }, { label: item.right.library, value: right, tone: 'alternative' }] as const).map(({ label, value, tone }) => (
                <div class="bench-studio__speed-bar-row" key={tone}>
                  <span>{label}</span><div class="bench-studio__speed-track" aria-hidden="true"><i class={`bench-studio__speed-fill bench-studio__speed-fill--${tone}`} style={{ width: `${logarithmicBarWidth(value, maximum)}%` }} /></div>
                  <strong>{formatNumber(value, locale, unit)}</strong>
                </div>
              ))}
            </div>}
            {speedText && <p class="bench-studio__speed-ratio">{speedText}</p>}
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
  const { measured: cols, missing } = sampleMetrics(item, t);
  return (
    <section class="bench-studio__samples" aria-labelledby="bench-samples-title">
      <h2 id="bench-samples-title">{t.pairTable}</h2>
      <div class="bench-studio__table-scroll" role="region" tabIndex={0} aria-label={t.pairTable}>
        <table role="table">
          <caption>
            {t.pairCaption}
            {missing.length > 0 && <span>{t.notReported} · {missing.map(({ label }) => label).join(', ')}</span>}
          </caption>
          <thead role="rowgroup"><tr role="row">
            <th role="columnheader" scope="col">{t.sample}</th>
            {cols.map(({ key, label }) => <th key={key} role="columnheader" scope="col">{label}</th>)}
          </tr></thead>
          <tbody role="rowgroup">{pairs.map((pair) => (
            <tr role="row" key={pair}>
              <th role="rowheader" scope="row">
                <span>{t.sample} {whole.format(pair)}</span>
                <span>{item.left.library}</span>
                <span>{item.right.library}</span>
              </th>
              {cols.map(({ key, label, unit }) => (
                <td role="cell" key={key}>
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

export function initialSelection(data: StudioData, actual: Partial<Selection> = selectionFromUrl()): Selection {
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
  if (!candidates.length && requestedLanguage && data.laneAttempts?.some(({ language }) => language === requestedLanguage)) {
    return { language: requestedLanguage, alternatives: [], workload: '', comparison: '' };
  }
  const requestedAlternatives = actual.alternatives;
  const preferred = candidates.find((item) => item.key === actual.comparison)
    ?? candidates.find((item) => item.workloadId === actual.workload && (!requestedAlternatives?.length || requestedAlternatives.includes(alternativeId(item))))
    ?? candidates.find((item) => item.current) ?? candidates[0] ?? defaultItem;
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

function StudioChoice({ id, label, value, values, placeholder, describe, onSelect, icon }: {
  id: string; label: string; value: string; values: string[]; placeholder: string;
  describe: (value: string) => string; onSelect: (value: string) => void; icon?: string | null;
}) {
  const selected = values.includes(value) ? describe(value) : placeholder;
  return (
    <div class="bench-studio__select-field">
      <label for={id}>{icon && <img data-language-icon={value} src={icon} width="20" height="20" alt="" />}{label}</label>
      <div class="bench-studio__choice">
        <AppSelect id={id} value={value} title={selected} disabled={!values.length}
          onChange={event => onSelect(event.currentTarget.value)}>
          {values.length ? values.map(item => <option value={item} key={item}>{describe(item)}</option>)
            : <option value="">{placeholder}</option>}
        </AppSelect>
        {/* Native selects cannot wrap long task names. Keep the picker and its keyboard behavior. */}
        <span class="app-select" aria-hidden="true">{selected}</span>
      </div>
    </div>
  );
}

export function StudioView({ locale, assetBase, data, loadError = false }: Props) {
  const t = copy[locale];
  const currentCount = data.comparisons.filter((item) => item.current).length;
  const languages = useMemo(() => [...new Set([...data.comparisons.map((item) => item.language), ...(data.laneAttempts ?? []).map(({ language }) => language)])].sort(), [data.comparisons, data.laneAttempts]);
  const [selection, setSelection] = useState(() => defaultSelection(data));
  const rootPath = assetBase.match(/^([/](?:[a-z0-9_-]+[/])*)assets[/]benchmarks[/]/i)?.[1];
  const icon = rootPath && languageIconHref(rootPath, selection.language);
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
  const workloads = [...new Set((eligibleForLanguage.length ? eligibleForLanguage : comparisonsForLanguage).map((item) => item.workloadId))].sort(compareWorkloads);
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
      await writeCodeToClipboard(url.toString()); setNotice(t.copied);
    } catch { setNotice(t.copyFailed); }
    finally { setCopying(false); }
  };

  return (
    <div class="bench-studio" data-benchmark-studio>
      <header class="bench-studio__hero">
        <div class="bench-studio__hero-copy">
          <h1>{t.title}</h1>
          <p>{data.comparisons.length ? t.intro : t.emptyIntro}</p>
        </div>
        <div class="bench-studio__hero-state">
          <span>{t.dataState} <strong>{data.status === 'verified' ? (data.generatedAt ? timestamp(data.generatedAt, locale) : t.current) : t.unavailable}</strong></span>
          {selected && currentCount > 0 && <a href="#bench-coverage-title">{t.eyebrow} ({currentCount}) ↓</a>}
        </div>
      </header>
      {loadError && <p class="bench-studio__alert" role="alert">{t.loadFailed}</p>}
      {data.comparisons.length > 0 && <section class="bench-studio__selection" aria-label={t.selectedData}>
        <StudioChoice id="bench-language" label={t.language} value={selection.language} values={languages}
          icon={icon} placeholder={t.choose} describe={value => languageLabel(value, locale)} onSelect={chooseLanguage} />
        <StudioChoice id="bench-workload" label={t.workload} value={selection.workload} values={workloads}
          placeholder={t.choose} describe={value => workloadLabel(value, locale)} onSelect={chooseWorkload} />
        {alternatives.length > 0 && <fieldset class="bench-studio__package-field" aria-describedby="bench-package-hint" data-testid="bench-studio-package-selector">
          <legend>{t.packages}</legend><p id="bench-package-hint">{t.packageHint}</p>
          <div class="bench-studio__package-options">{alternatives.map((item) => {
            const id = alternativeId(item);
            return <label class="bench-studio__package-option" key={id}><input type="checkbox" value={id} checked={selectedAlternativeIds.includes(id)} onChange={(event) => toggleAlternative(id, (event.currentTarget as HTMLInputElement).checked)} /><span>{item.right.library} {item.right.version}</span></label>;
          })}</div>
        </fieldset>}
        <div class="bench-studio__share"><AppActionButton type="button" className="bench-studio__button" data-testid="bench-studio-copy-selection" onClick={copySelection} disabled={!selected || copying}>{t.share}</AppActionButton><span role={notice ? "status" : undefined} aria-live="polite">{notice || t.shareHint}</span></div>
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
            {rootPath && selected.workloadId.startsWith('render-preview-') &&
              <AppActionLink href={docsHref(rootPath, selected.workloadId === 'render-preview-resume' ? 'en' : locale, 'preview') + '?template=' + encodeURIComponent(selected.workloadId.slice('render-preview-'.length))}>
                {{ en: 'Open the template in Preview', es: 'Abrir la plantilla en Preview', fr: 'Ouvrir le modèle dans Preview', pt: 'Abrir o modelo no Preview' }[locale]}
              </AppActionLink>}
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
          <section class="bench-studio__reproduction" aria-labelledby="bench-reproduction-title"><h2 id="bench-reproduction-title">{t.reproducibility}</h2><p>{t.commandNote}</p><div><span>{t.verifyCommand}</span><div data-code-language="shell" data-code-label={t.verifyCommand}><code>bun run benchmarks -- --check</code></div></div></section>
        </>
      )}
      <NativeCapacityPanel locale={locale} assetBase={assetBase} capacity={data.nativeCapacity} />
    </div>
  );
}
