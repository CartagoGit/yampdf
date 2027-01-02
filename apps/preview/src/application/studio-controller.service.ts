import { requiresProjectionConsent } from '../client/data-presets.ui.ts';
import { DOCS_PAGES, docsHref } from '../../../../libs/app-shell/navigation.service.ts';
import { mountNavigation } from '../../../../libs/app-shell/workspace-navigation.ui.ts';
import { operationTitle, operationGroupTitle } from '../../../../libs/app-shell/operation-titles.constant.ts';
import { resolveAppLocale } from '../../../../libs/capabilities/preview-link-preferences.constant.ts';
// YamPdf preview UI (TS per tools convention §3.1; Bun.build bundles it).
// i18n en/es · 3 token themes · transitions · editor highlight + Prettier
// format + examples gallery · friendly errors (never raw TypeError).
import { STRINGS, t, type Lang, type StringKey } from '../client/i18n.ui.ts';
import { highlightHtml, highlightCss, highlightJson, highlightCallback } from '../client/highlight.ui.ts';
import { authoringFields, projectionSuggestions } from '../client/authoring-assistance.service.ts';
import { bindCapabilityCompletion } from '../client/capability-completion.ui.ts';
import { formatHtml, formatStyle } from '../client/format.ui.ts';
import { sourceDiagnosticFromError, styleSourceDiagnosticFromError, validateBrowserProjectionSource, validateHtmlSource, validateJsonArraySource, validateStyleSource, type SourceDiagnostic, type StyleSourceDiagnostic } from '../client/code-diagnostics.ui.ts';
import type { StorageAdapter, StyleLanguage } from '../client/examples.ui.ts';
import { createNeutralPublicationIdentity, type PublicationIdentity } from '../client/publication-identity.model.ts';
import { PdfViewerController } from '../client/components/pdf-viewer.controller.ts';
import { documentProtectionMetadata, groupPageMeasurements, groupRepeatedPageMeasurements } from '../client/document-metrics.ui.ts';
import type { ImageEvidencePlacement, PublishedImageEvidence } from '../domain/image-evidence.model.ts';
import { enhanceDropdown, type Dropdown } from '../client/dropdown.ui.ts';
import { footerHtml } from '../client/footer.ui.ts';
import { previewLanguageIcon, uiIcon, type UiIconName } from '../client/icons.ui.ts';
import type { SdkLanguage } from '../client/sdk-examples.ui.ts';
import { operationOptionRecords, parseCapabilityCatalog, projectionLanguageRecords } from '../client/capability-catalog.model.ts';
import { DataFeatureService } from '../features/data/data-feature.service.ts';
import { SummaryFeatureService } from '../features/summary/summary-feature.service.ts';
import { TemplateFeatureService } from '../features/templates/template-feature.service.ts';
import { studioTemplateHtml } from '../browser/studio-template.model.ts';
import type { CompiledCapabilityCatalog } from '../../../../libs/capabilities/capability.model.ts';
import { parsePreviewLinkQuery, PREVIEW_LINK_LOCALES } from '../../../../libs/capabilities/preview-link.model.ts';
import { applyAppTheme, isAppTheme, readAppLocale, readAppTheme, requestedAppLocale, requestedAppTheme, saveAppLocale, saveAppTheme } from '../../../../libs/app-shell/preferences.service.ts';
import { selectSdkExecution } from '../../../../libs/capabilities/sdk-execution.model.ts';
import { pageSizeControlState, resolvePageSize, type PageSize, type PageSizeUnit } from '../client/page-size.ui.ts';
import {
	compileBrowserTypeScriptProjection,
	isServerProjection,
	projectionRuntimeForSdk,
	validateProjectionDraft,
	validateServerProjection,
} from '../client/projection-adapter.ui.ts';
import { bindImageOptimizationControl } from '../client/image-optimization.ui.ts';
import { imageOptimizationOptionMetadata } from '../client/capability-options.ui.ts';
import { parseImageOptimization } from '../client/image-optimization.model.ts';
import { DEFAULT_DOCUMENT_STATE, DocumentStateStore, MAX_PREVIEW_REPEAT_COUNT, migrateRepeatState, repeatModeForState, type DocumentStatePatch, type DocumentStyleType } from '../client/document-state.model.ts';
import { h, render } from 'preact';
import { canUseLargeRepeat, PreviewCommandService, type ExecutionSelectionBlock, type PdfSessionInfo } from './preview-command.service.ts';
import { AppShellContent } from '../client/components/app-shell.component.tsx';
import { DataPresetDialog } from '../client/components/data-workspace.component.tsx';
import { FooterStatusComponent } from '../client/components/footer-status.component.tsx';
import { TemplateWorkspaceComponent } from '../client/components/template-workspace.component.tsx';
import { ViewerProgressComponent } from '../client/components/viewer-progress.component.tsx';
import { inspectUploadPageCount } from '../client/pdfview.ui.ts';

