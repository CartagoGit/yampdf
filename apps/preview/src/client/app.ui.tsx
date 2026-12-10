// YamPdf preview UI (TS per tools convention §3.1; Bun.build bundles it).
// i18n en/es · 3 token themes · transitions · editor highlight + Prettier
// format + examples gallery · friendly errors (never raw TypeError).
import { STRINGS, LANGS, t, type Lang, type StringKey } from './i18n.ui.ts';
import { highlightHtml, highlightCss, highlightJson, highlightCallback, highlightSdk } from './highlight.ui.ts';
import { formatHtml, formatStyle } from './format.ui.ts';
import { sourceDiagnosticFromError, validateBrowserProjectionSource, validateHtmlSource, validateJsonArraySource, validateStyleSource, type SourceDiagnostic } from './code-diagnostics.ui.ts';
import { allExamples, examplePublicationIdentity, saveUserExample, updateUserExample, deleteUserExample, loadUserExamples, exportUserExamples, importUserExamples, parseTemplateArchive, type Example, type StorageAdapter, type StyleLanguage } from './examples.ui.ts';
import { createNeutralPublicationIdentity, createPublicationIdentity, type PublicationIdentity } from './publication-identity.model.ts';
import { ACTUAL_TEMPLATE_ID, DuplicateRecordNameError, normalizeRecordName, templateManagerEntries } from './template-manager.ui.ts';
import { PDF_ZOOM_MAX, PDF_ZOOM_MIN, calculateFitZoom, calculatePdfScaleAtZoom, destroyPdfRenderCache, renderPdfPageWindow, visiblePageNumbers, type PdfFitMode, type PdfPageBounds, type PdfPageCanvasRender } from './pdfview.ui.ts';
import { formatByteSize } from './file-size.ui.ts';
import { documentProtectionMetadata, formatRenderDuration, groupPageMeasurements } from './document-metrics.ui.ts';
import { enhanceDropdown, type Dropdown } from './dropdown.ui.ts';
import { footerHtml } from './footer.ui.ts';
import { mountTechnologyIcons, preloadTechnologyIcons, uiIcon, type UiIconName } from './icons.ui.ts';
import type { SdkLanguage } from './sdk-examples.ui.ts';
import { sdkSourceSet, type NeutralJob, type SdkSourceFile, type SdkSourceMode, type SdkSourceSet } from './sdk-files.ui.ts';
import { languageOptionRecords, operationOptionRecords, parseCapabilityCatalog } from './capability-catalog.model.ts';
import type { CompiledCapabilityCatalog } from '../../../../libs/capabilities/capability.model.ts';
import {
	ACTUAL_DATA_PRESET_ID,
	allDataPresets,
	compatibleDataPresets,
	dataPresetManagerEntries,
	deleteUserDataPreset,
	exportUserDataPresets,
	findDataPreset,
	importUserDataPresets,
	loadUserDataPresets,
	parseDataPresetArchive,
	saveUserDataPreset,
	suggestDataPreset,
	updateUserDataPreset,
	type DataPreset,
} from './data-presets.ui.ts';
import {
	assignMediaAsset,
	exportMediaArchive,
	importLocalImage,
	mediaArchivePreviewUrl,
	mediaAssetUrl,
	parseMediaArchive,
	resolveMediaReferences,
	resolveMediaSourceReferences,
	type MediaAsset,
} from './media.ui.ts';
import { pageSizeControlState, resolvePageSize, type PageSize, type PageSizeUnit } from './page-size.ui.ts';
import {
	decodeProjectionPdf,
	isServerProjection,
	projectionRuntimeForSdk,
	resolveBrowserProjection,
	resolveJobOnlyProjection,
	runServerProjection,
	validateProjectionDraft,
	validateServerProjection,
	type ProjectionDocument,
	type ServerProjectionPayload,
} from './projection-adapter.ui.ts';
import { compilePreviewStyle } from './style-compiler.ui.ts';
import { DocumentStateStore, migrateRepeatState, repeatModeForState, type DocumentStatePatch, type DocumentStyleType } from './document-state.model.ts';
import { render } from 'preact';
import * as pdfjs from 'pdfjs-dist/build/pdf.mjs';
import { DataPresetDialog } from './components/data-workspace.component.tsx';
import { EditorComponent } from './components/editor.component.tsx';
import { FooterStatusComponent } from './components/footer-status.component.tsx';
import { PdfViewerComponent } from './components/pdf-viewer.component.tsx';
import { TemplateWorkspaceComponent } from './components/template-workspace.component.tsx';
import { ViewerProgressComponent } from './components/viewer-progress.component.tsx';

const editorPanelMount = document.getElementById('editorPanel');
const pdfPanelMount = document.getElementById('pdfPanel');
const exampleDialogMount = document.getElementById('exampleDialog');
const dataDialogMount = document.getElementById('dataDialog');
if (editorPanelMount) render(<EditorComponent />, editorPanelMount);
if (pdfPanelMount) render(<PdfViewerComponent />, pdfPanelMount);
if (exampleDialogMount) render(<TemplateWorkspaceComponent />, exampleDialogMount);
if (dataDialogMount) render(<DataPresetDialog />, dataDialogMount);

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
const pagesEl = $<HTMLDivElement>('pages');
const frameEmpty = $<HTMLDivElement>('frameEmpty');
const measures = $<HTMLTableElement>('measures').querySelector('tbody')!;
const measurementState = $<HTMLParagraphElement>('measurementState');
const langSel = $<HTMLSelectElement>('lang');
const themeSel = $<HTMLSelectElement>('theme');
const examplesSel = $<HTMLSelectElement>('examples');
const templateDirtyBadge = $<HTMLElement>('templateDirtyBadge');
const templateQuickList = $<HTMLDivElement>('templateQuickList');
const exampleDialog = $<HTMLDialogElement>('exampleDialog');
const exampleName = $<HTMLInputElement>('exampleName');
const templateHtmlCount = $<HTMLElement>('templateHtmlCount');
const templateStyleCount = $<HTMLElement>('templateStyleCount');
const templateHtmlPreview = $<HTMLPreElement>('templateHtmlPreview');
const templateStylePreview = $<HTMLPreElement>('templateStylePreview');
const templateDataCount = $<HTMLElement>('templateDataCount');
const templateDataPreview = $<HTMLPreElement>('templateDataPreview');
const templateProjectionPreview = $<HTMLPreElement>('templateProjectionPreview');
const templateRuntimeLabel = $<HTMLElement>('templateRuntimeLabel');
const exportTemplatesBtn = $<HTMLButtonElement>('exportTemplates');
const importTemplatesBtn = $<HTMLButtonElement>('importTemplates');
const importTemplatesFile = $<HTMLInputElement>('importTemplatesFile');
const templateTransferStatus = $<HTMLParagraphElement>('templateTransferStatus');
const templateList = $<HTMLDivElement>('templateList');
const templateListEmpty = $<HTMLParagraphElement>('templateListEmpty');
const templateLoadBtn = $<HTMLButtonElement>('templateLoad');
const templateDeleteBtn = $<HTMLButtonElement>('templateDelete');
const templateOverwrite = $<HTMLInputElement>('templateOverwrite');
const viewerEl = $<HTMLDivElement>('viewer');
const viewerProgressMount = document.createElement('span');
viewerProgressMount.id = 'viewerProgressMount';
viewerProgressMount.className = 'viewer-progress-mount';
viewerEl.parentElement!.append(viewerProgressMount);
const resultPanel = document.querySelector('.result-panel') as HTMLElement;
const zoomOutBtn = $<HTMLButtonElement>('zoomOut');
const zoomInBtn = $<HTMLButtonElement>('zoomIn');
const fitBtn = $<HTMLButtonElement>('fitWidth');
const fitPageHeightBtn = $<HTMLButtonElement>('fitPageHeight');
const fitAllPagesBtn = $<HTMLButtonElement>('fitAllPages');
const resetViewBtn = $<HTMLButtonElement>('resetView');
const fullscreenBtn = $<HTMLButtonElement>('fullscreen');
const zoomLevel = $<HTMLInputElement>('zoomLevel');
const pageJump = $<HTMLInputElement>('pageJump');
const pageJumpTotal = $<HTMLOutputElement>('pageJumpTotal');
const pageCount = $<HTMLSpanElement>('pageCount');
const openPdf = $<HTMLAnchorElement>('openPdf');
const downloadPdf = $<HTMLAnchorElement>('downloadPdf');
const appFooter = $<HTMLElement>('appFooter');
const livePreview = $<HTMLInputElement>('livePreview');
const sdkLangSel = $<HTMLSelectElement>('sdkLang');
const summaryLanguage = $<HTMLSelectElement>('summaryLanguage');
const summaryMode = $<HTMLSelectElement>('summaryMode');
const operationType = $<HTMLSelectElement>('operationType');
const operationCapabilitySummary = $<HTMLElement>('operationCapabilitySummary');
const templateOperationGroups = $<HTMLElement>('templateOperationGroups');
const summarySetup = $<HTMLOListElement>('summarySetup');
const summaryFiles = $<HTMLDivElement>('summaryFiles');
const summaryFileLabel = $<HTMLElement>('summaryFileLabel');
const summaryFileHint = $<HTMLParagraphElement>('summaryFileHint');
const summaryState = $<HTMLElement>('summaryState');
const summarySource = $<HTMLPreElement>('summarySource');
const copySummaryBtn = $<HTMLButtonElement>('copySummary');
let currentSummarySet: SdkSourceSet | null = null;
let selectedSummaryPath = '';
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
// Keep our own copy of the rendered bytes: pdf.js detaches the buffer it gets.
let lastPdf: ArrayBuffer | null = null;
let pdfPublicationId = '';
let pdfDocumentRevision = 0;
let viewerRenderRevision = 0;
let displayedPageBounds: PdfPageBounds[] = [];
let viewerCrispTimer: ReturnType<typeof setTimeout> | null = null;
let viewerWindowTimer: ReturnType<typeof setTimeout> | null = null;
let viewerRasterController: AbortController | null = null;
let zoom = 1;
let fitMode: PdfFitMode = 'width';
let activePage = 1;
let viewerScrollFrame = 0;
let viewerFocusScrollInFlight = false;
let finalPdf: ArrayBuffer | null = null;
let committedPublicationSnapshot: Readonly<CommittedPublicationSnapshot> | null = null;
let themeTransitionTimer: ReturnType<typeof setTimeout> | null = null;
let autoPreviewTimer: ReturnType<typeof setTimeout> | null = null;
let autoPreviewController: AbortController | null = null;
let autoPreviewRevision = 0;
let finalRenderController: AbortController | null = null;
let projectionRenderController: AbortController | null = null;
let finalPdfReady = false;
let measurementsCurrent = false;
let lastPageCount = 0;
let editingTemplateId: string | null = null;
let selectedTemplateId = ACTUAL_TEMPLATE_ID;
let templateApplyRevision = 0;
let actualTemplateSnapshot: Omit<Example, 'id' | 'builtin' | 'name'> = {
	html: '',
	css: '',
	styleType: 'css',
	size: 'A4',
	dataJson: '[]',
	projection: '',
	projectionRuntime: 'web-ts',
	repeatEnabled: false,
	repeatOrder: 'sequential',
	repeatCount: 1,
	mediaArchive: '',
};
let selectedTemplateSnapshot = actualTemplateSnapshot;
let selectedDataPresetId = ACTUAL_DATA_PRESET_ID;
let editingDataPresetId: string | null = null;
let actualDataSnapshot = { dataJson: '[]', callback: '' };
let selectedDataSnapshot = actualDataSnapshot;
let mediaAssets: MediaAsset[] = [];
let lastCodeState: { key: StringKey; kind: 'idle' | 'busy' | 'ok' | 'error' } = { key: 'previewIdle', kind: 'idle' };
const HOT_RELOAD_SNAPSHOT_KEY = 'yampdf-hot-reload-snapshot';
const ZOOM_MIN = PDF_ZOOM_MIN, ZOOM_MAX = PDF_ZOOM_MAX;
const LIVE_PREVIEW_DELAY_MS = 1000;
const VIEWER_CRISP_DELAY_MS = 140;
const VIEWER_SCROLL_FRACTIONAL_TOLERANCE_PX = 1;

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
		render(<FooterStatusComponent kind={lastCodeState.kind} label={t(lastCodeState.key, lang)} />, footerStatusMount);
	}
	render(<ViewerProgressComponent kind={lastCodeState.kind} />, viewerProgressMount);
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
		populateCapabilityLanguages(summaryLanguage, installedCapabilityCatalog, 'summaryBackendGroup', 'summaryBrowserGroup');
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
	renderPageSummary();
	renderStatus();
	renderFormatState();
	renderSourceDiagnostics();
	renderProjectionDiagnostics();
	fillExamples();
	fillDataPresets();
	renderSummaryWorkspace();
	if (installedCapabilityCatalog) selectCapabilityOperation(operationType.value, false);
	if (exampleDialog.open) renderTemplateManager();
	if (dataDialog.open) renderDataPresetManager();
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

