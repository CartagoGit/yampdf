// YamPdf preview UI (TS per tools convention §3.1; Bun.build bundles it).
// i18n en/es · 3 token themes · transitions · editor highlight + Prettier
// format + examples gallery · friendly errors (never raw TypeError).
import { STRINGS, LANGS, t, type Lang, type StringKey } from './i18n.ui.ts';
import { highlightHtml, highlightCss, highlightSdk } from './highlight.ui.ts';
import { formatHtml, formatStyle } from './format.ui.ts';
import { allExamples, saveUserExample, updateUserExample, loadUserExamples, exportUserExamples, importUserExamples, type Example, type StorageAdapter, type StyleLanguage } from './examples.ui.ts';
import { renderPdfToCanvases, type PdfFitMode } from './pdfview.ui.ts';
import { enhanceDropdown, type Dropdown } from './dropdown.ui.ts';
import { footerHtml } from './footer.ui.ts';
import { uiIcon, type UiIconName } from './icons.ui.ts';
import { sdkExample, type PreviewOperation, type SdkLanguage } from './sdk-examples.ui.ts';
import { findRepeatPreset, suggestRepeatPreset, type RepeatPresetId } from './repeat-presets.ui.ts';
import { pageSizeControlState, resolvePageSize, type PageSize, type PageSizeUnit } from './page-size.ui.ts';
import { compilePreviewStyle } from './style-compiler.ui.ts';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const html = $<HTMLTextAreaElement>('html');
const css = $<HTMLTextAreaElement>('css');
const htmlHl = $<HTMLPreElement>('htmlHl');
const cssHl = $<HTMLPreElement>('cssHl');
const styleType = $<HTMLSelectElement>('styleType');
const formatStyleBtn = $<HTMLButtonElement>('formatCss');
const size = $<HTMLSelectElement>('size');
const customSizeFields = $<HTMLDivElement>('customSizeFields');
const customSizeWidth = $<HTMLInputElement>('customSizeWidth');
const customSizeHeight = $<HTMLInputElement>('customSizeHeight');
const customSizeUnit = $<HTMLSelectElement>('customSizeUnit');
const renderBtn = $<HTMLButtonElement>('render');
const renderLabel = $<HTMLSpanElement>('renderLabel');
const saveBtn = $<HTMLButtonElement>('save');
const status = $<HTMLParagraphElement>('status');
const pagesEl = $<HTMLDivElement>('pages');
const frameEmpty = $<HTMLDivElement>('frameEmpty');
const measures = $<HTMLTableElement>('measures').querySelector('tbody')!;
const langSel = $<HTMLSelectElement>('lang');
const themeSel = $<HTMLSelectElement>('theme');
const examplesSel = $<HTMLSelectElement>('examples');
const saveDialog = $<HTMLDialogElement>('saveDialog');
const savePath = $<HTMLInputElement>('savePath');
const overwrite = $<HTMLInputElement>('overwrite');
const exampleDialog = $<HTMLDialogElement>('exampleDialog');
const exampleName = $<HTMLInputElement>('exampleName');
const templateHtmlCount = $<HTMLElement>('templateHtmlCount');
const templateStyleCount = $<HTMLElement>('templateStyleCount');
const templateHtmlPreview = $<HTMLPreElement>('templateHtmlPreview');
const templateStylePreview = $<HTMLPreElement>('templateStylePreview');
const exportTemplatesBtn = $<HTMLButtonElement>('exportTemplates');
const importTemplatesBtn = $<HTMLButtonElement>('importTemplates');
const importTemplatesFile = $<HTMLInputElement>('importTemplatesFile');
const templateTransferStatus = $<HTMLParagraphElement>('templateTransferStatus');
const viewerEl = $<HTMLDivElement>('viewer');
const resultPanel = document.querySelector('.result-panel') as HTMLElement;
const zoomOutBtn = $<HTMLButtonElement>('zoomOut');
const zoomInBtn = $<HTMLButtonElement>('zoomIn');
const fitBtn = $<HTMLButtonElement>('fitWidth');
const fitPageHeightBtn = $<HTMLButtonElement>('fitPageHeight');
const fitAllPagesBtn = $<HTMLButtonElement>('fitAllPages');
const resetViewBtn = $<HTMLButtonElement>('resetView');
const fullscreenBtn = $<HTMLButtonElement>('fullscreen');
const zoomLevel = $<HTMLSpanElement>('zoomLevel');
const pageCount = $<HTMLSpanElement>('pageCount');
const openPdf = $<HTMLAnchorElement>('openPdf');
const downloadPdf = $<HTMLAnchorElement>('downloadPdf');
const appFooter = $<HTMLElement>('appFooter');
const livePreview = $<HTMLInputElement>('livePreview');
const sdkLangSel = $<HTMLSelectElement>('sdkLang');
const sdkExampleEl = $<HTMLPreElement>('sdkExample');
const codeState = $<HTMLSpanElement>('codeState');
const codeStateText = $<HTMLSpanElement>('codeStateText');