const staticStudio = document.documentElement.hasAttribute('data-static-studio');
let browserOutput: ReturnType<typeof import('../browser/static-studio.service.ts').mountStaticStudio> | undefined;
const appShellMount = document.getElementById('preview-content');
const exampleDialogMount = document.getElementById('exampleDialog');
const dataDialogMount = document.getElementById('dataDialog');
if (appShellMount) {
	render(h(AppShellContent, null), appShellMount);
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
const status = $<HTMLParagraphElement>('status');
const formatState = $<HTMLSpanElement>('formatState');
const measures = $<HTMLTableElement>('measures').querySelector('tbody')!;
const measurementState = $<HTMLParagraphElement>('measurementState');
const imageEvidenceStatus = $<HTMLParagraphElement>('imageEvidenceStatus');
const imageEvidenceList = $<HTMLOListElement>('imageEvidenceList');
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
const sdkExecutionSelect = $<HTMLSelectElement>('sdkExecution');
const sdkExecutionStatus = $<HTMLParagraphElement>('sdkExecutionStatus');
const operationType = $<HTMLSelectElement>('operationType');
const operationCapabilitySummary = $<HTMLElement>('operationCapabilitySummary');
const templateOperationGroups = $<HTMLElement>('templateOperationGroups');
let installedCapabilityCatalog: CompiledCapabilityCatalog | null = null;
let sdkExecutionLanguage = '';
let sdkExecutionLinkBlock: 'sdkExecutionChecking' | 'sdkExecutionLinkUnresolved' | null = null;
let configuredSdkExecution: ReadonlySet<string> | null = null;
let sdkExecutionDropdown: Dropdown | undefined;
let sdkExecutionOptionSignature = '';
let imageOptimizationOperationIds: readonly string[] = [];

const storage: StorageAdapter = {
	get: (k) => localStorage.getItem(k),
	set: (k, v) => localStorage.setItem(k, v),
};

function publicationIntentToken(): string {
	return globalThis.crypto?.randomUUID?.() ?? `preview-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}
let expectedPublicationIdentity = createNeutralPublicationIdentity(publicationIntentToken());
function setExpectedPublicationIdentity(identity: PublicationIdentity): void {
	expectedPublicationIdentity = identity;
	document.documentElement.dataset.expectedTemplateId = identity.templateId ?? '';
	document.documentElement.dataset.expectedTemplateApplicationId = identity.applicationIntentId ?? '';
	document.documentElement.dataset.expectedPublicationToken = identity.publicationIndependentToken;
}
setExpectedPublicationIdentity(expectedPublicationIdentity);

const linkParams = new URLSearchParams(location.search);
let lang: Lang = staticStudio ? resolveAppLocale(document.documentElement.lang) : requestedAppLocale(linkParams) ?? readAppLocale(resolveAppLocale(navigator.language));
let theme = requestedAppTheme(linkParams) ?? readAppTheme();
let lastMeasures: PdfSessionInfo | null = null;
let lastImageEvidence: PublishedImageEvidence | null = null;
let lastStatus: { key: StringKey; kind: '' | 'ok' | 'error' | 'busy'; suffix: string | ((lang: Lang) => string) } = { key: 'nothingYet', kind: '', suffix: '' };
let lastFormatState: { key: StringKey; kind: 'ok' | 'error' | 'busy' } | null = null;
let lastHtmlDiagnostic: SourceDiagnostic | null = null;
let lastCssDiagnostic: { source: string; diagnostic: StyleSourceDiagnostic } | null = null;
let autoPreviewTimer: ReturnType<typeof setTimeout> | null = null;
let autoPreviewController: AbortController | null = null;
let autoPreviewRevision = 0;
let measurementsCurrent = false;
let lastCodeState: { key: StringKey; kind: 'idle' | 'busy' | 'ok' | 'error' } = { key: 'previewIdle', kind: 'idle' };
const pdfViewer = new PdfViewerController({
	language: () => lang,
	reportFailure: reportViewerFailure,
	setStatus,
});
const HOT_RELOAD_SNAPSHOT_KEY = 'yampdf-hot-reload-snapshot';
const LIVE_PREVIEW_DELAY_MS = 450;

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
	const footerStatusMount = document.getElementById('footerStatusMount');
	if (footerStatusMount) {
		render(h(FooterStatusComponent, { kind: lastCodeState.kind, label: t(lastCodeState.key, lang) }), footerStatusMount);
	}
	renderViewerProgress();
}
function renderViewerProgress(): void {
	const kind = previewCommand.isFinalRendering ? 'busy' : lastCodeState.kind;
	render(h(ViewerProgressComponent, { kind }), viewerProgressMount);
}
function renderAppFooter(): void {
	if (staticStudio) return;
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
	imageOptimization.setSupported(operation.available !== false && imageOptimizationOperationIds.includes(operation.id));
	const capabilitySummary = operationFieldText(operation);
	operationCapabilitySummary.textContent = capabilitySummary;
	operationType.title = capabilitySummary;
	const fields = authoringFields(operation);
	const reference = $<HTMLDetailsElement>('operationInputReference');
	reference.hidden = fields.length === 0;
	if (reference.hidden) reference.open = false;
	$<HTMLElement>('operationInputFields').replaceChildren(...fields.map((field) => {
		const row = document.createElement('div');
		const name = document.createElement('dt');
		const details = document.createElement('dd');
		name.textContent = field.name;
		const description = field.alternatives?.join(' / ') ?? '';
		const defaultValue = Object.hasOwn(field, 'defaultValue') ? `${t('operationDefault', lang)} ${JSON.stringify(field.defaultValue)}` : '';
		details.textContent = [field.types.join(' / '), description, defaultValue].filter(Boolean).join(' · ');
		row.append(name, details);
		return row;
	}));
	document.documentElement.dataset.selectedOperation = operation.id;
	if (persist) localStorage.setItem('yampdf-operation', operation.id);
	browserOutput?.selectOperation(operation.id);
	for (const button of templateOperationGroups.querySelectorAll<HTMLButtonElement>('[data-operation-id]')) {
		button.classList.toggle('template-operations__chip--active', button.dataset.operationId === operation.id);
	}
	if (typeof dataFeature !== 'undefined') dataFeature.fillDataPresets();
	templateFeature?.syncOperationWorkspace();
}

function executionLanguageTitle(id: string): string {
	return installedCapabilityCatalog?.languages.find((candidate) => candidate.id === id)?.title ?? id;
}

function renderSdkExecutionChoices(): void {
	const catalog = installedCapabilityCatalog;
	const state = documentState.read();
	const mode = repeatModeForState(state);
	const operation = mode === 'count' ? 'repeat' : mode === 'data' ? 'renderBatch' : 'render';
	const needsNativeFile = state.allowLargeOutput && canUseLargeRepeat(state, mode);
	const choices = [{ value: '', label: t('sdkExecutionNative', lang), disabled: false }];
	let selectedStatus: ExecutionSelectionBlock | 'sdkExecutionConfigured' | null = sdkExecutionLanguage ? 'sdkExecutionUnavailable' : null;
	for (const language of catalog?.languages ?? []) {
		if (!language.sdkExecution || !catalog) continue;
		const supported = selectSdkExecution(catalog, language.id, operation).ok;
		const configured = configuredSdkExecution?.has(language.id);
		const status = needsNativeFile ? 'sdkExecutionNativeFile' : !supported ? 'sdkExecutionUnsupported'
			: configured === undefined ? 'sdkExecutionChecking'
				: configured ? 'sdkExecutionConfigured' : 'sdkExecutionUnavailable';
		choices.push({ value: language.id, label: `${language.title} · ${t(status, lang)}`, disabled: status !== 'sdkExecutionConfigured' });
		if (language.id === sdkExecutionLanguage) selectedStatus = status;
	}
	const signature = JSON.stringify([choices, sdkExecutionLinkBlock, sdkExecutionLanguage]);
	const changed = signature !== sdkExecutionOptionSignature;
	if (changed) {
		sdkExecutionOptionSignature = signature;
		sdkExecutionSelect.replaceChildren(...choices.map(({ value, label, disabled }) => {
			const option = new Option(label, value);
			const icon = previewLanguageIcon(value);
			if (icon) option.dataset.iconSrc = icon;
			option.disabled = disabled;
			return option;
		}));
	}
	sdkExecutionSelect.disabled = sdkExecutionLinkBlock === 'sdkExecutionChecking';
	if (sdkExecutionLinkBlock === 'sdkExecutionLinkUnresolved') sdkExecutionSelect.selectedIndex = -1;
	else sdkExecutionSelect.value = sdkExecutionLanguage;
	if (changed) sdkExecutionDropdown?.refresh();
	const status = sdkExecutionLinkBlock ?? selectedStatus;
	const message = status ? t(status, lang) : '';
	if (sdkExecutionStatus.textContent !== message) sdkExecutionStatus.textContent = message;
	previewCommand.setExecutionSelectionBlock(status === 'sdkExecutionConfigured' ? null : status);
}

function populateCapabilityLanguages(
	select: HTMLSelectElement,
	catalog: CompiledCapabilityCatalog,
	backendGroupId: string,
	browserGroupId: string,
): void {
	const selected = select.value || (staticStudio ? 'ts' : DEFAULT_DOCUMENT_STATE.projectionRuntime);
	const backend = document.createElement('optgroup');
	backend.id = backendGroupId;
	backend.label = t('sdkBackendGroup', lang);
	const browser = document.createElement('optgroup');
	browser.id = browserGroupId;
	browser.label = t('sdkBrowserGroup', lang);
	const abi = document.createElement('optgroup');
	abi.label = t('sdkAbiGroup', lang);
	const projectionLanguages = projectionLanguageRecords(catalog)
		.filter(language => !staticStudio || language.transport !== 'local-http');
	for (const language of projectionLanguages) {
		const option = document.createElement('option');
		option.value = language.id;
		option.textContent = language.id === 'c' ? 'C' : language.title;
		const iconSrc = previewLanguageIcon(language.id);
		if (iconSrc) option.dataset.iconSrc = iconSrc;
		if (language.transport === 'local-http') browser.append(option);
		else if (language.transport === 'c-abi') abi.append(option);
		else backend.append(option);
	}
	select.replaceChildren(backend, abi, browser);
	select.disabled = projectionLanguages.length === 0;
	select.value = projectionLanguages.some((language) => language.id === selected)
		? selected
		: projectionLanguages.some((language) => language.id === DEFAULT_DOCUMENT_STATE.projectionRuntime)
			? DEFAULT_DOCUMENT_STATE.projectionRuntime
			: projectionLanguages[0]?.id ?? '';
}

function populateCapabilityOperations(catalog: CompiledCapabilityCatalog, selection = operationType.value): void {
	operationType.replaceChildren();
	templateOperationGroups.replaceChildren();
	const groups = new Map<string, HTMLOptGroupElement>();
	const operations = operationOptionRecords(catalog);
	for (const record of operations) {
		let group = groups.get(record.operation.group);
		if (!group) {
			group = document.createElement('optgroup');
			group.label = operationGroupTitle(lang, record.operation.group);
			groups.set(record.operation.group, group);
			operationType.append(group);
		}
		const option = document.createElement('option');
		option.value = record.operation.id;
		option.textContent = operationTitle(lang, record.operation.id, record.operation.title);
		option.dataset.group = record.operation.group;
		group.append(option);
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'template-operations__chip';
		button.dataset.operationId = record.operation.id;
		button.textContent = option.textContent;
		button.addEventListener('click', () => selectCapabilityOperation(record.operation.id));
		templateOperationGroups.append(button);
	}
	operationType.disabled = operations.length === 0;
	const stored = selection || localStorage.getItem('yampdf-operation');
	selectCapabilityOperation(operations.some(({ operation }) => operation.id === stored) ? stored! : 'render', false);
}

function populateStudioLanguages(catalog: CompiledCapabilityCatalog): void {
	populateCapabilityLanguages(sdkLangSel, catalog, 'sdkBackendGroup', 'sdkBrowserGroup');
	populateCapabilityLanguages(summaryFeature.languageSelect, catalog, 'summaryBackendGroup', 'summaryBrowserGroup');
}

async function installPreviewCapabilities(): Promise<boolean> {
	try {
		const endpoint = staticStudio
			? new URL('studio/capabilities.json', new URL(document.documentElement.dataset.readerAssets!, location.href))
			: '/api/capabilities';
		const response = await fetch(endpoint, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
		if (!response.ok) throw new Error(`capabilities ${response.status}`);
		installedCapabilityCatalog = parseCapabilityCatalog(await response.json());
		const deepLink = staticStudio ? null : parsePreviewLinkQuery(location.search, installedCapabilityCatalog);
		if (deepLink) {
			lang = deepLink.locale;
			sdkExecutionLanguage = deepLink.execution ?? '';
			saveAppLocale(lang);
			saveAppTheme(theme);
			localStorage.setItem('yampdf-operation', deepLink.operation);
		}
		imageOptimizationOperationIds = imageOptimizationOptionMetadata(installedCapabilityCatalog).operationIds;
		if (staticStudio) return false;
		populateStudioLanguages(installedCapabilityCatalog);
		populateCapabilityOperations(installedCapabilityCatalog);
		if (deepLink) {
			const exampleLanguage = document.getElementById('operationSdkExampleLanguage') as HTMLSelectElement | null;
			if (exampleLanguage && [...exampleLanguage.options].some((option) => option.value === deepLink.language)) {
				exampleLanguage.value = deepLink.language;
				exampleLanguage.dispatchEvent(new Event('change', { bubbles: true }));
				const examplePanel = document.getElementById('operationSdkExample');
				if (examplePanel) examplePanel.dataset.selectedExample = deepLink.example;
			}
		}
		// The public link parser has already validated this execution target against the catalog.
		return deepLink?.execution !== undefined;
	} catch (error) {
		console.error('[preview capabilities]', error);
		operationType.disabled = true;
		operationCapabilitySummary.textContent = t('operationUnavailable', lang);
		return false;
	}
}
/* ---------- i18n / theme ---------- */
function applyI18n(): void {
	document.documentElement.lang = lang;
	const guideBase = document.documentElement.dataset.guideBase;
	const guide = docsHref(guideBase ?? '/yampdf/', lang, DOCS_PAGES.previewGuide);
	for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-preview-guide]')) {
		link.href = (guideBase === undefined ? 'https://cartagogit.github.io' : '') + guide + '#' + link.dataset.previewGuide;
	}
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
	previewCommand.refreshDataVariantRowPreview();
	templateFeature.fillExamples();
	dataFeature.fillDataPresets();
	summaryFeature.render();
	renderSdkExecutionChoices();
	if (installedCapabilityCatalog) {
		if (staticStudio) populateStudioLanguages(installedCapabilityCatalog);
		populateCapabilityOperations(installedCapabilityCatalog);
	}
	if (templateFeature.isDialogOpen) templateFeature.renderTemplateManager();
	if (dataFeature.isDialogOpen) dataFeature.renderDataPresetManager();
	syncDropdowns();
	renderAppFooter();
	void renderMergeControl();
	void health();
}

type MergeControl = typeof import('../client/components/pdf-merge.component.tsx').PdfMergeComponent;
let mergeControl: MergeControl | undefined;
let mergeLoading = false;

async function renderMergeControl(open = false): Promise<void> {
	if (mergeLoading) return;
	const mount = document.getElementById('pdfMergeMount');
	if (!mount) return;
	const shortcut = $<HTMLButtonElement>('templateOpenMergeDialog');
	if (staticStudio && !document.documentElement.hasAttribute('data-pdf-operations')) {
		shortcut.disabled = true;
		return;
	}
	if (staticStudio && !mergeControl && !open) {
		// Defer the file queue, SDK examples and worker until the first request.
		render(h('button', {
			type: 'button', class: 'btn pdf-merge__trigger', 'aria-haspopup': 'dialog',
			onClick: () => void renderMergeControl(true),
		}, t('pdfTools', lang)), mount);
		shortcut.disabled = false;
		return;
	}
	// Only the first mount is asynchronous. Later locale changes must update
	// the open dialog and its clipboard binding in the same event turn.
	if (!mergeControl) {
		mergeLoading = true;
		shortcut.disabled = true;
		try {
			mergeControl = (await import('../client/components/pdf-merge.component.tsx')).PdfMergeComponent;
		} catch (error) {
			console.error('[preview merge]', error);
			shortcut.title = t('mergePdfFailed', lang);
			setStatus('mergePdfFailed', 'error');
			return;
		} finally {
			mergeLoading = false;
		}
	}
	render(h(mergeControl, {
		lang,
		catalog: installedCapabilityCatalog,
		countPages: inspectUploadPageCount,
		...(browserOutput ? { browserTools: browserOutput.tools } : {}),
		merge: (selection, signal, reportProgress) => {
			if (!staticStudio) return previewCommand.mergePdfs(selection, signal, reportProgress);
			if (!browserOutput || selection.mode !== 'inline') throw new Error('Browser PDF tools unavailable');
			return browserOutput.merge(selection, signal);
		},
	}), mount);
	shortcut.disabled = false;
	shortcut.removeAttribute('title');
	if (open) mount.querySelector<HTMLButtonElement>('.pdf-merge__trigger')?.click();
}
function applyTheme(animate = false): void {
	applyAppTheme(document.documentElement, theme, animate);
	themeSel.value = theme;
}
function renderStatus(): void {
	status.textContent = t(lastStatus.key, lang) + (typeof lastStatus.suffix === 'function' ? lastStatus.suffix(lang) : lastStatus.suffix);
	status.className = `status ${lastStatus.kind}`.trim();
}
function setStatus(key: StringKey, kind: '' | 'ok' | 'error' | 'busy' = '', suffix: string | ((lang: Lang) => string) = ''): void {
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
	const selected = PREVIEW_LINK_LOCALES.find((locale) => locale === langSel.value);
	if (!selected) return;
	lang = selected;
	saveAppLocale(lang);
	applyI18n();
	browserOutput?.localize(lang);
});
themeSel.addEventListener('change', () => {
	if (!isAppTheme(themeSel.value)) return;
	theme = themeSel.value;
	saveAppTheme(theme);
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
	const styleContext = 'language' in diagnostic && typeof diagnostic.language === 'string' && 'phase' in diagnostic
		&& (diagnostic.phase === 'compile' || diagnostic.phase === 'parse')
		? ` · ${diagnostic.language.toUpperCase()} ${t(diagnostic.phase === 'compile' ? 'styleCompilePhase' : 'styleParsePhase', lang)}`
		: '';
	const location = diagnostic.line
		? ` · ${t('diagnosticLine', lang)} ${diagnostic.line}${diagnostic.column ? `, ${t('diagnosticColumn', lang)} ${diagnostic.column}` : ''}`
		: '';
	return `${t(label, lang)}${styleContext}${location}: ${diagnostic.message}`;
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

function styleDiagnosticFor(source: string, language: string): StyleSourceDiagnostic | null {
	return lastCssDiagnostic?.source === source && lastCssDiagnostic.diagnostic.language === language
		? lastCssDiagnostic.diagnostic : null;
}

let rowDiagnostic: string | null = null;
const summaryDiagnostic = $<HTMLButtonElement>('summaryDiagnostic');
summaryDiagnostic.addEventListener('click', () => {
	const style = !!styleDiagnosticFor(css.value, styleType.value);
	if (!style && !lastHtmlDiagnostic && rowDiagnostic) {
		$<HTMLButtonElement>('editorTabData').click();
		requestAnimationFrame(() => $<HTMLButtonElement>('clearDataVariantRow').focus());
		return;
	}
	$<HTMLButtonElement>(style ? 'editorTabStyles' : 'editorTabHtml').click();
	requestAnimationFrame(() => (style ? css : html).focus());
});

function renderSourceDiagnostics(): void {
	renderEditorDiagnostic(html, htmlErrorMarker, htmlDiagnostic, 'htmlDiagnosticLabel', lastHtmlDiagnostic);
	const issue = styleDiagnosticFor(css.value, styleType.value);
	renderEditorDiagnostic(css, cssErrorMarker, cssDiagnostic, 'styleDiagnosticLabel', issue);
	const message = issue ? cssDiagnostic.textContent : lastHtmlDiagnostic ? htmlDiagnostic.textContent : rowDiagnostic;
	summaryDiagnostic.hidden = !message;
	summaryDiagnostic.textContent = message ? `${t('summaryFixSource', lang)} ${message}` : '';
}

function setStyleSourceDiagnostic(diagnostic: StyleSourceDiagnostic | null, source: string): void {
	lastCssDiagnostic = diagnostic ? { source, diagnostic } : null;
	renderSourceDiagnostics();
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
	if (styleDiagnosticFor(styleSource, styleLanguage)?.phase === 'compile') {
		renderSourceDiagnostics();
		return;
	}
	setStyleSourceDiagnostic(styleResult ? { ...styleResult, language: styleLanguage, phase: 'parse' } : null, styleSource);
}

function clearSourceDiagnostics(): void {
	if (sourceDiagnosticTimer) clearTimeout(sourceDiagnosticTimer);
	sourceDiagnosticTimer = null;
	sourceDiagnosticRevision++;
	lastHtmlDiagnostic = null;
	lastCssDiagnostic = null;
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
let formatRevision = 0;
async function runFormat(ta: HTMLTextAreaElement, pre: HTMLPreElement, fn: (s: string) => Promise<string>, hl: (s: string) => string): Promise<void> {
	const revision = ++formatRevision;
	const source = ta.value;
	const token = documentState.capture();
	const isCurrent = () => revision === formatRevision && documentState.isCurrent(token) && ta.value === source;
	setFormatState('formatting', 'busy');
	try {
		const formatted = await fn(source);
		if (!isCurrent()) return;
		ta.value = formatted;
		syncHighlight(ta, pre, hl);
		markPreviewDirty();
		setFormatState('formatted', 'ok');
	} catch {
		if (isCurrent()) setFormatState('formatError', 'error');
	} finally {
		if (revision === formatRevision && lastFormatState?.kind === 'busy') setFormatState(null);
	}
}
$<HTMLButtonElement>('formatHtml').addEventListener('click', () => void runFormat(html, htmlHl, formatHtml, highlightHtml));
$<HTMLButtonElement>('formatCss').addEventListener('click', () => void runFormat(css, cssHl, (source) => formatStyle(source, styleType.value as StyleLanguage), highlightCss));
styleType.addEventListener('change', () => {
	const source = templateFeature.styleForLanguage(css.value, styleType.value);
	if (source !== css.value) css.value = source;
	formatStyleBtn.disabled = styleType.value === 'sass';
	syncHighlight(css, cssHl, highlightCss);
	scheduleSourceDiagnostics();
	markPreviewDirty();
});

/* ---------- health ---------- */
async function health(): Promise<void> {
	if (staticStudio) return;
	const healthEl = document.getElementById('health');
	const healthText = document.getElementById('healthText');
	if (!healthEl || !healthText) return;
	try {
		const r = await fetch('/api/health');
		if (!r.ok) throw new Error(`health ${r.status}`);
		const j = await r.json() as {
			engine: { available: boolean; version: string | null };
			sdkExecution?: { selections: readonly { language: string; configured: boolean }[] };
		};
		healthEl.className = 'health up';
		healthText.textContent = `${t('engine', lang)}: ${j.engine.available ? `${j.engine.version ?? ''} ${t('available', lang)}` : t('unavailable', lang)}`;
		configuredSdkExecution = new Set(j.sdkExecution?.selections.filter(({ configured }) => configured === true).map(({ language }) => language));
	} catch {
		healthEl.className = 'health down';
		healthText.textContent = t('serverDown', lang).split('.')[0]!;
		configuredSdkExecution = new Set();
	}
	renderSdkExecutionChoices();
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
		renderImageEvidence();
		return;
	}
	const j = lastMeasures;
	measurementState.hidden = false;
	measurementState.textContent = t(measurementsCurrent ? 'measurementsFinal' : 'measurementsPreviousFinal', lang);
	const grouped = j.repeatGeometry
		? groupRepeatedPageMeasurements(j.repeatGeometry)
		: groupPageMeasurements(j.boxesMm);
	const rows: [string, string][] = [['pages', String(j.pages)]];
	for (const range of grouped.ranges) {
		const pageLabel = grouped.repeat
			? t('repeatSourcePages', lang)
				.replace('{range}', `${range.firstPage}-${range.lastPage}`)
				.replace('{source}', new Intl.NumberFormat(lang).format(grouped.repeat.sourcePageCount))
				.replace('{copies}', new Intl.NumberFormat(lang).format(grouped.repeat.copyCount))
			: range.firstPage === range.lastPage
				? `${t('pageSingular', lang)} ${range.firstPage}`
				: `${t('pageRange', lang)} ${range.firstPage}-${range.lastPage}`;
		const dimensions = `${range.widthMm.toFixed(2)} × ${range.heightMm.toFixed(2)} mm${range.rotationDegrees ? ` · ${range.rotationDegrees}°` : ''}`;
		const occurrences = range.totalOccurrences === undefined
			? ''
			: ` · ${t('repeatOutputPages', lang).replace('{count}', new Intl.NumberFormat(lang).format(range.totalOccurrences))}`;
		rows.push([pageLabel, `${dimensions}${occurrences}`]);
	}
	if (grouped.repeat && !grouped.repeat.complete) {
		rows.push([t('pageGeometry', lang), t('repeatGeometryIncomplete', lang)]);
	}
	const protection = documentProtectionMetadata(j.encrypted);
	rows.push([t(protection.labelKey, lang), `${t(protection.explanationKey, lang)}`]);
	measures.innerHTML = rows.map(([key, value]) => {
		const label = key in STRINGS ? t(key as StringKey, lang) : key;
		return `<tr><th>${label}</th><td>${value}</td></tr>`;
	}).join('');
	renderImageEvidence();
}

function renderImageEvidence(): void {
	imageEvidenceList.replaceChildren();
	const evidence = lastImageEvidence;
	if (!evidence) {
		imageEvidenceStatus.textContent = t('imageEvidenceUnavailable', lang);
		return;
	}
	if ('available' in evidence && evidence.available === false) {
		imageEvidenceStatus.textContent = t('imageEvidenceLimit', lang);
		return;
	}
	const placements = evidence.documents.flatMap((document) => document.evidence?.placements.map((placement) => ({
		sourceOrdinal: document.sourceOrdinal,
		placement,
	})) ?? []);
	if (placements.length === 0) {
		imageEvidenceStatus.textContent = t('imageEvidenceNoImages', lang);
		return;
	}
	imageEvidenceStatus.textContent = evidence.documents.some((document) => document.evidence?.complete === false || document.evidence?.truncated)
		? t('imageEvidenceIncomplete', lang)
		: '';
	for (const { sourceOrdinal, placement } of placements) {
		const item = document.createElement('li');
		item.className = 'image-evidence__item';
		const source = document.createElement('strong');
		source.className = 'image-evidence__source';
		source.textContent = `${t('imageEvidenceSource', lang)} ${sourceOrdinal + 1} · ${placement.placementId}`;
		const details = document.createElement('span');
		details.className = 'image-evidence__detail';
		const page = placement.pageIndex === null
			? t('imageEvidenceNoPage', lang)
			: `${t('imageEvidencePage', lang)} ${placement.pageIndex + 1}`;
		const natural = sizeLabel(placement.natural.widthPx, placement.natural.heightPx);
		const embedded = sizeLabel(placement.embedded.widthPx, placement.embedded.heightPx);
		const status = embeddedStatusLabel(placement.embedded.status);
		const ppi = sourcePpi(placement);
		details.textContent = [
			page,
			natural ? `${t('imageEvidenceNaturalSize', lang)} ${natural}` : '',
			`${t('imageEvidenceEmbeddedSize', lang)} ${status}${embedded ? ` · ${embedded}` : ''}`,
			ppi ? `${t('imageEvidencePpi', lang)} ${ppi}` : '',
		].filter(Boolean).join(' · ');
		item.append(source, details);
		imageEvidenceList.append(item);
	}
}

function sizeLabel(width: number | null, height: number | null): string {
	return Number.isSafeInteger(width) && width! > 0 && Number.isSafeInteger(height) && height! > 0
		? `${width} × ${height} px`
		: '';
}

function embeddedStatusLabel(status: string): string {
	if (status === 'exact-pixels') return t('imageEvidenceExact', lang);
	if (status === 'unmatched') return t('imageEvidenceUnmatched', lang);
	if (status === 'approximate') return t('imageEvidenceApproximate', lang);
	return t('imageEvidenceUnmatched', lang);
}

function sourcePpi(placement: ImageEvidencePlacement): string {
	const horizontal = placement.natural.widthPx !== null && placement.printed.widthPt !== null && placement.printed.widthPt > 0
		? Math.round(placement.natural.widthPx * 72 / placement.printed.widthPt)
		: null;
	const vertical = placement.natural.heightPx !== null && placement.printed.heightPt !== null && placement.printed.heightPt > 0
		? Math.round(placement.natural.heightPx * 72 / placement.printed.heightPt)
		: null;
	if (horizontal === null && vertical === null) return '';
	return horizontal === null || vertical === null || horizontal === vertical
		? `${horizontal ?? vertical}`
		: `${horizontal} × ${vertical}`;
}
/* ---------- repeat playground + independent data/media manager ---------- */
const repeatEnabledInput = $<HTMLInputElement>('repeatEnabled');
const repeatOrderSequential = $<HTMLInputElement>('repeatOrderSequential');
const repeatOrderInterleaved = $<HTMLInputElement>('repeatOrderInterleaved');
const repeatCountInput = $<HTMLInputElement>('repeatCount');
const allowLargeOutputInput = $<HTMLInputElement>('allowLargeOutput');
const repeatDataTa = $<HTMLTextAreaElement>('repeatData');
const repeatDataHl = $<HTMLPreElement>('repeatDataHl');
const repeatTemplateTa = $<HTMLTextAreaElement>('repeatTemplate');
const repeatTemplateHl = $<HTMLPreElement>('repeatTemplateHl');
const repeatDataErrorMarker = $<HTMLSpanElement>('repeatDataErrorMarker');
const repeatTemplateErrorMarker = $<HTMLSpanElement>('repeatTemplateErrorMarker');
const projectionValidation = $<HTMLParagraphElement>('projectionValidation');
const runProjectionBtn = $<HTMLButtonElement>('runProjection');
const projectionConsent = $<HTMLInputElement>('projectionConsent');
const projectionConsentControl = $<HTMLLabelElement>('projectionConsentControl');
const projectionTrustServer = $<HTMLParagraphElement>('projectionTrustServer');
const projectionTrustBrowser = $<HTMLParagraphElement>('projectionTrustBrowser');
const projectionConsentHelp = $<HTMLParagraphElement>('projectionConsentHelp');
let approvedProjection: { runtime: ReturnType<typeof projectionRuntimeForSdk>; code: string } | null = null;

function clearProjectionConsent(): void {
	approvedProjection = null;
	projectionConsent.checked = false;
}

function renderProjectionConsent(): void {
	const runtime = projectionRuntimeForSdk(sdkLangSel.value as SdkLanguage);
	const server = isServerProjection(runtime);
	if (approvedProjection && (approvedProjection.runtime !== runtime || approvedProjection.code !== repeatTemplateTa.value)) {
		clearProjectionConsent();
	}
	const required = requiresProjectionConsent(runtime, repeatTemplateTa.value);
	projectionConsentControl.hidden = !required;
	projectionConsentHelp.hidden = !required;
	projectionTrustServer.hidden = !server;
	projectionTrustBrowser.hidden = server;
}

function useProjectionConsent(runtime: ReturnType<typeof projectionRuntimeForSdk>, code: string): boolean {
	if (approvedProjection?.runtime !== runtime || approvedProjection.code !== code) {
		$<HTMLButtonElement>('editorTabData').click();
		requestAnimationFrame(() => projectionConsent.focus());
		setStatus('projectionConsentHelp', 'error');
		return false;
	}
	clearProjectionConsent();
	runProjectionBtn.hidden = true;
	setProjectionValidation('pending', t('projectionConsentHelp', lang));
	return true;
}

const dataEditorTa = $<HTMLTextAreaElement>('dataEditorJson');
const dataEditorHl = $<HTMLPreElement>('dataEditorJsonHl');
const dataCallbackTa = $<HTMLTextAreaElement>('dataEditorCallback');
const dataCallbackHl = $<HTMLPreElement>('dataEditorCallbackHl');
const repeatPresetSel = $<HTMLSelectElement>('repeatPreset');
const countField = $<HTMLLabelElement>('countField');
const dataFields = $<HTMLDivElement>('dataFields');
let dataFeature: DataFeatureService;
const imageOptimization = bindImageOptimizationControl($<HTMLFieldSetElement>('imageOptimization'), markPreviewDirty);
imageOptimization.setSupported(false);

function documentStatePatch(): DocumentStatePatch {
	const resolvedSize = sizeValue();
	const repeat = migrateRepeatState({
		repeatEnabled: repeatEnabledInput.checked,
		repeatCount: Number(repeatCountInput.value),
		repeatOrder: repeatOrderInterleaved.checked ? 'interleaved' : 'sequential',
		allowLargeOutput: allowLargeOutputInput.checked,
	});
	return {
		html: html.value,
		css: css.value,
		styleType: styleType.value as DocumentStyleType,
		size: resolvedSize ?? 'A4',
		pageSizeValid: resolvedSize !== null,
		imageOptimization: imageOptimization.read(),
		dataJson: repeatDataTa.value,
		projection: repeatTemplateTa.value,
		projectionRuntime: (sdkLangSel.value || DEFAULT_DOCUMENT_STATE.projectionRuntime) as DocumentStatePatch['projectionRuntime'],
		sdkExecution: sdkExecutionLanguage || null,
		templateId: examplesSel.value || null,
		dataPresetId: dataFeature ? dataFeature.selectedRepeatPresetId() : null,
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
	// The Data workspace prepares repeat content while composing a regular render.
	selectedOperation: () => {
		const selected = operationType.value === 'render' ? 'repeat' : operationType.value;
		return installedCapabilityCatalog?.operations.find(({ id }) => id === selected) ?? null;
	},
	downloadSource,
});
const summaryFeature = new SummaryFeatureService({
	browserDraft: staticStudio ? () => {
		if (!browserOutput?.canExport()) return null;
		return previewCommand.browserDraftJob(browserOutput.compiledLess());
	} : undefined,
	documentState,
	catalog: () => installedCapabilityCatalog,
	language: () => lang,
	executionLanguageTitle,
	downloadSource,
});
const previewCommand = new PreviewCommandService({
	documentState,
	dataFeature,
	staticStudio,
	language: () => lang,
	syncDocumentState,
	setStatus,
	setCodeState,
	renderViewerProgress,
	onRowDiagnostic: (message) => {
		if (message === rowDiagnostic) return;
		rowDiagnostic = message;
		renderSourceDiagnostics();
	},
	setStyleDiagnostic: (diagnostic) => setStyleSourceDiagnostic(diagnostic, documentState.read().css),
	cancelAutoPreview,
	cancelProjectionValidation,
	scheduleLivePreview,
	currentRepeatMode,
	markPreviewDirty,
	useProjectionConsent,
	expectedPublicationIdentity: () => expectedPublicationIdentity,
	pdfViewer,
	renderSummary: () => summaryFeature.render(),
	markMeasurementsPrevious: () => {
		measurementsCurrent = false;
		renderMeasures();
	},
	publishMeasurements: (info, imageEvidence) => {
		lastMeasures = info;
		lastImageEvidence = imageEvidence;
		measurementsCurrent = true;
		renderMeasures();
	},
	friendlyError,
	health,
});
const templateFeature = new TemplateFeatureService({
	templateHtml: staticStudio ? (template) => studioTemplateHtml(template, lang) : undefined,
	onTemplateApplied: (id, restore) => {
		browserOutput?.applyTemplate(id, restore);
		previewCommand.refreshDataVariantRowPreview();
	},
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
	clearSourceDiagnostics,
	scheduleProjectionValidation,
	markPreviewDirty,
	cancelPendingFinalRender: () => previewCommand.cancelPending(),
	applyPageSize,
	applyImageOptimization: imageOptimization.write,
	sizeValue,
	renderTemplateIdentity,
	setExpectedPublicationIdentity,
	renderFinalDocument: async () => {
		if (staticStudio) scheduleLivePreview();
		else if (sdkExecutionLanguage) markPreviewDirty();
		else await previewCommand.renderFinalDocument('fit-first-page');
	},
	setStatus,
	selectedOperation: () => installedCapabilityCatalog?.operations.find(({ id }) => id === operationType.value) ?? null,
	compiledCatalog: () => installedCapabilityCatalog,
	openMergeDialog: () => document.querySelector<HTMLButtonElement>('#pdfMergeMount .pdf-merge__trigger')?.click(),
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
	renderSdkExecutionChoices();
	const largeRepeatAvailable = canUseLargeRepeat(documentState.read());
	allowLargeOutputInput.disabled = !largeRepeatAvailable;
	repeatCountInput.max = largeRepeatAvailable && allowLargeOutputInput.checked
		? String(Number.MAX_SAFE_INTEGER)
		: String(MAX_PREVIEW_REPEAT_COUNT);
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
	const modifier = kind === 'pending' ? '' : ` data-workspace__validation--${kind}`;
	projectionValidation.className = `projection-validation ${kind === 'pending' ? '' : kind} data-workspace__validation${modifier}`.trim();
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

function scheduleProjectionValidation(
	dirty = true,
	options: { readonly cancelPending?: boolean; readonly preserveFinalRenderState?: boolean } = {},
): void {
	syncDocumentState();
	previewCommand.refreshDataVariantRowPreview();
	if (staticStudio) { markPreviewDirty(); return; }
	renderProjectionConsent();
	dataFeature.renderDataSummary();
	if (options.cancelPending !== false) previewCommand.cancelPending();
	if (projectionValidationTimer) clearTimeout(projectionValidationTimer);
	projectionValidationController?.abort();
	const revision = ++projectionValidationRevision;
	const runtime = projectionRuntimeForSdk(sdkLangSel.value as SdkLanguage);
	cancelAutoPreview();
	runProjectionBtn.hidden = true;
	clearProjectionDiagnostics();
	if (!(options.preserveFinalRenderState && previewCommand.isFinalRendering)) setCodeState('previewWaiting', 'idle');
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
		const serverRuntime = isServerProjection(runtime);
		const source = repeatTemplateTa.value;
		if (serverRuntime && (approvedProjection?.runtime !== runtime || approvedProjection.code !== source)) {
			setProjectionValidation('pending', t('projectionConsentHelp', lang));
			setCodeState('previewIdle', 'idle');
			return;
		}
		if (serverRuntime || runtime === 'browser-ts') {
			const controller = new AbortController();
			projectionValidationController = controller;
			try {
				if (serverRuntime) await validateServerProjection(runtime, source, controller.signal);
				else await compileBrowserTypeScriptProjection(source, controller.signal);
			} catch (error) {
				if (revision !== projectionValidationRevision || controller.signal.aborted) return;
				lastRepeatTemplateDiagnostic = sourceDiagnosticFromError(repeatTemplateTa.value, error);
				setProjectionValidation('error', diagnosticText('projectionDiagnosticLabel', lastRepeatTemplateDiagnostic));
				renderProjectionDiagnostics();
				runProjectionBtn.hidden = true;
				setCodeState('previewBlocked', 'error');
				return;
			}
			if (revision !== projectionValidationRevision) return;
		}
		if (serverRuntime) {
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

function downloadSource(source: string | Blob, filename: string, mimeType: string): void {
	const blob = source instanceof Blob ? source : new Blob([source], { type: mimeType });
	const url = URL.createObjectURL(blob);
	const anchor = document.createElement('a');
	anchor.href = url;
	anchor.download = filename;
	anchor.click();
	setTimeout(() => URL.revokeObjectURL(url), 0);
}

repeatEnabledInput.addEventListener('change', () => {
	syncRepeatVisibility();
	if (currentRepeatMode() === 'data') scheduleProjectionValidation();
	else markPreviewDirty();
});
allowLargeOutputInput.addEventListener('change', markPreviewDirty);
for (const control of [repeatOrderSequential, repeatOrderInterleaved]) {
	control.addEventListener('change', markPreviewDirty);
}
repeatDataTa.addEventListener('input', () => {
	dataFeature.markActualDataCustom();
	scheduleProjectionValidation();
});
repeatTemplateTa.addEventListener('input', () => {
	dataFeature.markActualDataCustom();
	clearProjectionConsent();
	scheduleProjectionValidation();
});
projectionConsent.addEventListener('change', () => {
	approvedProjection = projectionConsent.checked
		? { runtime: projectionRuntimeForSdk(sdkLangSel.value as SdkLanguage), code: repeatTemplateTa.value }
		: null;
	scheduleProjectionValidation(false);
});
size.addEventListener('change', () => {
	syncSizeVisibility();
	markPreviewDirty();
});
customSizeWidth.addEventListener('input', markPreviewDirty);
customSizeHeight.addEventListener('input', markPreviewDirty);
customSizeUnit.addEventListener('change', markPreviewDirty);
repeatCountInput.addEventListener('input', markPreviewDirty);
sdkLangSel.addEventListener('change', () => {
	clearProjectionConsent();
	renderProjectionConsent();
	syncDocumentState();
	if (currentRepeatMode() === 'data') scheduleProjectionValidation();
	else markPreviewDirty();
});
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
		imageOptimization: imageOptimization.read(),
		customSizeWidth: customSizeWidth.value,
		customSizeHeight: customSizeHeight.value,
		customSizeUnit: customSizeUnit.value,
		repeatEnabled: repeatEnabledInput.checked,
		repeatOrder: repeatOrderInterleaved.checked ? 'interleaved' : 'sequential',
		allowLargeOutput: allowLargeOutputInput.checked,
		repeatCount: repeatCountInput.value,
		repeatPreset: dataFeature.selectedRepeatPresetId() ?? 'custom',
		data: repeatDataTa.value,
		projection: repeatTemplateTa.value,
		sdkLanguage: sdkLangSel.value,
		sdkExecution: sdkExecutionLanguage,
		livePreview: livePreview.checked,
	};
	sessionStorage.setItem(HOT_RELOAD_SNAPSHOT_KEY, JSON.stringify(snapshot));
}

function restoreHotReloadSnapshot(): boolean {
	const raw = sessionStorage.getItem(HOT_RELOAD_SNAPSHOT_KEY);
	if (!raw) return false;
	sessionStorage.removeItem(HOT_RELOAD_SNAPSHOT_KEY);
	try {
		const snapshot = JSON.parse(raw) as Record<string, unknown>;
		if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return false;
		if (typeof snapshot.html === 'string') html.value = snapshot.html;
		if (typeof snapshot.css === 'string') css.value = snapshot.css;
		if (typeof snapshot.styleType === 'string') styleType.value = snapshot.styleType;
		if (typeof snapshot.size === 'string') size.value = snapshot.size;
		imageOptimization.write(parseImageOptimization(snapshot.imageOptimization) ?? undefined);
		if (typeof snapshot.customSizeWidth === 'string') customSizeWidth.value = snapshot.customSizeWidth;
		if (typeof snapshot.customSizeHeight === 'string') customSizeHeight.value = snapshot.customSizeHeight;
		if (typeof snapshot.customSizeUnit === 'string') customSizeUnit.value = snapshot.customSizeUnit;
		if (typeof snapshot.repeatEnabled === 'boolean') repeatEnabledInput.checked = snapshot.repeatEnabled;
		if (snapshot.repeatOrder === 'interleaved' || snapshot.repeatOrder === 'sequential') {
			repeatOrderInterleaved.checked = snapshot.repeatOrder === 'interleaved';
			repeatOrderSequential.checked = snapshot.repeatOrder === 'sequential';
		}
		allowLargeOutputInput.checked = snapshot.allowLargeOutput === true;
		if (typeof snapshot.repeatCount === 'string') repeatCountInput.value = snapshot.repeatCount;
		if (typeof snapshot.repeatPreset === 'string') dataFeature.restoreRepeatPresetSelection(snapshot.repeatPreset);
		if (typeof snapshot.data === 'string') repeatDataTa.value = snapshot.data;
		if (typeof snapshot.projection === 'string') repeatTemplateTa.value = snapshot.projection;
		if (typeof snapshot.sdkLanguage === 'string') sdkLangSel.value = snapshot.sdkLanguage;
		if (typeof snapshot.sdkExecution === 'string' && (snapshot.sdkExecution === ''
			|| installedCapabilityCatalog?.languages.some(({ id, sdkExecution }) => id === snapshot.sdkExecution && sdkExecution))) {
			sdkExecutionLanguage = snapshot.sdkExecution;
		}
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
		return true;
	} catch {
		return false;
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
		} else if (event.data === 'session-merge') {
			void previewCommand.refreshMergedSession();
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
function scheduleLivePreview(): void {
	if (staticStudio) {
		if (livePreview.checked) browserOutput?.schedule();
		else browserOutput?.pause();
		return;
	}
	cancelAutoPreview();
	if (!livePreview.checked) {
		setCodeState('previewPaused', 'idle');
		return;
	}
	if (!previewCommand.canShowDraft(documentState.capture())) return;
	if (currentRepeatMode() === 'data' && requiresProjectionConsent(projectionRuntimeForSdk(sdkLangSel.value as SdkLanguage), repeatTemplateTa.value)) {
		setCodeState('previewIdle', 'idle');
		return;
	}
	setCodeState('previewWaiting', 'idle');
	autoPreviewTimer = setTimeout(() => void renderLivePreview(), LIVE_PREVIEW_DELAY_MS);
}
function markPreviewDirty(): void {
	refreshPreviewRevision();
	scheduleLivePreview();
}

function refreshPreviewRevision(): void {
	if (html.value !== documentState.read().html) lastHtmlDiagnostic = null;
	renderSourceDiagnostics();
	setFormatState(null);
	syncDocumentState();
	previewCommand.cancelPending();
	if (staticStudio) browserOutput?.invalidate();
	else pdfViewer.invalidate();
	measurementsCurrent = false;
	renderMeasures();
	summaryFeature.render();
	pdfViewer.setEnabled(pdfViewer.hasPdf, previewCommand.isFinalReady);
}
async function renderLivePreview(): Promise<void> {
	const revision = autoPreviewRevision;
	const token = documentState.capture();
	const sourceState = documentState.read();
	const isCurrentDraft = () => revision === autoPreviewRevision && previewCommand.canShowDraft(token);
	if (!isCurrentDraft()) return;
	const job = await previewCommand.buildRepeatJob(false);
	if (!isCurrentDraft()) return;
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
			if (isCurrentDraft()) {
				const failure = await response.json().catch(() => null) as { code?: string; message?: string } | null;
				if (!isCurrentDraft()) return;
				if (failure?.code === 'COMPILE_FAILED') {
					const diagnostic = styleSourceDiagnosticFromError(sourceState.css, sourceState.styleType, 'compile', new Error(failure.message ?? 'Stylesheet could not be compiled'));
					setStyleSourceDiagnostic(diagnostic, sourceState.css);
					setStatus('styleCompileError', 'error', `: ${diagnostic.message}`);
				} else {
					setStatus('previewBlocked', 'error');
				}
				setCodeState('previewBlocked', 'error');
			}
			return;
		}
		const pdf = await response.arrayBuffer();
		if (!isCurrentDraft()) return;
		const pageCount = Number(response.headers.get('x-yampdf-pages') ?? 0);
		pdfViewer.setPdf(pdf, { pages: pageCount || pdfViewer.totalPages || 1 }, `draft:${token.revision}`);
		await pdfViewer.render();
		if (!isCurrentDraft()) return;
		pdfViewer.setEnabled(true, previewCommand.isFinalReady);
		setCodeState('previewApplied', 'ok');
	} catch (error) {
		if (error instanceof DOMException && error.name === 'AbortError') return;
		if (isCurrentDraft()) {
			setCodeState('previewBlocked', 'error');
			setStatus('previewBlocked', 'error');
		}
		void health();
	}
}

/* ---------- viewer failure bridge ---------- */
function reportViewerFailure(error: unknown): void {
	setCodeState('previewBlocked', 'error');
	setStatus('errorPrefix', 'error', `: ${friendlyError(error)}`);
	void health();
}
/* ---------- init ---------- */
livePreview.checked = localStorage.getItem('yampdf-live-preview') !== '0';
wireEditor(html, htmlHl, highlightHtml);
wireEditor(css, cssHl, highlightCss);
for (const editor of [html, css]) editor.addEventListener('input', () => {
	// Authored input prevents the empty starter from replacing the document.
	if (!staticStudio && editor.value.trim()) previewCommand.markSourceReady();
	scheduleSourceDiagnostics();
});
html.addEventListener('scroll', () => positionEditorMarker(html, htmlErrorMarker, lastHtmlDiagnostic));
css.addEventListener('scroll', () => {
	positionEditorMarker(css, cssErrorMarker, styleDiagnosticFor(css.value, styleType.value));
});
wireEditor(repeatDataTa, repeatDataHl, highlightJson, false);
wireEditor(repeatTemplateTa, repeatTemplateHl, highlightCallback, false);
repeatDataTa.addEventListener('scroll', () => positionEditorMarker(repeatDataTa, repeatDataErrorMarker, lastRepeatDataDiagnostic));
repeatTemplateTa.addEventListener('scroll', () => positionEditorMarker(repeatTemplateTa, repeatTemplateErrorMarker, lastRepeatTemplateDiagnostic));
wireEditor(dataEditorTa, dataEditorHl, highlightJson, false);
wireEditor(dataCallbackTa, dataCallbackHl, highlightCallback, false);
dataFeature.fillDataPresets();
dataFeature.applyRepeatPreset('product-label', false);
void dataFeature.restoreStoredMedia();
if (staticStudio) {
	for (const option of document.querySelectorAll<HTMLOptionElement>('option[data-icon-src]')) {
		option.dataset.iconSrc = option.dataset.iconSrc!.replace(/^\/assets\//, document.documentElement.dataset.readerAssets!);
	}
}
operationType.addEventListener('change', () => selectCapabilityOperation(operationType.value));
sdkExecutionSelect.addEventListener('change', () => {
	if (sdkExecutionSelect.disabled || sdkExecutionSelect.selectedIndex < 0) return;
	sdkExecutionLinkBlock = null;
	sdkExecutionLanguage = sdkExecutionSelect.value;
	clearProjectionConsent();
	cancelAutoPreview();
	refreshPreviewRevision();
	setCodeState(livePreview.checked ? 'previewIdle' : 'previewPaused', 'idle');
});
const executionInLink = !staticStudio && linkParams.has('execution');
if (executionInLink) {
	sdkExecutionLinkBlock = 'sdkExecutionChecking';
	renderSdkExecutionChoices();
}
// Only CLI deep links need the catalog before their initial state can be restored.
const catalogReady = installPreviewCapabilities();
const resolvedExecutionLink = staticStudio ? false : await catalogReady;
const refreshSuggestions: Array<() => void> = [];
sdkExecutionLinkBlock = executionInLink && !resolvedExecutionLink ? 'sdkExecutionLinkUnresolved' : null;
for (const [id, editor] of [['repeatSuggestion', repeatTemplateTa], ['managedSuggestion', dataCallbackTa]] as const) {
	const runtimeOptions = $<HTMLElement>(id);
	const updateVisibility = () => {
		const runtime = projectionRuntimeForSdk(sdkLangSel.value as SdkLanguage);
		runtimeOptions.hidden = !installedCapabilityCatalog || runtime === 'c-job';
	};
	bindCapabilityCompletion({
		editor,
		trigger: $<HTMLButtonElement>(`${id}Trigger`),
		list: $<HTMLElement>(`${id}List`),
		listLabel: t('callbackSuggestions', lang),
		getSnapshot: () => {
			const runtime = projectionRuntimeForSdk(sdkLangSel.value as SdkLanguage);
			return {
				revision: `${runtime}:${lang}`,
				items: installedCapabilityCatalog ? projectionSuggestions(runtime, editor.value, lang) : [],
			};
		},
	});
	sdkLangSel.addEventListener('change', updateVisibility);
	refreshSuggestions.push(updateVisibility);
	updateVisibility();
}
summaryFeature.languageSelect.value = sdkLangSel.value;
summaryFeature.modeSelect.value = 'files';
if (!staticStudio) sdkExecutionDropdown = enhanceDropdown(sdkExecutionSelect);
else {
	sdkLangSel.disabled = summaryFeature.languageSelect.disabled = true;
	void catalogReady.then(() => {
		if (!installedCapabilityCatalog) return;
		populateStudioLanguages(installedCapabilityCatalog);
		populateCapabilityOperations(installedCapabilityCatalog);
		for (const refresh of refreshSuggestions) refresh();
		syncDropdowns();
		summaryFeature.render();
	});
}
for (const sel of [examplesSel, langSel, themeSel, styleType, size, customSizeUnit, repeatPresetSel, operationType, sdkLangSel, summaryFeature.languageSelect, summaryFeature.modeSelect]) {
	dds.push(enhanceDropdown(sel));
}
wireFoldouts();
mountIcons();
applyI18n();
applyTheme();
pdfViewer.setEnabled(false);
syncRepeatVisibility();
syncSizeVisibility();
formatStyleBtn.disabled = styleType.value === 'sass';
if (staticStudio) {
	mountNavigation();
	if (appShellMount) appShellMount.inert = true;
	try {
		const { mountStaticStudio } = await import('../browser/static-studio.service.ts');
		browserOutput = mountStaticStudio({
			html, css, styleType, pdfViewer, viewer: viewerEl, size: sizeValue,
			selectedDataVariantDocument: () => previewCommand.selectedTrustedDataVariantDocument(),
			setCodeState, setStyleSourceDiagnostic, syncDropdowns,
			exampleFailed: () => setStatus('pdfExampleFailed', 'error'),
			onDraftReady: () => summaryFeature.render(),
			measure: (info) => {
				lastMeasures = info ? { ...info, encrypted: false } : null;
				measurementsCurrent = !!info;
				const toggle = $<HTMLButtonElement>('measurementRailToggle');
				if (!info && toggle.getAttribute('aria-expanded') === 'true') toggle.click();
				renderMeasures();
			},
			assets: () => dataFeature.mediaAssets,
		});
		const requested = linkParams.get('template');
		const initial = requested && [...examplesSel.options].some(option => option.value === requested) ? requested : 'resume';
		await templateFeature.loadExample(initial, false);
		browserOutput.paint();
	} catch (error) {
		console.error('[preview studio]', error);
		document.documentElement.removeAttribute('data-gallery-loading');
		document.documentElement.removeAttribute('data-show-pdf');
		setCodeState('previewBlocked', 'error');
	} finally {
		if (appShellMount) appShellMount.inert = false;
	}
} else {
	const hotReloadRestored = restoreHotReloadSnapshot();
	syncDocumentState();
	wirePreviewHotReload();
	scheduleProjectionValidation(false, { cancelPending: false, preserveFinalRenderState: true });
	if (!localStorage.getItem('yampdf-visited')) localStorage.setItem('yampdf-visited', '1');
	if (hotReloadRestored || !await templateFeature.initializeEmptyTemplateIfIdle()) scheduleSourceDiagnostics();
	await previewCommand.bootstrapFinalSession();
	void health();
}
