export const PREVIEW_LINK_LOCALES = ["en", "es"] as const;
export const PREVIEW_LINK_THEMES = ["brand", "light", "dark", "forest"] as const;

export type PreviewLinkLocale = (typeof PREVIEW_LINK_LOCALES)[number];
export type PreviewLinkTheme = (typeof PREVIEW_LINK_THEMES)[number];