/* ---------- examples + complete workspace template manager ---------- */
async function applyTemplateToActual(example: Omit<Example, 'id' | 'builtin'> | Example, dirty = true): Promise<boolean> {
	cancelPendingFinalRender();
	syncDocumentState();
	const applyRevision = ++templateApplyRevision;
	const inputToken = documentState.capture();
	const publicationIdentity = 'id' in example && typeof example.id === 'string'
		? examplePublicationIdentity(example, publicationIntentToken())
		: createNeutralPublicationIdentity(publicationIntentToken());
	const styleLanguage = example.styleType ?? 'css';
	const [formattedHtml, formattedCss, loadedMedia] = await Promise.all([
		formatHtml(example.html).catch(() => example.html),
		formatStyle(example.css, styleLanguage).catch(() => example.css),
		typeof example.mediaArchive === 'string' && example.mediaArchive
			? parseMediaArchive(example.mediaArchive).catch(() => mediaAssets)
			: Promise.resolve(typeof example.mediaArchive === 'string' ? [] : mediaAssets),
	]);
	if (applyRevision !== templateApplyRevision) return false;
	if (!documentState.isCurrent(inputToken)) {
		examplesSel.value = '';
		documentState.clearTemplate();
		renderTemplateIdentity();
		return false;
	}
	html.value = formattedHtml;
	css.value = formattedCss;
	styleType.value = styleLanguage;
	applyPageSize(example.size);
	if (typeof example.dataJson === 'string') repeatDataTa.value = example.dataJson;
	if (typeof example.projection === 'string') repeatTemplateTa.value = example.projection;
	if (example.projectionRuntime) sdkLangSel.value = example.projectionRuntime;
	const migratedRepeat = migrateRepeatState({
		operation: example.operation,
		repeatEnabled: example.repeatEnabled ?? (example.operation === undefined ? repeatEnabledInput.checked : undefined),
		repeatCount: example.repeatCount ?? Number(repeatCountInput.value),
		repeatOrder: example.repeatOrder,
	});
	repeatEnabledInput.checked = migratedRepeat.repeatEnabled;
	repeatOrderSequential.checked = migratedRepeat.repeatOrder === 'sequential';
	repeatOrderInterleaved.checked = migratedRepeat.repeatOrder === 'interleaved';
	repeatCountInput.value = String(migratedRepeat.repeatCount);
	mediaAssets = loadedMedia;
	if (example.dataJson !== undefined || example.projection !== undefined) repeatPresetSel.value = 'custom';
	persistMediaArchive();
	syncHighlight(html, htmlHl, highlightHtml);
	syncHighlight(css, cssHl, highlightCss);
	syncHighlight(repeatDataTa, repeatDataHl, highlightJson);
	syncHighlight(repeatTemplateTa, repeatTemplateHl, highlightCallback);
	renderMediaAssets();
	renderDataSummary();
	syncRepeatVisibility();
	syncSizeVisibility();
	syncDropdowns();
	scheduleSourceDiagnostics();
	if ('id' in example && typeof example.id === 'string') documentState.applyTemplate(example.id, documentStatePatch());
	else syncDocumentState();
	setExpectedPublicationIdentity(publicationIdentity);
	renderTemplateIdentity();
	scheduleProjectionValidation(false);
	if (dirty) markPreviewDirty();
	return true;
}

function fillExamples(): void {
	const current = examplesSel.value;
	examplesSel.innerHTML = `<option value="">${t('examplesPlaceholder', lang)}</option>`;
	const records = allExamples(storage);
	const groups: [StringKey, Example[]][] = [
		['builtinGroup', allExamples(storage).filter((e) => e.builtin)],
		['userGroup', loadUserExamples(storage)],
	];
	for (const [label, list] of groups) {
		if (list.length === 0) continue;
		const og = document.createElement('optgroup');
		og.label = t(label, lang);
		for (const example of list) {
			const option = document.createElement('option');
			option.value = example.id;
			option.textContent = example.name[lang] || example.name.en;
			og.appendChild(option);
		}
		examplesSel.appendChild(og);
	}
	examplesSel.value = current;
	templateQuickList.replaceChildren(...records.map((example) => {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'template-quick-item';
		button.dataset.exampleId = example.id;
		button.setAttribute('role', 'listitem');
		const preview = document.createElement('span');
		preview.className = 'template-quick-preview';
		const previewUrl = mediaArchivePreviewUrl(example.mediaArchive ?? '', `${example.html}\n${example.css}`);
		if (previewUrl) {
			const image = document.createElement('img');
			image.src = previewUrl;
			image.alt = '';
			image.loading = 'lazy';
			preview.appendChild(image);
		} else {
			preview.classList.add('is-text');
			preview.textContent = 'Aa';
		}
		const copy = document.createElement('span');
		copy.className = 'template-quick-copy';
		const title = document.createElement('strong');
		title.textContent = example.name[lang] || example.name.en;
		const detail = document.createElement('small');
		const variantCount = compatibleDataPresets(allDataPresets(storage), example.id).length;
		detail.textContent = `${typeof example.size === 'string' ? example.size : example.size.join(' × ')} · ${(example.styleType ?? 'css').toUpperCase()} · ${variantCount} ${t('dataVariantsAvailable', lang)}`;
		copy.append(title, detail);
		button.append(preview, copy);
		button.classList.toggle('is-selected', example.id === examplesSel.value);
		return button;
	}));
	syncDropdowns();
	if (exampleDialog.open) renderTemplateManager();
}

async function loadEmptyTemplate(dirty = true): Promise<void> {
	cancelPendingFinalRender();
	templateApplyRevision++;
	await applyTemplateToActual({
		name: { en: 'Empty', es: 'Vacío' },
		html: '<main></main>',
		css: '',
		styleType: 'css',
		size: 'A4',
		dataJson: '[]',
		projection: '',
		projectionRuntime: 'web-ts',
		operation: 'off',
		repeatEnabled: false,
		repeatOrder: 'sequential',
		repeatCount: 1,
		mediaArchive: '',
	}, dirty);
	examplesSel.value = '';
	documentState.clearTemplate();
	documentState.clearDataPreset();
	fillDataPresets();
	renderTemplateIdentity();
	syncDropdowns();
	setStatus('emptyTemplateLoaded', 'ok');
}

async function loadExample(id: string, dirty = true): Promise<void> {
	const example = allExamples(storage).find((candidate) => candidate.id === id);
	if (!example) return;
	const applied = await applyTemplateToActual(example, dirty);
	if (!applied) return;
	examplesSel.value = id;
	fillDataPresets();
	if (example.dataJson === undefined && example.projection === undefined) {
		const currentIsCompatible = compatibleDataPresets(allDataPresets(storage), id)
			.some((preset) => preset.id === repeatPresetSel.value);
		const suggested = suggestDataPreset(id);
		if (!currentIsCompatible && suggested) applyRepeatPreset(suggested, false);
		documentState.applyTemplate(id, documentStatePatch());
	}
	for (const button of templateQuickList.querySelectorAll<HTMLButtonElement>('[data-example-id]')) {
		button.classList.toggle('is-selected', button.dataset.exampleId === id);
	}
	syncDropdowns();
	renderTemplateIdentity();
	setStatus('exampleLoaded', 'ok', `: ${example.name[lang] || example.name.en}`);
	if (dirty) await renderFinalDocument();
}
examplesSel.addEventListener('change', () => {
	if (examplesSel.value) void loadExample(examplesSel.value);
	else void loadEmptyTemplate();
});
templateQuickList.addEventListener('click', (event) => {
	const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-example-id]');
	if (button?.dataset.exampleId) void loadExample(button.dataset.exampleId);
});

function templateRecordName(example: Example): string {
	return example.name[lang] || example.name.en;
}