const storage: StorageAdapter = {
	get: (k) => localStorage.getItem(k),
	set: (k, v) => localStorage.setItem(k, v),
};

let lang: Lang = (localStorage.getItem('yampdf-lang') as Lang) || (navigator.language.startsWith('es') ? 'es' : 'en');
if (!LANGS.includes(lang)) lang = 'en';
let theme = localStorage.getItem('yampdf-theme') || 'brand';
if (!['brand', 'light', 'dark'].includes(theme)) theme = 'brand';
let lastMeasures: { pages: number; boxesMm: { w: number; h: number }[]; encrypted: boolean } | null = null;
let lastStatus: { key: StringKey; kind: '' | 'ok' | 'error' | 'busy'; suffix: string } = { key: 'nothingYet', kind: '', suffix: '' };
// Keep our own copy of the rendered bytes: pdf.js detaches the buffer it gets.
let lastPdf: ArrayBuffer | null = null;
let zoom = 1;
let fitMode: PdfFitMode = 'width';
let themeTransitionTimer: ReturnType<typeof setTimeout> | null = null;
let autoPreviewTimer: ReturnType<typeof setTimeout> | null = null;
let autoPreviewController: AbortController | null = null;
let autoPreviewRevision = 0;
let finalPdfReady = false;
let lastPageCount = 0;
let editingTemplateId: string | null = null;
let lastCodeState: { key: StringKey; kind: 'idle' | 'busy' | 'ok' | 'error' } = { key: 'previewIdle', kind: 'idle' };
const ZOOM_MIN = 0.4, ZOOM_MAX = 4;
const LIVE_PREVIEW_DELAY_MS = 1000;

// Custom accessible dropdowns over the native selects (values/listeners stay).
const dds: Dropdown[] = [];
function syncDropdowns(): void { for (const d of dds) d.refresh(); }
function mountIcons(): void {
	document.querySelectorAll<HTMLElement>('[data-ui-icon]').forEach((slot) => {
		const name = slot.dataset.uiIcon as UiIconName | undefined;
		if (name) slot.innerHTML = uiIcon(name);
	});
}
function wireFoldouts(): void {
	document.querySelectorAll<HTMLElement>('[data-foldout]').forEach((foldout) => {
		const button = foldout.querySelector<HTMLButtonElement>('[data-foldout-toggle]');
		const contentId = button?.getAttribute('aria-controls');
		const content = contentId ? document.getElementById(contentId) : null;
		if (!button || !content) return;
		const sync = (): void => {
			const open = foldout.classList.contains('is-open');
			button.setAttribute('aria-expanded', String(open));
			content.setAttribute('aria-hidden', String(!open));
			content.inert = !open;
		};
		button.addEventListener('click', () => {
			foldout.classList.toggle('is-open');
			sync();
		});
		sync();
	});
}
function renderCodeState(): void {
	codeState.className = `code-state ${lastCodeState.kind}`;
	codeStateText.textContent = t(lastCodeState.key, lang);
}
function setCodeState(key: StringKey, kind: typeof lastCodeState.kind): void {
	lastCodeState = { key, kind };
	renderCodeState();
}
let sdkRenderRevision = 0;
async function renderSdkExample(): Promise<void> {
	if (!sdkExampleEl || !sdkLangSel || !repeatModeSel) return;
	const revision = ++sdkRenderRevision;
	try {
		const style = await compilePreviewStyle(styleType.value as StyleLanguage, css.value);
		if (revision !== sdkRenderRevision) return;
		const language = sdkLangSel.value as SdkLanguage;
		sdkExampleEl.innerHTML = highlightSdk(
			sdkExample(language, repeatModeSel.value as PreviewOperation, {
				html: html.value,
				css: style.content,
				styleType: style.type,
				size: sizeValue() ?? ['100mm', '50mm'],
				count: Math.max(1, Math.min(1000, Number(repeatCountInput.value) || 1)),
				dataJson: repeatDataTa.value,
			}),
			language,
		);
	} catch {
		if (revision === sdkRenderRevision) sdkExampleEl.textContent = '';
	}
}

