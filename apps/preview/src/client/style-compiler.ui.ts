import type { StyleLanguage } from './examples.ui.ts';

export interface PreviewStyleSpec {
	type: Exclude<StyleLanguage, 'less'>;
	content: string;
}

export async function compilePreviewStyle(type: StyleLanguage, content: string): Promise<PreviewStyleSpec> {
	if (type !== 'less') return { type, content };
	const { compileLess } = await import('./less-compiler.ui.ts');
	return { type: 'css', content: await compileLess(content) };
}