function renderTemplatePreview(snapshot = selectedTemplateSnapshot): void {
	const dataJson = snapshot.dataJson ?? '[]';
	let dataCount = 0;
	try { dataCount = JSON.parse(dataJson).length; } catch {}
	templateHtmlCount.textContent = `${snapshot.html.length}`;
	templateStyleCount.textContent = `${(snapshot.styleType ?? 'css').toUpperCase()} · ${snapshot.css.length}`;
	templateDataCount.textContent = `${dataCount}`;
	templateRuntimeLabel.textContent = `${snapshot.projectionRuntime ?? 'web-ts'} · ${snapshot.repeatEnabled ? snapshot.repeatOrder ?? 'sequential' : 'single'}`;
	templateHtmlPreview.innerHTML = highlightHtml(snapshot.html) + '\n';
	templateStylePreview.innerHTML = highlightCss(snapshot.css) + '\n';
	templateDataPreview.innerHTML = highlightJson(dataJson) + '\n';
	templateProjectionPreview.innerHTML = highlightCallback(snapshot.projection ?? '') + '\n';
}

function selectTemplateRecord(id: string): void {
	const entry = templateManagerEntries(actualTemplateSnapshot, allExamples(storage)).find((candidate) => candidate.id === id);
	if (!entry) return;
	selectedTemplateId = id;
	editingTemplateId = entry.kind === 'saved' ? id : null;
	selectedTemplateSnapshot = {
		html: entry.record.html,
		css: entry.record.css,
		styleType: entry.record.styleType ?? 'css',
		size: entry.record.size,
		dataJson: entry.record.dataJson ?? actualTemplateSnapshot.dataJson ?? '[]',
		projection: entry.record.projection ?? actualTemplateSnapshot.projection ?? '',
		projectionRuntime: entry.record.projectionRuntime ?? actualTemplateSnapshot.projectionRuntime ?? 'web-ts',
		repeatEnabled: entry.record.repeatEnabled ?? actualTemplateSnapshot.repeatEnabled ?? false,
		repeatOrder: entry.record.repeatOrder ?? actualTemplateSnapshot.repeatOrder ?? 'sequential',
		repeatCount: entry.record.repeatCount ?? actualTemplateSnapshot.repeatCount ?? 1,
		mediaArchive: entry.record.mediaArchive ?? actualTemplateSnapshot.mediaArchive ?? '',
	};
	exampleName.value = entry.kind === 'saved' ? templateRecordName(entry.record) : '';
	templateLoadBtn.disabled = entry.kind === 'actual';
	templateLoadBtn.classList.toggle('ghost', entry.kind === 'actual');
	templateDeleteBtn.disabled = entry.kind !== 'saved';
	templateOverwrite.checked = false;
	(templateOverwrite.closest('label') as HTMLElement).hidden = true;
	const templateConfirm = $<HTMLButtonElement>('exampleConfirm');
	templateConfirm.textContent = t(entry.kind === 'saved' ? 'updateTemplateBtn' : 'saveTemplateBtn', lang);
	templateConfirm.classList.toggle('ghost', entry.kind === 'saved');
	for (const button of Array.from(templateList.querySelectorAll<HTMLButtonElement>('button'))) {
		const selected = button.dataset.templateId === id;
		button.classList.toggle('is-selected', selected);
		button.setAttribute('aria-selected', String(selected));
	}
	renderTemplatePreview();
}

function renderTemplateManager(): void {
	const entries = templateManagerEntries(actualTemplateSnapshot, allExamples(storage));
	templateList.replaceChildren(...entries.map((entry) => {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = `record-list-item${entry.kind === 'actual' ? ' is-actual' : ''}`;
		button.dataset.templateId = entry.id;
		button.setAttribute('role', 'option');
		button.textContent = entry.kind === 'actual' ? t('actualEntry', lang) : templateRecordName(entry.record);
		return button;
	}));
	templateListEmpty.hidden = entries.length > 1;
	if (!entries.some((entry) => entry.id === selectedTemplateId)) selectedTemplateId = ACTUAL_TEMPLATE_ID;
	selectTemplateRecord(selectedTemplateId);
}

templateList.addEventListener('click', (event) => {
	const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-template-id]');
	if (button?.dataset.templateId) selectTemplateRecord(button.dataset.templateId);
});
$<HTMLButtonElement>('saveExample').addEventListener('click', () => {
	const savedSize = sizeValue();
	if (!savedSize) { setStatus('customSizeInvalid', 'error'); return; }
	actualTemplateSnapshot = {
		html: html.value,
		css: css.value,
		styleType: styleType.value as StyleLanguage,
		size: savedSize,
		dataJson: repeatDataTa.value,
		projection: repeatTemplateTa.value,
		projectionRuntime: sdkLangSel.value as Example['projectionRuntime'],
		repeatEnabled: repeatEnabledInput.checked,
		repeatOrder: repeatOrderInterleaved.checked ? 'interleaved' : 'sequential',
		repeatCount: Math.max(1, Math.floor(Number(repeatCountInput.value) || 1)),
		mediaArchive: exportMediaArchive(mediaAssets),
	};
	selectedTemplateId = ACTUAL_TEMPLATE_ID;
	templateTransferStatus.textContent = '';
	renderTemplateManager();
	exampleDialog.showModal();
	if (selectedTemplateId === ACTUAL_TEMPLATE_ID) exampleName.focus();
});
$<HTMLButtonElement>('exampleCancel').addEventListener('click', () => exampleDialog.close());

templateLoadBtn.addEventListener('click', async () => {
	const record = allExamples(storage).find((example) => example.id === selectedTemplateId);
	if (!record) return;
	exampleDialog.close();
	await loadExample(record.id);
});

templateDeleteBtn.addEventListener('click', () => {
	if (!editingTemplateId) return;
	deleteUserExample(storage, editingTemplateId);
	if (examplesSel.value === editingTemplateId) {
		examplesSel.value = '';
		documentState.clearTemplate();
	}
	editingTemplateId = null;
	selectedTemplateId = ACTUAL_TEMPLATE_ID;
	fillExamples();
	renderTemplateManager();
	renderTemplateIdentity();
	templateTransferStatus.textContent = t('templateDeleted', lang);
});

$<HTMLButtonElement>('exampleConfirm').addEventListener('click', () => {
	const name = exampleName.value.trim();
	if (!name) { exampleName.focus(); return; }
	if (normalizeRecordName(name) === normalizeRecordName(t('actualEntry', lang))) {
		templateTransferStatus.textContent = t('templateNameActual', lang);
		exampleName.focus();
		return;
	}
	const fields = {
		name: { en: name, es: name },
		...selectedTemplateSnapshot,
	};
	try {
		const saved = editingTemplateId
			? updateUserExample(storage, editingTemplateId, fields)
			: saveUserExample(storage, fields, { overwrite: templateOverwrite.checked });
		if (!saved) throw new Error('Template is no longer available');
		exampleDialog.close();
		fillExamples();
		examplesSel.value = saved.id;
		documentState.applyTemplate(saved.id, documentStatePatch());
		renderTemplateIdentity();
		syncDropdowns();
		setStatus('exampleSaved', 'ok', `: ${name}`);
	} catch (error) {
		if (error instanceof DuplicateRecordNameError) {
			templateTransferStatus.textContent = t('templateNameExists', lang);
			(templateOverwrite.closest('label') as HTMLElement).hidden = false;
		} else {
			templateTransferStatus.textContent = String((error as Error).message ?? error);
		}
		exampleName.focus();
	}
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
		const source = await file.text();
		const records = parseTemplateArchive(source);
		const actual = records[0];
		if (!actual) throw new Error('No valid YamPdf templates found');
		const result = importUserExamples(storage, source, { overwrite: templateOverwrite.checked });
		await applyTemplateToActual(actual);
		fillExamples();
		exampleDialog.close();
		setStatus('templatesImported', 'ok', `: ${result.imported}; ${result.skipped} ${t('templatesSkipped', lang)}`);
	} catch {
		templateTransferStatus.textContent = t('templateImportInvalid', lang);
	}
	importTemplatesFile.value = '';
});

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
const manageDataBtn = $<HTMLButtonElement>('manageData');
const dataPresetSummary = $<HTMLParagraphElement>('dataPresetSummary');
const dataPresetPreview = $<HTMLPreElement>('dataPresetPreview');
const dataDialog = $<HTMLDialogElement>('dataDialog');
const dataPresetList = $<HTMLDivElement>('dataPresetList');
const dataPresetListEmpty = $<HTMLParagraphElement>('dataPresetListEmpty');
const dataPresetName = $<HTMLInputElement>('dataPresetName');
const dataLoadBtn = $<HTMLButtonElement>('dataLoad');
const dataDeleteBtn = $<HTMLButtonElement>('dataDelete');
const dataOverwrite = $<HTMLInputElement>('dataOverwrite');
const dataConfirmBtn = $<HTMLButtonElement>('dataConfirm');
const dataTransferStatus = $<HTMLParagraphElement>('dataTransferStatus');
const exportDataPresetsBtn = $<HTMLButtonElement>('exportDataPresets');
const importDataPresetsBtn = $<HTMLButtonElement>('importDataPresets');
const importDataPresetsFile = $<HTMLInputElement>('importDataPresetsFile');
const mediaFile = $<HTMLInputElement>('mediaFile');
const mediaAssetsEl = $<HTMLDivElement>('mediaAssets');
const dataItemControls = $<HTMLDivElement>('dataItemControls');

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
		mediaArchive: exportMediaArchive(mediaAssets),
		...repeat,
		livePreview: livePreview.checked,
	};
}

const documentState = new DocumentStateStore(documentStatePatch());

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

function currentRepeatData(): unknown[] | null {
	try {
		const parsed = JSON.parse(repeatDataTa.value);
		return Array.isArray(parsed) ? parsed : null;
	} catch {
		return null;
	}
}

function currentManagedData(): unknown[] | null {
	try {
		const parsed = JSON.parse(dataEditorTa.value);
		return Array.isArray(parsed) ? parsed : null;
	} catch {
		return null;
	}
}

function currentActualData(): unknown[] | null {
	return currentRepeatData();
}

