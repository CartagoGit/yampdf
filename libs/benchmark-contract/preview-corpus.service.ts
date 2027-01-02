import { browserPageSize } from '../../apps/preview/src/browser/browser-preview.model.ts';
import { mediaAssetUrl, resolveMediaSourceReferences, type MediaAsset } from '../../apps/preview/src/client/media.ui.ts';
import { resolveBuiltinTemplateEntry } from '../../apps/preview/src/client/template-gallery.registry.ts';
import type { PreviewDocumentId } from './workload.registry.ts';

/** Use the gallery's authored English copy, intrinsic paper and original embedded images. */
export function previewBenchmarkDocument(document: PreviewDocumentId, index: number) {
	if (index !== 0) throw new RangeError('Benchmark corpus index is out of range');
	const template = resolveBuiltinTemplateEntry(document.slice('preview-'.length))?.record;
	if (!template || template.styleType !== 'css') throw new Error(`Invalid CSS gallery benchmark: ${document}`);
	const assets: MediaAsset[] = JSON.parse(template.mediaArchive ?? '{"assets":[]}').assets;
	for (const match of (template.html + template.css).matchAll(/asset:([a-zA-Z0-9_-]+)/gu)) {
		if (!mediaAssetUrl(assets, match[1]!)) throw new Error(`Missing benchmark image: ${match[1]}`);
	}
	const html = resolveMediaSourceReferences(template.html, assets);
	const [widthMm, heightMm] = browserPageSize(template.size, template.css);
	// The paired renderer contract uses CSS page size. Preserve the authored cascade after the page defaults.
	const css = `@page {size:${widthMm}mm ${heightMm}mm;margin:0}\n${resolveMediaSourceReferences(template.css, assets)}`;
	return { html, css, widthMm, heightMm };
}

/** Both renderers must reproduce each text node in the canonical printable content. */
export function previewBenchmarkText(document: PreviewDocumentId, index: number) {
	const { html } = previewBenchmarkDocument(document, index);
	const expected: string[] = [];
	new HTMLRewriter().on('main', {
		text(chunk) {
			const text = chunk.text.trim().replace(/\s+/gu, ' ').replaceAll('&amp;', '&');
			if (text) expected.push(text);
		},
	}).transform(html);
	if (!expected.length) throw new Error(`Missing printable text: ${document}`);
	return expected;
}