/* ---------- i18n / theme ---------- */
function applyI18n(): void {
	document.documentElement.lang = lang;
	document.querySelectorAll('[data-i18n]').forEach((el) => {
		const key = el.getAttribute('data-i18n') as StringKey;
		if (key in STRINGS) el.textContent = t(key, lang);
	});
	document.querySelectorAll('[data-i18n-title]').forEach((el) => {
		const key = el.getAttribute('data-i18n-title') as StringKey;
		if (key in STRINGS) el.setAttribute('title', t(key, lang));
	});
	document.querySelectorAll('[data-i18n-aria-label]').forEach((el) => {
		const key = el.getAttribute('data-i18n-aria-label') as StringKey;
		if (key in STRINGS) el.setAttribute('aria-label', t(key, lang));
	});
	document.title = t('title', lang);
	renderMeasures();
	renderPageSummary();
	renderStatus();
	fillExamples();
	syncDropdowns();
	appFooter.innerHTML = footerHtml(lang);
	renderCodeState();
	void renderSdkExample();
	void health();
}
function applyTheme(animate = false): void {
	const root = document.documentElement;
	if (themeTransitionTimer) clearTimeout(themeTransitionTimer);
	if (animate) root.setAttribute('data-theme-transition', '1');
	root.setAttribute('data-theme', theme);
	themeSel.value = theme;
	if (animate) {
		themeTransitionTimer = setTimeout(() => {
			root.removeAttribute('data-theme-transition');
			themeTransitionTimer = null;
		}, 460);
	}
}
function renderStatus(): void {
	status.textContent = t(lastStatus.key, lang) + lastStatus.suffix;
	status.className = `status ${lastStatus.kind}`.trim();
}
function setStatus(key: StringKey, kind: '' | 'ok' | 'error' | 'busy' = '', suffix = ''): void {
	lastStatus = { key, kind, suffix };
	renderStatus();
}
/** Human, actionable errors — transport failures do not masquerade as viewer failures. */
function friendlyError(e: unknown): string {
	const message = String((e as Error).message ?? e).trim();
	if (e instanceof TypeError && /fetch|network|connection|load failed/i.test(message)) return t('serverDown', lang);
	if (e instanceof TypeError) return `${t('viewerError', lang)} ${message}`.trim().slice(0, 220);
	return message.slice(0, 220);
}

langSel.value = lang;
langSel.addEventListener('change', () => {
	lang = langSel.value as Lang;
	localStorage.setItem('yampdf-lang', lang);
	applyI18n();
});
themeSel.addEventListener('change', () => {
	theme = themeSel.value;
	localStorage.setItem('yampdf-theme', theme);
	applyTheme(true);
	syncDropdowns();
});

/* ---------- editor highlight overlay ---------- */
function syncHighlight(ta: HTMLTextAreaElement, pre: HTMLPreElement, fn: (s: string) => string): void {
	pre.innerHTML = fn(ta.value) + '\n';
	pre.scrollTop = ta.scrollTop;
	pre.scrollLeft = ta.scrollLeft;
}
function wireEditor(ta: HTMLTextAreaElement, pre: HTMLPreElement, fn: (s: string) => string): void {
	const update = () => syncHighlight(ta, pre, fn);
	ta.addEventListener('input', () => {
		update();
		markPreviewDirty();
	});
	ta.addEventListener('scroll', () => { pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; });
	ta.addEventListener('keydown', (ev) => {
		if (ev.key === 'Tab') {
			ev.preventDefault();
			const s = ta.selectionStart;
			ta.setRangeText('  ', s, ta.selectionEnd, 'end');
			update();
			markPreviewDirty();
		}
	});
	update();
}

