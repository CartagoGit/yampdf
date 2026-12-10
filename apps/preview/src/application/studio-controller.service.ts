// YamPdf preview UI (TS per tools convention §3.1; Bun.build bundles it).
// i18n en/es · 3 token themes · transitions · editor highlight + Prettier
// format + examples gallery · friendly errors (never raw TypeError).
import { STRINGS, LANGS, t, type Lang, type StringKey } from '../client/i18n.ui.ts';
import { highlightHtml, highlightCss, highlightJson, highlightCallback } from '../client/highlight.ui.ts';
import { formatHtml, formatStyle } from '../client/format.ui.ts';
import { sourceDiagnosticFromError, validateBrowserProjectionSource, validateHtmlSource, validateJsonArraySource, validateStyleSource, type SourceDiagnostic } from '../client/code-diagnostics.ui.ts';
import type { StorageAdapter, StyleLanguage } from '../client/examples.ui.ts';
import { createNeutralPublicationIdentity, createPublicationIdentity, type PublicationIdentity } from '../client/publication-identity.model.ts';
import { destroyPdfRenderCache } from '../client/pdfview.ui.ts';
import { PdfViewerController, type PreparedViewer } from '../client/components/pdf-viewer.controller.ts';
import { formatByteSize } from '../client/file-size.ui.ts';
import { documentProtectionMetadata, formatRenderDuration, groupPageMeasurements } from '../client/document-metrics.ui.ts';
import { enhanceDropdown, type Dropdown } from '../client/dropdown.ui.ts';
import { footerHtml } from '../client/footer.ui.ts';
import { mountTechnologyIcons, preloadTechnologyIcons, uiIcon, type UiIconName } from '../client/icons.ui.ts';
import type { SdkLanguage } from '../client/sdk-examples.ui.ts';
import type { NeutralJob } from '../client/sdk-files.ui.ts';
import { languageOptionRecords, operationOptionRecords, parseCapabilityCatalog } from '../client/capability-catalog.model.ts';
import { DataFeatureService } from '../features/data/data-feature.service.ts';
import { SummaryFeatureService } from '../features/summary/summary-feature.service.ts';
import { TemplateFeatureService } from '../features/templates/template-feature.service.ts';
import type { CompiledCapabilityCatalog } from '../../../../libs/capabilities/capability.model.ts';
import { pageSizeControlState, resolvePageSize, type PageSize, type PageSizeUnit } from '../client/page-size.ui.ts';
import {
	decodeProjectionPdf,
	isServerProjection,
	projectionRuntimeForSdk,
	runServerProjection,
	validateProjectionDraft,
	validateServerProjection,
} from '../client/projection-adapter.ui.ts';
import { DocumentStateStore, migrateRepeatState, repeatModeForState, type DocumentStatePatch, type DocumentStyleType } from '../client/document-state.model.ts';
import { h, render } from 'preact';
import * as pdfjs from 'pdfjs-dist/build/pdf.mjs';
import { PreviewCommandService } from './preview-command.service.ts';
import { AppShellComponent } from '../client/components/app-shell.component.tsx';
import { DataPresetDialog } from '../client/components/data-workspace.component.tsx';
import { FooterStatusComponent } from '../client/components/footer-status.component.tsx';
import { TemplateWorkspaceComponent } from '../client/components/template-workspace.component.tsx';
import { ViewerProgressComponent } from '../client/components/viewer-progress.component.tsx';

const appShellMount = document.querySelector<HTMLElement>('.app-shell');
const exampleDialogMount = document.getElementById('exampleDialog');
const dataDialogMount = document.getElementById('dataDialog');
if (appShellMount) {
	appShellMount.replaceChildren();
	render(h(AppShellComponent, null), appShellMount);
}
if (exampleDialogMount) render(h(TemplateWorkspaceComponent, null), exampleDialogMount);
if (dataDialogMount) render(h(DataPresetDialog, null), dataDialogMount);

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const html = $<HTMLTextAreaElement>('html');
const css = $<HTMLTextAreaElement>('css');
const htmlHl = $<HTMLPreElement>('htmlHl');
const cssHl = $<HTMLPreElement>('cssHl');
const htmlErrorMarker = $<HTMLSpanElement>('htmlErrorMarker');
const cssErrorMarker = $<HTMLSpanElement>('cssErrorMarker');
const htmlDiagnostic = $<HTMLParagraphElement>('htmlDiagnostic');
const cssDiagnostic = $<HTMLParagraphElement>('cssDiagnostic');
const styleType = $<HTMLSelectElement>('styleType');
const formatStyleBtn = $<HTMLButtonElement>('formatCss');
const size = $<HTMLSelectElement>('size');
const customSizeFields = $<HTMLDivElement>('customSizeFields');
const customSizeWidth = $<HTMLInputElement>('customSizeWidth');
const customSizeHeight = $<HTMLInputElement>('customSizeHeight');
const customSizeUnit = $<HTMLSelectElement>('customSizeUnit');
const renderBtn = $<HTMLButtonElement>('render');
const renderLabel = $<HTMLSpanElement>('renderLabel');
const status = $<HTMLParagraphElement>('status');
const formatState = $<HTMLSpanElement>('formatState');
const measures = $<HTMLTableElement>('measures').querySelector('tbody')!;
const measurementState = $<HTMLParagraphElement>('measurementState');
const langSel = $<HTMLSelectElement>('lang');
const themeSel = $<HTMLSelectElement>('theme');
const examplesSel = $<HTMLSelectElement>('examples');
const templateDirtyBadge = $<HTMLElement>('templateDirtyBadge');
const viewerEl = $<HTMLDivElement>('viewer');
const viewerProgressMount = document.createElement('span');
viewerProgressMount.id = 'viewerProgressMount';
viewerProgressMount.className = 'viewer-progress-mount';
viewerEl.parentElement!.append(viewerProgressMount);
const appFooter = $<HTMLElement>('appFooter');
const livePreview = $<HTMLInputElement>('livePreview');
const sdkLangSel = $<HTMLSelectElement>('sdkLang');
const operationType = $<HTMLSelectElement>('operationType');
const operationCapabilitySummary = $<HTMLElement>('operationCapabilitySummary');
const templateOperationGroups = $<HTMLElement>('templateOperationGroups');
let installedCapabilityCatalog: CompiledCapabilityCatalog | null = null;

const storage: StorageAdapter = {
	get: (k) => localStorage.getItem(k),
	set: (k, v) => localStorage.setItem(k, v),
};

interface PdfSessionInfo {
	readonly pages: number;
	readonly boxesMm: { readonly w: number; readonly h: number }[];
	readonly encrypted: boolean;
}

interface SessionGeneration {
	readonly byteLength: number;
	readonly sourceByteLength: number;
	readonly renderDurationMs: number;
	readonly sourceRenderCount: number;
	readonly finalPageCount: number;
	readonly publicationId: string;
	readonly templateId: string | null;
	readonly applicationIntentId: string | null;
	readonly publicationIndependentToken: string;
	readonly generationRevision: number;
	readonly pdfSha256: string;
}

interface CommittedPublicationSnapshot {
	readonly publicationIdentity: PublicationIdentity;
	readonly publicationId: string;
	readonly generationRevision: number;
	readonly pdf: ArrayBuffer;
	readonly byteLength: number;
	readonly info: PdfSessionInfo;
	readonly job: Record<string, unknown>;
	readonly generation: SessionGeneration;
}