function writeActualData(data: unknown[]): void {
	repeatDataTa.value = JSON.stringify(data, null, 2);
	syncHighlight(repeatDataTa, repeatDataHl, highlightJson);
	repeatPresetSel.value = 'custom';
	documentState.clearDataPreset();
	renderDataSummary();
	scheduleProjectionValidation();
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
	renderDataSummary();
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

function renderDataSummary(): void {
	const selected = repeatPresetSel.selectedOptions[0];
	const data = currentRepeatData();
	const count = data?.length ?? 0;
	const compatibility = examplesSel.value ? t('dataPresetCompatibleOnly', lang) : t('dataPresetAllAvailable', lang);
	dataPresetSummary.textContent = `${selected?.textContent ?? t('dataPresetUndefined', lang)} · ${count} ${t('dataItemsCount', lang)} · ${compatibility}`;
	const sample = data?.[0];
	const sampleText = sample === undefined ? '[]' : JSON.stringify(sample, null, 2);
	dataPresetPreview.textContent = `${sampleText}\n\n${repeatTemplateTa.value.trim().slice(0, 1600)}`;
	renderDataItemControls();
}

function fillDataPresets(): void {
	const current = repeatPresetSel.value;
	const compatible = compatibleDataPresets(allDataPresets(storage), examplesSel.value || null);
	const custom = document.createElement('option');
	custom.value = 'custom';
	custom.textContent = t('repeatPresetCustom', lang);
	repeatPresetSel.replaceChildren(custom);
	for (const [label, list] of [
		['builtinGroup', compatible.filter((preset) => preset.builtin)],
		['userGroup', compatible.filter((preset) => !preset.builtin)],
	] as const) {
		if (list.length === 0) continue;
		const group = document.createElement('optgroup');
		group.label = t(label, lang);
		for (const preset of list) {
			const option = document.createElement('option');
			option.value = preset.id;
			option.textContent = preset.name[lang] || preset.name.en;
			group.append(option);
		}
		repeatPresetSel.append(group);
	}
	if (Array.from(repeatPresetSel.options).some((option) => option.value === current)) repeatPresetSel.value = current;
	else repeatPresetSel.value = 'custom';
	syncDropdowns();
	renderDataSummary();
}

function syncDataEditors(): void {
	syncHighlight(dataEditorTa, dataEditorHl, highlightJson);
	syncHighlight(dataCallbackTa, dataCallbackHl, highlightCallback);
}

function applyRepeatPreset(id: string, dirty = true): void {
	const preset = findDataPreset(storage, id);
	if (!preset) return;
	repeatPresetSel.value = id;
	repeatDataTa.value = JSON.stringify(preset.data, null, 2);
	repeatTemplateTa.value = preset.callback;
	if (dataDialog.open && selectedDataPresetId === ACTUAL_DATA_PRESET_ID) {
		actualDataSnapshot = { dataJson: repeatDataTa.value, callback: repeatTemplateTa.value };
		selectDataPresetRecord(ACTUAL_DATA_PRESET_ID);
	}
	renderDataSummary();
	documentState.applyDataPreset(id, documentStatePatch());
	if (dirty) scheduleProjectionValidation();
	syncDropdowns();
}

function dataPresetRecordName(preset: DataPreset): string {
	return preset.name[lang] || preset.name.en;
}

function selectDataPresetRecord(id: string): void {
	const actualData = currentRepeatDataFromSnapshot(actualDataSnapshot);
	const entry = dataPresetManagerEntries(actualData, loadUserDataPresets(storage), examplesSel.value || null).find((candidate) => candidate.id === id);
	if (!entry) return;
	selectedDataPresetId = id;
	editingDataPresetId = entry.kind === 'saved' ? id : null;
	selectedDataSnapshot = entry.kind === 'actual'
		? { ...actualDataSnapshot }
		: { dataJson: JSON.stringify(entry.record.data, null, 2), callback: entry.record.callback };
	dataEditorTa.value = selectedDataSnapshot.dataJson;
	dataCallbackTa.value = selectedDataSnapshot.callback;
	dataPresetName.value = entry.kind === 'saved' ? dataPresetRecordName(entry.record) : '';
	dataPresetName.placeholder = t('dataPresetUndefined', lang);
	dataLoadBtn.disabled = false;
	dataDeleteBtn.disabled = entry.kind !== 'saved';
	dataOverwrite.checked = false;
	(dataOverwrite.closest('label') as HTMLElement).hidden = true;
	dataConfirmBtn.textContent = t(entry.kind === 'saved' ? 'updateDataPreset' : 'saveDataPreset', lang);
	dataConfirmBtn.classList.toggle('ghost', true);
	for (const button of Array.from(dataPresetList.querySelectorAll<HTMLButtonElement>('button'))) {
		const selected = button.dataset.presetId === id;
		button.classList.toggle('is-selected', selected);
		button.setAttribute('aria-selected', String(selected));
	}
	syncDataEditors();
}

function renderDataPresetManager(): void {
	const actualData = currentRepeatDataFromSnapshot(actualDataSnapshot);
	const entries = dataPresetManagerEntries(actualData, loadUserDataPresets(storage), examplesSel.value || null);
	dataPresetList.replaceChildren(...entries.map((entry) => {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = `record-list-item${entry.kind === 'actual' ? ' is-actual' : ''}`;
		button.dataset.presetId = entry.id;
		button.setAttribute('role', 'option');
		button.textContent = entry.kind === 'actual' ? t('dataPresetUndefined', lang) : dataPresetRecordName(entry.record);
		return button;
	}));
	dataPresetListEmpty.hidden = entries.length > 1;
	if (!entries.some((entry) => entry.id === selectedDataPresetId)) selectedDataPresetId = ACTUAL_DATA_PRESET_ID;
	selectDataPresetRecord(selectedDataPresetId);
}

function currentRepeatDataFromSnapshot(snapshot: { dataJson: string; callback: string }): Omit<DataPreset, 'id' | 'builtin' | 'name'> {
	let data: unknown[] = [];
	try {
		const parsed = JSON.parse(snapshot.dataJson);
		if (Array.isArray(parsed)) data = parsed;
	} catch {}
	return { data, callback: snapshot.callback };
}

function persistMediaArchive(): void {
	try { localStorage.setItem('yampdf-media', exportMediaArchive(mediaAssets)); }
	catch { dataTransferStatus.textContent = t('mediaStorageFailed', lang); }
}

function renderMediaAssets(): void {
	mediaAssetsEl.replaceChildren(...mediaAssets.map((asset) => {
		const item = document.createElement('div');
		item.className = 'media-asset';
		const image = document.createElement('img');
		image.src = asset.dataUrl;
		image.alt = asset.name;
		const name = document.createElement('span');
		name.textContent = asset.alias;
		name.title = asset.name;
		item.append(image, name);
		return item;
	}));
	renderDataItemControls();
}

function dimensionParts(size: unknown): { value: string; unit: string }[] {
	const values = Array.isArray(size) ? size.slice(0, 2) : [];
	return [0, 1].map((index) => {
		const match = typeof values[index] === 'string' ? /^([0-9]+(?:\.[0-9]+)?)(mm|cm|in|pt)$/.exec(values[index] as string) : null;
		return match ? { value: match[1]!, unit: match[2]! } : { value: '', unit: 'mm' };
	});
}

function updateDataItem(index: number, update: (record: Record<string, unknown>) => void): void {
	const data = currentActualData();
	if (!data) return;
	const current = data[index];
	if (!current || typeof current !== 'object' || Array.isArray(current)) return;
	const record = { ...(current as Record<string, unknown>) };
	update(record);
	data[index] = record;
	writeActualData(data);
}

function renderDataItemControls(): void {
	const data = currentActualData();
	if (!data) {
		dataItemControls.replaceChildren();
		return;
	}
	const rows = data.map((item, index) => {
		const row = document.createElement('div');
		row.className = 'data-item-row';
		const title = document.createElement('div');
		title.className = 'field data-item-title';
		const titleLabel = document.createElement('span');
		titleLabel.className = 'field-label';
		titleLabel.textContent = `${t('dataItem', lang)} ${index + 1}`;
		const titleValue = document.createElement('strong');
		titleValue.textContent = item && typeof item === 'object' && 'name' in item
			? String((item as { name?: unknown }).name ?? index + 1)
			: String(item ?? index + 1);
		title.append(titleLabel, titleValue);
		row.append(title);
		if (!item || typeof item !== 'object' || Array.isArray(item)) {
			const note = document.createElement('p');
			note.className = 'dialog-copy';
			note.textContent = t('primitiveDataItem', lang);
			row.append(note);
			return row;
		}
		const record = item as Record<string, unknown>;
		const imageField = document.createElement('label');
		imageField.className = 'field';
		const imageLabel = document.createElement('span');
		imageLabel.className = 'field-label';
		imageLabel.textContent = t('dataImage', lang);
		const imageSelect = document.createElement('select');
		const none = document.createElement('option');
		none.value = '';
		none.textContent = t('noImage', lang);
		imageSelect.append(none);
		for (const asset of mediaAssets) {
			const option = document.createElement('option');
			option.value = asset.id;
			option.textContent = asset.alias;
			imageSelect.append(option);
		}
		imageSelect.value = typeof record.image === 'string' ? record.image : '';
		imageSelect.addEventListener('change', () => {
			const asset = mediaAssets.find((candidate) => candidate.id === imageSelect.value);
			if (asset) {
				const updated = currentActualData();
				if (updated) writeActualData(assignMediaAsset(updated, index, 'image', asset));
			} else {
				updateDataItem(index, (target) => { delete target.image; });
			}
		});
		imageField.append(imageLabel, imageSelect);
		row.append(imageField);
		const dimensions = dimensionParts(record.size);
		const unit = dimensions[0]!.unit === dimensions[1]!.unit ? dimensions[0]!.unit : 'mm';
		const width = document.createElement('input');
		width.type = 'number';
		width.min = '0.1';
		width.step = '0.1';
		width.value = dimensions[0]!.value;
		const height = document.createElement('input');
		height.type = 'number';
		height.min = '0.1';
		height.step = '0.1';
		height.value = dimensions[1]!.value;
		const unitSelect = document.createElement('select');
		for (const value of ['mm', 'cm', 'in', 'pt']) {
			const option = document.createElement('option');
			option.value = value;
			option.textContent = value;
			unitSelect.append(option);
		}
		unitSelect.value = unit;
		const dimensionChange = () => updateDataItem(index, (target) => {
			const widthValue = Number(width.value);
			const heightValue = Number(height.value);
			if (widthValue > 0 && heightValue > 0) target.size = [`${width.value}${unitSelect.value}`, `${height.value}${unitSelect.value}`];
			else delete target.size;
		});
		width.addEventListener('change', dimensionChange);
		height.addEventListener('change', dimensionChange);
		unitSelect.addEventListener('change', dimensionChange);
		for (const [labelText, control] of [[t('itemWidth', lang), width], [t('itemHeight', lang), height], [t('itemUnit', lang), unitSelect]] as const) {
			const field = document.createElement('label');
			field.className = 'field';
			const label = document.createElement('span');
			label.className = 'field-label';
			label.textContent = labelText;
			field.append(label, control);
			row.append(field);
		}
		return row;
	});
	dataItemControls.replaceChildren(...rows);
}

function syncRepeatVisibility(): void {
	syncDocumentState();
	countField.hidden = !repeatEnabledInput.checked || currentDataProjectionEnabled();
	dataFields.hidden = false;
	renderDataSummary();
}

manageDataBtn.addEventListener('click', () => {
	actualDataSnapshot = { dataJson: repeatDataTa.value, callback: repeatTemplateTa.value };
	selectedDataPresetId = repeatPresetSel.value !== 'custom' && allDataPresets(storage).some((preset) => preset.id === repeatPresetSel.value)
		? repeatPresetSel.value
		: ACTUAL_DATA_PRESET_ID;
	dataTransferStatus.textContent = '';
	renderDataPresetManager();
	dataDialog.showModal();
	if (selectedDataPresetId === ACTUAL_DATA_PRESET_ID) dataPresetName.focus();
});
$<HTMLButtonElement>('dataCancel').addEventListener('click', () => dataDialog.close());
dataPresetList.addEventListener('click', (event) => {
	const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-preset-id]');
	if (button?.dataset.presetId) selectDataPresetRecord(button.dataset.presetId);
});
dataLoadBtn.addEventListener('click', () => {
	const data = currentManagedData();
	if (!data) { dataTransferStatus.textContent = t('repeatBadData', lang); return; }
	repeatDataTa.value = dataEditorTa.value;
	repeatTemplateTa.value = dataCallbackTa.value;
	repeatPresetSel.value = 'custom';
	documentState.clearDataPreset();
	renderDataSummary();
	scheduleProjectionValidation();
	dataDialog.close();
});
dataDeleteBtn.addEventListener('click', () => {
	if (!editingDataPresetId) return;
	deleteUserDataPreset(storage, editingDataPresetId);
	selectedDataPresetId = ACTUAL_DATA_PRESET_ID;
	fillDataPresets();
	renderDataPresetManager();
	dataTransferStatus.textContent = t('dataDeleted', lang);
});
dataConfirmBtn.addEventListener('click', () => {
	const name = dataPresetName.value.trim();
	if (!name) { dataPresetName.focus(); return; }
	if (normalizeRecordName(name) === normalizeRecordName(t('actualEntry', lang))
		|| normalizeRecordName(name) === normalizeRecordName(t('dataPresetUndefined', lang))) {
		dataTransferStatus.textContent = t('templateNameActual', lang);
		return;
	}
	const data = currentManagedData();
	if (!data) { dataTransferStatus.textContent = t('repeatBadData', lang); return; }
	const fields = {
		name: { en: name, es: name },
		data,
		callback: dataCallbackTa.value,
		suggestedFor: examplesSel.value ? [examplesSel.value] : undefined,
	};
	try {
		const saved = editingDataPresetId
			? updateUserDataPreset(storage, editingDataPresetId, fields)
			: saveUserDataPreset(storage, fields, { overwrite: dataOverwrite.checked });
		if (!saved) throw new Error('Data preset is no longer available');
		fillDataPresets();
		dataDialog.close();
		setStatus('dataPresetSaved', 'ok', `: ${name}`);
	} catch (error) {
		if (error instanceof DuplicateRecordNameError) {
			dataTransferStatus.textContent = t('dataNameExists', lang);
			(dataOverwrite.closest('label') as HTMLElement).hidden = false;
		} else {
			dataTransferStatus.textContent = String((error as Error).message ?? error);
		}
	}
});

