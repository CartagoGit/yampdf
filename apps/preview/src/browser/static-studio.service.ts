import { localizeWorkspace, type StudioLocale } from '../../../../libs/app-shell/workspace-navigation.ui.ts';
import { BROWSER_PREVIEW_SOURCE_LIMIT, browserPageSize, browserPreviewShellDocument } from './browser-preview.model.ts';
import { paintBrowserDocument } from './browser-preview.ui.ts';
import type { PageSize } from '../client/page-size.ui.ts';
import type { MediaAsset } from '../client/media.ui.ts';
import { galleryPdfLoader, gallerySource, type GalleryPdfEntry } from './gallery-pdf.service.ts';
import { resolveBuiltinTemplateEntry } from '../client/template-gallery.registry.ts';
import { STRINGS, type Lang } from '../client/i18n.ui.ts';
import type { PdfViewerController } from '../client/components/pdf-viewer.controller.ts';
import type { PdfFitMode } from '../client/pdfview.ui.ts';

interface StudioBindings {
	pdfViewer: PdfViewerController;
	html: HTMLTextAreaElement;
	css: HTMLTextAreaElement;
	styleType: HTMLSelectElement;
	viewer: HTMLElement;
	size(): PageSize | null;
	assets(): readonly MediaAsset[];
	measure(info: GalleryPdfEntry | null): void;
}

/** Replace the HTTP renderer only. The studio owns editing, templates and local PDF viewing. */
export function mountStaticStudio({ pdfViewer, html, css, styleType, viewer, assets, size, measure }: StudioBindings) {
	const root = document.documentElement;
	const drafts = new Map<string, { html: string; css: string }>();
	let active: string | undefined;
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
	let dimensions: readonly [number, number] = [210, 297];
	let manualZoom: number | null = null;
	const viewport = {
		zoom: 1,
		fit(mode: PdfFitMode) {
			return pdfViewer.fitBrowserPage(mode, dimensions, output);
		},
		apply(zoom: number) {
			manualZoom = zoom;
			updateScale();
		},
	};
	const updateScale = () => {
		const body = output.contentDocument?.body;
		if (!body || !output.clientWidth || !viewer.hidden) return;
		viewport.zoom = manualZoom ?? Math.min(1, viewport.fit('width'));
		body.style.zoom = String(viewport.zoom);
	};
	const fit = () => {
		updateScale();
		if (viewer.hidden) pdfViewer.setBrowserViewport(viewport);
	};
	const source = document.getElementById('viewerSource')!;
	const badge = document.createElement('span');
	badge.className = 'viewer-source-label';
	source.after(badge);
	let lang = root.lang as Lang;
	let original: GalleryPdfEntry | null = null;
	let pending: AbortController | undefined;
	const loadPdf = galleryPdfLoader(new URL('studio/', new URL(root.dataset.readerAssets!, location.href)));
	const show = (local: boolean) => {
		const pdf = local || !!original;
		root.toggleAttribute('data-show-pdf', pdf);
		root.toggleAttribute('data-gallery-pdf', !!original && !local);
		measure(local ? null : original);
		viewer.hidden = !pdf;
		back.hidden = !local;
		badge.hidden = local;
		badge.textContent = STRINGS[original ? 'galleryPdf' : 'browserDraft'][lang];
		if (!pdf) fit();
		else if (local) pdfViewer.setBrowserViewport(null);
	};
	viewer.after(output);
	show(false);
	new MutationObserver(() => show(!source.hidden)).observe(source, { attributes: true, attributeFilter: ['hidden'] });
	back.addEventListener('click', () => show(false));
	const cancelLoad = () => {
		pending?.abort();
		pending = undefined;
	};
	document.addEventListener('yampdf:cancel-local-pdf-open', cancelLoad);
	const invalidate = () => {
		cancelLoad();
		if (!original) return;
		original = null;
		pdfViewer.clearBrowserPublication();
		show(!source.hidden);
	};
	const loadOriginal = async () => {
		const request = pending = new AbortController();
		try {
			const input = gallerySource(html.value, css.value, styleType.value, size(), assets());
			const candidate = await loadPdf(input, request.signal);
			if (!candidate || request.signal.aborted || !source.hidden) return;
			const prepared = await pdfViewer.prepare(candidate);
			if (!prepared || request.signal.aborted || !source.hidden) return;
			// Publish into the measured viewer, before the next browser paint.
			viewer.hidden = false;
			if (!pdfViewer.publish(prepared)) {
				show(false);
				return;
			}
			original = candidate.info;
			pdfViewer.setBrowserViewport(null);
			pdfViewer.setFinalPdf(candidate.pdf);
			pdfViewer.setEnabled(true, true);
			show(false);
		} catch {
			// A missing, stale or corrupt release artifact leaves the printable draft intact.
		} finally {
			if (pending === request) pending = undefined;
		}
	};
	new ResizeObserver(fit).observe(output);
	const paint = () => {
		const doc = output.contentDocument;
		const style = doc?.getElementById('browser-preview-user-style');
		if (!doc || !style) return;
		const oversize = html.value.length > BROWSER_PREVIEW_SOURCE_LIMIT || css.value.length > BROWSER_PREVIEW_SOURCE_LIMIT;
		print.disabled = oversize;
		if (oversize) {
			doc.body.textContent = root.dataset.tooLong!;
			style.textContent = '';
			return;
		}
		dimensions = browserPageSize(size(), css.value);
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
		if (original || !source.hidden) return;
		paint();
		if (print.disabled) return;
		output.contentWindow?.print();
		document.getElementById('status')!.textContent = root.dataset.printStarted!;
	});

	const applyTemplate = (id: string, restore: boolean) => {
		const firstSelection = active === undefined && !new URLSearchParams(location.search).has('template');
		active = id;
		if (!restore) drafts.delete(id);
		const draft = drafts.get(id);
		if (draft) {
			html.value = draft.html;
			css.value = draft.css;
			for (const editor of [html, css]) editor.dispatchEvent(new Event('input', { bubbles: true }));
		}
		invalidate();
		show(false);
		if (!draft && resolveBuiltinTemplateEntry(id)) void loadOriginal();
		if (firstSelection) return;
		const url = new URL(location.href);
		if (id) url.searchParams.set('template', id);
		else url.searchParams.delete('template');
		if (url.href !== location.href) history.replaceState(history.state, '', url);
	};
	const locales: Record<Lang, StudioLocale> = JSON.parse(root.dataset.studioLocales!);
	const localize = (language: Lang) => {
		lang = language;
		badge.textContent = STRINGS[original ? 'galleryPdf' : 'browserDraft'][lang];
		const copy = locales[language];
		root.dataset.tooLong = copy.tooLong;
		root.dataset.printStarted = copy.printStarted;
		print.title = label.textContent = copy.print;
		print.setAttribute('aria-label', copy.print);
		output.title = copy.print;
		localizeWorkspace(copy);
	};
	localize(root.lang as Lang);
	return { paint, schedule, applyTemplate, localize, invalidate };
}
