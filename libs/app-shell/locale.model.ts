export const SUPPORTED_LOCALES = ['en', 'es'] as const;
export type AppLocale = (typeof SUPPORTED_LOCALES)[number];

export function normalizeLocale(value: string | undefined): AppLocale {
	return value?.toLowerCase().startsWith('es') ? 'es' : 'en';
}
