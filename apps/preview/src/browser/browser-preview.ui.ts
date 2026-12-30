import { highlightHtml, highlightCss } from '../client/highlight.ui.ts';
import { BROWSER_PREVIEW_SAMPLES, BROWSER_PREVIEW_SOURCE_LIMIT, browserPreviewCanvasStyle, browserPreviewShellDocument, type BrowserPreviewSample } from './browser-preview.model.ts';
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

export interface BrowserPreviewLabels {
	readonly ready: string;
	readonly updated: string;
	readonly printUnavailable: string;
	readonly printStarted: string;
	readonly tooLong: string;
}

function highlightField(editor: HTMLTextAreaElement, highlight: (source: string) => string) {
	const layer = editor.parentElement?.querySelector("pre");
	const code = layer?.querySelector("code");
	if (!layer || !code) return () => {};
	const sync = () => layer.scrollTo(editor.scrollLeft, editor.scrollTop);
	const paint = () => {
		code.innerHTML = highlight(editor.value) + "\n";
		sync();
	};
	editor.addEventListener("scroll", sync, { passive: true });
	editor.addEventListener("input", paint);
	editor.classList.add("is-highlighted");
	paint();
	return paint;
}

export function mountBrowserPreview(root: HTMLElement, labels: BrowserPreviewLabels): void {
	if (root.dataset.browserPreviewMounted === 'true') return;
	const htmlEditor = root.querySelector<HTMLTextAreaElement>('[data-browser-preview-html]');
	const cssEditor = root.querySelector<HTMLTextAreaElement>('[data-browser-preview-css]');
	const frame = root.querySelector<HTMLIFrameElement>('[data-browser-preview-frame]');
	const printButton = root.querySelector<HTMLButtonElement>('[data-browser-preview-print]');
	const status = root.querySelector<HTMLElement>('[data-browser-preview-status]');
	if (!htmlEditor || !cssEditor || !frame || !printButton || !status) return;
	const paintHtml = highlightField(htmlEditor, highlightHtml);
	const paintCss = highlightField(cssEditor, highlightCss);
	const sampleSelect = root.querySelector<HTMLSelectElement>('[data-browser-preview-template]');
	let currentAssets: Readonly<Record<string, string>> = {};
	let canvasSize: readonly [number, number] = [210, 297];
	const drafts = new Map<string, { html: string; css: string }>();
	let active = sampleSelect?.value;
	const fitCanvas = (): void => {
		const document = frame.contentDocument;
		if (!document?.body) return;
		const pageWidthPx = canvasSize[0] * 96 / 25.4;
		document.body.style.zoom = `${Math.min(1, Math.max(.1, (frame.clientWidth - 32) / pageWidthPx))}`;
	};
	const chooseSample = (id: string): void => {
		const sample = BROWSER_PREVIEW_SAMPLES.find((entry) => entry.id === id);
		if (!sample) return;
		if (active) drafts.set(active, { html: htmlEditor.value, css: cssEditor.value });
		active = id;
		const draft = drafts.get(id) ?? sample;
		currentAssets = sample.assets;
		canvasSize = [sample.widthMm, sample.heightMm];
		htmlEditor.value = draft.html;
		cssEditor.value = draft.css;
		paintHtml();
		paintCss();
		if (sampleSelect && sampleSelect.value !== id) sampleSelect.value = id;
		update();
	};
	root.dataset.browserPreviewMounted = 'true';
	frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
	frame.referrerPolicy = 'no-referrer';
	frame.addEventListener('load', () => {
		printButton.disabled = false;
		update();
	}, { once: true });
	const initial = sampleSelect?.value;
	const initialSample: BrowserPreviewSample | undefined = BROWSER_PREVIEW_SAMPLES.find((entry) => entry.id === initial);
	if (initialSample) {
		currentAssets = initialSample.assets;
		canvasSize = [initialSample.widthMm, initialSample.heightMm];
	}
	frame.srcdoc = browserPreviewShellDocument(...canvasSize);
	let timer: ReturnType<typeof setTimeout> | undefined;
	const update = (): void => {
		if (htmlEditor.value.length > BROWSER_PREVIEW_SOURCE_LIMIT || cssEditor.value.length > BROWSER_PREVIEW_SOURCE_LIMIT) {
			status.textContent = labels.tooLong;
			return;
		}
		const document = frame.contentDocument;
		const style = document?.getElementById('browser-preview-user-style');
		if (!document || !style) {
			status.textContent = labels.printUnavailable;
			return;
		}
		const safe = safeMarkup(document, htmlEditor.value, currentAssets);
		document.body.replaceChildren(safe);
		style.textContent = cssEditor.value.replace(/url\(\s*(['"]?)asset:([A-Za-z0-9_-]+)\1\s*\)/gu, (_match, _quote: string, alias: string) => {
			const source = currentAssets[alias];
			return source && SAFE_IMAGE_DATA_URL.test(source) ? `url("${source}")` : 'none';
		});
		const canvas = document.getElementById('browser-preview-canvas');
		if (canvas) canvas.textContent = browserPreviewCanvasStyle(...canvasSize);
		fitCanvas();
		status.textContent = labels.updated;
	};
	const scheduleUpdate = (): void => {
		if (timer !== undefined) clearTimeout(timer);
		timer = setTimeout(update, 120);
	};
	htmlEditor.addEventListener('input', scheduleUpdate);
	cssEditor.addEventListener('input', scheduleUpdate);
	sampleSelect?.addEventListener('change', () => chooseSample(sampleSelect.value));
	printButton.addEventListener('click', () => {
		const previewWindow = frame.contentWindow;
		if (!previewWindow) {
			status.textContent = labels.printUnavailable;
			return;
		}
		previewWindow.focus();
		previewWindow.print();
		status.textContent = labels.printStarted;
	});
	frame.addEventListener('load', () => { status.textContent = labels.ready; }, { once: true });
	if (typeof ResizeObserver !== 'undefined') {
		new ResizeObserver(fitCanvas).observe(frame);
	}
}
