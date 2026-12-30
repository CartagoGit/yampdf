import { localizeWorkspace, type StudioLocale } from '../../../../libs/app-shell/workspace-navigation.ui.ts';
import { BROWSER_PREVIEW_SOURCE_LIMIT, browserPageSize, browserPreviewShellDocument } from './browser-preview.model.ts';
import { paintBrowserDocument } from './browser-preview.ui.ts';
import { studioStyleCompiler } from './studio-style.service.ts';
import { styleSourceDiagnosticFromError, type StyleSourceDiagnostic } from '../client/code-diagnostics.ui.ts';
import { uiIcon } from '../client/icons.ui.ts';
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
	syncDropdowns(): void;
	onDraftReady?(): void;
	setCodeState(key: 'previewPaused' | 'previewUpdating' | 'previewApplied' | 'previewBlocked', kind: 'idle' | 'busy' | 'ok' | 'error'): void;
	setStyleSourceDiagnostic(diagnostic: StyleSourceDiagnostic | null, source: string): void;
	measure(info: GalleryPdfEntry | null): void;
}

/** Replace the HTTP renderer only. The studio owns editing, templates and local PDF viewing. */
export function mountStaticStudio({
	pdfViewer, html, css, styleType, viewer, assets, size, measure, syncDropdowns, onDraftReady, setCodeState, setStyleSourceDiagnostic,
}: StudioBindings) {
	const root = document.documentElement;
	root.setAttribute('data-gallery-loading', '');
	const editorSource = () => ({ html: html.value, css: css.value, syntax: styleType.value });
	const drafts = new Map<string, ReturnType<typeof editorSource>>();
	let active: string | undefined;
	let pristine = editorSource();
	const saveDraft = () => {
		if (!active) return;
		const draft = editorSource();
		if (draft.html === pristine.html && draft.css === pristine.css && draft.syntax === pristine.syntax) drafts.delete(active);
		else drafts.set(active, draft);
	};
	for (const editor of [html, css]) editor.addEventListener('input', saveDraft);
	styleType.addEventListener('change', saveDraft);
	const output = document.createElement('iframe');
	output.className = 'studio-output';
	output.title = root.dataset.print!;
	output.sandbox.add('allow-same-origin', 'allow-modals');
	output.referrerPolicy = 'no-referrer';
	const print = document.getElementById('render') as HTMLButtonElement;
	const label = document.getElementById('renderLabel')!;
	print.title = label.textContent = root.dataset.print!;
	print.setAttribute('aria-label', print.title);
	print.classList.remove('primary');
	const icon = print.querySelector<HTMLElement>('.button-icon')!;
	icon.dataset.uiIcon = 'printer';
	icon.innerHTML = uiIcon('printer');
	document.getElementById('openLocalPdf')!.after(print);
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
	const studio = new URL('studio/', new URL(root.dataset.readerAssets!, location.href));
	const loadPdf = galleryPdfLoader(studio);
	const compiler = studioStyleCompiler(new URL('studio-sass.worker.js', studio));
	const show = (local: boolean) => {
		const loading = !local && root.hasAttribute('data-gallery-loading');
		const pdf = local || !!original || loading;
		root.toggleAttribute('data-show-pdf', pdf);
		root.toggleAttribute('data-gallery-pdf', !!original && !local);
		viewer.setAttribute('aria-busy', String(loading));
		measure(local ? null : original);
		viewer.hidden = !pdf;
		back.hidden = !local;
		badge.hidden = local || loading;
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
		root.removeAttribute('data-gallery-loading');
	};
	document.addEventListener('yampdf:cancel-local-pdf-open', () => {
		cancelLoad();
		show(!source.hidden);
	});
	let ready = false;
	let compiledLess: { source: string; css: string } | undefined;
	let timer: ReturnType<typeof setTimeout>;
	const pause = () => {
		clearTimeout(timer);
		compiler.cancel();
		print.disabled = false;
		setCodeState('previewPaused', 'idle');
	};
	const invalidate = () => {
		ready = false;
		cancelLoad();
		compiler.cancel();
		if (original) {
			original = null;
			pdfViewer.clearBrowserPublication();
		}
		show(!source.hidden);
	};
	const loadOriginal = async () => {
		const request = pending = new AbortController();
		root.setAttribute('data-gallery-loading', '');
		show(false);
		try {
			const input = gallerySource(html.value, css.value, styleType.value, size(), assets());
			const candidate = await loadPdf(input, request.signal);
			if (!candidate || request.signal.aborted || !source.hidden) return;
			const prepared = await pdfViewer.prepare(candidate, 'fit-first-page');
			if (!prepared || request.signal.aborted || !source.hidden) return;
			if (!pdfViewer.publish(prepared)) return;
			original = candidate.info;
			pdfViewer.setBrowserViewport(null);
			pdfViewer.setFinalPdf(candidate.pdf);
			pdfViewer.setEnabled(true, true);
		} catch {
			// A missing, stale or corrupt release artifact leaves the printable draft intact.
		} finally {
			if (pending === request) {
				pending = undefined;
				root.removeAttribute('data-gallery-loading');
				show(!source.hidden);
			}
		}
	};
	new ResizeObserver(fit).observe(output);
	const paint = (afterPaint?: () => void) => {
		clearTimeout(timer);
		compiler.cancel();
		const doc = output.contentDocument;
		const style = doc?.getElementById('browser-preview-user-style');
		if (!doc || !style) return;
		const source = css.value;
		const language = styleType.value;
		print.disabled = true;
		if (html.value.length > BROWSER_PREVIEW_SOURCE_LIMIT || source.length > BROWSER_PREVIEW_SOURCE_LIMIT) {
			doc.body.textContent = root.dataset.tooLong!;
			style.textContent = '';
			setCodeState('previewBlocked', 'error');
			return;
		}
		const apply = (compiled: string) => {
			compiledLess = language === 'less' ? { source, css: compiled } : undefined;
			const selected = size();
			if (!selected) {
				ready = false;
				setCodeState('previewBlocked', 'error');
				document.getElementById('status')!.textContent = STRINGS.customSizeInvalid[lang];
				return;
			}
			dimensions = browserPageSize(selected, compiled);
			const images = Object.fromEntries(assets().map(asset => [asset.alias, asset.dataUrl]));
			paintBrowserDocument(doc, style, html.value, compiled, images, dimensions, selected === 'css');
			print.disabled = false;
			setCodeState('previewApplied', 'ok');
			fit();
			ready = true;
			onDraftReady?.();
			afterPaint?.();
		};
		if (language === 'css') return apply(source);
		if (language !== 'sass' && language !== 'scss' && language !== 'less') {
			setCodeState('previewBlocked', 'error');
			return;
		}
		setCodeState('previewUpdating', 'busy');
		compiler.compile({ language, source }, result => {
			if (source !== css.value || language !== styleType.value) return;
			if ('css' in result) {
				setStyleSourceDiagnostic(null, source);
				apply(result.css);
				return;
			}
			const fallback = result.error === 'limit' ? 'styleCompileLimit'
				: result.error === 'unavailable' ? 'styleCompilerUnavailable' : 'styleCompileError';
			setStyleSourceDiagnostic(styleSourceDiagnosticFromError(source, language, 'compile', {
				...result, message: result.message ?? STRINGS[fallback][lang],
			}), source);
			setCodeState('previewBlocked', 'error');
		});
	};
	const schedule = () => {
		clearTimeout(timer);
		print.disabled = true;
		timer = setTimeout(paint, 120);
	};
	output.addEventListener('load', () => paint());
	output.srcdoc = browserPreviewShellDocument();
	print.addEventListener('click', () => {
		if (original || !source.hidden) return;
		paint(() => {
			if (original || !source.hidden) return;
			output.contentWindow?.print();
			document.getElementById('status')!.textContent = root.dataset.printStarted!;
		});
	});

	const applyTemplate = (id: string, restore: boolean) => {
		const firstSelection = active === undefined && !new URLSearchParams(location.search).has('template');
		active = id;
		pristine = editorSource();
		if (!restore) drafts.delete(id);
		const draft = drafts.get(id);
		if (draft) {
			html.value = draft.html;
			css.value = draft.css;
			styleType.value = draft.syntax;
			styleType.dispatchEvent(new Event('change', { bubbles: true }));
			syncDropdowns();
			for (const editor of [html, css]) editor.dispatchEvent(new Event('input', { bubbles: true }));
		}
		invalidate();
		show(false);
		if (!drafts.has(id) && resolveBuiltinTemplateEntry(id)) void loadOriginal();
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
	return { canExport: () => ready, compiledLess: () => ready ? compiledLess : undefined, paint, schedule, pause, applyTemplate, localize, invalidate };
}
