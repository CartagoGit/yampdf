import { join } from 'node:path';
import { compileAsync } from 'sass';
import { galleryMediaPlugin } from './gallery-media.plugin.ts';

/** The local server and static Pages ship the same Preact entry, chunks and SCSS. */
export async function buildPreviewClient(clientSource: string) {
	const bundle = await Bun.build({
		entrypoints: [join(clientSource, 'app.ui.tsx')],
		metafile: true,
		plugins: [galleryMediaPlugin()],
		target: 'browser',
		format: 'esm',
		splitting: true,
		naming: { entry: 'app.js', chunk: 'preview-chunks/[name]-[hash].[ext]' },
		jsx: {
			factory: 'h',
			fragment: 'Fragment',
			runtime: 'automatic',
			importSource: 'preact',
		},
		minify: true,
	});
	if (!bundle.success) throw new Error(`UI build failed: ${bundle.logs.join('; ')}`);
	const style = await compileAsync(join(clientSource, 'styles/style.scss'), { style: 'compressed' });
	return { bundle, style };
}