function downloadArchive(source: string, filename: string): void {
	downloadSource(source, filename, 'application/json');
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

function sourceMimeType(file: SdkSourceFile): string {
	if (file.language === 'html') return 'text/html;charset=utf-8';
	if (file.language === 'css') return 'text/css;charset=utf-8';
	if (file.language === 'json') return 'application/json';
	return 'text/plain;charset=utf-8';
}

function renderSummaryFile(file: SdkSourceFile): void {
	selectedSummaryPath = file.path;
	summaryFileLabel.textContent = file.path;
	let highlighted = file.content;
	if (file.language === 'html') highlighted = highlightHtml(file.content);
	else if (file.language === 'css') highlighted = highlightCss(file.content);
	else if (file.language === 'json') highlighted = highlightJson(file.content);
	else highlighted = highlightSdk(file.content, file.language === 'web-ts' ? 'ts' : file.language === 'web-js' ? 'js' : file.language);
	summarySource.innerHTML = highlighted;
	const hintKey = file.path === 'job.json'
		? 'summaryJobHint'
		: file.path === 'document.html'
			? 'summaryHtmlHint'
			: file.path === 'styles.css'
				? 'summaryCssHint'
				: file.path === 'data.json' ? 'summaryDataHint' : 'summaryEntryHint';
	summaryFileHint.textContent = t(hintKey, lang);
	for (const button of summaryFiles.querySelectorAll<HTMLButtonElement>('[data-summary-file]')) {
		button.setAttribute('aria-current', String(button.dataset.summaryFile === file.path));
	}
}

function renderSummaryWorkspace(): void {
	const publication = documentState.readFinal();
	if (!publication || !isNeutralJob(publication.neutralJob)) {
		currentSummarySet = null;
		selectedSummaryPath = '';
		summarySetup.replaceChildren();
		summaryFiles.replaceChildren();
		summaryFileLabel.textContent = '';
		summaryFileHint.textContent = '';
		summarySource.textContent = '';
		summaryState.textContent = t('summaryUnavailable', lang);
		copySummaryBtn.disabled = true;
		return;
	}
	const language = summaryLanguage.value as SdkLanguage;
	const mode = summaryMode.value as SdkSourceMode;
	const sourceSet = sdkSourceSet(language, mode, publication.neutralJob);
	currentSummarySet = sourceSet;
	summarySetup.replaceChildren(...sourceSet.setup.map((step) => {
		const item = document.createElement('li');
		item.textContent = step;
		return item;
	}));
	summaryFiles.replaceChildren(...sourceSet.files.map((file) => {
		const item = document.createElement('div');
		item.className = 'summary-file';
		item.setAttribute('role', 'listitem');
		const selectButton = document.createElement('button');
		selectButton.type = 'button';
		selectButton.className = 'summary-file-select';
		selectButton.dataset.summaryFile = file.path;
		selectButton.textContent = file.path;
		const downloadButton = document.createElement('button');
		downloadButton.type = 'button';
		downloadButton.className = 'summary-file-download icon-btn';
		downloadButton.dataset.summaryDownload = file.path;
		downloadButton.title = t('downloadFile', lang);
		downloadButton.setAttribute('aria-label', `${t('downloadFile', lang)}: ${file.path}`);
		downloadButton.innerHTML = `<span class="button-icon">${uiIcon('download')}</span>`;
		item.append(selectButton, downloadButton);
		return item;
	}));
	const selected = sourceSet.files.find((file) => file.path === selectedSummaryPath)
		?? sourceSet.files.find((file) => file.path === sourceSet.entrypoint)
		?? sourceSet.files[0];
	if (selected) renderSummaryFile(selected);
	summaryState.textContent = t(publication.revision === documentState.version ? 'summaryCurrent' : 'summaryPrevious', lang);
	copySummaryBtn.disabled = false;
}

async function copyText(source: string): Promise<void> {
	if (navigator.clipboard?.writeText) {
		await navigator.clipboard.writeText(source);
		return;
	}
	const field = document.createElement('textarea');
	field.value = source;
	field.style.position = 'fixed';
	field.style.opacity = '0';
	document.body.append(field);
	field.select();
	if (!document.execCommand('copy')) throw new Error(t('summaryCopyFailed', lang));
	field.remove();
}

summaryLanguage.addEventListener('change', renderSummaryWorkspace);
summaryMode.addEventListener('change', renderSummaryWorkspace);
summaryFiles.addEventListener('click', (event) => {
	const target = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-summary-file], [data-summary-download]');
	const path = target?.dataset.summaryFile ?? target?.dataset.summaryDownload;
	const file = currentSummarySet?.files.find((candidate) => candidate.path === path);
	if (!file || !target) return;
	if (target.dataset.summaryDownload) downloadSource(file.content, file.path, sourceMimeType(file));
	else renderSummaryFile(file);
});
copySummaryBtn.addEventListener('click', () => {
	void copyText(summarySource.textContent ?? '')
		.then(() => { summaryState.textContent = t('summaryCopied', lang); })
		.catch(() => { summaryState.textContent = t('summaryCopyFailed', lang); });
});

exportDataPresetsBtn.addEventListener('click', () => {
	const archive = JSON.parse(exportUserDataPresets(storage)) as { presets: { data: unknown[] }[] } & Record<string, unknown>;
	archive.presets = archive.presets.map((preset) => ({ ...preset, data: resolveMediaReferences(preset.data, mediaAssets) as unknown[] }));
	archive.media = JSON.parse(exportMediaArchive(mediaAssets));
	downloadArchive(JSON.stringify(archive, null, 2), 'yampdf-data-presets.json');
	dataTransferStatus.textContent = t('dataPresetsExported', lang);
});
importDataPresetsBtn.addEventListener('click', () => importDataPresetsFile.click());
importDataPresetsFile.addEventListener('change', async () => {
	const file = importDataPresetsFile.files?.[0];
	if (!file) return;
	try {
		const source = await file.text();
		const records = parseDataPresetArchive(source);
		const actual = records[0];
		if (!actual) throw new Error('No valid YamPdf data presets found');
		const result = importUserDataPresets(storage, source, { overwrite: dataOverwrite.checked });
		repeatDataTa.value = JSON.stringify(actual.data, null, 2);
		repeatTemplateTa.value = actual.callback;
		repeatPresetSel.value = 'custom';
		documentState.clearDataPreset();
		fillDataPresets();
		renderDataSummary();
		dataDialog.close();
		scheduleProjectionValidation();
		setStatus('dataImported', 'ok', `: ${result.imported}`);
	} catch {
		dataTransferStatus.textContent = t('dataImportInvalid', lang);
	}
	importDataPresetsFile.value = '';
});

