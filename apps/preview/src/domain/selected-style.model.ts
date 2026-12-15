export type SelectedStyleLanguage = 'css' | 'scss' | 'sass' | 'less';

export interface SelectedStyleSource {
	readonly language: SelectedStyleLanguage;
	readonly content: string;
}

export function selectedStyleSourceFromUnknown(value: unknown): SelectedStyleSource | null {
	if (value === undefined || value === null) return null;
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const candidate = value as Record<string, unknown>;
	if (Object.keys(candidate).length !== 2
		|| !['css', 'scss', 'sass', 'less'].includes(String(candidate.language))
		|| typeof candidate.content !== 'string') return null;
	return Object.freeze({ language: candidate.language as SelectedStyleLanguage, content: candidate.content });
}
