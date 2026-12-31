import dataVariantsRegistry from '../../templates/data-variants.registry.json';
import type { ProjectionBaseDocument, ProjectionDocument } from './projection-adapter.ui.ts';

interface DataVariantRegistry {
	projection: string;
}

const trustedRegistry = dataVariantsRegistry as DataVariantRegistry;

export const TRUSTED_DATA_VARIANT_PROJECTION = trustedRegistry.projection;

export function supportsTrustedDataVariantProjection(runtime: string, callback: string): boolean {
	return (runtime === 'web-js' || runtime === 'web-ts') && callback === TRUSTED_DATA_VARIANT_PROJECTION;
}

function escapeText(value: string): string {
	return value.replace(/[&<>"']/gu, (character) => ({
		'&': '&amp;',
		'<': '&lt;',
		'>': '&gt;',
		'"': '&quot;',
		"'": '&#39;',
	})[character]!);
}

function ownString(item: unknown, key: string): string | null {
	if (!item || typeof item !== 'object' || !Object.hasOwn(item, key)) return null;
	const value = (item as Record<string, unknown>)[key];
	return typeof value === 'string' ? value : null;
}

/**
 * Static, bundled implementation of the data-variant registry projection.
 * Keep its behavior aligned with `templates/data-variants.registry.json`.
 * User-authored callback text is never compiled or executed here.
 */
export function projectTrustedDataVariantRow(item: unknown, baseDocument: ProjectionBaseDocument): ProjectionDocument {
	const source = typeof baseDocument.html === 'string' ? baseDocument.html : '';
	const itemRecord = item && typeof item === 'object' ? item as Record<string, unknown> : null;
	if (source.includes('data-yampdf-resume="true"') && (itemRecord?.language === 'en' || itemRecord?.language === 'es')) {
		const language = itemRecord.language;
		const localized = source
			.replace(/(<html lang=")(?:en|es)(">)/u, (_match, start: string, end: string) => start + language + end)
			.replace(/(<main lang=")(?:en|es)(" data-yampdf-resume="true">)/u, (_match, start: string, end: string) => start + language + end)
			.replace(/(<p data-resume-field="contact">)(?:<a href="mailto:[^"]*">[^<]*<\/a>|[^<]*)(<\/p>)/u, (original, start: string, end: string) => {
				const contact = ownString(item, 'contact');
				if (contact === null) return original;
				const text = escapeText(contact);
				const email = /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/iu.test(contact)
					? encodeURIComponent(contact).replace('%40', '@')
					: null;
				return start + (email === null ? text : '<a href="mailto:' + email + '">' + text + '</a>') + end;
			})
			.replace(/(<(?:title|h[1-3]|p|li) data-resume-field="([a-z][a-zA-Z]*)">)[^<]*(<\/(?:title|h[1-3]|p|li)>)/gu, (original, start: string, field: string, end: string) => {
				const value = ownString(item, field);
				return value === null ? original : start + escapeText(value) + end;
			});
		return itemRecord.size === undefined ? { html: localized } : { html: localized, size: itemRecord.size as string | [string, string] };
	}

	const documentHtml = source.replace(/(<span data-print-field="([a-z][a-zA-Z]*)">)[^<]*(<\/span>)/gu, (original, start: string, field: string, end: string) => {
		const value = ownString(item, field);
		return value === null ? original : start + escapeText(value) + end;
	});
	const copy = ownString(item, 'copy');
	const html = copy === null
		? documentHtml
		: documentHtml.replace(/(<span data-copy="true">)[^<]*(<\/span>)/u, (_match, start: string, end: string) => start + escapeText(copy) + end);
	return itemRecord?.size === undefined ? { html } : { html, size: itemRecord.size as string | [string, string] };
}
