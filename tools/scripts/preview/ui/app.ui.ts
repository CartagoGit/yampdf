// YamPdf preview UI (TS per tools convention §3.1; Bun.build bundles it).
// i18n en/es · 3 token themes · transitions · editor highlight + Prettier
// format + examples gallery · friendly errors (never raw TypeError).
import { STRINGS, LANGS, t, type Lang, type StringKey } from './i18n.ui.ts';
import { highlightHtml, highlightCss } from './highlight.ui.ts';
import { formatHtml, formatCss } from './format.ui.ts';
import { allExamples, saveUserExample, loadUserExamples, type Example, type StorageAdapter } from './examples.ui.ts';
import { renderPdfToCanvases } from './pdfview.ui.ts';
import { enhanceDropdown, type Dropdown } from './dropdown.ui.ts';
import { footerHtml } from './footer.ui.ts';
import { uiIcon, type UiIconName } from './icons.ui.ts';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const html = $<HTMLTextAreaElement>('html');
const css = $<HTMLTextAreaElement>('css');
const htmlHl = $<HTMLPreElement>('htmlHl');
const cssHl = $<HTMLPreElement>('cssHl');
const size = $<HTMLSelectElement>('size');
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
const viewerEl = $<HTMLDivElement>('viewer');
const resultPanel = document.querySelector('.result-panel') as HTMLElement;
const zoomOutBtn = $<HTMLButtonElement>('zoomOut');
const zoomInBtn = $<HTMLButtonElement>('zoomIn');
const fitBtn = $<HTMLButtonElement>('fitWidth');
const fullscreenBtn = $<HTMLButtonElement>('fullscreen');
const zoomLevel = $<HTMLSpanElement>('zoomLevel');
const openPdf = $<HTMLAnchorElement>('openPdf');
const downloadPdf = $<HTMLAnchorElement>('downloadPdf');
const appFooter = $<HTMLElement>('appFooter');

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
let themeTransitionTimer: ReturnType<typeof setTimeout> | null = null;
const ZOOM_MIN = 0.4, ZOOM_MAX = 4;

