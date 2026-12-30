import { BROWSER_PREVIEW_SOURCE_LIMIT, browserPageSize, browserPreviewShellDocument } from './browser-preview.model.ts';
import { paintBrowserDocument } from './browser-preview.ui.ts';
import type { PageSize } from '../client/page-size.ui.ts';
import type { MediaAsset } from '../client/media.ui.ts';

interface StudioBindings {
	html: HTMLTextAreaElement;
	css: HTMLTextAreaElement;
	styleType: HTMLSelectElement;
	examples: HTMLSelectElement;
	viewer: HTMLElement;
	size(): PageSize | null;
	assets(): readonly MediaAsset[];
	applyTheme(value: string): void;
}

/** Replace the HTTP renderer only. The studio owns editing, templates and local PDF viewing. */
export function mountStaticStudio({ html, css, styleType, examples, viewer, assets, size, applyTheme }: StudioBindings) {
	const root = document.documentElement;
	const drafts = new Map<string, { html: string; css: string }>();
	let active = '';
	for (const editor of [html, css]) editor.addEventListener('input', () => {
		if (active) drafts.set(active, { html: html.value, css: css.value });
	});
	const output = document.createElement('iframe');
	output.className = 'studio-output';
	output.title = root.dataset.print!;
	output.sandbox.add('allow-same-origin', 'allow-modals');
	output.referrerPolicy = 'no-referrer';
	const print = document.getElementById('render') as HTMLButtonElement;
	const label = document.getElementById('renderLabel')!;
	print.title = label.textContent = root.dataset.print!;
	print.setAttribute('aria-label', print.title);
	document.querySelector('.result-panel-head')!.append(print);
	const back = document.getElementById('returnToPreview')!;
	const local = (open: boolean) => {
		root.toggleAttribute('data-show-pdf', open);
		viewer.hidden = !open;
		back.hidden = !open;
	};
	local(false);
	viewer.after(output);
	document.addEventListener('yampdf:open-local-pdf', () => local(true), true);
	const syncLocal = () => local(!document.getElementById('viewerSource')!.hidden);
	new MutationObserver(syncLocal).observe(document.getElementById('viewerSource')!, { attributes: true, attributeFilter: ['hidden'] });
	back.addEventListener('click', () => local(false));
	let width = 210;
	const fit = () => {
		const body = output.contentDocument?.body;
		if (body) body.style.zoom = String(Math.min(1, Math.max(.1, (output.clientWidth - 32) / (width * 96 / 25.4))));
	};
	new ResizeObserver(fit).observe(output);
	const paint = () => {
		const doc = output.contentDocument;
		const style = doc?.getElementById('browser-preview-user-style');
		if (!doc || !style) return;
		if (active !== examples.value) {
			active = examples.value;
			const draft = drafts.get(active);
			if (draft) {
				html.value = draft.html;
				css.value = draft.css;
				html.dispatchEvent(new Event('input', { bubbles: true }));
				css.dispatchEvent(new Event('input', { bubbles: true }));
			}
		}
		const oversize = html.value.length > BROWSER_PREVIEW_SOURCE_LIMIT || css.value.length > BROWSER_PREVIEW_SOURCE_LIMIT;
		print.disabled = oversize;
		if (oversize) {
			doc.body.textContent = root.dataset.tooLong!;
			style.textContent = '';
			return;
		}
		const dimensions = browserPageSize(size(), css.value);
		width = dimensions[0];
		const images = Object.fromEntries(assets().map(asset => [asset.alias, asset.dataUrl]));
		paintBrowserDocument(doc, style, html.value, styleType.value === 'css' ? css.value : '', images, dimensions);
		fit();
	};
	let timer: ReturnType<typeof setTimeout>;
	const schedule = () => {
		clearTimeout(timer);
		timer = setTimeout(paint, 120);
	};
	output.addEventListener('load', paint);
	output.srcdoc = browserPreviewShellDocument();
	print.addEventListener('click', () => {
		local(false);
		paint();
		if (print.disabled) return;
		output.contentWindow?.print();
		document.getElementById('status')!.textContent = root.dataset.printStarted!;
	});

	examples.addEventListener('change', () => {
		local(false);
		if (window.parent === window) return;
		const url = new URL(parent.location.href);
		if (examples.value) url.searchParams.set('template', examples.value);
		else url.searchParams.delete('template');
		parent.history.replaceState(parent.history.state, '', url);
	});
	if (window.parent !== window) {
		const host = parent.document.documentElement;
		const sync = () => applyTheme(host.dataset.theme ?? 'brand');
		sync();
		new MutationObserver(sync).observe(host, { attributes: true, attributeFilter: ['data-theme'] });
	}
	return { paint, schedule };
}