mediaFile.addEventListener('change', async () => {
	const files = Array.from(mediaFile.files ?? []);
	for (const file of files) {
		try {
			const asset = await importLocalImage(file);
			mediaAssets = [...mediaAssets.filter((candidate) => candidate.id !== asset.id), asset];
		} catch (error) {
			dataTransferStatus.textContent = String((error as Error).message ?? error);
		}
	}
	persistMediaArchive();
	renderMediaAssets();
	mediaFile.value = '';
	markPreviewDirty();
});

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
repeatPresetSel.addEventListener('change', () => {
	if (repeatPresetSel.value !== 'custom') applyRepeatPreset(repeatPresetSel.value);
	else {
		documentState.clearDataPreset();
		renderDataSummary();
	}
});
sdkLangSel.addEventListener('change', () => {
	syncDocumentState();
	if (currentRepeatMode() === 'data') scheduleProjectionValidation();
	else markPreviewDirty();
});
runProjectionBtn.addEventListener('click', () => void executeProjectionDraft());
livePreview.addEventListener('change', () => {
	localStorage.setItem('yampdf-live-preview', livePreview.checked ? '1' : '0');
	syncDocumentState();
	scheduleLivePreview();
});

type RepeatDoc = ProjectionDocument;
async function resolveStyle(type: string, content: string, notify: boolean): Promise<{ type: string; content: string } | null> {
	try {
		if (type === 'css' || type === 'scss' || type === 'sass' || type === 'less') {
			const resolved = await compilePreviewStyle(type, content);
			return resolved.content === undefined
				? resolved
				: { ...resolved, content: resolveMediaSourceReferences(resolved.content, mediaAssets) };
		}
		return { type, content };
	} catch (error) {
		if (notify) setStatus('styleCompileError', 'error', `: ${String((error as Error).message ?? error).slice(0, 180)}`);
		return null;
	}
}
async function resolveDocumentStyles(document: RepeatDoc, notify: boolean): Promise<RepeatDoc | null> {
	const withHtml = document.html === undefined
		? document
		: { ...document, html: resolveMediaSourceReferences(document.html, mediaAssets) };
	if (!document.styles) return withHtml;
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
	return { ...withHtml, styles };
}

function projectionAssetMap(): Record<string, string> {
	return Object.fromEntries(mediaAssets.flatMap((asset) => [
		[asset.id, asset.dataUrl],
		[asset.alias, asset.dataUrl],
	]));
}

async function serverProjectionPayload(final: boolean, notify = true): Promise<ServerProjectionPayload | null> {
	syncDocumentState();
	const state = documentState.read();
	const runtime = projectionRuntimeForSdk(state.projectionRuntime as SdkLanguage);
	if (!isServerProjection(runtime)) return null;
	const validation = validateProjectionDraft(runtime, state.dataJson, state.projection);
	if (!validation.ok) {
		if (notify) setStatus(validation.reason === 'invalid-data' ? 'repeatBadData' : 'repeatBadTemplate', 'error', `: ${validation.message.slice(0, 160)}`);
		return null;
	}
	if (!state.pageSizeValid) {
		if (notify) setStatus('customSizeInvalid', 'error');
		return null;
	}
	const baseStyle = await resolveStyle(state.styleType, state.css, notify);
	if (!baseStyle) return null;
	return {
		runtime,
		code: state.projection,
		data: resolveMediaReferences(validation.data, mediaAssets) as unknown[],
		assets: projectionAssetMap(),
		baseDocument: { html: resolveMediaSourceReferences(state.html, mediaAssets), styles: [baseStyle], size: state.size },
		repeatOrder: state.repeatOrder,
		final,
		stageFinal: final,
	};
}

async function executeProjectionDraft(): Promise<void> {
	cancelAutoPreview();
	projectionRenderController?.abort();
	const token = documentState.capture();
	const payload = await serverProjectionPayload(false);
	if (!payload || !documentState.isCurrent(token)) return;
	const controller = new AbortController();
	projectionRenderController = controller;
	runProjectionBtn.disabled = true;
	setCodeState('previewUpdating', 'busy');
	try {
		const response = await runServerProjection(payload, controller.signal);
		if (!documentState.isCurrent(token)) return;
		setViewerPdf(decodeProjectionPdf(response.pdfBase64), response.info, `draft:${token.revision}`);
		await renderViewer();
		if (!documentState.isCurrent(token)) return;
		setViewerEnabled(true, finalPdfReady);
		setCodeState('previewApplied', 'ok');
		setStatus('previewApplied', 'ok');
	} catch (error) {
		if (error instanceof DOMException && error.name === 'AbortError') return;
		setCodeState('previewBlocked', 'error');
		setStatus('errorPrefix', 'error', `: ${friendlyError(error)}`);
		void health();
	} finally {
		if (projectionRenderController === controller) projectionRenderController = null;
		runProjectionBtn.disabled = false;
	}
}
/** Build the neutral job for the current repeat mode. The data+template
 * callback runs HERE (browser host) — never shipped to the engine, exactly
 * like the SDK contract. Less is resolved to CSS before crossing the API. */
