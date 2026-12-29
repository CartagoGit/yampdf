import { BROWSER_PREVIEW_SOURCE_LIMIT, browserPreviewShellDocument } from './browser-preview.model.ts';

const ALLOWED_ELEMENTS = new Set([
	'main', 'header', 'footer', 'section', 'article', 'div', 'span', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
	'em', 'strong', 'b', 'i', 'small', 'time', 'br', 'hr', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'blockquote',
	'pre', 'code', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
]);
const DROP_ELEMENTS = new Set([
	'script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed', 'svg', 'math', 'form', 'input', 'button',
	'select', 'option', 'textarea', 'link', 'meta', 'base', 'img', 'audio', 'video', 'source', 'track', 'template',
]);
const SAFE_ATTRIBUTES = new Set(['class', 'id', 'title', 'role', 'lang', 'dir', 'colspan', 'rowspan', 'scope']);

function safeAttribute(name: string): boolean {
	return SAFE_ATTRIBUTES.has(name) || /^aria-[a-z-]+$/u.test(name) || /^data-[a-z0-9-]+$/u.test(name);
}

function appendSafeNode(node: Node, target: DocumentFragment | Element, document: Document): void {
	if (node.nodeType === 3) {
		target.append(document.createTextNode(node.textContent ?? ''));
		return;
	}
	if (node.nodeType !== 1) return;
	const element = node as Element;
	const tag = element.localName.toLowerCase();
	if (DROP_ELEMENTS.has(tag)) return;
	if (!ALLOWED_ELEMENTS.has(tag)) {
		for (const child of element.childNodes) appendSafeNode(child, target, document);
		return;
	}
	const safe = document.createElement(tag);
	for (const attribute of element.attributes) {
		const name = attribute.name.toLowerCase();
		if (safeAttribute(name) && attribute.value.length <= 256) safe.setAttribute(name, attribute.value);
	}
	for (const child of element.childNodes) appendSafeNode(child, safe, document);
	target.append(safe);
}

function safeMarkup(document: Document, source: string): DocumentFragment {
	const template = document.createElement('template');
	template.innerHTML = source;
	const safe = document.createDocumentFragment();
	for (const node of template.content.childNodes) appendSafeNode(node, safe, document);
	return safe;
}

export interface BrowserPreviewLabels {
	readonly ready: string;
	readonly updated: string;
	readonly printUnavailable: string;
	readonly printStarted: string;
	readonly tooLong: string;
}

export function mountBrowserPreview(root: HTMLElement, labels: BrowserPreviewLabels): void {
	if (root.dataset.browserPreviewMounted === 'true') return;
	const htmlEditor = root.querySelector<HTMLTextAreaElement>('[data-browser-preview-html]');
	const cssEditor = root.querySelector<HTMLTextAreaElement>('[data-browser-preview-css]');
	const frame = root.querySelector<HTMLIFrameElement>('[data-browser-preview-frame]');
	const printButton = root.querySelector<HTMLButtonElement>('[data-browser-preview-print]');
	const status = root.querySelector<HTMLElement>('[data-browser-preview-status]');
	if (!htmlEditor || !cssEditor || !frame || !printButton || !status) return;
	root.dataset.browserPreviewMounted = 'true';
	frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
	frame.referrerPolicy = 'no-referrer';
	frame.addEventListener('load', () => {
		printButton.disabled = false;
		update();
	}, { once: true });
	frame.srcdoc = browserPreviewShellDocument();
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
		const safe = safeMarkup(document, htmlEditor.value);
		document.body.replaceChildren(safe);
		style.textContent = cssEditor.value;
		status.textContent = labels.updated;
	};
	const scheduleUpdate = (): void => {
		if (timer !== undefined) clearTimeout(timer);
		timer = setTimeout(update, 120);
	};
	htmlEditor.addEventListener('input', scheduleUpdate);
	cssEditor.addEventListener('input', scheduleUpdate);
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
}
