// YamPdf preview — real formatting via Prettier standalone (bundled by
// Bun.build; no CDN, no runtime install). Reuses the industry formatter
// instead of hand-rolling indentation (owner request: "indent HTML" button).
import type { StyleLanguage } from './examples.ui.ts';

export async function formatHtml(src: string): Promise<string> {
	const [prettier, { default: htmlPlugin }, { default: estreePlugin }] = await Promise.all([
		import('prettier/standalone'),
		import('prettier/plugins/html'),
		import('prettier/plugins/estree'),
	]);
	return prettier.format(src, {
		parser: 'html',
		plugins: [htmlPlugin, estreePlugin],
		printWidth: 80,
		tabWidth: 2,
		htmlWhitespaceSensitivity: 'ignore',
	});
}

export async function formatCss(src: string): Promise<string> {
	return formatStyle(src, 'css');
}

export async function formatStyle(src: string, language: StyleLanguage): Promise<string> {
	if (language === 'sass') return src;
	const [prettier, { default: cssPlugin }] = await Promise.all([
		import('prettier/standalone'),
		import('prettier/plugins/postcss'),
	]);
	const parser = language === 'less' ? 'less' : language === 'scss' ? 'scss' : 'css';
	return prettier.format(src, {
		parser,
		plugins: [cssPlugin],
		printWidth: 80,
		tabWidth: 2,
	});
}

// Only for Prettier-formatted, bundled stylesheets. Every such template is
// compiled in both syntaxes in the editor suite. Never rewrite custom code.
export function templateSass(formattedCss: string): string {
	return formattedCss.replace(/([^;{}\n])\n[ \t]+/gu, '$1 ')
		.split('\n')
		.filter(line => line.trim() !== '}')
		.map(line => line.replace(/( \{|;)$/u, ''))
		.join('\n');
}