function publicationIntentToken(): string {
	return globalThis.crypto?.randomUUID?.() ?? `preview-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}
function samePublicationIdentity(left: PublicationIdentity, right: PublicationIdentity): boolean {
	return left.templateId === right.templateId
		&& left.applicationIntentId === right.applicationIntentId
		&& left.publicationIndependentToken === right.publicationIndependentToken;
}
let expectedPublicationIdentity = createNeutralPublicationIdentity(publicationIntentToken());
function setExpectedPublicationIdentity(identity: PublicationIdentity): void {
	expectedPublicationIdentity = identity;
	document.documentElement.dataset.expectedTemplateId = identity.templateId ?? '';
	document.documentElement.dataset.expectedTemplateApplicationId = identity.applicationIntentId ?? '';
	document.documentElement.dataset.expectedPublicationToken = identity.publicationIndependentToken;
}
setExpectedPublicationIdentity(expectedPublicationIdentity);

let lang: Lang = (localStorage.getItem('yampdf-lang') as Lang) || (navigator.language.startsWith('es') ? 'es' : 'en');
if (!LANGS.includes(lang)) lang = 'en';
let theme = localStorage.getItem('yampdf-theme') || 'brand';
if (!['brand', 'light', 'dark'].includes(theme)) theme = 'brand';
let lastMeasures: PdfSessionInfo | null = null;
let lastStatus: { key: StringKey; kind: '' | 'ok' | 'error' | 'busy'; suffix: string } = { key: 'nothingYet', kind: '', suffix: '' };
let lastFormatState: { key: StringKey; kind: 'ok' | 'error' | 'busy' } | null = null;
let lastHtmlDiagnostic: SourceDiagnostic | null = null;
let lastCssDiagnostic: SourceDiagnostic | null = null;
let finalPdf: ArrayBuffer | null = null;
let committedPublicationSnapshot: Readonly<CommittedPublicationSnapshot> | null = null;
let themeTransitionTimer: ReturnType<typeof setTimeout> | null = null;
let autoPreviewTimer: ReturnType<typeof setTimeout> | null = null;
let autoPreviewController: AbortController | null = null;
let autoPreviewRevision = 0;
let finalRenderController: AbortController | null = null;
let finalPdfReady = false;
let measurementsCurrent = false;
let lastCodeState: { key: StringKey; kind: 'idle' | 'busy' | 'ok' | 'error' } = { key: 'previewIdle', kind: 'idle' };
const pdfViewer = new PdfViewerController({
	language: () => lang,
	reportFailure: reportViewerFailure,
	setStatus,
});
const HOT_RELOAD_SNAPSHOT_KEY = 'yampdf-hot-reload-snapshot';
const LIVE_PREVIEW_DELAY_MS = 1000;

// Custom accessible dropdowns over the native selects (values/listeners stay).
const dds: Dropdown[] = [];
function syncDropdowns(): void { for (const d of dds) d.refresh(); }
function mountIcons(): void {
	document.querySelectorAll<HTMLElement>('[data-ui-icon]').forEach((slot) => {
		const name = slot.dataset.uiIcon as UiIconName | undefined;
		if (name) slot.innerHTML = uiIcon(name);
	});
	mountTechnologyIcons();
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
	const footerStatusMount = document.getElementById('footerStatusMount');
	if (footerStatusMount) {
		render(h(FooterStatusComponent, { kind: lastCodeState.kind, label: t(lastCodeState.key, lang) }), footerStatusMount);
	}
	render(h(ViewerProgressComponent, { kind: lastCodeState.kind }), viewerProgressMount);
}
function renderAppFooter(): void {
	appFooter.innerHTML = footerHtml(lang);
	const sessionStatus = appFooter.querySelector<HTMLElement>('.f-session-status');
	const footerStatusMount = document.createElement('span');
	footerStatusMount.id = 'footerStatusMount';
	footerStatusMount.className = 'footer-status-mount';
	sessionStatus?.append(footerStatusMount);
	renderCodeState();
}
function setCodeState(key: StringKey, kind: typeof lastCodeState.kind): void {
	lastCodeState = { key, kind };
	renderCodeState();
}

function operationFieldText(operation: CompiledCapabilityCatalog['operations'][number]): string {
	const required = operation.requiredFields.filter((field) => field !== 'contractVersion' && field !== 'operation');
	const optional = operation.optionalFields;
	return `${t('operationRequiredFields', lang)}: ${required.join(', ') || '—'} · ${t('operationOptionalFields', lang)}: ${optional.join(', ') || '—'}`;
}

function selectCapabilityOperation(operationId: string, persist = true): void {
	if (!installedCapabilityCatalog) return;
	const operation = installedCapabilityCatalog.operations.find((candidate) => candidate.id === operationId);
	if (!operation) return;
	operationType.value = operation.id;
	const capabilitySummary = operationFieldText(operation);
	operationCapabilitySummary.textContent = capabilitySummary;
	operationType.title = capabilitySummary;
	document.documentElement.dataset.selectedOperation = operation.id;
	if (persist) localStorage.setItem('yampdf-operation', operation.id);
	for (const button of templateOperationGroups.querySelectorAll<HTMLButtonElement>('[data-operation-id]')) {
		button.classList.toggle('template-operations__chip--active', button.dataset.operationId === operation.id);
	}
}

function languageGroupLabel(transport: CompiledCapabilityCatalog['languages'][number]['transport']): string {
	if (transport === 'local-http') return t('sdkBrowserGroup', lang);
	if (transport === 'c-abi') return t('sdkAbiGroup', lang);
	return t('sdkBackendGroup', lang);
}

function capabilityLanguageIcon(languageId: string): string | null {
	const base = languageId.replace(/^web-/u, '');
	const icons: Record<string, string> = {
		ts: '/assets/preview/icons/typescript.svg',
		js: '/assets/preview/icons/javascript.svg',
		php: '/assets/preview/icons/php.svg',
		python: '/assets/preview/icons/python.svg',
		c: '/assets/preview/icons/c.svg',
	};
	return icons[base] ?? null;
}

function populateCapabilityLanguages(
	select: HTMLSelectElement,
	catalog: CompiledCapabilityCatalog,
	backendGroupId: string,
	browserGroupId: string,
): void {
	const selected = select.value;
	const backend = document.createElement('optgroup');
	backend.id = backendGroupId;
	backend.label = t('sdkBackendGroup', lang);
	const browser = document.createElement('optgroup');
	browser.id = browserGroupId;
	browser.label = t('sdkBrowserGroup', lang);
	const abi = document.createElement('optgroup');
	abi.label = t('sdkAbiGroup', lang);
	for (const language of languageOptionRecords(catalog)) {
		const option = document.createElement('option');
		option.value = language.id;
		option.textContent = `${language.title} · ${languageGroupLabel(language.transport)}`;
		const iconSrc = capabilityLanguageIcon(language.id);
		if (iconSrc) option.dataset.iconSrc = iconSrc;
		if (language.transport === 'local-http') browser.append(option);
		else if (language.transport === 'c-abi') abi.append(option);
		else backend.append(option);
	}
	select.replaceChildren(backend, abi, browser);
	select.disabled = catalog.languages.length === 0;
	select.value = catalog.languages.some((language) => language.id === selected) ? selected : catalog.languages[0]?.id ?? '';
}

function populateCapabilityOperations(catalog: CompiledCapabilityCatalog): void {
	operationType.replaceChildren();
	templateOperationGroups.replaceChildren();
	const groups = new Map<string, HTMLOptGroupElement>();
	for (const record of operationOptionRecords(catalog)) {
		let group = groups.get(record.operation.group);
		if (!group) {
			group = document.createElement('optgroup');
			group.label = record.operation.group;
			groups.set(record.operation.group, group);
			operationType.append(group);
		}
		const option = document.createElement('option');
		option.value = record.operation.id;
		option.textContent = record.operation.title;
		option.dataset.group = record.operation.group;
		group.append(option);
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'template-operations__chip';
		button.dataset.operationId = record.operation.id;
		button.textContent = record.operation.title;
		button.addEventListener('click', () => selectCapabilityOperation(record.operation.id));
		templateOperationGroups.append(button);
	}
	operationType.disabled = catalog.operations.length === 0;
	const stored = localStorage.getItem('yampdf-operation');
	selectCapabilityOperation(catalog.operations.some((operation) => operation.id === stored) ? stored! : 'render', false);
}

async function installPreviewCapabilities(): Promise<void> {
	try {
		const response = await fetch('/api/capabilities', { cache: 'no-store' });
		if (!response.ok) throw new Error(`capabilities ${response.status}`);
		installedCapabilityCatalog = parseCapabilityCatalog(await response.json());
		populateCapabilityLanguages(sdkLangSel, installedCapabilityCatalog, 'sdkBackendGroup', 'sdkBrowserGroup');
		populateCapabilityLanguages(summaryFeature.languageSelect, installedCapabilityCatalog, 'summaryBackendGroup', 'summaryBrowserGroup');
		populateCapabilityOperations(installedCapabilityCatalog);
	} catch (error) {
		console.error('[preview capabilities]', error);
		operationType.disabled = true;
		operationCapabilitySummary.textContent = t('operationUnavailable', lang);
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
	$<HTMLOptGroupElement>('sdkBackendGroup').label = t('sdkBackendGroup', lang);
	$<HTMLOptGroupElement>('sdkBrowserGroup').label = t('sdkBrowserGroup', lang);
	$<HTMLOptGroupElement>('summaryBackendGroup').label = t('sdkBackendGroup', lang);
	$<HTMLOptGroupElement>('summaryBrowserGroup').label = t('sdkBrowserGroup', lang);
	document.title = t('title', lang);
	renderMeasures();
	pdfViewer.refreshLabels();
	renderStatus();
	renderFormatState();
	renderSourceDiagnostics();
	renderProjectionDiagnostics();
	templateFeature.fillExamples();
	dataFeature.fillDataPresets();
	summaryFeature.render();
	if (installedCapabilityCatalog) selectCapabilityOperation(operationType.value, false);
	if (templateFeature.isDialogOpen) templateFeature.renderTemplateManager();
	if (dataFeature.isDialogOpen) dataFeature.renderDataPresetManager();
	syncDropdowns();
	renderAppFooter();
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
function renderFormatState(): void {
	formatState.hidden = lastFormatState === null;
	if (!lastFormatState) return;
	formatState.textContent = t(lastFormatState.key, lang);
	formatState.className = `format-state ${lastFormatState.kind}`;
}
function setFormatState(key: StringKey | null, kind: 'ok' | 'error' | 'busy' = 'ok'): void {
	lastFormatState = key ? { key, kind } : null;
	renderFormatState();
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
type DiagnosticLabelKey = 'htmlDiagnosticLabel' | 'styleDiagnosticLabel' | 'dataDiagnosticLabel' | 'projectionDiagnosticLabel';

function diagnosticText(label: DiagnosticLabelKey, diagnostic: SourceDiagnostic): string {
	const location = diagnostic.line
		? ` · ${t('diagnosticLine', lang)} ${diagnostic.line}${diagnostic.column ? `, ${t('diagnosticColumn', lang)} ${diagnostic.column}` : ''}`
		: '';
	return `${t(label, lang)}${location}: ${diagnostic.message}`;
}

function positionEditorMarker(input: HTMLTextAreaElement, marker: HTMLSpanElement, diagnostic: SourceDiagnostic | null): void {
	if (!diagnostic) { marker.hidden = true; return; }
	const style = getComputedStyle(input);
	const lineHeight = Number.parseFloat(style.lineHeight) || 19;
	const paddingTop = Number.parseFloat(style.paddingTop) || 0;
	marker.style.setProperty('--diagnostic-top', `${paddingTop + Math.max(0, (diagnostic.line ?? 1) - 1) * lineHeight - input.scrollTop}px`);
	marker.hidden = false;
}

function renderEditorDiagnostic(
	input: HTMLTextAreaElement,
	marker: HTMLSpanElement,
	message: HTMLParagraphElement | null,
	label: DiagnosticLabelKey,
	diagnostic: SourceDiagnostic | null,
): void {
	const invalid = diagnostic !== null;
	input.setAttribute('aria-invalid', String(invalid));
	input.closest('.editor')?.classList.toggle('has-error', invalid);
	positionEditorMarker(input, marker, diagnostic);
	if (diagnostic) {
		if (message) {
			message.hidden = false;
			message.textContent = diagnosticText(label, diagnostic);
			input.setAttribute('aria-describedby', message.id);
		} else {
			input.removeAttribute('aria-describedby');
		}
	} else {
		if (message) message.hidden = true;
		input.removeAttribute('aria-describedby');
	}
}

function wireEditor(ta: HTMLTextAreaElement, pre: HTMLPreElement, fn: (s: string) => string, live = true): void {
	const update = () => syncHighlight(ta, pre, fn);
	ta.addEventListener('input', () => {
		update();
		if (live) markPreviewDirty();
	});
	ta.addEventListener('scroll', () => { pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; });
	ta.addEventListener('keydown', (ev) => {
		if (ev.key === 'Tab') {
			ev.preventDefault();
			const s = ta.selectionStart;
			ta.setRangeText('  ', s, ta.selectionEnd, 'end');
			update();
			if (live) markPreviewDirty();
		}
	});
	update();
}

let sourceDiagnosticTimer: ReturnType<typeof setTimeout> | null = null;
let sourceDiagnosticRevision = 0;
const SOURCE_DIAGNOSTIC_DELAY_MS = 450;

function renderSourceDiagnostics(): void {
	renderEditorDiagnostic(html, htmlErrorMarker, htmlDiagnostic, 'htmlDiagnosticLabel', lastHtmlDiagnostic);
	renderEditorDiagnostic(css, cssErrorMarker, cssDiagnostic, 'styleDiagnosticLabel', lastCssDiagnostic);
}

async function runSourceDiagnostics(): Promise<void> {
	const revision = ++sourceDiagnosticRevision;
	const htmlSource = html.value;
	const styleSource = css.value;
	const styleLanguage = styleType.value as StyleLanguage;
	const [htmlResult, styleResult] = await Promise.all([
		validateHtmlSource(htmlSource),
		validateStyleSource(styleSource, styleLanguage),
	]);
	if (revision !== sourceDiagnosticRevision) return;
	lastHtmlDiagnostic = htmlResult;
	lastCssDiagnostic = styleResult;
	renderSourceDiagnostics();
}

function scheduleSourceDiagnostics(): void {
	if (sourceDiagnosticTimer) clearTimeout(sourceDiagnosticTimer);
	sourceDiagnosticRevision++;
	sourceDiagnosticTimer = setTimeout(() => {
		sourceDiagnosticTimer = null;
		void runSourceDiagnostics();
	}, SOURCE_DIAGNOSTIC_DELAY_MS);
}

/* ---------- format (real Prettier) ---------- */
async function runFormat(ta: HTMLTextAreaElement, pre: HTMLPreElement, fn: (s: string) => Promise<string>, hl: (s: string) => string): Promise<void> {
	setFormatState('formatting', 'busy');
	try {
		ta.value = await fn(ta.value);
		syncHighlight(ta, pre, hl);
		markPreviewDirty();
		setFormatState('formatted', 'ok');
	} catch {
		setFormatState('formatError', 'error');
	}
}
$<HTMLButtonElement>('formatHtml').addEventListener('click', () => void runFormat(html, htmlHl, formatHtml, highlightHtml));
$<HTMLButtonElement>('formatCss').addEventListener('click', () => void runFormat(css, cssHl, (source) => formatStyle(source, styleType.value as StyleLanguage), highlightCss));
styleType.addEventListener('change', () => {
	formatStyleBtn.disabled = styleType.value === 'sass';
	syncHighlight(css, cssHl, highlightCss);
	scheduleSourceDiagnostics();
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
	if (!lastMeasures) {
		measurementState.hidden = true;
		measures.replaceChildren();
		return;
	}
	const j = lastMeasures;
	measurementState.hidden = false;
	measurementState.textContent = t(measurementsCurrent ? 'measurementsFinal' : 'measurementsPreviousFinal', lang);
	const grouped = groupPageMeasurements(j.boxesMm);
	const rows: [string, string][] = [['pages', String(j.pages)]];
	for (const range of grouped.ranges) {
		const pageLabel = range.firstPage === range.lastPage
			? `${t('pageSingular', lang)} ${range.firstPage}`
			: `${t('pageRange', lang)} ${range.firstPage}-${range.lastPage}`;
		rows.push([pageLabel, `${range.widthMm.toFixed(2)} × ${range.heightMm.toFixed(2)} mm${range.rotationDegrees ? ` · ${range.rotationDegrees}°` : ''}`]);
	}
	const protection = documentProtectionMetadata(j.encrypted);
	rows.push([t(protection.labelKey, lang), `${t(protection.explanationKey, lang)}`]);
	measures.innerHTML = rows.map(([key, value]) => {
		const label = key in STRINGS ? t(key as StringKey, lang) : key;
		return `<tr><th>${label}</th><td>${value}</td></tr>`;
	}).join('');
}
/* ---------- repeat playground + independent data/media manager ---------- */
const repeatEnabledInput = $<HTMLInputElement>('repeatEnabled');
const repeatOrderSequential = $<HTMLInputElement>('repeatOrderSequential');
const repeatOrderInterleaved = $<HTMLInputElement>('repeatOrderInterleaved');
const repeatCountInput = $<HTMLInputElement>('repeatCount');
const repeatDataTa = $<HTMLTextAreaElement>('repeatData');
const repeatDataHl = $<HTMLPreElement>('repeatDataHl');
const repeatTemplateTa = $<HTMLTextAreaElement>('repeatTemplate');
const repeatTemplateHl = $<HTMLPreElement>('repeatTemplateHl');
const repeatDataErrorMarker = $<HTMLSpanElement>('repeatDataErrorMarker');
const repeatTemplateErrorMarker = $<HTMLSpanElement>('repeatTemplateErrorMarker');
const projectionValidation = $<HTMLParagraphElement>('projectionValidation');
const runProjectionBtn = $<HTMLButtonElement>('runProjection');
const dataEditorTa = $<HTMLTextAreaElement>('dataEditorJson');
const dataEditorHl = $<HTMLPreElement>('dataEditorJsonHl');
const dataCallbackTa = $<HTMLTextAreaElement>('dataEditorCallback');
const dataCallbackHl = $<HTMLPreElement>('dataEditorCallbackHl');
const repeatPresetSel = $<HTMLSelectElement>('repeatPreset');
const countField = $<HTMLLabelElement>('countField');
const dataFields = $<HTMLDivElement>('dataFields');
let dataFeature: DataFeatureService;

function documentStatePatch(): DocumentStatePatch {
	const resolvedSize = sizeValue();
	const repeat = migrateRepeatState({
		repeatEnabled: repeatEnabledInput.checked,
		repeatCount: Number(repeatCountInput.value),
		repeatOrder: repeatOrderInterleaved.checked ? 'interleaved' : 'sequential',
	});
	return {
		html: html.value,
		css: css.value,
		styleType: styleType.value as DocumentStyleType,
		size: resolvedSize ?? 'A4',
		pageSizeValid: resolvedSize !== null,
		dataJson: repeatDataTa.value,
		projection: repeatTemplateTa.value,
		projectionRuntime: sdkLangSel.value as DocumentStatePatch['projectionRuntime'],
		templateId: examplesSel.value || null,
		dataPresetId: repeatPresetSel.value !== 'custom' ? repeatPresetSel.value : null,
		mediaArchive: dataFeature?.mediaArchive ?? '',
		...repeat,
		livePreview: livePreview.checked,
	};
}

const documentState = new DocumentStateStore(documentStatePatch());
dataFeature = new DataFeatureService({
	documentState,
	storage,
	language: () => lang,
	documentStatePatch,
	syncDropdowns,
	syncHighlight,
	scheduleProjectionValidation,
	markPreviewDirty,
	setStatus,
	downloadSource,
});
const templateFeature = new TemplateFeatureService({
	documentState,
	storage,
	dataFeature,
	language: () => lang,
	publicationIntentToken,
	documentStatePatch,
	syncDocumentState,
	syncDropdowns,
	syncHighlight,
	syncRepeatVisibility,
	syncSizeVisibility,
	scheduleSourceDiagnostics,
	scheduleProjectionValidation,
	markPreviewDirty,
	cancelPendingFinalRender,
	applyPageSize,
	sizeValue,
	renderTemplateIdentity,
	setExpectedPublicationIdentity,
	renderFinalDocument,
	setStatus,
});
const summaryFeature = new SummaryFeatureService({
	documentState,
	language: () => lang,
	downloadSource,
});
const previewCommand = new PreviewCommandService({
	documentState,
	dataFeature,
	language: () => lang,
	syncDocumentState,
	setStatus,
	setCodeState,
	cancelAutoPreview,
	setViewerPdf: (pdf, info, publicationId) => pdfViewer.setPdf(pdf, info, publicationId),
	renderViewer: () => pdfViewer.render(),
	setViewerEnabled: (on, exportable) => pdfViewer.setEnabled(on, exportable),
	finalPdfReady: () => finalPdfReady,
	friendlyError,
	health,
});

function currentDataProjectionEnabled(): boolean {
	return repeatDataTa.value.trim().length > 0 && repeatTemplateTa.value.trim().length > 0;
}

function currentRepeatMode(): 'off' | 'count' | 'data' {
	syncDocumentState();
	return repeatModeForState(documentState.read());
}

function renderTemplateIdentity(): void {
	const dirty = examplesSel.value.length > 0 && documentState.templateDirty;
	templateDirtyBadge.hidden = !dirty;
	templateDirtyBadge.title = t('templateDirtyTooltip', lang);
	templateDirtyBadge.setAttribute('aria-label', t('templateDirtyTooltip', lang));
	examplesSel.closest('.dd')?.classList.toggle('is-dirty', dirty);
}

function syncDocumentState(): void {
	documentState.update(documentStatePatch());
	renderTemplateIdentity();
}

let projectionValidationTimer: ReturnType<typeof setTimeout> | null = null;
let projectionValidationController: AbortController | null = null;
let projectionValidationRevision = 0;
let lastRepeatDataDiagnostic: SourceDiagnostic | null = null;
let lastRepeatTemplateDiagnostic: SourceDiagnostic | null = null;
const PROJECTION_VALIDATION_DELAY_MS = 550;

function cancelProjectionValidation(): void {
	if (projectionValidationTimer) clearTimeout(projectionValidationTimer);
	projectionValidationTimer = null;
	projectionValidationController?.abort();
	projectionValidationController = null;
	projectionValidationRevision++;
}

function setProjectionValidation(kind: 'pending' | 'valid' | 'error', text: string): void {
	projectionValidation.className = `projection-validation ${kind === 'pending' ? '' : kind}`.trim();
	projectionValidation.textContent = text;
}

function renderProjectionDiagnostics(): void {
	renderEditorDiagnostic(repeatDataTa, repeatDataErrorMarker, null, 'dataDiagnosticLabel', lastRepeatDataDiagnostic);
	renderEditorDiagnostic(repeatTemplateTa, repeatTemplateErrorMarker, null, 'projectionDiagnosticLabel', lastRepeatTemplateDiagnostic);
	if (lastRepeatDataDiagnostic) repeatDataTa.setAttribute('aria-describedby', 'projectionValidation');
	if (lastRepeatTemplateDiagnostic) repeatTemplateTa.setAttribute('aria-describedby', 'projectionValidation');
}

function clearProjectionDiagnostics(): void {
	lastRepeatDataDiagnostic = null;
	lastRepeatTemplateDiagnostic = null;
	renderProjectionDiagnostics();
}

function scheduleProjectionValidation(dirty = true): void {
	syncDocumentState();
	dataFeature.renderDataSummary();
	cancelPendingFinalRender();
	if (projectionValidationTimer) clearTimeout(projectionValidationTimer);
	projectionValidationController?.abort();
	const revision = ++projectionValidationRevision;
	const runtime = projectionRuntimeForSdk(sdkLangSel.value as SdkLanguage);
	cancelAutoPreview();
	runProjectionBtn.hidden = true;
	clearProjectionDiagnostics();
	setCodeState('previewWaiting', 'idle');
	setProjectionValidation('pending', t('projectionValidationPending', lang));
	projectionValidationTimer = setTimeout(() => void (async () => {
		if (revision !== projectionValidationRevision) return;
		const result = validateProjectionDraft(runtime, repeatDataTa.value, repeatTemplateTa.value);
		if (!result.ok) {
			if (result.reason === 'invalid-data') {
				lastRepeatDataDiagnostic = sourceDiagnosticFromError(repeatDataTa.value, new Error(result.message));
				setProjectionValidation('error', diagnosticText('dataDiagnosticLabel', lastRepeatDataDiagnostic));
			} else {
				lastRepeatTemplateDiagnostic = sourceDiagnosticFromError(repeatTemplateTa.value, new Error(result.message));
				setProjectionValidation('error', diagnosticText('projectionDiagnosticLabel', lastRepeatTemplateDiagnostic));
			}
			renderProjectionDiagnostics();
			runProjectionBtn.hidden = true;
			setCodeState('previewBlocked', 'error');
			return;
		}
		if (isServerProjection(runtime)) {
			projectionValidationController = new AbortController();
			try {
				await validateServerProjection(runtime, repeatTemplateTa.value, projectionValidationController.signal);
			} catch (error) {
				if (error instanceof DOMException && error.name === 'AbortError') return;
				lastRepeatTemplateDiagnostic = sourceDiagnosticFromError(repeatTemplateTa.value, error);
				setProjectionValidation('error', diagnosticText('projectionDiagnosticLabel', lastRepeatTemplateDiagnostic));
				renderProjectionDiagnostics();
				runProjectionBtn.hidden = true;
				setCodeState('previewBlocked', 'error');
				return;
			}
			if (revision !== projectionValidationRevision) return;
			setProjectionValidation('valid', t('projectionServerRunRequired', lang));
			runProjectionBtn.hidden = false;
			setCodeState('previewIdle', 'idle');
			return;
		}
		clearProjectionDiagnostics();
		runProjectionBtn.hidden = true;
		setProjectionValidation('valid', t('projectionValidationValid', lang));
		if (dirty && currentRepeatMode() === 'data') markPreviewDirty();
	})(), PROJECTION_VALIDATION_DELAY_MS);
}

function syncRepeatVisibility(): void {
	syncDocumentState();
	countField.hidden = !repeatEnabledInput.checked || currentDataProjectionEnabled();
	dataFields.hidden = false;
	dataFeature.renderDataSummary();
}

function downloadSource(source: string, filename: string, mimeType: string): void {
	const url = URL.createObjectURL(new Blob([source], { type: mimeType }));
	const anchor = document.createElement('a');
	anchor.href = url;
	anchor.download = filename;
	anchor.click();
	setTimeout(() => URL.revokeObjectURL(url), 0);
}

function isNeutralJob(value: unknown): value is NeutralJob {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
	return ['render', 'renderBatch', 'repeat'].includes(String((value as { operation?: unknown }).operation));
}

repeatEnabledInput.addEventListener('change', () => {
	syncRepeatVisibility();
	if (currentRepeatMode() === 'data') scheduleProjectionValidation();
	else markPreviewDirty();
});
for (const control of [repeatOrderSequential, repeatOrderInterleaved]) {
	control.addEventListener('change', markPreviewDirty);
}
repeatDataTa.addEventListener('input', () => scheduleProjectionValidation());
repeatTemplateTa.addEventListener('input', () => scheduleProjectionValidation());
size.addEventListener('change', () => {
	syncSizeVisibility();
	markPreviewDirty();
});
customSizeWidth.addEventListener('input', markPreviewDirty);
customSizeHeight.addEventListener('input', markPreviewDirty);
customSizeUnit.addEventListener('change', markPreviewDirty);
repeatCountInput.addEventListener('input', markPreviewDirty);
sdkLangSel.addEventListener('change', () => {
	syncDocumentState();
	if (currentRepeatMode() === 'data') scheduleProjectionValidation();
	else markPreviewDirty();
});
runProjectionBtn.addEventListener('click', () => void previewCommand.executeProjectionDraft());
livePreview.addEventListener('change', () => {
	localStorage.setItem('yampdf-live-preview', livePreview.checked ? '1' : '0');
	syncDocumentState();
	scheduleLivePreview();
});

function hotReloadSnapshot(): void {
	const snapshot = {
		html: html.value,
		css: css.value,
		styleType: styleType.value,
		size: size.value,
		customSizeWidth: customSizeWidth.value,
		customSizeHeight: customSizeHeight.value,
		customSizeUnit: customSizeUnit.value,
		repeatEnabled: repeatEnabledInput.checked,
		repeatOrder: repeatOrderInterleaved.checked ? 'interleaved' : 'sequential',
		repeatCount: repeatCountInput.value,
		repeatPreset: repeatPresetSel.value,
		data: repeatDataTa.value,
		projection: repeatTemplateTa.value,
		sdkLanguage: sdkLangSel.value,
		livePreview: livePreview.checked,
	};
	sessionStorage.setItem(HOT_RELOAD_SNAPSHOT_KEY, JSON.stringify(snapshot));
}

function restoreHotReloadSnapshot(): void {
	const raw = sessionStorage.getItem(HOT_RELOAD_SNAPSHOT_KEY);
	if (!raw) return;
	sessionStorage.removeItem(HOT_RELOAD_SNAPSHOT_KEY);
	try {
		const snapshot = JSON.parse(raw) as Record<string, unknown>;
		if (typeof snapshot.html === 'string') html.value = snapshot.html;
		if (typeof snapshot.css === 'string') css.value = snapshot.css;
		if (typeof snapshot.styleType === 'string') styleType.value = snapshot.styleType;
		if (typeof snapshot.size === 'string') size.value = snapshot.size;
		if (typeof snapshot.customSizeWidth === 'string') customSizeWidth.value = snapshot.customSizeWidth;
		if (typeof snapshot.customSizeHeight === 'string') customSizeHeight.value = snapshot.customSizeHeight;
		if (typeof snapshot.customSizeUnit === 'string') customSizeUnit.value = snapshot.customSizeUnit;
		if (typeof snapshot.repeatEnabled === 'boolean') repeatEnabledInput.checked = snapshot.repeatEnabled;
		if (snapshot.repeatOrder === 'interleaved' || snapshot.repeatOrder === 'sequential') {
			repeatOrderInterleaved.checked = snapshot.repeatOrder === 'interleaved';
			repeatOrderSequential.checked = snapshot.repeatOrder === 'sequential';
		}
		if (typeof snapshot.repeatCount === 'string') repeatCountInput.value = snapshot.repeatCount;
		if (typeof snapshot.repeatPreset === 'string') repeatPresetSel.value = snapshot.repeatPreset;
		if (typeof snapshot.data === 'string') repeatDataTa.value = snapshot.data;
		if (typeof snapshot.projection === 'string') repeatTemplateTa.value = snapshot.projection;
		if (typeof snapshot.sdkLanguage === 'string') sdkLangSel.value = snapshot.sdkLanguage;
		if (typeof snapshot.livePreview === 'boolean') livePreview.checked = snapshot.livePreview;
		syncHighlight(html, htmlHl, highlightHtml);
		syncHighlight(css, cssHl, highlightCss);
		syncHighlight(repeatDataTa, repeatDataHl, highlightJson);
		syncHighlight(repeatTemplateTa, repeatTemplateHl, highlightCallback);
		syncDropdowns();
		syncRepeatVisibility();
		syncSizeVisibility();
		syncDocumentState();
		setCodeState('hotReloadRestored', 'ok');
	} catch {
		sessionStorage.removeItem(HOT_RELOAD_SNAPSHOT_KEY);
	}
}

function wirePreviewHotReload(): void {
	const events = new EventSource('/__preview/events');
	events.onmessage = (event) => {
		if (event.data === 'reload') {
			hotReloadSnapshot();
			window.location.reload();
		} else if (event.data === 'rebuild-error') {
			setCodeState('hotReloadFailed', 'error');
		}
	};
	window.addEventListener('pagehide', () => events.close(), { once: true });
}

function cancelAutoPreview(): void {
	if (autoPreviewTimer) clearTimeout(autoPreviewTimer);
	autoPreviewTimer = null;
	autoPreviewController?.abort();
	autoPreviewController = null;
	autoPreviewRevision++;
}
function cancelPendingFinalRender(): void {
	finalRenderController?.abort();
	finalRenderController = null;
	previewCommand.cancelPendingProjection();
	pdfViewer.cancelPending();
	runProjectionBtn.disabled = false;
	renderBtn.disabled = false;
	renderBtn.classList.remove('is-busy');
	renderLabel.textContent = t('renderBtn', lang);
}
function scheduleLivePreview(): void {
	cancelAutoPreview();
	if (!livePreview.checked) {
		setCodeState('previewPaused', 'idle');
		return;
	}
	if (currentRepeatMode() === 'data' && isServerProjection(projectionRuntimeForSdk(sdkLangSel.value as SdkLanguage))) {
		setCodeState('previewIdle', 'idle');
		return;
	}
	setCodeState('previewWaiting', 'idle');
	autoPreviewTimer = setTimeout(() => void renderLivePreview(), LIVE_PREVIEW_DELAY_MS);
}
function markPreviewDirty(): void {
	setFormatState(null);
	syncDocumentState();
	cancelPendingFinalRender();
	pdfViewer.invalidate();
	measurementsCurrent = false;
	finalPdfReady = finalPdf !== null;
	renderMeasures();
	summaryFeature.render();
	pdfViewer.setEnabled(pdfViewer.hasPdf, finalPdfReady);
	scheduleLivePreview();
}
async function renderLivePreview(): Promise<void> {
	const revision = autoPreviewRevision;
	const token = documentState.capture();
	const job = await previewCommand.buildRepeatJob(false);
	if (revision !== autoPreviewRevision || !documentState.isCurrent(token)) return;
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
		if (revision !== autoPreviewRevision || !documentState.isCurrent(token)) return;
		const pageCount = Number(response.headers.get('x-yampdf-pages') ?? 0);
		pdfViewer.setPdf(pdf, { pages: pageCount || pdfViewer.totalPages || 1 }, `draft:${token.revision}`);
		await pdfViewer.render();
		if (revision !== autoPreviewRevision || !documentState.isCurrent(token)) return;
		pdfViewer.setEnabled(true, finalPdfReady);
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

async function commitStagedPdf(token: string, publicationIdentity: PublicationIdentity, signal: AbortSignal): Promise<{
	revision: number;
	info: PdfSessionInfo;
	job: Record<string, unknown>;
	generation: SessionGeneration;
}> {
	const response = await fetch('/api/session/commit', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ token, publicationIdentity }),
		signal,
	});
	const result = await response.json() as {
		ok: boolean;
		code?: string;
		message?: string;
		revision?: number;
		info?: PdfSessionInfo;
		job?: Record<string, unknown>;
		generation?: SessionGeneration;
	};
	if (!response.ok || !result.ok || typeof result.revision !== 'number' || !result.info || !result.job || !result.generation) {
		throw new Error(result.message ?? result.code ?? 'Cannot commit the staged PDF');
	}
	return { revision: result.revision, info: result.info, job: result.job, generation: result.generation };
}

function samePdfBytes(left: ArrayBuffer, right: ArrayBuffer): boolean {
	if (left.byteLength !== right.byteLength) return false;
	const a = new Uint8Array(left);
	const b = new Uint8Array(right);
	for (let index = 0; index < a.length; index++) if (a[index] !== b[index]) return false;
	return true;
}

async function pdfSha256(pdf: ArrayBuffer): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', pdf);
	return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function verifyCommittedPdf(
	committed: Awaited<ReturnType<typeof commitStagedPdf>>,
	publicationIdentity: PublicationIdentity,
	pdf: ArrayBuffer,
	signal: AbortSignal,
): Promise<ArrayBuffer | null> {
	const generation = committed.generation;
	if (generation.generationRevision !== committed.revision
		|| generation.templateId !== publicationIdentity.templateId
		|| generation.applicationIntentId !== publicationIdentity.applicationIntentId
		|| generation.publicationIndependentToken !== publicationIdentity.publicationIndependentToken
		|| generation.byteLength !== pdf.byteLength
		|| generation.finalPageCount !== committed.info.pages) return null;
	const [sessionResponse, pdfResponse] = await Promise.all([
		fetch('/api/session', { cache: 'no-store', signal }),
		fetch('/api/pdf', { cache: 'no-store', signal }),
	]);
	if (!sessionResponse.ok || !pdfResponse.ok) return null;
	const [session, committedPdf] = await Promise.all([
		sessionResponse.json() as Promise<{ revision: number; info: PdfSessionInfo; generation: SessionGeneration }>,
		pdfResponse.arrayBuffer(),
	]);
	if (session.revision !== committed.revision
		|| session.generation?.publicationId !== generation.publicationId
		|| session.generation?.templateId !== publicationIdentity.templateId
		|| session.generation?.applicationIntentId !== publicationIdentity.applicationIntentId
		|| session.generation?.publicationIndependentToken !== publicationIdentity.publicationIndependentToken
		|| session.generation?.generationRevision !== committed.revision
		|| session.info?.pages !== committed.info.pages
		|| !samePdfBytes(committedPdf, pdf)
		|| await pdfSha256(committedPdf) !== generation.pdfSha256) return null;
	return committedPdf;
}

function freezeSnapshotValue<T>(value: T): T {
	if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
	for (const child of Object.values(value)) freezeSnapshotValue(child);
	return Object.freeze(value);
}

function publishCommittedSnapshot(
	committed: Awaited<ReturnType<typeof commitStagedPdf>>,
	publicationIdentity: PublicationIdentity,
	pdf: ArrayBuffer,
): Readonly<CommittedPublicationSnapshot> {
	const snapshot = Object.freeze({
		publicationIdentity,
		publicationId: committed.generation.publicationId,
		generationRevision: committed.generation.generationRevision,
		pdf: pdf.slice(0),
		byteLength: committed.generation.byteLength,
		info: freezeSnapshotValue({
			...committed.info,
			boxesMm: committed.info.boxesMm.map((box) => ({ ...box })),
		}),
		job: freezeSnapshotValue(structuredClone(committed.job)),
		generation: Object.freeze({ ...committed.generation }),
	});
	committedPublicationSnapshot = snapshot;
	document.documentElement.dataset.committedPublicationId = snapshot.publicationId;
	document.documentElement.dataset.committedTemplateId = snapshot.publicationIdentity.templateId ?? '';
	document.documentElement.dataset.committedTemplateApplicationId = snapshot.publicationIdentity.applicationIntentId ?? '';
	document.documentElement.dataset.committedPublicationToken = snapshot.publicationIdentity.publicationIndependentToken;
	document.documentElement.dataset.committedGenerationRevision = String(snapshot.generationRevision);
	document.documentElement.dataset.committedPdfSha256 = snapshot.generation.pdfSha256;
	document.documentElement.dataset.committedPdfByteLength = String(snapshot.byteLength);
	document.documentElement.dataset.committedPdfPageCount = String(snapshot.info.pages);
	return snapshot;
}

async function renderFinalDocument(): Promise<void> {
	cancelAutoPreview();
	cancelPendingFinalRender();
	cancelProjectionValidation();
	syncDocumentState();
	const token = documentState.capture();
	const publicationIdentity = expectedPublicationIdentity;
	setCodeState('previewUpdating', 'busy');
	const runtime = projectionRuntimeForSdk(sdkLangSel.value as SdkLanguage);
	const serverFinal = currentRepeatMode() === 'data' && isServerProjection(runtime);
	const job = serverFinal ? null : await previewCommand.buildRepeatJob();
	if (!documentState.isCurrent(token)) return;
	if (!serverFinal && !job) {
		setCodeState('previewBlocked', 'error');
		return;
	}
	measurementsCurrent = false;
	renderMeasures();
	finalPdfReady = finalPdf !== null;
	pdfViewer.setEnabled(pdfViewer.hasPdf, finalPdfReady);
	const controller = new AbortController();
	finalRenderController = controller;
	renderBtn.disabled = true;
	renderBtn.classList.add('is-busy');
	renderLabel.textContent = t('rendering', lang);
	setStatus('rendering', 'busy');
	try {
		let renderedPdf: ArrayBuffer;
		let stagedToken: string | null = null;
		let finalJob: unknown = job;
		let finalInfo: PdfSessionInfo | null = null;
		if (serverFinal) {
			const payload = await previewCommand.serverProjectionPayload(true);
			if (!payload || !documentState.isCurrent(token)) return;
			const response = await runServerProjection(payload, controller.signal);
			if (!documentState.isCurrent(token)) return;
			renderedPdf = decodeProjectionPdf(response.pdfBase64);
			stagedToken = response.stagedToken ?? null;
			finalJob = response.job;
			finalInfo = response.info ?? null;
		} else {
			const r = await fetch('/api/render?staged=1', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(job),
				signal: controller.signal,
			});
			if (!r.ok) {
				const j = await r.json() as { code: string; message: string };
				if (!documentState.isCurrent(token)) return;
				setCodeState('previewBlocked', 'error');
				setStatus('errorPrefix', 'error', `: [${j.code}] ${j.message}`);
				return;
			}
			stagedToken = r.headers.get('x-yampdf-staged-token');
			renderedPdf = await r.arrayBuffer();
			if (!documentState.isCurrent(token)) return;
			if (stagedToken) {
				const staged = await fetch(`/api/session/stage?token=${encodeURIComponent(stagedToken)}`, { cache: 'no-store', signal: controller.signal });
				const stagedBody = await staged.json() as { ok?: boolean; info?: PdfSessionInfo };
				if (!staged.ok || !stagedBody.ok || !stagedBody.info) throw new Error(t('previewBlocked', lang));
				finalInfo = stagedBody.info;
			}
		}
		if (!stagedToken || !finalInfo) throw new Error(t('previewBlocked', lang));
		if (!isNeutralJob(finalJob)) throw new Error(t('previewBlocked', lang));
		let prepared: PreparedViewer | null = null;
		let lastPreparationError: unknown;
		for (let attempt = 0; attempt < 3; attempt++) {
			try {
				prepared = await pdfViewer.prepare({
					pdf: renderedPdf,
					info: finalInfo,
					publicationId: `stage:${stagedToken}`,
				});
			} catch (error) {
				lastPreparationError = error;
				pdfjs.GlobalWorkerOptions.workerSrc = `/pdf.worker.js?retry=${Date.now()}-${attempt}`;
				const pdfWorker = pdfjs.PDFWorker as typeof pdfjs.PDFWorker & {
					_setupFakeWorkerGlobal: Promise<unknown>;
				};
				const workerModule = import(pdfjs.GlobalWorkerOptions.workerSrc) as Promise<{ WorkerMessageHandler: unknown }>;
				Object.defineProperty(pdfWorker, '_setupFakeWorkerGlobal', {
					value: workerModule.then((module) => module.WorkerMessageHandler),
					configurable: true,
					writable: false,
				});
				await destroyPdfRenderCache();
			}
			if (prepared || !documentState.isCurrent(token) || !samePublicationIdentity(publicationIdentity, expectedPublicationIdentity)) break;
		}
		if (!documentState.isCurrent(token) || !samePublicationIdentity(publicationIdentity, expectedPublicationIdentity)) return;
		if (!prepared) throw lastPreparationError instanceof Error ? lastPreparationError : new Error(t('previewBlocked', lang));
		const committed = await commitStagedPdf(stagedToken, publicationIdentity, controller.signal);
		const committedPdf = await verifyCommittedPdf(committed, publicationIdentity, renderedPdf, controller.signal);
		if (!committedPdf
			|| !documentState.isCurrent(token)
			|| !samePublicationIdentity(publicationIdentity, expectedPublicationIdentity)
			|| !pdfViewer.publish({ ...prepared, pdf: committedPdf, publicationId: committed.generation.publicationId })) return;
		finalPdf = committedPdf.slice(0);
		finalPdfReady = true;
		const publication = documentState.publishFinal(token, {
			neutralJob: committed.job,
			generation: {
				byteLength: committed.generation.byteLength,
				humanByteLength: formatByteSize(committed.generation.byteLength),
				renderDurationMs: committed.generation.renderDurationMs,
				revision: token.revision,
				publicationId: committed.generation.publicationId,
			},
		});
		if (!publication) return;
		publishCommittedSnapshot(committed, publicationIdentity, committedPdf);
		pdfViewer.setEnabled(true, true);
		setCodeState('previewApplied', 'ok');
		setStatus('rendered', 'ok', ` (${publication.generation.humanByteLength} · ${formatRenderDuration(publication.generation.renderDurationMs)})`);
		lastMeasures = committed.info;
		measurementsCurrent = true;
		renderMeasures();
		summaryFeature.render();
	} catch (e) {
		if (e instanceof DOMException && e.name === 'AbortError') return;
		if (!documentState.isCurrent(token)) return;
		setCodeState('previewBlocked', 'error');
		setStatus('errorPrefix', 'error', `: ${friendlyError(e)}`);
		void health();
	} finally {
		if (finalRenderController === controller) {
			finalRenderController = null;
			renderBtn.disabled = false;
			renderBtn.classList.remove('is-busy');
			renderLabel.textContent = t('renderBtn', lang);
		}
	}
}
renderBtn.addEventListener('click', () => void renderFinalDocument());

/* ---------- viewer failure bridge ---------- */
function reportViewerFailure(error: unknown): void {
	setCodeState('previewBlocked', 'error');
	setStatus('errorPrefix', 'error', `: ${friendlyError(error)}`);
	void health();
}
async function bootstrapFinalSession(): Promise<void> {
	try {
		const sessionResponse = await fetch('/api/session', { cache: 'no-store' });
		if (!sessionResponse.ok) return;
		const session = await sessionResponse.json() as {
			revision: number;
			hasPdf: boolean;
			info: PdfSessionInfo | null;
			job?: Record<string, unknown> | null;
			generation?: SessionGeneration | null;
		};
		if (!session.hasPdf || !session.info || !session.generation) {
			scheduleLivePreview();
			return;
		}
		const pdfResponse = await fetch('/api/pdf', { cache: 'no-store' });
		if (!pdfResponse.ok) return;
		const pdf = await pdfResponse.arrayBuffer();
		if (session.generation.generationRevision !== session.revision
			|| session.generation.byteLength !== pdf.byteLength
			|| session.generation.finalPageCount !== session.info.pages
			|| await pdfSha256(pdf) !== session.generation.pdfSha256) return;
		pdfViewer.setPdf(pdf, session.info, session.generation.publicationId);
		finalPdf = pdf.slice(0);
		finalPdfReady = true;
		lastMeasures = session.info;
		measurementsCurrent = true;
		renderMeasures();
		pdfViewer.setEnabled(true, true);
		await pdfViewer.render();
		if (session.job) {
			const publicationIdentity = createPublicationIdentity(
				session.generation.templateId,
				session.generation.applicationIntentId,
				session.generation.publicationIndependentToken,
			);
			publishCommittedSnapshot({
				revision: session.revision,
				info: session.info,
				job: session.job,
				generation: session.generation,
			}, publicationIdentity, pdf);
			const restoreToken = documentState.capture();
			documentState.publishFinal(restoreToken, {
				neutralJob: session.job,
				generation: {
					byteLength: session.generation.byteLength,
					humanByteLength: formatByteSize(session.generation.byteLength),
					renderDurationMs: session.generation.renderDurationMs,
					revision: restoreToken.revision,
					publicationId: session.generation.publicationId,
				},
			});
			summaryFeature.render();
		}
		setCodeState('previewApplied', 'ok');
		const byteLength = session.generation.byteLength;
		const duration = session.generation.renderDurationMs;
		setStatus('rendered', 'ok', ` (${formatByteSize(byteLength)}${duration === undefined ? '' : ` · ${formatRenderDuration(duration)}`})`);
	} catch (error) {
		if (finalPdfReady) reportViewerFailure(error);
		else {
			scheduleLivePreview();
			void health();
		}
	}
}
/* ---------- init ---------- */
livePreview.checked = localStorage.getItem('yampdf-live-preview') !== '0';
wireEditor(html, htmlHl, highlightHtml);
wireEditor(css, cssHl, highlightCss);
html.addEventListener('input', scheduleSourceDiagnostics);
css.addEventListener('input', scheduleSourceDiagnostics);
html.addEventListener('scroll', () => positionEditorMarker(html, htmlErrorMarker, lastHtmlDiagnostic));
css.addEventListener('scroll', () => positionEditorMarker(css, cssErrorMarker, lastCssDiagnostic));
wireEditor(repeatDataTa, repeatDataHl, highlightJson, false);
wireEditor(repeatTemplateTa, repeatTemplateHl, highlightCallback, false);
repeatDataTa.addEventListener('scroll', () => positionEditorMarker(repeatDataTa, repeatDataErrorMarker, lastRepeatDataDiagnostic));
repeatTemplateTa.addEventListener('scroll', () => positionEditorMarker(repeatTemplateTa, repeatTemplateErrorMarker, lastRepeatTemplateDiagnostic));
wireEditor(dataEditorTa, dataEditorHl, highlightJson, false);
wireEditor(dataCallbackTa, dataCallbackHl, highlightCallback, false);
dataFeature.fillDataPresets();
void dataFeature.restoreStoredMedia();
preloadTechnologyIcons();
operationType.addEventListener('change', () => selectCapabilityOperation(operationType.value));
await installPreviewCapabilities();
summaryFeature.languageSelect.value = sdkLangSel.value;
summaryFeature.modeSelect.value = 'files';
for (const sel of [examplesSel, langSel, themeSel, styleType, size, customSizeUnit, repeatPresetSel, operationType, sdkLangSel, summaryFeature.languageSelect, summaryFeature.modeSelect]) {
	dds.push(enhanceDropdown(sel));
}
wireFoldouts();
mountIcons();
applyI18n();
applyTheme();
pdfViewer.setEnabled(false);
scheduleSourceDiagnostics();
syncRepeatVisibility();
syncSizeVisibility();
formatStyleBtn.disabled = styleType.value === 'sass';
dataFeature.applyRepeatPreset('product-label', false);
restoreHotReloadSnapshot();
syncDocumentState();
wirePreviewHotReload();
scheduleProjectionValidation(false);
if (!localStorage.getItem('yampdf-visited')) localStorage.setItem('yampdf-visited', '1');
if (!html.value.trim() && !css.value.trim()) await templateFeature.loadEmptyTemplate(false);
await bootstrapFinalSession();
void health();