/* ---------- examples ---------- */
function fillExamples(): void {
	const current = examplesSel.value;
	examplesSel.innerHTML = `<option value="">${t('examplesPlaceholder', lang)}</option>`;
	const groups: [StringKey, Example[]][] = [
		['builtinGroup', allExamples(storage).filter((e) => e.builtin)],
		['userGroup', loadUserExamples(storage)],
	];
	for (const [label, list] of groups) {
		if (list.length === 0) continue;
		const og = document.createElement('optgroup');
		og.label = t(label, lang);
		for (const e of list) {
			const opt = document.createElement('option');
			opt.value = e.id;
			opt.textContent = e.name[lang] || e.name.en;
			og.appendChild(opt);
		}
		examplesSel.appendChild(og);
	}
	examplesSel.value = current;
	syncDropdowns();
}
function loadExample(id: string): void {
	const ex = allExamples(storage).find((e) => e.id === id);
	if (!ex) return;
	html.value = ex.html;
	css.value = ex.css;
	styleType.value = ex.styleType ?? 'css';
	applyPageSize(ex.size);
	syncHighlight(html, htmlHl, highlightHtml);
	syncHighlight(css, cssHl, highlightCss);
	examplesSel.value = id;
	applyRepeatPreset(suggestRepeatPreset(id), false);
	syncDropdowns();
	setStatus('exampleLoaded', 'ok', `: ${ex.name[lang] || ex.name.en}`);
	markPreviewDirty();
}
examplesSel.addEventListener('change', () => { if (examplesSel.value) loadExample(examplesSel.value); });
function renderTemplatePreview(): void {
	templateHtmlCount.textContent = `${html.value.length}`;
	templateStyleCount.textContent = `${styleType.value.toUpperCase()} · ${css.value.length}`;
	templateHtmlPreview.innerHTML = highlightHtml(html.value) + '\n';
	templateStylePreview.innerHTML = highlightCss(css.value) + '\n';
}
$<HTMLButtonElement>('saveExample').addEventListener('click', () => {
	const selected = allExamples(storage).find((example) => example.id === examplesSel.value);
	editingTemplateId = selected && !selected.builtin ? selected.id : null;
	exampleName.value = selected && !selected.builtin ? (selected.name[lang] || selected.name.en) : '';
	templateTransferStatus.textContent = '';
	renderTemplatePreview();
	exampleDialog.showModal();
	exampleName.focus();
});
$<HTMLButtonElement>('exampleCancel').addEventListener('click', () => exampleDialog.close());
$<HTMLButtonElement>('exampleConfirm').addEventListener('click', () => {
	const name = exampleName.value.trim();
	if (!name) { exampleName.focus(); return; }
	const savedSize = sizeValue();
	if (!savedSize) { setStatus('customSizeInvalid', 'error'); return; }
	const fields = {
		name: { en: name, es: name },
		html: html.value,
		css: css.value,
		styleType: styleType.value as StyleLanguage,
		size: savedSize,
	};
	const saved = editingTemplateId
		? updateUserExample(storage, editingTemplateId, fields) ?? saveUserExample(storage, fields)
		: saveUserExample(storage, fields);
	editingTemplateId = null;
	exampleDialog.close();
	fillExamples();
	examplesSel.value = saved.id;
	syncDropdowns();
	setStatus('exampleSaved', 'ok', `: ${name}`);
});
exportTemplatesBtn.addEventListener('click', () => {
	const frame = document.createElement('iframe');
	frame.name = `template-export-${Date.now()}`;
	frame.hidden = true;
	const form = document.createElement('form');
	form.method = 'post';
	form.action = '/api/templates/export';
	form.target = frame.name;
	const archive = document.createElement('input');
	archive.type = 'hidden';
	archive.name = 'archive';
	archive.value = exportUserExamples(storage);
	form.append(archive);
	document.body.append(frame, form);
	form.submit();
	setTimeout(() => { form.remove(); frame.remove(); }, 2000);
	templateTransferStatus.textContent = `${t('templatesExported', lang)} · ${loadUserExamples(storage).length}`;
});
importTemplatesBtn.addEventListener('click', () => importTemplatesFile.click());
importTemplatesFile.addEventListener('change', async () => {
	const file = importTemplatesFile.files?.[0];
	if (!file) return;
	try {
		const result = importUserExamples(storage, await file.text());
		fillExamples();
		templateTransferStatus.textContent = `${t('templatesImported', lang)}: ${result.imported}; ${result.skipped} ${t('templatesSkipped', lang)}`;
	} catch {
		templateTransferStatus.textContent = t('templateImportInvalid', lang);
	}
	importTemplatesFile.value = '';
});

/* ---------- format (real Prettier) ---------- */
async function runFormat(ta: HTMLTextAreaElement, pre: HTMLPreElement, fn: (s: string) => Promise<string>, hl: (s: string) => string): Promise<void> {
	setStatus('formatting', 'busy');
	try {
		ta.value = await fn(ta.value);
		syncHighlight(ta, pre, hl);
		setStatus('formatted', 'ok');
		markPreviewDirty();
	} catch {
		setStatus('formatError', 'error');
	}
}
$<HTMLButtonElement>('formatHtml').addEventListener('click', () => void runFormat(html, htmlHl, formatHtml, highlightHtml));
$<HTMLButtonElement>('formatCss').addEventListener('click', () => void runFormat(css, cssHl, (source) => formatStyle(source, styleType.value as StyleLanguage), highlightCss));
styleType.addEventListener('change', () => {
	formatStyleBtn.disabled = styleType.value === 'sass';
	syncHighlight(css, cssHl, highlightCss);
	markPreviewDirty();
});

