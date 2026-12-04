// YamPdf preview — real formatting via Prettier standalone (bundled by
// Bun.build; no CDN, no runtime install). Reuses the industry formatter
// instead of hand-rolling indentation (owner request: "indent HTML" button).
import * as prettier from 'prettier/standalone';
import htmlPlugin from 'prettier/plugins/html';
import cssPlugin from 'prettier/plugins/postcss';
import estreePlugin from 'prettier/plugins/estree';

export async function formatHtml(src: string): Promise<string> {
	return prettier.format(src, {
		parser: 'html',
		plugins: [htmlPlugin, estreePlugin],
		printWidth: 80,
		tabWidth: 2,
		htmlWhitespaceSensitivity: 'ignore',
	});
}

export async function formatCss(src: string): Promise<string> {
	return prettier.format(src, {
		parser: 'css',
		plugins: [cssPlugin],
		printWidth: 80,
		tabWidth: 2,
	});
}