async function buildRepeatJob(notify = true): Promise<Record<string, unknown> | null> {
	syncDocumentState();
	const state = documentState.read();
	const mode = repeatModeForState(state);
	if (mode !== 'data' && !state.html.trim()) {
		if (notify) setStatus('emptyHtml', 'error');
		return null;
	}
	if (!state.pageSizeValid) {
		if (notify) setStatus('customSizeInvalid', 'error');
		return null;
	}
	const baseStyle = await resolveStyle(state.styleType, state.css, notify);
	if (!baseStyle) return null;
	const base = { html: resolveMediaSourceReferences(state.html, mediaAssets), styles: [baseStyle], size: state.size };
	if (mode === 'count') {
		const count = state.repeatCount;
		return {
			...base,
			contractVersion: 0,
			operation: 'repeat',
			repeat: { count },
			repeatOrder: state.repeatOrder,
		};
	}
	if (mode === 'data') {
		const runtime = projectionRuntimeForSdk(state.projectionRuntime as SdkLanguage);
		const validation = validateProjectionDraft(runtime, state.dataJson, state.projection);
		if (!validation.ok) {
			if (notify) setStatus(validation.reason === 'invalid-data' ? 'repeatBadData' : 'repeatBadTemplate', 'error', `: ${validation.message.slice(0, 160)}`);
			return null;
		}
		if (isServerProjection(runtime)) {
			if (notify) setStatus('projectionServerRunRequired', 'error');
			return null;
		}
		const rawData = validation.data;
		const data = resolveMediaReferences(rawData, mediaAssets) as unknown[];
		let projectionJob;
		try {
			projectionJob = runtime === 'c-job'
				? resolveJobOnlyProjection({
					data,
					code: state.projection,
					baseDocument: base,
					repeatOrder: state.repeatOrder,
				})
				: resolveBrowserProjection(runtime, {
					data,
					code: state.projection,
					asset: (reference) => mediaAssetUrl(mediaAssets, reference) ?? reference,
					baseDocument: base,
					repeatOrder: state.repeatOrder,
				});
		} catch (error) {
			if (notify) setStatus('repeatCancelled', 'error', ` — ${t('repeatBadTemplate', lang)}: ${String((error as Error).message ?? error).slice(0, 160)}`);
			return null;
		}
		const documents: RepeatDoc[] = [];
		for (const projected of projectionJob.documents) {
			const { contractVersion: _contractVersion, operation: _operation, ...generated } = projected;
			const document = await resolveDocumentStyles(generated, notify);
			if (!document) return null;
			documents.push(document);
		}
		return {
			contractVersion: 0,
			operation: 'renderBatch',
			documents: documents.map((document) => ({ ...document, contractVersion: 0, operation: 'render' })),
			repeatOrder: state.repeatOrder,
		};
	}
	return { ...base, contractVersion: 0, operation: 'render' };
}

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
	projectionRenderController?.abort();
	projectionRenderController = null;
	viewerRasterController?.abort();
	viewerRasterController = null;
	viewerRenderRevision++;
	invalidateViewerResizeAnchor();
	cancelViewerCrispRender();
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
function cancelViewerCrispRender(): void {
	if (viewerCrispTimer) clearTimeout(viewerCrispTimer);
	if (viewerWindowTimer) clearTimeout(viewerWindowTimer);
	viewerCrispTimer = null;
	viewerWindowTimer = null;
}
function setViewerPdf(pdf: ArrayBuffer, info?: { pages: number; boxesMm?: { w: number; h: number }[] } | null, publicationId = ''): void {
	invalidateViewerResizeAnchor();
	cancelViewerCrispRender();
	viewerRasterController?.abort();
	viewerRasterController = null;
	lastPdf = pdf;
	pdfPublicationId = publicationId;
	pagesEl.dataset.pdfPublicationId = publicationId;
	pdfDocumentRevision++;
	viewerRenderRevision++;
	lastPageCount = Math.max(0, info?.pages ?? lastPageCount);
	activePage = Math.min(Math.max(1, activePage), Math.max(1, lastPageCount));
	if (info?.boxesMm && info.boxesMm.length === lastPageCount) {
		displayedPageBounds = info.boxesMm.map((box) => ({ width: box.w * 72 / 25.4, height: box.h * 72 / 25.4 }));
	} else if (lastPageCount !== displayedPageBounds.length) {
		displayedPageBounds = [];
	}
}
function markPreviewDirty(): void {
	setFormatState(null);
	syncDocumentState();
	cancelPendingFinalRender();
	viewerRenderRevision++;
	cancelViewerCrispRender();
	measurementsCurrent = false;
	finalPdfReady = finalPdf !== null;
	renderMeasures();
	renderSummaryWorkspace();
	setViewerEnabled(Boolean(lastPdf), finalPdfReady);
	scheduleLivePreview();
}
async function renderLivePreview(): Promise<void> {
	const revision = autoPreviewRevision;
	const token = documentState.capture();
	const job = await buildRepeatJob(false);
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
		setViewerPdf(pdf, { pages: pageCount || lastPageCount || 1 }, `draft:${token.revision}`);
		await renderViewer();
		if (revision !== autoPreviewRevision || !documentState.isCurrent(token)) return;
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
	const job = serverFinal ? null : await buildRepeatJob();
	if (!documentState.isCurrent(token)) return;
	if (!serverFinal && !job) {
		setCodeState('previewBlocked', 'error');
		return;
	}
	measurementsCurrent = false;
	renderMeasures();
	finalPdfReady = finalPdf !== null;
	setViewerEnabled(Boolean(lastPdf), finalPdfReady);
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
			const payload = await serverProjectionPayload(true);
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
				prepared = await prepareViewer({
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
			|| !publishPreparedViewer({ ...prepared, pdf: committedPdf, publicationId: committed.generation.publicationId })) return;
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
		setViewerEnabled(true, true);
		setCodeState('previewApplied', 'ok');
		setStatus('rendered', 'ok', ` (${publication.generation.humanByteLength} · ${formatRenderDuration(publication.generation.renderDurationMs)})`);
		lastMeasures = committed.info;
		measurementsCurrent = true;
		renderMeasures();
		renderSummaryWorkspace();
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
function displayedZoom(): string {
	const percent = zoom * 100;
	if (percent > 0 && percent < 1) return '<1%';
	const rounded = Math.round(percent * 10) / 10;
	return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}%`;
}
function renderFitMode(): void {
	for (const button of [fitBtn, fitPageHeightBtn, fitAllPagesBtn]) {
		button.classList.remove('is-active');
		button.removeAttribute('aria-pressed');
	}
	pagesEl.dataset.zoomRatio = String(zoom);
	if (document.activeElement !== zoomLevel) zoomLevel.value = displayedZoom();
	zoomLevel.setAttribute('aria-label', `${displayedZoom()} ${t('zoomLevelLabel', lang)}`);
	zoomInBtn.disabled = !lastPdf || zoom >= ZOOM_MAX;
	zoomOutBtn.disabled = !lastPdf || zoom <= ZOOM_MIN;
}
function renderPageSummary(): void {
	pageCount.hidden = lastPageCount === 0;
	pageJump.disabled = lastPageCount === 0;
	pageJump.max = String(Math.max(1, lastPageCount));
	pageJump.value = String(Math.min(Math.max(1, activePage), Math.max(1, lastPageCount)));
	pageJumpTotal.textContent = String(lastPageCount);
	if (lastPageCount === 0) return;
	const unit = t(lastPageCount === 1 ? 'pageSingular' : 'pagePlural', lang);
	pageCount.textContent = `${lastPageCount} ${unit}`;
	pagesEl.querySelectorAll<HTMLElement>('.pdf-sheet').forEach((sheet, index) => {
		const pageNumber = Number(sheet.dataset.page ?? index + 1);
		const label = `${t('pageSingular', lang)} ${pageNumber} / ${lastPageCount}`;
		sheet.querySelector<HTMLElement>('.pdf-page-label')!.textContent = label;
		sheet.setAttribute('aria-label', label);
		sheet.querySelector('canvas')?.setAttribute('aria-label', label);
	});
}
function applyViewerGeometry(): boolean {
	if (displayedPageBounds.length === 0) return false;
	const surfaces = Array.from(pagesEl.querySelectorAll<HTMLElement>('.pdf-page'));
	if (surfaces.length !== displayedPageBounds.length) return false;
	for (let index = 0; index < surfaces.length; index++) {
		const surface = surfaces[index]!;
		const bounds = displayedPageBounds[index]!;
		const scale = calculatePdfScaleAtZoom(bounds, zoom);
		surface.style.width = `${Math.max(1, Math.round(bounds.width * scale))}px`;
		surface.style.height = `${Math.max(1, Math.round(bounds.height * scale))}px`;
	}
	renderFitMode();
	return true;
}
interface ViewerScrollAnchor {
	readonly page: number;
	readonly offset: number;
	readonly documentRevision: number;
	readonly publicationId: string;
}
function captureViewerScrollAnchor(): ViewerScrollAnchor | null {
	const sheet = pagesEl.querySelector<HTMLElement>(`.pdf-sheet[data-page="${activePage}"]`);
	if (!sheet) return null;
	return {
		page: activePage,
		offset: sheet.getBoundingClientRect().top - viewerEl.getBoundingClientRect().top,
		documentRevision: pdfDocumentRevision,
		publicationId: pdfPublicationId,
	};
}
function viewerScrollAnchorIsCurrent(anchor: ViewerScrollAnchor): boolean {
	return lastPdf !== null
		&& anchor.documentRevision === pdfDocumentRevision
		&& anchor.publicationId === pdfPublicationId;
}
function restoreViewerScrollAnchor(anchor: ViewerScrollAnchor): boolean {
	if (!viewerScrollAnchorIsCurrent(anchor) || anchor.page !== activePage) return false;
	const sheet = pagesEl.querySelector<HTMLElement>(`.pdf-sheet[data-page="${anchor.page}"]`);
	if (!sheet) return false;
	const shiftedOffset = sheet.getBoundingClientRect().top - viewerEl.getBoundingClientRect().top;
	const adjustment = shiftedOffset - anchor.offset;
	const restoredScrollTop = viewerEl.scrollTop + adjustment;
	if (!Number.isFinite(restoredScrollTop)) return false;
	viewerEl.scrollTo({ top: restoredScrollTop, behavior: 'auto' });
	const restoredOffset = sheet.getBoundingClientRect().top - viewerEl.getBoundingClientRect().top;
	return Math.abs(restoredOffset - anchor.offset) <= VIEWER_SCROLL_FRACTIONAL_TOLERANCE_PX;
}
function applyViewerGeometryWithScrollAnchor(anchor: ViewerScrollAnchor | null = captureViewerScrollAnchor()): ViewerScrollAnchor | null {
	if (!applyViewerGeometry() || !anchor || !viewerScrollAnchorIsCurrent(anchor)) return null;
	restoreViewerScrollAnchor(anchor);
	return anchor;
}
let viewerResizeAnchor: ViewerScrollAnchor | null = null;
let viewerResizeScheduleRevision = 0;
function invalidateViewerResizeAnchor(): void {
	viewerFocusScrollInFlight = false;
	viewerResizeAnchor = null;
	viewerResizeScheduleRevision++;
}
function reportViewerFailure(error: unknown): void {
	setCodeState('previewBlocked', 'error');
	setStatus('errorPrefix', 'error', `: ${friendlyError(error)}`);
	void health();
}
interface ViewerCandidate {
	pdf: ArrayBuffer;
	info: PdfSessionInfo;
	publicationId: string;
}

interface PreparedViewer {
	pages: PdfPageCanvasRender[];
	bounds: PdfPageBounds[];
	documentRevision: number;
	renderRevision: number;
	pdf: ArrayBuffer;
	pageCount: number;
	publicationId: string;
	replacePdf: boolean;
}

async function prepareViewer(candidate?: ViewerCandidate): Promise<PreparedViewer | null> {
	const sourcePdf = candidate?.pdf ?? lastPdf;
	const pageCount = candidate?.info.pages ?? lastPageCount;
	if (!sourcePdf || pageCount === 0) return null;
	const pdf = sourcePdf.slice(0);
	const documentRevision = candidate ? ++pdfDocumentRevision : pdfDocumentRevision;
	const renderRevision = ++viewerRenderRevision;
	const publicationId = candidate?.publicationId ?? pdfPublicationId;
	viewerRasterController?.abort();
	const controller = new AbortController();
	viewerRasterController = controller;
	const pageNumbers = visiblePageNumbers(pageCount, activePage);
	let rendered: PdfPageCanvasRender[];
	try {
		rendered = await renderPdfPageWindow(pdf, pageNumbers, {
			zoomRatio: zoom,
			revision: documentRevision,
			publicationId,
			signal: controller.signal,
		});
	} catch (error) {
		if (error instanceof DOMException && error.name === 'AbortError') return null;
		if (documentRevision !== pdfDocumentRevision || renderRevision !== viewerRenderRevision) return null;
		throw error;
	} finally {
		if (viewerRasterController === controller) viewerRasterController = null;
	}
	if (documentRevision !== pdfDocumentRevision || renderRevision !== viewerRenderRevision) return null;
	const fallback = rendered[0]?.bounds ?? displayedPageBounds[0] ?? { width: 612, height: 792 };
	const candidateBounds = candidate?.info.boxesMm.length === pageCount
		? candidate.info.boxesMm.map((box) => ({ width: box.w * 72 / 25.4, height: box.h * 72 / 25.4 }))
		: [];
	const bounds = candidate
		? candidateBounds
		: displayedPageBounds.length === pageCount
			? [...displayedPageBounds]
			: [];
	if (bounds.length !== pageCount) bounds.push(...Array.from({ length: pageCount - bounds.length }, () => ({ ...fallback })));
	for (const page of rendered) bounds[page.pageNumber - 1] = page.bounds;
	return {
		pages: rendered,
		bounds,
		documentRevision,
		renderRevision,
		pdf,
		pageCount,
		publicationId,
		replacePdf: candidate !== undefined,
	};
}

function placeholderSurface(): HTMLDivElement {
	const placeholder = document.createElement('div');
	placeholder.className = 'pdf-page pdf-placeholder';
	placeholder.setAttribute('aria-hidden', 'true');
	return placeholder;
}

function publishPreparedViewer(prepared: PreparedViewer): boolean {
	if (prepared.documentRevision !== pdfDocumentRevision || prepared.renderRevision !== viewerRenderRevision) return false;
	if (prepared.replacePdf) {
		lastPdf = prepared.pdf.slice(0);
		pdfPublicationId = prepared.publicationId;
		pagesEl.dataset.pdfPublicationId = prepared.publicationId;
		lastPageCount = prepared.pageCount;
	}
	let existingSheets = Array.from(pagesEl.querySelectorAll<HTMLElement>('.pdf-sheet'));
	activePage = Math.min(Math.max(1, activePage), Math.max(1, lastPageCount));
	if (existingSheets.length !== lastPageCount) {
		const sheets = Array.from({ length: lastPageCount }, (_, index) => {
			const sheet = document.createElement('figure');
			sheet.className = 'pdf-sheet';
			sheet.dataset.page = String(index + 1);
			const caption = document.createElement('figcaption');
			caption.className = 'pdf-page-label';
			caption.textContent = `${t('pageSingular', lang)} ${index + 1} / ${lastPageCount}`;
			sheet.setAttribute('aria-label', caption.textContent);
			sheet.append(caption, placeholderSurface());
			return sheet;
		});
		pagesEl.replaceChildren(...sheets);
		existingSheets = sheets;
	}
	const renderedPages = new Map(prepared.pages.map((page) => [page.pageNumber, page.canvas]));
	for (let index = 0; index < existingSheets.length; index++) {
		const sheet = existingSheets[index]!;
		const caption = sheet.querySelector<HTMLElement>('.pdf-page-label')?.textContent ?? '';
		const rendered = renderedPages.get(index + 1);
		const current = sheet.querySelector<HTMLElement>('.pdf-page');
		if (rendered && current instanceof HTMLCanvasElement) {
			current.width = rendered.width;
			current.height = rendered.height;
			const context = current.getContext('2d');
			if (!context) throw new Error('Canvas 2D rendering is unavailable');
			context.drawImage(rendered, 0, 0);
			current.setAttribute('role', 'img');
			current.setAttribute('aria-label', caption);
		} else if (rendered) {
			rendered.setAttribute('role', 'img');
			rendered.setAttribute('aria-label', caption);
			current?.replaceWith(rendered);
			if (!current) sheet.append(rendered);
		} else if (!current?.classList.contains('pdf-placeholder')) {
			current?.replaceWith(placeholderSurface());
			if (!current) sheet.append(placeholderSurface());
		}
	}
	displayedPageBounds = prepared.bounds;
	frameEmpty.classList.add('hidden');
	applyViewerGeometry();
	renderPageSummary();
	pagesEl.dataset.renderedPublicationId = prepared.publicationId;
	return true;
}
async function renderViewer(anchor: ViewerScrollAnchor | null = null): Promise<void> {
	const prepared = await prepareViewer();
	if (!prepared) return;
	if (anchor && !viewerScrollAnchorIsCurrent(anchor)) return;
	const completionAnchor = anchor ? captureViewerScrollAnchor() : null;
	if (!publishPreparedViewer(prepared)) return;
	if (completionAnchor) restoreViewerScrollAnchor(completionAnchor);
}
function scheduleViewerCrispRender(
	anchor: ViewerScrollAnchor | null = null,
	onComplete?: () => void,
	invalidateCurrentRender = true,
): void {
	if (!anchor) invalidateViewerResizeAnchor();
	cancelViewerCrispRender();
	if (invalidateCurrentRender) viewerRenderRevision++;
	const geometryAnchor = applyViewerGeometryWithScrollAnchor(anchor ?? captureViewerScrollAnchor());
	if (!geometryAnchor) {
		onComplete?.();
		return;
	}
	viewerCrispTimer = setTimeout(() => {
		viewerCrispTimer = null;
		if (!viewerScrollAnchorIsCurrent(geometryAnchor)) {
			onComplete?.();
			return;
		}
		void renderViewer(geometryAnchor)
			.catch(reportViewerFailure)
			.finally(() => onComplete?.());
	}, VIEWER_CRISP_DELAY_MS);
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
		setViewerPdf(pdf, session.info, session.generation.publicationId);
		finalPdf = pdf.slice(0);
		finalPdfReady = true;
		lastMeasures = session.info;
		measurementsCurrent = true;
		renderMeasures();
		setViewerEnabled(true, true);
		await renderViewer();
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
			renderSummaryWorkspace();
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
function setViewerEnabled(on: boolean, exportable = false): void {
	for (const button of [zoomOutBtn, zoomInBtn, zoomLevel, fitBtn, fitPageHeightBtn, fitAllPagesBtn, resetViewBtn, fullscreenBtn, pageJump]) button.disabled = !on;
	zoomInBtn.disabled = !on || zoom >= ZOOM_MAX;
	zoomOutBtn.disabled = !on || zoom <= ZOOM_MIN;
	for (const a of [openPdf, downloadPdf]) a.classList.toggle('disabled', !exportable);
}
function applyZoom(z: number): void {
	zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Number.isFinite(z) ? z : 1));
	scheduleViewerCrispRender();
}
function applyZoomInput(): void {
	const value = Number(zoomLevel.value.replace('%', '').trim().replace(',', '.'));
	if (!Number.isFinite(value) || value <= 0) {
		zoomLevel.value = displayedZoom();
		return;
	}
	applyZoom(value / 100);
}
function applyFitMode(mode: PdfFitMode): void {
	if (displayedPageBounds.length === 0) return;
	const sizing = viewerSizing();
	zoom = calculateFitZoom(displayedPageBounds, mode, { width: sizing.width, height: sizing.height }, activePage);
	scheduleViewerCrispRender();
}
function scheduleViewerWindowRender(): void {
	if (viewerWindowTimer) clearTimeout(viewerWindowTimer);
	viewerWindowTimer = setTimeout(() => {
		viewerWindowTimer = null;
		void renderViewer().catch(reportViewerFailure);
	}, 50);
}
function focusPage(pageNumber: number, smooth = true): void {
	const page = Math.min(Math.max(1, Math.floor(pageNumber)), Math.max(1, lastPageCount));
	activePage = page;
	renderPageSummary();
	const sheet = pagesEl.querySelector<HTMLElement>(`.pdf-sheet[data-page="${page}"]`);
	if (!sheet) return;
	const target = Math.max(0, sheet.offsetTop - Math.max(0, viewerEl.clientHeight - sheet.offsetHeight) / 2);
	viewerFocusScrollInFlight = smooth;
	viewerEl.scrollTo({ top: target, behavior: smooth ? 'smooth' : 'auto' });
	scheduleViewerWindowRender();
}
zoomOutBtn.addEventListener('click', () => applyZoom(zoom / 1.25));
zoomInBtn.addEventListener('click', () => applyZoom(zoom * 1.25));
zoomLevel.addEventListener('focus', () => zoomLevel.select());
zoomLevel.addEventListener('change', applyZoomInput);
zoomLevel.addEventListener('keydown', (event) => {
	if (event.key === 'Enter') zoomLevel.blur();
	if (event.key === 'Escape') {
		zoomLevel.value = displayedZoom();
		zoomLevel.blur();
	}
});
fitBtn.addEventListener('click', () => applyFitMode('width'));
fitPageHeightBtn.addEventListener('click', () => applyFitMode('page-height'));
fitAllPagesBtn.addEventListener('click', () => applyFitMode('document-height'));
resetViewBtn.addEventListener('click', () => applyZoom(1));
pageJump.addEventListener('change', () => focusPage(Number(pageJump.value)));
pageJump.addEventListener('keydown', (event) => {
	if (event.key === 'Enter') focusPage(Number(pageJump.value));
});
viewerEl.addEventListener('scrollend', () => { viewerFocusScrollInFlight = false; });
viewerEl.addEventListener('scroll', () => {
	if (viewerScrollFrame) cancelAnimationFrame(viewerScrollFrame);
	viewerScrollFrame = requestAnimationFrame(() => {
		viewerScrollFrame = 0;
		const viewerCenter = viewerEl.getBoundingClientRect().top + viewerEl.clientHeight / 2;
		let closestPage = activePage;
		let closestDistance = Number.POSITIVE_INFINITY;
		for (const sheet of pagesEl.querySelectorAll<HTMLElement>('.pdf-sheet')) {
			const rect = sheet.getBoundingClientRect();
			const distance = Math.abs(rect.top + rect.height / 2 - viewerCenter);
			if (distance < closestDistance) {
				closestDistance = distance;
				closestPage = Number(sheet.dataset.page ?? 1);
			}
		}
		if (closestPage !== activePage) {
			activePage = closestPage;
			renderPageSummary();
			scheduleViewerWindowRender();
		}
	});
});
fullscreenBtn.addEventListener('click', () => {
	if (document.fullscreenElement) void document.exitFullscreen();
	else void resultPanel.requestFullscreen?.();
});
document.addEventListener('fullscreenchange', () => {
	// Re-fit the visible pages immediately, then refresh their pixels.
	setTimeout(scheduleViewerCrispRender, 60);
});
document.getElementById('measurementRailToggle')?.addEventListener('click', () => {
	viewerFocusScrollInFlight = false;
	viewerResizeScheduleRevision++;
	viewerResizeAnchor = lastPdf ? captureViewerScrollAnchor() : null;
}, { capture: true });
new ResizeObserver(() => {
	if (!lastPdf || viewerFocusScrollInFlight) return;
	const anchor = viewerResizeAnchor && viewerScrollAnchorIsCurrent(viewerResizeAnchor)
		? viewerResizeAnchor
		: captureViewerScrollAnchor();
	if (!anchor) return;
	viewerResizeAnchor = anchor;
	const scheduleRevision = ++viewerResizeScheduleRevision;
	scheduleViewerCrispRender(anchor, () => {
		if (scheduleRevision === viewerResizeScheduleRevision && anchor === viewerResizeAnchor) {
			viewerResizeAnchor = null;
		}
	}, false);
}).observe(viewerEl);
window.addEventListener('pagehide', () => void destroyPdfRenderCache());
for (const a of [openPdf, downloadPdf]) {
	a.addEventListener('click', (ev) => {
		if (!finalPdfReady) { ev.preventDefault(); setStatus('noPdfYet', 'error'); }
	});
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
fillDataPresets();
const storedMedia = localStorage.getItem('yampdf-media');
if (storedMedia) void parseMediaArchive(storedMedia).then((assets) => { mediaAssets = assets; renderMediaAssets(); }).catch(() => {});
preloadTechnologyIcons();
operationType.addEventListener('change', () => selectCapabilityOperation(operationType.value));
await installPreviewCapabilities();
summaryLanguage.value = sdkLangSel.value;
summaryMode.value = 'files';
for (const sel of [examplesSel, langSel, themeSel, styleType, size, customSizeUnit, repeatPresetSel, operationType, sdkLangSel, summaryLanguage, summaryMode]) {
	dds.push(enhanceDropdown(sel));
}
wireFoldouts();
mountIcons();
applyI18n();
applyTheme();
setViewerEnabled(false);
scheduleSourceDiagnostics();
syncRepeatVisibility();
syncSizeVisibility();
formatStyleBtn.disabled = styleType.value === 'sass';
applyRepeatPreset('product-label', false);
restoreHotReloadSnapshot();
syncDocumentState();
wirePreviewHotReload();
scheduleProjectionValidation(false);
if (!localStorage.getItem('yampdf-visited')) localStorage.setItem('yampdf-visited', '1');
if (!html.value.trim() && !css.value.trim()) await loadEmptyTemplate(false);
await bootstrapFinalSession();
void health();
