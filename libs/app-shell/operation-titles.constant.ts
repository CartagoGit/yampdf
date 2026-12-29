import type { PreviewLinkLocale } from "../capabilities/preview-link-preferences.constant.ts";

// English operation and example titles come from the compiled capability catalog.
export const playgroundTitlesEs: Readonly<Record<string, string>> = {
  render: "Generar un PDF",
  "render-label": "Etiqueta imprimible",
  renderBatch: "Generar un PDF por lotes",
  "batch-documents": "Combinar documentos distintos en un PDF",
  repeat: "Repetir un documento",
  "repeat-count": "Crear varias copias de un documento",
  merge: "Unir PDF",
  "merge-documents": "Combinar documentos en orden",
  mergeFiles: "Unir archivos PDF",
  "merge-files": "Guardar los archivos unidos",
  split: "Dividir un PDF",
  "split-ranges": "Extraer rangos de páginas",
  arrangePages: "Reordenar páginas PDF",
  "arrange-pages": "Elegir y reordenar páginas",
  verifySignatures: "Verificar firmas de PDF",
  signPdf: "Firmar una revisión del PDF",
  inspect: "Inspeccionar la estructura del PDF",
  "inspect-pages": "Consultar las medidas de página",
  compose: "Componer páginas PDF",
  "compose-sheet": "Distribuir páginas en una hoja",
  save: "Guardar un PDF de forma atómica",
  "save-output": "Guardar el archivo generado",
};

export const playgroundTitlesFr: Readonly<Record<string, string>> = {
  render: "Générer un PDF",
  "render-label": "Étiquette imprimable",
  renderBatch: "Générer des PDF par lots",
  "batch-documents": "Combiner des documents différents dans un PDF",
  repeat: "Répéter un document",
  "repeat-count": "Créer plusieurs copies d'un document",
  merge: "Fusionner des PDF",
  "merge-documents": "Combiner des documents dans l'ordre",
  mergeFiles: "Fusionner des fichiers PDF",
  "merge-files": "Enregistrer les fichiers fusionnés",
  split: "Scinder un PDF",
  "split-ranges": "Extraire des plages de pages",
  arrangePages: "Réorganiser des pages PDF",
  "arrange-pages": "Choisir et réorganiser des pages",
  verifySignatures: "Vérifier les signatures PDF",
  signPdf: "Signer une révision du PDF",
  inspect: "Inspecter la structure du PDF",
  "inspect-pages": "Consulter les dimensions des pages",
  compose: "Composer des pages PDF",
  "compose-sheet": "Disposer les pages sur une feuille",
  save: "Enregistrer un PDF de façon atomique",
  "save-output": "Enregistrer le fichier généré",
};

export const playgroundTitlesPt: Readonly<Record<string, string>> = {
  render: "Gerar um PDF",
  "render-label": "Etiqueta pronta para imprimir",
  renderBatch: "Gerar PDFs em lote",
  "batch-documents": "Combinar documentos diferentes num PDF",
  repeat: "Repetir um documento",
  "repeat-count": "Criar várias cópias de um documento",
  merge: "Unir PDFs",
  "merge-documents": "Combinar documentos por ordem",
  mergeFiles: "Unir ficheiros PDF",
  "merge-files": "Guardar os ficheiros unidos",
  split: "Dividir um PDF",
  "split-ranges": "Extrair intervalos de páginas",
  arrangePages: "Reordenar páginas PDF",
  "arrange-pages": "Escolher e reordenar páginas",
  verifySignatures: "Verificar assinaturas do PDF",
  signPdf: "Assinar uma revisão do PDF",
  inspect: "Inspecionar a estrutura do PDF",
  "inspect-pages": "Consultar as dimensões das páginas",
  compose: "Compor páginas PDF",
  "compose-sheet": "Dispor páginas numa folha",
  save: "Guardar um PDF de forma atómica",
  "save-output": "Guardar o ficheiro gerado",
};

const translatedTitles = {
  es: playgroundTitlesEs,
  fr: playgroundTitlesFr,
  pt: playgroundTitlesPt,
} as const;

export function operationTitle(locale: PreviewLinkLocale, id: string, fallback: string): string {
  if (locale === "en") return fallback;
  const titles = translatedTitles[locale];
  return Object.hasOwn(titles, id) ? titles[id]! : fallback;
}

const operationGroups: Record<string, Record<PreviewLinkLocale, string>> = {
  generate: { en: "Generate", es: "Generar", fr: "Générer", pt: "Gerar" },
  pdf: { en: "PDF", es: "PDF", fr: "PDF", pt: "PDF" },
  sign: { en: "Sign", es: "Firmar", fr: "Signer", pt: "Assinar" },
  inspect: { en: "Inspect", es: "Inspeccionar", fr: "Inspecter", pt: "Inspecionar" },
  save: { en: "Save", es: "Guardar", fr: "Enregistrer", pt: "Guardar" },
};

export function operationGroupTitle(locale: PreviewLinkLocale, group: string): string {
  return operationGroups[group]?.[locale] ?? group;
}