// Custom accessible dropdowns over the native selects (values/listeners stay).
const dds: Dropdown[] = [];
function syncDropdowns(): void { for (const d of dds) d.refresh(); }
function mountIcons(): void {
	document.querySelectorAll<HTMLElement>('[data-ui-icon]').forEach((slot) => {
		const name = slot.dataset.uiIcon as UiIconName | undefined;
		if (name) slot.innerHTML = uiIcon(name);
	});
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
	renderStatus();
	fillExamples();
	syncDropdowns();
	appFooter.innerHTML = footerHtml(lang);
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
	ta.addEventListener('input', update);
	ta.addEventListener('scroll', () => { pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; });
	ta.addEventListener('keydown', (ev) => {
		if (ev.key === 'Tab') {
			ev.preventDefault();
			const s = ta.selectionStart;
			ta.setRangeText('  ', s, ta.selectionEnd, 'end');
			update();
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
	size.value = ex.size;
	syncHighlight(html, htmlHl, highlightHtml);
	syncHighlight(css, cssHl, highlightCss);
	examplesSel.value = id;
	syncDropdowns();
	setStatus('exampleLoaded', 'ok', `: ${ex.name[lang] || ex.name.en}`);
}
examplesSel.addEventListener('change', () => { if (examplesSel.value) loadExample(examplesSel.value); });
$<HTMLButtonElement>('saveExample').addEventListener('click', () => {
	exampleName.value = '';
	exampleDialog.showModal();
	exampleName.focus();
});
$<HTMLButtonElement>('exampleCancel').addEventListener('click', () => exampleDialog.close());
$<HTMLButtonElement>('exampleConfirm').addEventListener('click', () => {
	const name = exampleName.value.trim();
	if (!name) { exampleName.focus(); return; }
	saveUserExample(storage, { name: { en: name, es: name }, html: html.value, css: css.value, size: size.value });
	exampleDialog.close();
	fillExamples();
	setStatus('exampleSaved', 'ok', `: ${name}`);
});

/* ---------- format (real Prettier) ---------- */
async function runFormat(ta: HTMLTextAreaElement, pre: HTMLPreElement, fn: (s: string) => Promise<string>, hl: (s: string) => string): Promise<void> {
	setStatus('formatting', 'busy');
	try {
		ta.value = await fn(ta.value);
		syncHighlight(ta, pre, hl);
		setStatus('formatted', 'ok');
	} catch {
		setStatus('formatError', 'error');
	}
}
$<HTMLButtonElement>('formatHtml').addEventListener('click', () => void runFormat(html, htmlHl, formatHtml, highlightHtml));
$<HTMLButtonElement>('formatCss').addEventListener('click', () => void runFormat(css, cssHl, formatCss, highlightCss));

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
function sizeValue(): string | [string, string] {
	syncDropdowns(); // programmatic size.value writes (examples) reach the styled button
	return size.value === '100x50' ? ['100mm', '50mm'] : size.value;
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
const countField = $<HTMLLabelElement>('countField');
const dataFields = $<HTMLDivElement>('dataFields');
function syncRepeatVisibility(): void {
	const m = repeatModeSel.value;
	countField.hidden = m !== 'count';
	dataFields.hidden = m !== 'data';
}
repeatModeSel.addEventListener('change', syncRepeatVisibility);

interface RepeatDoc { html: string; styles?: { type: string; content?: string; file?: string }[]; size?: string | [string, string] }
/** Build the neutral job for the current repeat mode. The data+template
 * callback runs HERE (browser host) — never shipped to the engine, exactly
 * like the SDK contract. Errors cancel with a friendly status. */
function buildRepeatJob(): Record<string, unknown> | null {
	const mode = repeatModeSel.value;
	if (mode !== 'data' && !html.value.trim()) {
		setStatus('emptyHtml', 'error');
		return null;
	}
	const base = { html: html.value, styles: [{ type: 'css', content: css.value }], size: sizeValue() };
	if (mode === 'count') {
		const count = Math.max(1, Math.min(1000, Math.floor(Number(repeatCountInput.value) || 1)));
		return { ...base, contractVersion: 0, operation: 'repeat', repeat: { count } };
	}
	if (mode === 'data') {
		let data: unknown[];
		try { data = JSON.parse(repeatDataTa.value); } catch { setStatus('repeatBadData', 'error'); return null; }
		if (!Array.isArray(data)) { setStatus('repeatBadData', 'error'); return null; }
		let fn: (item: unknown, index: number) => RepeatDoc;
		try {
			fn = new Function('item', 'index', repeatTemplateTa.value) as typeof fn;
		} catch (e) {
			setStatus('repeatBadTemplate', 'error', `: ${String((e as Error).message ?? e).slice(0, 160)}`);
			return null;
		}
		const documents: RepeatDoc[] = [];
		for (let i = 0; i < data.length; i++) {
			try { documents.push(fn(data[i], i)); }
			catch (e) {
				setStatus('repeatCancelled', 'error', ` — ${t('repeatBadTemplate', lang)} ${i}: ${String((e as Error).message ?? e).slice(0, 160)}`);
				return null;
			}
		}
		return { contractVersion: 0, operation: 'renderBatch', documents: documents.map((d) => ({ ...d, contractVersion: 0, operation: 'render' })) };
	}
	return { ...base, contractVersion: 0, operation: 'render' };
}

renderBtn.addEventListener('click', async () => {
	const job = buildRepeatJob();
	if (!job) return;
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
		await renderViewer();
		saveBtn.disabled = false;
		setViewerEnabled(true);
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
function fitWidthPx(): number {
	return Math.max(280, viewerEl.clientWidth - 40);
}
async function renderViewer(): Promise<void> {
	if (!lastPdf) return;
	// slice(): pdf.js transfers the buffer; keep ours intact for re-zoom/export.
	const canvases = await renderPdfToCanvases(lastPdf.slice(0), fitWidthPx(), zoom);
	pagesEl.replaceChildren(...canvases);
	frameEmpty.classList.add('hidden');
	zoomLevel.textContent = `${Math.round(zoom * 100)}%`;
}
function setViewerEnabled(on: boolean): void {
	for (const b of [zoomOutBtn, zoomInBtn, fitBtn, fullscreenBtn]) b.disabled = !on;
	for (const a of [openPdf, downloadPdf]) a.classList.toggle('disabled', !on);
}
function applyZoom(z: number): void {
	zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
	void renderViewer();
}
zoomOutBtn.addEventListener('click', () => applyZoom(zoom / 1.25));
zoomInBtn.addEventListener('click', () => applyZoom(zoom * 1.25));
fitBtn.addEventListener('click', () => applyZoom(1));
fullscreenBtn.addEventListener('click', () => {
	if (document.fullscreenElement) void document.exitFullscreen();
	else void resultPanel.requestFullscreen?.();
});
document.addEventListener('fullscreenchange', () => {
	// Re-fit the pages to the new viewer width after entering/leaving fullscreen.
	setTimeout(() => void renderViewer(), 60);
});
for (const a of [openPdf, downloadPdf]) {
	a.addEventListener('click', (ev) => {
		if (!lastPdf) { ev.preventDefault(); setStatus('noPdfYet', 'error'); }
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
wireEditor(html, htmlHl, highlightHtml);
wireEditor(css, cssHl, highlightCss);
for (const sel of [examplesSel, langSel, themeSel, size, repeatModeSel]) {
	dds.push(enhanceDropdown(sel, sel === examplesSel ? { placeholder: t('examplesPlaceholder', lang) } : {}));
}
mountIcons();
applyI18n();
applyTheme();
setViewerEnabled(false);
syncRepeatVisibility();
// First visit: load the first built-in example so the tool is never empty.
if (!localStorage.getItem('yampdf-visited')) {
	localStorage.setItem('yampdf-visited', '1');
	loadExample('label');
	examplesSel.value = 'label';
	setStatus('nothingYet');
}
void health();