/* ---------- health ---------- */
async function health(): Promise<void> {
	const healthEl = document.getElementById('health');
	const healthText = document.getElementById('healthText');
	if (!healthEl || !healthText) return;
	try {
		const r = await fetch('/api/health');
		const j = await r.json() as { engine: { available: boolean; version: string | null } };
		healthEl.className = 'health up';
		healthText.textContent = `${t('engine', lang)}: ${j.engine.available ? `${j.engine.version ?? ''} ${t('available', lang)}` : t('unavailable', lang)}`;
	} catch {
		healthEl.className = 'health down';
		healthText.textContent = t('serverDown', lang).split('.')[0]!;
	}
}
setInterval(() => void health(), 10000);

/* ---------- render ---------- */
function applyPageSize(value: PageSize): void {
	const state = pageSizeControlState(value);
	size.value = state.selection;
	customSizeWidth.value = state.width;
	customSizeHeight.value = state.height;
	customSizeUnit.value = state.unit;
	syncSizeVisibility();
	syncDropdowns();
}
function syncSizeVisibility(): void {
	customSizeFields.hidden = size.value !== 'custom';
}
function sizeValue(): PageSize | null {
	syncDropdowns(); // programmatic size.value writes (examples) reach the styled button
	const resolved = resolvePageSize(
		size.value,
		customSizeWidth.value,
		customSizeHeight.value,
		customSizeUnit.value as PageSizeUnit,
	);
	return resolved === '100x50' ? ['100mm', '50mm'] : resolved;
}
function renderMeasures(): void {
	if (!lastMeasures) return;
	const j = lastMeasures;
	const rows: [StringKey, string][] = [
		['pages', String(j.pages)],
		['pageSize', j.boxesMm.map((b) => `${b.w.toFixed(2)} × ${b.h.toFixed(2)}`).join('; ')],
		['encrypted', j.encrypted ? t('yes', lang) : t('no', lang)],
	];
	measures.innerHTML = rows.map(([k, v]) => `<tr><th>${t(k, lang)}</th><td>${v}</td></tr>`).join('');
}
/* ---------- repeat playground (contract repeat, host-side callback) ---------- */
const repeatModeSel = $<HTMLSelectElement>('repeatMode');
const repeatCountInput = $<HTMLInputElement>('repeatCount');
const repeatDataTa = $<HTMLTextAreaElement>('repeatData');
const repeatTemplateTa = $<HTMLTextAreaElement>('repeatTemplate');
const repeatPresetSel = $<HTMLSelectElement>('repeatPreset');
const countField = $<HTMLLabelElement>('countField');
const dataFields = $<HTMLDivElement>('dataFields');
function applyRepeatPreset(id: RepeatPresetId, dirty = true): void {
	const preset = findRepeatPreset(id);
	repeatPresetSel.value = id;
	if (preset) {
		repeatDataTa.value = JSON.stringify(preset.data, null, 2);
		repeatTemplateTa.value = preset.template;
	}
	if (dirty && preset) markPreviewDirty();
	syncDropdowns();
}
function syncRepeatVisibility(): void {
	const mode = repeatModeSel.value;
	countField.hidden = mode !== 'count';
	dataFields.hidden = mode !== 'data';
}
repeatModeSel.addEventListener('change', () => {
	syncRepeatVisibility();
	markPreviewDirty();
});
size.addEventListener('change', () => {
	syncSizeVisibility();
	markPreviewDirty();
});
customSizeWidth.addEventListener('input', markPreviewDirty);
customSizeHeight.addEventListener('input', markPreviewDirty);
customSizeUnit.addEventListener('change', markPreviewDirty);
repeatCountInput.addEventListener('input', markPreviewDirty);
repeatDataTa.addEventListener('input', () => {
	repeatPresetSel.value = 'custom';
	syncDropdowns();
	markPreviewDirty();
});
repeatTemplateTa.addEventListener('input', () => {
	repeatPresetSel.value = 'custom';
	syncDropdowns();
	markPreviewDirty();
});
repeatPresetSel.addEventListener('change', () => {
	if (repeatPresetSel.value !== 'custom') applyRepeatPreset(repeatPresetSel.value as RepeatPresetId);
});
sdkLangSel.addEventListener('change', () => void renderSdkExample());
livePreview.addEventListener('change', () => {
	localStorage.setItem('yampdf-live-preview', livePreview.checked ? '1' : '0');
	scheduleLivePreview();
});

