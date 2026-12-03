// YamPdf preview inspector UI logic (TS per tools convention §3.1; Bun.build
// generates the served browser bundle). i18n en/es + light/dark brand themes.
import { STRINGS, LANGS, t, type Lang, type StringKey } from './i18n.ui.ts';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const html = $<HTMLTextAreaElement>('html');
const css = $<HTMLTextAreaElement>('css');
const size = $<HTMLSelectElement>('size');
const renderBtn = $<HTMLButtonElement>('render');
const saveBtn = $<HTMLButtonElement>('save');
const status = $<HTMLParagraphElement>('status');
const frame = $<HTMLIFrameElement>('frame');
const measures = $<HTMLTableElement>('measures').querySelector('tbody')!;
const langSel = $<HTMLSelectElement>('lang');
const themeSel = $<HTMLSelectElement>('theme');
const engineEl = $<HTMLSpanElement>('engine');
const dialog = $<HTMLDialogElement>('saveDialog');
const savePath = $<HTMLInputElement>('savePath');
const overwrite = $<HTMLInputElement>('overwrite');

let lang: Lang = (localStorage.getItem('yampdf-lang') as Lang) || (navigator.language.startsWith('es') ? 'es' : 'en');
if (!LANGS.includes(lang)) lang = 'en';
let theme = localStorage.getItem('yampdf-theme') || 'light';
let lastBlobUrl: string | null = null;
let lastBytes = 0;
let lastMeasures: { pages: number; boxesMm: { w: number; h: number }[]; encrypted: boolean } | null = null;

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

function applyI18n(): void {
	document.documentElement.lang = lang;
	document.querySelectorAll('[data-i18n]').forEach((el) => {
		const key = el.getAttribute('data-i18n') as StringKey;
		if (key in STRINGS) el.textContent = t(key, lang);
	});
	document.title = t('title', lang);
}
function applyTheme(): void {
	document.documentElement.setAttribute('data-theme', theme);
	themeSel.value = theme;
}
function setStatus(key: StringKey, isError = false, suffix = ''): void {
	status.textContent = t(key, lang) + suffix;
	status.classList.toggle('error', isError);
}

langSel.value = lang;
langSel.addEventListener('change', () => {
	lang = langSel.value as Lang;
	localStorage.setItem('yampdf-lang', lang);
	applyI18n();
	renderMeasures();
	void health();
});
themeSel.addEventListener('change', () => {
	theme = themeSel.value;
	localStorage.setItem('yampdf-theme', theme);
	applyTheme();
});

async function health(): Promise<void> {
	try {
		const r = await fetch('/api/health');
		const j = await r.json() as { engine: { available: boolean; version: string | null } };
		engineEl.textContent = `${t('engine', lang)}: ${j.engine.available ? `${j.engine.version ?? ''} ${t('available', lang)}` : t('unavailable', lang)}`;
	} catch { engineEl.textContent = ''; }
}

function sizeValue(): string | [string, string] {
	const v = size.value;
	if (v === '100x50') return ['100mm', '50mm'];
	return v; // 'css' | 'A4' | 'A5' | 'Letter'
}

renderBtn.addEventListener('click', async () => {
	renderBtn.disabled = true;
	setStatus('rendering');
	try {
		const job = {
			html: html.value,
			styles: [{ type: 'css', content: css.value }],
			size: sizeValue(),
		};
		const r = await fetch('/api/render', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(job) });
		if (!r.ok) {
			const j = await r.json() as { code: string; message: string };
			setStatus('errorPrefix', true, `: [${j.code}] ${j.message}`);
			return;
		}
		const pdf = await r.blob();
		lastBytes = pdf.size;
		if (lastBlobUrl) URL.revokeObjectURL(lastBlobUrl);
		lastBlobUrl = URL.createObjectURL(pdf);
		frame.src = lastBlobUrl;
		saveBtn.disabled = false;
		setStatus('rendered', false, ` (${lastBytes} ${t('bytes', lang)})`);
		await showMeasures();
	} catch (e) {
		setStatus('errorPrefix', true, `: ${String(e)}`);
	} finally { renderBtn.disabled = false; }
});

async function showMeasures(): Promise<void> {
	const r = await fetch('/api/inspect');
	lastMeasures = await r.json() as { pages: number; boxesMm: { w: number; h: number }[]; encrypted: boolean };
	renderMeasures();
}

saveBtn.addEventListener('click', () => dialog.showModal());
$<HTMLButtonElement>('saveCancel').addEventListener('click', () => dialog.close());
$<HTMLButtonElement>('saveConfirm').addEventListener('click', async () => {
	const path = savePath.value.trim();
	if (!path) return;
	try {
		const r = await fetch('/api/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path, overwrite: overwrite.checked }) });
		const j = await r.json() as { ok: boolean; path?: string; code?: string; message?: string };
		dialog.close();
		if (j.ok) setStatus('saved', false, ` ${j.path}`);
		else setStatus('errorPrefix', true, `: [${j.code}] ${j.message}`);
	} catch (e) { dialog.close(); setStatus('errorPrefix', true, `: ${String(e)}`); }
});

applyI18n();
applyTheme();
void health();