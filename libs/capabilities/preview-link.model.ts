import type { CompiledCapabilityCatalog } from "./capability.model.ts";
import { buildSdkOperationExample } from "./sdk-operation-examples.service.ts";

export const PREVIEW_LINK_LOCALES = ["en", "es"] as const;
export const PREVIEW_LINK_THEMES = ["brand", "light", "dark"] as const;

export type PreviewLinkLocale = (typeof PREVIEW_LINK_LOCALES)[number];
export type PreviewLinkTheme = (typeof PREVIEW_LINK_THEMES)[number];

export interface PreviewLinkSelection {
  locale: PreviewLinkLocale;
  operation: string;
  language: string;
  theme: PreviewLinkTheme;
  example: string;
}

const LINK_FIELDS = ["locale", "operation", "language", "theme", "example"] as const;
const PUBLIC_ID = /^[a-z][a-z0-9-]*$/u;

function isStringChoice<T extends string>(value: string, choices: readonly T[]): value is T {
  return choices.includes(value as T);
}

function supportsSelection(
  selection: PreviewLinkSelection,
  catalog: CompiledCapabilityCatalog,
): boolean {
  if (!isStringChoice(selection.locale, PREVIEW_LINK_LOCALES)
    || !isStringChoice(selection.theme, PREVIEW_LINK_THEMES)
    || !PUBLIC_ID.test(selection.operation)
    || !PUBLIC_ID.test(selection.language)
    || !PUBLIC_ID.test(selection.example)) return false;

  const operation = catalog.operations.find((candidate) => candidate.id === selection.operation);
  const language = catalog.languages.find((candidate) => candidate.id === selection.language);
  return operation !== undefined
    && operation.available !== false
    && operation.examples.some((candidate) => candidate.id === selection.example)
    && language !== undefined
    && language.operations[selection.operation] !== undefined
    && buildSdkOperationExample(catalog, selection.language, selection.operation) !== null;
}

/** Return an encoded query only when every value belongs to the compiled public catalog. */
export function createPreviewLinkQuery(
  selection: PreviewLinkSelection,
  catalog: CompiledCapabilityCatalog,
): string | null {
  if (!supportsSelection(selection, catalog)) return null;
  const query = new URLSearchParams();
  for (const field of LINK_FIELDS) query.set(field, selection[field]);
  return `?${query.toString()}`;
}

/** Parse a complete deep-link query; duplicates, extra fields and non-catalog IDs fail closed. */
export function parsePreviewLinkQuery(
  search: string,
  catalog: CompiledCapabilityCatalog,
): PreviewLinkSelection | null {
  const params = new URLSearchParams(search);
  const keys = [...params.keys()];
  if (keys.length !== LINK_FIELDS.length
    || LINK_FIELDS.some((field) => keys.filter((key) => key === field).length !== 1)
    || keys.some((key) => !LINK_FIELDS.includes(key as (typeof LINK_FIELDS)[number]))) return null;

  const selection = Object.fromEntries(LINK_FIELDS.map((field) => [field, params.get(field)])) as Record<typeof LINK_FIELDS[number], string | null>;
  if (LINK_FIELDS.some((field) => selection[field] === null)) return null;
  const complete = selection as PreviewLinkSelection;
  return supportsSelection(complete, catalog) ? complete : null;
}