interface RepeatDoc { html: string; styles?: { type: string; content?: string; file?: string }[]; size?: string | [string, string] }
async function resolveStyle(type: string, content: string, notify: boolean): Promise<{ type: string; content: string } | null> {
	try {
		if (type === 'css' || type === 'scss' || type === 'sass' || type === 'less') {
			return await compilePreviewStyle(type, content);
		}
		return { type, content };
	} catch (error) {
		if (notify) setStatus('styleCompileError', 'error', `: ${String((error as Error).message ?? error).slice(0, 180)}`);
		return null;
	}
}
async function resolveDocumentStyles(document: RepeatDoc, notify: boolean): Promise<RepeatDoc | null> {
	if (!document.styles) return document;
	const styles: { type: string; content?: string; file?: string }[] = [];
	for (const style of document.styles) {
		if (style.type === 'less') {
			if (style.content === undefined) {
				if (notify) setStatus('styleCompileError', 'error');
				return null;
			}
			const resolved = await resolveStyle('less', style.content, notify);
			if (!resolved) return null;
			styles.push(resolved);
		} else {
			styles.push(style);
		}
	}
	return { ...document, styles };
}
/** Build the neutral job for the current repeat mode. The data+template
 * callback runs HERE (browser host) — never shipped to the engine, exactly
 * like the SDK contract. Less is resolved to CSS before crossing the API. */
async function buildRepeatJob(notify = true): Promise<Record<string, unknown> | null> {
	const mode = repeatModeSel.value;
	if (mode !== 'data' && !html.value.trim()) {
		if (notify) setStatus('emptyHtml', 'error');
		return null;
	}
	const resolvedSize = sizeValue();
	if (!resolvedSize) {
		if (notify) setStatus('customSizeInvalid', 'error');
		return null;
	}
	const baseStyle = await resolveStyle(styleType.value, css.value, notify);
	if (!baseStyle) return null;
	const base = { html: html.value, styles: [baseStyle], size: resolvedSize };
	if (mode === 'count') {
		const count = Math.max(1, Math.min(1000, Math.floor(Number(repeatCountInput.value) || 1)));
		return { ...base, contractVersion: 0, operation: 'repeat', repeat: { count } };
	}
	if (mode === 'data') {
		let data: unknown[];
		try { data = JSON.parse(repeatDataTa.value); } catch { if (notify) setStatus('repeatBadData', 'error'); return null; }
		if (!Array.isArray(data)) { if (notify) setStatus('repeatBadData', 'error'); return null; }
		let fn: (item: unknown, index: number) => RepeatDoc;
		try {
			if (!repeatTemplateTa.value.trim()) throw new Error(t('repeatBadTemplate', lang));
			fn = new Function('item', 'index', repeatTemplateTa.value) as typeof fn;
		} catch (e) {
			if (notify) setStatus('repeatBadTemplate', 'error', `: ${String((e as Error).message ?? e).slice(0, 160)}`);
			return null;
		}
		const documents: RepeatDoc[] = [];
		for (let i = 0; i < data.length; i++) {
			try {
				const generated = fn(data[i], i);
				if (!generated || typeof generated !== 'object') throw new Error(t('repeatBadTemplate', lang));
				const document = await resolveDocumentStyles(generated, notify);
				if (!document) return null;
				documents.push(document);
			} catch (e) {
				if (notify) setStatus('repeatCancelled', 'error', ` — ${t('repeatBadTemplate', lang)} ${i}: ${String((e as Error).message ?? e).slice(0, 160)}`);
				return null;
			}
		}
		return { contractVersion: 0, operation: 'renderBatch', documents: documents.map((document) => ({ ...document, contractVersion: 0, operation: 'render' })) };
	}
	return { ...base, contractVersion: 0, operation: 'render' };
}

function cancelAutoPreview(): void {
	if (autoPreviewTimer) clearTimeout(autoPreviewTimer);
	autoPreviewTimer = null;
	autoPreviewController?.abort();
	autoPreviewController = null;
	autoPreviewRevision++;
}
function scheduleLivePreview(): void {
	cancelAutoPreview();
	if (!livePreview.checked) {
		setCodeState('previewPaused', 'idle');
		return;
	}
	setCodeState('previewWaiting', 'idle');
	autoPreviewTimer = setTimeout(() => void renderLivePreview(), LIVE_PREVIEW_DELAY_MS);
}
function markPreviewDirty(): void {
	finalPdfReady = false;
	lastMeasures = null;
	measures.innerHTML = '';
	saveBtn.disabled = true;
	setViewerEnabled(Boolean(lastPdf), false);
	void renderSdkExample();
	scheduleLivePreview();
}
async function renderLivePreview(): Promise<void> {
	const revision = autoPreviewRevision;
	const job = await buildRepeatJob(false);
	if (revision !== autoPreviewRevision) return;
	if (!job) {
		setCodeState('previewBlocked', 'error');
		return;
	}
	autoPreviewController = new AbortController();
	setCodeState('previewUpdating', 'busy');
	try {
		const response = await fetch('/api/preview', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(job),
			signal: autoPreviewController.signal,
		});
		if (!response.ok) {
			if (revision === autoPreviewRevision) {
				setCodeState('previewBlocked', 'error');
				setStatus('previewBlocked', 'error');
			}
			return;
		}
		const pdf = await response.arrayBuffer();
		if (revision !== autoPreviewRevision) return;
		lastPdf = pdf;
		await renderViewer();
		if (revision !== autoPreviewRevision) return;
		setViewerEnabled(true, finalPdfReady);
		setCodeState('previewApplied', 'ok');
	} catch (error) {
		if (error instanceof DOMException && error.name === 'AbortError') return;
		if (revision === autoPreviewRevision) {
			setCodeState('previewBlocked', 'error');
			setStatus('previewBlocked', 'error');
		}
		void health();
	}
}

