import type { StyleLanguage } from './examples.ui.ts';

export interface PreviewStyleSpec {
	type: Exclude<StyleLanguage, 'less'>;
	content: string;
}

export async function compilePreviewStyle(type: StyleLanguage, content: string): Promise<PreviewStyleSpec> {
	if (type !== 'less') return { type, content };
	if (/@import\s+(?:url\()?['"]?(?:https?:|\/\/)/i.test(content)) {
		throw new Error('Remote Less imports are not allowed in the local preview');
	}
	const { default: less } = await import('less');
	const output = await less.render(content, {
		filename: 'preview.less',
		javascriptEnabled: false,
		compress: false,
	});
	return { type: 'css', content: output.css };
}
