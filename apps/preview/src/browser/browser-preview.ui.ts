import type { PageSize } from '../client/page-size.ui.ts';
import { browserPageSize, browserPaperSize, browserPreviewCanvasStyle } from './browser-preview.model.ts';
import { MEDIA_IMAGE_TYPES } from '../client/media.ui.ts';

const ALLOWED_ELEMENTS = new Set([
	'main', 'header', 'footer', 'section', 'article', 'div', 'span', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
	'em', 'strong', 'b', 'i', 'small', 'time', 'br', 'hr', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'blockquote',
	'pre', 'code', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
]);
const DROP_ELEMENTS = new Set([
	'title', 'script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed', 'svg', 'math', 'form', 'input', 'button',
	'select', 'option', 'textarea', 'link', 'meta', 'base', 'audio', 'video', 'source', 'track', 'template',
]);
const SAFE_ATTRIBUTES = new Set(['class', 'id', 'title', 'role', 'lang', 'dir', 'colspan', 'rowspan', 'scope']);
const SAFE_IMAGE_DATA_URL = new RegExp(`^data:(?:${MEDIA_IMAGE_TYPES.map((type) => type.replace('/', '\\/')).join('|')});base64,[A-Za-z0-9+/=]+$`, 'u');

function safeAttribute(name: string): boolean {
	return SAFE_ATTRIBUTES.has(name) || /^aria-[a-z-]+$/u.test(name) || /^data-[a-z0-9-]+$/u.test(name);
}

function appendSafeNode(node: Node, target: DocumentFragment | Element, document: Document, assets: Readonly<Record<string, string>>): void {
	if (node.nodeType === 3) {
		target.append(document.createTextNode(node.textContent ?? ''));
		return;
	}
	if (node.nodeType !== 1) return;
	const element = node as Element;
	const tag = element.localName.toLowerCase();
	if (tag === 'img') {
		const reference = /^asset:([A-Za-z0-9_-]+)$/u.exec(element.getAttribute('src') ?? '')?.[1];
		const source = reference ? assets[reference] : undefined;
		if (!source || !SAFE_IMAGE_DATA_URL.test(source)) return;
		const safe = document.createElement('img');
		safe.src = source;
		const className = element.getAttribute('class');
		if (className && className.length <= 256) safe.className = className;
		safe.alt = (element.getAttribute('alt') ?? '').slice(0, 256);
		for (const dimension of ['width', 'height'] as const) {
			const value = element.getAttribute(dimension);
			if (value && /^\d{1,4}$/u.test(value)) safe.setAttribute(dimension, value);
		}
		target.append(safe);
		return;
	}
	if (DROP_ELEMENTS.has(tag)) return;
	if (!ALLOWED_ELEMENTS.has(tag)) {
		for (const child of element.childNodes) appendSafeNode(child, target, document, assets);
		return;
	}
	const safe = document.createElement(tag);
	for (const attribute of element.attributes) {
		const name = attribute.name.toLowerCase();
		if (safeAttribute(name) && attribute.value.length <= 256) safe.setAttribute(name, attribute.value);
	}
	for (const child of element.childNodes) appendSafeNode(child, safe, document, assets);
	target.append(safe);
}

function safeMarkup(document: Document, source: string, assets: Readonly<Record<string, string>>): DocumentFragment {
	const template = document.createElement('template');
	template.innerHTML = source;
	const safe = document.createDocumentFragment();
	for (const node of template.content.childNodes) appendSafeNode(node, safe, document, assets);
	return safe;
}

export function safeBrowserPreviewMarkup(source: string, assets: Readonly<Record<string, string>> = {}): DocumentFragment {
	return safeMarkup(document, source, assets);
}

// Keep the sanitized stylesheet's original page selectors, margins and margin boxes.
// Serialize CSSOM edits into the iframe so its printable HTML remains self-contained.
function removePageSizes(rules: CSSRuleList): boolean {
	let changed = false;
	for (const rule of rules) {
		if (rule.type === CSSRule.PAGE_RULE && (rule as CSSPageRule).style.removeProperty('size')) changed = true;
		if ('cssRules' in rule && removePageSizes((rule as CSSGroupingRule).cssRules)) changed = true;
	}
	return changed;
}

export function paintBrowserDocument(document: Document, style: HTMLElement, html: string, css: string,
	currentAssets: Readonly<Record<string, string>>, selected: PageSize): readonly [number, number] {
	const useCssSize = selected === 'css';
	const safe = safeMarkup(document, html, currentAssets);
	document.body.replaceChildren(safe);
	style.textContent = css.replace(/url\(\s*(['"]?)asset:([A-Za-z0-9_-]+)\1\s*\)/gu, (_match, _quote: string, alias: string) => {
		const source = currentAssets[alias];
		return source && SAFE_IMAGE_DATA_URL.test(source) ? `url("${source}")` : 'none';
	});
	const sheet = (style as HTMLStyleElement).sheet;
	if (!useCssSize && sheet && removePageSizes(sheet.cssRules)) {
		style.textContent = Array.from(sheet.cssRules, rule => rule.cssText).join('\n');
	}
	const canvasSize = browserPageSize(selected, style.textContent, document);
	const canvas = document.getElementById('browser-preview-canvas');
	if (canvas) canvas.textContent = browserPreviewCanvasStyle(...canvasSize);
	const paper = document.getElementById('browser-preview-paper')!;
	paper.textContent = useCssSize ? '' : `@page{${browserPaperSize(...canvasSize)}}`;
	return canvasSize;
}