renderBtn.addEventListener('click', async () => {
	cancelAutoPreview();
	const job = await buildRepeatJob();
	if (!job) return;
	finalPdfReady = false;
	saveBtn.disabled = true;
	setViewerEnabled(Boolean(lastPdf), false);
	renderBtn.disabled = true;
	renderBtn.classList.add('is-busy');
	renderLabel.textContent = t('rendering', lang);
	setStatus('rendering', 'busy');
	try {
		const r = await fetch('/api/render', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(job) });
		if (!r.ok) {
			const j = await r.json() as { code: string; message: string };
			setStatus('errorPrefix', 'error', `: [${j.code}] ${j.message}`);
			return;
		}
		lastPdf = await r.arrayBuffer();
		const byteCount = lastPdf.byteLength;
		zoom = 1;
		fitMode = 'width';
		await renderViewer();
		finalPdfReady = true;
		saveBtn.disabled = false;
		setViewerEnabled(true, true);
		setCodeState('previewApplied', 'ok');
		setStatus('rendered', 'ok', ` (${byteCount} ${t('bytes', lang)})`);
		const ir = await fetch('/api/inspect');
		lastMeasures = await ir.json() as typeof lastMeasures;
		renderMeasures();
	} catch (e) {
		setStatus('errorPrefix', 'error', `: ${friendlyError(e)}`);
		void health();
	} finally {
		renderBtn.disabled = false;
		renderBtn.classList.remove('is-busy');
		renderLabel.textContent = t('renderBtn', lang);
	}
});

