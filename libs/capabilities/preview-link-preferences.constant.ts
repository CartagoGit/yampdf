export const PREVIEW_LINK_LOCALES = ["en", "es", "fr", "pt"] as const;
export const PREVIEW_LINK_THEMES = ["brand", "light", "dark", "forest", "paper", "iris"] as const;

export type PreviewLinkLocale = (typeof PREVIEW_LINK_LOCALES)[number];
export type PreviewLinkTheme = (typeof PREVIEW_LINK_THEMES)[number];

export const LOCALE_LABELS = {
  en: "English",
  es: "Español",
  fr: "Français",
  pt: "Português",
} as const satisfies Record<PreviewLinkLocale, string>;

/** Browser language tags may include a region. URL preferences are validated strictly. */
export function resolveAppLocale(value: string): PreviewLinkLocale {
  const language = value.split("-", 1)[0]?.toLowerCase();
  return PREVIEW_LINK_LOCALES.find((locale) => locale === language) ?? "en";
}