/* ---------- viewer: zoom, fullscreen, real-reader export ---------- */
function viewerSizing(): { width: number; height: number; gap: number; labelHeight: number } {
	const viewerStyle = getComputedStyle(viewerEl);
	const pagesStyle = getComputedStyle(pagesEl);
	const horizontalPadding = parseFloat(viewerStyle.paddingLeft) + parseFloat(viewerStyle.paddingRight);
	const verticalPadding = parseFloat(viewerStyle.paddingTop) + parseFloat(viewerStyle.paddingBottom);
	return {
		width: Math.max(180, viewerEl.clientWidth - horizontalPadding),
		height: Math.max(100, viewerEl.clientHeight - verticalPadding),
		gap: Number.parseFloat(pagesStyle.rowGap) || 16,
		labelHeight: 18,
	};
}
function renderFitMode(): void {
	for (const [button, mode] of [[fitBtn, 'width'], [fitPageHeightBtn, 'page-height'], [fitAllPagesBtn, 'document-height']] as const) {
		const active = fitMode === mode;
		button.classList.toggle('is-active', active);
		button.setAttribute('aria-pressed', String(active));
	}
	pagesEl.dataset.fitMode = fitMode;
}
function renderPageSummary(): void {
	pageCount.hidden = lastPageCount === 0;
	if (lastPageCount === 0) return;
	const unit = t(lastPageCount === 1 ? 'pageSingular' : 'pagePlural', lang);
	pageCount.textContent = `${lastPageCount} ${unit}`;
	pagesEl.querySelectorAll<HTMLElement>('.pdf-sheet').forEach((sheet, index) => {
		const label = `${t('pageSingular', lang)} ${index + 1} / ${lastPageCount}`;
		sheet.querySelector<HTMLElement>('.pdf-page-label')!.textContent = label;
		sheet.setAttribute('aria-label', label);
		sheet.querySelector('canvas')?.setAttribute('aria-label', label);
	});
}
async function renderViewer(): Promise<void> {
	if (!lastPdf) return;
	// slice(): pdf.js transfers the buffer; keep ours intact for re-zoom/export.
	const sizing = viewerSizing();
	const canvases = await renderPdfToCanvases(lastPdf.slice(0), sizing.width, zoom, {
		maxHeightPx: sizing.height,
		fitMode,
		pageGapPx: sizing.gap,
		pageLabelHeightPx: sizing.labelHeight,
	});
	lastPageCount = canvases.length;
	const sheets = canvases.map((canvas, index) => {
		const sheet = document.createElement('figure');
		sheet.className = 'pdf-sheet';
		const caption = document.createElement('figcaption');
		caption.className = 'pdf-page-label';
		caption.textContent = `${t('pageSingular', lang)} ${index + 1} / ${canvases.length}`;
		canvas.setAttribute('role', 'img');
		canvas.setAttribute('aria-label', caption.textContent);
		sheet.setAttribute('aria-label', caption.textContent);
		sheet.append(caption, canvas);
		return sheet;
	});
	pagesEl.replaceChildren(...sheets);
	frameEmpty.classList.add('hidden');
	zoomLevel.textContent = `${Math.round(zoom * 100)}%`;
	renderFitMode();
	renderPageSummary();
}
function setViewerEnabled(on: boolean, exportable = false): void {
	for (const b of [zoomOutBtn, zoomInBtn, fitBtn, fitPageHeightBtn, fitAllPagesBtn, resetViewBtn, fullscreenBtn]) b.disabled = !on;
	for (const a of [openPdf, downloadPdf]) a.classList.toggle('disabled', !exportable);
}
function applyZoom(z: number): void {
	zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
	void renderViewer();
}
function applyFitMode(mode: PdfFitMode): void {
	fitMode = mode;
	zoom = 1;
	void renderViewer();
}
zoomOutBtn.addEventListener('click', () => applyZoom(zoom / 1.25));
zoomInBtn.addEventListener('click', () => applyZoom(zoom * 1.25));
fitBtn.addEventListener('click', () => applyFitMode('width'));
fitPageHeightBtn.addEventListener('click', () => applyFitMode('page-height'));
fitAllPagesBtn.addEventListener('click', () => applyFitMode('document-height'));
resetViewBtn.addEventListener('click', () => applyFitMode('width'));
fullscreenBtn.addEventListener('click', () => {
	if (document.fullscreenElement) void document.exitFullscreen();
	else void resultPanel.requestFullscreen?.();
});
document.addEventListener('fullscreenchange', () => {
	// Re-fit the pages to the new viewer size after entering/leaving fullscreen.
	setTimeout(() => void renderViewer(), 60);
});
let viewerResizeTimer: ReturnType<typeof setTimeout> | null = null;
new ResizeObserver(() => {
	if (!lastPdf) return;
	if (viewerResizeTimer) clearTimeout(viewerResizeTimer);
	viewerResizeTimer = setTimeout(() => void renderViewer(), 120);
}).observe(viewerEl);
for (const a of [openPdf, downloadPdf]) {
	a.addEventListener('click', (ev) => {
		if (!lastPdf || !finalPdfReady) { ev.preventDefault(); setStatus('noPdfYet', 'error'); }
	});
}

/* ---------- save ---------- */
saveBtn.addEventListener('click', () => { saveDialog.showModal(); savePath.focus(); });
$<HTMLButtonElement>('saveCancel').addEventListener('click', () => saveDialog.close());
$<HTMLButtonElement>('saveConfirm').addEventListener('click', async () => {
	const path = savePath.value.trim();
	if (!path) { savePath.focus(); return; }
	try {
		const r = await fetch('/api/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path, overwrite: overwrite.checked }) });
		const j = await r.json() as { ok: boolean; path?: string; code?: string; message?: string };
		saveDialog.close();
		if (j.ok) setStatus('saved', 'ok', ` ${j.path}`);
		else setStatus('errorPrefix', 'error', `: [${j.code}] ${j.message}`);
	} catch (e) { saveDialog.close(); setStatus('errorPrefix', 'error', `: ${friendlyError(e)}`); }
});

/* ---------- init ---------- */
livePreview.checked = localStorage.getItem('yampdf-live-preview') !== '0';
wireEditor(html, htmlHl, highlightHtml);
wireEditor(css, cssHl, highlightCss);
for (const sel of [examplesSel, langSel, themeSel, styleType, size, customSizeUnit, repeatModeSel, repeatPresetSel, sdkLangSel]) {
	dds.push(enhanceDropdown(sel, sel === examplesSel ? { placeholder: t('examplesPlaceholder', lang) } : {}));
}
wireFoldouts();
mountIcons();
applyI18n();
applyTheme();
setViewerEnabled(false);
syncRepeatVisibility();
syncSizeVisibility();
formatStyleBtn.disabled = styleType.value === 'sass';
applyRepeatPreset('product-label', false);
// First visit: load the first built-in example so the tool is never empty.
if (!localStorage.getItem('yampdf-visited')) {
	localStorage.setItem('yampdf-visited', '1');
	loadExample('label');
	examplesSel.value = 'label';
	setStatus('nothingYet');
}
void health();
